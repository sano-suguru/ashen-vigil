// 本拠地の門と、主人公が置く守りの物・宝の櫃のモデル。
import { VoxelModel, shade, pick, hash3 } from '../render/voxel';
import { C, hh, jit } from './models';

const wood = (s: number) => (x: number, y: number, z: number) => jit(pick(C.timber, x >> 1, y >> 1, s), x, y, z, 0.08, s);
const plank = (s: number) => (x: number, y: number, z: number) => jit(pick(C.wood, x, z >> 1, s), x, y, z, 0.07, s);
const grey = (s: number) => (x: number, y: number, z: number) => jit(pick(C.woodGrey, x >> 1, y, s), x, y, z, 0.07, s);
const stoneC = (s: number) => (x: number, y: number, z: number) => jit(pick(C.stone, (x + z) >> 1, y >> 1, s), x, y, z, 0.07, s);

/**
 * 門（lychgate）：墓地の入口の、屋根を掛けた門。真ん中に棺を置く石の台がある。人は台の脇を通る。
 * v = 1 は蓋の開いた棺が載っている（主人公の起き上がった棺）。
 */
export function lychgate(v: number): VoxelModel {
  const m = new VoxelModel(30, 20, 26), S = 6101;
  for (const x of [4, 25]) {
    m.box(x - 1, 3, 0, x + 1, 16, 3, stoneC(S));
    for (const y of [4, 15]) { m.box(x, y, 4, x, y, 15, wood(S)); m.beam([x, y, 11], [x === 4 ? x + 3 : x - 3, y, 15], 0.5, wood(S + 1)); }
    m.box(x, 4, 15, x, 15, 15, wood(S));
    for (let y = 5; y < 15; y += 2) m.box(x, y, 4, x, y, 8, grey(S));
    m.box(x, 4, 9, x, 15, 9, wood(S + 2));
  }
  m.box(3, 4, 16, 26, 4, 16, wood(S)); m.box(3, 15, 16, 26, 15, 16, wood(S));
  for (let y = 0; y < 20; y++) {
    const k = Math.min(y, 19 - y), z = 15 + Math.round(k * 0.92);
    for (let x = 1; x <= 28; x++) {
      if (hh(x >> 1, y >> 1, 3, S) < 0.05) continue;
      const c = jit(shade(pick(C.shingle, x >> 1, y >> 1, S), (y & 1) ? 0.86 : 1.05), x, y, z, 0.07, S);
      m.put(x, y, z, c); m.put(x, y, z - 1, shade(c, 0.7));
      if (hh(x, y, 9, S) < 0.13) m.put(x, y, z, jit(pick(C.moss, x, y, S), x, y, z, 0.1));
    }
  }
  m.box(1, 9, 24, 28, 10, 24, wood(S + 3));
  m.box(11, 6, 0, 18, 13, 2, stoneC(S + 4));
  if (v === 1) {
    m.box(12, 5, 3, 17, 14, 5, plank(S + 5)); m.box(13, 6, 4, 16, 13, 5, 0); m.box(13, 6, 3, 16, 13, 3, jit(0x4c463c, 1, 1, 1));
    m.beam([20, 6, 1], [20, 14, 4], 1, plank(S + 6));
  }
  m.light(4, 17, 12, 90);
  return m;
}

/** 宝の櫃：木の櫃と鉄帯の櫃。2・3 は開いた姿。 */
export function chest(v: number): VoxelModel {
  const m = new VoxelModel(18, 14, 14), iron = (v & 1) === 1, open = v >= 2, S = 6201 + v;
  m.box(2, 3, 0, 15, 10, 5, plank(S));
  const band = iron ? C.bronze : C.ironDark;
  for (const x of [2, 6, 11, 15]) m.box(x, 3, 0, x, 10, 5, band);
  if (open) {
    m.box(3, 4, 4, 14, 9, 5, 0); m.box(3, 4, 3, 14, 9, 3, 0x1a1512);
    m.box(2, 2, 5, 15, 2, 10, plank(S)); for (const x of [2, 6, 11, 15]) m.box(x, 2, 5, x, 2, 10, band);
  } else {
    m.box(2, 3, 6, 15, 10, 7, plank(S + 1)); m.box(2, 4, 8, 15, 9, 8, plank(S + 1));
    for (const x of [2, 6, 11, 15]) { m.box(x, 3, 6, x, 10, 7, band); m.box(x, 4, 8, x, 9, 8, band); }
    m.box(8, 11, 4, 9, 11, 6, iron ? C.gold : C.iron);
  }
  return m;
}

