// NPC の騎士と、プレイヤーだけの役目を NPC にも広げること（設計書 §26 I・J・§29）。
import { chapelOf } from '../../src/game/settlement';
import { setChapelTier, WOOD_CHAPEL, STONE_CHAPEL } from '../../src/game/buildings';
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Npc from '../../src/game/npc';
import * as Miasma from '../../src/game/miasma';
import * as Records from '../../src/game/records';
import * as Ex from '../../src/game/expedition';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import * as Village from '../../src/game/village';
import * as Oath from '../../src/game/oath';
import * as Life from '../../src/game/life';
import * as Travel from '../../src/game/travel';
import { newGame, run, toDay, addAdults, noRaids, slayLord, fencedOf, campOf, knightOf, jumpToDusk, teleport } from '../helpers/game';
import { N_BLOCK } from '../../src/world/world';
import { cellCenter, findPath, residentPassable, standCell } from '../../src/world/nav';
import { CELL, RAID_RANGE } from '../../src/game/constants';
import { dayLen } from '../../src/game/time';
const dayLenOf = (g: Game) => dayLen(g.cal, g.clock.day);

function village(g: Game) {
  const s = fencedOf(g);
  return { s, n: knightOf(g, s)! };
}

describe('NPC の騎士も、名前と身の上を持つ住民（§26 I）', () => {
  test('始まりからの騎士は、誓いを立てた住民として世界にいる。集落の人数に数える（§29）', () => {
    const g = newGame();
    const { s, n } = village(g);
    const r = Npc.residentOf(g, n)!;
    expect(r).toBeDefined();
    expect(r.job).toBe('knight');
    expect(r.name).toBe(n.name);
    expect(g.rOf(s)).toContain(r);
    // 聖堂の剣と鎧（鍛冶場の一段目の剣・二段目の鎧と同じ強さ）を持ち、体は見張りと同じ。
    expect(n.gear.sword).toBe(1);
    expect(n.gear.armor).toBe(1);
    expect(n.maxHp).toBe(70);
  });

  test('騎士が倒れれば、その人の一生も終わる。倒れた所に亡骸が残り、もう目覚めない', () => {
    const g = newGame();
    const { s, n } = village(g);
    const r = Npc.residentOf(g, n)!;
    const corpses = g.corpses.length;
    Npc.hurtNpc(g, n, 9999, 'skeleton');
    expect(r.alive).toBe(false);
    expect(n.gone).toBe(true);
    expect(g.corpses.length).toBe(corpses + 1);
    expect(knightOf(g, s)).toBeUndefined();
    Npc.onDusk(g);
    Npc.onDawn(g);
    expect(n.gone).toBe(true);
  });

  test('騎士の住民が老いや病で死ねば、騎士の体も動かなくなる', () => {
    const g = newGame();
    const { s, n } = village(g);
    Residents.die(g, Npc.residentOf(g, n)!, '老衰');
    expect(n.gone).toBe(true);
    expect(knightOf(g, s)).toBeUndefined();
  });
});

describe('騎士の傷の癒え方（§39）', () => {
  test('騎士の傷も、腹が満ちていれば少しずつ癒える（司祭がいなくても）', () => {
    const g = newGame();
    noRaids(g);
    const { s, n } = village(g);
    for (const r of g.rOf(s)) if (r.job === 'priest') r.job = 'farmer';
    Npc.residentOf(g, n)!.satiety = 100;
    n.hp = 40;
    run(g, 60);
    expect(n.hp).toBeGreaterThan(40);
  });

  test('深手で聖堂の前に退いた騎士は、家に籠もった夜と同じ速さで癒える', () => {
    const g = newGame();
    noRaids(g);
    const { s, n } = village(g);
    for (const r of g.rOf(s)) if (r.job === 'priest') r.job = 'farmer';
    jumpToDusk(g);
    n.hp = 10;
    const d = g.clock.day;
    run(g, 1200, { each: () => { Npc.residentOf(g, n)!.satiety = 100; }, until: () => g.clock.day > d });
    // 聖堂まで歩く間は外の速さなので、一晩の 3 割（21）より少し少ない。
    expect(n.hp).toBeGreaterThan(10 + 0.25 * n.maxHp);
  });

  test('昼に、司祭が傷ついた騎士を診る', () => {
    const g = newGame();
    noRaids(g);
    const { s, n } = village(g);
    n.assaultDay = 1e9; // 祭壇へ挑みに出ず、集落に留まる
    teleport(g, s.x, s.y + 60);
    toDay(g);
    n.hp = 30;
    // 診てもらう間に、さまよう死者と斬り合って傷を増やさないように。
    expect(run(g, 120, { each: () => { g.undead.length = 0; }, until: () => n.hp > 30 + 0.3 * n.maxHp })).toBe(true);
  });

  test('数字で進める集落でも、司祭が騎士の体の傷を診る', () => {
    const g = newGame();
    const { s, n } = village(g);
    g.detailed.delete(s.id);
    if (!g.rOf(s).some((r) => r.job === 'priest' || r.job === 'herbalist')) g.rOf(s).find((r) => r.age >= 15 && r.job !== 'knight')!.job = 'priest';
    n.hp = 20;
    Life.abstractTick(g, s, 10);
    expect(n.hp).toBeGreaterThan(20);
  });

  test('数字で進める集落では腹が減らないので、腹の記録が低いままでも騎士の傷は癒える', () => {
    const g = newGame();
    noRaids(g);
    const { s, n } = village(g);
    g.detailed.delete(s.id);
    Npc.residentOf(g, n)!.satiety = 10;
    n.hp = 40;
    Npc.update(g, 10);
    expect(n.hp).toBeGreaterThan(40);
  });
});

