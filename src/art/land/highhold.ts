// 高地と灰の荒野の、主の間の物。形は番号（world/land/highhold.ts）ごとに一つ。
// 膝より高い柱はその真下の床も塞ぐ（game/footprint.ts）ので、張り出しは小さくし、残骸はどこも膝より低くする。
import { VoxelModel, pick, shade, MAT, withMat } from '../../render/voxel';
import { C, hh, jit, mix, vn, rng, timberC, woodC, ironC } from '../models';
import { HIGHHOLD as H } from '../../world/land/highhold';

type V3 = [number, number, number];
const { sin, cos, PI, hypot, round, abs, min, max, sqrt } = Math;
/** 切りたての、明るい石。上の面と角は白く、縦に鑿の筋が入る。 */
const CUT = [0x9a968a, 0x8f8b80, 0xa39f93, 0x86837a], ROCK = [0x55524c, 0x4c4a46, 0x5f5b54, 0x454340], BRASS = [0x9a7a3c, 0x86682f, 0xae8d4a, 0x6c5428], ROPE = [0x8a7a5a, 0x7a6b4c, 0x96866a];
const BONE = [0xb4aa94, 0xa59b86, 0xc0b7a2, 0x978d78], TAG = [0xb8a884, 0xa8966e, 0xc6b896], BLACK = [0x1d1c22, 0x2a2933, 0x1a191f, 0x302e38], INK = 0x3a2a20;
const cutC = (x: number, y: number, z: number): number => jit(hh(x, y, 0, 21) < 0.16 ? CUT[3] : vn(x, y, z, 5, 22) > 0.55 ? CUT[0] : CUT[1], x, y, z, 0.04);
/** 積んだ石（目地が見える）。 */
const wallC = (x: number, y: number, z: number): number => withMat(cutC(x, y, z), MAT.stone);
const rockC = (x: number, y: number, z: number): number => jit(vn(x, y, z, 5, 5) > 0.6 ? ROCK[2] : vn(x, y, z, 4, 6) < 0.3 ? ROCK[3] : ROCK[0], x, y, z, 0.07);
// 骨の色は広いむらで変える（マスごとに選ぶと、束ねた骨が網目状に欠けて見えた）。
const boneC = (x: number, y: number, z: number): number => { const n = vn(x, y, z, 5, 9); return jit(BONE[n < 0.34 ? 3 : n < 0.52 ? 1 : n < 0.72 ? 0 : 2], x, y, z, 0.035); };
const brassC = (x: number, y: number, z: number): number => jit(hh(x, y, z, 4) < 0.14 ? 0x5a6a4c : pick(BRASS, x, y, z), x, y, z, 0.08);
const ropeC = (x: number, y: number, z: number): number => jit(pick(ROPE, x + z, y, z), x, y, z, 0.08);
const blackC = (x: number, y: number, z: number): number => jit(vn(x, y, z, 4, 7) > 0.66 ? 0x3e3b4a : vn(x, y, z, 5, 8) < 0.35 ? BLACK[2] : BLACK[1], x, y, z, 0.08);
const burnC = (k: number) => (x: number, y: number, z: number): number => (vn(x, y, z, 3, 31) < k ? jit(pick(C.char, x, y, z), x, y, z, 0.1) : woodC(x, y, z));
const cloth = (c: number) => (x: number, y: number, z: number): number => jit((x + y) % 3 === 0 ? shade(c, 0.84) : c, x, y, z, 0.07);
/** 床に散る細かな欠片（踏んで通れる）。 */
function litter(m: VoxelModel, n: number, s: number, c: (x: number, y: number, z: number) => number, z1 = 1): void { const R = rng(s); for (let i = 0; i < n; i++) { const x = (R() * m.w) | 0, y = (R() * m.d) | 0; if (m.get(x, y, 0)) continue; m.put(x, y, 0, c(x, y, 0)); if (z1 > 1 && R() < 0.35) m.put(x, y, 1, c(x, y, 1)); } }
/** 曲がった骨。 */
function bend(m: VoxelModel, p: readonly V3[], r0: number, r1: number, c: (x: number, y: number, z: number) => number): void { for (let i = 1; i < p.length; i++) m.beam(p[i - 1], p[i], r0 + ((r1 - r0) * i) / p.length, c); }
const tag = (m: VoxelModel, x: number, y: number, z: number): void => { m.put(x, y, z, ropeC(x, y, z)); for (const [dx, dz] of [[0, -1], [0, -2], [1, -1], [1, -2]] as const) m.put(x + dx, y, z + dz, dx && dz === -2 ? INK : jit(pick(TAG, x, y, z), x + dx, y, z + dz, 0.08)); };
const skull = (m: VoxelModel, x: number, y: number, z: number): void => { m.box(x, y, z, x + 1, y + 1, z + 1, boneC); m.put(x, y + 1, z, 0x1a1614); m.put(x + 1, y + 1, z + 1, shade(BONE[2], 1.08)); };

// ───── 奈落の底

/** 石を吊った櫓：三本の脚の頂から、楔で割った床石を吊る。床を割って出る蟲に脚を折らせると、石がその上へ落ちる。 */
function derrick(down: boolean): VoxelModel {
  const m = new VoxelModel(26, 24, 44);
  if (down) {
    m.box(9, 8, 0, 17, 14, 1, (x, y, z) => (x === 13 && y > 9 ? 0 : cutC(x, y, z))); m.box(10, 9, 2, 12, 13, 2, cutC); m.box(14, 8, 2, 17, 11, 2, cutC);
    m.beam([1, 3, 1], [18, 6, 1], 0.9, timberC); m.beam([4, 21, 1], [21, 16, 1], 0.9, timberC); m.beam([20, 2, 1], [24, 20, 1], 0.9, timberC); for (let i = 0; i < 9; i++) m.put(4 + i, 12 + round(sin(i * 0.9) * 2), 1, ropeC(i, 2, 1));
    for (const [x, y] of [[2, 20], [23, 20], [12, 2]] as const) m.box(x, y, 0, x + 1, y + 1, 2, timberC); litter(m, 70, 11, cutC, 2); return m;
  }
  const top: V3 = [13, 11, 40]; for (const p of [[2, 21, 0], [24, 21, 0], [13, 1, 0]] as V3[]) { m.beam(p, top, 1.05, timberC); m.ell(p[0], p[1], 0, 2.4, 2.2, 2, rockC); }
  m.beam([4, 20, 9], [22, 20, 9], 0.6, timberC); m.beam([6, 17, 19], [20, 17, 19], 0.5, timberC); m.beam([4, 20, 9], [13, 4, 9], 0.5, timberC);
  for (let z = 37; z <= 42; z++) for (const [x, y] of [[12, 11], [14, 11], [13, 10], [13, 12]] as const) if (z % 2) m.put(x, y, z, ropeC(x, y, z));
  // 滑車と、四つ手の鉄の鉤で吊った床石。側面に楔の穴の列。
  m.box(12, 10, 35, 14, 12, 37, ironC); for (let z = 27; z < 35; z++) m.put(13, 11, z, ropeC(13, 11, z));
  for (const [x, y] of [[9, 9], [17, 9], [9, 14], [17, 14]] as const) m.beam([13, 11, 27], [x, y, 23], 0.4, ironC);
  m.box(8, 8, 14, 18, 15, 22, (x, y, z) => { const e = (x === 8 || x === 18 ? 1 : 0) + (y === 8 || y === 15 ? 1 : 0) + (z === 14 || z === 22 ? 1 : 0); return y === 15 && z === 20 && x % 3 === 0 ? 0x2a2826 : shade(cutC(x, y, z), e >= 2 ? 1.16 : 1); });
  // 引き綱は脚の根元の杭に巻く。
  m.beam([13, 11, 39], [23, 20, 4], 0.3, ropeC); m.box(22, 18, 2, 25, 18, 5, ropeC); return m;
}
/** 底から生えた石の牙。内へ反り、先は蟲に擦られて白く光る。 */
function fang(low: boolean): VoxelModel {
  const m = new VoxelModel(low ? 24 : 18, 20, low ? 16 : 34), one = (x: number, y: number, r: number, h: number, l: number): void => { for (let z = 0; z <= h; z++) { const t = z / h, q = r * (1 - t ** 1.5) + 0.35, cy = y + l * t * t; m.cyl(x + sin(t * 2) * 0.7, cy, z, z, q, (a, b, c) => { const f = rockC(a, b, c); return t > 0.72 ? mix(f, 0xc8c2b2, (t - 0.72) * 2.4) : hh(a, b, c >> 2, 6) < 0.14 ? shade(f, 0.75) : f; }); } };
  if (low) { one(5, 9, 3.6, 13, 3.4); one(12, 11, 3, 9, 2.8); one(18, 8, 3.8, 15, 3.6); } else { one(8, 7, 5.6, 31, 7); one(14, 9, 2.6, 13, 3); one(3, 8, 2.2, 9, 2.4); }
  litter(m, 34, 5, rockC, 2); return m;
}
/** 切り残した段：三段に切った石の棚。上に楔と槌が置いたままになっている。 */
function bench(): VoxelModel {
  const m = new VoxelModel(38, 22, 26);
  for (let x = 0; x < 38; x++) for (let y = 0; y < 22; y++) { const u = vn(x, 0, 0, 5, 3) * 2, h = y < 6 - u * 0.4 ? 21 : y < 12 ? 14 : y < 18 ? 7 : hh(x, y, 0, 4) < 0.25 ? 1 : 0, cut = (x === 0 || x === 37) && y > 2; if (cut) continue; for (let z = 0; z <= h; z++) m.put(x, y, z, z === h ? shade(cutC(x, y, z), 1.12) : (y === 17 || y === 11) && x % 4 === 1 && z > h - 4 ? shade(cutC(x, y, z), 0.55) : z % 7 === 0 ? shade(rockC(x, y, z), 0.8) : mix(cutC(x, y, z), ROCK[1], vn(x, y, z, 4, 8) * 0.5)); }
  m.box(6, 13, 8, 12, 16, 11, cutC); m.box(26, 8, 15, 30, 11, 17, cutC); for (let i = 0; i < 5; i++) m.put(17 + i * 2, 14, 8, ironC(i, 1, 1)); m.beam([20, 9, 15], [24, 10, 15], 0.4, woodC); m.box(24, 9, 15, 25, 11, 16, ironC);
  m.beam([33, 19, 0], [32, 13, 15], 0.4, woodC); m.beam([36, 19, 0], [35, 13, 15], 0.4, woodC); for (let z = 2; z < 15; z += 3) m.beam([33, 19 - z * 0.4, z], [36, 19 - z * 0.4, z], 0.3, woodC); return m;
}
/** 橇に載せた床石。引く者がいなくなり、縄だけ前へ伸びている。 */
function sledge(): VoxelModel {
  const m = new VoxelModel(24, 16, 14); for (const y of [3, 12]) { m.box(1, y, 0, 21, y + 1, 1, timberC); m.beam([21, y, 1], [23, y, 3], 0.6, timberC); } for (const x of [3, 10, 17]) m.box(x, 2, 2, x + 1, 13, 2, woodC);
  m.box(3, 3, 3, 18, 12, 10, (x, y, z) => (x > 14 && z > 8 && y < 7 ? 0 : (z === 9 || z === 10) && y === 12 && x % 3 === 1 ? 0x2c2a27 : cutC(x, y, z))); for (const x of [6, 14]) { for (let z = 2; z <= 11; z++) { m.put(x, 13, z, ropeC(x, 13, z)); m.put(x, 2, z, ropeC(x, 2, z)); } for (let y = 2; y <= 13; y++) m.put(x, y, 11, ropeC(x, y, 11)); } return m;
}
/** 呑まれた者の置いて行った物：並んだ弁当箱と、兜、消えた灯。誰も取りに来なかった。 */
function supper(): VoxelModel {
  const m = new VoxelModel(20, 14, 4); for (const [x, y, s] of [[2, 3, 1], [6, 2, 0], [10, 3, 1], [14, 2, 1], [4, 8, 0], [12, 8, 1]] as const) { m.box(x, y, 0, x + 2, y + 1, 1, (a, b, c) => jit(s ? 0x8a6844 : 0x6d5a48, a, b, c, 0.1)); if (s) m.box(x, y, 2, x + 2, y + 1, 2, (a, b, c) => jit(a === x + 1 ? 0x4a3426 : 0x9a7850, a, b, c, 0.08)); }
  for (const [x, y] of [[8, 9], [17, 8], [1, 11]] as const) { m.box(x, y, 0, x + 1, y + 1, 1, ironC); m.put(x, y + 2, 0, ironC(x, y, 0)); } m.beam([6, 12, 0], [13, 11, 0], 0.4, woodC); m.box(13, 10, 0, 14, 12, 0, ironC); return m;
}

