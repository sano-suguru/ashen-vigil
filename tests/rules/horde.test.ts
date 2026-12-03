// 季節の終わりの大群（設計書 §33 の 13・14・29・30・36）。
import { describe, it, expect } from 'vitest';
import { Game } from '../../src/game/game';
import { newGame, reload } from '../helpers/game';
import { rollRaid, hordeMul, hordeNight, HORDE } from '../../src/game/undead';
import { seasonEnd, seasonOf, dayLen, hordeGloom } from '../../src/game/time';
import { hordeTalk } from '../../src/game/residents';
import { pickLine, type LineContext } from '../../src/game/lines';
import { Rng } from '../../src/core/rng';

/** from 日目から数えて、条件に合う最初の日。 */
function firstDay(from: number, ok: (d: number) => boolean): number {
  let d = from;
  while (!ok(d)) d++;
  return d;
}

/** 同じ日を何度も振り、大きさごとの回数と予算を数える。 */
function rolls(g: Game, day: number, n = 400) {
  g.clock.day = day;
  const count: Record<string, number> = {};
  const budgets: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = rollRaid(g, g.home);
    count[r.size] = (count[r.size] ?? 0) + 1;
    budgets.push(r.budget);
  }
  return { count, budgets };
}

describe('季節の終わりの大群', () => {
  it('季節の最後の夜は、必ず大群が来る。冬の終わり（年越し）がいちばん大きい', () => {
    const g = newGame();
    const end = firstDay(20, (d) => seasonEnd(d) && seasonOf(d) !== 3);
    const winterEnd = firstDay(20, (d) => seasonEnd(d) && seasonOf(d) === 3);
    expect(hordeNight(end)).toBe(true);
    expect(rolls(g, end).count).toEqual({ horde: 400 });
    expect(hordeMul(g, end)).toBe(HORDE.mul);
    expect(hordeMul(g, winterEnd)).toBe(HORDE.winter);
    expect(HORDE.winter).toBeGreaterThan(HORDE.mul);
    expect(hordeMul(g, end - 1)).toBe(0);
  });

  it('ほかの夜は、静かな夜・ふつう・騒がしい夜の小さな揺らぎ。騒がしい夜は 15% まで', () => {
    const g = newGame();
    const mid = firstDay(20, (d) => !seasonEnd(d) && !seasonEnd(d + 1));
    const { count } = rolls(g, mid, 2000);
    expect(count.horde ?? 0).toBe(0);
    expect(count.noisy ?? 0).toBeGreaterThan(0);
    expect((count.noisy ?? 0) / 2000).toBeLessThan(0.19);
    expect((count.quiet ?? 0) / 2000).toBeGreaterThan(0.14);
    expect((count.quiet ?? 0) / 2000).toBeLessThan(0.26);
  });

  it('大群の前の晩と、人を失った直後には、騒がしい夜は来ない', () => {
    const g = newGame();
    const eve = firstDay(20, (d) => seasonEnd(d + 1));
    expect(rolls(g, eve, 1000).count.noisy ?? 0).toBe(0);
    const mid = firstDay(20, (d) => !seasonEnd(d) && !seasonEnd(d + 1));
    g.home.lossDay = mid;
    expect(rolls(g, mid, 1000).count.noisy ?? 0).toBe(0);
  });

  it('人を失った直後でも大群は来る。来なくはならず、弱まる', () => {
    const g = newGame();
    const end = firstDay(20, (d) => seasonEnd(d));
    const full = rolls(g, end, 1).budgets[0];
    g.home.lossDay = end - 1;
    const r = rolls(g, end, 1);
    expect(r.count).toEqual({ horde: 1 });
    expect(full).toBeGreaterThan(0);
    expect(r.budgets[0]).toBeLessThan(full);
    expect(r.budgets[0]).toBeGreaterThan(0);
  });

  it('初めて遊ぶ人の世界では、最初の大群（5 日目）だけを抑える。二度目からはふつう', () => {
    const g = new Game(12345, undefined, { birth: 'lottery', first: true });
    expect(g.life.gentle).toBe(true);
    const first = firstDay(1, (d) => seasonEnd(d));
    const second = firstDay(first + 1, (d) => seasonEnd(d));
    expect(first).toBe(5);
    expect(hordeMul(g, first)).toBe(HORDE.gentle);
    expect(hordeMul(g, second)).toBe(HORDE.mul);
    // 保存して読み込んでも覚えている。
    expect(reload(g).life.gentle).toBe(true);
    // 二度目からの世界は、最初の大群もふつう。
    const g2 = new Game(12345, undefined, { birth: 'lottery' });
    expect(g2.life.gentle).toBeFalsy();
    expect(hordeMul(g2, first)).toBe(HORDE.mul);
  });
});

describe('大群が来ることを、世界の中から伝える', () => {
  it('前の日の昼は「明日の晩」、当日は「今夜」の言葉になる', () => {
    const g = newGame();
    const end = firstDay(20, (d) => seasonEnd(d) && seasonOf(d) !== 3);
    g.clock.day = end - 1;
    g.clock.t = 50;
    expect(hordeTalk(g)).toEqual({ when: 'tomorrow', winter: false });
    g.clock.day = end;
    expect(hordeTalk(g)).toEqual({ when: 'tonight', winter: false });
    g.clock.day = end + 1;
    expect(hordeTalk(g)).toBeUndefined();
    const winterEnd = firstDay(20, (d) => seasonEnd(d) && seasonOf(d) === 3);
    g.clock.day = winterEnd;
    expect(hordeTalk(g)?.winter).toBe(true);
  });

  it('住民は、大群の前の日と当日に、群れのことを話す', () => {
    const rng = new Rng(7);
    const base: LineContext = { job: 'farmer', age: 30, night: false, hungry: false, hurt: false, grieving: false };
    const said = (c: LineContext) => {
      const out = new Set<string>();
      for (let i = 0; i < 300; i++) out.add(pickLine(rng, c));
      return [...out];
    };
    expect(said({ ...base, horde: { when: 'tomorrow', winter: false } })).toContain('明日の晩は、また奴らが群れて来る。');
    expect(said({ ...base, horde: { when: 'tonight', winter: false } })).toContain('今夜は来るぞ。火を絶やすな。');
    expect(said({ ...base, horde: { when: 'tonight', winter: true } })).toContain('今夜を越えれば、春が来る。');
    expect(said(base)).not.toContain('今夜は来るぞ。火を絶やすな。');
  });

  it('大群の日は、午後から日の色が沈み始める（篝火を早く灯す）。ほかの日と朝は沈まない', () => {
    const end = firstDay(20, (d) => seasonEnd(d));
    const dl = dayLen(end);
    expect(hordeGloom({ day: end, t: 20 } as never)).toBe(0);
    expect(hordeGloom({ day: end, t: dl * 0.7 } as never)).toBeGreaterThan(0);
    expect(hordeGloom({ day: end, t: dl - 40 } as never)).toBe(1);
    expect(hordeGloom({ day: end - 1, t: dl * 0.7 } as never)).toBe(0);
  });
});