describe('儀式で騎士になる住民（§26 I）', () => {
  test('騎士のいない集落では、戦う技の高い独り身の大人が、まれに自分から誓いを立てる', () => {
    const g = newGame();
    noRaids(g);
    const s = campOf(g);
    setChapelTier(chapelOf(g, s)!, WOOD_CHAPEL); // 祈りの場では誓えない（§55）
    const [w] = addAdults(g, s, 6);
    for (const o of g.rOf(s)) o.skills = { ...o.skills, fight: 5 };
    w.skills = { ...w.skills, fight: 45 };
    w.spouseId = null;
    s.knightGoneDay = g.clock.day - 5;
    for (let i = 0; i < 60 && !knightOf(g, s); i++) Npc.ritual(g);
    const k = knightOf(g, s)!;
    expect(k).toBeDefined();
    expect(k.rid).toBe(w.id);
    expect(w.job).toBe('knight');
    // 誓えば、聖堂の剣と鎧を授かる。
    expect(k.gear.sword).toBe(1);
    expect(k.gear.armor).toBe(1);
  });

  test('夜明けに建物の中で誓った住民は、建物を出て騎士の体で動く（中にいる記録を残さない）', () => {
    const g = newGame();
    noRaids(g);
    const s = campOf(g);
    setChapelTier(chapelOf(g, s)!, WOOD_CHAPEL); // 祈りの場では誓えない（§55）
    const [w] = addAdults(g, s, 6);
    for (const o of g.rOf(s)) o.skills = { ...o.skills, fight: 5 };
    w.skills = { ...w.skills, fight: 45 };
    w.spouseId = null;
    s.knightGoneDay = g.clock.day - 5;
    const b = g.bOf(s).find((o) => o.type === 'chapel' || o.type === 'house')!;
    Residents.enter(g, w, b);
    for (let i = 0; i < 60 && !knightOf(g, s); i++) Npc.ritual(g);
    expect(knightOf(g, s)?.rid).toBe(w.id);
    // 騎士の住民は一人ずつの規則で動かさないので、中にいる記録が残ると、ずっと中にいることになる。
    // 司祭は体を見て診に行こうとし、住民の記録を見てやめる、を繰り返していた。
    expect(w.inside).toBeNull();
    expect(b.occupants).not.toContain(w.id);
  });

  test('高い所にいる見張りが誓えば、台を降りてから騎士の体で動く（高い所の記録を残さない）', () => {
    const g = newGame();
    noRaids(g);
    const s = campOf(g);
    const [w] = addAdults(g, s, 1);
    const foot = { x: w.x, y: w.y + 6 };
    g.watchPerch.set(w.id, { at: foot, perch: { foot } as never, h: 1, up: true });
    Npc.create(g, s, w);
    expect(g.watchPerch.has(w.id)).toBe(false);
    expect(w.y).toBe(foot.y);
  });

  test('聖堂に誓えるのは、大人 8 人ごとに一人まで。主人公が騎士でも、空きがあれば住民も誓う（§29）', () => {
    const g = newGame();
    noRaids(g);
    addAdults(g, g.home, 6);
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.skills = { ...o.skills, fight: 60 }; o.spouseId = null; }
    g.home.knightGoneDay = g.clock.day - 5;
    // 大人が 8〜15 人なら一人まで：主人公が誓っているので、もう空きがない。
    expect(Oath.oathCap(g, g.home)).toBe(1);
    for (let i = 0; i < 60; i++) Npc.ritual(g);
    expect(Oath.knightsOf(g, g.home)).toHaveLength(0);
    // 大人が 16 人を越えれば二人まで：住民の一人が誓う。
    addAdults(g, g.home, 8);
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.skills = { ...o.skills, fight: 60 }; o.spouseId = null; o.children = []; }
    expect(Oath.oathCap(g, g.home)).toBe(2);
    for (let i = 0; i < 60; i++) Npc.ritual(g);
    expect(Oath.knightsOf(g, g.home)).toHaveLength(1);
    expect(Oath.swornCount(g, g.home)).toBe(2);
  });
});

describe('NPC の騎士が強くなる（§26 J）', () => {
  test('鍛冶場のある集落は、鉄が余れば騎士の武具を打つ', () => {
    const g = newGame();
    const { s, n } = village(g);
    const spot = findSpot(g, s, 'smithy')!;
    const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
    Residents.completed(g, b, null);
    b.tier = 3;
    if (!g.rOf(s).some((r) => r.job === 'blacksmith')) g.rOf(s).find((r) => r.age >= 15 && r.job === 'gatherer')!.job = 'blacksmith';
    s.stock.iron = 40;
    Npc.armKnights(g);
    expect(s.forge?.npc).toBe(n.id);
    const slot = s.forge!.slot, level = s.forge!.level;
    Ex.forgeWork(g, s, 1e6);
    expect(n.gear[slot]).toBe(level);
    expect(g.body.gear[slot]).toBe(slot === 'shield' ? 0 : 1); // 主人公の騎士の武具（聖堂の剣と鎧）は変わらない
  });

  test('「戦う」の技と連れていく見張りで、挑める強さが上がる', () => {
    const g = newGame();
    const { s, n } = village(g);
    const base = Miasma.npcPower(g, s, n.gear, { rid: n.rid, escort: 0 });
    Npc.residentOf(g, n)!.skills!.fight = 80;
    expect(Miasma.npcPower(g, s, n.gear, { rid: n.rid, escort: 2 })).toBeGreaterThan(base + 0.3);
  });

  test('挑む祭壇は、自分の集落へ死者を送ってくる所を先に選ぶ', () => {
    const g = newGame();
    const { s } = village(g);
    // 世界の並びによらず、いちばん近い祭壇を、死者を送ってくる所（1000 以内）へ寄せる。
    const sources = g.world.sites.filter((o) => Miasma.sourceUp(g, o)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y));
    sources[0].x = s.x + 600; sources[0].y = s.y;
    const t = Miasma.assaultTarget(g, s, 99);
    expect(t).toBeDefined();
    expect(Math.hypot(t!.x - s.x, t!.y - s.y)).toBeLessThan(1000);
  });

  test('前の晩に人を失った・感染者がいる時は、集落を留守にしない', () => {
    const g = newGame();
    const { s, n } = village(g);
    Npc.residentOf(g, n)!.skills!.fight = 100;
    n.gear = { sword: 2, armor: 2, shield: 1 };
    s.lossDay = g.clock.day - 1; // 前の晩（人を失った日は、その夜の日付で記録する）
    n.assaultDay = -99;
    // ほかの集落の騎士の挑みは数えない（広い世界では騎士のいる集落がいくつもある）。
    const rid = Npc.residentOf(g, n)!.id;
    const mine = () => g.deeds.filter((d) => d.kind === 'altar' && d.byRid === rid).length;
    const before = mine();
    for (let i = 0; i < 10; i++) Npc.abstractAssault(g);
    expect(mine()).toBe(before);
  });

  test('遠くの集落の騎士も、主人公が挑む先のそばにいる間は数字で挑まない。離れれば挑む', () => {
    const g = newGame();
    const { s, n } = village(g);
    Npc.residentOf(g, n)!.skills!.fight = 100;
    n.gear = { sword: 3, armor: 3, shield: 2 };
    s.lossDay = undefined;
    g.detailed.delete(s.id);
    const st = Npc.knightTarget(g, n, s)!;
    expect(st).toBeDefined();
    const rid = Npc.residentOf(g, n)!.id;
    const mine = () => g.deeds.some((d) => d.kind === 'altar' && d.site === st.id && d.byRid === rid);
    g.body.x = st.sourceX + 60; g.body.y = st.sourceY + 60;
    for (let i = 0; i < 40; i++) { n.assaultDay = -99; n.hp = n.maxHp; Npc.abstractAssault(g); }
    expect(mine()).toBe(false);
    g.body.x = st.sourceX + 420; g.body.y = st.sourceY;
    for (let i = 0; i < 40 && !mine(); i++) { n.assaultDay = -99; n.hp = n.maxHp; Npc.abstractAssault(g); }
    expect(mine()).toBe(true);
  });
});