// ───── 骨の谷の奥

/** 巨人のあばら：近くで見ると、小さな骨を縄で束ねて継いだ物。内へ緩く反る。 */
function rib(down: boolean): VoxelModel {
  const m = new VoxelModel(18, down ? 34 : 24, down ? 6 : 52), c = (x: number, y: number, z: number): number => ((z + (x >> 1)) % 9 === 0 ? ropeC(x, y, z) : boneC(x, y, z));
  if (down) { const flat = (x: number, y: number, z: number): number => ((y + (x >> 1)) % 8 === 0 ? ropeC(x, y, z) : (x + z) % 3 === 0 ? shade(boneC(x, y, z), 0.8) : boneC(x, y, z)); bend(m, [[5, 1, 1], [8, 7, 1], [9, 13, 1]], 1.5, 1.4, flat); bend(m, [[12, 17, 1], [11, 24, 1], [7, 31, 1]], 1.4, 0.7, flat); m.ell(5, 2, 0, 4, 2, 3, (x, y, z) => (z > 3 ? 0 : boneC(x, y, z))); litter(m, 90, 3, boneC, 2); return m; }
  const p: V3[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; p.push([9 + sin(t * 3) * 0.8, 4 + sin(t * 1.9) * 2 + t ** 3 * 13, t * 50]); } bend(m, p, 3.5, 1, c); m.ell(9, 5, 0, 6, 5, 5, (x, y, z) => (hh(x, y, z, 2) < 0.3 ? ropeC(x, y, z) : boneC(x, y, z)));
  for (const [z, y] of [[14, 7], [23, 7], [31, 9]] as const) { m.beam([4, y, z], [14, y, z], 0.4, ropeC); tag(m, 6, y + 2, z); tag(m, 11, y + 2, z - 1); } litter(m, 44, 8, boneC, 2); return m;
}
/** 名札を結んだ骨の束：王が体を継ぎ足すために立てておく。割ると、王は立つための数を失う。 */
function bundle(down: boolean): VoxelModel {
  const m = new VoxelModel(18, 18, down ? 5 : 34);
  if (down) { const R = rng(41); for (let i = 0; i < 26; i++) { const x = 2 + R() * 14, y = 2 + R() * 14, a = R() * 6.28; m.beam([x, y, R() * 2], [max(0, min(17, x + cos(a) * 5)), max(0, min(17, y + sin(a) * 5)), R() * 2], 0.5, boneC); } skull(m, 4, 5, 1); skull(m, 11, 9, 1); for (let i = 0; i < 8; i++) { const x = (R() * 16) | 0, y = (R() * 16) | 0; m.put(x, y, 2, pick(TAG, x, y, 0)); m.put(x + 1, y, 2, pick(TAG, x, y, 1)); } return m; }
  for (let i = 0; i < 19; i++) { const a = i * 2.4, d = min(4.4, sqrt(i) * 1.05), x = 9 + cos(a) * d, y = 9 + sin(a) * d, tw = 1.9, h = 22 + hh(i, 1, 2, 3) * 9, k = 1 - abs(d) * 0.02; m.beam([x + cos(a) * tw, y + sin(a) * tw, 0], [9 + cos(a) * d * 0.72 * k, 9 + sin(a) * d * 0.72, 13], 0.8, boneC); m.beam([9 + cos(a) * d * 0.72, 9 + sin(a) * d * 0.72, 13], [x + cos(a) * tw * 1.2, y + sin(a) * tw * 1.2, h], 0.75, boneC); m.ell(x + cos(a) * tw * 1.2, y + sin(a) * tw * 1.2, h, 1.2, 1.2, 1, boneC); }
  for (const [z, r] of [[7, 5.2], [13, 4.3], [14, 4.3], [20, 5]] as const) for (let a = 0; a < 6.28; a += 0.12) m.put(round(9 + cos(a) * r), round(9 + sin(a) * r), z, ropeC(a * 9, z, 0));
  for (const [x, z] of [[5, 13], [8, 12], [12, 13], [6, 20], [10, 19]] as const) tag(m, x, 14, z); skull(m, 8, 13, 24); return m;
}
/** 束ねた玉座：あばらの背と、頭蓋を積んだ台。背に、谷で掘り起こした者たちの名札が掛かる。 */
function throne(): VoxelModel {
  const m = new VoxelModel(40, 26, 48);
  for (let i = 0; i < 3; i++) for (let x = 4 + i * 3; x < 36 - i * 3; x += 3) for (let y = 3; y < 23 - i * 4; y += 3) if (y > 18 - i * 4 || x < 7 + i * 3 || x > 31 - i * 3) skull(m, x, y, i * 3); else m.box(x, y, i * 3, x + 2, y + 2, i * 3 + 2, rockC);
  m.box(12, 5, 9, 27, 13, 11, (x, y, z) => (z === 11 ? cloth(0x5a3030)(x, y, z) : boneC(x, y, z)));
  for (let i = 0; i < 9; i++) { const t = (i - 4) / 4, h = 45 - abs(t) * abs(t) * 13; bend(m, [[20 + t * 8, 5, 8], [20 + t * 12, 3, 22], [20 + t * 15, 3, h - 7], [20 + t * 12.5, 5, h]], 1.2, 0.6, boneC); }
  for (const z of [18, 27]) for (let x = 9; x < 32; x++) { const y = 4; m.put(x, y, z, ropeC(x, y, z)); if (x % 4 === 1) tag(m, x, 5, z); }
  for (const x of [9, 29]) { bend(m, [[x, 5, 16], [x, 10, 17], [x, 15, 16]], 1.2, 1, boneC); m.box(x - 1, 14, 9, x + 1, 15, 15, boneC); skull(m, x - 1, 15, 16); } m.ell(20, 4, 36, 3.6, 2.4, 3.4, boneC); m.put(18, 6, 36, 0x181412); m.put(21, 6, 36, 0x181412); return m;
}
/** 名札の綱：骨の杭に渡した縄に、村の名を書いた札が並ぶ。 */
function tags(): VoxelModel { const m = new VoxelModel(30, 6, 18); for (const x of [2, 27]) { m.beam([x, 3, 0], [x + (x < 9 ? 1 : -1), 3, 15], 0.8, boneC); skull(m, x - 1, 2, 15); } for (let x = 3; x < 27; x++) { const z = round(13 - sin(((x - 3) / 24) * PI) * 4); m.put(x, 3, z, ropeC(x, 3, z)); if (x % 3 === 0) tag(m, x, 3, z - 1); } return m; }
/** 地から出た巨人の手。指の一本ずつが、別の誰かの腕の骨。 */
function hand(): VoxelModel {
  const m = new VoxelModel(34, 26, 34); m.ell(17, 11, 0, 11, 8, 11, (x, y, z) => ((x + z) % 4 === 0 ? shade(boneC(x, y, z), 0.7) : boneC(x, y, z)));
  for (let i = 0; i < 5; i++) { const t = (i - 2) / 2, th = i === 0; bend(m, [[17 + t * 8, 10, 7], [17 + t * 12, 8, th ? 12 : 18], [17 + t * 13, 11, th ? 18 : 27 - abs(t) * 3], [17 + t * 12, 17, th ? 21 : 29 - abs(t) * 4]], 1.9, 0.9, boneC); m.ell(17 + t * 12, 8, th ? 12 : 18, 2.3, 2.3, 2, boneC); m.ell(17 + t * 13, 11, th ? 18 : 27 - abs(t) * 3, 2, 2, 1.8, boneC); }
  for (let a = 0; a < 6.28; a += 0.1) m.put(round(17 + cos(a) * 10.5), round(11 + sin(a) * 7.6), 4, ropeC(a * 9, 0, 0)); for (let a = 0.2; a < 6.28; a += 0.33) m.ell(17 + cos(a) * 14, 12 + sin(a) * 10, 0, 2.6, 2.4, 2 + hh(a * 9, 0, 0, 3) * 2, rockC); return m;
}

