// 聖都の、主の間の物。形は番号（world/land/cityhold.ts）ごとに一つ。
// 折れた後の型は、歩いて越えられる高さ（3 マスまで）に収める。
import { VoxelModel, pick, shade } from '../../render/voxel';
import { C, hh, jit, mix } from '../models';
import { CITYHOLD as H } from '../../world/land/cityhold';
import { VOID, bone, candle, cloth, gilt, iron, linen, litter, oak, paper, sheet, skull, slab, stone, tag, wax } from './citykit';

const WINE = 0x4a1f2a;

/** 束ね柱：四本の添え柱を束ねた身廊の柱。上は屋根ごと落ちて、斜めに裂けている。目の高さに当番の札。 */
function pier(): VoxelModel {
  const m = new VoxelModel(16, 16, 46), s = stone(11);
  m.box(1, 1, 0, 14, 14, 2, stone(12, true)); m.box(2, 2, 3, 13, 13, 4, s); m.cyl(7.5, 7.5, 5, 45, 4.2, (x, y, z) => (z > 40 + (x - y) * 0.45 + hh(x, y, 0, 3) * 3 ? 0 : s(x, y, z)));
  for (const [x, y] of [[7.5, 2.6], [7.5, 12.4], [2.6, 7.5], [12.4, 7.5]]) m.cyl(x, y, 5, 44, 1.5, (X, Y, z) => (z > 36 + (X - Y) * 0.6 + hh(X, Y, 0, 4) * 3 ? 0 : slab(13)(X, Y, z)));
  for (const z of [18, 19]) m.cyl(7.5, 7.5, z, z, 6.6, slab(14, z % 2 ? 0.9 : 1.05)); m.cyl(7.5, 7.5, 5, 5, 6.8, slab(14));
  for (let z = 8; z < 34; z++) if (hh(0, 0, z, 2) < 0.8) { m.put(4, 11, z, shade(C.pale[0], 0.55)); m.put(11, 11, z, shade(C.pale[0], 0.55)); }
  sheet(m, 6, 14, 9, 4, 6, 1); sheet(m, 14, 5, 11, 1, 5, 2); for (let i = 0; i < 4; i++) tag(m, 4 + i * 2, 14, 17 - (i % 2)); m.box(3, 14, 18, 12, 14, 18, C.rope);
  candle(m, 2, 13, 3, 3); candle(m, 13, 13, 3, 2); candle(m, 12, 14, 3, 4); return m;
}
function pierDown(): VoxelModel {
  const m = new VoxelModel(30, 20, 4), s = stone(11);
  m.box(1, 3, 0, 14, 16, 1, stone(12, true)); m.cyl(7.5, 9.5, 2, 3, 4.4, (x, y, z) => (hh(x, y, z, 6) < 0.3 ? 0 : slab(13, 1.08)(x, y, z)));
  for (const [x, y, r] of [[16, 7, 3], [21, 12, 3], [26, 8, 2.4]]) { m.cyl(x, y, 0, 2, r, s); m.cyl(x + 0.5, y, 3, 3, r - 1, slab(14, 1.06)); }
  litter(m, 17, 10, 12, 8, 26, 21, slab(15, 0.95)); m.box(9, 17, 0, 12, 18, 0, paper); tag(m, 20, 17, 2); return m;
}
/** 積んだ長椅子：祈る者がいなくなり、扉の内を塞ぐために寄せられた。 */
function pews(): VoxelModel {
  const m = new VoxelModel(30, 16, 15), w = oak(5, C.timber.concat(C.wood));
  const bench = (x0: number, y0: number, z0: number, x1: number, back = true): void => { m.box(x0, y0, z0 + 3, x1, y0 + 3, z0 + 3, w); if (back) { m.box(x0, y0, z0 + 4, x1, y0, z0 + 7, (x, y, z) => (z === z0 + 5 && x % 5 ? 0 : w(x, y, z))); } for (const x of [x0, x1]) { m.box(x, y0, z0, x, y0 + 3, z0 + 8, w); m.put(x, y0, z0 + 9, shade(C.wood[2], 1.15)); } };
  bench(1, 3, 0, 24); bench(5, 9, 0, 28);
  // 逆さに載せた一つと、立てかけた一つ。
  m.box(3, 5, 9, 25, 8, 9, w); for (const x of [3, 25]) m.box(x, 5, 9, x, 8, 13, w); m.box(3, 8, 9, 25, 8, 12, (x, y, z) => (hh(x >> 2, 0, z, 3) < 0.25 ? 0 : w(x, y, z)));
  for (let i = 0; i < 12; i++) m.box(20 + i * 0.7, 12, i, 23 + i * 0.7, 13, i, w); m.box(8, 12, 4, 13, 12, 5, cloth(WINE)); sheet(m, 14, 13, 1, 4, 3, 5); litter(m, 14, 13, 13, 2, 8, 6, w, 1); return m;
}
/** 説教壇：螺旋の段と、鷲の書見台。手すりから、読み上げる名の長い巻紙が垂れる。 */
function pulpit(): VoxelModel {
  const m = new VoxelModel(22, 20, 34), s = slab(31);
  m.cyl(8, 9, 0, 1, 6, stone(31, true)); m.cyl(8, 9, 2, 12, 2.4, s); for (let z = 10; z < 15; z++) m.cyl(8, 9, z, z, 2.6 + (z - 10) * 0.9, s); m.cyl(8, 9, 15, 15, 6.6, s);
  for (let z = 16; z < 24; z++) for (let a = 0; a < 64; a++) { const t = (a / 64) * 6.283; if (t < 0.7 || t > 5.9) continue; const x = 8 + Math.cos(t) * 6.4, y = 9 + Math.sin(t) * 6.4; m.put(x, y, z, z === 23 || z === 16 ? shade(C.pale[2], 1.05) : a % 8 < 2 ? s(x, y, z) : (a % 8 === 5 && z > 17 && z < 22) ? gilt(x, y, z) : shade(C.paleDark[0], 0.72)); }
  for (let i = 0; i < 8; i++) { m.box(13 + (i % 2), 16 - i * 1.6, 0, 19, 18 - i * 1.6, i * 2, (x, y, z) => stone(33)(x, y, z)); } m.box(20, 2, 1, 20, 18, 22, (x, y, z) => (Math.abs(z - (18 - y) * 1.25 - 6) < 0.9 || (y % 5 === 0 && z < (18 - y) * 1.25 + 6) ? iron(x, y, z) : 0));
  m.box(7, 14, 24, 9, 14, 27, gilt); m.box(4, 14, 27, 12, 15, 28, gilt); m.box(5, 15, 29, 11, 15, 29, paper); for (let z = 5; z < 28; z++) for (let x = 6; x < 10; x++) m.put(x, 16, z, z % 3 === 0 && x > 6 && x < 9 ? 0x2a2622 : paper(x, 16, z)); m.box(6, 16, 0, 9, 18, 1, paper); candle(m, 2, 9, 24, 3); candle(m, 3, 12, 24, 2); return m;
}
/** 司教座：背の高い天蓋の椅子。座には衣の跡だけがある。脇に、引かれなかった札の箱。 */
function throne(): VoxelModel {
  const m = new VoxelModel(24, 20, 48), w = oak(41, C.timber);
  m.box(1, 2, 0, 22, 18, 1, stone(41, true)); m.box(3, 2, 2, 20, 14, 3, stone(42)); m.box(5, 3, 4, 18, 12, 9, w); m.box(6, 5, 10, 17, 12, 10, cloth(WINE)); m.box(5, 3, 10, 18, 4, 34, (x, y, z) => (y === 4 && x > 7 && x < 16 && z > 13 && z < 31 ? ((x + z) % 6 === 0 ? gilt(x, y, z) : cloth(WINE)(x, y, z)) : w(x, y, z)));
  for (const x of [4, 19]) { m.box(x, 3, 4, x, 12, 17, w); m.box(x, 11, 4, x, 12, 18, w); m.ell(x, 12, 18, 1, 1.4, 1.4, gilt); m.box(x, 3, 18, x, 4, 38, w); }
  for (let i = 0; i < 11; i++) m.box(4 + i * 0.7, 3, 35 + i, 19 - i * 0.7, 10 - (i >> 1), 35 + i, (x, y, z) => (y > 9 - (i >> 1) || i === 0 ? gilt(x, y, z) : w(x, y, z))); m.box(11, 5, 45, 12, 6, 47, gilt); for (let x = 5; x < 19; x += 2) m.put(x, 10, 34, gilt(x, 10, 34));
  m.box(10, 12, 4, 13, 17, 4, cloth(WINE)); m.box(9, 13, 2, 14, 17, 3, cloth(WINE)); m.box(19, 14, 2, 22, 17, 6, w); m.box(20, 15, 7, 21, 16, 7, VOID); for (let i = 0; i < 4; i++) tag(m, 19 + i, 18, 2 + (i % 2), true); sheet(m, 6, 5, 20, 5, 7, 4); return m;
}
/** 門の当番の表：横木に吊った札の列。字のある札は隅に寄り、白い札ばかりが残っている。 */
function rota(): VoxelModel {
  const m = new VoxelModel(34, 9, 32), w = oak(51, C.timber);
  for (const x of [2, 31]) { m.box(x, 3, 0, x + 1, 4, 29, w); m.box(x, 1, 0, x + 1, 7, 1, w); for (let i = 0; i < 5; i++) { m.put(x, 2 - (i > 2 ? 1 : 0), 6 - i, w(x, 2, i)); m.put(x, 5 + (i >> 1), 6 - i, w(x, 5, i)); } }
  m.box(1, 2, 28, 32, 5, 30, w); m.box(0, 1, 31, 33, 6, 31, w); for (const z of [22, 15, 8]) { m.box(3, 3, z, 30, 4, z, w); for (let x = 4; x < 30; x += 2) if (hh(x, 0, z, 5) < 0.86) tag(m, x, 5, z - 1 - (hh(x, 1, z, 5) < 0.3 ? 1 : 0), !(z === 22 && x > 20)); }
  sheet(m, 5, 5, 23, 8, 5, 3); m.box(3, 5, 7, 30, 5, 7, 0); litter(m, 17, 6, 13, 2, 9, 52, paper, 0); return m;
}

