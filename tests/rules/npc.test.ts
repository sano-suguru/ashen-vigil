// NPC の騎士と、プレイヤーだけの役目を NPC にも広げること（設計書 §26 I・J）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Npc from '../../src/game/npc';
import * as Miasma from '../../src/game/miasma';
import * as Ex from '../../src/game/expedition';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import { newGame, run, toDay, addAdults, noRaids, breakAltar } from '../helpers/game';

function village(g: Game) {
  const s = g.settlements.find((o) => g.npc(o.knightId))!;
  return { s, n: g.npc(s.knightId)! };
}

describe('NPC の騎士も、名前と身の上を持つ住民（§26 I）', () => {
  test('始まりから縛られた騎士は、縛られた住民として世界にいる。集落の人数には数えない', () => {
    const g = newGame();
    const { s, n } = village(g);
    const r = Npc.residentOf(g, n)!;
    expect(r).toBeDefined();
    expect(r.sworn).toBe(true);
    expect(r.name).toBe(n.name);
    expect(g.rOf(s)).not.toContain(r);
  });

  test('二度と戻らない時、その人の一生も終わる', () => {
    const g = newGame();
    const { n } = village(g);
    const r = Npc.residentOf(g, n)!;
    Npc.lose(g, n, '確かめのため');
    expect(r.alive).toBe(false);
  });
});

describe('儀式で騎士になる住民（§26 I）', () => {
  test('騎士のいない集落では、戦う技の高い独り身の大人が、まれに自分から儀式を受ける', () => {
    const g = newGame();
    noRaids(g);
    const s = g.settlements.find((o) => !g.npc(o.knightId) && o.id !== g.boundSid)!;
    const [w] = addAdults(g, s, 6);
    for (const o of g.rOf(s)) o.skills = { ...o.skills, fight: 5 };
    w.skills = { ...w.skills, fight: 45 };
    w.spouseId = null;
    s.knightGoneDay = g.clock.day - 5;
    for (let i = 0; i < 60 && !g.npc(s.knightId); i++) Npc.ritual(g);
    const k = g.npc(s.knightId)!;
    expect(k).toBeDefined();
    expect(k.rid).toBe(w.id);
    expect(w.sworn).toBe(true);
    expect(k.gear.sword).toBe(0);
  });

  test('主人公が縛られている集落では、住民は儀式を受けない', () => {
    const g = newGame();
    addAdults(g, g.home, 6);
    for (const o of g.rOf(g.home)) o.skills = { ...o.skills, fight: 60 };
    for (let i = 0; i < 60; i++) Npc.ritual(g);
    expect(g.home.knightId).toBeNull();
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
    expect(g.knight.gear[slot]).toBe(0);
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
    g.knight.x = st.altarX + 30; g.knight.y = st.altarY + 150;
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
