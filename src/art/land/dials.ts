// 星見の塔の回る彫像。台座の四隅と軸を揃え、視線を持ち物の向きでも示す。
import { VoxelModel } from '../../render/voxel';
import { hh, jit, mix } from '../models';

type V = [number, number, number];
const stone = (x: number, y: number, z: number) => jit(mix(0x938870, 0xbfb39b, hh(x >> 1, y >> 2, z >> 2, 191)), x, y, z, 0.069);
const detail = (x: number, y: number, z: number) => jit(0x726a61, x, y, z, 0.098);
const blue = (x: number, y: number, z: number) => jit(0x59615b, x, y, z, 0.1);
const brass = (x: number, y: number, z: number) => jit(hh(x, y, z, 72) < 0.16 ? 0x53716c : 0xbf9952, x, y, z, 0.1);
const x = 11.5, y = 11.5;

export function dial(v: number) {
  const m = new VoxelModel(24, 24, 46);
  m.cyl(x, y, 0, 1, 11.85, detail);
  m.cyl(x, y, 2, 3, 10.6, stone);
  m.cyl(x, y, 4, 4, 9.4, blue);
  m.cyl(x, y, 5, 6, 9.8, stone);
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    m.ell(x + s * 7.4, y + t * 7.4, 2, 1, 1, 1, brass);
  }
  m.beam([x - 3, 19, 6], [x, 23, 6], 0.65, brass);
  m.beam([x + 3, 19, 6], [x, 23, 6], 0.65, brass);
  if (v === 0) monarch(m);
  if (v === 1) sentinel(m);
  if (v === 2) child(m);
  return m;
}

/** 王。足を踏み台に載せ、杖を膝の上に横たえたまま、自分の墓を指す。 */
function monarch(m: VoxelModel) {
  m.box(5, 5, 7, 18, 12, 13, detail);
  m.box(5, 5, 14, 18, 6, 28, blue);
  m.box(6, 5, 29, 17, 6, 29, stone);
  for (const t of [-1, 1]) {
    const p = x + t * 7;
    m.beam([p, 5, 9], [p, 5, 29], 1.1, stone);
    m.ell(p, 5, 30, 1.45, 1.45, 1.6, brass);
    m.beam([p, 8, 8], [p, 16, 15], 1.25, detail);
    m.beam([p, 7, 18], [p, 16, 18], 1.6, stone);
    m.ell(p, 17, 18, 1.69, 1.69, 2, stone);
    m.ell(p, 18, 17, 0.96, 0.96, 1.34, detail);
    m.ell(x + t * 3, 17, 8, 1.86, 3.38, 1.05, blue);
    m.beam([x + t * 3, 15, 8], [x + t * 3, 15, 16], 2.68, stone);
    m.beam([x + t * 4, 10, 23], [p, 11, 20], 2.1, stone);
  }
  m.ell(x, 12, 16, 5.6, 5.8, 2.7, stone);
  m.ell(x, 10, 21, 4.9, 3.5, 6.8, stone);
  for (const o of [-1, 1]) m.beam([x + o * 4, 11, 25], [x, 14, 21], 0.8, brass);
  m.beam([5, 16, 18], [21, 13, 23], 0.83, brass);
  m.ell(21, 13, 23, 1.64, 1.64, 1.64, brass);
  m.beam([5, 10, 20], [6, 17, 19], 1.41, stone);
  m.beam([18, 11, 21], [16, 19, 21], 1.51, stone);
  m.beam([16, 19, 21], [16, 22, 20], 0.7, stone);
  m.ell(x, 11, 29, 3.87, 3.63, 4.7, detail);
  m.ell(x, 13, 28.8, 2.8, 2.46, 3.55, stone);
  m.beam([x, 14, 27], [x, 15, 23], 1.88, detail);
  m.box(10, 15, 29, 13, 15, 29, 0x4a3d33);
  m.beam([x, 15, 29.6], [x, 16, 28.4], 0.8, stone);
  m.cyl(x, 11, 31, 32, 4, brass);
  for (let i = 0; i < 7; i++) {
    const a = 1.57 + i * Math.PI * 2 / 7;
    m.beam([x + Math.cos(a) * 3.6, 11 + Math.sin(a) * 3.6, 32],
      [x + Math.cos(a) * 4.25, 11 + Math.sin(a) * 4.25, i ? 34 + i % 2 : 36], 0.83, brass);
  }
}

