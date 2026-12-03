// 季節の終わりの大群（設計書 §33 の B）：季節の最後の夜に必ず大群が来て、一年の最後の夜がいちばん大きい。
// 夜ごとの揺らぎは小さく（静かな夜・ふつう・騒がしい夜）、大群は住民の言葉と当日の午後の世界の様子で伝える。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Undead from '../../src/game/undead';
import * as Horde from '../../src/game/horde';
import * as Jobs from '../../src/game/jobs';
import * as Tips from '../../src/game/tips';
import { resolveRaid } from '../../src/game/life';
import { seasonEnd, seasonOf, dayLen } from '../../src/game/time';
import { newGame, fencedOf, addAdults } from '../helpers/game';

/** 条件に合う最初の日（世界によって冬の長さが違うので、暦の関数から探す）。 */
function dayWhere(ok: (day: number) => boolean, from = 21): number {
  for (let d = from; d < from + 200; d++) if (ok(d)) return d;
  throw new Error('見つからない');
}
/** 季節の終わりの日・季節の途中の日。 */
const lastOf = (season: number, from = 21) => dayWhere((d) => seasonEnd(d) && seasonOf(d) === season, from);
const midDay = (from = 21) => dayWhere((d) => !seasonEnd(d) && !seasonEnd(d + 1), from);

/** 何度も引いて、大きさごとの回数と予算の平均を数える。 */
function rolls(g: Game, s: Settlement, n = 400): { sizes: Record<string, number>; budget: number } {
  const sizes: Record<string, number> = {};
  let budget = 0;
  for (let i = 0; i < n; i++) {
    const r = Undead.rollRaid(g, s);
    sizes[r.size] = (sizes[r.size] ?? 0) + 1;
    budget += r.budget;
  }
  return { sizes, budget: budget / n };
}

describe('季節の終わりの大群（§33 の 13・14）', () => {
  test('季節の最後の夜は必ず大群で、ほかの夜には大群は来ない', () => {
    const g = newGame();
    const s = fencedOf(g);
    g.clock.day = midDay();
    const plain = rolls(g, s);
    expect(plain.sizes.horde ?? 0).toBe(0);
    g.clock.day = lastOf(1);
    const horde = rolls(g, s, 50);
    expect(horde.sizes.horde).toBe(50);
    expect(horde.budget).toBeGreaterThan(plain.budget * 1.3);
  });

  test('夜ごとの揺らぎは、静かな夜・ふつう・騒がしい夜だけ（前の「大きな群れ」はない）', () => {
    const g = newGame();
    const s = fencedOf(g);
    g.clock.day = midDay(31);
    const r = rolls(g, s);
    expect(Object.keys(r.sizes).sort()).toEqual(['normal', 'quiet', 'restless']);
  });

  test('一年の最後の夜（冬の終わり）がいちばん大きい', () => {
    const g = newGame();
    const s = fencedOf(g);
    s.foundedDay = -100;
    g.clock.day = lastOf(1);
    const summer = Undead.hordeMul(g, s);
    g.clock.day = lastOf(3);
    expect(Undead.hordeMul(g, s)).toBeGreaterThan(summer);
  });

  test('最初の一生の最初の大群と、開いたばかりの集落の大群は、ふつうより少し強い程度に抑える', () => {
    const g = newGame();
    const s = fencedOf(g);
    s.foundedDay = -100;
    g.clock.day = dayWhere(seasonEnd, 1);
    g.life.gentle = true;
    expect(Undead.hordeMul(g, s)).toBe(Undead.HORDE.first);
    g.life.gentle = false;
    expect(Undead.hordeMul(g, s)).toBe(Undead.HORDE.season);
    s.foundedDay = g.clock.day - 2;
    expect(Undead.hordeMul(g, s)).toBe(Undead.HORDE.first);
  });

  test('人を失った直後は、大群は来るが弱まる', () => {
    const g = newGame();
    const s = fencedOf(g);
    s.foundedDay = -100;
    g.clock.day = lastOf(1);
    const full = Undead.hordeMul(g, s);
    s.lossDay = g.clock.day - 1;
    expect(Undead.hordeMul(g, s)).toBeLessThan(full);
    expect(Undead.hordeMul(g, s)).toBeGreaterThanOrEqual(1);
  });

  test('数字で決まる大群の夜は、年代記に「季節の終わりの晩」とふつうの言葉で残る', () => {
    const g = newGame();
    const s = fencedOf(g);
    // 夜襲は夜明けに決まるので、季節の終わりの日の翌日に。
    g.clock.day = lastOf(1) + 1;
    resolveRaid(g, s, 400, 'horde');
    expect(g.chronicle.some((e) => e.text.includes('夏の終わりの晩、死者の群れが'))).toBe(true);
  });
});

describe('大群を世界の中から伝える（§33 の 29）', () => {
  test('前の日と当日は、住民が大群のことを話す', () => {
    const g = newGame();
    const last = lastOf(1);
    g.clock.day = last - 1;
    expect(Horde.hordeLines(g)).toEqual(Horde.HORDE_LINES.eve);
    g.clock.day = last;
    expect(Horde.hordeLines(g)).toEqual(Horde.HORDE_LINES.day);
    g.clock.day = midDay();
    expect(Horde.hordeLines(g)).toEqual([]);
  });

  test('大群の日の午後から、門の内側に篝火を足す（住民のいる集落の門ごとに）', () => {
    const g = newGame();
    g.clock.day = lastOf(1);
    g.clock.t = 10;
    expect(Horde.hordeEvening(g)).toBe(false);
    g.clock.t = dayLen(g.clock.day) - Horde.HORDE_WARN + 1;
    expect(Horde.hordeEvening(g)).toBe(true);
    const gates = g.settlements.filter((s) => !s.fallen && g.rOf(s).length).reduce((n, s) => n + s.gates.length, 0);
    expect(Horde.hordeFires(g).length).toBe(gates);
  });

  test('大群の日は、鐘つきがいつもより早く早鐘を打つ', () => {
    const g = newGame();
    const s = fencedOf(g);
    const [b] = addAdults(g, s, 1);
    b.job = 'bellringer';
    const early = (day: number) => { g.clock.day = day; g.clock.t = dayLen(day) - 120; s.belledDay = undefined; Jobs.ringBells(g); return s.belledDay === day; };
    expect(early(midDay())).toBe(false);
    expect(early(lastOf(1))).toBe(true);
  });

  test('初めての大群の前の日に、住民の助言で季節の終わりの晩を教える', () => {
    const g = newGame();
    g.tipsSeen = [];
    g.tipsPending = [];
    g.clock.day = dayWhere((d) => seasonEnd(d + 1), 1);
    g.clock.t = 30;
    Tips.update(g, 1);
    expect(g.tipsPending.includes('horde') || g.tipsSeen.includes('horde')).toBe(true);
  });
});
