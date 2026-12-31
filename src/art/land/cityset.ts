// 聖都の小物。形は番号（world/land/cityset.ts）ごとに一つ。
// 歩いて越えられる物（包まれた者の列・固まった蝋）は 3 マスまで、道を塞ぐ物はそれより高く作る。
import { VoxelModel, shade } from '../../render/voxel';
import { C, hh, jit, mix } from '../models';
import { warder } from '../stack/survivors/city';
import { CITYSET as S, LINEN_START, LINEN_FRAMES, WICKET_FRAMES, WICKET_SCALE } from '../../world/land/cityset';
import { VOID, candle, cloth, gilt, iron, linen, litter, oak, paper, sheet, skull, slab, stone, tag, wax } from './citykit';

type Col = (x: number, y: number, z: number) => number;
const WINE = 0x4a1f2a, BLACK = 0x26242a, BLUE = 0x33475a, OCHRE = 0x6b5a3e, HAIR: Col = (x, y, z) => jit(C.rope, x, y, z, 0.12);
const brick: Col = (x, y, z) => jit(z % 3 === 0 || (x + y + Math.floor(z / 3) * 3) % 5 === 0 ? 0x4a3a30 : mix(0x6e4433, 0x5a3a2e, hh((x + y) / 5, 0, z / 3, 4)), x, y, z, 0.07);
/** 輪（鐘の縁・桶の箍・車輪）。立てた輪は axis で向きを選ぶ。 */
function hoop(m: VoxelModel, cx: number, cy: number, cz: number, r: number, axis: 'x' | 'y' | 'z', col: Col | number): void { for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.283, u = Math.cos(a) * r, v = Math.sin(a) * r, x = axis === 'x' ? cx : cx + u, y = axis === 'z' ? cy + v : axis === 'x' ? cy + u : cy, z = axis === 'z' ? cz : cz + v; m.put(x, y, z, typeof col === 'number' ? jit(col, x, y, z, 0.06) : col(x, y, z)); } }
/** 棺：頭が広く足が細い六角の箱。x に沿って寝かせる。 */
function coffin(m: VoxelModel, x0: number, y0: number, z0: number, s: number, pal: readonly number[] = C.wood, open = false): void {
  const w = oak(s, pal); for (let x = 0; x < 22; x++) { const h = x < 6 ? 2.4 + x * 0.35 : 4.4 - (x - 6) * 0.16; for (let y = -4; y <= 4; y++) for (let z = 0; z < 5; z++) { if (Math.abs(y) > h) continue; const edge = Math.abs(y) > h - 1 || x === 0 || x === 21; if (open && z > 0 && !edge) { if (z === 1) m.put(x0 + x, y0 + y, z0 + z, linen(x, y, z)); continue; } m.put(x0 + x, y0 + y, z0 + z, z === 4 && !open ? (edge ? shade(w(x, y, z), 0.75) : (y === 0 && x > 3 && x < 17) || (x === 6 && Math.abs(y) < 3) ? 0xa39b86 : w(x, y, z)) : z === 3 ? shade(w(x, y, z), 0.7) : w(x, y, z)); } }
}

