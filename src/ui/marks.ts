// 能力・建築の絵。小さな窪みの中でも輪郭を見分けられるようにする。
import { axis, Brush, curve, type Ramp } from './brush';
import { arrow, bell, boot, C, type Draw, flame, hoop, pair, shield, sword } from './shapes';

const SIZE = 24;
/** 紋の地金。 */
const S: Ramp = [0xf4eedc, 0xc8c0b0, 0x928a86, 0x645e66, 0x423e4c, 0x1c1a24];
const DARK: Ramp = [0x120e14, 0x120e14, 0x120e14, 0x120e14, 0x120e14, S[5]];
const K = 12;
const spike = (p: Brush, x0: number, y0: number, x1: number, y1: number, w: number, t: Ramp = S): void => { const a = axis(x0, y0, x1, y1), l = a.len; p.blob([a(0, -w * 0.3, 1), a(l * 0.3, -w * 0.5), a(l, 0, 1), a(l * 0.3, w * 0.5), a(0, w * 0.3, 1)], t, { r: w * 0.6, k: 2, base: 1.6 }); };
const drop = (p: Brush, x: number, y: number, k: number, t: Ramp): void => { p.blob([[x, y - k * 1.5, 1], [x + k * 0.6, y - k * 0.4], [x + k, y + k * 0.4], [x, y + k * 1.1], [x - k, y + k * 0.4], [x - k * 0.6, y - k * 0.4]], t, { r: k * 0.5, base: 1.8, k: 1.7 }); if (k > 3) p.sweep([[x - k * 0.44, y - k * 0.3], [x - k * 0.56, y + k * 0.2], [x - k * 0.3, y + k * 0.6]], k * 0.3, t, { k: 0, base: 0, w0: 0.8, w1: 0.8 }); };
const eye = (p: Brush, y: number, t: Ramp, k = 1): void => { p.blob([[K - 11 * k, y, 1], [K - 5 * k, y - 5.6 * k], [K, y - 7 * k], [K + 5 * k, y - 5.6 * k], [K + 11 * k, y, 1], [K + 5 * k, y + 5.4 * k], [K, y + 6.6 * k], [K - 5 * k, y + 5.4 * k]], S, { r: 2, base: 1.6 }); p.blob([[K - 8 * k, y, 1], [K, y - 4.6 * k], [K + 8 * k, y, 1], [K, y + 4.4 * k]], DARK, {}); p.orb(K, y, 3.8 * k, t); p.orb(K, y, 1.5 * k, DARK); p.dots([[Math.round(K - 2.4 * k), Math.round(y - 2.6 * k)]], 0xffffff); };
const bone = (p: Brush, x0: number, y0: number, x1: number, y1: number, w = 3.4): void => { const a = axis(x0, y0, x1, y1), l = a.len; for (const t of [0.6, l - 0.6]) for (const s of [-1, 1]) { const q = a(t, s * w * 0.62); p.orb(q[0], q[1], w * 0.72, C.bone); } p.solid([a(0, -w / 2), a(l, -w / 2), a(l, w / 2), a(0, w / 2)], C.bone, { r: w * 0.6, base: 1.4 }); for (const t of [0.4, l - 0.4]) { const q = a(t); p.orb(q[0], q[1], w * 0.6, [C.bone[0], C.bone[0], C.bone[1], C.bone[1], C.bone[2], C.bone[1]]); } };
const box = (p: Brush, x0: number, y0: number, x1: number, y1: number, t: Ramp, b = 1.6): void => { p.solid([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], t, { r: 2, base: b }); };
const cross = (p: Brush, x: number, y: number, k: number, t: Ramp): void => { p.solid([[x - k * 0.24, y - k], [x + k * 0.24, y - k], [x + k * 0.24, y - k * 0.4], [x + k * 0.72, y - k * 0.4], [x + k * 0.72, y + k * 0.08], [x + k * 0.24, y + k * 0.08], [x + k * 0.24, y + k], [x - k * 0.24, y + k], [x - k * 0.24, y + k * 0.08], [x - k * 0.72, y + k * 0.08], [x - k * 0.72, y - k * 0.4], [x - k * 0.24, y - k * 0.4]], t, { r: k * 0.24, base: 1.3 }); };
const grave = (p: Brush, x: number, y: number, k: number): void => { p.blob([[x - k, y + k * 1.2, 1], [x - k, y - k * 0.3], [x - k * 0.6, y - k * 1.1], [x, y - k * 1.3], [x + k * 0.6, y - k * 1.1], [x + k, y - k * 0.3], [x + k, y + k * 1.2, 1]], S, { r: k * 0.5, base: 1.7 }); p.flat([[x - 0.9, y - k * 0.7], [x + 0.9, y - k * 0.7], [x + 0.9, y + k * 0.7], [x - 0.9, y + k * 0.7]], S[4], true); p.flat([[x - k * 0.5, y - k * 0.3], [x + k * 0.5, y - k * 0.3], [x + k * 0.5, y + 0.4], [x - k * 0.5, y + 0.4]], S[4], true); };
const STEEL = C.steel, IRON: Ramp = [0xd8dad4, 0x9aa0aa, 0x686c7c, 0x44455a, 0x2c2a3c, 0x16131f];
const jaws = (p: Brush): void => { for (const [y, h, b] of [[10, -1, 2.4], [14, 1, 1.5]] as const) { p.sweep([[1.2, 12], [4, y + h * 5], [12, y + h * 7.6], [20, y + h * 5], [22.8, 12]], 2.8, S, { w0: 2.4, w1: 2.4, peak: 0.5, ink: true, r: 1.6, base: b }); for (const x of h < 0 ? [7.4, 16.6] : [5.4, 12, 18.6]) { const e = y + h * (6.6 - Math.abs(x - 12) * 0.2); p.solid([[x - 2.1, e], [x + 2.1, e], [x, e - h * 7]], S, { r: 1.6, base: b - 0.5 }); } } };