describe('騎士のいない集落の見張りも祭壇に挑む（§29）', () => {
  test('「戦う」60 以上の見張りがいれば、ほかの見張りを率いて挑み、勝てば祭壇を砕く', () => {
    const g = newGame();
    const s = campOf(g);
    const ws = addAdults(g, s, 8).filter((r) => r.job === 'watchman');
    while (ws.length < 3) { const w = g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y + 40); ws.push(w); }
    g.residentsChanged();
    for (const w of ws) { w.skills = { ...w.skills, fight: 100 }; w.hp = 100; }
    s.lossDay = undefined;
    // 騎士の剣と鎧がない分、騎士より一段弱く数える。
    const lead = Npc.watchLeader(g, s)!;
    expect(lead).toBeDefined();
    const knightPower = Miasma.npcPower(g, s, { sword: 1, armor: 1, shield: 0 }, { rid: lead.id, escort: 2 });
    const watchPower = Miasma.npcPower(g, s, { sword: 0, armor: 0, shield: 0 }, { rid: lead.id, escort: 2 });
    expect(watchPower).toBeLessThan(knightPower);
    const before = g.deeds.filter((d) => d.kind === 'altar').length;
    for (let i = 0; i < 40 && g.deeds.filter((d) => d.kind === 'altar').length === before; i++) { s.watchAssaultDay = -99; Npc.watchAssault(g); }
    expect(g.deeds.filter((d) => d.kind === 'altar').length).toBeGreaterThan(before);
    // 砕いたのは見張りとして残り、本人は自分のことを人ごとのようには語らない。
    const deed = g.deeds.filter((d) => d.kind === 'altar').at(-1)!;
    const by = g.resident(deed.byRid ?? null)!;
    expect(by.job).toBe('watchman');
    expect(deed.byWatch).toBe(true);
    expect(Records.memoryLines(g, s, by).some((l) => l.includes(by.name))).toBe(false);
  });

  test('主人公が挑む先のそばにいる間は、見張りは数字で挑まない（火の場面を飛ばさない）。離れれば挑む', () => {
    const g = newGame();
    const s = campOf(g);
    const ws = addAdults(g, s, 8).filter((r) => r.job === 'watchman');
    while (ws.length < 3) { const w = g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y + 40); ws.push(w); }
    g.residentsChanged();
    for (const w of ws) { w.skills = { ...w.skills, fight: 100 }; w.hp = 100; }
    s.lossDay = undefined;
    const st = Npc.watchPlan(g, s)!.st;
    const altarAt = () => g.deeds.some((d) => d.kind === 'altar' && d.site === st.id);
    g.body.x = st.sourceX + 60; g.body.y = st.sourceY + 60;
    for (let i = 0; i < 40; i++) { s.watchAssaultDay = -99; Npc.watchAssault(g); }
    expect(altarAt()).toBe(false);
    expect(Miasma.sourceUp(g, st)).toBe(true);
    // 400 より離れていれば挑む。起きたまま残った主がいても、主からも離れていれば挑む
    // （集落で寝ている主人公や、一度主を起こして立ち去った主人公が、祭壇への挑戦を止め続けない）。
    const lord = g.spawnUndead('sourcelord', st.sourceX, st.sourceY, st.id);
    lord.leash = st.id;
    expect(Ex.lordOf(g, st.id)).toBe(lord);
    g.body.x = st.sourceX + 420; g.body.y = st.sourceY;
    for (let i = 0; i < 40 && !altarAt(); i++) { s.watchAssaultDay = -99; Npc.watchAssault(g); }
    expect(altarAt()).toBe(true);
  });

  test('祭壇の近い集落の柵の内にいるだけの主人公は、見張りの挑戦を止めない', () => {
    const g = newGame();
    const s = campOf(g);
    const ws = addAdults(g, s, 8).filter((r) => r.job === 'watchman');
    while (ws.length < 3) { const w = g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y + 40); ws.push(w); }
    g.residentsChanged();
    for (const w of ws) { w.skills = { ...w.skills, fight: 100 }; w.hp = 100; }
    s.lossDay = undefined;
    const st = Npc.watchPlan(g, s)!.st;
    // 主人公は集落の真ん中に立ち、穢れの元はその 300 先にある（主は起きていない）。
    const home = g.home;
    g.body.x = home.x; g.body.y = home.y;
    st.sourceX = home.x + 300; st.sourceY = home.y;
    const altarAt = () => g.deeds.some((d) => d.kind === 'altar' && d.site === st.id);
    for (let i = 0; i < 40 && !altarAt(); i++) { s.watchAssaultDay = -99; Npc.watchAssault(g); }
    expect(altarAt()).toBe(true);
  });

  test('「戦う」が 60 に届かない見張りしかいなければ挑まない', () => {
    const g = newGame();
    const s = campOf(g);
    for (const r of g.rOf(s)) r.skills = { ...r.skills, fight: 20 };
    expect(Npc.watchLeader(g, s)).toBeUndefined();
  });
});