/** 巡礼の献灯台：三段に狭まる鉄の棚。蝋が垂れて棚から棚へ繋がり、まだ二本だけ点いている。 */
function votives(): VoxelModel {
  const m = new VoxelModel(26, 16, 26); for (const x of [2, 23]) { m.beam([x, 13, 0], [x, 4, 22], 0.6, iron); m.beam([x, 2, 0], [x, 4, 22], 0.6, iron); }
  for (let t = 0; t < 3; t++) { const y0 = 9 - t * 3, z = 7 + t * 6; m.box(1, y0, z, 24, y0 + 4, z, iron); m.box(1, y0 + 4, z + 1, 24, y0 + 4, z + 1, iron); for (let x = 2; x < 24; x++) for (const y of [y0 + 1, y0 + 3]) if (hh(x, y, z, 3) < 0.38) candle(m, x, y, z + 1, 1 + Math.floor(hh(x, y, z, 4) * 5), (t === 2 && x === 9) || (t === 1 && x === 17)); for (let x = 1; x < 25; x++) if (hh(x, t, 0, 7) < 0.4) for (let i = 0; i < 2 + hh(x, t, 1, 7) * 5; i++) m.put(x, y0 + 5, z + 1 - i, wax(x, y0, z - i)); }
  candle(m, 17, 7, 14, 3, true); candle(m, 9, 4, 20, 4, true); m.box(9, 3, 23, 15, 3, 23, iron); m.box(12, 3, 21, 12, 3, 25, gilt); m.box(10, 3, 24, 14, 3, 24, gilt); litter(m, 13, 13, 11, 2, 14, 2, wax, 1); return m;
}
/** 行列の輿：四本柱の天蓋。担ぎ手が一方を落とし、傾いたまま置き去り。中の台は空。 */
function litterBier(): VoxelModel {
  const m = new VoxelModel(38, 20, 34), w = oak(3, C.timber), tilt = (x: number): number => Math.round((x - 4) * 0.16);
  for (const y of [5, 14]) for (let x = 0; x < 38; x++) m.box(x, y, 3 + tilt(x), x, y + 1, 4 + tilt(x), w); for (let x = 7; x < 31; x++) { const t = tilt(x); m.box(x, 4, 5 + t, x, 16, 6 + t, x % 4 ? gilt : w); m.box(x, 6, 7 + t, x, 14, 7 + t, cloth(WINE)); for (const y of [4, 16]) for (let i = 0; i < 3 + hh(x, y, 0, 3) * 3; i++) m.put(x, y, 4 + t - i, cloth(WINE)(x, y, i)); }
  for (const x of [8, 29]) for (const y of [5, 15]) for (let z = 7; z < 23; z++) m.put(x + (z > 20 ? 0 : 0), y, z + tilt(x), z % 5 === 0 ? gilt(x, y, z) : w(x, y, z));
  for (let x = 6; x < 32; x++) { const t = tilt(x); for (let y = 3; y < 18; y++) { const h = 23 + Math.round(6 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 18.5) / 13, 2) - Math.pow((y - 10) / 8.5, 2)))); if (hh(x >> 1, y >> 1, 0, 9) < 0.12) continue; m.box(x, y, h - 1 + t, x, y, h + t, (X, Y, Z) => (y % 5 === 0 ? gilt(X, Y, Z) : cloth(WINE)(X, Y, Z))); } for (const y of [3, 17]) for (let i = 0; i < 3; i++) if ((x + i) % 3) m.put(x, y, 22 + t - i, cloth(WINE)(x, y, i)); }
  m.box(18, 10, 31, 19, 10, 33, gilt); for (let z = 0; z < 6; z++) { m.put(35, 5, z, w(35, 5, z)); m.put(35, 15, z, w(35, 15, z)); } litter(m, 6, 12, 5, 6, 8, 4, cloth(WINE), 0); return m;
}
/** 聖句の石板：書物の形に彫った二枚の板。片方の頁だけ、句が削り取られている。 */
function psalm(): VoxelModel {
  const m = new VoxelModel(28, 14, 32), s = slab(21, 1.05); m.box(2, 2, 0, 25, 12, 2, stone(21, true)); m.box(5, 3, 3, 22, 10, 5, stone(22));
  for (let x = 2; x < 26; x++) { const u = Math.abs(x - 13.5), y0 = 4 + Math.round(u * 0.28), top = 29 - (u < 1 ? 2 : 0) - (u > 9 ? Math.round((u - 9) * 0.8) : 0); for (let z = 6; z <= top; z++) { if (x > 20 && z > 24 + (24 - x) * 1.4) continue; m.box(x, y0, z, x, y0 + 3, z, s); const page = u > 2 && u < 11 && z > 9 && z < 26, line = z % 3 === 1; if (page && line && x < 13 && hh(x, 0, z, 2) < 0.82) m.put(x, y0 + 3, z, 0x4b463d); if (page && x > 14 && hh(x >> 1, 0, z >> 1, 6) < 0.6) m.put(x, y0 + 3, z, shade(C.paleDark[0], 0.62)); } }
  m.box(6, 9, 26, 9, 9, 27, gilt); candle(m, 5, 12, 3, 3); candle(m, 21, 12, 3, 2); litter(m, 19, 12, 7, 1.5, 9, 5, slab(23), 1); return m;
}
/** 葬列の旗：石の重しに挿した長い竿。黒い幡は裾が裂け、砂時計の印だけが白い。 */
function banner(): VoxelModel {
  const m = new VoxelModel(20, 10, 50); m.cyl(9.5, 4.5, 0, 3, 4.3, stone(2, true)); m.cyl(9.5, 4.5, 4, 5, 3, slab(2)); m.box(9, 4, 5, 10, 5, 47, oak(6, C.timber)); m.box(2, 4, 44, 17, 4, 44, oak(7)); m.box(9, 4, 48, 10, 5, 49, gilt); for (const x of [2, 17]) m.box(x, 4, 43, x, 5, 45, gilt);
  for (let x = 3; x < 17; x++) { const end = 13 + Math.abs(x - 9.5) * 1.1 + hh(x, 0, 0, 5) * 6; for (let z = 43; z > end; z--) { const y = 6 + Math.round(Math.sin(z * 0.2 + x * 0.35) * 0.9), u = Math.abs(x - 9.5), v = z - 31, mark = Math.abs(v) < 7 && u < 0.8 + Math.abs(v) * 0.62 && (Math.abs(v) > 5 || u > Math.abs(v) * 0.62 - 0.9 || v < -2); if (hh(x, 1, z >> 1, 8) < 0.03) continue; m.put(x, y, z, x === 3 || x === 16 ? gilt(x, y, z) : mark ? jit(0xb3ab98, x, y, z, 0.06) : cloth(BLACK)(x, y, z)); } } return m;
}
/** 割れた聖人像の台座：足だけが立ち、胴は脇に落ちて、手は前へ伸びたまま。 */
function feet(): VoxelModel {
  const m = new VoxelModel(34, 22, 28), s = slab(33, 1.08); m.box(3, 3, 0, 17, 17, 2, stone(33, true)); m.box(5, 5, 3, 15, 15, 10, stone(34)); m.box(4, 4, 11, 16, 16, 12, s); m.box(7, 16, 5, 13, 16, 8, (x, _y, z) => (z % 2 && hh(x, 0, z, 2) < 0.7 ? 0x4b463d : slab(35)(x, 15, z)));
  for (const x of [8, 13]) { m.box(x - 1, 11, 13, x + 1, 16, 14, s); m.box(x - 1, 12, 15, x + 1, 13, 15, s); } for (let z = 13; z < 27; z++) m.box(5, 5, z, 15, 12, z, (x, y, q) => { const d = Math.hypot((x - 10) / 5.4, (y - 8) / 4); if (d > 1 || q > 18 + (x - 5) * 0.7 + hh(x, y, 0, 3) * 2.4) return 0; return (x + (y > 9 ? 0 : 1)) % 3 === 0 ? shade(s(x, y, q), 0.74) : s(x, y, q); });
  for (let i = 0; i < 13; i++) m.ell(20 + i, 12 - i * 0.3, 2.6, 1.4, 3.7 - i * 0.1, 3 - i * 0.05, (x, y, z) => ((y + (z >> 1)) % 4 === 0 ? shade(s(x, y, z), 0.82) : s(x, y, z))); m.ell(27, 18, 2, 2.3, 2.1, 2.2, s); m.put(26, 20, 2, VOID); m.put(28, 20, 2, VOID); m.beam([23, 8, 3], [19, 3, 8], 1, s); m.box(18, 2, 8, 19, 3, 10, s); litter(m, 24, 14, 8, 6, 14, 8, slab(37), 2); candle(m, 5, 18, 0, 3); candle(m, 14, 19, 0, 2); return m;
}
/** 水盤：八角の石の鉢。水は涸れ、底に沈めた願いの銅貨だけが残る。 */
function basin(): VoxelModel {
  const m = new VoxelModel(20, 20, 17), oct = (x: number, y: number, r: number): boolean => { const u = Math.abs(x - 9.5), v = Math.abs(y - 9.5); return Math.max(u, v, (u + v) * 0.72) <= r; }; const lay = (z: number, r: number, c: Col, inner = -1): void => { for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) if (oct(x, y, r) && !(inner > 0 && oct(x, y, inner))) m.put(x, y, z, c(x, y, z)); };
  lay(0, 8.6, stone(4, true)); lay(1, 7.4, stone(4, true)); for (let z = 2; z < 8; z++) lay(z, 3.4 + (z === 2 || z === 7 ? 1 : 0), slab(41)); lay(8, 6, slab(42)); lay(9, 7.5, slab(42)); for (let z = 10; z < 14; z++) lay(z, 8.6, (x, y, q) => ((x + y) % 5 === 0 && q > 10 && q < 13 ? shade(slab(42)(x, y, q), 0.7) : slab(42)(x, y, q)), 6.6); lay(14, 9, slab(43, 1.08), 6.6); lay(10, 6.6, (x, y, z) => (hh(x, y, 0, 6) < 0.26 ? jit(0x8a6a34, x, y, z, 0.12) : jit(0x4a4d42, x, y, z, 0.08)));
  for (let z = 8; z < 15; z++) { m.put(18 - (z < 10 ? 2 : 0), 10, z, VOID); } m.box(3, 16, 15, 6, 17, 15, cloth(BLUE)); for (let z = 9; z < 15; z++) m.put(4, 18, z, cloth(BLUE)(4, 18, z)); candle(m, 15, 4, 15, 2); return m;
}
/** 香炉の台：三本脚から鎖で吊った大きな振り香炉。金の透かしに、冷えた灰。 */
function censer(): VoxelModel {
  const m = new VoxelModel(22, 22, 36); for (let i = 0; i < 3; i++) { const a = 0.52 + i * 2.094; m.beam([10.5 + Math.cos(a) * 9.5, 10.5 + Math.sin(a) * 9.5, 0], [10.5, 10.5, 33], 0.75, iron); } m.cyl(10.5, 10.5, 32, 34, 2, iron); m.box(10, 10, 35, 11, 11, 35, gilt);
  for (let i = 0; i < 3; i++) { const a = 1.57 + i * 2.094; for (let z = 17; z < 32; z++) { const k = (32 - z) / 15; if (z % 2) m.put(10.5 + Math.cos(a) * k * 3.6, 10.5 + Math.sin(a) * k * 3.6, z, gilt(z, i, 0)); } } m.ell(10.5, 10.5, 13, 5, 5, 4.4, (x, y, z) => (z > 13 && (x + y + z) % 3 === 0 ? VOID : gilt(x, y, z))); m.cyl(10.5, 10.5, 13, 13, 5.6, gilt); m.cyl(10.5, 10.5, 17, 19, 1.8, gilt); m.cyl(10.5, 10.5, 8, 8, 2.4, gilt); litter(m, 10, 11, 6, 6, 22, 9, (x, y, z) => jit(C.ash[0], x, y, z, 0.1), 1); return m;
}
/** 懺悔の箱：三つに分かれた背の高い木の箱。真ん中の戸は板で打ち付けられ、片方の幕から誰かの靴が覗く。 */
function confess(): VoxelModel {
  const m = new VoxelModel(34, 17, 38), w = oak(8, C.timber), l = oak(9, C.wood); m.box(1, 2, 0, 32, 14, 1, w); m.box(1, 2, 2, 32, 3, 29, w); for (const x of [1, 11, 22, 32]) m.box(x, 3, 2, x + (x === 1 ? 1 : 0), 13, 29, w); m.box(0, 1, 30, 33, 14, 31, l); for (let i = 0; i < 6; i++) m.box(10 + i * 1.1, 2, 32 + i, 23 - i * 1.1, 13, 32 + i, i > 4 ? gilt : w); m.box(16, 8, 36, 17, 8, 37, gilt);
  m.box(12, 12, 2, 21, 13, 27, (x, y, z) => (z > 15 && z < 25 ? ((x + z) % 3 === 0 || (x - z + 60) % 3 === 0 ? l(x, y, z) : VOID) : l(x, y, z))); for (const [z0, k] of [[8, 0.35], [20, -0.3]]) for (let x = 10; x < 24; x++) m.box(x, 14, z0 + (x - 10) * k, x, 14, z0 + 1 + (x - 10) * k, oak(12, C.woodGrey));
  for (let x = 3; x < 11; x++) for (let z = 3; z < 28; z++) m.put(x, 11 + (x % 3 === 0 ? 1 : 0), z, cloth(WINE)(x, 0, z)); for (let x = 23; x < 32; x++) for (let z = 27; z > 27 - (x < 27 ? 25 : 8 + hh(x, 0, 0, 2) * 4); z--) m.put(x, 11 + (x % 3 === 0 ? 1 : 0), z, cloth(WINE)(x, 0, z)); m.box(27, 4, 2, 31, 9, 8, l); m.box(28, 12, 2, 28, 15, 2, 0x2e2620); m.box(30, 12, 2, 30, 14, 2, 0x2e2620); sheet(m, 13, 14, 3, 4, 4, 3); return m;
}
/** 路上に固まった蝋：何夜もここで灯された跡。白い溜まりと、燃え残りと、枯れた花輪。低く、踏んで越えられる。 */
function waxfield(): VoxelModel {
  const m = new VoxelModel(30, 24, 4); for (let y = 0; y < 24; y++) for (let x = 0; x < 30; x++) { const d = Math.hypot((x - 14) / 14, (y - 12) / 11) + hh(x >> 2, y >> 2, 0, 4) * 0.4 - 0.2; if (d < 0.86) m.put(x, y, 0, d > 0.7 ? shade(wax(x, y, 0), 0.8) : wax(x, y, 0)); if (d < 0.36) m.put(x, y, 1, wax(x, y, 1)); }
  for (let i = 0; i < 26; i++) { const x = 3 + hh(i, 0, 0, 2) * 23, y = 3 + hh(i, 1, 0, 2) * 17; candle(m, Math.round(x), Math.round(y), 1, 1 + Math.floor(hh(i, 2, 0, 2) * 1.8), i === 7); } hoop(m, 21, 16, 1, 3.4, 'z', (x, y, z) => (hh(x, y, z, 3) < 0.3 ? jit(0x6e3230, x, y, z, 0.1) : jit(C.moss[1], x, y, z, 0.15))); hoop(m, 21, 16, 1, 2.6, 'z', (x, y, z) => jit(C.moss[2], x, y, z, 0.15)); return m;
}
/** くじの箱と札：車で引く回し箱。側に取っ手、口は開いたまま。引かれた札が台から石畳へ流れている。 */
function lotbox(): VoxelModel {
  const m = new VoxelModel(28, 24, 25), w = oak(14), t = oak(15, C.timber); for (const x of [4, 21]) { m.beam([x, 2, 0], [x, 8, 15], 0.7, t); m.beam([x, 14, 0], [x, 8, 15], 0.7, t); } m.box(4, 7, 5, 21, 9, 5, t);
  for (let x = 6; x < 20; x++) for (let y = 0; y < 17; y++) for (let z = 6; z < 25; z++) { const u = Math.abs(y - 8), v = Math.abs(z - 15), r = Math.max(u, v, (u + v) * 0.72); if (r > 7.4) continue; const end = x === 6 || x === 19; m.put(x, y, z, z > 20 && x > 9 && x < 16 && u < 3 ? VOID : r > 6.4 && (x === 8 || x === 17) ? iron(x, y, z) : r > 6.4 && (u + v) % 9 < 1 ? shade(w(x, y, z), 0.7) : end && r < 2 ? gilt(x, y, z) : w(x, y, z)); }
  m.box(20, 8, 15, 23, 8, 15, iron); m.box(23, 8, 11, 23, 8, 15, iron); m.box(23, 8, 11, 25, 8, 11, t); m.box(10, 14, 22, 15, 16, 22, w); for (let i = 0; i < 5; i++) tag(m, 9 + i * 2, 16, 20 - (i % 2) * 2, i !== 1); for (let i = 0; i < 26; i++) { const x = 5 + hh(i, 0, 0, 3) * 19, y = 15 + hh(i, 1, 0, 3) * 8; m.box(x, y, 0, x + 2, y, hh(i, 2, 0, 3) < 0.3 ? 1 : 0, (X, Y, Z) => (X === Math.round(x) + 1 && i % 4 === 0 ? 0x2a2622 : jit(0xb8a678, X, Y, Z, 0.08))); } return m;
}
/** 尋ね人の柱：頭の尖った丸い石柱に、紙が何層にも貼られている。下の古い紙は溶け、足元に小さな靴。 */
function seekers(): VoxelModel {
  const m = new VoxelModel(18, 18, 36); m.cyl(8.5, 8.5, 0, 2, 7.4, stone(5, true)); m.cyl(8.5, 8.5, 3, 25, 5.2, stone(6)); m.cyl(8.5, 8.5, 26, 27, 6.4, slab(6)); for (let i = 0; i < 7; i++) m.cyl(8.5, 8.5, 28 + i, 28 + i, 5.4 - i * 0.75, (x, y, z) => jit(C.slate[(x + y) & 3], x, y, z, 0.06));
  for (let a = 0; a < 80; a++) for (let z = 5; z < 24; z++) { const t = (a / 80) * 6.283, k = Math.floor(a / 9), row = Math.floor((z + (k % 3) * 2) / 7), q = (z + (k % 3) * 2) % 7, gone = hh(k, row, 0, 5); if (gone < 0.2 || q === 6 || a % 9 === 8) continue; const x = 8.5 + Math.cos(t) * 6.1, y = 8.5 + Math.sin(t) * 6.1; m.put(x, y, z, q % 2 && a % 9 > 0 && hh(a, 0, z, 2) < 0.6 ? 0x3a332c : shade(paper(k, row, 0), z < 9 ? 0.72 : 0.9 + gone * 0.25)); } m.box(5, 16, 0, 6, 17, 1, 0x4a3426); m.box(8, 16, 0, 9, 17, 1, 0x4a3426); candle(m, 12, 15, 3, 2); return m;
}
/** 名簿の棚：仕切りの棚に巻物が詰まり、下の段から溢れている。脇に書き手の高い机。 */
function ledgers(): VoxelModel {
  const m = new VoxelModel(34, 18, 32), w = oak(17, C.timber); m.box(1, 1, 0, 24, 2, 30, w); for (const x of [1, 9, 17, 24]) m.box(x, 2, 0, x, 7, 30, w); for (const z of [0, 7, 14, 21, 28]) m.box(1, 2, z, 24, 7, z, w); m.box(0, 1, 30, 25, 8, 31, w);
  for (let r = 0; r < 4; r++) for (let x = 2; x < 24; x++) for (let z = 1; z < 7; z++) { if (x === 9 || x === 17 || hh(Math.floor(x / 8), r, 0, 6) < 0.18 && z > 2) continue; const u = x % 3, v = z % 3; m.put(x, 7 - (hh(x >> 1, r, z >> 1, 2) < 0.4 ? 1 : 0), r * 7 + z, u === 1 && v === 1 ? 0x5a4c36 : u === 0 && v === 0 ? VOID : r === 2 && x > 9 && x < 17 ? cloth(WINE)(x, 0, z) : paper(x, r, z)); }
  m.box(27, 5, 0, 28, 13, 11, w); m.box(26, 3, 12, 32, 15, 12, w); for (let y = 4; y < 15; y++) m.box(27, y, 13, 32, y, 13 + (y < 6 ? 1 : 0), y % 2 && y > 5 ? 0x4a4236 : paper); for (let i = 0; i < 16; i++) { const x = 3 + hh(i, 0, 1, 3) * 20, y = 9 + hh(i, 1, 1, 3) * 7; m.box(x, y, 0, x + 4, y + 1, 1, paper); m.put(x, y, 1, 0x5a4c36); } candle(m, 31, 4, 14, 3); return m;
}
/** 門番の詰所：人ひとりの立ち小屋。縞に塗った板と、錆びた槍と、吊ったままの角灯。 */
function sentry(): VoxelModel {
  const m = new VoxelModel(20, 18, 44), w: Col = (x, y, z) => jit(Math.floor((z + x + y) / 5) % 2 ? shade(WINE, 1.35) : 0x8d8471, x, y, z, 0.07), t = oak(18, C.timber); m.box(2, 2, 0, 15, 14, 1, stone(7, true)); m.box(3, 3, 2, 14, 3, 29, t); for (const x of [3, 14]) m.box(x, 3, 2, x, 13, 29, w); m.box(3, 13, 25, 14, 13, 29, w); for (const x of [4, 13]) m.box(x, 13, 2, x, 13, 29, t); m.box(4, 4, 9, 13, 6, 10, t);
  for (let i = 0; i < 10; i++) m.box(1 + i * 0.75, 1 + i * 0.7, 30 + i, 16 - i * 0.75, 16 - i * 0.7, 30 + i, (x, y, z) => (hh(x >> 1, y >> 1, z, 3) < 0.05 ? 0 : jit(C.slate[(x + y + z) % 5], x, y, z, 0.06))); m.box(8, 8, 40, 9, 9, 43, iron); m.beam([17, 13, 0], [17, 6, 38], 0.5, oak(19)); m.box(17, 6, 37, 17, 6, 41, iron); m.box(16, 6, 38, 18, 6, 39, iron);
  m.box(12, 15, 22, 12, 15, 24, iron); m.box(11, 14, 17, 13, 16, 21, (x, y, z) => (z === 17 || z === 21 || (x !== 12 && y !== 15) ? iron(x, y, z) : 0xb08040)); m.light(12, 15, 19, 60); sheet(m, 5, 4, 14, 4, 6, 2); return m;
}
/** 置いていかれた荷：包み、長持、揺り籠、鳥籠。門が開くのを待って積まれ、上に子の人形が座る。 */
function baggage(): VoxelModel {
  const m = new VoxelModel(36, 26, 22), w = oak(20); m.box(3, 5, 0, 16, 13, 7, (x, y, z) => (x === 5 || x === 14 ? iron(x, y, z) : w(x, y, z))); m.box(3, 5, 8, 16, 13, 8, shade(C.wood[0], 1.1)); m.ell(10, 9, 12, 5.5, 4.5, 4, cloth(OCHRE)); m.box(9, 8, 16, 11, 10, 17, HAIR); m.ell(23, 8, 4, 6, 5, 4.6, cloth(BLUE)); m.box(22, 7, 9, 24, 9, 10, HAIR); m.ell(29, 14, 3, 4.5, 4, 3.6, cloth(0x6a5f52)); m.ell(20, 6, 11, 4, 3.4, 2.8, cloth(0x5e4238));
  for (let x = 5; x < 18; x++) { const e = x === 5 || x === 17; for (let y = 17; y < 24; y++) { const side = y === 17 || y === 23; m.box(x, y, 2, x, y, 2, w); if (e || side) m.box(x, y, 3, x, y, e ? 9 - Math.abs(y - 20) * 0.7 : 5 + ((x % 3) ? 0 : 1), w); else m.put(x, y, 3, linen(x, y, 3)); } } for (const x of [6, 16]) for (let y = 16; y < 25; y++) m.put(x, y, Math.round(Math.pow((y - 20) / 4, 2) * 1.6), w(x, y, 0));
  for (let a = 0; a < 24; a++) { const t = (a / 24) * 6.283, x = 28 + Math.cos(t) * 3, y = 21 + Math.sin(t) * 3; m.put(x, y, 0, iron(x, y, 0)); if (a % 3 === 0) for (let z = 1; z < 8; z++) m.put(x, y, z, iron(x, y, z)); } m.ell(28, 21, 8, 3, 3, 1.6, iron); m.put(28, 21, 10, iron(1, 1, 1)); m.box(24, 9, 9, 26, 10, 11, linen); m.ell(25, 10, 12.5, 1.2, 1.2, 1.2, 0xa08a6c); m.put(24, 11, 12, VOID); m.put(26, 11, 12, VOID); return m;
}
/** 閉ざされた施しの窓口：壁の一切れに、格子を下ろした窓と受け皿の棚。空の椀が並び、下の石は手で擦れて窪んでいる。 */
function dole(): VoxelModel {
  const m = new VoxelModel(38, 14, 38), s = stone(9); m.box(1, 2, 0, 36, 8, 28, (x, y, z) => (z > 26 + hh(x >> 2, 0, 0, 3) * 2 ? 0 : s(x, y, z))); for (let x = 6; x < 32; x++) { const h = 28 + Math.round(7 * (1 - Math.abs(x - 18.5) / 13)); m.box(x, 2, 28, x, 8, h, s); m.box(x, 1, h, x, 9, h, slab(10)); }
  m.box(10, 5, 12, 27, 8, 23, VOID); for (let x = 10; x < 28; x += 3) m.box(x, 8, 12, x, 8, 23, iron); for (const z of [15, 19, 23]) m.box(10, 8, z, 27, 8, z, iron); for (const x of [9, 28]) m.box(x, 8, 10, x, 9, 25, slab(11, 1.1)); m.box(9, 8, 24, 28, 9, 25, slab(11, 1.1)); m.box(7, 8, 10, 30, 12, 11, oak(21)); for (const x of [9, 27]) m.beam([x, 9, 5], [x, 12, 10], 0.6, oak(22, C.timber));
  for (let i = 0; i < 6; i++) { const x = 10 + i * 3.4; if (i === 3) continue; m.cyl(x, 10.4, 12, 13 + (i === 1 ? 2 : 0), 1.3, (X, Y, z) => (z >= 13 && Math.hypot(X - x, Y - 10.4) < 0.7 ? VOID : jit(0x7a5b3e, X, Y, z, 0.08))); } m.box(14, 9, 28, 23, 9, 32, (x, y, z) => ((x + z) % 7 < 1 ? gilt(x, y, z) : slab(12)(x, y, z))); sheet(m, 30, 9, 14, 5, 8, 6); m.box(13, 11, 0, 15, 12, 1, 0x7a5b3e); m.box(22, 12, 0, 24, 13, 0, 0x7a5b3e); return m;
}
/** 列を仕切る綱：真鍮の頭の杭と、撓んだ太綱。待つ者の場所取りに、帽子と札が結んである。 */
function queue(): VoxelModel {
  const m = new VoxelModel(46, 7, 15); for (const x of [3, 22, 41]) { m.cyl(x + 0.5, 3, 0, 1, 2.8, stone(12, true)); m.box(x, 3, 2, x + 1, 3, 11, oak(23, C.timber)); m.ell(x + 0.5, 3, 13, 1.4, 1.4, 1.4, gilt); } for (const x0 of [4, 23]) for (let i = 0; i < 18; i++) { const z = 10 - Math.sin((i / 17) * 3.1416) * 4; m.box(x0 + i, 3, z, x0 + i, 4, z + 1, (x, y, q) => ((x + q) % 3 === 0 ? shade(WINE, 0.8) : jit(shade(WINE, 1.35), x, y, q, 0.08))); } for (const [x, z] of [[9, 6], [14, 5], [30, 5], [35, 7]]) tag(m, x, 5, z, x > 12); m.box(27, 5, 4, 29, 5, 7, cloth(BLUE)); return m;
}
/** 棺の積み場：三段に積んだ白木の棺。胴に白墨の数。上の一つは蓋がずれ、中は布だけ。 */
function coffins(): VoxelModel {
  const m = new VoxelModel(30, 28, 25), b = oak(24, C.timber); for (const x of [4, 20]) m.box(x, 1, 0, x + 1, 26, 1, b); coffin(m, 3, 6, 2, 30); coffin(m, 2, 15, 2, 31, C.woodGrey); coffin(m, 4, 23, 2, 32); for (const x of [6, 19]) m.box(x, 3, 7, x, 25, 7, b); coffin(m, 3, 9, 8, 33, C.woodGrey); coffin(m, 5, 19, 8, 34); m.box(7, 8, 13, 7, 19, 13, b); m.box(18, 8, 13, 18, 19, 13, b); coffin(m, 4, 14, 14, 35, C.wood, true);
  for (let x = 0; x < 20; x++) { const h = x < 6 ? 2.4 + x * 0.35 : 4.4 - (x - 6) * 0.16; for (let y = -4; y <= 4; y++) if (Math.abs(y) <= h) m.put(7 + x, 17 + y + x * 0.15, 19 + (y < 0 ? 0 : -(y >> 1)), oak(36)(x, y, 0)); } for (const [x, z] of [[8, 4], [12, 4], [10, 10]]) for (let i = 0; i < 4; i++) m.put(x + i, z > 5 ? 23 : 27, z + (i & 1), 0xb5ad98); return m;
}
/** 白布に包まれた者の列：足首に札。間の一つ分が空いている。低く、踏み越えられるが、踏む者はいない。 */
function wrapped(): VoxelModel {
  const m = new VoxelModel(44, 26, 4); for (let i = 0; i < 5; i++) { if (i === 3) { m.box(28, 4, 0, 33, 22, 0, (x, y) => (hh(x, y, 0, 4) < 0.6 ? shade(linen(x, y, 0), 0.7) : 0)); continue; } const cx = 5 + i * 8.5 + hh(i, 0, 0, 3), L = i === 4 ? 12 : 19 + hh(i, 1, 0, 3) * 2; for (let k = 0; k < L; k++) { const t = k / L, r = t < 0.14 ? 1.7 : t < 0.2 ? 1.3 : t < 0.55 ? 2.7 - (t - 0.2) : 2.3 - (t - 0.55) * 2.6; m.ell(cx + Math.sin(k * 0.2 + i) * 0.4, 3 + k, 0.8, r, 0.9, Math.min(2.2, r), (x, y, z) => (y % 5 === 0 ? C.rope : linen(x, y, z))); } tag(m, Math.round(cx) + 1, 4 + Math.round(L), 2, i === 2); if (i === 1) m.box(cx - 1, 9, 3, cx + 1, 10, 3, 0x6e3230); } return m;
}
/** 白布の干し場：背の高い二本柱に三筋の綱。乾いたまま取り込まれない布が、重なって垂れる。一枚に人の形の染み。 */
function sheets(phase?: number, gathered = false): VoxelModel {
  // 干した布の濃淡は、襞の山と谷だけで付ける（布目をマスごとに変えると、大きな布では格子の網に見えた）。
  const hung = (x: number, y: number, z: number, i: number, s: number): number => jit(shade(0xb8b09a, 0.9 + 0.14 * Math.sin(x * 0.55 + i * 0.12 + s) * Math.min(1, i / 5) - (i < 2 ? 0.08 : 0)), x, y, z, 0.02);
  const m = new VoxelModel(46, 20, 33), t = oak(25, C.woodGrey); for (const x of [2, 43]) { m.box(x, 9, 0, x + 1, 10, 31, t); m.box(x, 2, 29, x + 1, 17, 30, t); m.beam([x, 5, 0], [x, 9, 9], 0.6, t); m.beam([x, 14, 0], [x, 10, 9], 0.6, t); }
  for (const [y0, a, b, len, s] of [[3, 5, 21, 20, 1], [3, 24, 40, 14, 2], [10, 9, 29, 24, 3], [16, 5, 17, 15, 4], [16, 21, 41, 22, 5]]) for (let x = a; x <= b; x++) {
    const sag = Math.round(Math.sin(((x - 3) / 40) * 3.14) * 2);
    const end = gathered ? 4 + s % 3 + 3 * Math.abs(Math.cos((x - a) * Math.PI / (b - a))) : len;
    for (let i = 0; i < end + hh(x, s, 0, 2) * 2; i++) {
      // 上端を綱に留めたまま。奥の布から遅れて裾に抜け、強くなびく時だけ丈が詰まる。
      const q = Math.min(1, i / len);
      const wind = phase === undefined ? 0 : q * q * Math.sin(phase - 1.63 * q - s * 0.29);
      const dx = Math.round(wind * 4);
      const z = 28 - sag - i + Math.round(2 * wind * wind);
      const fold = Math.sin(x * 0.55 + i * 0.12 + s + wind * 0.92) * Math.min(1, i / 6);
      const y = y0 + Math.round(fold * 0.9 + wind * (s < 3 ? 1.7 : -1.7));
      const u = Math.abs(x - 31) / 4.2, v = (i - 11) / 8;
      const stain = s === 5 && (u * u + v * v < 1 || Math.hypot(x - 31, i - 2.5) < 2.2);
      const color = hung(x, y, z, i, s);
      m.put(x + dx, y, z, stain ? mix(color, 0x5c4636, 0.55) : color);
    }
    if (gathered && x === Math.floor((a + b) / 2)) {
      m.box(x, y0 - 1, 23, x, y0 + 1, 29, HAIR);
      m.box(x - 1, y0 + 1, 21, x, y0 + 2, 23, cloth(WINE));
    }
  }
  if (gathered) {
    m.beam([32, 18, 22], [43, 15, 7], 0.63, HAIR);
    m.beam([43, 15, 7], [43, 10, 7], 0.78, HAIR);
    m.box(42, 8, 6, 45, 11, 7, HAIR);
  }
  for (const y of [3, 10, 16]) for (let x = 3; x < 44; x++) m.put(x, y, 29 - Math.round(Math.sin(((x - 3) / 40) * 3.14) * 2), C.rope); m.cyl(37, 9, 0, 4, 4, (x, y, z) => (z > 1 && Math.hypot(x - 37, y - 9) < 2.8 ? linen(x, y, z) : (x + y + z) % 2 ? jit(C.thatch[0], x, y, z, 0.1) : jit(C.thatch[3], x, y, z, 0.1))); return m;
}
/** 共同の竈：煉瓦の丸い竈。口は黒く、長い木べらが挿さったまま、炭になったパンが並ぶ。 */
function oven(): VoxelModel {
  const m = new VoxelModel(28, 34, 27); m.box(2, 2, 0, 25, 24, 6, stone(13)); m.box(1, 1, 7, 26, 26, 7, slab(13, 0.95)); for (let z = 8; z < 19; z++) { const k = Math.sqrt(1 - Math.pow((z - 8) / 11.5, 2)); for (let y = 2; y < 24; y++) for (let x = 2; x < 26; x++) if (Math.hypot((x - 13.5) / (11.4 * k), (y - 12.5) / (10.6 * k)) < 1) m.put(x, y, z, brick(x, y, z)); } for (let x = 8; x < 20; x++) for (let z = 8; z < 16; z++) { const r = Math.hypot(x - 13.5, z - 9); if (r < 5) m.box(x, 14, z, x, 25, z, 0); if (r < 5) m.put(x, 14, z, VOID); else if (r < 6.6) m.box(x, 20, z, x, 23, z, slab(14, 0.8)); }
  m.box(11, 5, 17, 16, 9, 25, brick); m.box(12, 6, 25, 15, 8, 25, VOID); for (let i = 0; i < 4; i++) m.ell(4 + i * 6.4, 25, 8.6, 1.8, 1.3, 1.1, (x, y, z) => jit(C.char[(x + i) & 3], x, y, z, 0.1)); for (let y = 17; y < 34; y++) m.box(13, y, 9 - Math.max(0, (y - 25) * 0.95), 14, y, 9 - Math.max(0, (y - 25) * 0.95), oak(26)); for (let x = 9; x < 19; x++) for (let z = 15; z < 19; z++) if (hh(x, 0, z, 3) < 0.6) m.put(x, 24 - (z - 13), z, C.char[z & 3]); litter(m, 21, 29, 5, 3, 10, 3, (x, y, z) => jit(C.char[0], x, y, z, 0.1), 2); return m;
}
/** 織りかけの機：四本柱の大きな織り枠。経糸が張られ、下に巻かれているのは白い経帷子ばかり。 */
function loom(): VoxelModel {
  const m = new VoxelModel(30, 24, 28), w = oak(27, C.timber); for (const x of [2, 26]) { for (const y of [3, 19]) m.box(x, y, 0, x + 1, y + 1, 25, w); m.box(x, 3, 24, x + 1, 20, 25, w); m.box(x, 3, 8, x + 1, 20, 9, w); } for (const y of [3, 20]) m.box(2, y, 25, 27, y, 26, w); for (let y = 0; y < 7; y++) for (let z = 0; z < 7; z++) if (Math.hypot(y - 3, z - 3) < 3.2) m.box(4, 14 + y, 5 + z, 25, 14 + y, 5 + z, linen); for (let x = 5; x < 25; x++) { if (hh(x, 0, 0, 3) < 0.12) continue; for (let y = 4; y < 18; y++) m.put(x, y, y > 12 ? 12 : 12 + Math.round((12 - y) * 0.45), y > 11 ? linen(x, y, 0) : x % 2 ? 0xaaa28d : 0x7c7564); }
  for (const y of [8, 10]) { m.box(4, y, 11, 25, y, 11, w); m.box(4, y, 19, 25, y, 19, w); for (let x = 5; x < 25; x += 2) m.box(x, y, 12, x, y, 18, 0x9a927e); m.box(9, y, 20, 9, y, 24, C.rope); m.box(20, y, 20, 20, y, 24, C.rope); } m.box(6, 21, 6, 23, 23, 6, w); m.box(7, 22, 0, 8, 22, 5, w); m.box(21, 22, 0, 22, 22, 5, w); m.box(11, 14, 13, 14, 15, 13, oak(28)); m.box(9, 22, 7, 14, 23, 8, linen); return m;
}
/** 騎士の盾掛け：横木に四枚の盾。紋は黒く塗り潰され、最後の一つの釘は空いている。上に折れた槍を渡す。 */
function shields(): VoxelModel {
  const m = new VoxelModel(46, 12, 30), w = oak(29, C.timber); for (const x of [2, 42]) { m.box(x, 5, 0, x + 1, 6, 26, w); m.beam([x, 1, 0], [x, 5, 10], 0.6, w); m.beam([x, 10, 0], [x, 6, 10], 0.6, w); } m.box(2, 5, 20, 43, 6, 21, w); m.box(2, 5, 7, 43, 6, 8, w); const col = [WINE, BLUE, OCHRE, 0x5a5a56];
  for (let i = 0; i < 4; i++) { const cx = 8.5 + i * 8.7 - (i === 2 ? 0 : 0); for (let z = 6; z < 22; z++) { const half = z > 14 ? 3.7 : 3.7 * Math.sqrt(Math.max(0, 1 - Math.pow((15 - z) / 9.6, 2))); for (let x = -4; x <= 4; x++) if (Math.abs(x) <= half) { const edge = Math.abs(x) > half - 0.9 || z === 21, blot = Math.hypot(x * 0.9, z - 15.5) < 2.7 + hh(x, i, z, 2); m.put(cx + x, 8 - (Math.abs(x) > 2 ? 1 : 0), z, edge ? iron(x + i * 7, 0, z) : blot ? jit(0x1c1a1c, x, i, z, 0.1) : jit(shade(col[i], (i % 2 ? x > 0 : z > 14) ? 1.4 : 1), x, i, z, 0.07)); } } } m.box(41, 7, 17, 41, 8, 17, iron); m.beam([1, 6, 26], [34, 5, 28], 0.5, oak(30)); m.box(33, 5, 28, 35, 6, 28, C.wood[2]); m.box(0, 6, 25, 0, 7, 27, iron); return m;
}
/** 岸に上げた小舟：腹の抜けた平底舟。運河を越えて逃げようとした者の物で、包みを一つ載せたまま、綱も解かれていない。 */
function skiff(): VoxelModel {
  const m = new VoxelModel(50, 26, 19), w = oak(31, C.woodGrey), t = oak(32, C.timber), lean = (z: number): number => Math.round(z * 0.35);
  for (let x = 1; x < 46; x++) { const u = (x - 23) / 22.5, half = 8 * (1 - Math.pow(Math.abs(u), 2.4)), top = 8 + Math.round(u * u * 7); for (let z = 0; z <= top; z++) { const h = half * Math.pow((z + 1.4) / (top + 1.4), 0.45); for (const o of [-1, 1]) { if (o > 0 && x > 27 && x < 33 && z > 2 && z < 7 + (x & 1)) continue; const y = 9 + o * h + lean(z); m.box(x, y, z, x, y - o * 0.9, z, (X, Y, Z) => (z === top ? t(X, Y, Z) : z % 3 === 2 ? shade(w(X, Y, Z), 0.66) : z < 3 && hh(X >> 1, Y, Z, 5) < 0.4 ? jit(C.moss[0], X, Y, Z) : w(X, Y, Z))); } } if (half > 1) for (let y = -half + 1; y < half; y++) m.put(x, 9 + y * 0.8 + 1, 2, x % 6 ? shade(w(x, y, 2), 0.72) : t(x, y, 2)); }
  for (const x of [13, 24, 36]) for (let y = 4; y < 19; y++) if (m.get(x, y + 1, 7) || (y > 5 && y < 17)) m.box(x, y, 7, x + 1, y, 7, w); m.box(3, 11, 10, 3, 12, 15, t); m.beam([18, 12, 8], [44, 21, 5], 0.6, oak(33)); m.box(43, 20, 5, 48, 22, 5, oak(33)); m.box(8, 23, 0, 24, 23, 0, oak(33)); for (let i = 0; i < 22; i++) m.put(3 + Math.sin(i * 0.6) * 2, 13 + i * 0.5, i < 4 ? 9 - i * 2 : 0, C.rope); m.ell(18, 11, 4, 3, 2.6, 2, cloth(BLUE)); m.box(14, 20, 5, 21, 21, 6, (x, _y, z) => ((x + z) % 2 && m.get(x, _y, z) ? 0x9b9484 : m.get(x, _y, z))); return m;
}
/** 革なめしの桶：背の違う三つの樽桶。樹皮の湯は黒く、棒に掛けた皮が半分浸かったまま。 */
function vats(): VoxelModel {
  const m = new VoxelModel(38, 28, 24); const tub = (cx: number, cy: number, r: number, h: number, liq: number): void => { m.cyl(cx, cy, 0, h, r, (x, y, z) => { const d = Math.hypot(x - cx, y - cy); return d < r - 1.4 ? (z > h - 2 ? 0 : z > h - 3 ? jit(liq, x, y, z, 0.08) : oak(1)(x, y, z)) : z === 2 || z === h - 2 ? iron(x, y, z) : oak(34 + cx, C.wood)(Math.round(Math.atan2(y - cy, x - cx) * r), 0, 0); }); }; tub(9, 9, 8, 10, 0x2f221a); tub(27, 8, 7, 8, 0x4a3322); tub(20, 21, 5.5, 6, 0x6a5a40);
  for (const x of [6, 31]) m.box(x, 9, 9, x, 9, 21, oak(35, C.timber)); m.box(4, 9, 21, 33, 9, 22, oak(35, C.timber)); for (const [x0, w0, len, c] of [[8, 7, 12, 0x7a5a42], [18, 6, 10, 0x8d7558], [26, 5, 13, 0x5e4030]]) for (let x = 0; x < w0; x++) for (let i = 0; i < len - Math.abs(x - w0 / 2) * 1.2 + hh(x, x0, 0, 3) * 3; i++) for (const y of [10, 8]) if (y === 10 || i < 7) m.put(x0 + x, y, 22 - i, jit(x === 0 || x === w0 - 1 ? shade(c, 0.75) : c, x, y, i, 0.07)); m.beam([20, 21, 4], [29, 25, 16], 0.5, oak(36)); litter(m, 32, 20, 5, 5, 16, 2, (x, y, z) => jit(C.bark[x & 3], x, y, z, 0.1), 2); return m;
}
/** 貨幣打ちの台：太い螺子の圧し機。腕の両端に鉛の玉。足元に、顔の打たれていない銀の円盤が零れている。 */
function press(): VoxelModel {
  const m = new VoxelModel(32, 20, 32); m.box(8, 3, 0, 23, 15, 5, oak(37, C.timber)); m.box(9, 4, 6, 22, 14, 7, iron); for (const x of [9, 21]) m.box(x, 7, 8, x + 1, 11, 22, iron); m.box(9, 6, 23, 22, 12, 25, iron); m.cyl(15.5, 9, 8, 10, 3.2, (x, y, z) => shade(iron(x, y, z), 1.3)); for (let z = 13; z < 30; z++) m.cyl(15.5, 9, z, z, z % 2 ? 1.9 : 1.3, (x, y, q) => shade(iron(x, y, q), 1.5)); m.cyl(15.5, 9, 11, 13, 2.4, iron); m.beam([3, 14, 29], [28, 4, 29], 0.8, iron); m.ell(3, 14, 29, 2.6, 2.6, 2.4, (x, y, z) => jit(0x4d4f55, x, y, z, 0.08)); m.ell(28, 4, 29, 2.6, 2.6, 2.4, (x, y, z) => jit(0x4d4f55, x, y, z, 0.08));
  for (let i = 0; i < 34; i++) { const x = 6 + hh(i, 0, 0, 6) * 22, y = 15 + hh(i, 1, 0, 6) * 4; m.box(x, y, 0, x + 1, y, hh(i, 2, 0, 6) < 0.3 ? 1 : 0, (X, Y, Z) => jit(0x9a9a92, X, Y, Z, 0.12)); } m.box(24, 10, 0, 29, 14, 4, (x, y, z) => (z > 1 && x > 24 && x < 29 && y > 10 && y < 14 ? jit(0x9a9a92, x, y, z, 0.12) : oak(38)(x, y, z))); return m;
}
/** 習い字の長机：傾いた天板の低い机と腰掛け。石盤が並び、どれにも同じ字の練習、最後の一枚だけ何も書かれていない。 */
function slates(): VoxelModel {
  const m = new VoxelModel(38, 20, 15), w = oak(39); for (const x of [3, 33]) { m.box(x, 3, 0, x + 1, 9, 7, w); m.box(x, 15, 0, x + 1, 17, 4, w); } for (let y = 2; y < 11; y++) m.box(1, y, 9 - (y >> 2), 36, y, 9 - (y >> 2), w); m.box(1, 14, 5, 36, 18, 5, w); m.box(1, 1, 7, 36, 1, 11, w);
  for (let i = 0; i < 5; i++) { const x0 = 3 + i * 6.7; if (i === 3) { m.box(x0, 15, 6, x0 + 4, 17, 6, C.slate[1]); continue; } for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) { const yy = 4 + y, z = 10 - (yy >> 2); m.put(x0 + x, yy, z, x === 0 || x === 5 || y === 0 || y === 5 ? C.wood[2] : i < 4 && y % 2 === 0 && x !== 3 ? 0xb0aa9a : 0x2a2e34); } } m.box(35, 3, 10, 36, 4, 12, 0x4a3a2c); m.box(20, 12, 0, 22, 12, 0, 0xb0aa9a); m.box(9, 15, 6, 12, 17, 7, cloth(BLUE)); m.beam([30, 19, 0], [36, 18, 9], 0.5, w); return m;
}
/** 施療院の寝台：枕の窪んだ藁の寝床が二つ。間に吊った布と、瀉血の皿。片方の布の下だけ、膨らんでいる。 */
function cots(tonic = false): VoxelModel {
  const m = new VoxelModel(34, 28, 25), w = oak(40); for (const x0 of [2, 20]) { for (const x of [x0, x0 + 11]) for (const y of [2, 25]) m.box(x, y, 0, x, y, y === 2 ? 12 : 8, w); m.box(x0, 2, 5, x0 + 11, 25, 5, w); m.box(x0, 2, 7, x0 + 11, 2, 11, w); m.box(x0 + 1, 3, 6, x0 + 10, 24, 6, (x, y, z) => jit(C.thatch[(x + y) % 5], x, y, z, 0.1)); m.box(x0 + 2, 3, 7, x0 + 9, 6, 8, (x, y, z) => (z === 8 && Math.abs(x - x0 - 5.5) < 2 ? 0 : linen(x, y, z))); }
  if (tonic) {
    // 六番の枕に薬を置いた。瓶が転がらないよう畳んだ手拭いと、赤い封蝋。
    m.box(4, 6, 7, 10, 10, 8, linen);
    m.cyl(7, 8, 9, 12, 2.25, cloth(0x883020));
    m.cyl(7, 8, 13, 14, 0.9, gilt);
    m.cyl(7, 8, 15, 15, 1.4, cloth(0xb33121));
    m.box(6, 10, 10, 7, 10, 11, wax);
  }
  m.box(2, 13, 7, 14, 25, 7, cloth(0x6a5f52)); m.box(14, 15, 3, 14, 24, 6, cloth(0x6a5f52)); for (let y = 6; y < 24; y++) m.ell(25.5, y, 7, y < 9 ? 2 : 4.2 - (y - 9) * 0.12, 0.8, y < 9 ? 3 : 3.4 - (y - 9) * 0.1, linen); m.box(16, 1, 0, 16, 1, 23, iron); m.box(16, 26, 0, 16, 26, 23, iron); m.box(16, 1, 23, 16, 26, 23, iron); for (let y = 2; y < 20; y++) for (let z = 22; z > 6 + hh(y, 0, 0, 3) * 3; z--) m.put(16 + (y % 3 === 0 ? 1 : 0), y, z, (y > 9 && y < 13 && z < 14 && hh(y, 0, z, 5) < 0.7) ? 0x5a2c28 : linen(16, y, z)); m.cyl(17, 23, 0, 3, 2.4, (x, y, z) => (z === 3 && Math.hypot(x - 17, y - 23) < 1.6 ? 0x3e1a1a : jit(C.bronze, x, y, z, 0.1))); return m;
}
/** ひび割れた鐘：落ちて半ば石畳にめり込んだ大鐘。縦に裂け、裂け目から札が挿し込まれている。舌は脇に転がる。 */
function bell(): VoxelModel {
  const m = new VoxelModel(32, 26, 27), c: Col = (x, y, z) => jit(z % 9 === 4 ? shade(C.bronze, 1.4) : hh(x >> 1, y >> 1, z >> 2, 4) < 0.24 ? mix(C.bronze, 0x4f6a5a, 0.6) : shade(C.bronze, 1.05), x, y, z, 0.05); for (let z = 0; z < 22; z++) { const r = z < 3 ? 10.6 - z * 0.5 : z < 17 ? 9 - Math.pow((z - 3) / 14, 0.7) * 2.6 : 6.4 * Math.sqrt(Math.max(0, 1 - Math.pow((z - 17) / 5.4, 2))); m.cyl(12 + z * 0.16, 12, z, z, r, (x, y, q) => { const cr = Math.abs(x - 12 - z * 0.16 - Math.sin(z * 0.8) * 1.2) < 0.9 && y > 12 && z < 18; return cr ? VOID : c(x, y, q); }); } m.box(13, 10, 21, 18, 14, 23, iron); m.box(14, 11, 24, 17, 13, 25, (x, y, z) => (z === 24 && x > 14 && x < 17 ? 0 : iron(x, y, z)));
  for (let i = 0; i < 5; i++) tag(m, 12 + (i % 2) * 2, 22 - (i >> 1), 6 + i * 2.5, i % 2 === 0); m.beam([22, 22, 1], [29, 16, 1.6], 0.8, iron); m.ell(22, 22, 1.6, 2.2, 2.2, 2, iron); litter(m, 12, 13, 13, 11, 24, 3, stone(15, true), 2); return m;
}
/** 鐘の綱受け：太い枠から六本の綱。握りの布は色が違い、五本は巻き上げられ、一本だけ床まで垂れて擦り切れている。 */
function ropes(cut = false): VoxelModel {
  const m = new VoxelModel(36, 14, 38), w = oak(42, C.timber); for (const x of [2, 32]) { m.box(x, 6, 0, x + 1, 7, 34, w); m.box(x, 1, 0, x + 1, 12, 1, w); m.beam([x, 2, 1], [x, 6, 11], 0.6, w); m.beam([x, 11, 1], [x, 7, 11], 0.6, w); } m.box(0, 5, 34, 35, 8, 36, w); m.box(3, 6, 10, 32, 6, 11, w); const grip = [WINE, BLUE, OCHRE, 0x6a5f52, 0x3e5040, BLACK];
  for (let i = 0; i < 6; i++) { const x = 6 + i * 4.6; hoop(m, x, 6.5, 33, 1.6, 'x', iron);
    if (cut && i === 4) {
      m.box(x, 8, 24, x, 8, 33, HAIR);
      m.beam([x, 8, 24], [x - 1, 9, 21], 0.55, HAIR);
      m.beam([x, 8, 24], [x + 1, 8, 22], 0.55, HAIR);
      hoop(m, x, 9, 1, 3.4, 'z', HAIR);
      m.box(x - 4, 10, 1, x + 1, 11, 2, cloth(grip[i]));
      continue;
    }
    m.box(x, 8, i === 4 ? 1 : 12, x, 8, 33, HAIR); m.box(x - (i === 4 ? 0 : 1), 8, 17 - (i === 4 ? 6 : 0), x, 9, 22 - (i === 4 ? 6 : 0), cloth(shade(grip[i], 1.3))); if (i !== 4) { m.box(x, 7, 9, x, 8, 9, iron); for (let r = 0; r < 2; r++) hoop(m, x, 8 + r, 9, 2.4 + r * 0.6, 'y', HAIR); } else for (let k = 0; k < 14; k++) m.put(x + Math.cos(k * 0.7) * 2.6, 10 + Math.sin(k * 0.7) * 2.4, 0, HAIR(k, 0, 0)); } sheet(m, 14, 9, 26, 6, 6, 9); skull(m, 26, 12, 0); return m;
}

