// 地面のメッシュ（render/groundgl.ts）：平らな区画を扇の三角でまとめる。
import { expect, test } from 'vitest';
import { fan, flatBlock } from '../../src/render/groundgl';
import { CHUNK } from '../../src/render/chunk';

const MN = CHUNK / 2 + 1, STRIDE = 8;

test('平らな区画の扇は、区画をすき間も重なりもなく覆い、縁の点を一つも飛ばさない（隣の細かいメッシュとつながる）', () => {
  for (const [i0, j0, n] of [[0, 0, 16], [32, 48, 16], [0, 0, MN - 1]]) {
    const ix = new Uint32Array(n * 4 * 3);
    expect(fan(ix, 0, i0, j0, n)).toBe(n * 4 * 3);
    let area = 0;
    const edge = new Set<number>();
    for (let t = 0; t < ix.length; t += 3) {
      const p = [ix[t], ix[t + 1], ix[t + 2]].map((k) => [k % MN, Math.floor(k / MN)]);
      // 向きのそろった三角（符号付きの面積がどれも同じ向き）の面積を足すと、区画の面積になる：重ならず、すき間もない。
      const a = ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2;
      expect(a).toBeGreaterThan(0);
      area += a;
      edge.add(ix[t + 1]); edge.add(ix[t + 2]);
    }
    expect(area).toBe(n * n);
    for (let i = 0; i <= n; i++) for (const [x, y] of [[i0 + i, j0], [i0 + i, j0 + n], [i0, j0 + i], [i0 + n, j0 + i]]) expect(edge.has(x + y * MN)).toBe(true);
  }
});

test('平らな区画は、どの点も同じ高さで、壁の立ち具合がない所だけ', () => {
  const v = new Float32Array(MN * MN * STRIDE);
  expect(flatBlock(v, 0, 0, 16)).toBe(true);
  v[(16 + 16 * MN) * STRIDE + 2] = 0.5; // 区画の角の点だけ高い
  expect(flatBlock(v, 0, 0, 16)).toBe(false);
  expect(flatBlock(v, 16, 16, 16)).toBe(false);
  expect(flatBlock(v, 32, 32, 16)).toBe(true);
  v[(40 + 40 * MN) * STRIDE + 6] = 0.3; // 壁が立つ
  expect(flatBlock(v, 32, 32, 16)).toBe(false);
});