describe('鉄を運ぶのはプレイヤーだけではない（§26 I）', () => {
  /** 騎士のいる集落のうち、取りに行ける範囲（RAID_RANGE）に廃村があるもの（どの集落かは世界の並びで変わる）。 */
  const ironVillage = (g: Game) => {
    const nearestRuinD = (o: Settlement) => Math.min(...g.world.sites.filter((t) => t.kind === 'ruin').map((t) => Math.hypot(t.x - o.x, t.y - o.y)));
    return g.settlements.find((o) => o.id !== g.homeSid && Oath.knightsOf(g, o).length > 0 && nearestRuinD(o) < RAID_RANGE * 0.9);
  };
  /** そういう集落のある世界（シード 3 から順に探す）。 */
  const ironSeed = (() => { for (let sd = 3; sd < 40; sd++) if (ironVillage(newGame(sd))) return sd; throw new Error('鉄を取りに行ける集落のある世界がない'); })();
  const ironGame = () => newGame(ironSeed);
  /** 騎士の集落に鍛冶場と鍛冶屋を置き、鉄を空にし、近くに鉄の残る鎮まった廃村を作る。 */
  function needsIron(g: Game) {
    const s = ironVillage(g)!;
    const n = knightOf(g, s)!;
    const p = findSpot(g, s, 'smithy');
    const sm = g.bOf(s).find((b) => b.type === 'smithy') ?? g.addBuilding(s, 'smithy', p!.x, p!.y, 0, true);
    sm.progress = 1;
    sm.tier = 3; // 騎士の次の武具は二段目より上で打つ
    if (!g.rOf(s).some((r) => r.job === 'blacksmith' && r.age >= 15)) addAdults(g, s, 1)[0].job = 'blacksmith';
    s.stock.iron = 0;
    const ruin = g.world.sites.filter((o) => o.kind === 'ruin').sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
    slayLord(g, ruin);
    g.world.piles.forEach((q, i) => { if (q.siteId === ruin.id) g.piles[i] = 9; });
    return { s, n, ruin };
  }
  const ironAt = (g: Game, site: number) => g.world.piles.reduce((a, q, i) => a + (q.siteId === site ? g.piles[i] : 0), 0);

  test('数字で進める集落の騎士は、武具を打つ鉄が足りなければ、鎮まった廃村から持ち帰ったことにする', () => {
    const g = ironGame();
    const { s, ruin } = needsIron(g);
    expect(Npc.ironWanted(g, s)).toBeGreaterThan(0);
    g.detailed.delete(s.id);
    const before = ironAt(g, ruin.id);
    for (let i = 0; i < 40 && s.stock.iron === 0; i++) Npc.haulIron(g);
    expect(s.stock.iron).toBeGreaterThan(0);
    expect(ironAt(g, ruin.id)).toBeLessThan(before);
  });

  test('鉄が足りていれば、取りに行かない', () => {
    const g = ironGame();
    const { s } = needsIron(g);
    s.stock.iron = 500;
    expect(Npc.ironWanted(g, s)).toBe(0);
    g.detailed.delete(s.id);
    for (let i = 0; i < 40; i++) Npc.haulIron(g);
    expect(s.stock.iron).toBe(500);
  });

  test('鍛冶場で武具を打っている最中は、鉄を取りに行かない（打ち上がるまで待つ）', () => {
    const g = ironGame();
    const { s, n } = needsIron(g);
    expect(Npc.ironWanted(g, s)).toBeGreaterThan(0);
    s.forge = { npc: n.id, slot: 'sword', level: n.gear.sword + 1, t: 0, total: 100 };
    expect(Npc.ironWanted(g, s)).toBe(0);
  });

  test('鉄を担いだ騎士が倒れると、鉄はその場に落ちる。集落が畳まれる時は、担いでいた分を納めて鉄取りを終える', () => {
    const g = ironGame();
    const { s, n, ruin } = needsIron(g);
    n.haul = { site: ruin.id, phase: 2, t: 0, got: 7 };
    Npc.fold(g, s);
    expect(n.haul).toBeUndefined();
    expect(s.stock.iron).toBe(7);
    n.haul = { site: ruin.id, phase: 2, t: 0, got: 5 };
    const drops = g.drops.length;
    Npc.fall(g, n, 'テスト');
    expect(g.drops.slice(drops).some((d) => d.load.iron === 5)).toBe(true);
  });

  test('鉄を担いだ騎士が、戦い以外（老衰など）で死んでも、鉄はその場に落ちる', () => {
    const g = ironGame();
    const { n, ruin } = needsIron(g);
    n.haul = { site: ruin.id, phase: 2, t: 0, got: 6 };
    const drops = g.drops.length;
    Residents.die(g, Npc.residentOf(g, n)!, '老衰');
    expect(n.gone).toBe(true);
    expect(g.drops.slice(drops).some((d) => d.load.iron === 6)).toBe(true);
  });

  test('一人ずつ動かしている集落の騎士は、午後に廃村まで歩いて掘り、鉄を担いで戻って納める', () => {
    const g = ironGame();
    noRaids(g);
    toDay(g);
    const { s, n, ruin } = needsIron(g);
    teleport(g, s.x, s.y + 60);
    expect(g.detailed.has(s.id)).toBe(true);
    // 往復できる近さに廃村を寄せる。寄せた先が崖や水なら掘りに行けないので、山の前（掘る時に立つ所）がどれも歩けて、
    // 騎士から道が引ける向きを探す。
    const piles = g.world.piles.filter((q) => q.siteId === ruin.id);
    const spotsAt = (x: number, y: number) => piles.map((q) => ({ x: x + (q.x % 30), y: y + (q.y % 20) }));
    const reachable = (x: number, y: number) => spotsAt(x, y).every((p) =>
      residentPassable(g.world, g.world.cellOf(p.x, p.y + 10)) && findPath(g.world, n.x, n.y, p.x, p.y + 10, -1, 20000) != null);
    let to: { x: number; y: number } | undefined;
    for (let i = 0; i < 24 && !to; i++) {
      const a = (i / 24) * Math.PI * 2, x = s.x + Math.cos(a) * 500, y = s.y + Math.sin(a) * 500;
      if (reachable(x, y)) to = { x, y };
    }
    expect(to).toBeDefined();
    const spots = spotsAt(to!.x, to!.y);
    ruin.x = to!.x; ruin.y = to!.y;
    piles.forEach((q, i) => { q.x = spots[i].x; q.y = spots[i].y; });
    g.clock.t = dayLenOf(g) * 0.4;
    // 祭壇への挑戦は済ませた日にする（挑んで深手を負うと、鉄は取りに行かない）。
    n.assault = undefined; n.assaultDay = g.clock.day; n.patrol = -1; n.patrolDay = g.clock.day; n.hp = n.maxHp;
    const before = ironAt(g, ruin.id);
    let far = 0, carried = false, phase = n.haul?.phase, endHit: boolean | null = null;
    const frames = new Set<number>();
    run(g, 200, {
      each: () => { g.sfx.length = 0; },
      until: () => {
        far = Math.max(far, Math.hypot(n.x - s.x, n.y - s.y));
        if (Npc.digFrame(g, n) >= 0) frames.add(Npc.digFrame(g, n));
        // 掘り終えて鉄を担ぐのは、つるはしが当たった刻み。
        if (phase === 1 && n.haul?.phase === 2) endHit = g.sfx.some((e) => e.name === 'mine');
        phase = n.haul?.phase;
        if (n.haul?.phase === 2 && n.haul.got > 0) carried = true;
        return carried && !n.haul;
      },
    });
    expect(far).toBeGreaterThan(300);
    expect(carried).toBe(true);
    expect([...frames].sort()).toEqual([0, 1, 2, 3]); // 掘る間は、つるはしを振る働く姿
    expect(endHit).toBe(true);
    expect(s.stock.iron).toBeGreaterThan(0);
    expect(ironAt(g, ruin.id)).toBeLessThan(before);
  });
});

