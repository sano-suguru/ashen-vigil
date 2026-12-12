// これまでの早送り（設計書 §33 の 31・C3b）：世界の時は進めず、季節を巡らせながら、年ごとに思い出の行を重ねる。
// 一年はおよそ 2 秒、行の出た年は止まる、5 歳で止めて問う、Space で速く、Enter で飛ばす（ユーザーと決めた）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import * as Memory from '../../src/game/memorylapse';
import * as Hero from '../../src/game/hero';
import { AGE_DAYS, eraOf, seasonOf, seasonEnd } from '../../src/game/time';
import { newGame, addAdults } from '../helpers/game';

/** 前の主人公の子（16 歳。世界の一日目より前に生まれた）。 */
function kidOf(g: Game, age = 16): Resident {
  const hero = Hero.heroOf(g)!;
  const [kid] = addAdults(g, g.home, 1);
  kid.parents = [hero.id, null];
  hero.children.push(kid.id);
  kid.bornDay = g.clock.day - age * AGE_DAYS;
  kid.age = age;
  kid.answers = [];
  return kid;
}

/** 終わるまで進め、出た行と問いの回数を数える（問いにはすぐ答える）。 */
function runThrough(m: Memory.MemoryLapse, dt = 0.1, fast = false): { lines: number; asks: number; sec: number } {
  let lines = 0, asks = 0, sec = 0;
  while (!m.done && sec < 1000) {
    const r = Memory.step(m, dt, fast);
    lines += r.lines.length;
    if (r.ask) { asks++; Memory.answered(m); }
    sec += dt;
  }
  return { lines, asks, sec };
}