// ───── 星見の塔の頂

/** 天球儀：傾いた真鍮の輪が三つ、石の台に載る。真ん中の星は抜き取られている。 */
function orrery(): VoxelModel {
  const m = new VoxelModel(38, 38, 48), c = 18.5, z0 = 28; m.cyl(c, c, 0, 2, 12, cutC); m.cyl(c, c, 3, 5, 9, cutC); m.cyl(c, c, 6, 10, 3.2, brassC); for (const a of [0.5, 2.6, 4.7]) bend(m, [[c + cos(a) * 3, c + sin(a) * 3, 8], [c + cos(a) * 11, c + sin(a) * 11, 12], [c + cos(a) * 13, c + sin(a) * 13, 21]], 1.2, 0.8, brassC);
  for (const [r, nx, ny, nz, w] of [[17, 0.3, 0.2, 0.93, 1.1], [15, 0.85, 0.3, 0.42, 0.8], [12.6, -0.4, 0.86, 0.3, 0.8]] as const) { const u: V3 = [nz, 0, -nx], ul = hypot(u[0], u[2]), ux = u[0] / ul, uz = u[2] / ul, v: V3 = [ny * uz, nz * ux - nx * uz, -ny * ux]; for (let a = 0; a < 6.2832; a += 0.03) { const p: V3 = [c + (ux * cos(a) + v[0] * sin(a)) * r, c + v[1] * sin(a) * r, z0 + (uz * cos(a) + v[2] * sin(a)) * r]; m.ell(p[0], p[1], p[2], w, w, w, (x, y, z) => ((a * 12) % 3 < 0.4 ? 0x3c3222 : brassC(x, y, z))); } }
  m.beam([c - 5, c - 3, z0 - 14], [c + 5, c + 3, z0 + 16], 0.5, brassC); for (const [a, d, r, col] of [[1, 6, 1.9, 0x6a7a94], [3.4, 8, 1.5, 0x8a5a44], [5.2, 10, 1.6, 0xa8a08c]] as const) m.ell(c + cos(a) * d, c + sin(a) * d, z0 + sin(a * 2) * 4, r, r, r, (x, y, z) => jit(col, x, y, z, 0.1)); return m;
}
/** 立て鏡：真鍮の枠に嵌めた大きな玻璃。星読みの光を跳ね返して割れる。 */
function lens(down: boolean): VoxelModel {
  const m = new VoxelModel(24, 14, down ? 4 : 36), glass = (x: number, y: number, z: number): number => jit(abs(x - z * 0.7 + 4) % 9 < 1.6 ? 0xc4d6e4 : x + z > 38 ? 0x7f9ab4 : 0x5b7690, x, y, z, 0.05);
  if (down) { for (let a = 0.6; a < 5.6; a += 0.05) { const x = 12 + cos(a) * 9, y = 7 + sin(a) * 5; m.put(round(x), round(y), 1, brassC(round(x), round(y), 1)); m.put(round(x), round(y), 0, brassC(round(x), 1, 0)); } litter(m, 90, 6, (x, y) => jit(hh(x, y, 0, 3) < 0.5 ? 0xc4d6e4 : 0x6d8aa4, x, y, 0, 0.08), 1); m.box(10, 1, 0, 13, 4, 1, brassC); return m; }
  m.box(7, 3, 0, 16, 10, 1, cutC); m.box(9, 5, 2, 14, 8, 4, brassC); const zc = 21; for (let x = 0; x < 24; x++) for (let z = 6; z < 36; z++) { const d = hypot(x - 11.5, z - zc); if (d < 11) { m.put(x, 6, z, glass(x, 6, z)); if (d < 8) m.put(x, 7, z, glass(x, 7, z)); } else if (d < 12.6) for (let y = 5; y <= 8; y++) m.put(x, y, z, brassC(x, y, z)); }
  for (const x of [0, 23]) { m.beam([x < 9 ? 7 : 16, 6, 3], [x, 6, 12], 0.9, brassC); m.beam([x, 6, 12], [x, 6, 21], 0.9, brassC); m.ell(x, 6, 21, 1.8, 2, 1.8, brassC); } m.box(10, 5, 33, 13, 8, 35, brassC); return m;
}
/** 大筒：空へ向けたままの、星見の長い筒。台は滅びの年の角度で錆び付いている。 */
function scope(): VoxelModel {
  const m = new VoxelModel(22, 44, 42); m.cyl(10.5, 15, 0, 2, 9, cutC); for (const a of [0.4, 2.5, 4.6]) m.beam([10.5 + cos(a) * 8, 15 + sin(a) * 8, 3], [10.5, 15, 15], 1, timberC); m.box(8, 13, 12, 13, 17, 17, brassC);
  const a: V3 = [10.5, 3, 12], b: V3 = [10.5, 37, 36]; m.beam(a, b, 2.9, (x, y, z) => ((y % 9 < 2 ? brassC(x, y, z) : jit(0x4a3a30, x, y, z, 0.09)))); m.beam([10.5, 34, 34], [10.5, 40, 38.5], 3.8, brassC); m.beam([10.5, 1, 10.6], [10.5, 4, 12.7], 1.5, brassC); m.ell(10.5, 41, 39, 2.8, 1.4, 2.6, (x, y, z) => jit(0x8fb0cc, x, y, z, 0.1));
  for (let k = 0; k < 6.28; k += 0.06) m.put(round(15), round(15 + cos(k) * 6.5), round(15 + sin(k) * 6.5), brassC(1, k * 9, 2)); m.box(2, 1, 0, 6, 5, 5, woodC); m.box(2, 1, 6, 6, 5, 6, (x, y, z) => jit(0xb8a884, x, y, z, 0.1)); return m;
}
/** 星図の棚：巻物と綴じ本。半分は引き抜かれ、足もとに開いたまま落ちている。 */
function shelf(): VoxelModel {
  const m = new VoxelModel(28, 14, 30); m.box(1, 1, 0, 26, 6, 27, (x, y, z) => (y === 1 || x < 3 || x > 24 || z % 7 === 0 || z === 27 || x === 13 ? woodC(x, y, z) : 0));
  for (let k = 0; k < 4; k++) for (let x = 3; x < 25; x++) { if (x === 13) continue; const h = 2 + ((hh(x >> 1, k, 0, 5) * 4) | 0); if (hh(x >> 2, k, 1, 5) < 0.34) continue; for (let z = 1; z <= h; z++) for (let y = 2; y <= 5; y++) m.put(x, y, k * 7 + z, jit([0x5a3430, 0x34465a, 0x5c5232, 0x3e4a38, 0xa89a78][(hh(x >> 1, k, 2, 5) * 5) | 0], x, y, z, 0.1)); }
  for (const [x, y] of [[4, 9], [10, 10], [17, 8], [22, 11]] as const) { m.box(x, y, 0, x + 3, y + 1, 0, (a, b, c) => jit(a === x + 1 ? 0x7a6c50 : 0xb8aa88, a, b, c, 0.08)); } m.beam([7, 12, 0], [13, 13, 0], 0.5, (x, y, z) => jit(0xb8aa88, x, y, z, 0.1)); return m;
}
/** 破れた円屋根の骨：石の縁から立ち上がる鉄の肋と、残った板。 */
function vault(): VoxelModel {
  const m = new VoxelModel(40, 18, 50); m.box(0, 2, 0, 39, 8, 11, (x, y, z) => (z > 8 + vn(x, 0, 0, 4, 2) * 5 ? 0 : wallC(x, y, z))); m.box(0, 1, 12, 39, 9, 12, (x, y, z) => (vn(x, 0, 0, 4, 2) < 0.7 ? 0 : cutC(x, y, z)));
  for (const [x, h] of [[3, 1], [14, 0.66], [25, 0.9], [36, 0.42]] as const) { const p: V3[] = []; for (let i = 0; i <= 10; i++) { const t = (i / 10) * h; p.push([x, 4 + (1 - cos(t * 1.4)) * 15, 9 + sin(t * 1.4) * 39]); } bend(m, p, 1.2, 0.8, (a, b, c) => (hh(a, b, c, 3) < 0.25 ? jit(C.rust, a, b, c, 0.1) : ironC(a, b, c))); }
  for (const t of [0.24, 0.5]) for (let x = 3; x < 25; x++) { const y = 4 + (1 - cos(t * 1.4)) * 15, z = 9 + sin(t * 1.4) * 39; m.put(x, round(y), round(z), ironC(x, 1, 1)); m.put(x, round(y), round(z) + 1, ironC(x, 1, 2)); } for (let x = 4; x < 13; x++) for (let i = 1; i < 9; i++) { const t = 0.02 + i * 0.026; if (hh(x >> 1, i >> 1, 0, 9) < 0.22) continue; const y = 3 + (1 - cos(t * 1.4)) * 15, z = 9 + sin(t * 1.4) * 39; m.put(x, round(y), round(z), jit(0x54685e, x, i, 0, 0.12)); } litter(m, 40, 3, cutC, 2); return m;
}
/** 落ちた石：割れた床に食い込んだ黒い石。割れ目の奥だけ、まだ青く光る。 */
function meteor(): VoxelModel {
  const m = new VoxelModel(34, 32, 20); for (let i = 0; i < 20; i++) { const a = i * 0.314 + hh(i, 1, 1, 4) * 0.2, d = 10 + hh(i, 2, 1, 4) * 4, h = 2 + hh(i, 3, 1, 4) * 4; m.beam([17 + cos(a) * d, 16 + sin(a) * d * 0.92, 0], [17 + cos(a) * (d + 2), 16 + sin(a) * (d + 2) * 0.92, h], 1.4, cutC); }
  m.ell(17, 16, 5, 9, 8, 9, (x, y, z) => { const k = abs(x - 17 + (y - 16) * 0.5 + sin(z) * 1.2); return k < 0.7 || abs(z - 7 - (x - 17) * 0.4) < 0.55 ? 0x9cc8f0 : blackC(x, y, z); }); m.light(17, 22, 8, 26); litter(m, 40, 9, blackC, 2); return m;
}