/** 棘の床：杭を斜めに植えた溝。 */
export function spikes(): VoxelModel {
  const m = new VoxelModel(28, 28, 12), S = 6301;
  for (let y = 2; y < 26; y++) for (let x = 2; x < 26; x++) if (hh(x, y, 0, S) < 0.8) m.put(x, y, 0, jit(pick(C.soil, x >> 1, y >> 1, S), x, y, 0, 0.12));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = 5 + i * 6 + (j & 1) * 2, y = 5 + j * 6, h = 7 + Math.floor(hash3(i, j, S) * 4);
    m.beam([x, y, 0], [x + 1.6, y + 1.2, h], 0.9, grey(S)); m.put(x + 2, y + 1, h, 0x8d8578);
  }
  return m;
}

/** 油壺の仕掛け：踏むと割れて燃える壺を、低い枠に並べた物。 */
export function firepot(): VoxelModel {
  const m = new VoxelModel(24, 24, 11), S = 6401;
  m.box(3, 3, 0, 20, 20, 0, grey(S)); m.box(3, 3, 1, 20, 3, 1, wood(S)); m.box(3, 20, 1, 20, 20, 1, wood(S)); m.box(3, 3, 1, 3, 20, 1, wood(S)); m.box(20, 3, 1, 20, 20, 1, wood(S));
  for (const [x, y] of [[8, 8], [15, 9], [9, 15], [16, 16]] as const) { m.ell(x, y, 3.4, 2.7, 2.7, 3, (a, b, c) => jit(0x5a3a2a, a, b, c, 0.12, S)); m.cyl(x, y, 6, 6, 1.4, 0x3a2620); m.put(x, y, 7, C.ember); }
  return m;
}

/** 据え付けの弩。弓は南（+y）を向く。 */
export function ballista(): VoxelModel {
  const m = new VoxelModel(34, 34, 18), S = 6501;
  m.beam([17, 17, 0], [17, 17, 8], 1.4, wood(S));
  for (const [x, y] of [[8, 9], [26, 9], [17, 28]] as const) m.beam([x, y, 0], [17, 17, 7], 1, wood(S));
  m.box(15, 6, 9, 19, 29, 11, plank(S)); m.box(16, 6, 12, 18, 29, 12, grey(S)); m.box(17, 8, 12, 17, 31, 12, C.iron);
  for (const k of [-1, 1]) for (let i = 0; i < 14; i++) m.box(17 + k * (3 + i), 27 - Math.floor((i * i) / 26), 10, 17 + k * (3 + i), 28 - Math.floor((i * i) / 26), 12, wood(S + 1));
  for (const k of [-1, 1]) m.beam([17 + k * 16, 20, 11], [17, 12, 12], 0.4, 0xa09880);
  m.box(13, 7, 9, 21, 8, 12, C.ironDark);
  return m;
}

/** 聖灯：祈りを籠めた灯籠。霊はこの光を越えられない。 */
export function holylamp(): VoxelModel {
  const m = new VoxelModel(16, 16, 30), S = 6601;
  m.box(4, 4, 0, 11, 11, 2, stoneC(S)); m.box(5, 5, 3, 10, 10, 4, stoneC(S + 1)); m.box(7, 7, 5, 8, 8, 17, stoneC(S + 2));
  m.box(4, 4, 18, 11, 11, 18, stoneC(S)); for (const x of [5, 10]) for (const y of [5, 10]) m.box(x, y, 19, x, y, 24, C.ironDark);
  m.box(6, 6, 19, 9, 9, 22, 0xe8dca0); m.box(4, 4, 25, 11, 11, 25, stoneC(S)); m.box(5, 5, 26, 10, 10, 27, stoneC(S)); m.box(7, 7, 28, 8, 8, 29, C.gold);
  m.light(8, 8, 21, 120);
  return m;
}

/** 薬草の作業台。 */
export function herbbench(): VoxelModel {
  const m = new VoxelModel(34, 20, 22), S = 6701;
  for (const x of [3, 30]) for (const y of [4, 15]) m.box(x, y, 0, x, y, 7, wood(S));
  m.box(2, 3, 8, 31, 16, 8, plank(S)); m.box(2, 3, 9, 31, 3, 18, plank(S + 1)); m.box(3, 4, 13, 30, 6, 13, grey(S));
  for (let i = 0; i < 6; i++) { const x = 5 + i * 5; m.box(x, 4, 14, x + 1, 5, 16, [0x4a5236, 0x5c3a35, 0x3e5040, 0x6a5d40, 0x4b3a55, 0x7c5a26][i]); }
  m.ell(10, 11, 10, 3, 3, 2, (x, y, z) => jit(0x5c5a55, x, y, z, 0.1)); m.box(18, 9, 9, 24, 13, 9, C.parchment[0]); m.box(26, 8, 9, 28, 10, 12, 0x3e5040);
  for (let x = 4; x < 30; x += 4) m.box(x, 3, 17, x + 1, 4, 20, pick(C.moss, x, 1, S));
  return m;
}
