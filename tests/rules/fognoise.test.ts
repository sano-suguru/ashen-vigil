// 仕上げの霧のノイズ（src/render/post.ts）：16 ビットの精度の GPU でも崩れないよう、大きなずれは JS で周期に巻き戻してから渡す。
// シェーダーそのものは確かめられないので、渡すずれの決まりだけを確かめる。
import { expect, test } from 'vitest';
import { fogOffsets, fogMap, flowParams, dotParams, octaves, NOISE_P, OCT, FLOW_WRAP, FLOW_SPAN, LAKE_RIPPLE, FLOW_SWAP } from '../../src/render/post';
import { CHUNK, CHUNK_OVER } from '../../src/render/chunk';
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

test('水の模様は地面のドットに揃う：画面のどの画素からも、そこに描かれた塊のドットの番号が出る（カメラを動かしても回しても寄っても）', () => {
  // 巻き戻す周期は、塊の区切りとノイズの周期の両方の倍数（巻き戻してもドットの升目も模様も変わらない）。
  expect(FLOW_WRAP % CHUNK).toBe(0);
  expect(FLOW_WRAP % (NOISE_P * FLOW_SPAN)).toBe(0);
  for (const l of [...LAKE_RIPPLE, FLOW_SWAP]) expect(FLOW_WRAP % (NOISE_P * l)).toBe(0);
  const W = 1600, H = 900, s = CHUNK / (CHUNK + CHUNK_OVER);
  for (const [x, y, angle, zoom] of [[1260.3, 650.7, 0, 3.6], [5100.2, 2300.9, Math.PI / 4, 3.6], [1180, 720, Math.PI * 1.3, 2.2], [3333.3, 1500.5, 0.4, 7.2]]) {
    const cam = new Camera();
    Object.assign(cam, { x, y, angle, zoom, w: W, h: H });
    const { wM, wI, wCam } = flowParams(12.3, fogMap(cam, W, H));
    for (const [cx, cy, i, j] of [[Math.floor(x / CHUNK), Math.floor(y / CHUNK), 3, 250], [Math.floor(x / CHUNK) + 1, Math.floor(y / CHUNK), 254, 0], [Math.floor(x / CHUNK), Math.floor(y / CHUNK) - 1, 128, 77]]) {
      // 塊 (cx, cy) のドット (i, j) の真ん中は、塊を CHUNK_OVER だけ引き伸ばして描くので、ワールドではこの位置に映る。
      // 最後のドット（255）の真ん中は隣の塊に重なり、後から描く隣の塊に隠れるので、見えるドットだけを試す。
      const p = cam.toScreen(cx * CHUNK + (i + 0.5) / s, cy * CHUNK + (j + 0.5) / s);
      const dx = p.x / W - 0.5, dy = p.y / H - 0.5;
      // シェーダーの waterRipple と同じ式。
      const wp = [wM[0] * dx + wM[1] * dy + wCam[0], wM[2] * dx + wM[3] * dy + wCam[1]];
      const dt = wp.map((v) => { const ch = Math.floor(v / CHUNK); return ch * CHUNK + Math.floor((v - ch * CHUNK) * s); });
      const wrap = (v: number) => ((v % FLOW_WRAP) + FLOW_WRAP) % FLOW_WRAP;
      expect(dt[0]).toBe(wrap(cx * CHUNK + i));
      expect(dt[1]).toBe(wrap(cy * CHUNK + j));
      // 同じドットの中のずれた画素からも、流れの絵はドットの真ん中で引く（シェーダーの e と dc と同じ式）。
      const q = cam.toScreen(cx * CHUNK + (i + 0.8) / s, cy * CHUNK + (j + 0.25) / s);
      const ex = q.x / W - 0.5, ey = q.y / H - 0.5;
      const qp = [wM[0] * ex + wM[1] * ey + wCam[0], wM[2] * ex + wM[3] * ey + wCam[1]];
      const e = qp.map((v) => { const ch = Math.floor(v / CHUNK); return (Math.floor((v - ch * CHUNK) * s) + 0.5) / s - (v - ch * CHUNK); });
      expect(ex + wI[0] * e[0] + wI[1] * e[1]).toBeCloseTo(dx, 9);
      expect(ey + wI[2] * e[0] + wI[3] * e[1]).toBeCloseTo(dy, 9);
    }
  }
});

test('網点は持ち上げた地面の点に張り付く：台の上でも、真ん中の地面の高さ（gz）が変わっても、画素からそこに描いた地面の点が出る', () => {
  const W = 1600, H = 900;
  for (const [x, y, angle, zoom, gz] of [[1260.3, 650.7, 0, 3.6, 0], [5100.2, 2300.9, Math.PI / 4, 3.6, 31.5], [1180, 720, Math.PI * 1.3, 2.2, 70.25], [3333.3, 1500.5, 0.4, 7.2, 12]]) {
    for (const L of [0, 17.75, 48, 95.5]) {
      const cam = new Camera();
      Object.assign(cam, { x, y, angle, zoom, w: W, h: H, gz, ground: () => L });
      const { dM, dCam, dLift } = dotParams(fogMap(cam, W, H), 1);
      for (const [wx, wy] of [[x + 3.25, y - 7.5], [x - 40.5, y + 22.25], [x + 0.5, y + 0.5]]) {
        const p = cam.toScreen(wx, wy);
        // シェーダーの worldDither に渡す d と同じ式（高さ L の地面は (L − gz) だけ上に写るので、その分を戻す）。
        const dx = p.x / W - 0.5, dy = p.y / H - 0.5 + (L - dLift[0]) * dLift[1];
        const wp = [dM[0] * dx + dM[1] * dy + dCam[0], dM[2] * dx + dM[3] * dy + dCam[1]];
        // 塊の大きさで巻き戻した差（升の位置は塊ごとに決まるので、塊の倍数のずれは同じ所）。
        const off = (a: number, b: number) => { const d = (a - b) / CHUNK; return (d - Math.round(d)) * CHUNK; };
        expect(off(wp[0], wx)).toBeCloseTo(0, 6);
        expect(off(wp[1], wy)).toBeCloseTo(0, 6);
      }
    }
  }
});
