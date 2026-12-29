// 描画の部品（src/render/scene.ts）。
import { expect, test } from 'vitest';
import { Atlas } from '../../src/render/atlas';
import { inkRows } from '../../src/render/opaque';
import { Quads, Scene } from '../../src/render/scene';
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

test('人物の色・面の描画は透明な余白だけ省き、武器の先・足・傾き・合成の領域を欠かない', () => {
  const data = new Float32Array(20 * 5);
  const m = { a: 1, b: 0, c: 0, d: 1, e: 11, f: 12 };
  const c: Scene = Object.assign(Object.create(Scene.prototype), {
    m, data, clips: [], globalAlpha: 0.75, blend: 'source-over', pages: [], count: 0,
  });
  const t = { sx: 35, sy: 1, width: 40, height: 26, normal: { tex: {} },
    opaque(i: number) { return i === 4 * 40 + 38 || i === 25 * 40 + 5; } };
  const draw = (mode = 0, w = 80) => c.figure(t as never, -8, 21, w, 39, mode);
  c.figure({ ...t, opaque: () => false } as never, 0, 0, 10, 10);
  draw(); draw(9);
  for (const i of [0, 20]) {
    expect(Array.from(data.subarray(i, i + 8))).toEqual([-8, 21, 80, 39, 35, 1, 40, 26]);
    expect(Array.from(data.subarray(i + 11, i + 19))).toEqual([0.75, 1, 26, 71, 61, 11, 12, 0]);
  }
  expect([data[19], data[39]]).toEqual([20, 29]);
  m.c = -0.25; draw(9);
  expect(Array.from(data.subarray(52, 60))).toEqual([1, 0, -0.25, 1, 11, 12, 0, 9]);
  m.c = 0; draw(0, -80);
  expect(Array.from(data.subarray(72, 80))).toEqual([1, 0, 0, 1, 11, 12, 0, 0]);
  Object.assign(c, { blend: 'source-in' }); draw();
  expect(Array.from(data.subarray(92, 100))).toEqual([1, 0, 0, 1, 11, 12, 0, 11]);
});

test('転写は同じページの絵だけ。文字、切り口、発光、物陰、混ぜた面には色や被覆率の処理を残す', () => {
  const used: string[] = [], sample = {} as WebGLTexture;
  const gl = new Proxy({ useProgram: (name: string) => used.push(name) }, {
    get(target, prop) { return prop === 'useProgram' ? target.useProgram : () => {}; },
  });
  const batch: Quads = Object.assign(Object.create(Quads.prototype), {
    prog: 'all', copy: { prog: 'copy' }, gl, calls: 0, instances: 0,
  });
  const bytes = new Float32Array(20 * 3);
  const draw = (a: number, b: number, pages = 1, clip = false) => {
    bytes[19] = a; bytes[39] = b; bytes[59] = 1; // 前の送信の残り
    batch.send(null, 'source-over', bytes, 2, Array(pages).fill(sample), clip);
    return used.pop();
  };
  expect(draw(0, 20)).toBe('copy');
  expect(draw(0, 0, 2)).toBe('all');
  expect(draw(0, 0, 1, true)).toBe('all');
  for (const mode of [-1, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 27, 30]) {
    expect(draw(0, mode)).toBe('all');
    expect(draw(mode, 0)).toBe('all');
  }
  expect(draw(0, 0)).toBe('copy');
});
