import { expect, test } from 'vitest';
import { canHide, inkRows } from '../../src/render/opaque';

test('木の両わきの余白と下に継いだ窓のマスクを除き、半透明の枝先も残す', () => {
  const pixels = new Uint8ClampedArray(5 * 4 * 4);
  for (const i of [1, 3, 12, 13, 14, 15]) pixels[4 * i + 3] = 1;
  const ink = inkRows(pixels, 5, 3);
  expect([...ink]).toEqual([1, 4, 0, 0, 2, 5]);
  const q = { b: { sw: 5, sh: 3, ink }, x0: 0, y0: 0, x1: 50, y1: 30, lean: 0, by: 24 };
  const p = { x0: 2, x1: 16, y0: 22, y1: 28, lean: 0, by: 28 };
  expect(canHide(q, p)).toBe(false);
  expect(canHide(q, { ...p, y0: 12, y1: 18 })).toBe(false);
  expect(canHide(q, { ...p, x1: 20 })).toBe(true);
  expect(canHide(q, { ...p, y0: 2, y1: 7 })).toBe(true);
});

test('風になびく枝のどの角に被弾時の姿が重なっても透かしを落とさない', () => {
  const sw = 32, sh = 64;
  for (const [u, v] of [[0, 0], [3, 55], [21, 7], [31, 63]]) {
    const pixels = new Uint8ClampedArray(sw * sh * 4);
    pixels[4 * (v * sw + u) + 3] = 200;
    const b = { sw, sh, ink: inkRows(pixels, sw, sh) };
    for (const scale of [0.33, 1.25, 3.1]) for (const wind of [-0.11, 0, 0.18]) for (const lean of [-0.3, 0, 0.21]) {
      const x0 = -10.54, y0 = 14.63;
      const q = { b, x0, y0, x1: x0 + sw * scale, y1: y0 + sh * scale, lean: wind, by: y0 + (sh - 8) * scale };
      for (const i of [u, u + 1]) for (const j of [v, v + 1]) {
        const y = y0 + scale * j, x = x0 + scale * i + wind * (q.by - y);
        const by = y + 16.72 * scale, center = x - lean * (by - y);
        expect(canHide(q, { x0: center - 0.01, x1: center + 0.01, y0: y - 0.01, y1: y + 0.01, lean, by })).toBe(true);
      }
    }
  }
});