// ───── 館の広間

/** 晩餐の長机：四十人分の皿が並び、端は焼け落ちている。割れると、倒れた机の下敷きになる。 */
function table(down: boolean): VoxelModel {
  const m = new VoxelModel(50, 16, 16);
  if (down) { m.beam([1, 5, 1], [21, 9, 1], 1.4, burnC(0.45)); m.beam([1, 10, 1], [20, 12, 1], 1.3, burnC(0.45)); m.beam([28, 8, 1], [48, 4, 1], 1.4, burnC(0.5)); m.beam([27, 12, 1], [47, 9, 1], 1.3, burnC(0.5)); for (let i = 0; i < 9; i++) m.box(4 + i * 5, 2 + ((i * 5) % 11), 2, 5 + i * 5, 3 + ((i * 5) % 11), 2, (x, y, z) => jit(0xb8b4a8, x, y, z, 0.1)); litter(m, 90, 14, (x, y, z) => pick(C.char, x, y, z), 2); return m; }
  for (const x of [4, 22, 42]) for (const y of [3, 11]) m.box(x, y, 0, x + 1, y + 1, 7, burnC(0.3)); m.box(1, 2, 8, 48, 13, 9, (x, y, z) => (x > 43 && vn(x, y, 0, 3, 3) < 0.55 ? 0 : burnC(0.16 + max(0, (x - 30) / 34))(x, y, z)));
  for (let x = 2; x < 40; x++) for (let y = 5; y <= 10; y++) if (vn(x, y, 0, 4, 7) > 0.24) m.put(x, y, 10, jit(hh(x, y, 0, 6) < 0.1 ? 0x5a2a24 : 0xa89c86, x, y, 0, 0.06)); for (let y = 0; y < 2; y++) for (let x = 2; x < 38; x++) if (y === 1) for (let z = 6; z <= 9; z++) if (hh(x >> 1, z, 0, 4) < 0.55) m.put(x, 14, z, jit(0x9a8e78, x, y, z, 0.07));
  for (let i = 0; i < 8; i++) for (const y of [4, 11]) { const x = 3 + i * 5; m.box(x, y - 1, 10, x + 1, y, 11, (a, b, c) => jit(c === 11 ? 0xc4beb0 : 0x9a948a, a, b, c, 0.05)); if (i % 3 === 0) m.box(x + 3, y, 10, x + 3, y, 12, brassC); }
  m.box(18, 6, 11, 23, 9, 11, brassC); m.ell(20.5, 7.5, 13, 2.4, 1.8, 1.8, (x, y, z) => jit(0x4a2a20, x, y, z, 0.12)); m.box(33, 7, 11, 34, 8, 14, brassC); return m;
}
/** 立ち燭台：車輪の枠に蝋燭を並べた鉄の台。倒れると火が床を走る。 */
function candles(down: boolean): VoxelModel {
  const m = new VoxelModel(20, 20, down ? 4 : 34);
  if (down) { m.beam([2, 4, 1], [13, 14, 1], 0.7, ironC); for (let a = 0; a < 6.28; a += 0.08) { const x = 13 + cos(a) * 5, y = 13 + sin(a) * 5; m.put(round(x), round(y), 1, ironC(x, y, 1)); } for (let i = 0; i < 9; i++) { const x = 5 + ((i * 7) % 13), y = 4 + ((i * 5) % 14); m.box(x, y, 0, x + 1, y, 1, (a, b, c) => jit(0xcabf9e, a, b, c, 0.06)); } for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) if (!m.get(x, y, 0) && vn(x, y, 0, 3, 4) > 0.55) m.put(x, y, 0, pick(C.char, x, y, 0)); return m; }
  for (const a of [0.5, 2.6, 4.7]) m.beam([10, 10, 4], [10 + cos(a) * 6, 10 + sin(a) * 6, 0], 0.7, ironC); m.box(9, 9, 2, 10, 10, 25, ironC); m.ell(9.5, 9.5, 13, 1.6, 1.6, 1.6, ironC);
  for (const [z, r, n] of [[20, 7.6, 8], [27, 4.4, 5]] as const) { for (let a = 0; a < 6.28; a += 0.05) { const x = round(9.5 + cos(a) * r), y = round(9.5 + sin(a) * r); m.put(x, y, z, ironC(x, y, z)); m.put(x, y, z - 1, ironC(x, y, z)); } for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; m.beam([9.5, 9.5, z - 1], [9.5 + cos(a) * r, 9.5 + sin(a) * r, z - 1], 0.4, ironC); } for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = round(9.5 + cos(a) * r), y = round(9.5 + sin(a) * r), h = 2 + ((hh(i, z, 0, 3) * 3) | 0); for (let k = 1; k <= h; k++) m.put(x, y, z + k, jit(0xd2c7a6, x, y, k, 0.05)); m.put(x, y, z + h + 1, 0xffc860); if (hh(i, z, 1, 3) < 0.5) m.put(x, y, z - 2, 0xc2b694); } } m.light(9.5, 9.5, 24, 30); return m;
}
/** 大きな暖炉：煤けた石の炉と、上に掛かる当主の肖像。顔の所だけ爪で裂けている。 */
function hearth(): VoxelModel {
  const m = new VoxelModel(46, 16, 48), soot = (x: number, y: number, z: number): number => mix(wallC(x, y, z), 0x211c19, min(0.85, vn(x, y, z, 5, 6) * 0.6 + (abs(x - 22.5) < 11 ? 0.35 : 0)));
  m.box(1, 1, 0, 44, 8, 25, (x, y, z) => { const a = abs(x - 22.5); return y > 2 && a < 10 && z < 15 - (a > 6 ? (a - 6) * 0.9 : 0) ? 0 : soot(x, y, z); }); m.box(0, 1, 26, 45, 11, 28, (x, y, z) => shade(soot(x, y, z), 1.12)); m.box(6, 1, 29, 39, 5, 45, (x, y, z) => (z > 42 - vn(x, 0, 0, 5, 3) * 9 && abs(x - 22) > 9 ? 0 : soot(x, y, z)));
  for (const x of [4, 38]) { m.box(x, 8, 0, x + 3, 11, 25, (a, b, c) => (c % 6 === 0 ? shade(soot(a, b, c), 0.7) : soot(a, b, c))); m.ell(x + 1.5, 10, 23, 2.4, 2, 2.4, (a, b, c) => soot(a, b, c)); }
  m.box(14, 6, 30, 31, 6, 43, (x, y, z) => { const e = x < 16 || x > 29 || z < 32 || z > 41; if (e) return brassC(x, y, z); const a = abs(x - 22.5); if (z > 36 && z < 40 && a < 2.4) return (x + z) % 3 === 0 ? 0x181210 : 0x8a7262; if (z <= 36 && a < 4.6) return jit(0x5a2622, x, y, z, 0.1); return jit(0x2c2a26, x, y, z, 0.1); });
  for (let x = 14; x < 32; x++) for (let y = 3; y < 10; y++) { const h = 1 + ((vn(x, y, 0, 3, 2) * 3) | 0); for (let z = 0; z <= h; z++) if (!m.get(x, y, z)) m.put(x, y, z, z === h && hh(x, y, 0, 5) < 0.3 ? 0xe07a30 : pick(C.char, x, y, z)); } m.beam([15, 6, 3], [30, 5, 4], 1.1, (x, y, z) => (hh(x, y, z, 5) < 0.3 ? 0xf09a40 : pick(C.char, x, y, z))); for (const [x, h] of [[18, 7], [21, 9], [24, 8], [27, 6]] as const) for (let z = 4; z < 4 + h; z++) m.put(x + (z % 3 === 0 ? 1 : 0), 6, z, z > h ? 0xffd070 : 0xf08a30); m.light(22.5, 9, 6, 40);
  for (const x of [12, 33]) { m.box(x, 10, 0, x, 11, 6, ironC); m.put(x, 11, 7, brassC(x, 1, 1)); } return m;
}
/** 焼けた柱：広間の屋根を支えた木の柱。上は炭になって落ち、当主が犬をつないだ鎖の輪が残る。 */
function pillar(): VoxelModel {
  const m = new VoxelModel(14, 14, 44); m.box(2, 2, 0, 11, 11, 3, cutC); m.box(3, 3, 4, 10, 10, 5, cutC); m.box(4, 4, 6, 9, 9, 38, (x, y, z) => { const e = (x === 4 || x === 9) && (y === 4 || y === 9); if (e && z % 9 > 1) return 0; if (z > 31 + vn(x, y, 0, 2, 3) * 8) return 0; return z > 20 ? jit(pick(C.char, x, y, z), x, y, z, 0.12) : burnC(0.25 + z * 0.02)(x, y, z); });
  for (const z of [10, 11]) m.box(3, 3, z, 10, 10, z, (x, y, q) => (x > 3 && x < 10 && y > 3 && y < 10 ? 0 : ironC(x, y, q))); for (let z = 1; z < 11; z++) m.put(11, 10 + (z % 2), z, ironC(11, z, 1)); for (let i = 0; i < 6; i++) if (i !== 2) m.box(4, 9 + 1, 12 + i * 2, 5 + (i % 3), 10, 12 + i * 2, () => 0x15110f); litter(m, 26, 3, (x, y, z) => pick(C.char, x, y, z), 2); return m;
}
/** 倒れた椅子：客が立ち上がった時のまま。 */
function chairs(): VoxelModel {
  const m = new VoxelModel(26, 16, 4), one = (x: number, y: number, f: number): void => { m.box(x, y, 0, x + 4, y + 4, 0, burnC(0.4)); m.box(x + (f ? 5 : -5), y, 0, x + (f ? 9 : -1), y + 4, 1, (a, b, c) => ((b - y) % 2 ? 0 : burnC(0.4)(a, b, c))); m.box(x, y, 1, x, y, 3, burnC(0.4)); m.box(x + 4, y + 4, 1, x + 4, y + 4, 2, burnC(0.4)); m.box(x + 1, y + 1, 1, x + 3, y + 3, 1, cloth(0x5a2c28)); }; one(2, 2, 1); one(18, 9, 0); m.box(12, 12, 0, 13, 12, 0, brassC); m.put(8, 11, 0, 0xc4beb0); m.put(9, 11, 0, 0xc4beb0); return m;
}

