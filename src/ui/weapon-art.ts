// 武器の絵（一辺 28）。手に持つ立体を縮めると柄ばかりが目立つので、刃や頭を実物より大きく、柄を短く描く。
import { type Cut, inside, type Ramp4 } from './cut';
import { heater, N } from './skill-art';

type Pt = readonly [number, number];
/** 斜めに立てた武器の座標から、画素の座標へ。a は柄尻から先へ（-24〜24）、b は右下への幅。 */
const at = (a: number, b: number): Pt => [13.5 + (a + b) / 2, 13.5 + (b - a) / 2];
/** 斜めの座標で置く面。t を渡すと、左上の縁・上の面・下の面・右下の縁に塗り分ける。 */
const face = (p: Cut, q: readonly Pt[], c: Ramp4 | number, line = 1, mid = 0): void => {
  const s = q.map(([a, b]) => at(a, b)); if (typeof c === 'number') { p.facet(s, c, line); return; }
  const on = (x: number, y: number): boolean => inside(s, x, y);
  p.shape((x, y) => { if (!on(x, y)) return -1; const b = x + y - 27; return !on(x - 1, y - 1) || !on(x - 1, y) && !on(x, y - 1) ? c[0] : b < mid ? c[1] : !on(x + 1, y + 1) ? c[3] : c[2]; }, line);
};
const pole = (p: Cut, a0: number, a1: number, t: Ramp4, w = 1.7): void => { p.shape((x, y) => { const a = x - y, b = x + y - 27; return a < a0 || a > a1 || Math.abs(b) > w ? -1 : b < -0.5 ? t[0] : b < 0.5 ? t[1] : t[2]; }); };
const knob = (p: Cut, a: number, b: number, r: number, t: Ramp4): void => { const [x, y] = at(a, b); p.orb(x, y, r, t); };
const wrap = (p: Cut, a0: number, a1: number, t: Ramp4, w = 2.6): void => face(p, [[a0, -w], [a1, -w], [a1, w], [a0, w]], t);
/** 両刃の剣身。中ほどに一本の稜。 */
const blade = (p: Cut, a0: number, a1: number, w: number, t: Ramp4 = N.steel, w1 = w): void => { face(p, [[a0, -w], [a1 - w1 * 1.6, -w1], [a1, 0], [a1 - w1 * 1.6, w1], [a0, w]], t); p.shape((x, y) => { const a = x - y, b = x + y - 27; return b === 0 && a > a0 + 1 && a < a1 - w1 * 2 ? t[0] : -1; }, 0); };
const hilt = (p: Cut, a: number, w: number, t: Ramp4, grip: Ramp4 = N.wood, l = 11): void => { pole(p, a - l, a, grip); face(p, [[a - 1.6, -w], [a + 1.6, -w], [a + 1.6, w], [a - 1.6, w]], t); knob(p, a - l - 1.5, 0, 2, t); };
const star = (p: Cut, x: number, y: number, c: number): void => { p.dot(x - 1, y, c, 3, 1); p.dot(x, y - 1, c, 1, 3); };
const band = (p: Cut, a0: number, a1: number, c: number, w = 1.7): void => { p.shape((x, y) => { const a = x - y, b = x + y - 27; return a >= a0 && a <= a1 && Math.abs(b) <= w ? c : -1; }, 0); };
const IRON: Ramp4 = [0x8c9098, 0x5e626e, 0x3e414e, 0x262833], SILVER: Ramp4 = N.steel, DARK: Ramp4 = [0x74605a, 0x4c3a38, 0x32262a, 0x1f181c];
/** 弓。背は左上、弦は右下。grip の a から両端へ反る。hook なら端が前へ返る。 */
const bow = (p: Cut, t: Ramp4, w: number, bulge: number, hook: number, tips: Ramp4 | null = null, half = 22): void => {
  p.shape((x, y) => (x + y - 27 === 8 && Math.abs(x - y) < half - 2 ? N.bone[0] : -1));
  p.shape((x, y) => { const a = x - y, b = x + y - 27, k = Math.abs(a) / half; if (k > 1) return -1; const m = 9 - bulge * (1 - k * k) - (k > 0.8 ? (k - 0.8) * hook * 5 : 0), h = w * (1.15 - k * 0.55), d = b - m, T = tips && k > 0.72 ? tips : t; return Math.abs(d) > h ? -1 : d < -h * 0.3 ? T[0] : d < h * 0.45 ? T[1] : T[2]; });
};
/** 弓の握り。b は弓の中ほどの幅の位置。 */
const grip = (p: Cut, b: number, t: Ramp4, w: number): void => { p.shape((x, y) => { const a = x - y, v = x + y - 27 - b; return Math.abs(a) > 4 || Math.abs(v) > w ? -1 : v < -w * 0.3 ? t[0] : v < w * 0.45 ? t[1] : t[2]; }, 0); };
/** 頭の先が輪に巻いた杖。 */
const crook = (p: Cut, t: Ramp4, cx: number, cy: number, r: number, w: number): void => { p.shape((x, y) => { const u = x - cx, v = y - cy, d = Math.hypot(u, v); if (d > r || d < r - w) return -1; const ang = Math.atan2(v, u); return ang > 0.5 && ang < 2.3 ? -1 : d > r - w * 0.4 ? (u + v < 0 ? t[0] : t[1]) : u + v < 0 ? t[1] : t[2]; }); };

