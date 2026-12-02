// 地面に散らす飾り（草むら・石・骨）：置き場所は種と座標で決まり、集落の中は建物・柵の際だけ、焦げ跡では草が消え、穢れた地面では枯れる（設計書 §10）。
import { describe, expect, test } from 'vitest';
import { decorIn, DECOR_CELL, type Decor } from '../../src/render/scatter';
import { G_VILLAGE, N_FREE, N_BUILDING, N_WALL, N_GATE } from '../../src/world/world';
import { CELL, GRID_W } from '../../src/game/constants';
import { newGame, run } from '../helpers/game';
import type { Game } from '../../src/game/game';

/** 中心のまわり（r 以内）の升目の飾りをすべて集める。 */
function around(g: Game, x: number, y: number, r: number): Decor[] {
  const out: Decor[] = [];
  for (let cy = Math.floor((y - r) / DECOR_CELL); cy <= Math.floor((y + r) / DECOR_CELL); cy++)
    for (let cx = Math.floor((x - r) / DECOR_CELL); cx <= Math.floor((x + r) / DECOR_CELL); cx++) decorIn(g.world, cx, cy, out);
  return out;
}
const cellOf = (d: { x: number; y: number }) => Math.floor(d.x / CELL) + Math.floor(d.y / CELL) * GRID_W;

describe('飾りの置き場所', () => {
  test('同じ種なら同じ所に同じ物が出る', () => {
    const a = newGame(), b = newGame();
    expect(around(a, a.home.x + 500, a.home.y, 300)).toEqual(around(b, b.home.x + 500, b.home.y, 300));
  });

  test('野には草むらが多く、空いた所（通れる所）にだけ置く', () => {
    const g = newGame();
    const ds = around(g, g.home.x + 600, g.home.y + 200, 500);
    expect(ds.filter((d) => d.name === 'tuft').length).toBeGreaterThan(20);
    for (const d of ds) expect(g.world.nav[cellOf(d)]).toBe(N_FREE);
  });

  test('集落の中では、建物・柵の際だけに置き、門のそばと骨は置かない', () => {
    const g = newGame();
    run(g, 0.1); // 建物と柵を通れない所の格子に入れる
    const ds = around(g, g.home.x, g.home.y, 260).filter((d) => g.world.ground[cellOf(d)] === G_VILLAGE);
    expect(ds.length).toBeGreaterThan(0);
    for (const d of ds) {
      expect(d.name).not.toBe('bonebits');
      const gx = Math.floor(d.x / CELL), gy = Math.floor(d.y / CELL);
      let wall = false, gate = false;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const n = g.world.nav[gx + dx + (gy + dy) * GRID_W];
          if (n === N_BUILDING || n === N_WALL) wall = true;
          if (n === N_GATE) gate = true;
        }
      expect(wall).toBe(true);
      expect(gate).toBe(false);
    }
  });

  test('家が建って塞がれた所の飾りは消える', () => {
    const g = newGame();
    const ds = around(g, g.home.x + 600, g.home.y + 200, 300);
    const d = ds[0];
    g.world.nav[cellOf(d)] = N_BUILDING;
    expect(around(g, g.home.x + 600, g.home.y + 200, 300).some((e) => e.x === d.x && e.y === d.y)).toBe(false);
  });

  test('焦げ跡の上の草むらは消え、草が戻ると戻る', () => {
    const g = newGame();
    const t = around(g, g.home.x + 600, g.home.y + 200, 300).find((d) => d.name === 'tuft')!;
    const sc = { x: t.x, y: t.y, r: 20, age: 0 };
    g.world.scorches.push(sc);
    const has = () => around(g, g.home.x + 600, g.home.y + 200, 300).some((e) => e.x === t.x && e.y === t.y);
    expect(has()).toBe(false);
    sc.age = 99;
    expect(has()).toBe(true);
  });

  test('穢れた地面の上の草むらは、半分ほどが消え、残りは枯れた姿', () => {
    const g = newGame();
    const cx = g.home.x + 600, cy = g.home.y + 200;
    const before = around(g, cx, cy, 300).filter((d) => d.name === 'tuft');
    g.world.blights.push({ x: cx, y: cy, r: 600, site: 0 } as never);
    const after = around(g, cx, cy, 300).filter((d) => d.name === 'tuft');
    expect(after.length).toBeGreaterThan(0);
    expect(after.length).toBeLessThan(before.length);
    for (const d of after) if (g.world.blightAt(d.x, d.y)) expect(d.variant).toBeGreaterThanOrEqual(4);
    expect(after.some((d) => d.variant >= 4)).toBe(true);
  });
});
