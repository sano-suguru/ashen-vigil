// 描画の部品（src/render/scene.ts）。
import { expect, test } from 'vitest';
import { Scene } from '../../src/render/scene';
import { strokePoly } from '../../src/render/brush';

test('一粒の四角は、渡した色と濃さのまま塗られる（予兆の縁・矢・火花が透けて消えない）', () => {
  const inks: number[][] = [], ctx = { canvas: { width: 100, height: 100 }, quad: (...a: unknown[]) => inks.push(a.at(-1) as number[]), dot: Scene.prototype.dot };
  strokePoly(ctx as never, [10, 10, 60, 10, 60, 60], 2, 255, 102, 0, 0.9);
  expect(inks.length).toBeGreaterThan(20); for (const c of inks) expect(c.map((v) => +v.toFixed(2))).toEqual([1, 0.4, 0, 0.9]);
});
