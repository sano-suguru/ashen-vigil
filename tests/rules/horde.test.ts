// 季節の終わりの大群（設計書 §33 の B）：季節の最後の夜に必ず大群が来て、一年の最後の夜がいちばん大きい。
// 夜ごとの揺らぎは小さく（静かな夜・ふつう・騒がしい夜）、大群は住民の言葉と当日の午後の世界の様子で伝える。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import { sourceUp } from '../../src/game/miasma';
import { B_FARM } from '../../src/world/terrain';
import * as Undead from '../../src/game/undead';
import * as Horde from '../../src/game/horde';
import * as Jobs from '../../src/game/jobs';
import * as Tips from '../../src/game/tips';
import { resolveRaid } from '../../src/game/life';
import { seasonEnd, seasonOf, dayLen } from '../../src/game/time';
import * as Residents from '../../src/game/residents';
import * as Keepsakes from '../../src/game/keepsakes';
import { blessed } from '../../src/game/character';
import { newGame, fencedOf, addAdults, teleport } from '../helpers/game';

/** 条件に合う最初の日（世界によって冬の長さが違うので、暦の関数から探す）。 */
function dayWhere(ok: (day: number) => boolean, from = 21): number {
  for (let d = from; d < from + 200; d++) if (ok(d)) return d;
  throw new Error('見つからない');
}
/** 季節の終わりの日・季節の途中の日。 */
const lastOf = (g: Game, season: number, from = 21) => dayWhere((d) => seasonEnd(g.cal, d) && seasonOf(g.cal, d) === season, from);
const midDay = (g: Game, from = 21) => dayWhere((d) => !seasonEnd(g.cal, d) && !seasonEnd(g.cal, d + 1), from);

/** 浄化していない祭壇を三つ、集落の襲撃の届く所（柵の輪の外）へ寄せる。世界の並びによらず、夜に死者が来る集落にする。 */
function sourcesNear(g: Game, s: Settlement): Settlement {
  const near = g.world.sites.filter((o) => sourceUp(g, o)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y)).slice(0, 3);
  near.forEach((o, i) => { const a = (i / 3) * Math.PI * 2; o.x = s.x + Math.cos(a) * 600; o.y = s.y + Math.sin(a) * 600; });
  // もとから届く所にあったほかの場所は、浄めておく（三つだけにする）。
  for (const o of Undead.raidSites(g, s)) if (!near.includes(o)) o.purified = true;
  expect(Undead.raidSites(g, s).length).toBe(3);
  return s;
}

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
    const s = sourcesNear(g, fencedOf(g));
    g.clock.day = midDay(g);
    const plain = rolls(g, s);
    expect(plain.sizes.horde ?? 0).toBe(0);
    g.clock.day = lastOf(g, 1);
    const horde = rolls(g, s, 50);
    expect(horde.sizes.horde).toBe(50);
    expect(horde.budget).toBeGreaterThan(plain.budget * 1.3);
  });

  test('夜ごとの揺らぎは、静かな夜・ふつう・騒がしい夜だけ（前の「大きな群れ」はない）', () => {
    const g = newGame();
    const s = sourcesNear(g, fencedOf(g));
    g.clock.day = midDay(g, 31);
    const r = rolls(g, s);
    expect(Object.keys(r.sizes).sort()).toEqual(['normal', 'quiet', 'restless']);
  });

  test('騒がしい夜は 15% まで、静かな夜は 2 割ほど（前の「大きな群れ」の半分ほど。§33 の 14）', () => {
    const g = newGame();
    const s = sourcesNear(g, fencedOf(g));
    g.clock.day = midDay(g, 31);
    s.lossDay = undefined;
    const r = rolls(g, s, 3000);
    expect((r.sizes.restless ?? 0) / 3000).toBeLessThan(0.18);
    expect((r.sizes.quiet ?? 0) / 3000).toBeGreaterThan(0.16);
    expect((r.sizes.quiet ?? 0) / 3000).toBeLessThan(0.24);
  });

  test('大群の前の晩は、騒がしい夜は来ない（二晩続けて山場にしない）', () => {
    const g = newGame();
    const s = sourcesNear(g, fencedOf(g));
    s.lossDay = undefined;
    g.clock.day = lastOf(g, 1, 31) - 1;
    expect(rolls(g, s, 1000).sizes.restless ?? 0).toBe(0);
  });

  test('一年の最後の夜（冬の終わり）がいちばん大きい', () => {
    const g = newGame();
    const s = fencedOf(g);
    s.foundedDay = -100;
    g.clock.day = lastOf(g, 1);
    const summer = Undead.hordeMul(g, s);
    g.clock.day = lastOf(g, 3);
    expect(Undead.hordeMul(g, s)).toBeGreaterThan(summer);
  });

  test('最初の一生の最初の大群と、開いたばかりの集落の大群は、ふつうより少し強い程度に抑える', () => {
    const g = newGame();
    const s = fencedOf(g);
    s.foundedDay = -100;
    g.clock.day = dayWhere((d) => seasonEnd(g.cal, d), 1);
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
    g.clock.day = lastOf(g, 1);
    const full = Undead.hordeMul(g, s);
    s.lossDay = g.clock.day - 1;
    expect(Undead.hordeMul(g, s)).toBeLessThan(full);
    expect(Undead.hordeMul(g, s)).toBeGreaterThanOrEqual(1);
  });

  test('数字で決まる大群の夜は、年代記に「季節の終わりの晩」とふつうの言葉で残る', () => {
    const g = newGame();
    const s = fencedOf(g);
    // 夜襲は夜明けに決まるので、季節の終わりの日の翌日に。
    g.clock.day = lastOf(g, 1) + 1;
    resolveRaid(g, s, 400, 'horde');
    expect(g.chronicle.some((e) => e.text.includes('夏の終わりの晩、死者の群れが'))).toBe(true);
  });
});

