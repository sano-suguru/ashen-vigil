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
import * as Residents from '../../src/game/residents';
import * as Keepsakes from '../../src/game/keepsakes';
import { newGame, fencedOf, addAdults, teleport } from '../helpers/game';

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

  test('騒がしい夜は 15% まで、静かな夜は 2 割ほど（前の「大きな群れ」の半分ほど。§33 の 14）', () => {
    const g = newGame();
    const s = fencedOf(g);
    g.clock.day = midDay(31);
    s.lossDay = undefined;
    const r = rolls(g, s, 3000);
    expect((r.sizes.restless ?? 0) / 3000).toBeLessThan(0.18);
    expect((r.sizes.quiet ?? 0) / 3000).toBeGreaterThan(0.16);
    expect((r.sizes.quiet ?? 0) / 3000).toBeLessThan(0.24);
  });

  test('大群の前の晩は、騒がしい夜は来ない（二晩続けて山場にしない）', () => {
    const g = newGame();
    const s = fencedOf(g);
    s.lossDay = undefined;
    g.clock.day = lastOf(1, 31) - 1;
    expect(rolls(g, s, 1000).sizes.restless ?? 0).toBe(0);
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

  test('大群の日の午後は、子どもが家に向かう（ふつうの日の同じ時刻は外にいる）', () => {
    const g = newGame();
    const s = g.home;
    teleport(g, s.x, s.y + 40);
    addAdults(g, s, 2);
    const kid = g.makeResident(s.id, 'f', 8, 'none', 'born', s.x + 30, s.y + 60);
    Residents.assignHomes(g, s);
    g.residentsChanged();
    const heads = (day: number) => {
      g.clock.day = day;
      g.clock.t = dayLen(day) - Horde.HORDE_WARN + 20;
      kid.task = null; kid.inside = null;
      Residents.update(g, 0.05);
      const kind = (kid.task as { kind: string } | null)?.kind;
      return kind === 'home' || kind === 'flee' || kid.inside != null;
    };
    expect(heads(midDay())).toBe(false);
    expect(heads(lastOf(1))).toBe(true);
  });

  test('大群の夜は、夕方の見張りの知らせを出さない（言葉と午後の様子で伝える）', () => {
    const g = newGame();
    const s = g.home;
    teleport(g, s.x, s.y + 40);
    const [w] = addAdults(g, s, 1);
    w.job = 'watchman';
    g.clock.day = lastOf(1);
    const before = g.log.length;
    Undead.beginNight(g);
    expect(s.raid?.size).toBe('horde');
    expect(g.log.slice(before).some((e) => e.text.includes('群れ') || e.text.includes('ざわめ'))).toBe(false);
  });

  test('大群の夜が明けた朝は「群れの夜を越えた」と出る', () => {
    const g = newGame();
    g.clock.day = lastOf(1) + 1;
    g.home.raid = { budget: 10, spawned: 10, size: 'horde' };
    expect(Undead.endNight(g)).toContain('群れの夜を越えた。');
    g.home.raid = { budget: 10, spawned: 10, size: 'normal' };
    expect(Undead.endNight(g)).toContain('昨夜は');
  });

  test('大群の日は、大人も早めに籠もる（ふつうの日の同じ時刻はまだ昼の暮らし）', () => {
    const g = newGame();
    const s = g.home;
    teleport(g, s.x, s.y + 40);
    const [w, a] = addAdults(g, s, 2);
    w.job = 'watchman';
    a.job = 'farmer';
    g.residentsChanged();
    const evening = (r: typeof w, day: number, before: number) => {
      g.clock.day = day;
      g.clock.t = dayLen(day) - before;
      r.task = null; r.inside = null;
      Residents.update(g, 0.05);
      const kind = (r.task as { kind: string } | null)?.kind;
      return kind === 'home' || kind === 'flee' || kind === 'post' || r.inside != null;
    };
    expect(evening(a, midDay(), 60)).toBe(false);
    expect(evening(a, lastOf(1), 60)).toBe(true);
  });

  test('一人ずつ戦った大群の夜も、年代記に残る', () => {
    const g = newGame();
    const s = g.home;
    g.clock.day = lastOf(1) + 1;
    s.raid = { budget: 10, spawned: 10, size: 'horde' };
    Undead.endNight(g);
    expect(g.chronicle.some((e) => e.text.includes(`夏の終わりの晩、死者の群れが${s.name}に押し寄せた`))).toBe(true);
  });

  test('大群の日の早鐘も、鐘で越えた夜に数える（祈りの帯が増える）', () => {
    const g = newGame();
    const s = fencedOf(g);
    const [b] = addAdults(g, s, 1);
    b.job = 'bellringer';
    const day = lastOf(1);
    g.clock.day = day;
    g.clock.t = dayLen(day) - Horde.HORDE_WARN + 5;
    Jobs.ringBells(g);
    expect(s.duskBellDay).toBe(day);
    g.clock.day = day + 1;
    Keepsakes.bellNight(g, s);
    expect(s.bellNights).toBe(1);
  });
});
