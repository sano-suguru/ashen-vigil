// 地面に散らす小物のボクセルモデル（設計書 §10）：草むら・石・骨（飾り）と、調べられる壺・木箱。
// どれも 1 ボクセル＝ワールドの 1 単位で描く小さな物（騎士の背丈 30 に対して、壺と木箱は膝ほど）。
import { VoxelModel, shade, pick } from '../render/voxel';
import { C, hh, jit, mix } from './models';

// 草は地面より少し暗い葉に、先だけ明るい色（闇の中で草むらの形が浮く程度に）。
const GRASS = [0x3a4a2a, 0x43532e, 0x334227, 0x4a5a32];
const GRASS_TIP = [0x62723e, 0x5a6a3a, 0x6c7a42];
const DRY = [0x4e4632, 0x463f2e, 0x564c36, 0x3e382a];
const DRY_TIP = [0x6a5e44, 0x625840, 0x72664a];
const CLAY = [0x7a4c34, 0x6e442f, 0x84553a, 0x683f2c];

/** 草むら。v 0〜3 は青い草、4・5 は枯れた草（穢れた地面の上）。 */
export function tuft(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, 8);
  const dry = v >= 4;
  const s = 300 + v;
  const n = 14 + (v % 3) * 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hh(i, 0, 0, s) * 1.2;
    const lean = 0.8 + hh(i, 1, 0, s) * 2.4;
    const h = 3 + Math.floor(hh(i, 2, 0, s) * (v % 2 ? 5 : 4));
    const bx = 4 + Math.cos(a) * hh(i, 3, 0, s) * 2.4, by = 4 + Math.sin(a) * hh(i, 3, 0, s) * 2.4;
    for (let z = 0; z <= h; z++) {
      const t = z / h;
      const x = bx + Math.cos(a) * lean * t * t, y = by + Math.sin(a) * lean * t * t;
      const tip = z >= h - 1;
      const c = dry ? (tip ? pick(DRY_TIP, i, z, s) : pick(DRY, i, z, s)) : tip ? pick(GRASS_TIP, i, z, s) : pick(GRASS, i, z, s);
      m.put(x, y, z, shade(c, z === 0 ? 0.7 : 1));
    }
  }
  return m;
}

/** 小石の寄り集まり（2〜4 個）。上に苔が乗ることもある。 */
export function stones(v: number): VoxelModel {
  const m = new VoxelModel(10, 10, 4);
  const s = 400 + v;
  const n = 2 + (v % 3);
  for (let i = 0; i < n; i++) {
    const cx = 2.5 + hh(i, 0, 0, s) * 5, cy = 2.5 + hh(i, 1, 0, s) * 5;
    const r = 1.5 + hh(i, 2, 0, s) * (i === 0 ? 1.6 : 1);
    m.ell(cx, cy, 0, r * 1.2, r, r * 0.9, (x, y, z) => {
      let c = jit(pick(C.stone, i, 0, s), x, y, z, 0.06);
      if (z >= r * 0.6 && hh(x, y, z, s) < 0.35) c = mix(c, pick(C.moss, x, y, z), 0.6);
      return c;
    });
  }
  return m;
}

