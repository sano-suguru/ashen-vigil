// 農地と古戦場の、主の間の物。形は番号（world/land/fieldhold.ts）ごとに一つ。
// 1 ボクセルは 2.5 単位（主人公の背は 12 ボクセルほど）。高さ 4 ボクセル以上の柱が道を塞ぐ。
import { VoxelModel, pick, shade, MAT, withMat } from '../../render/voxel';
import { FIELDHOLD } from '../../world/land/fieldhold';
import { C, hh, jit, vn, masonry, timberC, woodC, ironC } from '../models';

type V = [number, number, number];
type Col = (x: number, y: number, z: number) => number;
const VOID = 0x0d0c0e, RUST = [0x7a4a34, 0x6a3f2e, 0x5a3628], CHAIN = [0x4e4a48, 0x5e5650, 0x3e3a3a];
const rustC: Col = (x, y, z) => jit(pick(RUST, x, y, z), x, y, z, 0.08);
const chainC: Col = (x, y, z) => jit(pick(CHAIN, x, y, z), x, y, z, 0.1);
const greyC: Col = (x, y, z) => woodC(x, y, z, C.woodGrey);
const oakC: Col = (x, y, z) => withMat(jit(pick([0x6a4d33, 0x5d432c, 0x735539], x, y >> 2, 0), x, y, z, 0.07), MAT.board);
const boneC: Col = (x, y, z) => jit(C.bone, x, y, z, 0.1);
/** 石積み。s は積み方の種。 */
const stoneC = (s: number, o: { moss?: number; soot?: number; dark?: boolean } = {}): Col => (x, y, z) => masonry(x + y, z, s, x, y, { moss: 0.35, ...o });
/** 崩れて散った石。中心ほど高い。 */
function rubble(m: VoxelModel, cx: number, cy: number, rx: number, ry: number, h: number, s: number, col: Col = stoneC(s)): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d > 1 - hh(x >> 1, y >> 1, 0, s) * 0.4) continue;
    const top = Math.floor((1 - d) * h * (0.45 + vn(x, y, 0, 2.6, s) * 0.9)); for (let z = 0; z <= top; z++) m.put(x, y, z, shade(col(x, y, z), z === top ? 1.06 : 0.82));
  }
}
/** 垂れる鎖。たわみ sag。 */
function chain(m: VoxelModel, a: V, b: V, sag = 0, col: Col = chainC): void {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.4);
  for (let i = 0; i <= n; i++) { const t = i / n, z = a[2] + (b[2] - a[2]) * t - Math.sin(t * Math.PI) * sag; const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (z >= 0) { m.put(x, y, z, col(Math.round(x), Math.round(y), Math.round(z))); if (i % 3 === 0) m.put(x + 1, y, z, shade(0x4a4542, 0.9)); } }
}
/** 伏した骸。向きは x に沿う。 */
function corpse(m: VoxelModel, x: number, y: number, s: number, cloth = 0x4a3c34): void {
  for (let i = 0; i < 6; i++) for (let j = -1; j <= 1; j++) m.put(x + i, y + j, j ? 0 : 1, jit(i < 4 ? cloth : 0x3a342e, x + i, y + j, s, 0.14)); m.put(x - 1, y, 1, C.bone); m.put(x - 1, y, 0, C.bone); m.put(x + 1, y - 2, 0, C.bone); m.put(x + 2, y + 2, 0, C.bone); m.put(x + 6, y + 1, 0, C.bone); m.put(x + 6, y - 1, 0, C.bone);
}

// ───────────────────────── 門扉の守備長（狼煙の砦）
/** 丸い塔。上は胸壁。 */
function drum(m: VoxelModel, cx: number, cy: number, r: number, h: number, s: number, cut = 0): void {
  for (let z = 0; z <= h; z++) for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
    const a = Math.atan2(y - cy, x - cx), d = Math.hypot(x - cx, y - cy), R = z < 3 || z >= h - 5 ? r + 0.9 : r; if (d > R) continue;
    if (cut && z > h - cut * (0.35 + vn(x, y, 0, 5, s) * 0.9) - (x - cx) * Math.sign(cx - m.w / 2) * 0.7) continue;
    if (z > h - 3 && (d < r - 2.4 || Math.floor((a + 3.2) * r * 0.42) % 2)) continue;
    const slit = Math.abs(a - 1.571) < 0.13 && z > h * 0.42 && z < h * 0.6 && d > r - 1.6;
    m.put(x, y, z, slit ? VOID : z === h - 5 ? shade(masonry(Math.round(a * r), z, s, x, y, { moss: 0.1 }), 0.72) : masonry(Math.round(a * r) + 60, z, s, x, y, { moss: z < 9 ? 0.5 : 0.15 }));
  }
}
/** 内門の楼。左の扉は蝶番だけが残り（守備長が腕に縛っている物）、右の扉の裏には爪の跡。奥に、出られなかった者が積み重なる。 */
function gatehouse(): VoxelModel {
  const m = new VoxelModel(78, 30, 48), cx = 39;
  drum(m, 13, 14, 11.5, 40, 3, 9); drum(m, 65, 14, 11.5, 45, 5);
  // 楼の胴。中央は尖った拱の通り抜けで、奥は塗り込めた闇。
  for (let z = 0; z <= 38; z++) for (let x = 22; x <= 56; x++) for (let y = 5; y <= 21; y++) {
    const u = Math.abs(x - cx), top = 25 - (u * u) / 9.5, inside = u < 11 && z < top; if (inside && y > 7) continue;
    if (inside) { m.put(x, y, z, VOID); continue; }
    if (z > 35 && (Math.floor((x - 22) / 3) % 2 || y > 8 && y < 18)) continue;
    if (z === 33 && y === 21) { m.put(x, y + 1, z, shade(masonry(x, z, 7, x, y), 0.8)); }
    const rim = u < 13.2 && z < 28 - (u * u) / 10 && y > 19; m.put(x, y, z, rim ? jit(pick(C.stoneLight, x >> 1, z >> 1, 2), x, y, z, 0.06) : z > 35 ? masonry(x + y, z, 6, x, y, { moss: 0 }) : masonry(x + y, z, 6, x, y, { moss: 0.12, soot: 0.3 }));
  }
  // 拱の上の、三つの火の窓。
  for (const x of [32, 39, 46]) for (let z = 29; z < 32; z++) for (let d = 0; d < 2; d++) m.put(x + d, 21, z, z < 30 ? 0x5c2c18 : VOID);
  // 巻き上げたままの落とし格子の歯。
  for (let x = 29; x <= 49; x += 3) for (let z = Math.floor(20 - (x - cx) ** 2 / 9.5); z < 25; z++) m.put(x, 17, z, ironC(x, 17, z)); for (let x = 29; x <= 49; x++) m.put(x, 17, 21, ironC(x, 17, 21));
  // 左：引きちぎった蝶番。右：内へ開いたままの扉。裏に爪の跡が縦に並ぶ。
  for (const z of [5, 14]) { m.box(27, 20, z, 28, 23, z + 1, ironC); m.put(29, 23, z, rustC(29, 23, z)); }
  for (let y = 9; y <= 24; y++) for (let z = 0; z <= 21; z++) { const top = 21 - Math.max(0, y - 18) * 0.9; if (z > top) continue; const strap = z === 4 || z === 11 || z === 18; m.put(50, y, z, strap ? ironC(50, y, z) : oakC(y, 0, z)); m.put(49, y, z, strap && y % 3 ? ironC(49, y, z) : hh(y, 0, 0, 3) < 0.55 && z > 3 + hh(y, 1, 0, 3) * 4 && z < 9 + hh(y, 2, 0, 3) * 5 ? 0xa88a60 : oakC(y, 1, z)); }
  // 扉の前まで積み重なった、内の者たち。
  rubble(m, 39, 11, 10, 5, 6, 21, (x, y, z) => (hh(x, y, z, 4) < 0.42 ? boneC(x, y, z) : jit(pick([0x4a3c34, 0x3e3a3c, 0x57483a, 0x463029], x >> 1, y >> 1, 0), x, y, z, 0.12)));
  for (let i = 0; i < 7; i++) corpse(m, 28 + ((i * 5) % 19), 16 + (i % 3) * 4, i, pick([0x5a4436, 0x3f4148, 0x5c3a30], i, 0, 0)); for (let i = 0; i < 6; i++) m.beam([32 + i * 2.6, 14 - (i % 2), 4], [31 + i * 2.8, 17 + (i % 3), 7 + (i % 2) * 2], 0.5, boneC);
  return m;
}
/** 門柱：鉄の輪と蝶番の付いた角柱。 */
function gatepost(down: boolean): VoxelModel {
  if (down) {
    const m = new VoxelModel(34, 18, 10); m.box(3, 5, 0, 12, 13, 2, stoneC(12)); for (let x = 4; x <= 11; x++) for (let y = 6; y <= 12; y++) for (let z = 3; z < 4 + hh(x >> 1, y >> 1, 0, 2) * 3 - (x > 8 ? 1.5 : 0); z++) m.put(x, y, z, masonry(x + y, z, 12, x, y, { moss: 0.3 }));
    for (const [x0, x1, y0, s] of [[14, 20, 5, 1], [22, 27, 7, 2]] as const) for (let x = x0; x <= x1; x++) for (let y = y0; y < y0 + 6; y++) for (let z = 0; z < 3; z++) if (!(x === x0 && hh(x, y, z, s) < 0.4)) m.put(x, y, z, masonry(x, z + y, 12, x, y, { moss: 0.1 }));
    rubble(m, 14, 13, 6, 3.4, 3, 4); rubble(m, 28, 6, 4, 4, 3, 5); chain(m, [12, 4, 1], [24, 3, 1]); return m;
  }
  const m = new VoxelModel(14, 14, 31), s = stoneC(12); m.box(1, 1, 0, 12, 12, 2, s); m.box(2, 2, 3, 11, 11, 3, stoneC(12, { dark: true }));
  for (let z = 4; z <= 25; z++) for (let x = 3; x <= 10; x++) for (let y = 3; y <= 10; y++) if (!((x === 3 || x === 10) && (y === 3 || y === 10))) m.put(x, y, z, masonry(x + y, z, 12, x, y, { moss: z < 9 ? 0.5 : 0.1 }));
  m.box(2, 2, 25, 11, 11, 26, stoneC(13, { dark: true })); for (let z = 27; z <= 30; z++) for (let x = 2; x <= 11; x++) for (let y = 2; y <= 11; y++) if (Math.max(Math.abs(x - 6.5), Math.abs(y - 6.5)) < 5.4 - (z - 27) * 1.5) m.put(x, y, z, masonry(x + y, z, 14, x, y, { moss: 0.3 }));
  for (const z of [8, 19]) { m.box(2, 2, z, 11, 11, z, ironC); m.box(10, 4, z, 13, 5, z + 1, rustC); } chain(m, [12, 9, 19], [11, 11, 3], -1); chain(m, [2, 5, 20], [2, 9, 11], 3); return m;
}
/** 落とし格子の一枚。石の溝の間に、鉄の格子が降りている。 */
function grille(down: boolean): VoxelModel {
  const m = new VoxelModel(42, down ? 22 : 9, down ? 12 : 27), c = down ? 11 : 4;
  for (const x of [1, 36]) for (let z = 0; z <= (down ? (x < 9 ? 7 : 4) : 24); z++) for (let i = 0; i < 5; i++) for (let j = -3; j <= 3; j++) { if (down && z > 2 && hh(i, j, z, x) < 0.24) continue; m.put(x + i, c + j, z, masonry(i + j + 9, z, 15 + x, x + i, c + j, { moss: z < 8 ? 0.5 : 0.1 })); }
  if (down) { // 溝から外れて手前へ倒れた格子
    for (let i = 0; i <= 27; i++) for (let j = 0; j <= 13; j++) { const x = 7 + i + j * 0.14, y = 9 + j * 0.86, z = 3.6 - j * 0.27 + (hh(i >> 2, 0, 0, 3) - 0.4) * 1.2; if (i % 4 === 0 || j % 4 === 0) m.put(x, y, Math.max(0, z), hh(i, j, 0, 2) < 0.4 ? rustC(i, j, 0) : ironC(i, j, 0)); }
    rubble(m, 8, 16, 6, 4, 3, 8); rubble(m, 33, 6, 6, 4, 3, 9); return m;
  }
  m.box(1, 1, 23, 40, 7, 26, (x, y, z) => masonry(x + y, z, 16, x, y, { moss: 0.1 }));
  for (let x = 6; x <= 35; x++) for (let z = 1; z <= 22; z++) { const v = (x - 6) % 4 === 1, h = z % 5 === 3; if (!v && !h || z < 2 && !v) continue; if (x > 24 && x < 31 && z > 6 && z < 14 && hh(x, z, 0, 5) < 0.7) continue; m.put(x, c, z, v && h ? 0x6a6660 : hh(x, 0, z, 6) < 0.35 ? rustC(x, c, z) : ironC(x, c, z)); if (v) m.put(x, c + 1, z, ironC(x, c + 1, z)); }
  corpse(m, 14, 7, 3, 0x54402f); m.beam([18, 6, 2], [18, 5, 9], 0.5, boneC); return m;
}
/** 門の巻き上げ機：腕木の車輪と、鎖を巻いた胴。 */
function windlass(down: boolean): VoxelModel {
  const m = new VoxelModel(26, 20, down ? 9 : 19);
  if (down) { m.beam([4, 4, 1], [16, 7, 1], 1, timberC); m.beam([18, 5, 0], [21, 14, 5], 1, timberC); m.beam([5, 12, 2], [16, 14, 2], 2.4, greyC); for (let i = 0; i < 5; i++) m.beam([19, 12, 1], [19 + Math.cos(i * 1.26) * 5, 12 + Math.sin(i * 1.26) * 5, 1], 0.5, greyC); chain(m, [5, 12, 4], [12, 17, 0]); chain(m, [12, 17, 0], [23, 17, 0]); chain(m, [6, 15, 0], [2, 8, 0]); return m; }
  for (const x of [4, 21]) { m.beam([x, 3, 0], [x, 9, 13], 0.9, timberC); m.beam([x, 16, 0], [x, 10, 13], 0.9, timberC); m.box(x - 1, 2, 0, x + 1, 17, 0, timberC); }
  for (let x = 5; x <= 20; x++) for (let y = 6; y <= 13; y++) for (let z = 7; z <= 14; z++) { const d = Math.hypot(y - 9.5, z - 10.5); if (d < 3.4) m.put(x, y, z, d > 2.3 && x > 6 && x < 19 && (x + (Math.atan2(y - 9.5, z - 10.5) > 0 ? 1 : 0)) % 2 ? chainC(x, y, z) : greyC(x, y, z)); }
  for (const x of [2, 23]) for (let i = 0; i < 6; i++) m.beam([x, 9.5, 10.5], [x, 9.5 + Math.cos(i * 1.047) * 6.4, 10.5 + Math.sin(i * 1.047) * 6.4], 0.5, greyC); for (const x of [2, 23]) for (let i = 0; i < 26; i++) m.put(x, 9.5 + Math.cos(i * 0.2417) * 5, 10.5 + Math.sin(i * 0.2417) * 5, timberC(x, i, 0));
  chain(m, [12, 13, 11], [13, 18, 0], 0); chain(m, [13, 18, 0], [20, 18, 0], 0); return m;
}
/** 狼煙の火籠。三つの火が揃うのを待った、最後の一つ。 */
function beacon(): VoxelModel {
  const m = new VoxelModel(18, 18, 30); m.box(4, 4, 0, 13, 13, 2, stoneC(22)); m.box(6, 6, 3, 11, 11, 4, stoneC(22, { dark: true })); m.box(8, 8, 5, 9, 9, 18, timberC); for (const [x, y] of [[4, 4], [13, 4], [4, 13], [13, 13]]) m.beam([x, y, 3], [8.5, 8.5, 12], 0.5, timberC);
  for (let i = 0; i < 12; i++) { const a = i * 0.5236; m.beam([8.5 + Math.cos(a) * 2.4, 8.5 + Math.sin(a) * 2.4, 18], [8.5 + Math.cos(a) * 5.6, 8.5 + Math.sin(a) * 5.6, 25], 0.5, ironC); } for (const [z, r] of [[19, 3], [22, 4.4], [25, 5.7]]) for (let i = 0; i < 36; i++) m.put(8.5 + Math.cos(i * 0.1745) * r, 8.5 + Math.sin(i * 0.1745) * r, z, ironC(i, 0, z));
  for (let i = 0; i < 9; i++) m.beam([8.5 + Math.cos(i * 2.4) * 3, 8.5 + Math.sin(i * 2.4) * 3, 20], [8.5 - Math.cos(i * 2.4) * 2, 8.5 - Math.sin(i * 2.4) * 2, 25 + (i % 3)], 0.6, (x, y, z) => (z > 24 ? C.ember : pick(C.char, x, y, z))); m.ell(8.5, 8.5, 22, 3.6, 3.6, 2.6, (x, y, z) => (hh(x, y, z) < 0.35 ? C.forgeHot : hh(x, y, z) < 0.6 ? C.emberHot : pick(C.char, x, y, z))); m.light(8.5, 8.5, 26, 60); return m;
}