/** 夜を数えた石：縦四本に斜め一本の刻みが、面を埋めている。棺の蓋を立てた物。 */
function tally(): VoxelModel {
  const m = new VoxelModel(16, 9, 30), s = slab(61, 0.94);
  m.box(1, 1, 0, 14, 7, 1, stone(61, true)); m.box(2, 2, 2, 13, 6, 29, (x, y, z) => { const w = z > 22 ? 5.5 - (z - 22) * 0.45 : 5.5; return Math.abs(x - 7.5) > w || (z > 26 && hh(x, y, z, 6) < 0.4) || (x > 10 && z > 20 + (13 - x) * 1.6) ? 0 : s(x, y, z); });
  for (const y of [2, 6]) for (let r = 0; r < 4; r++) for (let g = 0; g < 2; g++) { const x0 = 3 + g * 5, z0 = 4 + r * 5; for (let z = 0; z < 4; z++) { for (const dx of [0, 1.4, 2.8]) if (m.get(x0 + dx, y, z0 + z)) m.put(x0 + dx, y, z0 + z, 0x4a4640); } for (let i = 0; i < 4; i++) if (m.get(x0 + i, y, z0 + i)) m.put(x0 + i, y, z0 + i, 0x38342f); }
  candle(m, 3, 7, 2, 1); candle(m, 12, 7, 2, 2); return m;
}
function tallyDown(): VoxelModel {
  const m = new VoxelModel(18, 26, 4), s = slab(61, 0.94);
  m.box(2, 1, 0, 15, 7, 1, stone(61, true)); m.box(3, 2, 2, 14, 6, 3, (x, y, z) => (z === 3 && hh(x, y, 0, 6) < 0.6 ? 0 : s(x, y, z)));
  m.box(3, 9, 0, 14, 23, 2, (x, y, z) => (Math.abs(y - 15 - (x - 8) * 0.35) < 0.8 || (y > 20 && Math.abs(x - 8.5) > 9 - (y - 18)) ? 0 : z === 2 && (y % 5 !== 0) && (x % 5 === 3 || x % 5 === 0) ? 0x4a4640 : s(x, y, z))); litter(m, 9, 13, 8, 11, 14, 62, s, 1); return m;
}
/** 空の棺台：門に据えられた者が寝かされるはずだった所。畳んだままの屍衣と、削られた名の札。 */
function bier(): VoxelModel {
  const m = new VoxelModel(34, 18, 16), s = slab(71);
  m.box(1, 2, 0, 32, 15, 1, stone(71, true)); m.box(4, 5, 2, 29, 12, 7, (x, y, z) => (z > 2 && z < 7 && (y === 12 || y === 5) && x % 6 !== 4 ? shade(C.paleDark[1], 0.62) : s(x, y, z))); m.box(3, 4, 8, 30, 13, 9, s); m.box(5, 6, 9, 28, 11, 9, (x, y, z) => shade(s(x, y, z), 0.7));
  m.box(6, 6, 10, 12, 11, 12, linen); m.box(6, 6, 13, 12, 11, 13, (x, y, z) => (x === 9 ? shade(C.stained[1], 1) : linen(x, y, z))); m.box(24, 6, 10, 27, 11, 11, linen); for (let x = 7; x < 12; x++) for (let z = 3; z < 10; z++) if (z > 2 + hh(x, 0, 0, 7) * 3) m.put(x, 14, z, linen(x, 14, z));
  for (const [x, y] of [[2, 3], [31, 3], [2, 14], [31, 14]]) { m.box(x, y, 2, x, y, 9, iron); m.box(x - 1, y - 1, 9, x + 1, y + 1, 9, iron); candle(m, x, y, 10, 1 + ((x + y) % 3)); } sheet(m, 14, 14, 4, 6, 4, 6); return m;
}
/** 閂のない門：両の扉は内へ開き、閂の受け金だけが空のまま光る。楣に、門の番を定めた言葉の板。 */
function gate(): VoxelModel {
  const m = new VoxelModel(64, 24, 54), s = stone(81), w = oak(82, C.timber);
  for (const x0 of [2, 49]) { m.box(x0, 6, 0, x0 + 12, 19, 3, stone(83, true)); m.box(x0 + 1, 7, 4, x0 + 11, 18, 38, s); m.box(x0, 6, 26, x0 + 12, 19, 27, slab(84, 1.05)); m.box(x0 + 3, 19, 8, x0 + 9, 19, 22, (x, y, z) => (z > 19 && Math.abs(x - x0 - 6) > 22 - z ? 0 : shade(s(x, y, z), 0.6))); m.box(x0 + 5, 18, 8, x0 + 7, 19, 16, slab(85, 0.9)); m.ell(x0 + 6, 19, 18, 1.4, 1.2, 1.6, slab(85, 0.95)); }
  // 楣と、段になった破風。左の肩は落ちている。
  m.box(1, 6, 39, 62, 19, 43, (x, y, z) => (z === 39 || z === 43 ? slab(86, 1.06)(x, y, z) : s(x, y, z))); for (let i = 0; i < 9; i++) m.box(6 + i * 3, 8, 44 + i, 57 - i * 3, 17, 44 + i, (x, y, z) => (x < 18 && hh(x >> 2, 0, z, 8) < 0.5 ? 0 : s(x, y, z)));
  m.box(20, 20, 40, 43, 20, 42, (x, _y, z) => (z === 41 && x % 3 ? 0x2a2622 : jit(C.gold, x, 0, z, 0.1)));
  // 内へ開いた扉。閂の受け金が二つずつ、空のまま。
  for (const [x, d] of [[15, 1], [48, -1]]) for (let i = 0; i < 15; i++) { const X = x + d * i * 0.42, y = 12 - i * 0.66; m.box(X, y, 1, X + d, y, 36, (a, b, z) => (z === 6 || z === 30 ? iron(a, b, z) : z > 33 && hh(i, 0, z, 9) < 0.4 ? 0 : w(i, b, z))); if (i === 8 || i === 13) { m.box(X, y + 1, 16, X + d * 2, y + 2, 21, iron); m.box(X + d, y + 2, 18, X + d * 2, y + 3, 21, 0); } }
  for (let x = 17; x < 47; x++) for (let y = 9; y < 19; y++) if (hh(x >> 1, y >> 1, 0, 3) < 0.7) m.put(x, y, 0, shade(pick(C.paleDark, x >> 2, y >> 2, 4), 0.9));
  for (let z = 30; z < 39; z++) for (const x of [22, 41]) m.put(x, 13, z, z % 2 ? C.iron : C.ironDark); return m;
}
/** 使われなかった腰掛け：毛布は畳まれたまま、埃だけが積もる。脇に、研ぎ減らした砥石と水桶。 */
function seat(): VoxelModel {
  const m = new VoxelModel(20, 14, 11), w = oak(91);
  m.box(3, 4, 5, 11, 10, 6, w); for (const [x, y] of [[3, 4], [11, 4], [3, 10], [11, 10]]) m.box(x, y, 0, x, y, 4, w); m.box(3, 7, 2, 11, 7, 2, w); m.box(4, 5, 7, 10, 9, 8, cloth(0x5a5e52)); m.box(4, 5, 9, 10, 9, 9, (x, y, z) => mix(cloth(0x5a5e52)(x, y, z), 0x9a9488, 0.55));
  m.cyl(16, 6, 0, 4, 2.6, (x, y, z) => (z === 2 ? iron(x, y, z) : w(x, y, z))); m.cyl(16, 6, 4, 4, 1.7, C.water); m.box(14, 11, 0, 18, 12, 2, slab(92, 0.8)); m.put(16, 11, 3, slab(92, 0.7)(1, 1, 1)); return m;
}
/** 火の絶えた灯の列：来るはずだった代わりの者の数だけ、鉄の柱に灯籠が並ぶ。 */
function lamps(): VoxelModel {
  const m = new VoxelModel(34, 8, 24);
  m.box(0, 2, 0, 33, 5, 1, stone(95, true)); for (let i = 0; i < 4; i++) { const x = 4 + i * 8, h = 15 + (i % 2) * 2, bent = i === 2 ? 2 : 0; m.box(x, 3, 2, x, 3, h - 6, iron); m.beam([x, 3, h - 6], [x + bent, 3 + bent * 0.6, h], 0.5, iron); const X = x + bent, y = 3 + (bent ? 1 : 0); m.box(X - 2, y - 2, h, X + 2, y + 2, h, iron); m.box(X - 1, y - 1, h + 1, X + 1, y + 1, h + 4, (a, b, z) => (a === X && b === y ? wax(a, b, z) : i === 1 ? 0 : jit(0x4a4f50, a, b, z, 0.12))); for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) m.box(X + a, y + b, h + 1, X + a, y + b, h + 4, iron); m.box(X - 2, y - 2, h + 5, X + 2, y + 2, h + 5, iron); m.put(X, y, h + 6, C.iron); } return m;
}

