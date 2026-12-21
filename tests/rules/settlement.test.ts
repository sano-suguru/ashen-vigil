// 集落（設計書 §3・§6・§14・§19）：LOD・NPC の騎士・開拓・移り住み・育つ・陥落と跡・最後の記録・
// 住み直し・世界の終わり・集落の性格。
import { describe, expect, test, vi } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Residents from '../../src/game/residents';
import * as Records from '../../src/game/records';
import * as Places from '../../src/game/settlement';
import { resolveRaid, defenseOf, onDawn as lifeDawn } from '../../src/game/life';
import { tier } from '../../src/game/village';
import { workMul } from '../../src/game/character';
import { RING_R } from '../../src/game/constants';
import { newGame, run, teleport, toDusk, toDawn, jumpToDusk, jumpToDawn, killAll, knockDown, fencedOf, campOf, knightOf, noRaids } from '../helpers/game';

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

describe('LOD（§14）', () => {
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
    // 世界の並びによらず、いちばん近い祭壇を、番人を減らしに行ける所へ寄せる。
    const altar = g.world.sites.filter((o) => !o.purified).sort((a, b) => Math.hypot(a.x - vs.x, a.y - vs.y) - Math.hypot(b.x - vs.x, b.y - vs.y))[0];
    altar.x = vs.x + 500; altar.y = vs.y;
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
    // 世界の並びによらず、いちばん近い祭壇を、番人を減らしに行ける所へ寄せる。
    const altar = g.world.sites.filter((o) => !o.purified).sort((a, b) => Math.hypot(a.x - vs.x, a.y - vs.y) - Math.hypot(b.x - vs.x, b.y - vs.y))[0];
    altar.x = vs.x + 500; altar.y = vs.y;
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
    // 出るかどうかは夜明けごとに乱数で決まるので、出られる日を毎朝に戻して何度か待つ。
    for (let d = 0; d < 12 && !g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer'); d++) { fill(g, donor, 9); donor.nextPioneerDay = 0; toDawn(g); }
    const pioneers = g.residents.filter((r) => r.alive && r.trip?.kind === 'pioneer');
    expect(pioneers.length).toBeGreaterThanOrEqual(2);
    expect(g.chronicle.some((e) => e.text.includes('開拓者として'))).toBe(true);
    for (const r of pioneers) skipTrip(r);
    run(g, 5, { until: () => g.settlements.length > n0 });
    expect(g.settlements.length).toBe(n0 + 1);
    expect(pioneers.every((r) => r.sid === g.settlements[n0].id)).toBe(true);
  });

  /** 開拓者が出る支度をした集落（12 人。ほかの集落からは出ず、移り住みもしない）。 */
  const pioneerReady = (g: Game) => {
    away(g);
    const donor = fenced(g);
    for (const s of g.settlements) { s.nextPioneerDay = s === donor ? 0 : 1e9; s.nextMigrantDay = 1e9; }
    g.nextFoundDay = 0;
    fill(g, donor, 12);
    return donor;
  };
  /** 開拓者が出るまで夜明けを繰り返す（その夜明けに払った食料を返す）。 */
  const untilPioneers = (g: Game, donor: Settlement) => {
    let spent = 0;
    for (let i = 0; i < 30 && !g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer'); i++) { donor.stock.food = 500; donor.nextPioneerDay = 0; g.nextFoundDay = 0; lifeDawn(g); spent = 500 - donor.stock.food; }
    expect(g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer')).toBe(true);
    return spent;
  };
  /** 騎士・見張り・主人公でない大人（開拓者は若い順に選ばれるので、15 歳にすれば真っ先に選ばれる）。 */
  const plainAdults = (g: Game, s: Settlement) => g.rOf(s).filter((r) => r.age >= 15 && r.job !== 'knight' && r.job !== 'watchman' && r.greyDay == null && r.id !== g.heroRid);

  test('開拓者の連れ合いも共に発ち、連れ合いの分も旅の食料を持っていく', () => {
    const g = newGame();
    const donor = pioneerReady(g);
    const order = plainAdults(g, donor).filter((r) => r.job !== 'priest' && r.job !== 'carpenter');
    const [a, b] = [order[0], order[order.length - 1]];
    a.age = 15;
    for (const r of [a, b]) { const sp = r.spouseId != null ? g.resident(r.spouseId) : undefined; if (sp) sp.spouseId = null; }
    a.spouseId = b.id; b.spouseId = a.id;
    const spent = untilPioneers(g, donor);
    expect(a.trip?.kind).toBe('pioneer');
    expect(b.trip?.kind).toBe('pioneer');
    expect(spent).toBe(g.residents.filter((r) => r.alive && r.trip?.kind === 'pioneer').length * 4);
  });

  test('集落に二人しかいない大工が、そろって開拓者として出ていくことはない', () => {
    const g = newGame();
    const donor = pioneerReady(g);
    const order = plainAdults(g, donor);
    for (const r of order) if (r.job === 'carpenter') r.job = 'farmer';
    // 一番若い二人を、ただ二人の大工にする。
    order[0].job = 'carpenter'; order[0].age = 15;
    order[1].job = 'carpenter'; order[1].age = 15.1;
    untilPioneers(g, donor);
    expect(g.residents.some((r) => r.alive && r.trip?.kind === 'pioneer')).toBe(true);
    expect(g.rOf(donor).some((r) => r.job === 'carpenter')).toBe(true);
  });

  test('騎士は誓った集落を離れず、開拓者に選ばれない（§29）', () => {
    const g = newGame();
    const donor = pioneerReady(g);
    const n = knightOf(g, donor)!;
    const kr = g.resident(n.rid!)!;
    kr.age = 15;
    untilPioneers(g, donor);
    expect(kr.trip).toBeFalsy();
    expect(kr.sid).toBe(donor.id);
  });

  test('主人公がそばにいて一人ずつ動かしている主人公の集落からも、住民が自分から移り住む（§3：近くと遠くで決まりは同じ）', () => {
    const g = newGame();
    const from = g.home;
    for (const s of g.settlements) { s.nextPioneerDay = 1e9; s.nextMigrantDay = s === from ? 0 : 1e9; }
    g.body.inside = null;
    teleport(g, from.x, from.y + 60);
    run(g, 1);
    expect(g.detailed.has(from.id)).toBe(true);
    fill(g, from, 14);
    // 主人公の家族（ここでは子）は自分からは出ていかない（主人公の手の中で急に消えない）。一人だけ何もない人を残す。
    const single = g.rOf(from).filter((r) => r.age >= 16 && r.spouseId == null && r.job !== 'knight' && r.job !== 'priest' && r.job !== 'carpenter' && r.id !== g.heroRid);
    const free = single.pop()!;
    const hero = g.resident(g.heroRid)!;
    hero.children = [...hero.children, ...single.map((r) => r.id)];
    for (let i = 0; i < 20 && !free.trip; i++) { from.nextMigrantDay = 0; lifeDawn(g); }
    expect(free.trip?.kind).toBe('migrant');
    expect(single.some((r) => r.trip)).toBe(false);
  });

  test('感染した人・匿うかを問われている人は、自分から移り住まない', () => {
    const g = newGame();
    away(g);
    const from = fenced(g);
    for (const s of g.settlements) { s.nextPioneerDay = 1e9; s.nextMigrantDay = s === from ? 0 : 1e9; }
    fill(g, from, 14);
    // 移り住める独り身の大人を、感染した人と匿うかを問われている人に分ける。
    const single = g.rOf(from).filter((r) => r.age >= 16 && r.spouseId == null && r.job !== 'knight' && r.job !== 'priest' && r.job !== 'carpenter');
    expect(single.length).toBeGreaterThan(2);
    // 一人だけ元気なまま残す（その人は出ていくので、移り住みが起きる状態だと分かる）。
    const healthy = single.pop()!;
    single.forEach((r, i) => { if (i % 2) r.infectedDay = g.clock.day; else g.pendingHide.push(r.id); });
    for (let i = 0; i < 20 && !healthy.trip; i++) { from.nextMigrantDay = 0; lifeDawn(g); }
    expect(healthy.trip?.kind).toBe('migrant');
    expect(single.some((r) => r.trip)).toBe(false);
  });

  test('人の多い集落から少ない集落へ、住民が歩いて移り住む', () => {
    const g = newGame();
    noRaids(g); // 夜を越すので、夜襲（数字の死霊の分）で移り住む人が欠けないように
    away(g);
    const from = fenced(g);
    for (const s of g.settlements) { s.nextPioneerDay = 1e9; s.nextMigrantDay = s === from ? 0 : 1e9; }
    // 夜を越す間（夜明けの処理の中も）に何人か欠けても、移り住むかを決める時に混み合ったまま（14 人以上）にする
    // （そうでないと、移り住むかが乱数で決まる）。
    fill(g, from, 20);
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

  test('開拓で空いた土地に開く時は、門の前が水に掛かる所を選ばない（§48「門の前」）', () => {
    const g = newGame();
    const from = fencedOf(g);
    const st = g.rng.state;
    const found = Places.pickFoundingSpot(g, from);
    const after = g.rng.state;
    expect(found).not.toBeNull();
    const first = found!;
    // 同じ乱数で、いちばんよい所だけ門の前が濡れている：ほかの所を選び、乱数の進みは変わらない。
    g.rng.state = st;
    const wet = vi.spyOn(g.world, 'gateFrontDry').mockImplementation((x, y) => x !== first.x || y !== first.y);
    const next = Places.pickFoundingSpot(g, from);
    expect(next).not.toBeNull();
    expect(next).not.toEqual(first);
    expect(g.rng.state).toBe(after);
    // どこも門の前が濡れている：空いた土地には開かない。
    wet.mockReturnValue(false);
    expect(Places.pickFoundingSpot(g, from)).toBeNull();
    wet.mockRestore();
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

  test('数字の夜襲は、守り切った夜も押されるほど前に立つ者が斃れることがある（軽い夜は斃れない）', () => {
    const g = newGame();
    teleport(g, 150, 150);
    const s = fencedOf(g);
    const def = defenseOf(g, s);
    expect(def).toBeGreaterThan(0);
    // chance は「見込みが 0 より大きければ true」とする（見込みの形だけを見る）。
    const spy = vi.spyOn(g.rng, 'chance').mockImplementation((p: number) => p > 0);
    try {
      const alive = () => g.rOf(s).length;
      const n0 = alive();
      // 死霊に啜られる分は数えない（世界によって死霊の多い土地のそばの集落になる）。
      resolveRaid(g, s, def * 0.2, 'normal', 0);
      expect(alive(), '押されていない夜は斃れない').toBe(n0);
      const front = g.rOf(s).filter((r) => r.job === 'knight' || r.job === 'watchman');
      expect(front.length, '前に立つ者がいる集落').toBeGreaterThan(0);
      resolveRaid(g, s, def * 0.9, 'normal', 0);
      expect(alive(), '守り切っても一人斃れる').toBe(n0 - 1);
      expect(front.some((r) => !r.alive), '前に立つ者から').toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  test('数字の夜襲で守り切った夜は、前に立つ者がいなければ誰も斃れず、最後の一人も残る（集落は落ちない）', () => {
    const g = newGame();
    teleport(g, 150, 150);
    const s = fencedOf(g);
    const spy = vi.spyOn(g.rng, 'chance').mockImplementation((p: number) => p > 0);
    try {
      // 前に立つ者のいない集落。
      for (const r of g.rOf(s)) if (r.job === 'watchman') r.job = 'gatherer';
      for (const n of g.npcs.filter((o) => o.sid === s.id)) { const kr = n.rid != null ? g.resident(n.rid) : undefined; if (kr) kr.job = 'gatherer'; }
      const n0 = g.rOf(s).length;
      // 死霊は柵の前に立つ者と関わりなく人を啜るので、ここでは来ない夜にする（死霊の分は rules/life.test.ts）。
      resolveRaid(g, s, defenseOf(g, s) * 0.9, 'normal', 0);
      expect(g.rOf(s).length).toBe(n0);
      // ただ一人の見張りだけが残った集落でも、守り切った夜には斃れない。
      const others = g.rOf(s).filter((r) => r.id !== g.heroRid);
      for (const r of others.slice(1)) Residents.die(g, r, 'テストで除いた');
      others[0].job = 'watchman';
      resolveRaid(g, s, defenseOf(g, s) * 0.9, 'normal', 0);
      expect(others[0].alive).toBe(true);
      expect(s.fallen).toBe(false);
    } finally {
      spy.mockRestore();
    }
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

  test('浄化した廃村へは、門の前が水に掛かっていても入植する（場所が決まっているので）', () => {
    const g = newGame();
    const camp = campOf(g);
    killAll(g, camp);
    const ruin = g.world.sites[camp.ruinSiteId!];
    ruin.purified = true;
    const from = g.settlements.filter((s) => !s.fallen).sort((a, b) => Math.hypot(a.x - ruin.x, a.y - ruin.y) - Math.hypot(b.x - ruin.x, b.y - ruin.y))[0];
    const dry = vi.spyOn(g.world, 'gateFrontDry').mockReturnValue(false);
    expect(Places.pickFoundingSpot(g, from)?.siteId).toBe(ruin.id);
    dry.mockRestore();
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
  test('すべての集落が落ちても世界は続く：最後の集落が落ちた日を記録し、知らせを出す', () => {
    const g = newGame(12346);
    // 主人公の死の知らせは上書きしないので、ここでは主人公の死を待たずに確かめる。
    knockDown(g);
    g.lifeOver = null;
    for (const s of g.settlements) killAll(g, s);
    expect(g.settlements.every((s) => s.fallen || s.holy)).toBe(true);
    expect(g.emptySince).toBe(g.clock.day);
    expect(g.banner?.text).toBe('聖都を残して、集落はすべて落ちた');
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


test('畑の索引は建物の追加・撤去と昔の景色への切り替えに追従し、建物の順と参照を保つ', () => {
  const g = newGame();
  const check = () => {
    const all = g.buildings.filter((b) => b.type === 'farm');
    const farms = g.farms();
    expect(farms.length).toBe(all.length);
    all.forEach((b, i) => expect(farms[i]).toBe(b));
  };
  check();
  const b = g.addBuilding(g.home, 'farm', g.home.x, g.home.y, 0, false);
  check();
  b.broken = true;
  const now = g.swapBuildings([b]);
  check();
  g.swapBuildings(now);
  check();
  g.removeBuilding(b);
  check();
});