// ───────────────────────── 剣塚の骸（千の剣の野）
const STEELS = [0x6f767d, 0x5f666d, 0x7c8184, 0x535a62], GUARDS = [0x6b5833, 0x3a3a40, 0x8a6c34, 0x5a4030], BATTLE_SOIL = [0x4a3d30, 0x40352a, 0x54463a, 0x382e25];
const dirtC: Col = (x, y, z) => jit(pick(BATTLE_SOIL, x, y, z), x, y, z, 0.07);
/** 地に突き立った一振り。(x, y) に刺さり、lx・ly だけ傾く。w が幅（1〜3）。 */
function planted(m: VoxelModel, x: number, y: number, z0: number, len: number, w: number, i: number, lx = 0, ly = 0, along = true): void {
  const steel = pick(STEELS, i, 1, 0), gd = pick(GUARDS, i, 2, 0), half = (w - 1) / 2, at = (t: number, u: number, col: number): void => { const q = t / len, px = x + lx * q + (along ? u : 0), py = y + ly * q + (along ? 0 : u); m.put(px, py, z0 + t, col); };
  for (let t = 0; t <= len; t++) for (let u = -half; u <= half; u++) at(t, u, hh(i, t >> 1, 0, 3) < 0.16 ? pick(RUST, x, t, i) : u === half ? shade(steel, 1.25) : u === -half && w > 1 ? shade(steel, 0.8) : steel);
  for (let u = -half - 2; u <= half + 2; u++) { at(len + 1, u, gd); if (w > 2) at(len + 2, u, shade(gd, 0.85)); } const top = w > 2 ? 3 : 2; for (let t = 0; t < 3 + w; t++) at(len + top + t, 0, t % 2 ? 0x3c2c20 : 0x4a3426); at(len + top + 3 + w, 0, shade(gd, 1.15)); if (w > 2) { at(len + top + 3 + w, 1, gd); at(len + top + 3 + w, -1, gd); }
}
/** 突き立てた大剣の列。人の背を越え、間は土と折れた刃で埋まる。 */
function bladewall(down: boolean): VoxelModel {
  const m = new VoxelModel(44, down ? 24 : 12, down ? 9 : 34), c = down ? 11 : 6;
  for (let x = 2; x < 42; x++) for (let y = -4; y <= 4; y++) { const e = Math.min(1, Math.min(x - 1, 42 - x) / 5), top = (down ? 2.4 : 5.4) * e - Math.abs(y) * (down ? 0.6 : 0.8) + vn(x, y, 0, 3, 5) * 2 - 0.6; for (let z = 0; z <= top; z++) m.put(x, c + y, z, dirtC(x, c + y, z)); }
  if (down) { for (let i = 0; i < 9; i++) { const x = 5 + i * 4, d = i % 2 ? 1 : -1, L = 7 + (i % 3) * 2, st = pick(STEELS, i, 1, 0); m.beam([x, c + d * 2, 2], [x + ((i * 7) % 5) - 2, c + d * (2 + L), 0.4], 0.5, () => st); m.beam([x + 1, c + d * 2, 2], [x + ((i * 7) % 5) - 1, c + d * (1 + L), 0.4], 0.5, () => shade(st, 1.2)); if (i % 3 !== 1) m.beam([x + ((i * 7) % 5) - 4, c + d * (L + 1), 1], [x + ((i * 7) % 5) + 1, c + d * (L + 2), 1], 0.5, () => pick(GUARDS, i, 2, 0)); if (i % 4 === 2) planted(m, x + 2, c, 1, 3, 2, i + 9, i % 3, 0, i % 3 > 0); else m.box(x + 2, c, 1, x + 3, c, 2 + (i * 5) % 4, () => shade(st, 0.9)); } return m; }
  for (let i = 0; i < 7; i++) planted(m, 6 + i * 5.3, c + (i % 2 ? 1 : -1) * 0.8, 1, 15 + ((i * 5) % 7) * 1.6, i % 3 === 1 ? 3 : 4, i + 3, ((i * 3) % 5) - 2, ((i * 7) % 5) - 2);
  for (let i = 0; i < 7; i++) planted(m, 4 + i * 5.7, c + (i % 2 ? -3 : 3), 1, 8 + ((i * 3) % 5), 2, i + 20, ((i * 5) % 7) - 3, i % 2 ? -1 : 1, i % 3 > 0); return m;
}
/** 立てた槍の束と、読めなくなった隊旗。 */
function standard(): VoxelModel {
  const m = new VoxelModel(30, 18, 46); m.ell(13, 9, 0, 7, 6, 3.4, dirtC);
  for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 4.4; m.beam([13 + Math.cos(a) * r, 9 + Math.sin(a) * r, 0], [13 - Math.cos(a) * 2.2, 9 - Math.sin(a) * 2.2, 25 + (i % 3) * 3], 0.5, greyC); m.beam([13 - Math.cos(a) * 2.2, 9 - Math.sin(a) * 2.2, 26 + (i % 3) * 3], [13 - Math.cos(a) * 2.7, 9 - Math.sin(a) * 2.7, 30 + (i % 3) * 3], 0.5, () => 0x868c92); }
  m.beam([13, 9, 0], [13, 9, 43], 0.8, timberC); m.box(10, 9, 41, 27, 9, 41, timberC); m.box(13, 9, 44, 13, 9, 45, () => C.gold); for (let i = -3; i <= 3; i++) m.put(13 + i, 9 + (i % 2), 18, C.rope);
  for (let x = 14; x <= 26; x++) for (let z = 40; z > 21 + hh(x, 0, 0, 6) * 9 + (x > 22 ? 3 : 0); z--) { if (hh(x >> 1, 0, z >> 1, 8) < 0.1) continue; const y = 9 + Math.round(Math.sin(x * 0.7 + z * 0.12) * 1.2), band = Math.abs(x - 20) < 2 || Math.abs(z - 34) < 2; m.put(x, y, z, jit(band ? 0x8a7a56 : z < 27 ? 0x3e1c18 : 0x5c2820, x, y, z, 0.1)); } return m;
}
/** 兜の塚：拾い集めた兜と盾の山。 */
function helmcairn(): VoxelModel {
  const m = new VoxelModel(24, 22, 15); m.ell(12, 11, 0, 9, 8, 6, dirtC); const cols = [0x5c6066, 0x4c4f55, 0x6a5648, 0x777a78];
  for (let i = 0; i < 26; i++) { const a = i * 2.4, q = i / 26, r = 8.6 * Math.sqrt(1 - q), x = 12 + Math.cos(a) * r, y = 11 + Math.sin(a) * r * 0.88, z = 1.4 + q * 8.6, c = pick(cols, i, 0, 0); m.ell(x, y, z, 1.9, 1.9, 1.9, (px, py, pz) => jit(pz > z + 1 ? shade(c, 1.15) : c, px, py, pz, 0.08)); const f = Math.atan2(y - 11, x - 12) + (i % 2 ? 0.5 : -0.4); for (let k = -1; k <= 1; k++) m.put(x + Math.cos(f) * 1.7 - Math.sin(f) * k, y + Math.sin(f) * 1.7 + Math.cos(f) * k, z, VOID); if (i % 4 === 0) m.put(x, y, z + 2, 0x6a2a22); }
  for (const [x, y, c] of [[3, 17, 0x6a2a22], [20, 16, 0x3f4a58], [19, 4, 0x6b5833]] as const) for (let i = -3; i <= 3; i++) for (let z = 0; z < 7; z++) if (i * i + (z - 3) ** 2 < 11) m.put(x + i, y + (z > 3 ? (y > 11 ? -1 : 1) : 0), z, i === 0 && z === 3 ? 0x9a9c98 : i * i + (z - 3) ** 2 > 7 ? 0x3a3a40 : jit(c, x + i, y, z, 0.1)); planted(m, 12, 11, 8, 3, 2, 4); return m;
}
/** 口を開けた塚：骸が起き上がって、真ん中が抜けている。 */
function openbarrow(): VoxelModel {
  const m = new VoxelModel(64, 56, 30), cx = 32, cy = 27;
  for (let x = 1; x < 63; x++) for (let y = 1; y < 55; y++) { const dx = (x - cx) / 29, dy = (y - cy) / 24, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), mouth = Math.max(0, 1 - Math.abs(a - 1.571) / 0.75), rim = Math.max(0, 1 - Math.abs(d - 0.7) / 0.3); const top = rim * (9.5 + vn(x, y, 0, 5, 9) * 3.5) * (1 - mouth) - 0.8 + (d < 0.95 ? vn(x, y, 0, 3, 2) * 0.9 : -1); if (d > 1) continue; for (let z = 0; z <= Math.max(d < 0.9 ? 0 : -1, top); z++) m.put(x, y, z, d < 0.5 ? jit(pick([0x1e1916, 0x241e19, 0x2a231d], x, y, z), x, y, z, 0.08) : hh(x, y, z, 6) < 0.12 ? pick(STEELS, x, y, z) : dirtC(x, y, z)); }
  for (let i = 0; i < 44; i++) { const a = i * 0.1428 * 1.0 + 2.25, k = 0.62 + ((i * 7) % 5) * 0.075; if (a > 7.3) break; const x = cx + Math.cos(a) * 29 * k, y = cy + Math.sin(a) * 24 * k; planted(m, x, y, 4, 7 + ((i * 5) % 7) * 1.5, i % 4 === 0 ? 3 : 2, i, Math.cos(a) * 3.4, Math.sin(a) * 3.4, Math.abs(Math.sin(a)) > 0.6); }
  for (let i = 0; i < 9; i++) corpse(m, 18 + ((i * 11) % 26), 22 + ((i * 7) % 16), i, 0x4a3c34); return m;
}
/** 弔いに刺した、膝ほどの剣が三本。足もとの飾りなので、道は塞がない。 */
function swordtuft(): VoxelModel {
  const m = new VoxelModel(18, 14, 14); m.ell(9, 7, 0, 6, 4, 1.3, dirtC); planted(m, 5, 6, 0, 4, 1, 3, -1, 0); planted(m, 10, 8, 0, 5, 2, 8, 1, 1); planted(m, 13, 4, 0, 3, 1, 5, 2, -1, false); return m;
}

