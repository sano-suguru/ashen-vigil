// 攻撃は柵・石壁・閉じた門を越えて当たらない（設計書 §31）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Settlement } from '../../src/game/types';
import { isGate, isWall } from '../../src/game/buildings';
import { wallBetween } from '../../src/world/nav';
import { addAdults, fencedOf, newGame, noRaids, run, teleport, toDay } from '../helpers/game';

/** 柵の村と、その門でない柵の一枚。 */
function fenceOf(g: Game): { s: Settlement; b: Building } {
  const s = fencedOf(g);
  const b = g.bOf(s).find((o) => isWall(o.type) && !isGate(o.type) && o.progress >= 1 && !o.broken)!;
  expect(b, '柵の村に柵がある').toBeTruthy();
  teleport(g, s.x, s.y);
  return { s, b };
}

/** 柵の内（d < 0）・外（d > 0）の、柵の真ん中から |d| 離れた地点。 */
function side(s: Settlement, b: Building, d: number): { x: number; y: number } {
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy);
  return { x: b.x + (ox / l) * d, y: b.y + (oy / l) * d };
}

describe('壁越しの攻撃（§31）', () => {
  test('柵を挟んだ二点の間には壁がある。同じ側の二点にはない', () => {
    const g = newGame();
    const { s, b } = fenceOf(g);
    const a = side(s, b, -14), c = side(s, b, 14), d = side(s, b, -30);
    expect(wallBetween(g.world, a.x, a.y, c.x, c.y)).toBe(true);
    expect(wallBetween(g.world, a.x, a.y, d.x, d.y)).toBe(false);
  });

  test('主人公の剣は、柵の向こうの屍者に当たらない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = fenceOf(g);
    const inn = side(s, b, -12), out = side(s, b, 14);
    const u = g.spawnUndead('zombie', out.x, out.y, -1);
    u.hp = 1e6;
    g.body.x = inn.x; g.body.y = inn.y;
    const hp0 = u.hp;
    run(g, 2, {
      input: () => ({ mx: 0, my: 0, aimX: u.x, aimY: u.y, attack: true, block: false, dodge: false, swap: false }),
      each: () => { g.body.x = inn.x; g.body.y = inn.y; u.x = out.x; u.y = out.y; },
    });
    expect(u.hp).toBe(hp0);
  });

  test('屍者の爪は、柵の向こうの住民に当たらない（柵を叩きにかかる）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const { s, b } = fenceOf(g);
    g.body.x = s.x; g.body.y = s.y;
    const [r] = addAdults(g, s, 1);
    const inn = side(s, b, -9), out = side(s, b, 10);
    const u = g.spawnUndead('zombie', out.x, out.y, -1);
    u.sid = s.id;
    u.hp = 1e6;
    const hp0 = r.hp;
    run(g, 4, {
      each: () => { r.x = inn.x; r.y = inn.y; r.task = null; r.inside = null; },
    });
    expect(r.hp).toBe(hp0);
  });
});
