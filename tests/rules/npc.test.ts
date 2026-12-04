// NPC の騎士と、プレイヤーだけの役目を NPC にも広げること（設計書 §26 I・J・§29）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Npc from '../../src/game/npc';
import * as Miasma from '../../src/game/miasma';
import * as Records from '../../src/game/records';
import * as Ex from '../../src/game/expedition';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import * as Oath from '../../src/game/oath';
import * as Life from '../../src/game/life';
import { newGame, run, toDay, addAdults, noRaids, breakAltar, fencedOf, campOf, knightOf, jumpToDusk, teleport } from '../helpers/game';
import { N_BLOCK } from '../../src/world/world';
import { cellCenter, standCell } from '../../src/world/nav';
import { CELL } from '../../src/game/constants';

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
    teleport(g, s.x, s.y + 60);
    toDay(g);
    n.hp = 30;
    expect(run(g, 120, { until: () => n.hp > 30 + 0.3 * n.maxHp })).toBe(true);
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
    const t = Miasma.assaultTarget(g, s, 99);
    expect(t).toBeDefined();
    const near = g.world.sites.filter((o) => Miasma.altarUp(g, o) && Math.hypot(o.x - s.x, o.y - s.y) < 1000);
    if (near.length) expect(Math.hypot(t!.x - s.x, t!.y - s.y)).toBeLessThan(1000);
  });

  test('前の晩に人を失った・感染者がいる時は、集落を留守にしない', () => {
    const g = newGame();
    const { s, n } = village(g);
    Npc.residentOf(g, n)!.skills!.fight = 100;
    n.gear = { sword: 2, armor: 2, shield: 1 };
    s.lossDay = g.clock.day;
    n.assaultDay = -99;
    const before = g.deeds.filter((d) => d.kind === 'altar').length;
    for (let i = 0; i < 10; i++) Npc.abstractAssault(g);
    expect(g.deeds.filter((d) => d.kind === 'altar').length).toBe(before);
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

  test('「戦う」が 60 に届かない見張りしかいなければ挑まない', () => {
    const g = newGame();
    const s = campOf(g);
    for (const r of g.rOf(s)) r.skills = { ...r.skills, fight: 20 };
    expect(Npc.watchLeader(g, s)).toBeUndefined();
  });
});

describe('鉄を運ぶのはプレイヤーだけではない（§26 I）', () => {
  test('鎮まった廃村から、騎士が鉄を持ち帰る', () => {
    const g = newGame();
    const { s } = village(g);
    const ruin = g.world.sites.filter((o) => o.kind === 'ruin').sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
    (ruin as { x: number }).x = s.x + 600; (ruin as { y: number }).y = s.y;
    breakAltar(g, ruin);
    g.world.piles.forEach((p, i) => { if (p.siteId === ruin.id) g.piles[i] = 9; });
    const iron = s.stock.iron;
    for (let i = 0; i < 30 && s.stock.iron === iron; i++) Npc.haulIron(g);
    expect(s.stock.iron).toBeGreaterThan(iron);
  });
});

describe('主人公が NPC の騎士の挑戦に加わる（§26 J）', () => {
  test('主人公がそばにいれば、着いた所で本当に斬り合い、主が起きる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, n } = village(g);
    const st = g.world.sites.find((o) => Miasma.altarUp(g, o))!;
    // 祭壇の前に騎士と主人公を置き、挑ませる。
    g.siteState[st.id].guardDay = g.clock.day;
    g.body.x = st.altarX + 30; g.body.y = st.altarY + 150;
    // 詳しさの切り替えが落ち着いてから、騎士を祭壇の前に置いて挑ませる。
    run(g, 1.5);
    g.undead = g.undead.filter((u) => u.leash !== st.id);
    n.x = st.altarX; n.y = st.altarY + 40;
    n.assault = st.id;
    run(g, 2);
    expect(n.duel).toBe(st.id);
    void s;
    run(g, 4);
    expect(Ex.lordOf(g, st.id)).toBeDefined();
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
    // 敵を、歩けない升目で囲む（人は届かない。敵は動かない）。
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