// ───────────────────────── 橋を焼いた騎手（崩れた大橋）
const charC: Col = (x, y, z) => jit(pick(C.char, x, y, z), x, y, z, 0.1);
/** 燃え残りの木。k が大きいほど炭に近く、割れ目に熾が残る。 */
const burnt = (k: number, s: number): Col => (x, y, z) => (hh(x, y, z, s) < 0.035 * k ? C.emberHot : vn(x, y, z, 3, s) < k ? charC(x, y, z) : oakC(x, y, z));
/** 大橋の欄干。低い腰壁に、丸い抜きのある透かし。 */
function parapet(down: boolean): VoxelModel {
  const m = new VoxelModel(46, down ? 22 : 11, down ? 8 : 19), c = down ? 6 : 5, st = (x: number, y: number, z: number, s = 31): number => masonry(x + (y > c ? 2 : 0), z, s, x, y, { moss: z < 5 ? 0.45 : 0.1, soot: 0.8 });
  for (let x = 2; x < 44; x++) for (let y = c - 2; y <= c + 2; y++) { const edge = x < 8 || x > 37, w = edge ? 2 : 1; const top = down ? (edge ? 5 : 1.6 + vn(x, y, 0, 4, 3) * 3) : edge ? 17 : 13; for (let z = 0; z <= top; z++) { if (Math.abs(y - c) > (z < 3 || z > 11 && !edge ? 2 : w)) continue; if (!down && !edge && z > 3 && z < 11) { const u = ((x - 8) % 10) - 4.5; if (u * u + (z - 7) ** 2 < 11) continue; } m.put(x, y, z, st(x, y, z)); } }
  if (down) { for (const [x, y, w, d, h, s] of [[9, 12, 9, 5, 3, 1], [21, 14, 12, 4, 2, 2], [35, 11, 6, 6, 3, 3]] as const) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) for (let k = 0; k < h; k++) if (hh(i, j, k, s) > ((i === 0 || i === w - 1) ? 0.35 : 0)) m.put(x + i, y + j, k, st(x + i, y + j, k + 2)); rubble(m, 28, 9, 9, 3, 3, 6); return m; }
  for (const x of [3, 38]) { m.box(x, c - 2, 17, x + 4, c + 2, 17, stoneC(8)); m.ell(x + 2, c, 18, 1.6, 1.6, 1.3, stoneC(9)); } return m;
}
/** 火薬の樽の山。導火の縄が地に延びる。 */
function kegs(blown: boolean): VoxelModel {
  const m = new VoxelModel(blown ? 40 : 24, blown ? 36 : 24, blown ? 7 : 20);
  if (blown) { m.ell(20, 18, 0, 15, 13, 1.2, (x, y, z) => (Math.hypot(x - 20, y - 18) < 6 ? 0x141110 : charC(x, y, z))); for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 7 + (i % 5) * 2; m.beam([20 + Math.cos(a) * r, 18 + Math.sin(a) * r * 0.85, 1], [20 + Math.cos(a + 0.3) * (r + 4), 18 + Math.sin(a + 0.3) * (r + 4) * 0.85, 1 + (i % 3) * 1.6], 0.5, i % 5 ? burnt(0.8, i) : ironC); } return m; }
  const barrel = (cx: number, cy: number, z0: number, lie: boolean, s: number): void => { for (let t = 0; t < 9; t++) { const r = 3.2 + Math.sin((t / 8) * 3.14) * 0.75, hoop = t === 1 || t === 7; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i * i + j * j <= r * r) { const [x, y, z] = lie ? [cx - 4 + t, cy + i, z0 + 3.6 + j] : [cx + i, cy + j, z0 + t]; const col = hoop && i * i + j * j > (r - 1.3) ** 2 ? ironC(Math.round(x), Math.round(y), Math.round(z)) : (t === 8 || t === 0) && i * i + j * j < 5 ? 0x4a3827 : jit(pick([0x75552f, 0x674a2a, 0x7f5e36], i + s, j, 0), Math.round(x), Math.round(y), Math.round(z), 0.08); m.put(x, y, z, col); } } };
  barrel(6, 7, 0, false, 1); barrel(14.6, 6.4, 0, false, 2); barrel(9.6, 14.6, 0, false, 3); barrel(18, 13.6, 0, true, 4); barrel(10.4, 9, 9, false, 5); for (const [x, y, z] of [[6, 11, 4], [6, 11, 5], [15, 10, 4], [14, 10, 5]] as const) m.put(x, y, z, 0xa83a26);
  for (let i = 0; i < 26; i++) m.put(10 + i * 0.5, 17 + Math.sin(i * 0.4) * 2 + i * 0.16, i < 3 ? 3 - i : 0, C.rope); m.box(9, 8, 18, 12, 10, 18, 0x2a2420); return m;
}
/** 橋の番所の門。上の見張り台は焼け落ち、通行料の札が傾いて残る。 */
function bridgegate(): VoxelModel {
  const m = new VoxelModel(84, 26, 50), pier = (x0: number, h: number, s: number): void => { for (let z = 0; z <= h; z++) for (let x = x0; x < x0 + 17; x++) for (let y = 3; y < 22; y++) { const b = z < 4 ? 0 : 1; if (x < x0 + b || x > x0 + 16 - b || y < 3 + b || y > 21 - b) continue; if (z > h - 7 && z > h - 7 * vn(x, y, 0, 5, s) - (y - 12) * 0.2) continue; if (z > 5 && x > x0 + 4 && x < x0 + 12 && y > 17 && z < 21 - Math.abs(x - x0 - 8) * 0.8) { if (y > 18) continue; m.put(x, y, z, VOID); continue; } m.put(x, y, z, z === 24 && y > 19 ? shade(masonry(x + y, z, s, x, y), 0.75) : masonry(x + y, z, s, x, y, { moss: z < 8 ? 0.5 : 0.1, soot: z > 22 ? 1 : 0.4 })); } };
  pier(3, 42, 41); pier(64, 34, 42);
  for (let x = 20; x < 64; x++) for (let y = 7; y < 18; y++) { const u = (x - 42) / 23, lo = 20 + Math.sqrt(Math.max(0, 1 - u * u)) * 10, hi = 36 - Math.max(0, x - 46) * 0.9 - vn(x, y, 0, 4, 5) * 4; for (let z = Math.round(lo); z <= hi; z++) { if (x > 45 && x < 57 && hi < 33) continue; m.put(x, y, z, z < lo + 2 ? jit(0x5c564e, x, y, z, 0.07) : masonry(x + y, z, 43, x, y, { moss: 0.1, soot: 1 })); } }
  for (let i = 0; i < 6; i++) m.beam([8 + i * 7, 5 + (i % 2) * 12, 37], [11 + i * 7 + (i % 3), 6 + (i % 2) * 11, 44 + ((i * 3) % 5)], 0.9, burnt(0.75, i)); m.beam([6, 6, 41], [40, 8, 39], 0.9, burnt(0.7, 9)); m.beam([6, 18, 40], [34, 17, 34], 0.9, burnt(0.8, 8));
  chain(m, [33, 17, 30], [33, 19, 21]); chain(m, [43, 17, 31], [43, 19, 24]); for (let x = 31; x < 46; x++) for (let z = 0; z < 7; z++) m.put(x, 19, 15 + z + (x - 31) * 0.22, z === 0 || z === 6 ? timberC(x, 0, z) : z === 3 && x % 3 ? 0x2a2019 : oakC(x, 0, z));
  rubble(m, 60, 21, 9, 4, 5, 6); rubble(m, 24, 22, 5, 3, 3, 7); return m;
}
/** 焼け落ちた橋の敷板。低いので、上を歩ける。 */
function deck(): VoxelModel {
  const m = new VoxelModel(44, 32, 5); for (const y of [6, 25]) m.beam([2, y, 0], [41, y + 1, 0], 0.9, burnt(0.6, y));
  for (let i = 0; i < 10; i++) { const x = 3 + i * 4, a = Math.floor(hh(i, 0, 0, 5) * 9), b = 30 - Math.floor(hh(i, 1, 0, 5) * 10); if (i === 6) continue; for (let y = a; y <= b; y++) for (let d = 0; d < 3; d++) if (!((y < a + 2 || y > b - 2) && hh(i, y, d, 2) < 0.4)) m.put(x + d, y, 1, burnt(y < a + 6 || y > b - 6 ? 0.85 : 0.42, i)(x + d, y >> 1, 1)); if (i % 3 === 1) m.beam([x, 14, 1], [x + 5, 20, 3], 0.6, burnt(0.9, i)); } return m;
}