export const WEAPON: Record<string, (p: Cut) => void> = {
  // ───── 剣と盾
  sword0(p) { p.orb(19.5, 19.5, 7.4, N.wood); p.ring(19.5, 19.5, 7.4, 1.6, (x, y) => (x + y < 37 ? IRON[0] : IRON[2])); p.orb(20.5, 20.5, 2, IRON); blade(p, -7, 20, 4, IRON, 3); hilt(p, -8, 5, N.wood, N.wood, 9); },
  sword1(p) { heater(p, 20.5, 18, SILVER, N.blood, N.gold, 5.4); face(p, [[-6, -3], [8, -2], [18, -3], [26, -6], [24, 1], [20, 5.4], [14, 6.6], [6, 4.4], [-6, 2.4]], SILVER, 1, 1); hilt(p, -7, 5, IRON); },
  sword2(p) { heater(p, 20, 17.5, N.bone, N.blood, SILVER, 6.2); blade(p, -7, 23, 3.4); hilt(p, -8, 7, N.bone); },
  sword3(p) { heater(p, 19.5, 17, N.gold, N.blue, N.gold, 7); blade(p, -7, 24, 4.4, SILVER, 3.4); band(p, -4, 8, N.gold[1], 0.5); hilt(p, -8, 9, N.gold); },
  // ───── 両手武器
  great0(p) { pole(p, -24, 20, N.wood); face(p, [[8, 1], [7, 6], [1, 13], [5, 16.4], [11, 17.4], [17, 16.4], [22, 12], [16.5, 6], [16, 1]], IRON, 1, 8); face(p, [[1, 13], [5, 16.4], [11, 17.4], [17, 16.4], [22, 12], [20.4, 10.4], [16, 13.6], [11, 14.4], [6, 13.6], [2.6, 11]], N.steel[0], 0); face(p, [[7, -4], [17, -4], [17, 1.6], [7, 1.6]], IRON); },
  great1(p) { blade(p, -8, 25, 4, SILVER, 3.4); for (const s of [-1, 1]) face(p, [[-3, s * 3.4], [2, s * 8], [1, s * 3.4]], N.steel[1]); pole(p, -22, -9, DARK); face(p, [[-10.6, -10], [-7.4, -10], [-7.4, 10], [-10.6, 10]], IRON); knob(p, -22.5, 0, 2.6, IRON); },
  great2(p) { pole(p, -24, 12, N.wood); face(p, [[3, 1], [-1, 9], [2, 14], [7, 15.6], [12, 14], [15, 9], [11, 1]], SILVER, 1, 7); face(p, [[-1, 9], [2, 14], [7, 15.6], [12, 14], [15, 9], [13.6, 8.4], [11, 11.6], [7, 13], [3, 11.6], [0.6, 8.4]], N.steel[0], 0); face(p, [[3, -1], [-1, -11], [6, -7], [10, -1]], SILVER, 1, -20); face(p, [[2, -2.4], [12, -2.4], [12, 2.4], [2, 2.4]], IRON); face(p, [[11, -2], [14, -4], [25, 0], [14, 4], [11, 2]], SILVER); wrap(p, -5, -1, N.blood, 3); },
  great3(p) { pole(p, -24, 20, DARK); for (const s of [-1, 1]) { face(p, [[7, s], [3, s * 9], [1, s * 13], [10, s * 15], [19, s * 13], [17, s * 9], [13, s]], s < 0 ? [N.steel[0], N.steel[1], N.steel[1], N.steel[1]] : [N.steel[1], N.steel[2], N.steel[2], N.steel[3]], 1, 0); face(p, [[1, s * 13], [10, s * 15], [19, s * 13], [18.4, s * 10.6], [10, s * 12.4], [1.8, s * 10.6]], N.steel[0], 0); } face(p, [[5, -4], [15, -4], [15, 4], [5, 4]], N.gold); wrap(p, 18, 21, N.gold); knob(p, -23, 0, 2.2, N.gold); },
  // ───── 槍
  spear0(p) { pole(p, -24, 4, N.wood); face(p, [[3, -9], [6, -9], [6, 9], [3, 9]], IRON); for (const b of [-8, 0, 8]) face(p, [[4, b - 1.6], [18, b - 1.6], [23, b], [18, b + 1.6], [4, b + 1.6]], IRON, 1, b); },
  spear1(p) { pole(p, -24, 6, N.wood); face(p, [[4, -1.6], [9, -5], [24, 0], [9, 5], [4, 1.6]], SILVER); wrap(p, 1, 4, IRON); },
  spear2(p) { pole(p, -24, 0, DARK); face(p, [[1, -9.4], [5, -8], [9, -5.6], [25, 0], [9, 5.6], [5, 8], [1, 9.4], [3, 2], [3, -2]], SILVER); wrap(p, -7, 0, N.blood, 4); band(p, -1, 1, N.gold[1], 3); },
  spear3(p) { pole(p, -24, 4, N.bone); for (const s of [-1, 1]) face(p, [[3, s * 1], [4, s * 10], [18, s * 10], [21, s * 7.4], [16, s * 7], [7, s * 6.6], [7, s]], N.gold, 1, s * 9); face(p, [[4, -2], [12, -3.4], [25, 0], [12, 3.4], [4, 2]], N.gold); wrap(p, -4, 2, N.blue, 3.4); },
  // ───── 鈍器
  mace0(p) { pole(p, -24, 18, N.wood); face(p, [[4, -13], [18, -13], [18, 13], [4, 13]], IRON); face(p, [[4, -5], [18, -5], [18, 5], [4, 5]], N.wood); },
  mace1(p) { pole(p, -24, 18, N.wood); face(p, [[7, 0], [6, 9], [1, 17], [11, 12], [16, 4], [16, 0]], SILVER, 1, 8); face(p, [[7, 0], [5, -11], [18, -11], [16, 0]], IRON); face(p, [[8, -2.8], [16, -2.8], [16, 2.8], [8, 2.8]], N.gold); },
  mace2(p) { pole(p, -24, 4, DARK); const [x, y] = at(12, 0); for (let i = 0; i < 8; i++) { const c = Math.cos(i * 0.7854), s = Math.sin(i * 0.7854), q = (r: number, w: number): Pt => [x + c * r - s * w, y + s * r + c * w]; p.facet([q(4, -2.8), q(9.6, 0), q(4, 2.8)], c + s < 0.2 ? N.steel[0] : N.steel[1]); } p.orb(x, y, 5.6, IRON); wrap(p, -1, 2, IRON); },
  mace3(p) { pole(p, -24, 2, IRON); for (const s of [-1, 1]) { face(p, [[3, s], [5, s * 7], [9, s * 11], [15, s * 11], [19, s * 7], [21, s]], s < 0 ? [N.steel[0], N.steel[1], N.steel[1], N.steel[1]] : [N.steel[1], N.steel[2], N.steel[2], N.steel[3]]); face(p, [[4, s], [6, s * 4.4], [10, s * 6.6], [14, s * 6.6], [18, s * 4.4], [20, s]], s < 0 ? N.steel[0] : N.steel[1]); } face(p, [[1, -2.6], [22, -2.6], [22, 2.6], [1, 2.6]], N.gold); knob(p, 22, 0, 2, N.gold); wrap(p, -3, 0, N.gold, 3); knob(p, -23, 0, 2.2, N.gold); },
  // ───── 弓
  bow0(p) { bow(p, N.wood, 3, 9, 0, null, 18); grip(p, 0, DARK, 2.8); },
  bow1(p) { bow(p, [0xd0a468, 0x9a6e42, 0x684630, 0x3c2820], 2, 13, -4); grip(p, -4, DARK, 2); },
  bow2(p) { bow(p, DARK, 3.4, 15, 6, N.bone); grip(p, -6, N.blood, 3); },
  bow3(p) { bow(p, N.blue, 3.2, 15, 9, N.gold); grip(p, -6, N.gold, 3); },
  // ───── 祭具
  rite0(p) { crook(p, N.wood, 18.5, 8.5, 7.4, 3); pole(p, -24, 2, N.wood); wrap(p, -4, -1, N.bone); },
  rite1(p) { pole(p, -24, 12, N.wood); p.facet([[16.5, 5.5], [24.5, 5.5], [24.5, 7.5], [16.5, 7.5]], IRON[0]); p.facet([[17.5, 1.5], [23.5, 1.5], [24.5, 5.5], [16.5, 5.5]], IRON[1]); p.facet([[16.5, 7.5], [24.5, 7.5], [24.5, 15.5], [16.5, 15.5]], N.flame[1]); p.paint([[18.5, 9.5], [21.5, 9.5], [21.5, 15.5], [18.5, 15.5]], N.flame[0]); for (const x of [17, 24]) p.dot(x, 8, IRON[2], 1, 8); p.facet([[15.5, 15.5], [25.5, 15.5], [25.5, 17.5], [15.5, 17.5]], IRON[1]); },
  rite2(p) { pole(p, -24, 20, DARK); for (const [x, y] of [[23, 6], [22, 8], [23, 10]]) p.dot(x, y, N.gold[0], 1, 2); p.orb(21, 17, 5.4, N.gold); p.shape((x, y) => (y === 16 && Math.abs(x - 21) < 5 ? N.gold[3] : -1), 0); for (const x of [19, 22]) p.dot(x, 18, N.flame[1], 1, 2); p.facet([[18.5, 10.5], [23.5, 10.5], [24.5, 12.5], [17.5, 12.5]], N.gold[1]); },
  rite3(p) { crook(p, N.gold, 18.5, 8.5, 7.6, 2.6); star(p, 18, 9, N.holy[0]); pole(p, -24, 2, N.bone); knob(p, 1, 0, 2.6, N.gold); wrap(p, -6, -4, N.gold); },
  // ───── 固有
  thousand(p) { for (const [a, b, t] of [[14, -9, N.gold], [2, 9, N.gold], [16, 8, N.bone], [0, -9, N.bone]] as const) { face(p, [[a - 1.6, 0], [a + 1.6, 0], [a + 1.6, b], [a - 1.6, b]], t); knob(p, a, b, 2, t); } blade(p, -10, 25, 4.4, SILVER, 3.4); hilt(p, -10, 8, N.gold); },
  headsman(p) { face(p, [[-9, -5], [23, -6.4], [23, 6.4], [-9, 5]], IRON); face(p, [[-9, 3], [23, 4.4], [23, 6.4], [-9, 5]], N.blood[1], 0); for (const [a, b] of [[17, -3], [10, 1], [18, 1]] as const) { const [x, y] = at(a, b); p.dot(Math.round(x), Math.round(y), N.blood[1], 2, 1); } hilt(p, -10, 7, IRON, DARK); },
  furrow(p) { pole(p, -24, 8, N.wood); face(p, [[-14, 1], [0, 9], [4, 7], [-6, 1]], N.wood); face(p, [[3, -5], [12, -9], [25, 0], [12, 10], [6, 7], [3, 3]], IRON); face(p, [[25, 0], [12, 10], [10, 8.4], [20, 0]], N.steel[0], 0); },
  hedge(p) { const t: Ramp4 = [0xa8b86a, 0x6c8044, 0x45562f, 0x2c3823]; for (const [a, s] of [[-12, 1], [-5, -1], [2, 1], [9, -1]] as const) face(p, [[a - 2, 0], [a + 7, s * 9], [a + 3, 0]], t); pole(p, -24, 10, t, 2.4); face(p, [[8, -3], [12, -4.4], [25, 0], [12, 4.4], [8, 3]], N.bone); },
  longnail(p) { const t: Ramp4 = [0xa89080, 0x74584e, 0x4e3836, 0x30242a]; face(p, [[-17, -4], [25, 0], [-17, 4]], t); face(p, [[-23, -8], [-17, -8], [-17, 8], [-23, 8]], t); },
  clapper(p) { pole(p, -22, 8, IRON, 2.4); p.ring(...at(-21, 0), 3.6, 1.8, IRON[0], 1); face(p, [[2, -3], [8, -8], [16, -8], [22, -4], [24, 0], [22, 4], [16, 8], [8, 8], [2, 3]], N.gold); band(p, 6, 7, N.gold[3], 7); },
  judge(p) { pole(p, -22, 18, IRON); face(p, [[4, -14], [19, -14], [19, 14], [4, 14]], N.gold); face(p, [[4, -8], [19, -8], [19, 8], [4, 8]], N.holy, 1, 0); const [x, y] = at(11.5, 0); p.dot(Math.round(x), Math.round(y) - 3, N.gold[3], 1, 7); p.dot(Math.round(x) - 2, Math.round(y) - 1, N.gold[3], 5, 1); knob(p, -23, 0, 2.2, N.gold); },
  murder(p) { const t: Ramp4 = [0x7884a4, 0x424a68, 0x2a2e46, 0x191b2c]; for (const s of [-1, 1]) for (const i of [3, 2, 1, 0]) face(p, [[s * (i * 4.6), -5 + i * 1.8], [s * (2 + i * 5), -12 + i * 2.8], [s * (8 + i * 4.8), -15 + i * 4.4], [s * (7 + i * 4.6), -2 + i * 2.4]], t, 1, -11 + i * 3); bow(p, N.wood, 1.8, 13, 0); },
  starfall(p) { bow(p, [0xe8f0f4, 0x88a8d8, 0x4a5f9c, 0x2c3462], 3, 15, 9, N.gold); const [x, y] = at(0, -6); p.spark(Math.round(x), Math.round(y), 4, N.holy[1], N.holy[0], 1); star(p, 21, 21, N.holy[1]); p.dot(16, 24, N.holy[2]); },
  vigil(p) { pole(p, -24, 4, IRON); face(p, [[2, -12], [5, -12], [5, 12], [2, 12]], IRON); for (const b of [-9, 0, 9]) { const [x, y] = at(9, b); p.facet([[x - 1.6, y - 1.5], [x + 1.6, y - 1.5], [x + 1.6, y + 3.5], [x - 1.6, y + 3.5]], N.bone[0]); p.facet([[x - 2, y - 2], [x, y - 7.5], [x + 2, y - 2]], N.flame[1]); p.dot(Math.round(x - 0.4), Math.round(y - 3), N.flame[0], 1, 2); } },
  handbell(p) { pole(p, -24, 0, N.wood, 2.2); face(p, [[0, -3], [4, -5], [12, -7], [19, -11], [22, -11], [22, 11], [19, 11], [12, 7], [4, 5], [0, 3]], N.gold); face(p, [[18, -11], [22, -11], [22, 11], [18, 11]], N.gold); knob(p, 24, 0, 2, N.gold); },
  thirdswing(p) { pole(p, -24, 18, N.wood); face(p, [[13, 0], [11, 9], [2, 18], [6, 7], [6, 0]], SILVER, 1, 7); face(p, [[13, 0], [11, -9], [2, -18], [6, -7], [6, 0]], SILVER, 1, -12); face(p, [[7, 0], [12, -4], [25, 0], [12, 4]], SILVER); wrap(p, 4, 9, IRON, 3); },
  pricetag(p) { blade(p, -8, 25, 3.4); face(p, [[-9, 0], [-9, 8], [-16, 9], [-21, 3], [-18, 1], [-15, 5], [-12, 4]], N.gold); hilt(p, -9, 6, N.gold); p.shape((x, y) => (x === y - 1 && x > 13 && x < 18 ? N.bone[1] : -1), 0); p.facet([[17.5, 16.5], [21.5, 16.5], [24.5, 19.5], [24.5, 25.5], [16.5, 25.5], [16.5, 18.5]], N.bone[0]); p.dot(19, 18, 0x3a2620, 1, 1); p.dot(18, 21, N.blood[1], 5, 1); p.dot(18, 23, N.blood[1], 4, 1); },
  ballast(p) { const t: Ramp4 = [0x90a0a4, 0x5c6c74, 0x3c4854, 0x242a36]; p.ring(...at(-20, 0), 4, 2, t[0], 1); pole(p, -16, 18, t, 2.2); face(p, [[-13, -7], [-10, -7], [-10, 7], [-13, 7]], N.wood); p.shape((x, y) => { const a = x - y, b = x + y - 27, r = Math.hypot(a - 2, b); return a > 2 && r < 20 && r > 14.6 ? (r > 18 ? t[0] : b < 2 ? t[1] : t[2]) : -1; }); for (const s of [-1, 1]) face(p, [[-3, s * 17.4], [5, s * 12], [6, s * 21]], t, 1, s * 17); },
};