// ───── 掘り場

/** 坑木の枠：天井を支える二本の柱と横木。折れると、少し遅れて天井がそこへ落ちる。 */
function pitprop(down: boolean): VoxelModel {
  const m = new VoxelModel(24, 12, down ? 5 : 36);
  if (down) { for (const [x, h] of [[2, 3], [20, 2]] as const) m.box(x, 5, 0, x + 1, 6, h, timberC); m.beam([4, 9, 1], [18, 3, 1], 1.1, timberC); m.beam([7, 2, 1], [21, 9, 1], 0.9, timberC); for (let i = 0; i < 16; i++) { const x = 2 + hh(i, 1, 0, 3) * 20, y = 1 + hh(i, 2, 0, 3) * 10; m.ell(x, y, 0, 1.8, 1.6, 1.5 + hh(i, 3, 0, 3) * 1.4, (a, b, c) => (c > 3 ? 0 : rockC(a, b, c))); } return m; }
  // 天井の岩を受ける板を渡し、その上に崩れかけた石を載せる。二本の柱は太さも傾きも違い、間に足した細い支えが一本。
  for (const [x, l] of [[1, 1], [19, -1]] as const) { m.box(x, 4, 0, x + 3, 8, 0, rockC); m.beam([x + 1, 6, 0], [x + 1 + l, 6, 27], 1.7, (a, b, c) => (c % 11 === 0 ? shade(timberC(a, b, c), 0.6) : timberC(a, b, c))); } m.beam([14, 5, 0], [15, 6, 27], 0.8, woodC); m.beam([4, 7, 4], [18, 7, 14], 0.6, woodC);
  m.box(1, 4, 27, 22, 8, 29, (x, y, z) => ((x * 0.3 + z) % 5 < 0.6 ? shade(timberC(x, y, z), 0.7) : timberC(x, y, z))); for (let x = 1; x < 23; x += 3) m.box(x, 1, 30, x + 1, 11, 30, woodC); for (let i = 0; i < 15; i++) { const x = 2 + hh(i, 1, 0, 8) * 20, y = 2.5 + hh(i, 2, 0, 8) * 7; m.ell(x, y, 31.5, 2.8, 2.4, 1.6 + hh(i, 3, 0, 8) * 2.8, rockC); }
  // 段数を刻んだ筋と、掛けた坑内灯。
  for (let i = 0; i < 5; i++) m.box(2 + (i % 3), 8, 12 + i * 2, 4, 8, 12 + i * 2, () => 0xc0b496); for (let z = 23; z < 29; z++) m.put(11, 8, z, ropeC(11, 8, z)); m.box(10, 7, 19, 12, 9, 22, (x, y, z) => (z === 19 || z === 22 ? ironC(x, y, z) : 0xffc460)); m.light(11, 9, 20, 34); return m;
}
/** 掘り進めた壁：鶴嘴の跡の筋と、五つずつ束ねた段数の刻み。途中から数え方が乱れる。 */
function digface(): VoxelModel {
  const m = new VoxelModel(54, 16, 40); for (let x = 0; x < 54; x++) { const e = min(x, 53 - x); for (let z = 0; z < min(38, 12 + e * 2.4 + vn(x, 0, 0, 4, 3) * 7); z++) { const dp = 8 + round(vn(x, 0, z, 6, 7) * 5 - (z > 24 ? (z - 24) * 0.25 : 0)); for (let y = 1; y <= dp; y++) { const g = (x + z * 2) % 7 === 0 && y === dp; m.put(x, y, z, g ? shade(rockC(x, y, z), 0.6) : y === dp ? shade(rockC(x, y, z), 1.1) : rockC(x, y, z)); } } }
  const top = (x: number, z: number): number => { let y = 15; while (y > 0 && !m.get(x, y, z)) y--; return y; }; for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const x = 9 + i * 5, z = 9 + r * 5; if (r > 1 && hh(i, r, 0, 5) < 0.35) continue; for (let k = 0; k < 4; k++) for (let q = 0; q < 3; q++) { const X = x + k, y = top(X, z + q); if (k % 1 === 0 && (k + q) % 2 === (r > 2 ? 1 : 0) && y) m.put(X, y, z + q, 0xd0c6ac); } }
  for (const [x, z] of [[18, 28], [33, 26]] as const) { const y = top(x, z); m.beam([x, y, z], [x + 3, 15, z + 3], 0.5, woodC); } for (let i = 0; i < 16; i++) { const x = 3 + hh(i, 1, 0, 9) * 48; m.ell(x, 13, 0, 2.6, 2, 1 + hh(i, 2, 0, 9) * 2, rockC); } return m;
}
/** 石を積んだ台車。軌道の切れた所で止まっている。 */
function minecart(): VoxelModel {
  const m = new VoxelModel(28, 16, 18); for (const y of [3, 11]) m.box(0, y, 0, 27, y, 0, ironC); for (let x = 1; x < 27; x += 4) m.box(x, 1, 0, x + 1, 13, 0, (a, b, c) => (b === 3 || b === 11 ? ironC(a, b, c) : woodC(a, b, c)));
  for (const x of [7, 17]) for (const y of [2, 12]) for (let a = 0; a < 6.28; a += 0.2) for (const r of [0, 1, 2]) m.put(round(x + 1 + cos(a) * r), y, round(3 + sin(a) * r), ironC(x, y, r)); m.box(4, 3, 4, 22, 11, 12, (x, y, z) => { const i = x > 5 && x < 21 && y > 4 && y < 10 && z > 5; return i ? 0 : (x % 6 === 4 || z === 12 ? ironC(x, y, z) : woodC(x, y, z)); }); for (let i = 0; i < 26; i++) m.ell(7 + hh(i, 1, 0, 6) * 13, 5 + hh(i, 2, 0, 6) * 5, 10 + hh(i, 3, 0, 6) * 5, 2, 2, 1.8, i % 3 ? rockC : cutC); m.beam([20, 8, 12], [25, 7, 15], 0.5, woodC); return m;
}
/** 掘りかけの階段：床に切った、下へ向かう段。四段目で岩になる。踏み込まずに済むよう浅い。 */
function stair(): VoxelModel {
  const m = new VoxelModel(26, 30, 4); for (let x = 0; x < 26; x++) for (let y = 0; y < 30; y++) { const e = x < 3 || x > 22 || y < 3; if (e) { if (hh(x, y, 0, 3) < 0.85) { m.put(x, y, 0, rockC(x, y, 0)); if (hh(x >> 1, y >> 1, 0, 4) < 0.6) m.put(x, y, 1, rockC(x, y, 1)); } } else { const k = Math.floor((y - 3) / 5), l = (y - 3) % 5 === 4; m.put(x, y, 0, shade(cutC(x, y, 0), l ? 1.25 - k * 0.12 : 0.95 - k * 0.17)); } } m.beam([8, 12, 1], [17, 9, 1], 0.5, woodC); m.box(16, 7, 1, 18, 11, 1, ironC); return m;
}
/** 外された梯子の山：上へ戻る道はもうない。 */
function ladders(): VoxelModel {
  const m = new VoxelModel(30, 14, 26), lad = (a: V3, b: V3, w: number): void => { m.beam(a, b, 0.6, woodC); m.beam([a[0] + w, a[1], a[2]], [b[0] + w, b[1], b[2]], 0.6, woodC); for (let i = 1; i < 9; i++) { const t = i / 9; if (hh(i, w, a[0], 3) < 0.2) continue; const p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; m.beam(p, [p[0] + w, p[1], p[2]], 0.45, woodC); } }; for (let i = 0; i < 12; i++) m.ell(2 + i * 2.3, 4, 0, 3, 3, 4 + hh(i, 0, 0, 3) * 5, rockC); lad([3, 9, 0], [5, 4, 23], 5); lad([13, 10, 0], [10, 4, 18], 5); lad([22, 9, 0], [20, 4, 21], 5); m.beam([1, 12, 1], [26, 11, 1], 0.6, woodC); m.beam([2, 9, 1], [27, 13, 1], 0.6, woodC); return m;
}