describe('掘る姿', () => {
  test('掘りかけで山から押し離された騎士も、夜になったら廃村へ戻らず集落へ帰る', () => {
    const g = newGame(3);
    noRaids(g);
    const { s, n } = village(g);
    teleport(g, s.x, s.y + 60);
    jumpToDusk(g);
    run(g, 2);
    expect(g.night).toBe(true);
    n.assault = undefined; n.assaultDay = g.clock.day; n.patrol = -1; n.patrolDay = g.clock.day;
    n.haul = { site: 0, phase: 0, t: 2, got: 0 };
    run(g, 0.5);
    expect(n.haul?.phase ?? 2).toBe(2);
  });

  test('廃村の山のそばで敵と戦っている騎士は、掘る途中でも、つるはしを振る姿で描かない', () => {
    const g = newGame(3);
    noRaids(g);
    toDay(g);
    const { s, n } = village(g);
    teleport(g, s.x, s.y + 60);
    n.assault = undefined; n.assaultDay = g.clock.day; n.patrol = -1; n.patrolDay = g.clock.day;
    n.haul = { site: 0, phase: 1, t: 1, got: 0 };
    const u = g.spawnUndead('zombie', n.x + 16, n.y, -1);
    let dug = 0, ticks = 0;
    run(g, 3, { each: () => { u.hp = 1e5; n.hp = n.maxHp; }, until: () => { ticks++; if (Npc.digFrame(g, n) >= 0) dug++; return false; } });
    expect(ticks).toBeGreaterThan(10);
    expect(dug).toBe(0);
  });
});

