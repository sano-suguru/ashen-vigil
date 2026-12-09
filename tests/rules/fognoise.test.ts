// 仕上げの霧のノイズ（src/render/post.ts）：16 ビットの精度の GPU でも崩れないよう、大きなずれは JS で周期に巻き戻してから渡す。
// シェーダーそのものは確かめられないので、渡すずれの決まりだけを確かめる。
import { expect, test } from 'vitest';
import { fogOffsets, fogMap, octaves, NOISE_P, OCT } from '../../src/render/post';
import { Camera } from '../../src/render/camera';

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

test('霧の模様は地面に貼り付く：カメラが動いても回っても寄っても、地面の同じ所には模様の同じ所が来る', () => {
  const W = 1600, H = 900, wx = 1234.5, wy = 678.9;
  /** 地面の (wx, wy) が画面に映る所での、模様の位置（シェーダーの s とカメラのずれの和）。 */
  const at = (x: number, y: number, angle: number, zoom: number) => {
    const cam = new Camera();
    Object.assign(cam, { x, y, angle, zoom, w: W, h: H });
    const p = cam.toScreen(wx, wy), f = fogMap(cam, W, H);
    const dx = p.x / W - 0.5, dy = p.y / H - 0.5;
    return [f.m[0] * dx + f.m[1] * dy + f.x, f.m[2] * dx + f.m[3] * dy + f.y];
  };
  const base = at(1200, 700, 0, 3.6);
  for (const [x, y, angle, zoom] of [[1260, 650, 0, 3.6], [1200, 700, Math.PI / 4, 3.6], [1180, 720, Math.PI * 1.3, 2.2], [1230, 690, 0.4, 7.2]]) {
    const o = at(x, y, angle, zoom);
    expect(o[0]).toBeCloseTo(base[0], 9);
    expect(o[1]).toBeCloseTo(base[1], 9);
  }
});

test('穢れの霧の縁を回す向き（rot）は、画面の向きを地面の向きへ戻すカメラの計算と同じ', () => {
  const cam = new Camera();
  for (const angle of [0, Math.PI / 4, Math.PI * 0.75, Math.PI * 1.5]) {
    Object.assign(cam, { angle });
    const [c, s] = fogMap(cam, 1600, 900).rot;
    for (const [x, y] of [[1, 0], [0, 1], [0.6, -0.8]]) {
      const w = cam.screenDirToWorld(x, y);
      // シェーダーの dg と同じ式。
      expect(c * x + s * y).toBeCloseTo(w.x, 9);
      expect(c * y - s * x).toBeCloseTo(w.y, 9);
    }
  }
});
