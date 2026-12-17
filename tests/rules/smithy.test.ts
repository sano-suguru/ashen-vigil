// 鍛冶場：建つ・鍛冶屋が決まる・頼める物と頼めない物・打ち上がる・増築・特別な武具の持ち替え（設計書 §5・§17）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Residents from '../../src/game/residents';
import * as Village from '../../src/game/village';
import { findSpot } from '../../src/game/village';
import * as Npc from '../../src/game/npc';
import * as Oath from '../../src/game/oath';
import { newGame, run, guard, addAdults, fencedOf, knightOf } from '../helpers/game';

/** 鍛冶場を建て上がった状態で置く（大工の仕事を待たない）。 */
function buildSmithy(g: Game, s: Settlement, tier = 1): void {
  const spot = findSpot(g, s, 'smithy')!;
  const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
  Residents.completed(g, b, null);
  b.tier = tier;
}

describe('鍛冶場の増築', () => {
  test('増築が済むと段が上がり、上がった日を記録する（これまでの早送りで、その年の段で描く）', () => {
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
  /** 建てたい物を、選ばれなくなるまで建て上がったことにする（大工の仕事を待たない）。 */
  function buildAll(g: Game, s: Settlement): void {
    for (let n = 0; n < 200; n++) {
      const b = Village.chooseConstruction(g, s);
      if (!b) break;
      if (b.upgrade) { b.upgrade.progress = 1; Residents.tierUp(g, b); } else { b.progress = 1; b.hp = b.maxHp; }
    }
  }
  /** 騎士のいない、倉庫のある始まりの町（主人公の誓いを解く）。 */
  function camp(g: Game): Settlement {
    const s = g.home;
    Oath.release(g, g.resident(g.heroRid)!, s);
    while (g.rOf(s).length < 7) addAdults(g, s, 1);
    s.stock.wood = s.stock.stone = s.stock.food = 9999;
    s.stock.iron = 0;
    if (!g.bOf(s).some((b) => b.type === 'storehouse')) { const at = findSpot(g, s, 'storehouse')!; g.addBuilding(s, 'storehouse', at.x, at.y, 0, true); }
    return s;
  }

  test('騎士のいない集落は、鉄が蓄えになければ鍛冶場を建てたがらず、鉄が入ると建てたがる', () => {
    const g = newGame();
    const s = camp(g);
    const wants = () => Village.wishes(g, s, g.bOf(s)).wants.some((w) => w.t === 'smithy');
    expect(wants()).toBe(false);
    s.stock.iron = 5;
    expect(wants()).toBe(true);
  });

  test('増築に足りる鉄が蓄えにあれば、住民が三段目まで増築する', () => {
    const g = newGame();
    const s = camp(g);
    buildSmithy(g, s);
    s.stock.iron = 999;
    buildAll(g, s);
    expect(Ex.smithyTier(g, s)).toBe(3);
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
