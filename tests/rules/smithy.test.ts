// 鍛冶場：建つ・鍛冶屋が決まる・頼める物と頼めない物・打ち上がる・増築・特別な武具の持ち替え（設計書 §5・§17）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import * as Npc from '../../src/game/npc';
import { newGame, run, guard, addAdults, fencedOf, knightOf } from '../helpers/game';

/** 鍛冶場を建て上がった状態で置く（大工の仕事を待たない）。 */
function buildSmithy(g: Game, s: Settlement, tier = 1): void {
  const spot = findSpot(g, s, 'smithy')!;
  const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
  Residents.completed(g, b, null);
  b.tier = tier;
}

const rich = (s: Settlement) => { s.stock.wood += 200; s.stock.stone += 120; s.stock.iron += 80; s.stock.food += 60; };

describe('鍛冶場の増築', () => {
  test('増築が済むと段が上がり、上がった日を覚える（これまでの早送りで、その年の段で描く）', () => {
    const g = newGame();
    buildSmithy(g, g.home);
    const sm = g.bOf(g.home).find((b) => b.type === 'smithy')!;
    sm.upgrade = { to: 2, progress: 1, supplied: true };
    g.clock.day = 30;
    Residents.tierUp(g, sm);
    expect([sm.tier, sm.tierDays, sm.upgrade]).toEqual([2, [30], undefined]);
    g.removeBuilding(sm);
  });
});

describe('鍛冶場を建てる', () => {
  test('優先に選ぶと鍛冶場が建ち、鍛冶屋が決まる', () => {
    const g = newGame();
    rich(g.home);
    g.home.priority = 'smithy';
    run(g, 600, { each: () => guard(g), until: () => !!Ex.smithy(g, g.home) });
    expect(Ex.smithy(g, g.home)).toBeDefined();
    expect(Ex.smithyTier(g, g.home)).toBe(1);
    expect(Ex.hasBlacksmith(g, g.home)).toBe(true);
  });

  test('優先に選ぶと、二段目・三段目へ増築される', () => {
    const g = newGame();
    buildSmithy(g, g.home);
    rich(g.home);
    for (const to of [2, 3]) {
      g.home.priority = 'smithy';
      const ok = run(g, 900, { each: () => guard(g), until: () => Ex.smithyTier(g, g.home) >= to });
      expect(ok, `${to}段目`).toBe(true);
    }
  });
});

describe('武具を頼む', () => {
  test('一段目では鉄の剣を頼めて、鎖帷子は頼めない', () => {
    const g = newGame();
    g.body.gear = { sword: 0, armor: 0, shield: 0 }; // 聖堂の剣と鎧を持たない者として
    buildSmithy(g, g.home);
    g.home.stock.iron = 80;
    expect(Ex.forgeBlocker(g, g.home, 'sword', 1)).toBeNull();
    expect(Ex.forgeBlocker(g, g.home, 'armor', 1)).toContain('2段目');
  });

  test('頼んだ鉄の剣は、鍛冶屋が働くと打ち上がる', () => {
    const g = newGame();
    g.body.gear = { sword: 0, armor: 0, shield: 0 }; // 聖堂の剣と鎧を持たない者として
    buildSmithy(g, g.home);
    g.home.stock.iron = 80;
    Ex.orderForge(g, g.home, 'sword', 1);
    const ok = run(g, 900, { each: () => guard(g), until: () => g.body.gear.sword === 1 });
    expect(ok).toBe(true);
  });

  test('三段目なら長剣を頼める', () => {
    const g = newGame();
    buildSmithy(g, g.home, 3);
    g.home.stock.iron = 80;
    g.body.gear.sword = 1;
    expect(Ex.forgeBlocker(g, g.home, 'sword', 2)).toBeNull();
  });
});

describe('特別な武具（§17）', () => {
  test('処刑人の大剣で攻撃が強くなり（振りは遅い）、鍛冶場の剣に持ち替えられる', () => {
    const g = newGame();
    const before = Ex.gearDef(g.body, 'sword').dmg ?? 1;
    Ex.grantRelic(g, 'headsman');
    expect(Ex.gearDef(g.body, 'sword').dmg ?? 1).toBeGreaterThan(before);
    expect(Ex.gearDef(g.body, 'sword').slow ?? 1).toBeGreaterThan(1);
    Ex.equipRelic(g, 'sword', null);
    expect(g.body.equip.sword).toBeNull();
    expect(g.body.relics).toContain('headsman');
  });
});

describe('騎士の武具と主人公の頼み（§26 J）', () => {
  test('主人公の集落でも騎士の武具を打つ。主人公が頼めば、騎士の物を後回しにして先に打ち、騎士の物の鉄は蔵に戻る', () => {
    const g = newGame();
    const n = knightOf(g, fencedOf(g))!;
    const s = g.home;
    n.sid = s.id; // 主人公の集落に誓った騎士とする
    const p = findSpot(g, s, 'smithy')!;
    const sm = g.bOf(s).find((b) => b.type === 'smithy') ?? g.addBuilding(s, 'smithy', p.x, p.y, 0, true);
    Residents.completed(g, sm, null);
    sm.tier = 3;
    if (!g.rOf(s).some((r) => r.job === 'blacksmith' && r.age >= 15)) addAdults(g, s, 1)[0].job = 'blacksmith';
    s.stock.iron = 30;
    Npc.armKnights(g);
    expect(s.forge?.npc).toBe(n.id);
    const left = s.stock.iron, back = Ex.forgeIron(s, s.forge!.slot, s.forge!.level);
    // 主人公の剣（鍛えた長剣）を頼む：騎士の物の鉄が戻ってから払う。
    const level = g.body.gear.sword + 1;
    expect(Ex.forgeBlocker(g, s, 'sword', level)).toBeNull();
    Ex.orderForge(g, s, 'sword', level);
    expect(s.forge!.npc).toBeUndefined();
    expect(s.stock.iron).toBe(left + back - Ex.forgeIron(s, 'sword', level));
    // 主人公の物を打っている間は、ほかの頼みは受けない。
    expect(Ex.forgeBlocker(g, s, 'armor', g.body.gear.armor + 1)).toBe('いま打っている物がある');
  });
});