describe('騎士のいる集落は、鍛冶場を自分で建てて育てる（§26 J）', () => {
  test('倉があって人が足りれば鍛冶場を建てる', () => {
    const g = newGame();
    const { s } = village(g);
    for (const b of g.bOf(s).filter((o) => o.type === 'smithy')) g.removeBuilding(b);
    if (!g.bOf(s).some((b) => b.type === 'storehouse')) { const p = findSpot(g, s, 'storehouse')!; g.addBuilding(s, 'storehouse', p.x, p.y, 0, true).progress = 1; }
    if (g.rOf(s).length < 6) addAdults(g, s, 6 - g.rOf(s).length);
    s.stock.wood = 400; s.stock.stone = 400; s.stock.food = 400;
    let planned = false;
    for (let i = 0; i < 30 && !planned; i++) {
      const b = Village.chooseConstruction(g, s);
      if (!b) break;
      if (b.type === 'smithy') planned = true; else b.progress = 1; // ほかの物は建ったことにして次へ
    }
    expect(planned).toBe(true);
  });

  test('騎士が主人公だけの集落も、主人公の次の武具に要れば鍛冶場を自分で増築する', () => {
    const g = newGame(); // 騎士の生まれ：主人公が始まりの町のただ一人の騎士
    const s = g.home;
    expect(g.npcs.some((n) => n.sid === s.id && !n.gone)).toBe(false);
    for (const b of g.bOf(s).filter((o) => o.type === 'smithy')) g.removeBuilding(b);
    const sm = g.addBuilding(s, 'smithy', s.x + 60, s.y + 60, 0, true);
    sm.progress = 1; sm.tier = 1;
    // 一段目では、主人公の次の武具はどれも打てない。
    expect(Ex.knightsNeedTier(g, s)).toBe(true);
    s.stock.stone = 400; s.stock.iron = 50; s.stock.wood = 400; s.stock.food = 400;
    let up = false;
    for (let i = 0; i < 80 && !up; i++) {
      const b = Village.chooseConstruction(g, s);
      if (!b) break;
      if (b === sm && sm.upgrade) up = true; else { b.progress = 1; b.hp = b.maxHp; b.broken = false; } // 直す物も直ったことにして次へ
    }
    expect(up).toBe(true);
  });

  test('主人公の頼まれていない武具が今の段で打てても、NPC の騎士に要れば増築する', () => {
    const g = newGame(); // 騎士の生まれ
    const s = g.home;
    const { n } = village(g);
    n.sid = s.id;
    n.gear = { sword: 1, armor: 1, shield: 1 }; // 二段目までの物はそろった（次は三段目）
    for (const b of g.bOf(s).filter((o) => o.type === 'smithy')) g.removeBuilding(b);
    const sm = g.addBuilding(s, 'smithy', s.x + 60, s.y + 60, 0, true);
    sm.progress = 1; sm.tier = 2;
    g.body.gear.shield = 0; // 主人公の補強した盾（二段目）は打てるが、頼まれていない
    expect(Ex.knightsNeedTier(g, s)).toBe(true);
  });

  test('石と鉄がそろえば鍛冶場を増築する。鉄が足りなければ、騎士が取りに行く鉄に数える', () => {
    const g = newGame();
    const { s } = village(g);
    const p = findSpot(g, s, 'smithy')!;
    const sm = g.bOf(s).find((b) => b.type === 'smithy') ?? g.addBuilding(s, 'smithy', p.x, p.y, 0, true);
    sm.progress = 1; sm.tier = 1; sm.upgrade = undefined;
    setChapelTier(chapelOf(g, s)!, STONE_CHAPEL); // 石を聖堂の建て替えに回さない
    if (!g.rOf(s).some((r) => r.job === 'blacksmith' && r.age >= 15)) addAdults(g, s, 1)[0].job = 'blacksmith';
    // 一段目では騎士の次の武具は打てない：増築に要る鉄が足りなければ、それを取りに行く鉄に数える。
    s.stock.stone = 400; s.stock.iron = 0;
    expect(Npc.ironWanted(g, s)).toBeGreaterThan(0);
    // 鉄もそろえば、増築を始める。
    s.stock.iron = 50; s.stock.wood = 400; s.stock.food = 400;
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      const b = Village.chooseConstruction(g, s);
      if (!b) break;
      if (b === sm && sm.upgrade) up = true; else b.progress = 1;
    }
    expect(up).toBe(true);
    // 始めた時に払う（払う前に鉄を武具に使われて、払えない増築が残らないように）。
    expect(sm.upgrade!.supplied).toBe(true);
    expect(s.stock.iron).toBe(40);
  });
});

describe('騎士が、集落を出ていく人に付き添う（§26 I）', () => {
  test('手の空いた騎士は、その日に出た行商人のそばを歩き、集落から離れた所まで来たら戻る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, n } = village(g);
    teleport(g, s.x, s.y + 60);
    n.assault = undefined; n.assaultDay = g.clock.day; n.patrol = -1; n.patrolDay = g.clock.day; n.ironDay = g.clock.day; n.hp = n.maxHp;
    const to = g.settlements.find((o) => o !== s && !o.fallen)!;
    const r = addAdults(g, s, 1)[0];
    r.x = s.x; r.y = s.y;
    Travel.startTrip(g, r, 'peddler', to, to.x, to.y);
    let guarded = false, near = 0, released = false;
    run(g, 120, { until: () => {
      if (n.guardRid === r.id) { guarded = true; if (Math.hypot(n.x - r.x, n.y - r.y) < 60) near++; }
      if (guarded && n.guardRid == null) released = true;
      return released;
    } });
    expect(guarded).toBe(true);
    expect(near).toBeGreaterThan(30);
    expect(released).toBe(true);
  });
});

/** 主のいる場所（主は名のある場所にだけいる。特別な場所の主で見る）。 */
const lordSite = (g: Game) => g.world.sites.find((o) => Miasma.sourceUp(g, o) && o.kind === 'special' && o.special !== 'bridge')!;