describe('大群を世界の中から伝える（§33 の 29）', () => {
  test('前の日と当日は、住民が大群のことを話す', () => {
    const g = newGame();
    const last = lastOf(g, 1);
    g.clock.day = last - 1;
    expect(Horde.hordeLines(g)).toEqual(Horde.HORDE_LINES.eve);
    g.clock.day = last;
    expect(Horde.hordeLines(g)).toEqual(Horde.HORDE_LINES.day);
    g.clock.day = midDay(g);
    expect(Horde.hordeLines(g)).toEqual([]);
  });

  test('大群の日の午後から、門の内側に篝火を足す（住民のいる集落の門ごとに）', () => {
    const g = newGame();
    g.clock.day = lastOf(g, 1);
    g.clock.t = 10;
    expect(Horde.hordeEvening(g)).toBe(false);
    g.clock.t = dayLen(g.cal, g.clock.day) - Horde.HORDE_WARN + 1;
    expect(Horde.hordeEvening(g)).toBe(true);
    const gates = g.settlements.filter((s) => !s.fallen && g.rOf(s).length).reduce((n, s) => n + s.gates.length, 0);
    expect(Horde.hordeFires(g).length).toBe(gates);
  });

  test('大群の日は、鐘つきがいつもより早く早鐘を打つ', () => {
    const g = newGame();
    const s = fencedOf(g);
    const [b] = addAdults(g, s, 1);
    b.job = 'bellringer';
    const early = (day: number) => { g.clock.day = day; g.clock.t = dayLen(g.cal, day) - 120; s.belledDay = undefined; Jobs.ringBells(g); return s.belledDay === day; };
    expect(early(midDay(g))).toBe(false);
    expect(early(lastOf(g, 1))).toBe(true);
  });

  test('初めての大群の前の日に、住民の助言で季節の終わりの晩を教える', () => {
    const g = newGame();
    g.tipsSeen = [];
    g.tipsPending = [];
    g.clock.day = dayWhere((d) => seasonEnd(g.cal, d + 1), 1);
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
      g.clock.t = dayLen(g.cal, day) - Horde.HORDE_WARN + 20;
      kid.task = null; kid.inside = null;
      Residents.update(g, 0.05);
      const kind = (kid.task as { kind: string } | null)?.kind;
      return kind === 'home' || kind === 'flee' || kid.inside != null;
    };
    expect(heads(midDay(g))).toBe(false);
    expect(heads(lastOf(g, 1))).toBe(true);
  });

  test('大群の夜は、夕方の見張りの知らせを出さない（言葉と午後の様子で伝える）', () => {
    const g = newGame();
    const s = g.home;
    teleport(g, s.x, s.y + 40);
    const [w] = addAdults(g, s, 1);
    w.job = 'watchman';
    g.clock.day = lastOf(g, 1);
    const before = g.log.length;
    Undead.beginNight(g);
    expect(s.raid?.size).toBe('horde');
    expect(g.log.slice(before).some((e) => e.text.includes('群れ') || e.text.includes('ざわめ'))).toBe(false);
  });

  /** 見張りの台詞の兆し（静かな夜・騒がしい夜で、地の文でない方）が出るまで、くじを進めて夕方を迎える。 */
  function omenEvening(near: boolean): { g: Game; w: ReturnType<typeof addAdults>[number]; before: number } {
    for (let i = 0; i < 300; i++) {
      const g = newGame();
      const s = g.home;
      // 深い森の集落では見張りが兆しを掴みそこねることがあるので、畑の集落にする。
      s.biome = B_FARM;
      teleport(g, near ? s.x : s.x + 3000, near ? s.y + 40 : s.y);
      const [w] = addAdults(g, s, 1);
      w.job = 'watchman';
      w.inside = null;
      w.x = s.x + 10; w.y = s.y + 50;
      for (const o of g.rOf(s)) if (o !== w && o.job === 'watchman') o.job = 'farmer';
      g.weather = 'clear';
      g.clock.day = midDay(g);
      for (let k = 0; k < i; k++) g.rng.next();
      w.sayText = null;
      const before = g.log.length;
      Undead.beginNight(g);
      const said = w.sayText != null || g.log.slice(before).some((e) => e.text.includes('見張り'));
      if (said) return { g, w, before };
    }
    throw new Error('見張りの台詞の兆しが出なかった');
  }

  test('夕方の見張りの兆しは、見張りの吹き出しで言う。そばで聞ける時はできごとに出さない（§41）', () => {
    const { g, w, before } = omenEvening(true);
    expect(w.sayText).toMatch(/夜/);
    expect(g.log.slice(before).some((e) => e.text.includes('見張り'))).toBe(false);
  });

  test('主人公・倒れ伏した見張りは、兆しを言わない', () => {
    const g = newGame();
    const s = g.home;
    addAdults(g, s, 6);
    const all = g.rOf(s).filter((r) => r.job === 'watchman' && r.age >= 15);
    expect(all.length).toBeGreaterThanOrEqual(1);
    for (const r of all) r.down = { t: 99, by: 'zombie', raise: 0, since: 0, pool: { x: r.x, y: r.y, t: 0, lie: 0 } };
    expect(Undead.omenWatch(g, s)).toBeUndefined();
    const w = all[0];
    w.down = undefined;
    expect(Undead.omenWatch(g, s)).toBe(w);
    g.body.rid = w.id;
    expect(Undead.omenWatch(g, s)).toBeUndefined();
  });

  test('主人公が遠くにいて聞けない時は、見張りの兆しをできごとに残す', () => {
    const { g, w, before } = omenEvening(false);
    expect(g.log.slice(before).some((e) => e.text.includes(`見張り${w.name}が言う。「`))).toBe(true);
  });

  test('鐘の恵みのある集落でも、大群の夜は夕方の知らせを出さない', () => {
    const g = newGame();
    const s = g.home;
    teleport(g, s.x, s.y + 40);
    // 鐘の恵み：浄化した「沈んだ鐘」の場所が集落の近くにある（character.ts の blessed）。
    const site = g.world.sites.find((o) => o.kind === 'graveyard') ?? g.world.sites[0];
    site.special = 'bell';
    site.purified = true;
    site.x = s.x + 200;
    site.y = s.y;
    expect(blessed(g, s, 'bell')).toBe(true);
    g.clock.day = lastOf(g, 1);
    const before = g.log.length;
    Undead.beginNight(g);
    expect(g.log.slice(before).some((e) => e.text.includes('鐘が、ひとりでに'))).toBe(false);
  });

  test('大群の夜が明けた朝は「群れの夜を越えた」と出る（自分の集落が落ちていても）', () => {
    const g = newGame();
    g.clock.day = lastOf(g, 1) + 1;
    g.home.raid = null;
    expect(Undead.endNight(g)).toContain('群れの夜を越えた。');
    g.clock.day = midDay(g) + 1;
    expect(Undead.endNight(g)).toContain('昨夜は');
  });

  test('大群の日は、見張りが日暮れの 100 秒前に持ち場へ出る（ふつうの日の同じ時刻は昼の暮らし）', () => {
    const g = newGame();
    const s = g.home;
    teleport(g, s.x, s.y + 40);
    const [w] = addAdults(g, s, 1);
    w.job = 'watchman';
    g.residentsChanged();
    const out = (day: number) => {
      g.clock.day = day;
      g.clock.t = dayLen(g.cal, day) - 90;
      const home = g.buildings.find((b) => b.id === w.homeId)!;
      w.task = null; w.inside = home.id; w.hp = 100;
      Residents.update(g, 0.05);
      // 持ち場の務め（watchman）は昼の仕事を取らずに家を出る。昼の暮らしなら昼の仕事（歩き回るなど）を取る。
      return w.inside == null && w.task == null;
    };
    expect(out(midDay(g))).toBe(false);
    expect(out(lastOf(g, 1))).toBe(true);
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
      g.clock.t = dayLen(g.cal, day) - before;
      r.task = null; r.inside = null;
      Residents.update(g, 0.05);
      const kind = (r.task as { kind: string } | null)?.kind;
      return kind === 'home' || kind === 'flee' || kind === 'post' || r.inside != null;
    };
    expect(evening(a, midDay(g), 60)).toBe(false);
    expect(evening(a, lastOf(g, 1), 60)).toBe(true);
  });

  test('一人ずつ戦った大群の夜も、年代記に残る', () => {
    const g = newGame();
    const s = g.home;
    g.clock.day = lastOf(g, 1) + 1;
    s.raid = { budget: 10, spawned: 10, size: 'horde' };
    Undead.endNight(g);
    expect(g.chronicle.some((e) => e.text.includes(`夏の終わりの晩、死者の群れが${s.name}に押し寄せた`))).toBe(true);
  });

  test('大群の日の早鐘も、鐘で越えた夜に数える（祈りの帯が増える）', () => {
    const g = newGame();
    const s = fencedOf(g);
    const [b] = addAdults(g, s, 1);
    b.job = 'bellringer';
    const day = lastOf(g, 1);
    g.clock.day = day;
    g.clock.t = dayLen(g.cal, day) - Horde.HORDE_WARN + 5;
    Jobs.ringBells(g);
    expect(s.duskBellDay).toBe(day);
    g.clock.day = day + 1;
    Keepsakes.bellNight(g, s);
    expect(s.bellNights).toBe(1);
  });
});