/** 騎士。火の方へ半身で盾を出し、片手で兜を押さえる。 */
function sentinel(m: VoxelModel) {
  const L: V = [8, 8, 22], R: V = [15, 9, 22];
  for (const [a, b, c] of [[L, [7, 12, 16], [6, 11, 8]], [R, [16, 14, 14], [16, 7, 8]]] as [V,V,V][]) {
    m.beam(a, b, 2.2, stone); m.ell(...b, 2.51, 2.37, 2.68, detail);
    m.beam(b, c, 1.82, stone); m.ell(c[0], c[1] + 1.55, 7.8, 2.1, 3.9, 1.3, blue);
    m.beam([a[0], 7, 28], [c[0], 4, 10], 2.65, blue);
  }
  m.ell(12, 9, 24, 5.8, 4, 7.2, stone);
  m.ell(12, 9, 20, 5.5, 4.3, 1.45, detail);
  m.beam([6, 11, 23], [17, 12, 27], 0.76, brass);
  m.beam([6, 10, 28], [13, 18, 22], 2.1, detail);
  m.beam([18, 10, 28], [20, 12, 25], 2, stone);
  m.beam([20, 12, 25], [15, 15, 33], 1.6, stone);
  m.ell(13, 11, 32.4, 3.51, 3.47, 4.31, detail);
  m.cyl(13, 11, 32, 33, 3.74, stone);
  m.box(10, 14, 32, 16, 14, 32, 0x322e2b);
  m.beam([13, 15, 34], [13, 15, 30], 0.76, brass);
  m.beam([13, 12, 35], [12, 7, 40], 1.8, brass);
  m.beam([12, 7, 40], [8, 3, 36], 1.65, detail);
  for (let i = 0; i <= 14; i++) {
    const d = Math.min(6.4, 1 + 0.55 * i);
    m.beam([10 - d, 18, 12 + i], [10 + d, 20, 12 + i], 0.89, i === 14 ? brass : blue);
    for (const t of [-1, 1]) m.ell(10 + d * t, 19 + t, 12 + i, 0.83, 0.83, 0.86, stone);
  }
  m.beam([10, 20, 14], [10, 20, 25], 0.84, stone);
  m.beam([6, 19.3, 22], [14, 20.7, 22], 0.9, stone);
  m.ell(10, 21, 22, 1.12, 1.12, 1.12, brass);
}

/** 子ども。台に片膝をつき、片手で鳥籠を開け、空へ留まった鳩を指差す。 */
function child(m: VoxelModel) {
  m.box(6, 8, 7, 16, 14, 8, detail);
  m.beam([9, 10, 13], [7, 16, 11], 1.89, detail);
  m.ell(7, 17, 9, 1.66, 2.44, 1.4, blue);
  m.ell(13, 9, 11, 2, 3.3, 2.9, stone);
  m.beam([13, 9, 9], [14, 5, 8], 1.47, detail);
  m.ell(11, 11, 15.6, 4, 3, 6.2, stone);
  m.ell(11, 12, 23, 3.75, 3.37, 3.72, detail);
  m.ell(11, 14, 23, 2.65, 2.11, 2.6, stone);
  m.ell(11, 16, 23.8, 0.98, 0.68, 0.92, stone);
  m.beam([8, 12, 19], [6, 15, 26], 1.5, stone);
  m.beam([6, 15, 26], [5, 18, 31], 1.25, stone);
  m.beam([5, 18, 31], [5, 19, 34], 0.65, stone);
  m.beam([14, 11, 18], [17, 14, 15], 1.5, stone);
  m.cyl(18, 14, 7, 8, 3.35, blue);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.047 + 2;
    m.beam([18 + Math.cos(a) * 3, 14 + Math.sin(a) * 3, 8], [18, 14, 16], 0.56, brass);
  }
  m.ell(5, 19, 36.4, 2, 1.32, 1.37, stone);
  m.ell(7, 19, 37.8, 1.19, 1.18, 1.25, stone);
  m.beam([7.5, 19, 38], [9, 19, 38], 0.64, brass);
  for (const s of [-1, 1]) m.beam([5, 19, 37], [3, 19 + s * 4, 40 - s], 1.19, stone);
}