describe('主人公が NPC の騎士の挑戦に加わる（§26 J）', () => {
  test('主人公がそばにいれば、着いた所で本当に斬り合い、主が起きる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, n } = village(g);
    const st = lordSite(g);
    // 祭壇の前に騎士と主人公を置き、挑ませる。
    g.siteState[st.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(st); // 穢れの元は大きいので、その前の立てる所から測る
    g.body.x = f.x + 30; g.body.y = f.y + 110;
    // LODが落ち着いてから、騎士を祭壇の前に置いて挑ませる。
    run(g, 1.5);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x; n.y = f.y;
    n.assault = st.id;
    run(g, 2);
    expect(n.duel).toBe(st.id);
    void s;
    run(g, 4);
    expect(Ex.lordOf(g, st.id)).toBeDefined();
  });

  test('主のいない場所では、番人がいなくなると、騎士が穢れの元の前に木を積んで火に送る（§51）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { n } = village(g);
    const st = g.world.sites.find((o) => Miasma.sourceUp(g, o) && !Ex.hasLord(g, o))!;
    for (const o of g.settlements) g.detailed.add(o.id); // できごとの欄に出る時で見る
    g.siteState[st.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(st);
    g.body.x = f.x + 30; g.body.y = f.y + 110;
    run(g, 1.5);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x; n.y = f.y;
    n.assault = st.id;
    const lit = run(g, 12, { until: () => g.siteState[st.id].remains?.pyre != null });
    expect(lit).toBe(true);
    expect(Ex.lordOf(g, st.id)).toBeUndefined();
    expect(g.siteState[st.id].remains?.bare).toBe(true);
    expect(Miasma.calming(g, st)).toBe(true);
    run(g, Miasma.PYRE_TIME + 1);
    expect(g.deeds.some((d) => d.kind === 'pyre' && d.site === st.id && d.by === `騎士${n.name}`)).toBe(true);
    // 退けたことと送ったことは、それぞれ一度だけ知らされる。
    const said = g.log.map((e) => e.text).filter((t) => t.includes(n.name) && t.includes(st.name));
    expect(said.filter((t) => t.includes('火に送った'))).toHaveLength(1);
    expect(g.deeds.find((d) => d.kind === 'altar' && d.site === st.id)?.withHero).toBe(true);
  });

  test('主人公のそばの廃村が浄化済みでも、別の廃村に挑む騎士の前には番人が現れる', () => {
    const g = newGame();
    const { n } = village(g);
    const [first, next] = g.world.sites.filter((o) => o.kind === 'ruin' && Miasma.sourceUp(g, o) && !Ex.hasLord(g, o));
    first.purified = true;
    teleport(g, first.x, first.y);
    n.duel = next.id;
    n.x = next.x; n.y = next.y;
    expect(Ex.siteGuards(g, next)).toHaveLength(0);
    Ex.update(g);
    expect(Ex.siteGuards(g, first)).toHaveLength(0);
    expect(Ex.siteGuards(g, next).length).toBeGreaterThan(0);
  });

  test('主のいない場所で、手の届かない所に番人が残れば、騎士はそちらへ向かう', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { n } = village(g);
    const st = g.world.sites.find((o) => Miasma.sourceUp(g, o) && !Ex.hasLord(g, o))!;
    const f = g.world.sourceFront(st);
    teleport(g, f.x, f.y + 40);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x; n.y = f.y + 6;
    n.duel = st.id;
    // 番人を一体、持ち場に縛って、騎士の狙う間合いの外に置く。
    const u = g.spawnUndead('zombie', f.x, f.y, st.id);
    u.leash = st.id;
    for (let d = 200; d < 400; d += 10) {
      const x = f.x + d, y = f.y;
      if (Residents.canStand(g, x, y)) { u.x = x; u.y = y; break; }
    }
    u.anchor = { x: u.x, y: u.y, r: 10 };
    const d0 = Math.hypot(n.x - u.x, n.y - u.y);
    run(g, 4);
    expect(u.deadT > 0 || Math.hypot(n.x - u.x, n.y - u.y) < d0 - 60).toBe(true);
    expect(Miasma.sourceUp(g, st)).toBe(true);
  });

  test('主のいない場所で、共に戦う騎士のそばで主人公が火を付けはじめても、騎士と共に鎮めた手柄にする', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { n } = village(g);
    const st = g.world.sites.find((o) => Miasma.sourceUp(g, o) && !Ex.hasLord(g, o))!;
    const f = g.world.sourceFront(st);
    teleport(g, f.x, f.y + 12);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x + 20; n.y = f.y + 12;
    n.duel = st.id;
    Ex.startKindle(g, st);
    const deed = g.deeds.find((d) => d.kind === 'altar' && d.site === st.id)!;
    expect(deed.by).toBe(n.name);
    expect(deed.withHero).toBe(true);
    expect(g.body.channel?.kind).toBe('pyre');
  });

  test('斬り合いで主を討った騎士は、その骸のそばへ行き、木を積んで火に送る（§51）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { n } = village(g);
    const st = lordSite(g);
    g.siteState[st.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(st);
    g.body.x = f.x + 30; g.body.y = f.y + 110;
    run(g, 1.5);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x; n.y = f.y;
    n.assault = st.id;
    run(g, 6, { until: () => !!Ex.lordOf(g, st.id) });
    const lord = Ex.lordOf(g, st.id)!;
    expect(lord).toBeDefined();
    lord.hp = 0; lord.deadT = 0.01;
    Ex.onLordDown(g, lord, { x: lord.x, y: lord.y }, false);
    expect(g.siteState[st.id].remains).toBeTruthy();
    const lit = run(g, 20, { until: () => g.siteState[st.id].remains?.pyre != null });
    expect(lit).toBe(true);
    run(g, Miasma.PYRE_TIME + 1);
    expect(g.siteState[st.id].remains ?? null).toBeNull();
    expect(g.deeds.some((d) => d.kind === 'pyre' && d.site === st.id && d.by === `騎士${n.name}`)).toBe(true);
  });

  test('斬り合いの最中に主人公がとどめを刺しても、騎士と共に討った手柄にする', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { n } = village(g);
    const st = lordSite(g);
    g.siteState[st.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(st);
    g.body.x = f.x + 30; g.body.y = f.y + 110;
    run(g, 1.5);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x; n.y = f.y;
    n.assault = st.id;
    run(g, 6, { until: () => !!Ex.lordOf(g, st.id) });
    const lord = Ex.lordOf(g, st.id)!;
    lord.hp = 0; lord.deadT = 0.01;
    Ex.onLordDown(g, lord, { x: lord.x, y: lord.y }, true);
    const d = g.deeds.find((o) => o.kind === 'altar' && o.site === st.id)!;
    expect(d.by).toBe(n.name);
    expect(d.byRid).toBe(n.rid);
    expect(d.hero).toBeUndefined();
  });

  test('主人公と共に討った騎士の噂は、一人で鎮めたとは言わない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { n } = village(g);
    const st = lordSite(g);
    g.siteState[st.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(st);
    g.body.x = f.x + 30; g.body.y = f.y + 110;
    run(g, 1.5);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x; n.y = f.y;
    n.assault = st.id;
    run(g, 6, { until: () => !!Ex.lordOf(g, st.id) });
    const lord = Ex.lordOf(g, st.id)!;
    lord.hp = 0; lord.deadT = 0.01;
    Ex.onLordDown(g, lord, { x: lord.x, y: lord.y }, false);
    g.deeds = g.deeds.filter((o) => o.kind === 'altar' && o.site === st.id);
    g.lineBag.length = 0;
    const story = Records.eventStory(g)!;
    expect(story).toContain(`騎士${n.name}様`);
    expect(story).not.toContain('一人で');
  });

  test('斬り合いの途中で主人公が離れていれば、騎士が一人で討ったことにする', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { n } = village(g);
    const st = lordSite(g);
    g.siteState[st.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(st);
    g.body.x = f.x + 30; g.body.y = f.y + 110;
    run(g, 1.5);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = f.x; n.y = f.y;
    n.assault = st.id;
    run(g, 6, { until: () => !!Ex.lordOf(g, st.id) });
    const lord = Ex.lordOf(g, st.id)!;
    lord.hp = 0; lord.deadT = 0.01;
    g.body.x = f.x + 3000;
    Ex.onLordDown(g, lord, { x: lord.x, y: lord.y }, false);
    const d = g.deeds.find((o) => o.kind === 'altar' && o.site === st.id)!;
    expect(d.by).toBe(n.name);
    expect(d.withHero).toBeUndefined();
  });
});

