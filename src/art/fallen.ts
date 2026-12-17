// 落ちた町の跡（設計書 §55「落ちた町から始める時」）：昨夜、群れに門を破られて落ちた町の、焼け落ちた家・焼けた荷車・
// 古い町の壁の残り・死んだ家畜。何年も前に落ちた町の跡（ruin・landmarks.ts）と違い、苔も草もなく、煤と燠がまだ新しい。
import { VoxelModel, shade, pick } from '../render/voxel';
import { C, hh, jit, mix, masonry, rubble, charBeam, ashFloor, sootStone } from './models';

/** 焼け落ちた家の型の数（どれも同じ大きさ。立ち残った壁の高さと崩れ方が違う）。 */
export const BURNT_HOUSE_VARIANTS = 3;

/** 焼け落ちた家：灰の床に、煤けた石の腰壁が途切れ途切れに残り、焦げた梁が倒れかかる。燠がまだ赤い。 */
export function burntHouse(v: number): VoxelModel {
  const W = 30, D = 24, H = 16;
  const m = new VoxelModel(W, D, H);
  const S = 1210 + v * 17;
  ashFloor(m, 1, 1, W - 2, D - 2, S);
  // 立ち残った腰壁：角ほど高く、真ん中ほど崩れている。型ごとに崩れた面が違う。
  const x0 = 2, y0 = 3, x1 = W - 3, y1 = D - 3;
  const top = (u: number, len: number, face: number) => {
    const edge = Math.min(u, len - u) / Math.max(1, len);
    const broken = (face + v) % 4 === 0 ? 0.25 : 1;
    return Math.round((3 + (1 - edge * 2) * 8 * broken) * (0.7 + hh(u, face, v, S) * 0.5));
  };
  const face = (ax: number, ay: number, bx: number, by: number, f: number) => {
    const len = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let u = 0; u <= len; u++) {
      const x = ax + Math.sign(bx - ax) * u, y = ay + Math.sign(by - ay) * u;
      const t = top(u, len, f);
      for (let z = 1; z <= t; z++) m.put(x, y, z, sootStone(u, z, S + f, x, y, 12));
    }
  };
  face(x0, y1, x1, y1, 0);
  face(x0, y0, x1, y0, 1);
  face(x0, y0, x0, y1, 2);
  face(x1, y0, x1, y1, 3);
  // 焼け落ちた屋根の梁：二、三本が壁から床へ倒れかかる。
  charBeam(m, [x0 + 2, y0 + 3 + v, 10], [x1 - 3, y1 - 4, 1], 0.7);
  charBeam(m, [x1 - 2, y0 + 2, 8 - v], [x0 + 5, y1 - 2 - v, 1], 0.6);
  if (v !== 1) charBeam(m, [x0 + 9, y0 + 1, 6], [x0 + 12, y1 - 1, 1], 0.5);
  // 崩れた屋根と壁の山。
  rubble(m, 9 + v * 3, 10, 5, 4, 3, S + 3, 0.6);
  rubble(m, 20 - v * 2, 15, 4, 3, 2, S + 4, 0.7);
  // まだ燠の残る所。
  for (let i = 0; i < 10; i++) {
    const x = Math.round(5 + hh(i, 0, v, S) * (W - 10)), y = Math.round(6 + hh(i, 1, v, S) * (D - 12));
    m.put(x, y, 1, hh(i, 2, v, S) < 0.4 ? C.emberHot : C.ember);
  }
  return m;
}

