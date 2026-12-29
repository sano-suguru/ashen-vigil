// 描画の部品（src/render/scene.ts）。
import { expect, test } from 'vitest';
import { Atlas } from '../../src/render/atlas';
import { inkRows } from '../../src/render/opaque';
import { Scene } from '../../src/render/scene';
import { Xray, XRAY_FOE } from '../../src/render/xray';
import { strokePoly } from '../../src/render/brush';

test('一粒の四角は、渡した色と濃さのまま塗られる（予兆の縁・矢・火花が透けて消えない）', () => {
  const inks: number[][] = [], ctx = { canvas: { width: 100, height: 100 }, quad: (...a: unknown[]) => inks.push(a.at(-1) as number[]), dot: Scene.prototype.dot };
  strokePoly(ctx as never, [10, 10, 60, 10, 60, 60], 2, 255, 102, 0, 0.9);
  expect(inks.length).toBeGreaterThan(20); for (const c of inks) expect(c.map((v) => +v.toFixed(2))).toEqual([1, 0.4, 0, 0.9]);
});

test('木陰をまとめる時、人物同士の絵が混ざらず、手前の木だけがそれぞれを覆う', () => {
  type Patch = { u: number; v: number; w: number; h: number; p: { owner: { id: number } }; occ: unknown[] };
  const ids: number[] = [];
  let sheets = 0;
  // WebGL へ送る直前の各枠を見る。使い直しをまたいでも奥から戻す必要がある。
  const ray = new Xray({} as never);
  Object.assign(ray, { sheet(_o: Scene, patches: Patch[], width: number, height: number) {
    sheets++;
    expect(Math.max(width, height)).toBeLessThanOrEqual(1024);
    for (const [i, p] of patches.entries()) {
      ids.push(p.p.owner.id);
      expect(p.occ).toHaveLength(p.p.owner.id < 75 ? 2 : 1);
      expect(p.u + p.w).toBeLessThanOrEqual(width);
      expect(p.v + p.h).toBeLessThanOrEqual(height);
      expect(patches.slice(0, i).some(q => q.u < p.u + p.w && p.u < q.u + q.w &&
        q.v < p.v + p.h && p.v < q.v + q.h)).toBe(false);
    }
  } });
  ray.begin();
  // 本体と同じ行ごとの木陰と、人物の不透明ビットを通す。余白のない絵で枠の面積も最大にする。
  const trunk = { sw: 8, sh: 6, ink: inkRows(new Uint8ClampedArray(8*6*4).fill(255), 8, 6) };
  const atlas = new Atlas(512, 1, true);
  const tree = () => ray.occlude(trunk as never, 0, 0, 800, 600, 0.043, 400, null);
  for (let i = 0; i < 130; i++) {
    if (i === 75) tree();
    ray.owner = { id: i };
    const tile = atlas.allocate(32,42), paint = tile.image();
    paint.data.fill(255); tile.put(paint);
    ray.figure(tile, XRAY_FOE, false, 1,
      i * 3, 45, 76 + i % 97, 72 + i % 81, null, 0, 123);
  }
  tree();
  ray.end({ canvas: { width: 800, height: 600 } } as Scene, 0);
  expect(ids).toEqual(Array.from({ length: 130 }, (_, i) => i));
  expect(sheets).toBeGreaterThan(1);
  expect(sheets).toBeLessThanOrEqual(4);
});