describe('NPC の騎士は、近づけない敵を諦める（§31）', () => {
  /** 夜の柵の村。 */
  function night(g: Game) {
    const { s, n } = village(g);
    noRaids(g);
    toDay(g);
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    run(g, 2);
    g.body.x = s.x; g.body.y = s.y;
    return { s, n };
  }

  test('道はあっても突き当たって歩けない敵は、しばらくで諦める（門を待つ間より長く）', () => {
    const g = newGame();
    const { s, n } = night(g);
    // 敵を、歩けないマスで囲む（人は届かない。敵は動かない）。
    const ux = s.x, uy = s.y - 60;
    for (let y = uy - 24; y <= uy + 24; y += CELL)
      for (let x = ux - 24; x <= ux + 24; x += CELL) {
        g.world.nav[g.world.cellOf(x, y)] = N_BLOCK;
      }
    const u = g.spawnUndead('zombie', ux, uy, -1);
    u.sid = s.id; u.hp = 1e6; u.spd = 0;
    const p = cellCenter(standCell(g.world, s.x + 56, uy));
    n.x = p.x; n.y = p.y; n.path = []; n.pathFor = '';
    let gave = -1;
    const t0 = g.clock.t;
    run(g, Npc.CHASE_STUCK + 6, { each: () => { u.x = ux; u.y = uy; }, until: () => { if (Npc.gaveUpOn(n, u.id)) gave = g.clock.t - t0; return gave >= 0; } });
    expect(gave, '諦めた').toBeGreaterThan(2);
    expect(gave).toBeLessThan(Npc.CHASE_STUCK + 4);
  });
});

describe('騎士の剣の届く所', () => {
  /** 騎士に一振りさせ、向いている先 d の所に動かない骸骨兵を置く。back を渡せば、振りかぶる間に骸骨兵がそこまで下がる。 */
  function strike(d: number, back = d) {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, s.x, s.y);
    run(g, 1);
    const n = knightOf(g, s)!;
    const u = g.spawnUndead('skeleton', n.x + d, n.y, -1);
    u.sid = s.id; u.hp = 1e6; u.spd = 0;
    const hp0 = u.hp, guard0 = u.guard;
    n.facing = 0; n.action = 'attack'; n.actionT = 0; n.hitDone = false;
    const x0 = n.x, y0 = n.y;
    // 剣が振り下ろされる所まで（一振りの終わる前）。騎士も骸骨兵も動かさない。
    run(g, 0.5, { each: () => { n.x = x0; n.y = y0; u.x = x0 + (n.actionT < 0.2 ? d : back); u.y = y0; } });
    expect(n.hitDone, '振り下ろした').toBe(true);
    // 盾で受けられても、構えは削れる。
    return u.hp < hp0 || u.guard < guard0 || u.staggerT > 0;
  }

  test('狙った敵には剣が届く。届く所の際（REACH+7）にいた敵を空振りしない', () => {
    expect(strike(Npc.REACH + 7)).toBe(true);
  });

  test('振りかぶる間に少し下がった敵にも、剣は届く', () => {
    // 騎士は REACH-4 まで寄ってから振り始める。そこから 11 歩ぶん下がっても届く。
    expect(strike(Npc.REACH - 4, Npc.REACH + 7)).toBe(true);
  });
});

describe('止まった騎士の姿（描く姿を引きずらない）', () => {
  test('集落が数字に畳まれて止まった騎士は、歩く姿・剣を振る姿のまま立っていない', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, s.x, s.y);
    run(g, 1);
    const n = knightOf(g, s)!;
    expect(g.detailed.has(s.id)).toBe(true);
    n.moving = true; n.action = 'attack'; n.actionT = 0.1;
    teleport(g, s.x + 5000, s.y);
    expect(g.detailed.has(s.id)).toBe(false);
    expect(n.moving).toBe(false);
    expect(n.action).toBe('none');
  });
});

describe('出立する騎士を見送る人（§41）', () => {
  test('主人公・騎士・倒れ伏した人は見送らない', () => {
    const g = newGame();
    const { s, n } = village(g);
    addAdults(g, s, 3);
    const near = g.rOf(s).filter((o) => o.age >= 15 && o.id !== g.heroRid && o.job !== 'knight');
    for (const o of g.rOf(s)) { o.x = n.x + 2000; o.y = n.y; }
    const [a, b] = near;
    for (const o of [a, b]) { o.x = n.x + 30; o.y = n.y; o.inside = null; o.sayT = 0; }
    a.down = { t: 99, by: 'zombie', raise: 0, since: 0, pool: { x: a.x, y: a.y, t: 0, lie: 0 } };
    expect(Npc.seerOff(g, s, n)).toBe(b);
    // 騎士の住民（体がなくても）は描かれないので見送らない。
    b.job = 'knight';
    expect(Npc.seerOff(g, s, n)).toBeUndefined();
    b.job = 'farmer';
    // 主人公は見送らない。
    g.body.rid = b.id;
    expect(Npc.seerOff(g, s, n)).toBeUndefined();
  });
});

