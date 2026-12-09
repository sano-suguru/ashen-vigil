// 仕上げの霧のノイズ（src/render/post.ts）：16 ビットの精度の GPU でも崩れないよう、大きなずれは JS で周期に巻き戻してから渡す。
// シェーダーそのものは確かめられないので、渡すずれの決まりだけを確かめる。
import { expect, test } from 'vitest';
import { fogOffsets, octaves, NOISE_P, OCT } from '../../src/render/post';

const P = NOISE_P;
/** 周期の上での差（-P/2..P/2）。 */
const wrapDiff = (a: number, b: number) => { let d = a - b; d -= Math.round(d / P) * P; return d; };

test('ずれはオクターブごとに倍率を掛けてから周期に巻き戻した値で、どれも 0..周期 に収まる', () => {
  for (const [x, y] of [[0, 0], [24.3, 21.7], [-5.2, 3.9], [1234.567, 89.01]]) {
    const o = octaves(x, y).flat();
    for (let k = 0; k < 4; k++) {
      expect(o[k * 2]).toBeGreaterThanOrEqual(0);
      expect(o[k * 2]).toBeLessThan(P);
      // 巻き戻す前の値との差は周期の整数倍（グリッドの値は周期で繰り返すので、模様は変わらない）。
      expect(Math.abs(wrapDiff(o[k * 2], x * OCT[k]))).toBeLessThan(1e-6);
      expect(Math.abs(wrapDiff(o[k * 2 + 1], y * OCT[k]))).toBeLessThan(1e-6);
    }
  }
});

test('時が長く流れても、霧の模様は跳ばずになめらかに流れる（1000 秒ごとの巻き戻りもない）', () => {
  const at = (t: number) => { const f = fogOffsets(t, 24, 21); return [...f.oG01, ...f.oG23, ...f.oB01, ...f.oB23]; };
  for (const t of [999.95, 1999.95, 86399.95, 1e6 + 0.95]) {
    const a = at(t), b = at(t + 0.1);
    // 0.1 秒で動くのは、いちばん細かいオクターブでもマスの数分の一。
    for (let i = 0; i < a.length; i++) expect(Math.abs(wrapDiff(b[i], a[i]))).toBeLessThan(0.1);
  }
});