// ───────────────────────── 鍵を呑んだ牢番（砦の地下牢）
const dampC = (s: number): Col => stoneC(s, { dark: true, moss: 0.7 });
const barC: Col = (x, y, z) => (hh(x, y, z >> 1, 7) < 0.3 ? rustC(x, y, z) : ironC(x, y, z));
/** 鎖を巻いた、低い天井の支え柱。 */
function chainpost(down: boolean): VoxelModel {
  const m = new VoxelModel(down ? 34 : 18, 18, down ? 9 : 32), c = 9;
  if (down) { m.cyl(8, c, 0, 2, 6.2, dampC(51)); for (let x = 3; x <= 13; x++) for (let y = 4; y <= 14; y++) if (Math.hypot(x - 8, y - c) < 5) for (let z = 3; z < 4 + hh(x >> 1, y >> 1, 0, 3) * 3.4; z++) m.put(x, y, z, dampC(51)(x, y, z)); for (const [x0, s] of [[15, 0], [23, 2]] as const) for (let x = x0; x < x0 + 7; x++) for (let y = 4 + s; y < 13 + s; y++) for (let z = 0; z < 6; z++) if (Math.hypot(y - 8.5 - s, z - 1.4) < 4 && !(x === x0 && hh(x, y, z) < 0.5)) m.put(x, y, z, dampC(52)(x, z, y)); chain(m, [6, 15, 1], [29, 14, 1]); chain(m, [14, 6, 5], [19, 2, 0]); rubble(m, 27, 6, 5, 3, 3, 4, dampC(53)); return m; }
  m.box(2, 2, 0, 15, 15, 1, dampC(50)); m.cyl(8.5, 8.5, 2, 3, 6.4, dampC(50)); m.cyl(8.5, 8.5, 4, 25, 4.7, (x, y, z) => masonry(Math.round(Math.atan2(y - 8.5, x - 8.5) * 5) + 20, z, 51, x, y, { dark: true, moss: z < 10 ? 0.8 : 0.3 })); m.cyl(8.5, 8.5, 26, 27, 5.6, dampC(52)); m.cyl(8.5, 8.5, 28, 29, 6.6, dampC(53)); for (let x = 3; x < 15; x++) for (let y = 3; y < 15; y++) if (hh(x >> 1, y >> 1, 0, 4) < 0.5) m.put(x, y, 30, dampC(54)(x, y, 30));
  for (let i = 0; i < 150; i++) { const a = i * 0.165, z = 9 + i * 0.088; m.put(8.5 + Math.cos(a) * 5.4, 8.5 + Math.sin(a) * 5.4, z, i % 3 === 0 ? 0x6e6660 : chainC(i, 0, 0)); } chain(m, [13, 12, 11], [14, 15, 2], 0); chain(m, [4, 13, 20], [3, 15, 5], -1); for (const z of [22]) m.cyl(8.5, 8.5, z, z, 5.4, ironC); return m;
}
/** 一人用の檻。中に、立ったまま残った者。壊れた後は、扉が開いて空。 */
function cage(down: boolean): VoxelModel {
  const m = new VoxelModel(down ? 32 : 20, 20, down ? 10 : 27); const c = 9.5;
  if (down) { m.cyl(c, c, 0, 0, 7.4, barC); for (let i = 0; i < 14; i++) { const a = i * 0.4488, l = i % 4 === 0 ? 2 : 3 + (i * 5) % 6; m.beam([c + Math.cos(a) * 6.6, c + Math.sin(a) * 6.6, 0], [c + Math.cos(a) * (6.6 + l * 0.5), c + Math.sin(a) * (6.6 + l * 0.3), l], 0.5, barC); } for (let i = 0; i < 9; i++) m.beam([19 + i, 4, 1 + (i % 2)], [21 + i, 15, 1], 0.5, barC); m.beam([19, 6, 1], [29, 7, 1], 0.5, barC); m.beam([20, 13, 1], [30, 13, 2], 0.5, barC); m.box(8, 12, 0, 12, 15, 1, () => 0x5c4a34); chain(m, [6, 8, 1], [11, 11, 1]); return m; }
  m.cyl(c, c, 0, 1, 7.6, (x, y, z) => (z ? oakC(x, y, z) : barC(x, y, z))); for (let i = 0; i < 16; i++) { const a = i * 0.3927 + 0.2, x = c + Math.cos(a) * 6.8, y = c + Math.sin(a) * 6.8; for (let z = 2; z < 20; z++) m.put(x, y, z, barC(Math.round(x), Math.round(y), z)); m.beam([x, y, 20], [c + Math.cos(a) * 1.4, c + Math.sin(a) * 1.4, 24], 0.5, barC); }
  for (const z of [2, 10, 19]) for (let i = 0; i < 48; i++) m.put(c + Math.cos(i * 0.1309) * 6.9, c + Math.sin(i * 0.1309) * 6.9, z, barC(i, 0, z)); m.box(9, 9, 24, 10, 10, 26, ironC); m.box(8, 16, 10, 11, 17, 12, (x, _y, z) => (x === 9 && z === 11 ? VOID : 0x6a6058));
  for (let z = 2; z < 9; z++) { m.put(8, 9, z, boneC(8, 9, z)); m.put(11, 10, z, boneC(11, 9, z)); } m.ell(9.5, 9.5, 11, 2.6, 2, 3.4, (x, y, z) => jit(pick([0x54503f, 0x474436, 0x5e5844], x, y, z), x, y, z, 0.1)); m.ell(9.5, 10.6, 16, 1.7, 1.7, 1.8, boneC); m.put(9, 12, 16, VOID); m.put(11, 12, 16, VOID); m.beam([12, 10, 13], [13, 16, 14], 0.5, boneC); m.beam([7, 10, 13], [5, 15, 11], 0.5, boneC); return m;
}
/** 壁に沿った牢。三つの房のうち、真ん中だけが開いている。中は暗く、藁と骨。 */
function cellblock(): VoxelModel {
  const m = new VoxelModel(82, 28, 31), rooms = [4, 30, 56];
  m.box(0, 0, 0, 81, 4, 27, dampC(56)); 
  // 天井は石でなく格子。上を歩く番人が、寝ている者を数えられるように（どちらから見ても、中の者が見える）。
  for (let x = 0; x < 82; x++) for (let y = 4; y < 23; y++) if (x % 5 === 2 || y === 9 || y === 15 || y === 21) m.put(x, y, 25, barC(x, y, 25)); m.box(0, 22, 24, 81, 23, 26, dampC(58)); for (let x = 0; x < 82; x++) for (let y = 0; y < 5; y++) if (hh(x >> 2, y >> 1, 0, 5) < 0.45) m.put(x, y, 28, dampC(59)(x, y, 28));
  for (const x of [0, 26, 52, 78]) m.box(x, 0, 0, x + 3, 23, 27, dampC(55));
  for (const [i, x0] of rooms.entries()) {
    m.box(x0, 5, 0, x0 + 21, 21, 0, (x, y, z) => (hh(x, y, z, 8) < 0.4 ? pick(C.thatch, x, y, z) : pick(C.soil, x, y, z))); for (let x = x0; x < x0 + 22; x++) for (let z = 1; z < 26; z++) m.put(x, 5, z, z > 6 && z < 13 && hh(x, 0, 0, i + 3) < 0.4 ? 0x5a564e : jit(0x1a1817, x, 0, z, 0.2));
    if (i !== 1) { corpse(m, x0 + 5, 13, i, 0x5e5644); m.box(x0 + 15, 7, 1, x0 + 19, 17, 3, (x, y, z) => (z === 3 ? pick(C.thatch, x, y, z) : oakC(x, y, z))); } else for (let k = 0; k < 5; k++) m.put(x0 + 4 + k * 3, 6, 9 + (k % 2), 0x837b6a);
    for (let x = x0; x < x0 + 22; x++) for (let z = 0; z < 24; z++) { const door = x > x0 + 6 && x < x0 + 15, open = door && i === 1; if (open && z < 19) continue; if ((x - x0) % 3 === 1 || z === 1 || z === 12 || z === 23 || (door && z === 19)) m.put(x, 21, z, barC(x, 21, z)); }
    if (i === 1) { for (let y = 22; y < 28; y++) for (let z = 0; z < 19; z++) if ((y - 22) % 3 === 1 || z === 1 || z === 9 || z === 18) m.put(x0 + 15, y, z, barC(x0 + 15, y, z)); } else m.box(x0 + 14, 22, 9, x0 + 16, 22, 12, (x, _y, z) => (x === x0 + 15 && z === 10 ? VOID : 0x5e554c));
  }
  return m;
}
/** 牢の鍵を掛けていた板。三十三の釘は、どれも空。 */
function keyboard(): VoxelModel {
  const m = new VoxelModel(50, 12, 31); for (const x of [3, 45]) { m.box(x, 4, 0, x + 2, 6, 29, timberC); m.beam([x + 1, 5, 9], [x + 1, 10, 0], 0.9, timberC); } m.box(2, 4, 8, 48, 5, 27, (x, y, z) => oakC(Math.floor(z / 5) * 7, x, y)); m.box(1, 3, 27, 49, 7, 29, timberC); m.box(2, 6, 8, 48, 6, 8, timberC);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) { const x = 5 + i * 4, z = 24 - r * 6; for (const y of [3, 2, 6, 7]) m.put(x, y, z, y === 7 || y === 2 ? 0xa8a296 : 0x8a8478); /* 釘は両の面にある */ for (let k = 1; k < 5; k++) m.put(x, 3, z - k, 0x3c2c20);  for (let k = 1; k < 5; k++) { m.put(x, 6, z - k, 0x3c2c20); if (k === 4) m.put(x + 1, 6, z - k, 0x3c2c20); } if (k0(i, r)) m.put(x + 1, 6, z + 1, 0xa89a78); } return m;
}
const k0 = (i: number, r: number): boolean => hh(i, r, 0, 9) < 0.5;
/** 牢番の卓。冷えた椀と、配膳の札と、蝋燭。 */
function warderdesk(): VoxelModel {
  const m = new VoxelModel(30, 20, 18); m.box(4, 4, 8, 25, 14, 9, oakC); for (const [x, y] of [[5, 5], [24, 5], [5, 13], [24, 13]]) m.box(x, y, 0, x, y, 7, timberC); for (const [x, y] of [[9, 8], [13, 11], [9, 12], [17, 7]]) { m.cyl(x, y, 10, 11, 1.6, (px, py, z) => (z === 11 && Math.hypot(px - x, py - y) < 1 ? 0x2a221a : 0x6a6458)); }
  for (let i = 0; i < 7; i++) m.put(16 + i, 11 + (i % 2), 10, 0xb0a27c); for (const [x, y, h] of [[21, 7, 4], [23, 9, 3], [21, 10, 2]]) { m.box(x, y, 10, x, y, 9 + h, () => 0xcabf9c); m.put(x, y, 10 + h, 0xffc860); m.light(x, y, 11 + h, 34); } m.box(12, 16, 0, 17, 18, 5, oakC); m.box(12, 18, 6, 17, 18, 12, oakC); m.beam([20, 17, 1], [27, 18, 0], 0.5, boneC); return m;
}

