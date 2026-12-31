// 武器の絵（一辺 28）。柄を短く、刃や頭を実物より大きく描く。手に持つ立体を縮めると、柄ばかりが目立つ。
import { axis, type Brush, curve, type Paint, type Pt, type Ramp } from './brush';
import { C, type Draw, flame, hoop, shield } from './shapes';

/** 斜めに立てた武器の軸。t は柄尻から先へ（0〜34）、u は右下への幅。 */
const A = axis(2.5, 25.5, 26.5, 1.5);
const axy = (q: Pt): [number, number] => [q[0], q[1]];
type L = readonly Pt[];
const on = (l: L): Pt[] => l.map(([t, u, c]) => A(t, u, c));
const xy = (t: number, u = 0): [number, number] => { const q = A(t, u); return [q[0], q[1]]; };
const B = (p: Brush, l: L, t: Ramp, o?: Paint): void => { p.blob(on(l), t, o); };
const S = (p: Brush, l: L, t: Ramp, o?: Paint): void => { p.solid(on(l), t, o); };
const both = (h: L): Pt[] => [...h, ...h.filter(([, u]) => u < 0).map(([t, u, c]): Pt => [t, -u, c]).reverse()];
const haft = (p: Brush, t0: number, t1: number, r: Ramp = C.wood, w = 2.7): void => { p.rod(...xy(t0), ...xy(t1), w, r); };
const band = (p: Brush, t: number, w: number, r: Ramp, h = 2.2): void => S(p, [[t, -w], [t + h, -w], [t + h, w], [t, w]], r, { r: 1.4, base: 1.4 });
const knob = (p: Brush, t: number, r: number, m: Ramp, u = 0): void => { p.orb(...xy(t, u), r, m); };
/** 両刃の剣身。溝を一本通す。 */
const blade = (p: Brush, t0: number, t1: number, w: number, r: Ramp = C.steel, w1 = w * 0.78, groove = true): void => { S(p, both([[t0, -w], [t1 - w1 * 2, -w1], [t1, 0]]), r, { r: w, base: 1.8, k: 1.9 }); if (groove) p.flat(on([[t0 + 2, -0.55], [t1 - w1 * 3.4, -0.45], [t1 - w1 * 3.4, 0.45], [t0 + 2, 0.55]]), r[3], true); };
const hilt = (p: Brush, t: number, w: number, g: Ramp, grip: Ramp = C.wood, len = 6.6, droop = 1.2): void => { haft(p, t - len, t, grip, 2.6); for (let i = 1; i < len - 1; i += 2) p.flat(on([[t - i - 0.4, -1.3], [t - i + 0.4, -1.3], [t - i + 0.4, 1.3], [t - i - 0.4, 1.3]]), grip[4], true); B(p, [[t - 1.1, 0], [t - 0.8 + droop * 0.2, -w * 0.7], [t + droop, -w, 1], [t + droop + 1.6, -w * 0.9, 1], [t + 1.4, -w * 0.4], [t + 1.4, w * 0.4], [t + droop + 1.6, w * 0.9, 1], [t + droop, w, 1], [t - 0.8 + droop * 0.2, w * 0.7]], g, { r: 1.5, base: 1.3 }); knob(p, t - len - 0.8, 2, g); };
/** 弓。背は左上へ張り出し、弦が両端を結ぶ。d は張り出し、curl は端の返り。 */
const bow = (p: Brush, r: Ramp, w: number, curl: number, o: { tip?: Ramp; grip?: Ramp; half?: number; d?: number; string?: number } = {}): void => {
  const { tip = r, grip = C.earth, half = 13, d = 11, string = 0xe8dcc0 } = o, M = 16.6, U = 6, q = (t: number, u: number): [number, number] => xy(M + t, u); p.rod(...q(-half + 0.6, U), ...q(half - 0.6, U), 1, [string, string, string, string, string, 0x241c1c], { ink: false });
  for (const s of [-1, 1]) { p.sweep([q(0, U - d), q(s * half * 0.42, U - d * 0.98), q(s * half * 0.8, U - d * 0.56), q(s * half, U), ...(curl ? [q(s * (half + 3), U - curl)] : [])], w, r, { w0: w, w1: w * 0.6, peak: 0.3, ink: true, r: w * 0.6, base: 1.6 }); if (tip !== r) p.sweep([q(s * half * 0.88, U - d * 0.4), q(s * half, U), ...(curl ? [q(s * (half + 3), U - curl)] : [])], w * 0.9, tip, { w0: w * 0.9, w1: w * 0.6, peak: 0.4, ink: true, r: w * 0.5, base: 1.2 }); }
  p.rod(...q(-3, U - d), ...q(3, U - d), w * 1.2, grip);
};
const RIM: Ramp = [0xd8dad4, 0x9aa0aa, 0x686c7c, 0x44455a, 0x2c2a3c, 0x16131f];
const BRASS: Ramp = [0xf4d48c, 0xc89048, 0x946034, 0x643e2c, 0x402628, 0x201218];