// ───── 落ちた所

/** 黒い石の破片：床に突き立つ、冷えた殻。光を通さないので、陰に入れる。断面だけ青白い。 */
function shard(down: boolean): VoxelModel {
  const m = new VoxelModel(22, 16, down ? 5 : 38), one = (x: number, y: number, w: number, d: number, h: number, l: number, tw: number): void => { for (let z = 0; z <= h; z++) { const t = z / h, q = 1 - max(0, t - 0.35) / 0.65; for (let a = -w; a <= w; a += 0.5) for (let b = -d; b <= d; b += 0.5) { if (abs(a) > w * (0.45 + q * 0.55) - (a > 0 ? t * w * 0.5 : 0) || abs(b) > d * (0.4 + q * 0.6)) continue; const X = round(x + l * t + a * cos(tw) - b * sin(tw)), Y = round(y + a * sin(tw) + b * cos(tw)); const e = b > d * 0.55 && (a + z * 0.4) % 5 < 0.6; m.put(X, Y, z, e ? 0x7fb4e4 : a > w * 0.6 ? 0x4c4a5a : blackC(X, Y, z)); } } };
  if (down) { for (let i = 0; i < 11; i++) { const x = 3 + hh(i, 1, 0, 5) * 16, y = 3 + hh(i, 2, 0, 5) * 10, a = hh(i, 3, 0, 5) * 6; m.beam([x, y, 1], [max(1, min(20, x + cos(a) * 4)), max(1, min(14, y + sin(a) * 3)), 1], 1.1, (p, q, z) => (hh(p, q, z, 6) < 0.16 ? 0x7fb4e4 : blackC(p, q, z))); } litter(m, 40, 6, blackC, 2); return m; }
  one(11, 8, 6.4, 2.6, 35, 3, 0.12); one(4.5, 9, 3, 2, 18, -1.6, -0.3); one(17, 6, 3, 1.8, 12, 2, 0.4); for (let i = 0; i < 12; i++) m.ell(3 + i * 1.5, 8 + sin(i * 2) * 5, 0, 2, 1.7, 2 + hh(i, 1, 0, 2) * 1.6, blackC); return m;
}
/** 割れた殻：卵のように開いた黒い石。内側に、押し開けた手の跡が光る。 */
function starshell(): VoxelModel {
  const m = new VoxelModel(48, 34, 44), cx = 23.5, cy = 20, cz = 14; for (let x = 0; x < 48; x++) for (let y = 0; y < 34; y++) for (let z = 0; z < 44; z++) { const d = hypot((x - cx) / 22, (y - cy) / 19, (z - cz) / 27); if (d > 1 || d < 0.83) continue; const a = Math.atan2(y - cy, x - cx), open = y > cy + 1 + sin(x * 0.9) * 2 - max(0, z - 20) * 0.35; if (open && z > 2 + abs(sin(x * 0.7)) * 3) continue; const cr = 34 + sin(a * 5) * 5 - (x > cx ? 7 : 0); if (z > cr) continue; const inn = d < 0.88; m.put(x, y, z, inn ? jit(vn(x, y, z, 3, 4) > 0.6 ? 0x4d6684 : 0x2c3546, x, y, z, 0.1) : blackC(x, y, z)); }
  for (const [hx, hz] of [[14, 14], [22, 22], [31, 16], [26, 9], [18, 28], [34, 25]] as const) { let y = 1; while (y < 20 && !(m.get(hx, y, hz) && !m.get(hx, y + 1, hz))) y++; for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 2], [0, 3], [1, 3], [2, 2], [-1, 0], [0, 2], [1, 2]] as const) { let q = 20; while (q > 0 && !m.get(hx + dx, q, hz + dz)) q--; if (q) m.put(hx + dx, q, hz + dz, 0xb8e0ff); } } m.light(cx, 22, 12, 46);
  for (let i = 0; i < 22; i++) { const a = 0.2 + (i / 22) * 2.8; m.ell(cx + cos(a) * 20, cy + sin(a) * 12, 0, 2, 1.8, 2 + hh(i, 0, 0, 3) * 2.4, blackC); } return m;
}
/** 見上げたまま灰になった村の人。顔を上げ、両手で耳を塞いでいる。 */
function gazer(m: VoxelModel, x: number, y: number, s: number, kneel: boolean, child: boolean): void {
  const k = child ? 0.62 : 1, h = (kneel ? 15 : 23) * k, c = (b: number) => (a: number, q: number, z: number): number => jit(vn(a, q, z, 3, s) < 0.24 ? shade(b, 0.62) : b, a, q, z, 0.05), robe = c(0x77736c), skin = c(0x9a958b);
  for (let z = 0; z <= h; z++) { const t = z / h, w = (kneel ? 4.4 - t * 2 : 3.5 - t * 1.1 + (t > 0.72 ? (t - 0.72) * 5 : 0)) * k; m.ell(x, y - t * 1.2 * k + (kneel && t < 0.4 ? -1 : 0), z, w, w * 0.78, 0.6, abs(t - 0.52) < 0.03 ? c(0x55514b) : robe); }
  const hz = h + 3.4 * k; m.ell(x, y - 1.6 * k, hz, 2.7 * k, 2.6 * k, 2.8 * k, skin); for (const [dx, dz] of [[-1, 1.4], [1, 1.4], [0, -0.6], [0, -1.2]] as const) m.put(round(x + dx * k), round(y + 0.9 * k), round(hz + dz * k), 0x1a1715);
  for (const q of [-1, 1]) { m.beam([x + q * 3 * k, y - 1, h - 1.5], [x + q * 6 * k, y + 0.6, h - 1], 1.15 * k, robe); m.beam([x + q * 6 * k, y + 0.6, h - 1], [x + q * 3 * k, y - 1, hz + 0.4], 0.9 * k, skin); }
}
function gazers(many: boolean): VoxelModel { const m = new VoxelModel(many ? 38 : 18, 16, 34); if (many) { gazer(m, 8, 7, 3, false, false); gazer(m, 18, 10, 4, false, true); gazer(m, 28, 7, 5, true, false); } else gazer(m, 9, 7, 6, false, false); for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) if (!m.get(x, y, 0) && vn(x, y, 0, 3, 8) > 0.55) m.put(x, y, 0, pick(C.ash, x, y, 0)); return m; }
/** 埋め戻しかけた土の山：鋤が刺さり、蝋で耳を塞いだ跡の蝋燭が立つ。 */
function spoil(): VoxelModel {
  const m = new VoxelModel(30, 20, 20); m.ell(15, 9, 0, 13, 7.5, 9, (x, y, z) => (hh(x, y, z, 4) < 0.14 ? blackC(x, y, z) : jit(pick(C.soil, x, y, z), x, y, z, 0.1))); for (const [x, y, l] of [[9, 9, -2], [20, 10, 3]] as const) { m.beam([x, y, 5], [x + l, y - 1, 18], 0.5, woodC); m.box(round(x + l) - 1, y - 1, 18, round(x + l) + 1, y - 1, 18, woodC); } m.beam([4, 17, 1], [16, 18, 1], 0.5, woodC); m.box(16, 17, 0, 19, 19, 1, ironC); for (const [x, y] of [[24, 16], [26, 17], [23, 18]] as const) { m.box(x, y, 0, x, y, 2, (a, b, c) => jit(0xcabf9e, a, b, c, 0.06)); } return m;
}