// ───────────────────────── 縄綯いのヒルデ（丘の下の縄蔵）
const HEMPS = [0xb99f68, 0xa58b58, 0xc7ae78, 0x92794b], hempC: Col = (x, y, z) => jit(pick(HEMPS, x, y, z), x, y, z, 0.12), HAIRS = [[0x8d8a86, 0x75726f], [0x4a3b2e, 0x3b2f26], [0x9a7a48, 0x82663b]] as const;
/** 撚った縄を、a から b へ。 */
function rope(m: VoxelModel, a: V, b: V, r = 0.5, sag = 0): void { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.5); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t - Math.sin(t * 3.1416) * sag, c = i % 4 < 2 ? 0xbfa56d : 0x86703f; if (r <= 0.5) m.put(Math.round(x), Math.round(y), Math.max(0, Math.round(z)), c); else m.ell(x, y, Math.max(r - 0.5, z), r, r, r, () => c); } }
/** 口の開いた輪。 */
function noose(m: VoxelModel, x: number, y: number, z: number, r = 2): void { for (let i = 0; i < 14; i++) { const q = i * 0.45; m.put(Math.round(x + Math.cos(q) * r), y, Math.round(z - r - 1 + Math.sin(q) * (r + 0.4)), i % 2 ? 0xbfa56d : 0x86703f); } m.put(x, y, z, 0x86703f); m.put(x, y, z - 1, 0xbfa56d); }
/** 綯い上がった太縄を巻き取った、人の背の倍の柱。 */
function winder(down: boolean): VoxelModel {
  const m = new VoxelModel(down ? 40 : 22, 22, down ? 14 : 33), c = 10.5, coil: Col = (x, y, z) => { const q = Math.atan2(y - c, x - c), t = (z * 1.4 + q * 0.5 + 40) % 2.8; return jit(t < 0.7 ? 0x6b5733 : ((Math.floor(q * 9 + z * 2) + 90) % 3 === 0 ? 0x927a4a : 0xb89d65), x, y, z, 0.1); };
  if (down) { m.box(4, 8, 0, 17, 13, 2, timberC); m.box(8, 4, 0, 13, 17, 2, timberC); m.cyl(c, c, 3, 6, 2.6, (x, y, z) => (z > 4 && hh(x, y, 0) < 0.4 ? 0x9a7850 : timberC(x, y, z))); for (let x = 15; x < 36; x++) for (let y = 2; y < 20; y++) for (let z = 0; z < 13; z++) { const r = Math.hypot(y - 10.5, z - 5.6), R = x < 17 || x > 33 ? 6.4 : 5.4 + Math.sin(x * 0.9) * 0.4; if (r < R) m.put(x, y, z, x < 17 || x > 33 ? oakC(z, x, y) : x % 3 === 0 ? 0x6b5733 : hempC(x, y >> 1, z >> 1)); } rope(m, [22, 17, 1], [6, 19, 0]); rope(m, [6, 19, 0], [1, 12, 0]); rope(m, [30, 4, 2], [38, 1, 0]); return m; }
  m.box(3, 8, 0, 18, 13, 2, timberC); m.box(8, 3, 0, 13, 18, 2, timberC); m.cyl(c, c, 3, 31, 2.4, timberC); m.cyl(c, c, 6, 7, 8.4, (x, y, z) => oakC(z, x, y)); m.cyl(c, c, 24, 25, 8.4, (x, y, z) => oakC(z, x, y)); for (let z = 8; z < 24; z++) m.cyl(c, c, z, z, 6.2 + Math.sin(z * 0.8) * 0.5 - (z > 19 ? (z - 19) * 0.5 : 0), coil); m.beam([2, 10, 29], [19, 11, 29], 0.9, timberC); rope(m, [16, 14, 12], [17, 19, 0]); rope(m, [17, 19, 0], [8, 20, 0]); noose(m, 3, 10, 28, 2); return m;
}
/** 三本脚の櫓から、縄一本で吊った荷。麻と石を網にくるんである。縄が切れると、真下へ落ちる。 */
function load(down: boolean): VoxelModel {
  const m = new VoxelModel(38, 38, down ? 20 : 44), c = 18.5, net = (cz: number, r: number, sq: number): void => m.ell(c, c, cz, r, r, r * sq, (x, y, z) => { const q = Math.atan2(y - c, x - c), u = (q * 5 + z * 0.55 + 60) % 2, v = (q * 5 - z * 0.55 + 60) % 2; return u < 0.34 || v < 0.34 ? 0x5d4a2c : z < cz - r * sq * 0.3 && hh(x >> 1, y >> 1, z >> 1) < 0.6 ? stoneC(61, { dark: true })(x, y, z) : hempC(x >> 1, y >> 1, z >> 1); });
  if (down) { net(6, 10.4, 0.7); rubble(m, 9, 26, 6, 5, 4, 62, stoneC(62, { dark: true })); rubble(m, 28, 12, 5, 6, 4, 63, stoneC(63, { dark: true })); for (const [x, y, x2, y2] of [[1, 6, 30, 1], [35, 18, 17, 37], [3, 33, 12, 14]] as const) m.beam([x, y, 1], [x2, y2, 2], 1.2, timberC); rope(m, [c, c, 13], [27, 26, 6]); rope(m, [27, 26, 6], [34, 33, 0]); for (let i = 0; i < 60; i++) { const q = i * 2.4, r = 10 + hh(i, 1, 1) * 8; m.put(Math.round(c + Math.cos(q) * r), Math.round(c + Math.sin(q) * r), 0, hempC(i, 0, 0)); } return m; }
  for (const q of [0.5, 2.6, 4.7]) { const x = c + Math.cos(q) * 16, y = c + Math.sin(q) * 16; m.beam([x, y, 0], [c + Math.cos(q) * 1.4, c + Math.sin(q) * 1.4, 41], 1.25, timberC); } for (const [p, q] of [[0.5, 2.6], [2.6, 4.7], [4.7, 0.5]]) m.beam([c + Math.cos(p) * 11.4, c + Math.sin(p) * 11.4, 12], [c + Math.cos(q) * 11.4, c + Math.sin(q) * 11.4, 12], 0.7, timberC);
  m.cyl(c, c, 38, 41, 3, (x, y, z) => (z === 39 ? 0x6b5733 : ironC(x, y, z))); rope(m, [c, c, 38], [c, c, 27], 1); net(20, 7.6, 1); rope(m, [c + 2, c, 39], [31, 27, 3]); m.cyl(31, 27, 0, 3, 1.3, timberC); return m;
}
/** 縄道の端の綯い車。三つの鉤から延びた縄が、手前の橇で一本に撚り合わさる。 */
function ropewheel(): VoxelModel {
  const m = new VoxelModel(46, 66, 42), c = 22.5; m.box(4, 5, 0, 41, 9, 2, timberC); for (const x of [6, 37]) { m.box(x, 5, 3, x + 2, 8, 30, timberC); m.beam([x + 1, 8, 20], [x + 1, 16, 0], 1, timberC); } m.box(4, 4, 28, 41, 8, 30, timberC);
  for (let x = 2; x < 44; x++) for (let z = 1; z < 42; z++) { const d = Math.hypot(x - c, z - 21), q = Math.atan2(z - 21, x - c); if ((d < 19.6 && d > 16.6) || (d < 17 && Math.abs(Math.sin(q * 4)) * d < 4)) for (let y = 1; y < 4; y++) m.put(x, y, z, d > 16.6 && Math.abs(Math.sin(q * 4)) < 0.1 ? ironC(x, y, z) : oakC(z, x, y)); if (d < 3) for (let y = 0; y < 9; y++) m.put(x, y, z, ironC(x, y, z)); }
  for (const [x, z] of [[15, 24], [22, 17], [30, 24]] as const) { m.beam([x, 8, z], [x, 11, z], 0.8, ironC); rope(m, [x, 11, z], [c + (x - c) * 0.16, 48, 9], 0.9, 3); } rope(m, [c, 48, 9], [c, 65, 1], 1.6, 0); m.box(16, 44, 2, 29, 53, 4, oakC); m.box(16, 44, 0, 17, 54, 1, timberC); m.box(28, 44, 0, 29, 54, 1, timberC); m.ell(c, 48, 8, 4, 4.4, 4, (x, y, z) => oakC(y, x, z)); for (let i = 0; i < 70; i++) { const x = 6 + Math.floor(hh(i, 1, 2) * 34), y = 12 + Math.floor(hh(i, 2, 2) * 40); m.put(x, y, 0, hempC(x, y, 0)); } return m;
}
/** 積んだ麻束。 */
function hempbales(): VoxelModel {
  const m = new VoxelModel(38, 30, 22); for (const [i, [x, y, z]] of ([[9, 9, 0], [27, 8, 0], [10, 21, 0], [26, 21, 0], [18, 13, 8], [28, 16, 8], [20, 15, 15]] as const).entries()) { const along = i % 2; for (let u = -8; u <= 8; u++) for (let v = -5; v <= 5; v++) for (let w = 0; w < 8; w++) { if (Math.hypot(v / 5.4, (w - 3.6) / 4.4) > 1) continue; const px = x + (along ? v : u), py = y + (along ? u : v), tuft = Math.abs(u) > 6 && hh(px, py, w, i) < 0.5; if (tuft) continue; m.put(px, py, z + w, Math.abs(Math.abs(u) - 3.4) < 0.7 ? 0x5a4629 : jit(pick(HEMPS, v + 20, w, i), px, py, w, 0.14)); } } return m;
}
/** 干し竿に掛けた綯い糸。麻に、長い髪の三つ編みが混じる。 */
function hankrack(): VoxelModel {
  const m = new VoxelModel(58, 16, 32); for (const x of [2, 53]) { m.beam([x + 1, 2, 0], [x + 1, 8, 29], 1, timberC); m.beam([x + 1, 13, 0], [x + 1, 8, 29], 1, timberC); } for (const [z, y] of [[28, 8]] as const) m.box(0, y - 1, z, 57, y, z + 1, timberC);
  for (let i = 0; i < 12; i++) { const x = 7 + i * 4, l = 11 + Math.floor(hh(i, 3, 0) * 10), hair = i % 4 === 1 ? HAIRS[(i >> 2) % 3] : null; for (let k = 0; k < l; k++) { const w = hair ? (k % 3 === 0 ? 0 : 1) : k < 2 ? 1 : 1 + Math.round(Math.sin((k / l) * 3)); for (let u = -w; u <= w; u++) for (const v of [6, 9]) { m.put(x + u, v + (hair ? 0 : (k + u) & 1), 28 - k, hair ? hair[(k + u + 9) & 1] : hempC(x + u, v, k >> 2)); } } if (hair) { m.put(x, 6, 28 - l, 0x7c2e2c); m.put(x, 9, 28 - l, 0x7c2e2c); } } return m;
}
/** 丈を測って吊るしてある縄。一本ごとに長さが違い、名を書いた札が付く。右の端の一本だけ、輪がない。 */
function measures(): VoxelModel {
  const m = new VoxelModel(54, 14, 38); for (const x of [2, 49]) { m.box(x, 5, 0, x + 2, 7, 35, timberC); m.beam([x + 1, 6, 8], [x + 1, 12, 0], 0.9, timberC); m.beam([x + 1, 6, 8], [x + 1, 0, 0], 0.9, timberC); } m.box(0, 4, 33, 53, 8, 35, timberC);
  for (let i = 0; i < 9; i++) { const x = 8 + i * 5, l = i === 8 ? 28 : 7 + Math.floor(hh(i, 5, 1) * 15); for (const y of [3, 9]) { for (let k = 0; k < l; k++) m.put(x, y, 34 - k, k % 3 ? 0xbfa56d : 0x86703f); if (i < 8) { noose(m, x, y, 34 - l, 2); m.box(x + 1, y, 27, x + 2, y, 30, () => 0xcdbf9a); m.put(x + 1, y, 28, 0x4a3c2c); } } }
  for (let z = 4; z < 33; z += 3) { m.put(3, 8, z, 0xd8c9a0); m.put(50, 8, z, 0xd8c9a0); } return m;
}