/** 聖堂脇の石壁にある受け渡し口。応対する左の窓には人が立ち、右は引き出ししか開かない。 */
function wicket(frame: number): VoxelModel {
  const m = new VoxelModel(84, 34, 30);
  const wall = stone(51), foot = stone(77, true), trim = slab(41, 0.83), board = oak(25);
  m.box(3, 4, 0, 80, 13, 18, wall);
  for (let x = 3; x <= 80; x++) {
    const d = Math.min(Math.abs(x - 24), Math.abs(x - 59));
    const h = Math.max(19, Math.round(26 - d * 0.54));
    m.box(x, 4, 18, x, 13, h, wall);
    m.box(x, 3, h, x, 14, h + 1, trim);
    m.box(x, 4, h + 2, x, 13, h + 2, (_a, b) =>
      jit((x % 3 === 0 || b % 4 === 1) ? 0x2a2830 : x % 7 < 2 ? 0x464246 : 0x3a393d, x, b, h, 0.09));
  }
  for (const x of [4, 13, 35, 48, 70, 79]) {
    const h = x === 4 || x === 79 ? 15 : 20;
    m.box(x - 2, 3, 0, x + 2, 18, h, wall);
    m.box(x - 3, 2, 0, x + 3, 19, 3, foot);
    m.box(x - 3, 3, h, x + 3, 18, h + 1, trim);
    m.box(x - 2, 10, h + 2, x + 2, 16, h + 3, foot);
    m.box(x - 1, 11, h + 4, x + 1, 15, h + 4, trim);
  }
  for (const x of [24, 59]) {
    for (let d = -8; d <= 8; d++) {
      const h = Math.round(20 - 0.68 * Math.abs(d));
      m.box(x + d, 14, 0, x + d, 14, h, x < 30 ? board : VOID);
      m.box(x + d, 14, h + 1, x + d, 15, h + 2, trim);
    }
    for (const s of [-1, 1]) m.box(x + 8 * s, 13, 0, x + 8 * s, 15, 15, foot);
    m.box(x - 1, 14, 21, x + 1, 16, 23, stone(35));
    m.box(x, 17, 22, x, 17, 23, gilt);
  }
  // 壁とは別の立ち絵にすると裏通りからも窓だけが透ける。戸と手を壁と同じ立体に彫り、柱で隠す。
  const person = warder.draw(frame, 0), { w, d, h, mat, mats } = person;
  const px = 24, py = 21, k = 1 / WICKET_SCALE;
  for (let z = 0; z < h; z++) for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
    const idx = mat[person.idx(x, y, z)];
    if (!idx) continue;
    m.put(Math.floor(px + k * (x + 0.5 - w / 2)), Math.floor(py + k * (y + 0.5 - d / 2)), Math.floor(k * (z + 0.5)), mats[idx].r[1]);
  }
  m.box(17, 14, 0, 30, 29, 6, foot);
  m.box(18, 25, 7, 29, 29, 7, trim);
  // 格子と小さな巻き上げ機。外から物を置く皿は黒布の上に残滓がわずかに散っている。
  m.box(51, 12, 0, 67, 18, 8, wall);
  for (let x = 53; x <= 65; x += 3) m.box(x, 15, 9, x, 16, 18 - Math.floor(Math.abs(x - 59) / 2), iron);
  m.box(52, 15, 13, 66, 16, 13, iron);
  m.box(50, 14, 6, 68, 22, 8, board);
  m.box(53, 14, 9, 65, 22, 9, gilt);
  m.box(54, 15, 10, 64, 21, 10, cloth(BLACK));
  for (const x of [57, 59, 60, 61, 63]) m.put(x, 17 + x % 4, 11, 0x9c8eac);
  for (const x of [52, 66]) {
    m.beam([x, 17, 2], [x, 21, 6], 0.81, iron);
    m.box(x, 16, 8, x, 21, 10, iron);
    m.beam([x, 21, 11], [x, 17, 16], 0.44, HAIR);
  }
  hoop(m, 43, 16, 10, 3.81, 'y', iron);
  m.beam([40, 16, 8], [46, 16, 12], 0.65, board);
  m.box(43, 14, 10, 43, 18, 10, gilt);
  m.box(39, 14, 15, 45, 15, 18, paper);
  m.box(40, 16, 16, 42, 16, 17, cloth(WINE));
  return m;
}