/** 焼けた荷車：逃げる途中で倒れ、火が移った荷台。焦げた板と、外れた車輪。 */
export function burntCart(): VoxelModel {
  const m = new VoxelModel(28, 16, 10);
  const S = 1260;
  const board = (x: number, y: number, z: number) => {
    const c = jit(pick(C.wood, x >> 1, z, S), x, y, z, 0.07);
    return hh(x, y, z, S) < 0.55 ? mix(c, pick(C.char, x, y, z), 0.8) : c;
  };
  // 傾いた荷台：片側が地面に落ち、板が焼け抜けている。
  m.box(3, 3, 0, 19, 10, 0, (x, y, z) => (hh(x, y, 0, S + 1) < 0.2 ? 0 : board(x, y, z)));
  for (const y of [3, 10]) m.box(3, y, 1, 19, y, 4, (x, yy, z) => (z > 1 + ((x * 7) % 4) ? 0 : board(x, yy, z)));
  // 外れて倒れた車輪。
  for (let a = 0; a < Math.PI * 2; a += 0.12) m.put(23 + Math.cos(a) * 4, 7 + Math.sin(a) * 4, 0, shade(C.iron, 1.2));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; m.beam([23, 7, 0], [23 + Math.cos(a) * 3.4, 7 + Math.sin(a) * 3.4, 0], 0.3, pick(C.char, k, 0, 0)); }
  // 折れた轅と、こぼれた焦げた荷。
  charBeam(m, [3, 6, 1], [0, 2, 0], 0.4);
  rubble(m, 11, 7, 3, 2, 2, S + 2, 0.8);
  return m;
}

/** 古い町の壁の残りの型の数。 */
export const WALL_STUB_VARIANTS = 2;

/** 古い町の壁の残り：町が持ちこたえていた頃の石壁の一片。上が欠け、昨夜の群れに破られた口の脇に崩れた石が散る。 */
export function wallStub(v: number): VoxelModel {
  const W = 32, D = 8, H = 16;
  const m = new VoxelModel(W, D, H);
  const S = 1280 + v * 13;
  for (let x = 0; x < W; x++) {
    // 型 0 は片側が高く残り、型 1 は真ん中が破られて両脇が残る。
    const edge = v === 0 ? 1 - x / W : Math.abs(x - W / 2) / (W / 2);
    const t = Math.round(3 + edge * 10 * (0.75 + hh(x, 0, v, S) * 0.35));
    for (let y = 2; y <= 5; y++) for (let z = 0; z < t; z++) m.put(x, y, z, masonry(x + y, z, S, x, y, { moss: 0.15, soot: 0.25 }));
  }
  rubble(m, v === 0 ? 26 : 16, 1, 5, 2, 2, S + 1, 0.15);
  return m;
}

/** 死んだ家畜の型の数（牛・羊）。 */
export const CARCASS_VARIANTS = 2;

/** 死んだ家畜：逃げ遅れて倒れた牛か羊。横倒しで、腹のあたりが裂けている。 */
export function carcass(v: number): VoxelModel {
  const m = new VoxelModel(20, 12, 7);
  const S = 1300 + v;
  const cow = v === 0;
  const hide = cow ? [0x4a3a2c, 0x54412f, 0x3f3226] : [0x8a8476, 0x948e80, 0x7e786b];
  const skin = (x: number, y: number, z: number) => jit(pick(hide, x, y, z), x, y, z, 0.06);
  const [bx, rx, ry, rz] = cow ? [9, 6, 3.4, 3] : [10, 4, 2.6, 2.4];
  // 胴（横倒し）と頭。
  m.ell(bx, 6, rz, rx, ry, rz, skin);
  m.ell(bx + rx + (cow ? 2.5 : 2), 6.5, 1.6, cow ? 2.6 : 1.8, cow ? 1.8 : 1.4, cow ? 1.7 : 1.4, skin);
  if (cow) for (const dy of [-1, 1]) m.put(bx + rx + 3, 6.5 + dy * 1.6, 3, 0x9a8f78); // 角
  // 投げ出した脚。
  for (const [dx, dz] of [[-3, 1], [-1, 1], [2, 1], [4, 1]]) m.beam([bx + dx, 8, dz], [bx + dx + 1, 11, 0], 0.5, (x, y, z) => shade(skin(x, y, z), 0.85));
  // 裂けた腹と、地面の血。
  m.ell(bx, 4, 1.6, 2.2, 1, 1.2, (x, y, z) => mix(C.stain, 0x5a1e18, hh(x, y, z, S)));
  for (let i = 0; i < 6; i++) m.put(bx - 3 + hh(i, 0, v, S) * 7, 1 + hh(i, 1, v, S) * 2, 0, C.stain);
  return m;
}