// ───────────────────────── 剣拾いの子（剣塚の底）
const clayC: Col = (x, y, z) => jit(pick(hh(x >> 2, y >> 2, z >> 1, 3) < 0.35 ? [0x4d3f30, 0x44382b] : [0x5f4c38, 0x6a563f, 0x54432f], x, y, z), x, y, z, 0.14);
/** 値の札。 */
const priceTag = (m: VoxelModel, x: number, y: number, z: number, n: number): void => { m.put(x, y, z + 1, 0x907748); m.box(x, y, z - 3, x + 1, y, z, () => 0xe4d6b0); for (let i = 0; i < n; i++) m.put(x + (i & 1), y, z - 1 - (i >> 1), 0x3a2f27); };
/** 拾った剣を並べた売り台。柄を客の側へ向け、一本ずつ値の札が付く。 */
function swordrack(down: boolean): VoxelModel {
  const m = new VoxelModel(48, down ? 30 : 20, down ? 24 : 34);
  if (down) { for (const [a, b] of [[[2, 8, 1], [42, 3, 1]], [[8, 24, 1], [45, 17, 2]], [[4, 5, 1], [10, 26, 1]]] as [V, V][]) m.beam(a, b, 1.1, timberC); for (let i = 0; i < 9; i++) { const x = 9 + i * 3.8, y = 8 + (i * 7) % 15, q = i * 2.3, c = Math.cos(q), n = Math.sin(q) * 0.7; m.beam([x - c * 6, y - n * 6, 1 + (i % 2)], [x + c * 7, y + n * 7, 1 + (i % 3)], 0.8, (a, b, z) => (hh(a, b, z, i) < 0.2 ? 0x7a4c36 : i % 3 ? 0xb4bfca : 0x848b92)); m.beam([x - c * 6 - n * 3, y - n * 6 + c * 3, 2], [x - c * 6 + n * 3, y - n * 6 - c * 3, 2], 0.6, () => (i % 2 ? 0x9a7440 : 0x4a4f58)); m.beam([x - c * 7, y - n * 7, 2], [x - c * 10, y - n * 10, 2], 0.6, () => 0x4a3426); } for (const [i, x] of [8, 24, 39].entries()) planted(m, x, 20 - i * 5, 0, 12, 2, i + 3, 2 - i * 2, 0.8); for (let i = 0; i < 6; i++) m.box(5 + i * 7, 9 + (i * 5) % 14, 0, 7 + i * 7, 10 + (i * 5) % 14, 0, () => 0xd8caa4); return m; }
  for (const x of [2, 44]) { m.beam([x, 4, 0], [x, 9, 27], 1.2, timberC); m.beam([x, 16, 0], [x, 9, 27], 1.2, timberC); } m.box(0, 13, 8, 47, 15, 9, timberC); m.box(0, 5, 21, 47, 7, 22, timberC); m.box(1, 12, 4, 46, 18, 5, oakC); for (let x = 1; x < 47; x++) if (x % 6 < 3) m.box(x, 16, 9, x, 16, 11, () => (x % 6 === 0 ? 0x7c3a2c : 0x94503a));
  for (let i = 0; i < 9; i++) { const x = 5 + i * 4.8, l = 17 + ((i * 5) % 4) * 1.6, top = 6 + l, at = (t: number): V => [Math.round(x), Math.round(15 - (t / l) * 8.4), Math.round(6 + t)]; if (i === 6) { priceTag(m, Math.round(x), 16, 8, 6); continue; } // 一本だけ、台が空いている
    for (let t = 0; t < l; t += 0.5) { const [px, py, pz] = at(t); m.put(px, py, pz, i % 3 ? (t % 5 < 1 ? 0x7a4c36 : 0xa4b0bd) : 0x7e858c); m.put(px + 1, py, pz, i % 3 ? 0xd4dde6 : hh(px, 0, pz) < 0.4 ? 0x8a573c : 0x979da3); } const h = at(l); for (let u = -2; u <= 3; u++) m.put(h[0] + u, h[1], h[2], i % 2 ? 0x9a7440 : 0x4a4f58); for (let k = 1; k < 5; k++) { m.put(h[0], h[1], h[2] + k, k === 4 ? (i % 2 ? 0xb48a4c : 0x5a606a) : 0x4a3426); m.put(h[0] + 1, h[1], h[2] + k, k === 4 ? (i % 2 ? 0xb48a4c : 0x5a606a) : 0x3c2a1f); } priceTag(m, h[0] + (i % 2 ? 2 : -2), h[1] + 1, Math.round(top) - 1, (i * 3) % 5 + 1); }
  return m;
}
/** 塚を支える土の柱。上の野から突き刺さった剣が、天井ごと貫いている。 */
function earthpier(down: boolean): VoxelModel {
  const m = new VoxelModel(down ? 40 : 28, down ? 34 : 28, down ? 30 : 38), c = 13.5;
  if (down) { for (let x = 0; x < 40; x++) for (let y = 0; y < 34; y++) { const h = 7.5 * (1 - Math.hypot((x - 17) / 19, (y - 17) / 15)) + hh(x >> 1, y >> 1, 0, 5) * 2 - 0.6; for (let z = 0; z < h; z++) m.put(x, y, z, clayC(x, y, z)); } for (let i = 0; i < 9; i++) planted(m, 8 + (i * 7) % 24, 7 + (i * 5) % 20, 5 + (i % 3), 12, 2, i, Math.cos(i * 2.1) * 3, Math.sin(i * 2.1) * 1.6, i % 3 === 0); return m; }
  for (let z = 0; z < 36; z++) { const k = z / 35, r = 6.2 + Math.abs(k - 0.46) ** 1.7 * 15; for (let x = 0; x < 28; x++) for (let y = 0; y < 28; y++) { const d = Math.hypot(x - c, y - c) + hh(x >> 1, y >> 1, z >> 1, 6) * 1.6 + Math.sin(Math.atan2(y - c, x - c) * 5 + z * 0.3) * 0.6; if (d < r && !(z > 32 && hh(x >> 1, y >> 1, 0, 2) < (z - 32) * 0.3)) m.put(x, y, z, hh(x >> 1, y >> 1, z >> 1, 9) < 0.06 ? boneC(x, y, z) : clayC(x, y, z)); } }
  for (let i = 0; i < 5; i++) { const q = i * 1.3; for (let z = 34; z > 14 + i * 3; z--) m.put(Math.round(c + Math.cos(q + z * 0.05) * (6.4 + Math.abs(z / 35 - 0.46) ** 1.7 * 15)), Math.round(c + Math.sin(q + z * 0.05) * (6.4 + Math.abs(z / 35 - 0.46) ** 1.7 * 15)), z, 0x7a6248); }
  for (let i = 0; i < 4; i++) { const q = i * 1.7 + 0.4, z0 = 33 - i * 4, r = 5, len = 13 + (i % 3) * 3, a: V = [c + Math.cos(q) * r, c + Math.sin(q) * r, z0], b: V = [c + Math.cos(q) * 12.4, c + Math.sin(q) * 12.4, Math.max(1, z0 - len)]; m.beam(a, b, 0.95, (x, y, z) => (hh(x >> 1, y >> 1, z >> 1, i) < 0.16 ? 0x7a4c36 : i % 3 ? 0x9aa5b1 : 0x6f767e)); } return m;
}
/** 子どもの掘った穴。板で支えた口は、大人の肩の幅の半分。掘り出した土と、籠と、置いたままの小さな灯。 */
function dighole(): VoxelModel {
  const m = new VoxelModel(62, 46, 54); for (let x = 0; x < 62; x++) for (let y = 0; y < 34; y++) { const e = Math.hypot((x - 30) / 30, (y - 17) / (y > 17 ? 16 : 17)), h = 29 * Math.max(0, 1 - e ** 1.7) + hh(x >> 1, y >> 1, 0, 7) * 2.4 - 1; for (let z = 0; z < h; z++) { const tun = Math.hypot((x - 30) / 5, (z - 5) / 7) < 1 && y > 12; if (!tun) m.put(x, y, z, clayC(x, y, z)); else if (y < 15) m.put(x, y, z, VOID); } }
  for (const x of [23, 36]) m.box(x, 30, 0, x + 1, 33, 13, timberC); m.box(21, 30, 13, 39, 33, 15, timberC); for (let y = 15; y < 30; y++) for (const x of [25, 35]) for (let z = 0; z < 10; z++) m.put(x, y, z, clayC(x, y, z)); for (let i = 0; i < 4; i++) m.put(28 + i, 35 + i, 0, 0x6a5a48);
  for (let i = 0; i < 9; i++) { const q = -2.6 + i * 0.34, x = 30 + Math.cos(q) * (12 + i % 3 * 5), y = 16 + Math.sin(q) * 8, z = 29 * Math.max(0, 1 - Math.hypot((x - 30) / 30, (y - 17) / 17) ** 1.7); planted(m, x, y, Math.max(1, z - 2), 11, 2, i, Math.cos(q) * 3, 0.6, i % 2 === 0); }
  m.cyl(46, 38, 0, 4, 3.6, (x, y, z) => (z === 4 ? clayC(x, y, z) : (x + y + z) % 2 ? 0x8a7044 : 0x6e5836)); m.beam([14, 40, 1], [8, 31, 14], 0.6, oakC); m.box(12, 39, 0, 16, 42, 1, ironC); m.box(19, 37, 0, 20, 38, 2, () => 0xcabf9c); m.put(19, 37, 3, 0xffc860); m.light(19, 37, 4, 40); return m;
}
/** 子どもの寝床。敷いた外套と、薬の空き瓶と、五十九枚まで積んだ銅貨。 */
function nest(): VoxelModel {
  const m = new VoxelModel(40, 30, 14); for (let x = 0; x < 26; x++) for (let y = 2; y < 27; y++) { const d = Math.hypot((x - 12.5) / 12.5, (y - 14) / 12); if (d < 1) for (let z = 0; z < 2 + (d > 0.7 ? 3 - Math.abs(d - 0.85) * 14 : 0); z++) m.put(x, y, z, pick(C.thatch, x, y, z)); } for (let x = 5; x < 21; x++) for (let y = 7; y < 22; y++) if (Math.hypot((x - 13) / 8, (y - 14) / 8) < 1) m.put(x, y, 2 + ((x + y) % 5 === 0 ? 1 : 0), jit(x % 7 === 0 ? 0x39424a : 0x4d5a63, x, y, 0, 0.12));
  m.ell(9, 10, 4, 2, 1.4, 2.4, (x, y, z) => pick(C.thatch, x, y, z)); m.ell(9, 10, 7, 1.4, 1.4, 1.4, (x, y, z) => pick(C.thatch, x, y, z)); m.box(8, 10, 5, 10, 11, 5, () => 0x8a3a30); // 藁の人形
  m.box(26, 6, 0, 38, 18, 2, stoneC(71)); for (let i = 0; i < 6; i++) { const x = 28 + (i % 3) * 4, y = 9 + Math.floor(i / 3) * 5, h = i === 5 ? 4 : 5; for (let k = 0; k < h; k++) m.box(x, y, 3 + k, x + 1, y + 1, 3 + k, () => (k % 2 ? 0xb4743c : 0x8c5830)); } for (let i = 0; i < 6; i++) { const x = 27 + i * 2, y = 21 + (i % 2) * 2; m.box(x, y, 0, x, y, 2 + (i % 2), () => (i % 3 ? 0x5c7a68 : 0x6e8494)); m.put(x, y, 3 + (i % 2), 0x5a4634); } m.beam([28, 26, 0], [32, 27, 0], 0.5, () => 0x5c7a68); return m;
}