describe('これまでの早送り（§33 の 31）', () => {
  test('世界の時は進めず、思い出の行をすべて年の順に出して終わる', () => {
    const g = newGame();
    const kid = kidOf(g);
    const m = Memory.start(g, kid)!;
    const day = g.clock.day, t = g.clock.t;
    const seen: number[] = [];
    let sec = 0;
    while (!m.done && sec < 1000) {
      const r = Memory.step(m, 0.1, false);
      for (const l of r.lines) seen.push(l.age);
      if (r.ask) Memory.answered(m);
      sec += 0.1;
    }
    expect(m.done).toBe(true);
    expect(seen.length).toBe(m.lines.length);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(g.clock.day).toBe(day);
    expect(g.clock.t).toBe(t);
  });

  test('一年はおよそ 2 秒で、行の出た年は止まる（16 歳で 30〜70 秒ほど）', () => {
    const g = newGame();
    const m = Memory.start(g, kidOf(g))!;
    const { sec, lines } = runThrough(m);
    const years = m.cap * Memory.MEMORY.yearSec;
    expect(sec).toBeGreaterThanOrEqual(years);
    // 行の出た年ごとに止まる（同じ年の行はまとめて一度）。
    const holdYears = new Set(m.lines.map((l) => l.age)).size;
    expect(sec).toBeLessThanOrEqual(years + holdYears * Memory.MEMORY.hold + 1);
    expect(lines).toBe(m.lines.length);
  });

  test('Space を押している間は速い', () => {
    const g = newGame();
    const kid = kidOf(g);
    const slow = runThrough(Memory.start(g, kid)!).sec;
    const fast = runThrough(Memory.start(g, kid)!, 0.1, true).sec;
    expect(fast).toBeLessThan(slow / 2);
  });

  test('5 歳で止まって問いを待ち、5 歳より前の行だけを先に出す。答えるまで進まない', () => {
    const g = newGame();
    const m = Memory.start(g, kidOf(g))!;
    expect(m.ask).toBe(true);
    let asked: { ages: number[] } | null = null;
    const shown: number[] = [];
    for (let i = 0; i < 2000 && !asked; i++) {
      const r = Memory.step(m, 0.1, false);
      shown.push(...r.lines.map((l) => l.age));
      if (r.ask) asked = { ages: shown };
    }
    expect(asked).not.toBeNull();
    expect(Math.max(...asked!.ages)).toBeLessThan(5);
    const age = m.age;
    for (let i = 0; i < 50; i++) expect(Memory.step(m, 0.1, false).lines).toEqual([]);
    expect(m.age).toBe(age);
    Memory.answered(m);
    expect(runThrough(m).asks).toBe(0);
    expect(m.done).toBe(true);
  });

  test('もう 5 歳の問いに答えた人には問わない', () => {
    const g = newGame();
    const kid = kidOf(g);
    kid.answers = [{ age: 5, q: '', a: '' }];
    expect(runThrough(Memory.start(g, kid)!).asks).toBe(0);
  });

  test('飛ばすと残りの行をまとめて出し、問いをまだ聞いていなければ 5 歳より前の行だけ出して聞き、答えた後に残りを出して終わる', () => {
    const g = newGame();
    const m = Memory.start(g, kidOf(g))!;
    Memory.step(m, 0.5, false);
    const r = Memory.skip(m);
    expect(r.ask).toBe(true);
    expect(m.lines.slice(m.next).every((l) => l.age >= 5)).toBe(true);
    expect(m.lines.slice(0, m.next).every((l) => l.age < 5)).toBe(true);
    expect(m.done).toBe(false);
    // 答えるまでは、飛ばしても何も出ない。
    expect(Memory.skip(m).lines).toEqual([]);
    Memory.answered(m);
    const rest = Memory.step(m, 0.1, false);
    expect(rest.ask).toBe(false);
    expect(m.next).toBe(m.lines.length);
    // 出した行を読めるように少し止まってから終わる。
    expect(m.done).toBe(false);
    for (let s = 0; s < Memory.MEMORY.hold + 0.5 && !m.done; s += 0.1) Memory.step(m, 0.1, false);
    expect(m.done).toBe(true);
    // 答えた人は、飛ばすと残りをまとめて出し、止まっている間にもう一度飛ばせばすぐ終わる。
    const kid = kidOf(g);
    kid.answers = [{ age: 5, q: '', a: '' }];
    const m2 = Memory.start(g, kid)!;
    const r2 = Memory.skip(m2);
    expect(r2.ask).toBe(false);
    expect(m2.next).toBe(m2.lines.length);
    expect(m2.done).toBe(false);
    Memory.skip(m2);
    expect(m2.done).toBe(true);
  });

  test('景色の季節と紀年は、生まれた日から数えた本当の暦の日のもの。描くための日はその季節の日', () => {
    const g = newGame();
    const kid = kidOf(g);
    kid.bornDay! -= Math.floor(AGE_DAYS * 0.6); // 年の途中で生まれた
    const m = Memory.start(g, kid)!;
    const seasons = new Set<number>();
    for (let i = 0; i < 40; i++) {
      m.age = 2 + i / 40;
      const s = Memory.seasonAt(g, m);
      seasons.add(s);
      const day = Math.floor(kid.bornDay! + m.age * AGE_DAYS);
      expect(s).toBe(seasonOf(g.cal, day));
      expect(Memory.eraAt(g, m)).toBe(eraOf(g.cal, day));
      expect(seasonOf(g.cal, Memory.dayOfSeason(g, s))).toBe(s);
      expect(seasonEnd(g.cal, Memory.dayOfSeason(g, s))).toBe(false); // 大群の日（季節の最後の日）は描かない
    }
    expect([...seasons].sort()).toEqual([0, 1, 2, 3]);
    // 終わり（いまの年齢）は、いまの暦の年を越えない。
    m.age = m.cap;
    expect(Memory.eraAt(g, m)).toBeLessThanOrEqual(eraOf(g.cal, g.clock.day));
  });

  test('一つになる前の人には、早送りを始めない', () => {
    const g = newGame();
    const baby = kidOf(g, 0);
    baby.age = 0.4;
    expect(Memory.start(g, baby)).toBeNull();
  });
});
