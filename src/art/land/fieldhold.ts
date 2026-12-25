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

const F = FIELDHOLD;
const MAKE: Readonly<Record<number, () => VoxelModel>> = {
  [F.GATEHOUSE]: gatehouse, [F.GATEPOST]: () => gatepost(false), [F.GATEPOST_DOWN]: () => gatepost(true), [F.GRILLE]: () => grille(false), [F.GRILLE_DOWN]: () => grille(true), [F.WINDLASS]: () => windlass(false), [F.WINDLASS_DOWN]: () => windlass(true), [F.BEACON]: beacon,
  [F.BLADEWALL]: () => bladewall(false), [F.BLADEWALL_DOWN]: () => bladewall(true), [F.STANDARD]: standard, [F.HELMCAIRN]: helmcairn, [F.OPENBARROW]: openbarrow, [F.SWORDTUFT]: swordtuft,
};
export function fieldhold(v: number): VoxelModel { const f = MAKE[v]; if (!f) throw new Error(`fieldhold:${v} の形がない`); return f(); }