/** 骨の棚：聖者の名ごとに分けた棚。入れ替えられ、どの段も札と中身が合わない。 */
function shelf(): VoxelModel {
  const m = new VoxelModel(32, 12, 33), s = stone(101, true);
  m.box(0, 1, 0, 31, 10, 1, s); m.box(1, 2, 2, 30, 9, 28, (x, y, z) => (y > 3 && x > 3 && x < 28 && x !== 15 && x !== 16 && z % 9 !== 1 && z < 28 ? 0 : s(x, y, z))); m.box(0, 1, 28, 31, 10, 29, slab(102)); for (let x = 2; x < 30; x++) if (Math.abs(((x + 1) % 8) - 4) < 3) m.box(x, 3, 30, x, 8, 30 + (Math.abs(((x + 1) % 8) - 4) < 1.5 ? 2 : 0), slab(103, 0.95));
  for (const x0 of [4, 17]) for (const z0 of [2, 11, 20]) { m.box(x0, 4, z0, x0 + 10, 4, z0 + 7, VOID); const k = hh(x0, 0, z0, 4); if (k < 0.55) for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) skull(m, x0 + i * 4 - (r % 2 ? 0 : 0), 8, z0 + r * 4); else for (let z = z0; z < z0 + 7; z++) for (let x = x0; x < x0 + 11; x++) if (hh(x, 0, z, 6) < 0.93 - (z - z0) * 0.06) { m.box(x, 5, z, x, 7, z, (a, b, c) => shade(bone(a, b, c), (a + c) % 2 ? 0.72 : 1)); m.put(x, 8, z, (x + z) % 3 === 0 ? shade(C.bone, 0.5) : bone(x, 8, z)); } m.box(x0 + 3, 10, z0 - 1, x0 + 7, 10, z0 - 1, (x) => (x % 2 ? 0x2a2622 : 0xa79c7b)); }
  candle(m, 2, 9, 30, 2); candle(m, 29, 9, 30, 3); return m;
}
function shelfDown(): VoxelModel {
  const m = new VoxelModel(36, 22, 4), s = stone(101, true);
  m.box(1, 1, 0, 33, 8, 1, s); m.box(2, 2, 2, 31, 7, 3, (x, y, z) => (hh(x >> 1, y >> 1, z, 7) < 0.45 ? 0 : s(x, y, z))); litter(m, 18, 13, 16, 8, 26, 104, s); litter(m, 17, 14, 15, 7, 46, 105, bone, 1);
  for (let i = 0; i < 9; i++) { const x = 3 + Math.floor(hh(i, 0, 0, 9) * 28), y = 10 + Math.floor(hh(i, 1, 0, 9) * 10); m.box(x, y - 1, 0, x + 2, y, 2, bone); m.put(x, y, 1, VOID); m.put(x + 2, y, 1, VOID); } return m;
}
/** 聖遺物台：三人の聖者の、持ち物の台。台の形は同じで、上の聖遺物箱が違う。 */
function plinth(m: VoxelModel, s0: number, broken = false): void {
  m.box(1, 1, 0, 16, 16, 1, stone(s0, true)); m.box(2, 2, 2, 15, 15, 2, slab(s0)); if (broken) return; m.box(4, 4, 3, 13, 13, 12, (x, y, z) => ((x === 4 || x === 13 || y === 4 || y === 13) && z > 4 && z < 11 && (x > 5 && x < 12 || y > 5 && y < 12) ? (z === 8 ? gilt(x, y, z) : 0x3a4b55) : slab(s0 + 1)(x, y, z))); m.box(3, 3, 13, 14, 14, 14, slab(s0 + 2, 1.05)); m.box(3, 14, 3, 14, 15, 13, (x, y, z) => (z > 13 - (x % 3) || x < 5 || x > 12 || (y === 14) ? 0 : z < 6 + hh(x, 0, 0, s0) * 3 ? 0 : cloth(WINE)(x, y, z)));
}
function helm(): VoxelModel {
  const m = new VoxelModel(18, 18, 36); plinth(m, 111);
  // 胸から上の像の形の箱に、本物の兜がかぶせてある。
  m.ell(8.5, 8.5, 17, 5.4, 3.8, 4, gilt); m.cyl(8.5, 8.5, 20, 22, 1.8, gilt); m.ell(8.5, 8.8, 25, 2.8, 3, 3.4, bone); m.ell(8.5, 8.5, 27, 4.2, 4.4, 4.6, (x, y, z) => (z < 25 && y > 8 ? 0 : z === 26 ? gilt(x, y, z) : iron(x, y, z))); m.box(8, 12, 23, 9, 12, 27, iron); m.put(7, 11, 24, VOID); m.put(10, 11, 24, VOID); m.box(8, 5, 31, 9, 11, 32, gilt); m.box(4, 13, 15, 13, 13, 16, (x) => (x % 3 ? 0x7a2a28 : C.gold)); return m;
}
function lamp(): VoxelModel {
  const m = new VoxelModel(18, 18, 38); plinth(m, 121);
  // 塔の形の灯籠。中の火は絶えていない。
  m.box(4, 4, 15, 13, 13, 15, gilt); for (const [x, y] of [[5, 5], [12, 5], [5, 12], [12, 12]]) { m.box(x, y, 16, x, y, 27, gilt); m.put(x, y, 28, C.gold); m.put(x, y, 29, C.gold); } m.box(6, 6, 16, 11, 11, 24, (x, y, z) => (x > 6 && x < 11 && y > 6 && y < 11 ? (z < 20 ? wax(x, y, z) : 0xe8a040) : (z > 22 || z < 17) ? gilt(x, y, z) : 0xb87a30)); for (let i = 0; i < 8; i++) m.box(4 + i * 0.6, 4 + i * 0.6, 25 + i, 13 - i * 0.6, 13 - i * 0.6, 25 + i, (x, y, z) => ((x + y + z) % 4 === 0 ? 0x3a4b55 : gilt(x, y, z))); m.box(8, 8, 33, 9, 9, 36, gilt); m.light(8, 11, 21, 60); return m;
}
function sword(): VoxelModel {
  const m = new VoxelModel(18, 18, 42); plinth(m, 131);
  // 切っ先を下にして立てた剣と、柄を握ったままの骨の手。
  m.box(6, 6, 15, 11, 11, 16, gilt); m.box(8, 8, 17, 9, 9, 30, (x, y, z) => jit(x === 8 ? 0x9aa0a8 : 0x72777f, x, y, z, 0.05)); m.box(4, 8, 31, 13, 9, 32, gilt); m.box(8, 8, 33, 9, 9, 37, cloth(0x4a3426)); m.ell(8.5, 8.5, 39, 1.6, 1.6, 1.6, gilt); m.box(7, 7, 33, 10, 10, 35, (x, y, z) => ((x + y + z) % 2 && z === 33 ? 0 : bone(x, y, z))); m.beam([10, 10, 33], [13, 13, 22], 0.9, bone); m.beam([13, 13, 22], [12, 12, 15], 0.9, bone); for (const x of [4, 13]) { m.box(x, 5, 15, x, 5, 27, gilt); m.box(x, 12, 15, x, 12, 27, gilt); m.box(x, 6, 27, x, 11, 27, gilt); } return m;
}
function casketDown(): VoxelModel {
  const m = new VoxelModel(24, 24, 4); m.box(4, 4, 0, 19, 19, 1, stone(111, true)); m.box(6, 6, 2, 15, 15, 3, (x, y, z) => (hh(x >> 1, y >> 1, z, 4) < 0.5 ? 0 : slab(112)(x, y, z))); litter(m, 12, 12, 11, 11, 20, 141, slab(113)); litter(m, 13, 14, 10, 9, 16, 142, gilt, 1); litter(m, 12, 15, 9, 8, 14, 143, bone, 1); return m;
}
/** 癒えた者の納め物：不要になった杖と副え木、蝋で作った手足。 */
function votive(): VoxelModel {
  const m = new VoxelModel(28, 16, 25), w = oak(151);
  for (const x of [2, 25]) m.box(x, 3, 0, x, 4, 21, oak(152, C.timber)); m.box(1, 3, 20, 26, 4, 21, oak(152, C.timber)); m.box(1, 3, 11, 26, 3, 11, oak(152, C.timber));
  for (let i = 0; i < 6; i++) { const x = 4 + i * 4, z = 17 + (i % 3); m.beam([x, 9 - (i % 2), 0], [x + (i % 2 ? 1 : -1), 5, z], 0.5, w); m.box(x - 2, 5, z + 1, x + 1, 5, z + 1, w); if (i % 2) m.box(x - 1, 5, z - 6, x + 1, 5, z - 6, w); }
  for (let i = 0; i < 5; i++) { const x = 4 + i * 5; m.box(x, 5, 14 + (i % 2), x, 5, 19, C.rope); if (i % 2) { m.box(x - 1, 5, 9, x, 6, 14, wax); m.box(x - 2, 5, 7, x + 1, 6, 8, wax); } else { m.box(x, 5, 8, x + 1, 6, 14, wax); m.box(x, 5, 7, x + 1, 9, 7, wax); } }
  for (let i = 0; i < 16; i++) { const x = 3 + hh(i, 0, 0, 7) * 21, y = 8 + hh(i, 1, 0, 7) * 6; m.beam([x, y, 0.4], [x + 4, y + 2 - hh(i, 2, 0, 7) * 4, 1 + (i % 3)], 0.5, i % 3 ? w : wax); } candle(m, 14, 13, 1, 3); candle(m, 17, 14, 0, 2); candle(m, 11, 14, 0, 4); return m;
}