export const WEAPON: Record<string, Draw> = {
  // ───── 剣と盾
  sword0(p) { p.orb(18.6, 18.4, 8.4, C.wood); for (const x of [15, 18.4, 21.8]) p.flat([[x, 11], [x + 0.9, 11], [x + 0.9, 26], [x, 26]], C.wood[4], true); hoop(p, 18.6, 18.4, 8.8, 2, RIM, undefined); p.orb(18.6, 18.4, 8.8 - 2, C.wood); for (const x of [15.4, 20.8]) p.flat([[x, 12.6], [x + 0.9, 12.6], [x + 0.9, 24.4], [x, 24.4]], C.wood[4], true); p.orb(19.4, 19.4, 2.8, RIM); blade(p, 10, 32, 3.2, RIM, 2.4); hilt(p, 9.4, 4.8, C.wood, C.earth, 5.4, 0); },
  sword1(p) { shield(p, 19, 17.6, 8.6, 0.14, C.steel, C.blood, C.bone); B(p, [[10, -2.4, 1], [18, -2.2], [26, -3.2], [34, -5.4, 1], [33, 0.4], [28.6, 3.8], [22, 4], [16, 2.6], [10, 2.2, 1]], C.steel, { r: 3.6, base: 1.6, k: 1.7 }); hilt(p, 9.4, 5, RIM, C.wood, 5.6, 0.6); },
  sword2(p) { shield(p, 19, 17.6, 8.8, 0.14, C.bone, C.blood, C.steel); blade(p, 10, 34.4, 3); hilt(p, 9.4, 6.4, BRASS, C.blood, 6, 1); },
  sword3(p) { shield(p, 19, 17.6, 9, 0.14, C.gold, C.blue, C.gold); blade(p, 10, 35, 3.6, C.steel, 2.8, false); p.flat(on([[12, -0.6], [26, -0.5], [26, 0.5], [12, 0.6]]), C.gold[1], true); hilt(p, 9.4, 7.4, C.gold, C.blue, 6.4, 2); p.orb(...xy(10), 1.7, C.blood); },
  // ───── 両手武器
  great0(p) { haft(p, 0, 29, C.wood, 3); B(p, [[19.4, 0, 1], [19, -4], [14, -8.6, 1], [15.4, -12], [21, -14], [27, -12.6], [29.4, -8.8, 1], [26.6, -4], [26.8, 0, 1]], RIM, { r: 3.4, base: 2, k: 1.4 }); p.flat(on([[14, -8.8], [15.4, -12], [21, -14.2], [27, -12.8], [29.4, -9], [26.4, -11.4], [21, -12.2], [16.4, -10.4]]), C.steel[0], true); S(p, [[19.4, -1.6], [26.8, -1.6], [26.8, 3.4], [19.4, 3.4]], RIM, { r: 2, base: 2.2 }); },
  great1(p) { blade(p, 9.6, 35, 3.6, C.steel, 3); for (const s of [-1, 1]) S(p, [[13, s * 2.6], [17, s * 6.6], [15.8, s * 2.6]], C.steel, { r: 1.6 }); hilt(p, 9, 8, RIM, C.earth, 8, 0.6); },
  great2(p) { haft(p, -1, 22, C.wood, 2.6); B(p, [[16, 0, 1], [15.8, 4], [11.6, 8, 1], [13.6, 11.2], [18, 12.4], [22.4, 11], [24.6, 7.4, 1], [22.4, 4], [22.4, 0, 1]], C.steel, { r: 3, base: 2, k: 1.2 }); p.flat(on([[11.6, 8], [13.6, 11.4], [18, 12.6], [22.4, 11.2], [24.6, 7.4], [22, 9.6], [18, 10.8], [14.4, 10]]), C.steel[0], true); p.sweep([xy(19, 0), xy(19, -4.6), xy(16, -9.4)], 4, C.steel, { w0: 4.6, peak: 0.1, ink: true, r: 2, base: 1.4 }); S(p, both([[21.6, -1.8], [25, -3.2], [35, 0]]), C.steel, { r: 2.6, base: 1.7 }); S(p, [[15.4, -2], [22.8, -2], [22.8, 2], [15.4, 2]], RIM, { r: 1.8, base: 1.6 }); for (const u of [-3, 3, 0]) p.sweep([xy(13.6, u * 0.4), xy(10.4, u), xy(7, u * 0.9)], 2.8, C.blood, { w0: 2, peak: 0.4, ink: true, base: 1.6 }); },
  great3(p) { haft(p, -1, 30, C.earth, 3); for (const s of [-1, 1]) { B(p, [[18.4, 0, 1], [18, s * 4], [12.6, s * 8, 1], [15, s * 11.4], [21.6, s * 12.8], [28, s * 11.4], [30.4, s * 8, 1], [25.6, s * 4], [25.4, 0, 1]], C.steel, { r: 3.4, base: s < 0 ? 1.7 : 2.2, k: s < 0 ? 1.4 : 1 }); p.flat(on([[12.6, s * 8.2], [15, s * 11.6], [21.6, s * 13], [28, s * 11.6], [30.4, s * 8.2], [27, s * 10], [21.6, s * 11], [16, s * 10]]), C.steel[s < 0 ? 0 : 1], true); } S(p, [[17.6, -2.4], [26, -2.4], [26, 2.4], [17.6, 2.4]], C.gold, { r: 2, base: 1.5 }); p.orb(...xy(21.8), 1.6, C.blood); band(p, 29, 2.2, C.gold); knob(p, 0, 2, C.gold); band(p, 9, 2, C.gold, 1.6); },
  // ───── 槍
  spear0(p) { haft(p, 0, 17, C.wood, 2.7); for (const u of [-6.8, 6.8, 0]) p.sweep([xy(17, u * 0.3), xy(20, u), xy(26, u * 1.08), xy(33.4, u * 0.94)], 2.7, RIM, { w0: 2.6, w1: 0.6, peak: 0.4, ink: true, r: 1.4 }); band(p, 14.6, 2, RIM, 3.4); },
  spear1(p) { haft(p, 0, 20, C.wood, 2.7); B(p, both([[19, -1.4, 1], [22, -4.2], [27, -2.8], [34.6, 0, 1]]), C.steel, { r: 3, base: 1.8, k: 2 }); band(p, 16.6, 1.9, RIM, 2.6); },
  spear2(p) { haft(p, 0, 17, C.earth, 2.7); B(p, both([[17, -1.8, 1], [17.4, -4], [14.6, -8.4, 1], [20, -6.6], [24, -4.4], [35, 0, 1]]), C.steel, { r: 4, base: 1.7, k: 2 }); p.flat(on([[20, -0.6], [29, -0.4], [29, 0.4], [20, 0.6]]), C.steel[3], true); for (const u of [-2.6, 2.6, 0]) p.sweep([xy(14.6, u * 0.4), xy(11, u), xy(6.4, u * 1.1)], 3, C.blood, { w0: 2.4, peak: 0.4, ink: true, base: 1.6 }); band(p, 14.4, 2.4, C.gold, 2.4); },
  spear3(p) { haft(p, 0, 17, C.bone, 2.7); for (const s of [-1, 1]) { p.sweep([xy(16, s * 1.2), xy(17.6, s * 6), xy(22, s * 7.8), xy(30, s * 7)], 3, C.gold, { w0: 2.4, w1: 1.4, peak: 0.5, ink: true, r: 1.6 }); S(p, [[26.6, s * 5.4], [31.6, s * 7], [26.8, s * 9.6]], C.gold, { r: 1.6, base: 1 }); } B(p, both([[16, -1.4, 1], [22, -1.7], [25, -3.8, 1], [35, 0, 1]]), C.gold, { r: 2.4, base: 1.4 }); knob(p, 15.6, 2.6, C.blue); band(p, 11.4, 2, C.gold, 1.8); knob(p, 0, 1.8, C.gold); },
  // ───── 鈍器
  mace0(p) { haft(p, 0, 29, C.wood, 3); S(p, [[17, -9], [27, -9], [27, 9], [17, 9]], C.wood, { r: 3.4, base: 1.8 }); for (const s of [-1, 1]) S(p, [[16.2, s * 5.2], [27.8, s * 5.2], [27.8, s * 9.6], [16.2, s * 9.6]], RIM, { r: 2, base: s < 0 ? 1.4 : 2.2 }); },
  mace1(p) { haft(p, 0, 28, C.wood, 2.8); p.sweep([xy(23.4, 0), xy(23.6, 6), xy(20.4, 11), xy(14.4, 14.4)], 5.4, C.steel, { w0: 5.2, peak: 0.1, ink: true, r: 2.6, base: 1.6 }); S(p, [[19.4, -8.6], [28, -8.6], [27, -4], [27, 0], [20.4, 0], [20.4, -4]], C.steel, { r: 2.4, base: 1.6 }); S(p, [[20, -2.6], [27.4, -2.6], [27.4, 2.6], [20, 2.6]], BRASS, { r: 1.8, base: 1.4 }); },
  mace2(p) { haft(p, 0, 18, C.earth, 2.8); const [x, y] = xy(24); for (let i = 0; i < 10; i++) { const a = i * 0.6283 + 0.16, c = Math.cos(a), s = Math.sin(a), q = (r: number, w: number): [number, number] => [x + c * r - s * w, y + s * r + c * w]; p.solid([q(4, -2.1), q(9.8, 0), q(4, 2.1)], C.steel, { r: 1.5, base: 1.2, k: 1.9 }); } p.orb(x, y, 6.2, RIM); for (const [u, v] of [[-2, -2.4], [2.2, -1], [-1.4, 2]] as const) p.solid([[x + u - 1, y + v + 0.8], [x + u, y + v - 1.4], [x + u + 1, y + v + 0.8]], C.steel, { ink: false, base: 0.4 }); band(p, 14.8, 2.2, RIM, 2.6); },
  mace3(p) { haft(p, 0, 18, RIM, 2.8); for (const [u, w, b] of [[-1, 9, 1], [1, 9, 2], [-1, 5, 1.2], [1, 5, 1.6]] as const) B(p, [[16.6, 0, 1], [18, u * w * 0.6], [22, u * w, 1], [26, u * w, 1], [30, u * w * 0.6], [32, 0, 1]], C.steel, { r: 2, base: b, k: 1.9 }); S(p, [[15.6, -1.9], [32.4, -1.9], [32.4, 1.9], [15.6, 1.9]], C.gold, { r: 1.6, base: 1.4 }); knob(p, 33, 2, C.gold); band(p, 13.4, 2.6, C.gold); knob(p, 0, 2, C.gold); },
  // ───── 弓
  bow0(p) { bow(p, C.wood, 4, 0, { half: 10.6, d: 9 }); },
  bow1(p) { bow(p, [0xf0c888, 0xc08c50, 0x8c5e38, 0x5e3e2e, 0x3c2826, 0x1c1016], 3.4, 0, { half: 14, d: 11 }); },
  bow2(p) { bow(p, C.earth, 4, 2.4, { half: 11.6, d: 13, tip: C.bone, grip: C.blood }); },
  bow3(p) { bow(p, C.blue, 3.8, 3, { half: 11.8, d: 13.6, tip: C.gold, grip: C.gold }); },
  // ───── 杖
  rite0(p) { haft(p, 0, 19, C.wood, 2.8); p.sweep([xy(16), xy(21, -1), xy(27, -6), xy(32, -2), xy(30.4, 5), xy(25, 6.4), xy(23, 3.4)], 3.4, C.wood, { w0: 2.8, w1: 2, peak: 0.4, ink: true, r: 1.8 }); band(p, 13.6, 1.9, C.bone, 3); },
  rite1(p) { haft(p, 0, 26, C.wood, 2.8); p.sweep([xy(24, -1), xy(28, -2), xy(29.4, 2)], 2, RIM, { w0: 2, w1: 1.6, ink: true }); const x = 21; p.solid(curve([[x - 5, 10, 1], [x - 3, 6], [x, 4.4], [x + 3, 6], [x + 5, 10, 1]]), RIM, { r: 2.4 }); p.solid([[x - 4.2, 10], [x + 4.2, 10], [x + 4.6, 18.6], [x - 4.6, 18.6]], C.flame, { r: 3, k: 0, base: 1 }); flame(p, x, 18, 8, 5, 0, [C.flame[0], C.flame[0], C.flame[0], C.flame[2], C.flame[2], C.flame[2]]); for (const u of [-4.6, 4]) p.solid([[x + u, 10], [x + u + 1, 10], [x + u + 1, 19], [x + u, 19]], RIM, { ink: false }); p.solid([[x - 5.4, 18.4], [x + 5.4, 18.4], [x + 5.4, 21], [x - 5.4, 21]], RIM, { r: 1.6 }); },
  rite2(p) { haft(p, 0, 31, C.earth, 2.8); for (const x of [18.6, 24.4]) p.sweep([[21.8, 6.4], [x, 14]], 1.2, C.gold, { w0: 1, w1: 1, k: 0, base: 1 }); p.orb(21.4, 18.4, 5.8, C.gold); p.flat(curve([[15.6, 17], [21.4, 18.6], [27.2, 17], [27.2, 18.4], [21.4, 20], [15.6, 18.4]]), C.gold[3], true); for (const x of [18, 21, 24]) p.flat([[x, 20.4], [x + 1.4, 20.4], [x + 1.4, 22], [x, 22]], C.flame[1], true); p.solid(curve([[16.6, 14.6, 1], [18.6, 11.4], [21.4, 10], [24.2, 11.4], [26.2, 14.6, 1]]), C.gold, { r: 2 }); p.sweep([[21, 9], [17.6, 6], [20, 3], [17, 0.6]], 1.9, C.smoke, { peak: 0.4, base: 1.4, k: 0.6 }); },
  rite3(p) { haft(p, 0, 17, C.bone, 2.8); p.sweep([xy(16), xy(21, -2), xy(26, -7.4), xy(32.4, -4), xy(32.4, 3), xy(27, 6.8), xy(23, 3), xy(26, -0.4)], 3.4, C.gold, { w0: 3, w1: 1.4, peak: 0.3, ink: true, r: 1.8 }); knob(p, 15.4, 2.9, C.gold); p.orb(...xy(15.4), 1.4, C.blood); band(p, 8, 2, C.gold); knob(p, 0, 1.8, C.gold); },
  // ───── 固有
  wellchain(p) {
    p.orb(17.6, 17.9, 9.8, C.dusk);
    p.orb(17.6, 17.9, 8.8, C.steel);
    p.orb(17.6, 17.9, 6.7, C.wood);
    for (const x of [15, 19.4]) p.rod(x, 12.1, x, 23.7, 0.8, C.earth);
    p.rod(10, 17.5, 25, 17.5, 2, C.dusk);
    p.orb(17.5, 17.5, 2.4, BRASS);
    for (let i = 0; i < 4; i++) hoop(p, 18.3 + i, 19.1 + i * 2.2, 1.68, 1.15, i % 2 ? C.steel : C.dusk);
    S(p, [[9, -2], [31, -1.3], [33, 1], [29, 5.1], [25, 5.3], [29, 2.2], [27, 1.2], [9, 1]], C.steel);
    hilt(p, 8, 4, BRASS, C.earth, 6, 1);
  },
  thousand(p) { for (const [x, y] of [[3, 9.6], [15.6, 26.4], [21.4, 20]] as const) { const a = axis(x, y, x + 5.6, y - 5.6); p.rod(...axy(a(0)), ...axy(a(3)), 1.4, C.dusk); p.solid([a(2.6, -1), a(8, -0.9), a(9.6, 0), a(8, 0.9), a(2.6, 1)], C.dusk, { r: 1, base: 1 }); p.solid([a(2, -2.4), a(3.2, -2.4), a(3.2, 2.4), a(2, 2.4)], C.dusk, { base: 1 }); } blade(p, 10, 35, 3.6); hilt(p, 9.4, 7.4, C.gold, C.dusk, 6.6, 2.4); },
  headsman(p) { S(p, [[9.6, -4.4], [33, -5.6], [33, 5.6], [9.6, 4.4]], RIM, { r: 4, base: 1.6, k: 1.7 }); p.flat(on([[13, 3.4], [33, 4], [33, 5.6], [12, 4.6]]), C.blood[1], true); for (const [t, u, l] of [[29, 0.6, 3], [24, -1, 5], [18, 1, 3]] as const) p.sweep([xy(t, 4.4), xy(t, 4.4 - l + u)], 2, C.blood, { w0: 2, base: 1.6, k: 0.6 }); p.hole(on([[28, -2.4], [30.4, -2.4], [30.4, 0], [28, 0]]), RIM[5]); hilt(p, 9, 6.4, RIM, C.earth, 7.4, 0); },
  furrow(p) { haft(p, 0, 20, C.wood, 3); p.sweep([xy(5, 1), xy(9, 7), xy(14, 6), xy(17, 1)], 2.7, C.wood, { w0: 2.4, w1: 2.4, ink: true }); B(p, [[18, -3, 1], [22, -6.6], [27, -5.4], [35, 0, 1], [30, 5], [23, 8.6, 1], [22, 4], [18, 3, 1]], RIM, { r: 3.6, base: 1.7, k: 2 }); p.flat(on([[34.4, 0], [29.6, 4.4], [24, 7.4], [24.6, 5.6], [29, 3], [32, 0]]), C.steel[0], true); p.orb(...xy(22, 8.6), 1.7, C.oil); p.orb(24.6, 21, 1.5, C.oil); },
  hedge(p) { for (const [t, s, l] of [[5, 1, 5.4], [9, -1, 6], [13.6, 1, 6.6], [18, -1, 6.4]] as const) S(p, [[t - 1.4, 0], [t + 3.4, s * l], [t + 2, 0]], C.leaf, { r: 1.6, base: 1 }); haft(p, 0, 22, C.leaf, 3.4); for (const [t, s] of [[8, 1], [16, -1]] as const) B(p, [[t, s], [t + 1, s * 5], [t + 5, s * 6.4, 1], [t + 4, s * 2]], C.leaf, { r: 1.8 }); B(p, both([[20.6, -1.6, 1], [23, -3.8], [28, -2.6], [35, 0, 1]]), C.bone, { r: 2.8, base: 1.6 }); band(p, 19, 2.4, C.earth, 2.4); },
  longnail(p) { S(p, both([[5, -3.4], [22, -1.9], [35, 0]]), [0xd0a898, 0x966c68, 0x684a50, 0x48323e, 0x30202c, 0x180e16], { r: 3, base: 1.7, k: 2 }); B(p, [[1.4, -6.6], [4, -6.8, 1], [5.6, -4], [5.6, 4], [4, 6.8, 1], [1.4, 6.6], [0.4, 0]], [0xd0a898, 0x966c68, 0x684a50, 0x48323e, 0x30202c, 0x180e16], { r: 2.6, base: 1.5 }); for (const t of [12, 17, 24]) p.flat(on([[t, -0.4], [t + 2, 0.6], [t + 1, 1.4]]), 0xb8623c, true); },
  pestle(p) {
    haft(p, 0, 23, C.wood, 3.2);
    p.rod(...xy(7), ...xy(13), 4, C.blood);
    p.orb(16.5, 11.6, 10.8, RIM);
    p.orb(17.9, 10.4, 9.44, C.earth);
    hoop(p, 17.9, 10.4, 9.5, 1.95, C.dusk);
    for (let i=0; i<5; i++) {
      const a = 1.256 * i + 2;
      p.rod(17.9 + Math.cos(a) * 3, 10.4 + Math.sin(a) * 3, 17.9 + Math.cos(a + 0.34) * 7, 10.4 + Math.sin(a + 0.34) * 7, 1.42, C.dusk);
    }
    p.orb(17.9, 10.4, 2.23, BRASS);
  },
  clapper(p) { haft(p, 4, 20, RIM, 3.4); hoop(p, ...xy(2.4), 3.6, 1.9, RIM); B(p, both([[17, -1.6, 1], [21, -5], [27, -6.4], [32, -4], [33.6, 0]]), C.gold, { r: 5, base: 1.5, k: 2 }); p.flat(on([[20, -5.4], [21.2, -5.8], [21.2, 5.8], [20, 5.4]]), C.gold[3], true); band(p, 13.6, 2.4, RIM); },
  judge(p) { haft(p, 0, 30, RIM, 3); S(p, [[16.6, -9.4], [28.6, -9.4], [28.6, 9.4], [16.6, 9.4]], C.gold, { r: 3, base: 1.5 }); for (const u of [-7, 5]) S(p, [[16, u], [29.2, u], [29.2, u + 2], [16, u + 2]], C.holy, { r: 1, base: 0.8, ink: false }); p.flat(on([[18.6, -0.8], [26.6, -0.8], [26.6, 0.8], [18.6, 0.8]]), C.gold[4], true); p.flat(on([[22.4, -3], [24, -3], [24, 3], [22.4, 3]]), C.gold[4], true); knob(p, 0, 2.2, C.gold); band(p, 11, 2.2, C.gold); },
  murder(p) { const q: Ramp = [0xa8b4d8, 0x5c6694, 0x3a4068, 0x262a48, 0x181a30, 0x0a0a16]; for (let i = 0; i < 9; i++) { const t = 2 + i * 3.6, e = Math.abs(i - 4), u = -7 + e * e * 0.5; B(p, [[t - 1, u + 3, 1], [t - 1.4, u - 2], [t + (i - 4) * 0.4, u - 6.4 + e * 0.4, 1], [t + 2.4, u - 2], [t + 2.4, u + 3, 1]], q, { r: 1.6, base: 1.5 }); } bow(p, C.earth, 2.9, 0, { half: 13, d: 10, grip: C.blood }); },
  starfall(p) { bow(p, [0xf4f4ff, 0xa8b4f0, 0x6470b8, 0x3e4482, 0x282a58, 0x12112a], 3.6, 3, { half: 11.8, d: 13.6, tip: C.gold, grip: C.gold, string: 0xfff4c0 }); p.burst(8.4, 8.4, 6.4, [C.holy[2], C.holy[0]], 4, 0, 3); p.burst(20.6, 20.4, 3.8, [C.holy[1], C.holy[0]], 4, 0, 3); p.dots([[24, 25], [15, 24]], C.holy[1]); },
  winter(p) {
    haft(p, 1, 18, C.wood, 2.95);
    p.sweep([xy(15), xy(12, 4), xy(8, 6), xy(7, 8)], 2.4, C.blood);
    for (let i = 0; i < 5; i++) {
      const w = 7.5 - 0.32 * i * i;
      p.rod(...xy(16 + i * 3, -w), ...xy(16 + i * 3, w), 4.1, i % 2 ? BRASS : C.gold);
    }
    for (const k of [-1, 1]) p.orb(...xy(18.2, k * 3.6), 1.8, C.dusk);
    p.orb(...xy(31), 1.65, C.wood);
  },
  vigil(p) { haft(p, 0, 20, RIM, 2.8); p.sweep([xy(17.6, -8.6), xy(15.6, -5), xy(15.6, 5), xy(17.6, 8.6)], 3, RIM, { w0: 2.4, w1: 2.4, ink: true }); for (const u of [-8.4, 8.4, 0]) { const [x, y] = xy(u ? 19 : 20, u); p.solid([[x - 1.7, y - 3], [x + 1.7, y - 3], [x + 1.7, y + 2.4], [x - 1.7, y + 2.4]], C.bone, { r: 1.6, base: 1.2 }); flame(p, x, y - 2.4, 6.4, 3.8, 0.08); } },
  handbell(p) { haft(p, 1, 14, C.wood, 3.4); B(p, [[12.6, -2, 1], [14.4, -4.4], [20, -5.2], [25, -7.4], [28.6, -9.8, 1], [30, 0], [28.6, 9.8, 1], [25, 7.4], [20, 5.2], [14.4, 4.4], [12.6, 2, 1]], C.gold, { r: 5, base: 1.6, k: 2 }); p.flat(on([[24, -7.4], [25.4, -8], [26.4, 0], [25.4, 8], [24, 7.4], [25, 0]]), C.gold[3], true); knob(p, 31, 2.4, C.gold); knob(p, 1, 2.2, C.gold); },
  thirdswing(p) { haft(p, 0, 27, C.wood, 3); for (const s of [-1, 1]) p.sweep([xy(24, 0), xy(24.6, s * 5), xy(22, s * 9.6), xy(15.4, s * 13.6)], 5, C.steel, { w0: 4.8, peak: 0.1, ink: true, r: 2.4, base: s < 0 ? 1.4 : 1.8 }); S(p, both([[26, -2.2], [34.6, 0]]), C.steel, { r: 2, base: 1.6 }); S(p, [[21, -2.8], [27.6, -2.8], [27.6, 2.8], [21, 2.8]], RIM, { r: 2, base: 1.5 }); },
  pricetag(p) { blade(p, 10, 34.4, 2.9); hilt(p, 9.4, 6, C.gold, C.wood, 6, 1.4); p.sweep([xy(9, 3), [16, 19], [18, 17]], 1, C.bone, { w0: 1, w1: 1, k: 0, base: 1 }); p.solid([[17, 18], [20.4, 15], [23.8, 18], [23.8, 26.6], [17, 26.6]], C.bone, { r: 2.4, base: 1 }); p.dots([[20, 17]], 0x281c22); for (const y of [20, 22, 24]) p.rod(18.6, y + 0.5, y === 24 ? 21 : 22.4, y + 0.5, 1, [C.blood[2], C.blood[2], C.blood[2], C.blood[2], C.blood[2], 0], { ink: false }); },
  ballast(p) { const t: Ramp = [0xd0e4e0, 0x8caab0, 0x5e7c8a, 0x405868, 0x2a3a4a, 0x131c28]; hoop(p, ...xy(3), 4.2, 2, t); haft(p, 6, 30, t, 3.6); for (const s of [-1, 1]) { p.sweep([xy(30, 0), xy(29, s * 6), xy(24.6, s * 10.4), xy(17.6, s * 12.4)], 4.6, t, { w0: 4, w1: 2, peak: 0.3, ink: true, r: 2.2, base: s < 0 ? 1.4 : 1.8 }); S(p, [[14.4, s * 13], [20.6, s * 8.6], [21, s * 15]], t, { r: 2 }); } S(p, [[9.4, -5.6], [12.2, -5.6], [12.2, 5.6], [9.4, 5.6]], C.wood, { r: 1.6 }); },
};