const MAKE: Readonly<Record<number, () => VoxelModel>> = {
  [S.gathered]: () => sheets(undefined, true), [S.tonic]: () => cots(true), [S.cutRope]: () => ropes(true),
  [S.votives]: votives, [S.litter]: litterBier, [S.psalm]: psalm, [S.banner]: banner, [S.feet]: feet, [S.basin]: basin, [S.censer]: censer, [S.confess]: confess, [S.waxfield]: waxfield,
  [S.lotbox]: lotbox, [S.seekers]: seekers, [S.ledgers]: ledgers, [S.sentry]: sentry, [S.baggage]: baggage, [S.dole]: dole, [S.queue]: queue, [S.coffins]: coffins, [S.wrapped]: wrapped, [S.sheets]: sheets,
  [S.oven]: oven, [S.loom]: loom, [S.shields]: shields, [S.skiff]: skiff, [S.vats]: vats, [S.press]: press, [S.slates]: slates, [S.cots]: cots, [S.bell]: bell, [S.ropes]: ropes,
};
export function cityset(v: number): VoxelModel {
  if (v >= S.wicket && v < S.wicket + WICKET_FRAMES) return wicket(v - S.wicket);
  if (v >= LINEN_START && v < LINEN_START + LINEN_FRAMES) return sheets((v - LINEN_START) * (2 * Math.PI / LINEN_FRAMES));
  const f = MAKE[v]; if (!f) throw new Error(`cityset:${v} の形がない`); return f();
}