/** 削られた名の石：番人の名が一行ずつ。どの行も鑿で潰してある。 */
function names(): VoxelModel {
  const m = new VoxelModel(24, 10, 40), s = slab(161, 0.8), raw = 0xc4beb0;
  m.box(1, 1, 0, 22, 8, 1, stone(161, true)); m.box(3, 2, 2, 20, 7, 39, (x, y, z) => { if (z > 31 && Math.hypot(x - 11.5, (z - 31) * 1.1) > 8.6) return 0; if (y === 7 || y === 2) { const e = Math.min(x - 3, 20 - x); if (e < 1) return shade(s(x, y, z), 1.12); if (z > 5 && z < 33 && z % 4 !== 1 && x > 4 && x < 19 - hh(z >> 2, y, 0, 5) * 4) return hh(x, y, z, 4) < 0.42 ? jit(raw, x, y, z, 0.06) : shade(s(x, y, z), hh(x, y, z, 6) < 0.4 ? 0.5 : 0.8); } return s(x, y, z); });
  litter(m, 11, 8, 10, 1, 8, 162, () => raw, 1); return m;
}
function namesDown(): VoxelModel {
  const m = new VoxelModel(26, 30, 4), s = slab(161, 0.8); m.box(2, 1, 0, 23, 8, 1, stone(161, true)); m.box(4, 2, 2, 21, 7, 3, (x, y, z) => (z > 1 + hh(x >> 1, y, 0, 5) * 3 ? 0 : s(x, y, z)));
  m.box(3, 10, 0, 21, 27, 2, (x, y, z) => (Math.abs(y - 18 + (x - 12) * 0.5) < 1 || Math.abs(x - 13 - (y - 18) * 0.3) < 0.8 || (y > 22 && Math.abs(x - 12) > 32 - y) ? 0 : z === 2 && y % 4 && hh(x, y, 0, 4) < 0.4 ? 0xc4beb0 : s(x, y, z))); litter(m, 13, 16, 12, 12, 18, 163, s, 1); return m;
}
/** 白い札の箱：引く前から、どれも同じ字だった。 */
function lots(): VoxelModel {
  const m = new VoxelModel(22, 20, 14), w = oak(171);
  m.box(4, 4, 0, 17, 12, 8, (x, y, z) => (x > 4 && x < 17 && y > 4 && y < 12 && z > 1 ? 0 : z === 2 || z === 7 ? iron(x, y, z) : w(x, y, z))); m.box(4, 2, 8, 17, 3, 13, (x, y, z) => (x === 7 || x === 14 ? iron(x, y, z) : w(x, y, z)));
  const t = (x: number, y: number, z: number): number => jit(pick([0xb8a678, 0xc2b185, 0xa99769], x, y >> 1, z), x, y, z, 0.05); m.box(5, 5, 2, 16, 11, 8, t); m.ell(10.5, 8, 8, 5, 3.4, 3, (x, y, z) => ((x + y * 2 + z) % 4 === 0 ? shade(t(x, y, z), 0.6) : t(x, y, z))); for (let i = 0; i < 26; i++) { const x = 1 + hh(i, 0, 0, 8) * 18, y = 12 + hh(i, 1, 0, 8) * 6; if (i % 2) m.box(x, y, 0, x + 2, y, i % 5 ? 0 : 1, t); else m.box(x, y, 0, x, y + 2, i % 5 ? 0 : 1, t); } return m;
}
/** 石工の台：削りかけの札と、研いだ鑿が背の順に並ぶ。下は石の粉で白い。 */
function bench(): VoxelModel {
  const m = new VoxelModel(30, 16, 16), w = oak(181, C.timber.concat(C.wood)); m.box(2, 3, 8, 27, 11, 9, w); for (const [x, y] of [[3, 4], [26, 4], [3, 10], [26, 10]]) m.box(x, y, 0, x + 1, y, 7, w); m.box(3, 7, 3, 26, 7, 3, w);
  m.box(4, 4, 10, 14, 9, 11, slab(182, 0.85)); for (let x = 5; x < 14; x++) if (x % 2) m.put(x, 8, 11, 0x38342f); for (let i = 0; i < 6; i++) m.box(17 + i * 1.6, 5, 10, 17 + i * 1.6, 8 + (i >> 1), 10, i % 2 ? iron : (x, y, z) => jit(0x8a8c94, x, y, z, 0.1)); m.box(20, 9, 10, 23, 11, 12, oak(183)); m.box(21, 10, 12, 21, 10, 13, oak(183)); candle(m, 16, 4, 10, 2, true); for (let y = 11; y < 15; y++) for (let x = 2; x < 28; x++) if (hh(x, y, 0, 6) < 0.6) m.put(x, y, 0, jit(0xa8a294, x, y, 0, 0.08)); litter(m, 14, 12, 12, 3, 12, 184, slab(182, 0.95), 1); return m;
}
/** まだ名のない石：足場を組んで、次の者のために磨いてある。 */
function blank(): VoxelModel {
  const m = new VoxelModel(36, 18, 50), s = slab(191, 1.02), w = oak(192, C.timber.concat(C.woodGrey));
  m.box(4, 3, 0, 31, 13, 2, stone(191, true)); m.box(7, 5, 3, 28, 11, 46, (x, y, z) => (z > 36 && Math.hypot(x - 17.5, z - 36) > 10.6 ? 0 : y === 11 && x > 8 && x < 27 && z > 6 && z < 40 && !(z > 36 && Math.hypot(x - 17.5, z - 36) > 9) ? jit(0xb9b4a6, x, y, z, 0.02) : s(x, y, z)));
  for (const x of [2, 33]) m.box(x, 14, 0, x, 14, 44, w); for (const z of [14, 30]) { m.box(1, 14, z, 34, 14, z, w); m.box(3, 13, z + 1, z > 20 ? 16 : 32, 15, z + 1, w); } for (let z = 0; z < 30; z += 3) m.box(5, 16, z, 8, 16, z, w); m.box(4, 16, 0, 4, 16, 31, w); m.box(9, 16, 0, 9, 16, 31, w); m.box(26, 13, 16, 28, 15, 18, oak(193)); m.box(13, 12, 34, 13, 12, 36, 0x5a564e); candle(m, 30, 14, 15 + 1, 2, true); litter(m, 17, 14, 14, 2, 9, 194, s, 1); return m;
}

const MAKE: Readonly<Record<number, () => VoxelModel>> = {
  [H.pier]: pier, [H.pierDown]: pierDown, [H.pews]: pews, [H.pulpit]: pulpit, [H.throne]: throne, [H.rota]: rota, [H.tally]: tally, [H.tallyDown]: tallyDown, [H.bier]: bier, [H.gate]: gate, [H.seat]: seat, [H.lamps]: lamps,
  [H.shelf]: shelf, [H.shelfDown]: shelfDown, [H.helm]: helm, [H.lamp]: lamp, [H.sword]: sword, [H.casketDown]: casketDown, [H.votive]: votive, [H.names]: names, [H.namesDown]: namesDown, [H.lots]: lots, [H.bench]: bench, [H.blank]: blank,
};
export function cityhold(v: number): VoxelModel {
  const f = MAKE[v]; if (!f) throw new Error(`cityhold:${v} の形がない`);
  return f();
}