/** 骨のかけら：頭の骨と長い骨、またはあばら。 */
export function bonebits(v: number): VoxelModel {
  const m = new VoxelModel(12, 10, 4);
  const s = 500 + v;
  const bone = (x: number, y: number, z: number): number => jit(C.bone, x, y, z, 0.08, s);
  if (v % 3 !== 2) {
    // 頭の骨（目の穴は暗く）
    m.ell(4, 4, 1, 1.8, 2.1, 1.6, bone);
    m.put(3, 6, 1, 0x2a2622);
    m.put(5, 6, 1, 0x2a2622);
    m.put(4, 6, 0, shade(C.bone, 0.7));
  }
  // 長い骨（両端が太い）
  const a = hh(1, 0, 0, s) * Math.PI;
  const lx = 7 + Math.cos(a) * 3.5, ly = 5 + Math.sin(a) * 3.5, rx = 7 - Math.cos(a) * 3.5, ry = 5 - Math.sin(a) * 3.5;
  m.beam([lx, ly, 0], [rx, ry, 0], 0.4, bone);
  m.put(lx, ly, 1, bone(lx, ly, 1));
  m.put(rx, ry, 1, bone(rx, ry, 1));
  if (v % 3 === 2) {
    // あばら（弧が並ぶ）
    for (let i = 0; i < 4; i++) for (let k = -2; k <= 2; k++) m.put(2 + i * 2, 4 + k, Math.abs(k) < 2 ? 1 : 0, bone(2 + i * 2, 4 + k, 0));
  }
  return m;
}

/** 壺。v 0 は無傷、1 は調べた後の割れた姿（下半分と、散らばったかけら）。 */
export function pot(v: number): VoxelModel {
  const m = new VoxelModel(9, 9, 9);
  const s = 600;
  const prof = [2.2, 3.0, 3.4, 3.5, 3.3, 2.8, 2.2, 2.0, 2.5];
  const broken = v === 1;
  for (let z = 0; z < prof.length; z++) {
    m.cyl(4, 4, z, z, prof[z], (x, y, zz) => {
      if (broken && zz > 2 + Math.floor(hh(x, y, 0, s) * 3)) return 0;
      let c = pick(CLAY, x + y, zz, s);
      if (zz === 4) c = shade(c, 0.78); // 胴の帯
      if (zz >= 7) c = shade(c, 1.1);
      return jit(c, x, y, zz, 0.05);
    });
  }
  // 口の中は暗く
  m.cyl(4, 4, broken ? 1 : 7, 8, broken ? 2.2 : 1.4, (_x, _y, z) => (broken && z > 2 ? 0 : 0x1e1814));
  if (broken) {
    for (let i = 0; i < 6; i++) {
      const a = hh(i, 0, 0, s) * Math.PI * 2, d = 3.6 + hh(i, 1, 0, s) * 1.2;
      m.put(4 + Math.cos(a) * d, 4 + Math.sin(a) * d, 0, pick(CLAY, i, 0, s));
    }
  }
  return m;
}

/** 木箱。v 0 は無傷、1 は調べた後の蓋が外れ板の抜けた姿。 */
export function crate(v: number): VoxelModel {
  const m = new VoxelModel(11, 10, 8);
  const s = 700;
  const broken = v === 1;
  const x0 = 2, y0 = 2, x1 = 8, y1 = 7, z1 = 6;
  m.box(x0, y0, 0, x1, y1, z1, (x, y, z) => {
    const ex = x === x0 || x === x1, ey = y === y0 || y === y1, ez = z === 0 || z === z1;
    const edge = (ex ? 1 : 0) + (ey ? 1 : 0) + (ez ? 1 : 0);
    const shell = edge >= 1;
    if (!shell) return broken ? 0 : 0x241c16;
    if (broken && ez && z === z1) return 0; // 蓋なし
    if (broken && ey && y === y1 && !ex && z > 1 && z < 5 && x > 3) return 0; // 抜けた板
    if (edge >= 2) return jit(C.timber[2], x, y, z, 0.06);
    // 板の継ぎ目（2 ボクセルごと）
    const c = pick(C.woodGrey, ex ? y : x, Math.floor(z / 2), s);
    return jit(z % 2 === 0 ? shade(c, 0.86) : c, x, y, z, 0.05);
  });
  if (broken) {
    // 外れた蓋の板
    m.box(0, 8, 0, 6, 8, 0, (x, y, z) => jit(pick(C.woodGrey, x, 1, s), x, y, z, 0.06));
    m.box(9, 3, 0, 9, 8, 0, (x, y, z) => jit(pick(C.woodGrey, y, 2, s), x, y, z, 0.06));
  }
  return m;
}