// ───── 子ども部屋

/** 天蓋の小さな寝台：布団がきちんと折ってある。燃えると、ドロテは攻め手を止めて駆け寄る。 */
function bed(down: boolean): VoxelModel {
  const m = new VoxelModel(18, 28, down ? 5 : 34);
  if (down) { m.box(2, 4, 0, 15, 25, 1, (x, y, z) => (vn(x, y, 0, 4, 5) < 0.35 ? 0 : z ? (vn(x, y, 2, 3, 2) < 0.6 ? pick(C.char, x, y, z) : jit(0x7a6e62, x, y, z, 0.1)) : pick(C.char, x, y, z))); m.beam([1, 2, 1], [14, 8, 2], 0.7, burnC(0.8)); m.beam([16, 5, 1], [4, 20, 2], 0.6, burnC(0.8)); for (let i = 0; i < 12; i++) m.put(2 + ((i * 5) % 14), 4 + ((i * 7) % 20), 2, 0xe07a30); return m; }
  for (const x of [1, 15]) for (const y of [2, 24]) m.box(x, y, 0, x + 1, y + 1, 29, woodC); m.box(1, 2, 3, 16, 25, 5, woodC); m.box(2, 3, 6, 15, 24, 8, (x, y, z) => jit(y < 9 ? 0xc6bda8 : (y + 2) % 6 < 2 ? 0x8a9ab0 : 0x5f7490, x, y, z, 0.05)); m.box(4, 4, 9, 13, 8, 10, (x, y, z) => jit(0xd4ccb8, x, y, z, 0.05)); m.box(2, 10, 9, 15, 12, 9, (x, y, z) => jit(0xc6bda8, x, y, z, 0.05)); m.box(1, 1, 3, 16, 1, 15, (x, y, z) => (z > 12 + sin((x / 16) * PI) * 3 ? 0 : woodC(x, y, z)));
  m.box(1, 2, 30, 16, 25, 31, (x, y, z) => (x > 2 && x < 15 && y > 3 && y < 24 && z === 31 ? 0 : cloth(0x6e5a74)(x, y, z))); for (let y = 2; y < 26; y++) for (let z = 24 - (y % 5 === 0 ? 3 : 0); z < 30; z++) { m.put(0, y, z, cloth(0x6e5a74)(0, y, z)); m.put(17, y, z, cloth(0x6e5a74)(1, y, z)); } for (let x = 1; x < 17; x++) for (let z = 26 - (x % 4 === 0 ? 2 : 0); z < 30; z++) m.put(x, 26, z, cloth(0x6e5a74)(x, 1, z)); for (const y of [3, 23]) for (let z = 7; z < 30; z++) for (const x of [0, 17]) if (z > 8) m.put(x, y, z, cloth(0x5e4c64)(x, y, z)); m.ell(8, 20, 9.5, 1.6, 2, 1.8, (x, y, z) => jit(0x8a6a48, x, y, z, 0.1)); m.ell(8, 17.6, 10, 1.2, 1.2, 1.2, (x, y, z) => jit(0x8a6a48, x, y, z, 0.1)); return m;
}
/** 揺り籠。中は、丸めた毛布だけ。 */
function crib(): VoxelModel {
  const m = new VoxelModel(16, 22, 20); for (const y of [3, 18]) for (let x = 0; x < 16; x++) { const z = round(((x - 7.5) / 7.5) ** 2 * 4); m.put(x, y, z, woodC(x, y, z)); m.put(x, y, z + 1, woodC(x, y, z)); m.put(x, y + 1, z, woodC(x, y, z)); } m.box(3, 2, 3, 12, 19, 12, (x, y, z) => { const e = x < 5 || x > 10 || y < 4 || y > 17 || z < 5; return !e ? 0 : (x + y) % 3 === 0 && z > 5 && z < 11 ? shade(woodC(x, y, z), 0.7) : woodC(x, y, z); }); m.ell(7.5, 11, 9, 3.4, 5.6, 3.6, (x, y, z) => jit((y + z) % 4 === 0 ? 0xa89c86 : 0xc6bda8, x, y, z, 0.05)); for (let y = 2; y < 9; y++) { const h = 18 - (y - 2) * 0.5; for (let a = 0; a <= PI; a += 0.12) m.put(round(7.5 + cos(a) * 5), y, round(12 + sin(a) * (h - 12)), cloth(0x6e5a74)(a * 5, y, 0)); } return m;
}
/** 焼けた戸：外から掛けた閂と、鍵穴の周りだけ焦げていない板。内側に、小さな手の届く高さの引っ掻き傷。 */
function nurserydoor(): VoxelModel {
  const m = new VoxelModel(40, 12, 42); m.box(0, 2, 0, 39, 7, 38, (x, y, z) => { const a = abs(x - 19.5); if (a < 9 && z < 30 - max(0, a - 4) * 1) return y < 4 || y > 5 ? 0 : a < 0.7 ? 0x181412 : mix(woodC(x, y, z), 0x1a1614, min(0.9, 0.3 + vn(x, y, z, 4, 5) * 0.8)); if (z > 34 + vn(x, 0, 0, 4, 2) * 5) return 0; return mix(wallC(x, y, z), 0x221d1a, min(0.88, max(0, 1.1 - (a - 8) * 0.07) * (0.4 + vn(x, y, z, 4, 6) * 0.6))); });
  m.box(9, 6, 14, 30, 7, 16, ironC); for (const x of [8, 31]) m.box(x, 6, 12, x, 8, 18, ironC); m.box(17, 6, 9, 21, 7, 13, ironC); m.put(19, 8, 11, 0x100e0c); for (const [x, z] of [[13, 5], [14, 5], [15, 6], [24, 4], [25, 5], [26, 5]] as const) for (let k = 0; k < 3; k++) m.put(x, 5, z + k, 0xb09a78); for (let x = 11; x < 29; x++) if (hh(x, 1, 0, 3) < 0.55) m.put(x, 6, 0, 0xf08a30); for (let i = 0; i < 9; i++) m.ell(3 + i * 4.2, 9, 0, 2.2, 1.8, 1.6, (x, y, z) => pick(C.char, x, y, z)); m.light(19.5, 8, 2, 34); return m;
}
/** 衝立：三つ折りの枠に、羊と月を縫った布。燃えて倒れると、向こうが見える。 */
function screen(down: boolean): VoxelModel {
  const m = new VoxelModel(28, 12, down ? 4 : 24); if (down) { for (let i = 0; i < 4; i++) m.beam([2 + i * 7, 1, 1], [4 + i * 6, 10, 1], 0.6, burnC(0.9)); litter(m, 90, 9, (x, y, z) => (hh(x, y, z, 5) < 0.12 ? 0xe07a30 : pick(C.char, x, y, z)), 2); return m; }
  const Y = (x: number): number => (x < 9 ? 3 + x * 0.5 : x < 18 ? 8 - (x - 9) * 0.5 : 3.5 + (x - 18) * 0.5); for (let x = 0; x < 28; x++) { const y = round(Y(x)), post = x % 9 === 0; for (let z = post ? 0 : 3; z < (post ? 23 : 21 + (x % 9 > 2 && x % 9 < 7 ? 1 : 0)); z++) { const u = x % 9; m.put(x, y, z, post || z === 3 || z >= 21 ? woodC(x, y, z) : jit(x < 9 && hypot(u - 5, z - 15) < 2.6 && hypot(u - 6.2, z - 15.8) > 2 ? 0xd8c890 : x > 9 && (z > 6 && z < 10 && u > 2 && u < 8) ? 0xcfc8b8 : x > 9 && z === 6 && (u === 3 || u === 7) ? 0x3a3230 : 0x4c5a76, x, y, z, 0.05)); if (post) m.put(x, y + 1, z, woodC(x, y + 1, z)); } } return m;
}
/** 木馬。鬣は本物の馬の毛で、鞍に小さな外套が掛けてある。 */
function rocking(): VoxelModel {
  const m = new VoxelModel(24, 10, 22), c = (x: number, y: number, z: number): number => jit(hh(x >> 1, y, z >> 1, 4) < 0.2 ? 0x8a7a6a : 0xa89680, x, y, z, 0.06); for (const y of [2, 7]) for (let x = 0; x < 24; x++) { const z = round(((x - 11.5) / 11.5) ** 2 * 3); m.put(x, y, z, woodC(x, y, z)); m.put(x, y, z + 1, woodC(x, y, z)); } for (const [x, q] of [[6, -1], [16, 1]] as const) for (const y of [2.5, 6.5]) m.beam([x + q * 2, y, 2], [x, y, 9], 0.8, c); m.ell(11, 4.5, 10.5, 6.4, 2.8, 3, c); bend(m, [[16, 4.5, 12], [19, 4.5, 16], [20, 4.5, 18]], 2, 1.6, c); m.ell(21, 4.5, 17.4, 2.6, 1.4, 1.5, c); m.put(21, 6, 18, 0x181412); for (let i = 0; i < 6; i++) m.beam([15 + i * 0.8, 4.5, 14 + i], [14 + i * 0.7, 4.5, 13 + i], 0.6, () => 0x3a2c24); m.beam([5, 4.5, 11], [3, 4.5, 6], 0.6, () => 0x3a2c24); m.box(9, 1, 9, 13, 8, 13, (x, y, z) => (y > 2 && y < 7 && z < 13 ? 0 : cloth(0x7a3a34)(x, y, z))); return m;
}