const TALENT: Record<string, Draw> = {
  aftershock(p) { for (const [x, h, w, l] of [[5, 10, 6.4, -1.4], [19, 12, 6.4, 1.6], [12, 21, 8, 0]] as const) p.solid([[x - w / 2, 22], [x - w * 0.3, 22 - h * 0.5], [x + l, 22 - h], [x + w * 0.36, 22 - h * 0.44], [x + w / 2, 22]], S, { r: w * 0.6, base: 1.5, g: (X) => (X > x + l * 0.5 ? 1 : -0.3) }); p.sweep([[0.6, 21.6], [12, 23], [23.4, 21.6]], 2.4, C.gold, { ink: true, peak: 0.5 }); },
  traps(p) { jaws(p); p.orb(K, 9.6, 2.4, C.blood); },
  fork(p) { p.sweep([[2, 22], [8, 16], [12, 11]], 4, C.wood, { w0: 3.8, w1: 3.4, peak: 0.5, ink: true }); for (const [x, y] of [[13, 2], [22, 11]] as const) { p.rod(11, 13, (11 + x) / 2 + 1, (13 + y) / 2, 2.4, C.wood); spike(p, (11 + x) / 2, (13 + y) / 2 + 0.6, x, y, 6.4, STEEL); } },
  tempo(p) { for (const [y, x, b] of [[4.6, 16, 2.2], [19.4, 16, 2.2], [12, 23.4, 1.4]] as const) spike(p, 1, y, x + 1, y, 6.6, b < 2 ? C.gold : S); },
  echoes(p) { for (const s of [-1, 1]) p.sweep([[12 + s * 8, 4], [12 + s * 11, 12], [12 + s * 8, 20]], 2.4, S, { peak: 0.5, base: 2, ink: true }); bell(p, K, 11.4, 7, 0.1, C.gold); },
  edge(p) { sword(p, 2.4, 21.6, 22.4, 1.6, 4.8, S, C.gold); p.burst(18, 6, 5, [C.holy[1], C.holy[0]], 4, 0, 2); },
  deep(p) { for (const [x, l] of [[7, 0], [13, 2], [19, 0]] as const) p.sweep([[x + 3, 2 - l * 0.6], [x - 0.4, 11], [x - 4, 21 + l * 0.5]], 4.6, C.blood, { peak: 0.45, ink: true, r: 2.2, k: 2 }); },
  press(p) { sword(p, 21.6, 21.6, 2, 2, 4, S, C.gold, 0.9); sword(p, 2.4, 21.6, 22, 2, 4, S, C.gold, 0.9); },
  execute(p) { for (const x of [2, 19]) box(p, x, 2, x + 3, 22.4, C.wood); box(p, 1, 0.6, 23, 3.4, C.wood, 1.3); p.solid([[5.6, 5], [18.4, 5], [18.4, 10], [5.6, 17]], STEEL, { r: 3, base: 1.8 }); p.flat([[18.4, 8.4], [18.4, 10.4], [5.6, 17.4], [5.6, 15.4]], C.blood[1], true); box(p, 1, 20, 23, 23, C.wood); },
  heft(p) { hoop(p, K, 5.4, 4.4, 2, S); p.blob([[7.4, 8, 1], [16.6, 8, 1], [18, 12], [21.6, 21.6, 1], [2.4, 21.6, 1], [6, 12]], S, { r: 4, base: 1.6, k: 2 }); p.solid([[5.4, 13.4], [18.6, 13.4], [19.4, 16], [4.6, 16]], C.gold, { r: 1.2, base: 1.4, ink: false }); },
  crack(p) { p.blob(pair([[0, 1.6], [7, 3.6], [9.4, 10], [8.6, 18], [5, 22, 1], [0, 22.6]], K), S, { r: 4.4, base: 1.6, k: 1.9 }); p.solid([[3.6, 10.4], [20.4, 10.4], [20, 13], [4, 13]], DARK, { ink: false }); p.flat([[17, 1], [13, 6], [16, 9], [12, 15], [14, 18], [11, 23], [13, 23], [16, 18], [14, 15], [18.4, 9], [15.6, 6], [19, 2]], S[5], true); },
  steady(p) { for (const [x, y] of [[2, 21], [7.4, 23], [16.6, 23], [22, 21]] as const) p.sweep([[12, 12], [(12 + x) / 2, 17.4], [x, y]], 4, C.wood, { w0: 3.4, w1: 0.8, ink: true }); p.blob([[8, 1, 1], [16, 1, 1], [15.4, 9], [17.6, 17], [12, 20], [6.4, 17], [8.6, 9]], C.wood, { r: 3.6, base: 1.5, k: 1.9 }); p.sweep([[11, 3], [12, 9], [10.6, 15]], 1.4, C.wood, { k: 0, base: 3, w0: 1 }); },
  aim(p) { hoop(p, 13, 11, 10, 2.6, S); hoop(p, 13, 11, 5.6, 2, C.blood); arrow(p, 1, 23, 13.4, 10.6, 5, 5, C.gold, STEEL); },
  far(p) { const a = axis(2.6, 19.4, 21.6, 4.6); p.solid([a(0, -2.4), a(8, -2.4), a(8, 2.4), a(0, 2.4)], C.wood, { r: 2 }); p.solid([a(7, -3.4), a(16, -3.4), a(16, 3.4), a(7, 3.4)], C.wood, { r: 2.6, base: 1.4 }); p.solid([a(15, -4.6), a(24, -4.6), a(24, 4.6), a(15, 4.6)], C.gold, { r: 3 }); p.solid([a(23, -4), a(25, -3), a(25, 3), a(23, 4)], C.blue, { r: 2, base: 0.8 }); },
  light(p) { p.blob([[21.6, 1.4, 1], [21, 10], [14, 18], [6, 20, 1], [4, 14], [10, 6]], S, { r: 4, base: 1.4, k: 1.9, g: (x, y) => ((x + y) % 4 < 0.9 && x > 12 - (y - 8) ? 0.8 : 0) }); p.sweep([[19, 4.6], [11, 13], [2, 22.6]], 1.9, C.gold, { ink: false, k: 0, base: 2, w0: 0.8, w1: 1.4 }); },
  coal(p) { p.solid([[6, 4], [14, 2], [21, 7], [22, 16], [15, 22], [6, 21], [1.8, 13]], [0x7c7888, 0x4c485a, 0x343040, 0x24202e, 0x181522, 0x0c0a12], { r: 4, base: 1.8, k: 2 }); for (const l of [[[6, 6], [11, 11], [18, 8]], [[11, 11], [10, 16], [13, 21]], [[10, 15], [4, 16]]]) p.sweep(l as [number, number][], 2.2, C.flame, { k: 0, base: 2, w0: 1.4, w1: 1 }); p.orb(11, 11.6, 2, [C.flame[0], C.flame[0], C.flame[1], C.flame[1], C.flame[2], C.flame[2]]); },
  spread(p) { flame(p, 5.6, 22, 11, 8, -0.1); flame(p, 18.4, 22, 12, 8, 0.14); flame(p, 12, 22.4, 20, 11, 0.04); },
  brew(p) { box(p, 8.4, 1, 15.6, 4, C.wood); p.solid([[9.4, 4], [14.6, 4], [14.6, 10], [9.4, 10]], C.blue, { r: 1.8, base: 1 }); p.orb(K, 15, 7.6, C.blue); p.flat(curve([[5.6, 14, 1], [12, 15], [18.4, 14, 1], [17, 19], [12, 21.4], [7, 19]]), C.blood[2], true); p.flat(curve([[5.6, 13.4, 1], [12, 14.4], [18.4, 13.4, 1], [12, 15.8]]), C.blood[1], true); p.sweep([[7.4, 11], [6.6, 14]], 1.6, C.blue, { k: 0, base: 0, w0: 1 }); },
  fuel(p) { drop(p, K, 14, 7.2, C.oil); flame(p, K, 20, 9, 5.4, 0.04); },
  inferno(p) { flame(p, K, 23, 22, 17, 0.06); },
  wick(p) { flame(p, K, 12, 11, 7, 0.06); p.solid(curve([[8.6, 11, 1], [12, 12], [15.4, 11, 1], [15.6, 20, 1], [8.4, 20, 1]]), C.bone, { r: 2.4, base: 1.2 }); p.blob([[3.4, 19, 1], [12, 20], [20.6, 19, 1], [17.6, 22.6], [6.4, 22.6]], C.gold, { r: 2, base: 1.4 }); },
  solace(p) { shield(p, K, 11, 9.4, 0, S, IRON, IRON); flame(p, K, 18.6, 13, 7.4, 0, C.holy); },
  mark(p) { hoop(p, K, K, 11, 2.6, S); cross(p, K, K, 8.4, C.holy); },
  rest(p) { flame(p, K, 7, 6.6, 4.6, 0, C.holy); grave(p, K, 15, 6.8); },
  vigil(p) { flame(p, K, 9, 8.4, 5.4, 0.06); eye(p, 14.6, C.gold); },
  filth(p) { for (const [x, l] of [[6, 21], [12, 18], [17.6, 22.6]] as const) p.sweep([[x, 9], [x, 14], [x, l]], 4, C.rot, { w0: 4, w1: 2, peak: 0.2, ink: true, base: 2 }); p.blob([[1.6, 9], [6, 3.6], [12, 2.4], [18, 3.6], [22.4, 9], [18, 13], [12, 14], [6, 13]], C.rot, { r: 3.6, base: 1.7 }); },
  graves(p) { p.rod(20.6, 3, 10.6, 13, 2.8, C.wood); p.rod(18, 1, 23, 6, 2.6, C.wood); const a = axis(12.4, 11, 1.4, 22.4); p.blob([a(0, -4.4, 1), a(8, -4.6), a(15.4, 0, 1), a(8, 4.6), a(0, 4.4, 1)], S, { r: 3.4, base: 1.5, k: 2 }); p.flat([a(1, -0.5), a(9, -0.4), a(9, 0.4), a(1, 0.5)], S[3], true); },
  price(p) { p.orb(9.6, 10, 8.8, C.gold); hoop(p, 9.6, 10, 8.8, 1.6, C.gold); p.orb(9.6, 10, 7.2, [C.gold[1], C.gold[1], C.gold[2], C.gold[2], C.gold[3], C.gold[4]]); p.flat([[8.6, 5], [10.6, 5], [10.6, 15], [8.6, 15]], C.gold[4], true); p.flat([[6.4, 7.4], [12.8, 7.4], [12.8, 9.2], [6.4, 9.2]], C.gold[4], true); drop(p, 17.4, 17, 4.4, C.blood); },
  contagion(p) { p.rod(8, 14, 17, 6, 3, C.rot); p.rod(9, 15, 18, 19, 2.6, C.rot); p.orb(7.6, 14, 6, C.rot); p.orb(17.4, 5.6, 4.4, C.rot); p.orb(18.4, 18.6, 3.6, C.rot); },
  hollow(p) { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const y = 4.4 + i * 4.4, w = [7, 9.4, 9.4, 7][i]; p.sweep([[12, y], [12 + s * w * 0.8, y - 1.4], [12 + s * w, y + 2], [12 + s * w * 0.5, y + 4.4]], 2.8, S, { w0: 2.2, w1: 0.8, peak: 0.4, ink: true, r: 1.4, base: 1.4 }); } p.solid([[10.6, 1.4], [13.4, 1.4], [13.2, 22.4], [10.8, 22.4]], S, { r: 1.6, base: 1.4 }); p.orb(K, 11.6, 4, C.dusk); },
  marrow(p) { bone(p, 4.6, 19.4, 19.4, 4.6, 5); },
  plate(p) { for (const [y, w, b] of [[15.6, 10.6, 2], [9.4, 9.4, 1.7], [2.6, 7.6, 1.3]] as const) p.blob([[12 - w * 0.8, y, 1], [12, y - 1.6], [12 + w * 0.8, y, 1], [12 + w, y + 6, 1], [12, y + 8], [12 - w, y + 6, 1]], S, { r: 3, base: b, k: 2 }); for (const [x, y] of [[6, 5], [17, 5], [4, 12], [19, 12], [3, 18], [20, 18]] as const) p.dots([[x, y]], C.gold[1]); },
  mend(p) { bone(p, 4.6, 19.4, 19.4, 4.6, 5); for (const t of [-3.4, 0, 3.4]) p.sweep([[8.4 + t, 9 - t], [12.6 + t, 11.6 - t], [15.6 + t, 15.6 - t]], 2.6, C.blood, { w0: 2.2, w1: 2.2, peak: 0.5, ink: true, base: 1.5 }); },
  spite(p) { p.sweep([[1, 17], [7, 13], [12, 14], [17, 11], [23, 5]], 4, C.leaf, { w0: 3, w1: 1.4, peak: 0.5, ink: true, r: 2 }); for (const [x, y, u, v] of [[5.6, 14, 4, 6], [10.6, 14.4, 11.6, 22.6], [13.6, 12.6, 12, 3.4], [18, 10.6, 21, 17.4]] as const) spike(p, x, y, u, v, 3.8, C.bone); },
  stubborn(p) { shield(p, K, 11, 9.6, 0, S, IRON, S); p.flat([[21, 3], [16, 8], [18, 11], [13, 17], [14.6, 19], [19.6, 11], [18, 8.6], [22, 5]], S[5], true); },
  breath(p) { for (const [y, x, r, b] of [[6.6, 16, -1, 1.2], [12.4, 19, 1, 1.6], [18, 12, 1, 2]] as const) p.sweep([[1, y], [x - 4, y], [x + 1.6, y + r * 0.6], [x + 3, y + r * 3], [x + 0.6, y + r * 4.6], [x - 1.6, y + r * 3]], 3, C.blue, { w0: 1, w1: 1, peak: 0.5, ink: true, r: 1.6, base: b }); },
  stride(p) { boot(p, 11, 12.4, 8.4, 0, C.wood, S); },
  focus(p) { eye(p, 12, C.blue); },
  flow(p) { for (const [y, b] of [[18.6, 2.2], [12.4, 1.7], [6.2, 1.2]] as const) p.sweep([[1, y + 1.4], [5, y - 2], [9.6, y + 1.6], [14, y - 2], [18.4, y + 1.6], [23, y - 1.6]], 4.2, C.blue, { w0: 2, w1: 2, peak: 0.5, ink: true, r: 2, base: b }); },
  overflow(p) { for (const s of [-1, 1]) p.sweep([[12 + s * 4, 6], [12 + s * 9.4, 6.4], [12 + s * 10, 12], [12 + s * 9, 17]], 3, C.blue, { w0: 2.4, w1: 1.4, ink: true, base: 1.4 }); p.blob([[4, 7, 1], [12, 8.4], [20, 7, 1], [18, 13.4], [13.6, 16.4], [14, 19], [17.6, 22.6, 1], [6.4, 22.6, 1], [10, 19], [10.4, 16.4], [6, 13.4]], C.gold, { r: 3, base: 1.6, k: 1.9 }); p.blob([[3.4, 7], [12, 2.6], [20.6, 7], [12, 9.6]], C.blue, { r: 2, base: 1.1 }); },
};
const BUILD: Record<string, Draw> = {
  palisade(p) { [3, 7.6, 12, 16.4, 21].forEach((x, i) => { const y = [4, 1.6, 3.4, 1, 3.6][i]; p.solid([[x - 2.3, y + 4], [x, y], [x + 2.3, y + 4], [x + 2.3, 23], [x - 2.3, 23]], C.wood, { r: 2, base: 1.6 }); }); for (const y of [9, 17]) box(p, 0.6, y, 23.4, y + 2.4, C.wood, 1); },
  wall(p) { box(p, 1.4, 2, 22.6, 22.4, S, 2.6); for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) { const x0 = Math.max(1.4, 2 + c * 8 + (r & 1) * 4), x1 = Math.min(22.6, 9 + c * 8 + (r & 1) * 4), y = 2 + r * 5.1; if (x1 - x0 > 1.6) p.solid([[x0, y], [x1, y], [x1, y + 4.4], [x0, y + 4.4]], S, { r: 1.7, base: 1.5 + ((r * 3 + c * 5) % 3) * 0.3, ink: false }); } },
  gate(p) { for (let x = 5; x < 18; x += 3.6) box(p, x, 5, x + 3.2, 22.4, C.wood); for (const y of [8.4, 16]) box(p, 5, y, 19, y + 2.2, IRON); for (const x of [1, 19]) box(p, x, 3, x + 4, 23, S); box(p, 0.6, 1, 23.4, 4.6, S, 1.3); hoop(p, 15, 13.6, 2.4, 1.1, C.gold); },
  spikes(p) { for (const [x, u] of [[4, 1], [9, 8], [14, 15], [19, 22.4]] as const) { const a = axis(x, 21, u, 3); p.solid([a(0, -2.2), a(12, -2), a(a.len, 0), a(12, 2), a(0, 2.2)], C.wood, { r: 2 }); p.flat([a(12, -2), a(a.len, 0), a(12, 2)], C.bone[1], true); } box(p, 1, 18, 23, 22.6, C.wood, 1.5); },
  firepot(p) { flame(p, K, 13, 13, 9, 0.06); for (const s of [-1, 1]) p.sweep([[12 + s * 5, 16], [12 + s * 7, 19], [12 + s * 8.4, 23]], 2.6, IRON, { w0: 2.4, w1: 1.8, ink: true }); p.blob([[2.6, 11, 1], [12, 12], [21.4, 11, 1], [19, 17], [12, 20], [5, 17]], IRON, { r: 3.4, base: 1.7, k: 2 }); },
  ballista(p) { for (const s of [-1, 1]) p.rod(12, 14, 12 + s * 7, 23, 2.6, C.wood); p.rod(2, 11.4, 22, 11.4, 0.9, C.bone, { ink: false }); p.sweep([[1, 12], [4, 7], [12, 4.6], [20, 7], [23, 12]], 3.6, C.wood, { w0: 1.6, w1: 1.6, peak: 0.5, ink: true }); p.rod(12, 20, 12, 5, 3, C.wood); p.solid([[9, 7], [12, 0.4], [15, 7]], STEEL, { r: 2 }); },
  holylamp(p) { p.burst(K, 9.4, 11.4, [C.holy[4]], 12, 0.1, 3); p.solid([[7, 6], [17, 6], [16.4, 14.6], [7.6, 14.6]], C.holy, { r: 3, k: 0, base: 1 }); flame(p, K, 14, 7.4, 5, 0, [0xffffff, 0xffffff, 0xffffea, 0xffeeaa, 0xf0c25c, 0xb87e38]); p.solid(curve([[5.6, 6.6, 1], [12, 0.6, 1], [18.4, 6.6, 1]]), C.gold, { r: 2 }); box(p, 5.6, 14, 18.4, 16.4, C.gold); box(p, 10.4, 16.4, 13.6, 21, S); box(p, 6.4, 20.4, 17.6, 23, S); },
  brazier(p) { flame(p, K, 13, 13, 10, 0.06); p.blob([[2, 11, 1], [12, 12], [22, 11, 1], [18, 15.4], [13.6, 17], [13.8, 20], [18, 23, 1], [6, 23, 1], [10.2, 20], [10.4, 17], [6, 15.4]], IRON, { r: 3, base: 1.7, k: 2 }); },
  smithy(p) { p.rod(13, 5, 23, 2.4, 2.4, C.wood); p.solid([[9, 2], [14, 1], [15.4, 6.4], [10.4, 7.6]], STEEL, { r: 2 }); p.blob([[7.6, 13, 1], [17, 13, 1], [15.4, 16], [17, 19, 1], [7.6, 19, 1], [9, 16]], IRON, { r: 2.6, base: 2 }); box(p, 4.6, 18.4, 20, 22.8, IRON, 1.8); p.blob([[0.8, 9, 1], [6, 8, 1], [22.6, 8, 1], [22, 12.4, 1], [16.4, 14, 1], [7, 14, 1], [3.4, 12]], IRON, { r: 3, base: 1.6, k: 2 }); },
  herbs(p) { for (const [x, y, w] of [[3, 7, 4.6], [21, 7, 4.6], [7.4, 2.4, 5], [16.6, 2.4, 5], [12, 0.8, 5.4]] as const) p.sweep([[12, 16], [12 + (x - 12) * 0.5, 10], [x, y]], w, C.leaf, { peak: 0.6, w0: 1, ink: true, r: 2.2, base: x > 12 ? 1.9 : 1.4 }); p.solid([[5.6, 14], [18.4, 14], [16.6, 23], [7.4, 23]], [0xf0b088, 0xc47850, 0x8e5038, 0x5e3430, 0x3e2228, 0x1e0f16], { r: 3, base: 1.6 }); box(p, 4.6, 12.6, 19.4, 15.6, [0xf0b088, 0xc47850, 0x8e5038, 0x5e3430, 0x3e2228, 0x1e0f16], 1.2); },
  tower(p) { for (const s of [-1, 1]) p.rod(12 + s * 5, 12, 12 + s * 7.4, 23, 2.4, C.wood); p.rod(7, 15, 17.6, 21, 1.7, C.wood); p.rod(17, 15, 6.4, 21, 1.7, C.wood); for (const x of [5.6, 16.4]) box(p, x, 6, x + 2, 11, C.wood); box(p, 3.4, 10.4, 20.6, 14, C.wood, 1.3); p.solid([[1.6, 7.6], [12, 0.6], [22.4, 7.6]], S, { r: 2.6, base: 1.7 }); },
  grave(p) { grave(p, K, 12, 7.6); p.blob([[1, 23, 1], [3, 20], [12, 18.6], [21, 20], [23, 23, 1]], C.earth, { r: 2, base: 1.7 }); },
};
// 建築の札でも部材そのものを描き、色だけで取り付けを知らせない。
const WITH_PART: Record<string, Draw> = {
  ballista(p) {
    BUILD.ballista(p);
    for (const x of [5.5, 18.5]) {
      p.rod(x, 4.8, x, 12.2, 4, C.gold);
      for (const y of [5, 11.3]) p.rod(x-2, y, x+2, y, 1.4, IRON);
    }
  },
  spikes(p) {
    BUILD.spikes(p);
    for (const y of [10,16]) for (const x of [3,9,15]) {
      p.rod(x,y,x+6,y+6,1.5,C.teal,{ink:false});
      p.rod(x,y+6,x+6,y,1.5,C.teal,{ink:false});
    }
    p.dots([[3,10],[21,10],[9,16],[15,16],[21,22],[3,22]],C.bone[1]);
  },
  firepot(p) {
    flame(p, K, 13, 15, 8, 0.06);
    p.solid([[2,13],[22,13],[22,22],[2,22]], C.wood);
    for (const i of [0,1,2]) {
      const y = 14.5 + 3*i;
      for (const x of [3,9,15]) p.rod(x,y,x+5,y,2.2,C.flame,{base:3,k:0,ink:false});
    }
    p.orb(12,19,4,DARK,3); p.rod(9,20,15,20,1.7,C.flame,{base:1});
  },
  holylamp(p) {
    BUILD.holylamp(p);
    bell(p, K, 16, 6, 0.08, C.gold);
  },
};
const cache = new Map<string, string>();
const paint = (k: string, f: Draw | undefined, small = false): string => { const at = small ? `${k}'` : k; let u = cache.get(at); if (u) return u; const p = new Brush(SIZE); f?.(p); u = (small ? p.half() : p).url(); cache.set(at, u); return u; };
export const talentIcon = (id: string): string => paint(`t:${id}`, TALENT[id]);
export const buildIcon = (id: string, fitted = false): string => fitted && WITH_PART[id]
  ? paint(`part:${id}`, WITH_PART[id]) : paint(`b:${id}`, BUILD[id]);
export const MARKED = { builds: Object.keys(BUILD), talents: Object.keys(TALENT) };