// ───────────────────────── 橋脚の人柱（崩れた大橋の橋脚の内）
const wetC = (s: number): Col => stoneC(s, { moss: 0.6 });
/** 切石の一つ。角の面だけ明るい。 */
const block = (m: VoxelModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, i: number): void => { const c = pick([0x8a867b, 0x7b7871, 0x979080, 0x74746f], i, 1, 2); m.box(x0, y0, z0, x1, y1, z1, (x, y, z) => { const e = (x === x0 || x === x1 ? 1 : 0) + (y === y0 || y === y1 ? 1 : 0) + (z === z1 ? 1 : 0); return jit(shade(hh(x >> 1, y >> 1, z >> 1, i) < 0.1 ? 0x56634a : c, e > 1 ? 1.14 : z === z0 ? 0.76 : 1), x, y, z, 0.08); }); };
/** 天井の石を受ける支保工。二本の柱と筋交いの上に、落ちかけの石が載る。 */
function shoring(down: boolean): VoxelModel {
  const m = new VoxelModel(down ? 42 : 30, down ? 34 : 24, down ? 15 : 44);
  if (down) { block(m, 8, 9, 0, 21, 19, 8, 1); block(m, 23, 4, 0, 34, 13, 6, 2); block(m, 12, 22, 0, 22, 30, 5, 3); block(m, 25, 18, 0, 32, 25, 4, 4); block(m, 13, 11, 9, 21, 18, 13, 5); m.beam([1, 6, 1], [38, 27, 2], 1.4, timberC); m.beam([30, 1, 1], [5, 28, 3], 1.3, timberC); m.beam([22, 15, 7], [39, 14, 1], 1.1, timberC); return m; }
  m.box(1, 6, 0, 28, 17, 1, timberC); for (const x of [4, 24]) { m.box(x, 9, 2, x + 2, 13, 29, timberC); m.box(x - 1, 8, 10, x + 3, 14, 11, ironC); m.beam([x + 1, 4, 2], [x + 1, 10, 14], 0.9, timberC); m.beam([x + 1, 19, 2], [x + 1, 13, 14], 0.9, timberC); } m.beam([6, 11, 5], [23, 11, 25], 1.1, timberC); m.beam([23, 11, 5], [6, 11, 25], 1.1, timberC); m.box(0, 7, 30, 29, 15, 32, timberC); block(m, 1, 5, 33, 13, 17, 40, 6); block(m, 15, 4, 33, 28, 16, 38, 7); block(m, 8, 7, 41, 19, 15, 43, 8); for (const [x, y] of [[9, 8], [19, 13]]) m.box(x, y, 33, x + 2, y + 1, 33, () => 0x8a6a48); return m;
}
/** 積みかけの切石。人の胸より高く、水が来ても上は乾いている。 */
function ashlars(down: boolean): VoxelModel {
  const m = new VoxelModel(36, 30, down ? 9 : 24);
  if (down) { block(m, 2, 6, 0, 13, 15, 4, 1); block(m, 17, 3, 0, 27, 11, 5, 2); block(m, 9, 18, 0, 20, 27, 4, 3); block(m, 23, 15, 0, 34, 23, 5, 4); block(m, 14, 9, 4, 22, 16, 8, 5); rubble(m, 28, 26, 4, 3, 3, 81, wetC(81)); return m; }
  let i = 0; for (const [z, n] of [[0, 3], [7, 3], [14, 2]] as const) for (let x = 0; x < n; x++) for (let y = 0; y < 2; y++) { if (z === 14 && x === 1 && y === 0) continue; const ox = 2 + x * 11 + (z === 7 ? 1 : z === 14 ? 5 : 0), oy = 3 + y * 12 + (z === 7 ? -1 : 1); block(m, ox, oy, z, ox + 9 + (i % 2), oy + 10, z + 6, i++); } for (let x = 7; x < 17; x++) m.put(x, 13, 21, 0x6a5a48); m.beam([20, 6, 14], [31, 9, 20], 0.7, ironC); m.beam([8, 22, 21], [15, 20, 21], 0.6, timberC); m.box(15, 19, 21, 18, 21, 22, ironC); return m;
}
/** 踏み車の起重機。中を人が歩いて石を吊り上げた。吊られた石は、まだ宙にある。 */
function treadcrane(): VoxelModel {
  const m = new VoxelModel(66, 40, 58), cx = 17, cz = 19; m.box(2, 6, 0, 34, 9, 2, timberC); m.box(2, 27, 0, 34, 30, 2, timberC); m.box(4, 6, 0, 7, 30, 2, timberC); m.box(29, 6, 0, 32, 30, 2, timberC); for (const y of [7, 28]) { m.beam([5, y, 2], [17, y, 24], 1.2, timberC); m.beam([30, y, 2], [17, y, 24], 1.2, timberC); }
  for (let x = 0; x < 36; x++) for (let z = 1; z < 38; z++) { const d = Math.hypot(x - cx, z - cz), q = Math.atan2(z - cz, x - cx); if (d > 17.4) continue; const rim = d > 15.2, spoke = Math.abs(Math.sin(q * 3)) * d < 2.6; for (let y = 10; y < 26; y++) if (rim ? Math.sin(q * 26) > -0.5 || y < 12 || y > 23 : (y === 10 || y === 25) && spoke) m.put(x, y, z, rim && d < 16.3 && hh(x, y, z) < 0.2 ? 0x7a6248 : oakC(rim ? Math.floor(q * 12) : x, y, z)); } m.beam([cx, 5, cz], [cx, 31, cz], 1.6, timberC);
  m.box(33, 16, 0, 37, 20, 40, timberC); m.beam([35, 18, 3], [22, 18, 0], 1.1, timberC); m.beam([35, 18, 34], [56, 18, 54], 1.6, timberC); m.beam([35, 18, 20], [48, 18, 46], 1.1, timberC); m.cyl(56, 18, 52, 54, 2.6, ironC); rope(m, [cx, 18, cz + 2], [36, 18, 42], 0.5); rope(m, [36, 18, 42], [56, 18, 55], 0.5); rope(m, [56, 18, 51], [56, 18, 27], 0.9); for (const y of [13, 23]) m.beam([56, 18, 30], [56, y, 25], 0.6, ironC); block(m, 49, 11, 15, 63, 25, 24, 9); return m;
}
/** 水門。落とし板の隙間から、いまも川が漏れる。 */
function sluice(): VoxelModel {
  const m = new VoxelModel(64, 30, 46); for (const x of [0, 52]) m.box(x, 0, 0, x + 11, 15, 34, wetC(83)); m.box(0, 0, 32, 63, 15, 38, wetC(84)); m.box(11, 0, 0, 52, 2, 32, wetC(85)); for (let x = 12; x < 52; x++) for (let z = 4; z < 32; z++) for (let y = 8; y < 11; y++) m.put(x, y, z, z % 9 === 4 ? ironC(x, y, z) : z < 8 && x % 7 < 4 ? 0x24383f : oakC(x, y, z >> 2)); for (const x of [18, 44]) m.box(x, 11, 4, x + 1, 12, 34, ironC);
  for (const x of [24, 38]) m.box(x, 5, 39, x + 2, 9, 45, timberC); m.beam([20, 7, 43], [45, 7, 43], 1.8, timberC); for (let i = 0; i < 4; i++) m.beam([20, 7, 43], [20, 7 + Math.cos(i * 1.57) * 5, 43 + Math.sin(i * 1.57) * 5 > 45 ? 45 : 43 + Math.sin(i * 1.57) * 5], 0.6, timberC); for (const x of [28, 35]) for (let z = 33; z < 44; z++) m.put(x, 11, z, chainC(x, 0, z));
  for (const x of [15, 22, 29, 36, 43]) for (let z = 0; z < 8; z++) for (let u = 0; u < 3; u++) m.put(x + u, 12 + Math.floor((8 - z) * 0.5), z, hh(x, u, z) < 0.4 ? 0xc6dadc : 0x6a929c); for (let x = 8; x < 56; x++) for (let y = 13; y < 30; y++) if (Math.hypot((x - 32) / 24, (y - 14) / 15) < 1 - hh(x >> 1, y >> 1, 0, 3) * 0.12) m.put(x, y, 0, hh(x >> 1, y, 0, 6) < 0.12 ? 0xb8ced2 : hh(x >> 2, y >> 1, 0) < 0.5 ? 0x33525c : 0x2a444d); return m;
}
/** 人を積んだ壁。立った人の形に抜けている。まわりは、数を刻んだ線で埋まる。 */
function wallniche(): VoxelModel {
  const m = new VoxelModel(70, 24, 50), man = (x: number, z: number): boolean => { const u = Math.abs(x - 35); return (z > 4 && z < 19 && u > 0.6 && u < 5.4) || (z >= 18 && z < 33 && u < 7.4) || (z >= 20 && z < 33 && u < 9.6) || Math.hypot(u / 4.6, (z - 37.4) / 5.2) < 1 || (z >= 31 && z < 35 && u < 6); };
  const top = (x: number): number => 48 - Math.floor(Math.abs(x - 35) * 0.28) - (hh(Math.floor(x / 6), 3, 0, 4) < 0.5 && Math.abs(x - 35) > 11 ? 6 : 0) - (Math.abs(x - 35) > 26 ? 8 : 0);
  for (let x = 0; x < 70; x++) for (let z = 0; z < 49; z++) { if (z > top(x)) continue; const hole = man(x, z); for (let y = 0; y < 14; y++) { if (hole && y > 4) continue; m.put(x, y, z, hole ? jit(0x15171a, x, y, z, 0.3) : man(x - 1, z) || man(x + 1, z) || man(x, z - 1) || man(x, z + 1) ? shade(wetC(86)(x, y, z), 0.7) : y === 13 ? masonry(x, z, 86, x, y, { moss: z < 12 ? 0.8 : 0.2 }) : wetC(86)(x, y, z)); } }
  // 五本ずつ束ねた刻み。左右の石に、数えきれないほど。
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) { const x = 1 + c * 10, z = 9 + r * 5; if (Math.abs(x + 3 - 35) < 14 || hh(c, r, 0, 5) < 0.1 || z + 4 > Math.min(top(x), top(x + 6))) continue; for (let k = 0; k < 4; k++) for (let h = 0; h < 3; h++) m.put(x + k * 2, 13, z + h, 0xb0a994); for (let k = 0; k < 7; k += 1) m.put(x + k, 13, z + (k >> 1) - (k > 5 ? 1 : 0), 0xc8c0a8); }
  block(m, 22, 15, 0, 31, 21, 4, 1); block(m, 40, 16, 0, 48, 22, 5, 2); m.box(33, 15, 0, 37, 18, 1, () => 0x883c2d); for (const [x, z] of [[24, 30], [47, 22]] as const) m.beam([x, 14, z], [x + (x < 35 ? 5 : -5), 15, z + 1], 0.7, rustC); for (const [x, y] of [[14, 18], [55, 17]] as const) { m.box(x, y, 0, x + 1, y + 1, 3, () => 0xcabf9c); m.put(x, y, 4, 0xffc860); m.light(x, y, 5, 46); } return m;
}

