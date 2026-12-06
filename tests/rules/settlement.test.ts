// 集落（設計書 §3・§6・§14・§19）：詳しさの切り替え・NPC の騎士・開拓・移り住み・育つ・陥落と跡・最後の記録・
// 住み直し・世界の終わり・集落の性格。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Residents from '../../src/game/residents';
import * as Records from '../../src/game/records';
import { resolveRaid, onDawn as lifeDawn } from '../../src/game/life';
import { knightsOf } from '../../src/game/oath';
import { tier } from '../../src/game/village';
import { workMul } from '../../src/game/character';
import { RING_R } from '../../src/game/constants';
import { newGame, run, teleport, toDusk, toDawn, jumpToDusk, jumpToDawn, killAll, knockDown, fencedOf, campOf, knightOf } from '../helpers/game';

const pos = (rs: Resident[]) => rs.map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)}`).join('|');
const fenced = (g: Game) => fencedOf(g);
/** 主人公を世界の隅に立たせ、すべての集落を数字で進める。 */
const away = (g: Game) => teleport(g, 150, 150);

/** 集落の人数を n 人以上にし、食料に余裕を持たせる。 */
function fill(g: Game, s: Settlement, n: number): void {
  if (s.stock.food < 200) s.stock.food += 200;
  let i = 0;
  while (g.rOf(s).length < n) g.makeResident(s.id, i++ % 2 ? 'm' : 'f', 18 + (i % 12), 'gatherer', 'founder', s.x, s.y + 40);
  g.residentsChanged();
}

/** 旅の途中の人を、行き先の手前まで運ぶ（道のりの長さを待たない）。 */
function skipTrip(r: Resident): void {
  const t = r.trip!;
  r.x = t.tx; r.y = t.ty + 1; r.path = [];
}

describe('詳しさの切り替え（§14）', () => {
  test('はじめは近くの集落だけが一人ずつ動き、遠くの集落は住民が止まったまま数字で暮らしが進む', () => {
    const g = newGame();
    const vs = fenced(g), camp = campOf(g);
    expect(g.detailed.has(g.home.id)).toBe(true);
    expect(g.detailed.has(vs.id)).toBe(false);
    expect(g.detailed.has(camp.id)).toBe(false);
    const people = g.rOf(vs), p0 = pos(people), stock0 = { ...vs.stock };
    run(g, 20);
    expect(pos(people)).toBe(p0);
    expect(vs.stock.wood !== stock0.wood || vs.stock.stone !== stock0.stone || vs.stock.food !== stock0.food).toBe(true);
  });

  test('近づくと住民一人ずつ動き出し、離れた集落は数字に畳まれる。一人ずつ動かすのは 100 人まで', () => {
    const g = newGame();
    const vs = fenced(g);
    const people = g.rOf(vs);
    teleport(g, vs.x, vs.y + 80);
    expect(g.detailed.has(vs.id)).toBe(true);
    expect(g.detailed.has(g.home.id)).toBe(false);
    const p0 = pos(people);
    run(g, 15);
    expect(pos(people)).not.toBe(p0);
    const detailed = g.residents.filter((r) => r.alive && !r.trip && g.detailed.has(r.sid)).length;
    expect(detailed).toBeLessThanOrEqual(100);
  });
});

describe('NPC の騎士（§14）', () => {
  test('夜になると、主人公の近くの集落に襲撃の計画が立ち、NPC の騎士が戦う', () => {
    const g = newGame();
    const vs = fenced(g);
    const npc = knightOf(g, vs)!;
    teleport(g, vs.x, vs.y + 80);
    jumpToDusk(g);
    expect(g.night).toBe(true);
    expect(vs.raid).toBeTruthy();
    // 静かな夜にも確かめられるよう、輪のすぐ外に屍者を置く。
    let placed = 0;
    for (let a = 0; a < 6.3 && placed < 3; a += 0.3) {
      const x = vs.x + Math.cos(a) * (RING_R + 60), y = vs.y + Math.sin(a) * (RING_R + 60);
      if (!Residents.canStand(g, x, y)) continue;
      g.spawnUndead('zombie', x, y, -1).sid = vs.id;
      placed++;
    }
    let fought = false;
    const killed0 = g.stats.killed;
    run(g, 200, { each: () => { if (npc.action === 'attack') fought = true; }, until: () => fought && g.stats.killed > killed0 + 1 });
    expect(fought).toBe(true);
    expect(g.stats.killed).toBeGreaterThan(killed0);
  });

  test('NPC の騎士は、昼に番人を減らしに出かける', () => {
    const g = newGame();
    const vs = fenced(g);
    const npc = knightOf(g, vs)!;
    teleport(g, vs.x, vs.y + 80);
    jumpToDawn(g);
    npc.assaultDay = g.clock.day; // 祭壇に挑む日ではない（挑む方は rules/miasma.test.ts）
    run(g, 30, { until: () => npc.patrol >= 0 });
    expect(npc.patrol).toBeGreaterThanOrEqual(0);
    expect(npc.patrolDay).toBe(g.clock.day);
    expect(g.world.sites[npc.patrol].purified).toBe(false);
  });
});

describe('開拓と移り住み（§14）', () => {
  test('人が多く食料に余裕のある集落から開拓者が出ていき、着いた所に新しい集落が開かれる', () => {
    const g = newGame();
    away(g);
    const donor = fenced(g);
    for (const s of g.settlements) s.nextPioneerDay = s === donor ? 0 : 1e9;
    g.nextFoundDay = 0;
    const n0 = g.settlements.length;
    for (let d = 0; d < 6 && !g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer'); d++) { fill(g, donor, 9); toDawn(g); }
    const pioneers = g.residents.filter((r) => r.alive && r.trip?.kind === 'pioneer');
    expect(pioneers.length).toBeGreaterThanOrEqual(2);
    expect(g.chronicle.some((e) => e.text.includes('開拓者として'))).toBe(true);
    for (const r of pioneers) skipTrip(r);
    run(g, 5, { until: () => g.settlements.length > n0 });
    expect(g.settlements.length).toBe(n0 + 1);
    expect(pioneers.every((r) => r.sid === g.settlements[n0].id)).toBe(true);
  });

  test('開拓者の連れ合いも共に発ち、連れ合いの分も旅の食料を持っていく', () => {
    const g = newGame();
    away(g);
    const donor = fenced(g);
    for (const s of g.settlements) { s.nextPioneerDay = s === donor ? 0 : 1e9; s.nextMigrantDay = 1e9; }
    g.nextFoundDay = 0;
    fill(g, donor, 12);
    // 開拓者は若い順に選ばれる。一番若い見張りでない大人を、見張りでない大人と結ぶ。
    const plain = g.rOf(donor).filter((r) => r.age >= 15 && r.job !== 'watchman' && r.job !== 'priest' && r.job !== 'carpenter' && r.job !== 'knight').sort((a, b) => a.age - b.age);
    const [a, b] = [plain[0], plain[plain.length - 1]];
    for (const r of [a, b]) { const sp = r.spouseId != null ? g.resident(r.spouseId) : undefined; if (sp) sp.spouseId = null; }
    a.spouseId = b.id; b.spouseId = a.id;
    let spent = 0;
    for (let i = 0; i < 30 && !a.trip; i++) { donor.stock.food = 500; lifeDawn(g); spent = 500 - donor.stock.food; }
    expect(a.trip?.kind).toBe('pioneer');
    expect(b.trip?.kind).toBe('pioneer');
    const left = g.residents.filter((r) => r.alive && r.trip?.kind === 'pioneer').length;
    expect(spent).toBe(left * 4);
  });

  test('開拓者が出た後に守り手（騎士と見張り）を保てない集落からは、開拓者は出ない（§26 J）', () => {
    /** 騎士がおらず、大人が 8 人で、見張りを回せる採集人・狩人もいない（皆が畑に出ている）集落。watch 人を見張りにして、6 日待つ。 */
    const left = (watch: number) => {
      const g = newGame();
      away(g);
      const donor = fenced(g);
      for (const s of g.settlements) s.nextPioneerDay = s === donor ? 0 : 1e9;
      g.nextFoundDay = 0;
      const other = g.settlements.find((o) => o !== donor)!;
      for (const n of knightsOf(g, donor)) n.gone = true;
      for (const r of g.rOf(donor).filter((r) => r.job === 'knight' || r.age < 15)) r.sid = other.id;
      fill(g, donor, 8);
      for (const r of g.rOf(donor).slice(8)) r.sid = other.id;
      g.residentsChanged();
      expect(g.rOf(donor).length).toBe(8);
      const plain = g.rOf(donor).filter((r) => r.job !== 'priest' && r.job !== 'carpenter');
      plain.forEach((r, i) => { r.job = i < watch ? 'watchman' : 'farmer'; });
      for (let d = 0; d < 6; d++) { if (donor.stock.food < 200) donor.stock.food += 200; toDawn(g); }
      return g.chronicle.some((e) => e.text.includes(`開拓者として${donor.name}を発った`));
    };
    // 見張りがいなければ、採集人も狩人もいないので補えず、守り手がいないので出ない。見張りが二人いれば（見張りは最後に選ばれる）出る。
    expect(left(0)).toBe(false);
    expect(left(2)).toBe(true);
  });

  test('人の多い集落から少ない集落へ、住民が歩いて移り住む', () => {
    const g = newGame();
    away(g);
    const from = fenced(g);
    for (const s of g.settlements) { s.nextPioneerDay = 1e9; s.nextMigrantDay = s === from ? 0 : 1e9; }
    fill(g, from, 14);
    toDawn(g);
    const m = g.residents.find((r) => r.alive && r.trip?.kind === 'migrant');
    expect(m).toBeDefined();
    const to = g.settlement(m!.trip!.to)!;
    skipTrip(m!);
    run(g, 5, { until: () => m!.sid === to.id });
    expect(m!.sid).toBe(to.id);
    expect(g.chronicle.some((e) => e.text.includes('移り住んだ'))).toBe(true);
  });

  test('資材と人のそろった集落は育つ（柵の輪が閉じる）', () => {
    const g = newGame();
    away(g);
    const camp = campOf(g);
    for (const s of g.settlements) s.nextPioneerDay = 1e9;
    const t0 = tier(g, camp).index;
    fill(g, camp, 8);
    for (const r of g.rOf(camp).slice(0, 3)) r.job = 'carpenter';
    const each = () => { camp.stock.wood = Math.max(camp.stock.wood, 300); camp.stock.stone = Math.max(camp.stock.stone, 200); camp.stock.food = Math.max(camp.stock.food, 200); };
    run(g, 600 * 8, { each, until: () => tier(g, camp).index > t0 || camp.fallen });
    expect(tier(g, camp).index).toBeGreaterThan(t0);
  });
});

describe('陥落と跡（§14・§19）', () => {
  test('住民が全員死んだ集落は廃村になり、跡は湧く場所・漁れる場所になる', () => {
    const g = newGame();
    const s = campOf(g);
    killAll(g, s);
    expect(s.fallen).toBe(true);
    expect(s.ruinSiteId).not.toBeUndefined();
    const ruin = g.world.sites[s.ruinSiteId!];
    expect(ruin.kind).toBe('ruin');
    expect(ruin.purified).toBe(false);
    expect(g.world.piles.some((p) => p.siteId === ruin.id)).toBe(true);
  });

  test('陥落した集落には最後の記録が残り、逃げ延びた人は流れ者になる。跡は元の名前の廃村になり、亡骸が残る', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 40);
    const camp = g.settlements.find((s) => s.id !== g.homeSid && !s.fallen && g.rOf(s).length <= 4) ?? campOf(g);
    const pop0 = g.rOf(camp).length;
    const wanderers0 = g.residents.filter((r) => r.alive && r.trip?.kind === 'wanderer').length;
    for (let i = 0; i < 20 && !camp.fallen; i++) resolveRaid(g, camp, 400, 'horde');
    const fled = g.residents.filter((r) => r.alive && r.record.some((n) => n.text.includes(`${camp.name}が落ちる最後の夜に逃げ延びた`)));
    expect(camp.fallen).toBe(true);
    expect(camp.fallRecord).toBeTruthy();
    expect(camp.fallRecord!.deaths + fled.length).toBeGreaterThanOrEqual(pop0 - 1);
    expect(fled.every((r) => r.trip?.kind === 'wanderer' && r.record.length > 2)).toBe(true);
    expect(g.residents.filter((r) => r.alive && r.trip?.kind === 'wanderer').length).toBeGreaterThanOrEqual(wanderers0 + fled.length);
    expect(g.world.sites.some((s) => s.name === `${camp.name}の跡`)).toBe(true);
    expect(g.corpses.some((c) => c.sid === camp.id)).toBe(true);
    expect(Records.memoryLines(g, g.home).some((l) => l.includes(camp.name))).toBe(true);
  });

  test('落ちた集落の亡骸は弔われずに起き上がる（遠くでは骨が残る）', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 40);
    const camp = campOf(g);
    for (let i = 0; i < 20 && !camp.fallen; i++) resolveRaid(g, camp, 400, 'horde');
    expect(g.corpses.some((c) => c.sid === camp.id)).toBe(true);
    toDusk(g); toDawn(g); toDusk(g);
    expect(g.corpses.some((c) => c.sid === camp.id)).toBe(false);
    expect(g.residents.some((r) => r.restSid === camp.id && (r.rest === 'risen' || r.rest === 'slain'))).toBe(true);
  });

  test('浄化された廃村に開拓者が着くと、同じ名で住み直す', () => {
    const g = newGame();
    away(g);
    const fallen = campOf(g);
    const name = fallen.name;
    killAll(g, fallen);
    const ruin = g.world.sites[fallen.ruinSiteId!];
    g.corpses = g.corpses.filter((c) => Math.hypot(c.x - ruin.x, c.y - ruin.y) > 400);
    ruin.purified = true;
    g.siteState[ruin.id].miasma = 0;
    const donor = g.settlements.filter((s) => !s.fallen).sort((a, b) => Math.hypot(a.x - ruin.x, a.y - ruin.y) - Math.hypot(b.x - ruin.x, b.y - ruin.y))[0];
    for (const s of g.settlements) s.nextPioneerDay = s === donor ? 0 : 1e9;
    g.nextFoundDay = 0;
    for (let d = 0; d < 6 && !g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer'); d++) { fill(g, donor, 9); toDawn(g); }
    const pioneers = g.residents.filter((r) => r.alive && r.trip?.kind === 'pioneer');
    expect(pioneers.length).toBeGreaterThanOrEqual(2);
    expect(pioneers[0].trip!.siteId).toBe(ruin.id);
    for (const r of pioneers) skipTrip(r);
    let resettled: Settlement | undefined;
    run(g, 5, { until: () => !!(resettled = g.settlements.find((s) => !s.fallen && s.name === name && s.id !== fallen.id)) });
    expect(resettled).toBeDefined();
  });
});

describe('世界は終わらない（§30）', () => {
  test('すべての集落が落ちても世界は続く：最後の集落が落ちた日を覚え、知らせを出す', () => {
    const g = newGame(12346);
    // 主人公の死の知らせは上書きしないので、ここでは主人公の死を待たずに確かめる。
    knockDown(g);
    g.lifeOver = null;
    for (const s of g.settlements) killAll(g, s);
    expect(g.settlements.every((s) => s.fallen)).toBe(true);
    expect(g.emptySince).toBe(g.clock.day);
    expect(g.banner?.text).toBe('生き残りの集落は、すべて落ちた');
    const day = g.clock.day;
    toDawn(g);
    toDawn(g);
    expect(g.clock.day).toBe(day + 2);
    expect(g.emptySince).toBe(day);
  });

  test('主人公が倒れても世界は続く。主人公の集落が落ちても、ほかの集落があれば世界は終わらない（§26 C・§29）', () => {
    const g = newGame(12347);
    const hero = g.resident(g.heroRid)!;
    knockDown(g);
    // 騎士の主人公も、倒れれば一生が終わる。世界は終わらず、振り返りを待つ。
    expect(g.emptySince).toBeNull();
    expect(hero.alive).toBe(false);
    expect(g.lifeOver?.rid).toBe(hero.id);
    killAll(g, g.home);
    expect(g.home.fallen).toBe(true);
    expect(g.emptySince).toBeNull();
  });
});

describe('集落の性格（§17）', () => {
  test('畑の村は畑の実りが多い', () => {
    const g = newGame();
    const farm = g.settlements.find((s) => s.kind === 'farm');
    expect(farm, '畑の村がない').toBeDefined();
    expect(workMul(g, farm!, 'farm')).toBeGreaterThan(1.2);
  });
});

