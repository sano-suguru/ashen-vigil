// 鍛冶場：建つ・鍛冶屋が決まる・頼める物と頼めない物・打ち上がる・増築・特別な武具の持ち替え（設計書 §5・§17）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import { newGame, run, guard } from '../helpers/game';

/** 鍛冶場を建て上がった状態で置く（大工の仕事を待たない）。 */
function buildSmithy(g: Game, s: Settlement, tier = 1): void {
  const spot = findSpot(g, s, 'smithy')!;
  const b = g.addBuilding(s, 'smithy', spot.x, spot.y, 0, true);
  Residents.completed(g, b, null);
  b.tier = tier;
}

const rich = (s: Settlement) => { s.stock.wood += 200; s.stock.stone += 120; s.stock.iron += 80; s.stock.food += 60; };

describe('鍛冶場を建てる', () => {
  test('優先に選ぶと鍛冶場が建ち、鍛冶屋が決まる', () => {
    const g = newGame();
    rich(g.home);
    g.home.priority = 'smithy';
    run(g, 600, { each: () => guard(g), until: () => !!Ex.smithy(g, g.home) });
    expect(Ex.smithy(g, g.home)).toBeDefined(); // S2-14
    expect(Ex.smithyTier(g, g.home)).toBe(1);
    expect(Ex.hasBlacksmith(g, g.home)).toBe(true); // S2-15
  });

  test('優先に選ぶと、二段目・三段目へ増築される', () => {
    // S2-19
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
    g.knight.gear = { sword: 0, armor: 0, shield: 0 }; // 聖堂の剣と鎧を持たない者として
    buildSmithy(g, g.home);
    g.home.stock.iron = 80;
    expect(Ex.forgeBlocker(g, g.home, 'sword', 1)).toBeNull(); // S2-16
    expect(Ex.forgeBlocker(g, g.home, 'armor', 1)).toContain('2段目'); // S2-17
  });

  test('頼んだ鉄の剣は、鍛冶屋が働くと打ち上がる', () => {
    // S2-18
    const g = newGame();
    g.knight.gear = { sword: 0, armor: 0, shield: 0 }; // 聖堂の剣と鎧を持たない者として
    buildSmithy(g, g.home);
    g.home.stock.iron = 80;
    Ex.orderForge(g, g.home, 'sword', 1);
    const ok = run(g, 900, { each: () => guard(g), until: () => g.knight.gear.sword === 1 });
    expect(ok).toBe(true);
  });

  test('三段目なら長剣を頼める', () => {
    // S2-20
    const g = newGame();
    buildSmithy(g, g.home, 3);
    g.home.stock.iron = 80;
    g.knight.gear.sword = 1;
    expect(Ex.forgeBlocker(g, g.home, 'sword', 2)).toBeNull();
  });
});

describe('特別な武具（§17）', () => {
  test('処刑人の大剣で攻撃が強くなり（振りは遅い）、鍛冶場の剣に持ち替えられる', () => {
    const g = newGame();
    const before = Ex.gearDef(g.knight, 'sword').dmg ?? 1;
    Ex.grantRelic(g, 'headsman');
    // S4-35
    expect(Ex.gearDef(g.knight, 'sword').dmg ?? 1).toBeGreaterThan(before);
    expect(Ex.gearDef(g.knight, 'sword').slow ?? 1).toBeGreaterThan(1);
    // S4-36
    Ex.equipRelic(g, 'sword', null);
    expect(g.knight.equip.sword).toBeNull();
    expect(g.knight.relics).toContain('headsman');
  });
});