// ───── 胸の中

/** あばらの柱：床から立つ太い一本骨。内へ反り、叩かれてひびが入る。 */
function chestrib(): VoxelModel { const m = new VoxelModel(16, 26, 58), p: V3[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; p.push([8, 4 + t * 2 + t ** 3 * 15, t * 56]); } bend(m, p, 3.7, 1.6, (x, y, z) => (abs((z * 0.6 + x + sin(z * 0.4) * 2) % 17) < 0.7 ? 0x55493e : jit(vn(x, y, z, 4, 3) < 0.35 ? 0x8a7c66 : pick(BONE, x, y >> 1, z >> 2), x, y, z, 0.06))); m.ell(8, 5, 0, 6.6, 5, 4, (x, y, z) => (hh(x, y, z, 7) < 0.5 ? rockC(x, y, z) : jit(0x7a5148, x, y, z, 0.1))); return m; }
/** 合図の太鼓：谷を渡る者に「二つ打て、一つ休め」と打った。番の拍に応えて鳴り、割られると黙る。 */
function drum(down: boolean): VoxelModel {
  const m = new VoxelModel(20, 20, down ? 5 : 22), hide = (x: number, y: number, z: number): number => jit(hypot(x - 9.5, y - 9.5) < 2.6 ? 0x8a6a50 : 0xc2ac88, x, y, z, 0.05); if (down) { for (let a = 0.4; a < 5.8; a += 0.06) { const q = 7.6 + sin(a * 5) * 0.6; for (let z = 0; z < 2 + (sin(a * 3) > 0 ? 1 : 0); z++) m.put(round(9.5 + cos(a) * q), round(9.5 + sin(a) * q), z, a % 0.8 < 0.2 ? ironC(1, 1, z) : woodC(a * 9, 1, z)); } for (let y = 4; y < 16; y++) for (let x = 4; x < 16; x++) if (vn(x, y, 0, 3, 4) > 0.45) m.put(x, y, 0, hide(x, y, 0)); m.beam([2, 16, 1], [15, 18, 1], 0.5, boneC); return m; }
  for (let z = 2; z <= 17; z++) { const r = 7 + sin(((z - 2) / 15) * PI) * 1.8; m.cyl(9.5, 9.5, z, z, r, (x, y, q) => { const a = Math.atan2(y - 9.5, x - 9.5); if (z === 17) return hide(x, y, q); return z < 4 || z > 15 ? ironC(x, y, q) : abs(sin(a * 5 + (z % 8 < 4 ? z : 8 - z) * 0.28)) < 0.2 ? ropeC(x, y, q) : z === 9 || z === 10 ? 0x6a2a24 : jit(0x5a4232, x, y, q, 0.08); }); } for (const a of [0.6, 2.7, 4.8]) m.beam([9.5 + cos(a) * 8, 9.5 + sin(a) * 8, 0], [9.5 + cos(a) * 7, 9.5 + sin(a) * 7, 4], 1, boneC); m.beam([5, 11, 19], [15, 8, 19], 0.5, boneC); m.ell(15, 8, 19, 1.4, 1.4, 1.3, (x, y, z) => jit(0x6a2a24, x, y, z, 0.1)); return m;
}
/** 心の太鼓：あばらの間に縄で吊った、皮張りの大きな胴。表の皮は、打たれ続けて裂けている。 */
function heartdrum(): VoxelModel {
  const m = new VoxelModel(52, 24, 58); for (const q of [-1, 1]) { const p: V3[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([25.5 + q * (22 - t ** 2.4 * 17), 6 + t * 2, t * 54]); } bend(m, p, 3, 1.8, boneC); m.ell(25.5 + q * 22, 6, 0, 3.6, 5, 4, rockC); } m.beam([20, 8, 54], [31, 8, 54], 2, boneC);
  for (let x = 6; x < 46; x++) for (let z = 8; z < 46; z++) { const u = (x - 25.5) / 16, v = (z - 27) / 17, l = u * u + v * v + (z > 30 ? -max(0, abs(u) - 0.2) * 0.35 + (abs(u) < 0.25 ? (0.25 - abs(u)) * 1.1 : 0) : abs(u) * 0.5); if (l > 1) continue; for (let y = 4; y <= 14; y++) { const face = y >= 13 || y <= 5; if (y > 5 && y < 13 && l < 0.7) continue; if (y === 14 && l > 0.82) continue; const tear = y === 14 && abs(u - v * 0.3) < 0.05 && abs(v) < 0.5; m.put(x, y, z, tear ? 0x1a0e0e : l > 0.82 ? ((x + z) % 4 < 2 ? ropeC(x, y, z) : 0x5a2622) : face ? jit(hypot(u, v) < 0.35 ? 0x7a3a32 : vn(x, 0, z, 4, 5) < 0.4 ? 0x94604c : 0xa87860, x, y, z, 0.06) : jit(0x5a2e28, x, y, z, 0.08)); } } for (const [x, z, a, b] of [[12, 38, 6, 46], [39, 38, 45, 46], [11, 20, 3, 14], [40, 20, 48, 14], [25, 42, 25, 53]] as const) m.beam([x, 9, z], [a, 8, b], 0.6, ropeC); return m;
}
/** 背骨の塊：胸の奥を縦に走る、椎の一つ。 */
function vertebra(): VoxelModel { const m = new VoxelModel(28, 20, 22); m.ell(14, 11, 6, 8, 6.6, 9, (x, y, z) => (abs(z - 11) < 1 ? shade(boneC(x, y, z), 0.7) : boneC(x, y, z))); for (const q of [-1, 1]) bend(m, [[14 + q * 6, 9, 7], [14 + q * 10, 8, 9], [14 + q * 12.5, 8, 7]], 2.3, 1.3, boneC); bend(m, [[14, 6, 12], [14, 4, 17], [14, 2, 20]], 2.2, 1, boneC); for (let i = 0; i < 9; i++) m.ell(4 + i * 2.4, 14 + sin(i) * 3, 0, 1.8, 1.6, 1.8, rockC); return m; }
/** 鳥の籠：杭の先に吊った細い骨の籠と、中の鳥の骨。坑で息を確かめるように、胸の中で鳴き声を待った。 */
function birdcage(): VoxelModel { const m = new VoxelModel(14, 12, 32); m.beam([3, 5, 0], [3, 5, 29], 0.9, boneC); m.beam([3, 5, 29], [9, 5, 30], 0.7, boneC); for (let z = 25; z < 30; z++) m.put(9, 5, z, ropeC(9, 5, z)); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; bend(m, [[9 + cos(a) * 3, 5.5 + sin(a) * 3, 13], [9 + cos(a) * 4, 5.5 + sin(a) * 4, 17], [9 + cos(a) * 3.2, 5.5 + sin(a) * 3.2, 22], [9, 5.5, 25]], 0.4, 0.4, boneC); } m.cyl(9, 5.5, 13, 13, 3.4, woodC); m.beam([7.5, 5.5, 15], [10.5, 5.5, 17], 0.8, () => 0xe0d8c4); m.put(11, 5, 18, 0xe0d8c4); m.put(12, 5, 18, 0xa89060); m.ell(3, 5, 0, 2.6, 2.6, 3, rockC); return m; }

export function highhold(v: number): VoxelModel {
  switch (v) {
    case H.DERRICK: return derrick(false); case H.DERRICK_DOWN: return derrick(true); case H.FANG: return fang(false); case H.FANG_LOW: return fang(true); case H.BENCH: return bench(); case H.SLEDGE: return sledge(); case H.SUPPER: return supper();
    case H.RIB: return rib(false); case H.RIB_DOWN: return rib(true); case H.BUNDLE: return bundle(false); case H.BUNDLE_DOWN: return bundle(true); case H.THRONE: return throne(); case H.TAGS: return tags(); case H.HAND: return hand();
    case H.ORRERY: return orrery(); case H.LENS: return lens(false); case H.LENS_DOWN: return lens(true); case H.SCOPE: return scope(); case H.SHELF: return shelf(); case H.VAULT: return vault(); case H.METEOR: return meteor();
    case H.TABLE: return table(false); case H.TABLE_DOWN: return table(true); case H.CANDLES: return candles(false); case H.CANDLES_DOWN: return candles(true); case H.HEARTH: return hearth(); case H.PILLAR: return pillar(); case H.CHAIRS: return chairs();
    case H.PROP: return pitprop(false); case H.PROP_DOWN: return pitprop(true); case H.FACE: return digface(); case H.CART: return minecart(); case H.STAIR: return stair(); case H.LADDERS: return ladders();
    case H.SHARD: return shard(false); case H.SHARD_DOWN: return shard(true); case H.SHELL: return starshell(); case H.GAZER: return gazers(false); case H.GAZERS: return gazers(true); case H.SPOIL: return spoil();
    case H.BED: return bed(false); case H.BED_DOWN: return bed(true); case H.CRADLE: return crib(); case H.DOOR: return nurserydoor(); case H.SCREEN: return screen(false); case H.SCREEN_DOWN: return screen(true); case H.HORSE: return rocking();
    case H.CHESTRIB: return chestrib(); case H.DRUM: return drum(false); case H.DRUM_DOWN: return drum(true); case H.HEART: return heartdrum(); case H.SPINE: return vertebra(); case H.BIRDCAGE: return birdcage();
    default: throw new Error(`highhold:${v} の形がない`);
  }
}