const F = FIELDHOLD;
const MAKE: Readonly<Record<number, () => VoxelModel>> = {
  [F.GATEHOUSE]: gatehouse, [F.GATEPOST]: () => gatepost(false), [F.GATEPOST_DOWN]: () => gatepost(true), [F.GRILLE]: () => grille(false), [F.GRILLE_DOWN]: () => grille(true), [F.WINDLASS]: () => windlass(false), [F.WINDLASS_DOWN]: () => windlass(true), [F.BEACON]: beacon,
  [F.BLADEWALL]: () => bladewall(false), [F.BLADEWALL_DOWN]: () => bladewall(true), [F.STANDARD]: standard, [F.HELMCAIRN]: helmcairn, [F.OPENBARROW]: openbarrow, [F.SWORDTUFT]: swordtuft,
  [F.PARAPET]: () => parapet(false), [F.PARAPET_DOWN]: () => parapet(true), [F.KEGS]: () => kegs(false), [F.KEGS_BLOWN]: () => kegs(true), [F.BRIDGEGATE]: bridgegate, [F.DECK]: deck,
  [F.CHAINPOST]: () => chainpost(false), [F.CHAINPOST_DOWN]: () => chainpost(true), [F.CAGE]: () => cage(false), [F.CAGE_DOWN]: () => cage(true), [F.CELLBLOCK]: cellblock, [F.KEYBOARD]: keyboard, [F.WARDERDESK]: warderdesk,
  [F.WINDER]: () => winder(false), [F.WINDER_DOWN]: () => winder(true), [F.LOAD]: () => load(false), [F.LOAD_DOWN]: () => load(true), [F.ROPEWHEEL]: ropewheel, [F.HEMPBALES]: hempbales, [F.HANKRACK]: hankrack, [F.MEASURES]: measures,
  [F.SWORDRACK]: () => swordrack(false), [F.SWORDRACK_DOWN]: () => swordrack(true), [F.EARTHPIER]: () => earthpier(false), [F.EARTHPIER_DOWN]: () => earthpier(true), [F.DIGHOLE]: dighole, [F.NEST]: nest,
  [F.SHORING]: () => shoring(false), [F.SHORING_DOWN]: () => shoring(true), [F.ASHLARS]: () => ashlars(false), [F.ASHLARS_DOWN]: () => ashlars(true), [F.TREADCRANE]: treadcrane, [F.SLUICE]: sluice, [F.WALLNICHE]: wallniche,
};
export function fieldhold(v: number): VoxelModel { const f = MAKE[v]; if (!f) throw new Error(`fieldhold:${v} の形がない`); return f(); }
