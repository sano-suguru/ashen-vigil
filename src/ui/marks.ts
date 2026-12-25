// 変化（技に付ける物）と能力の絵。どれも、起きることを一つの物か出来事で表す（星や輪の印で済ませない）。
import { noise, Pix, T, tone, type Tones } from './draw';

export const MARK_SIZE = 20;
type Draw = (p: Pix) => void;
const blade = (p: Pix, x0: number, y0: number, x1: number, y1: number, w = 2.6, t: Tones = T.steel): void => { const k = 0.24, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l; p.bar(x, y, x1, y1, w, t, 0.8); p.bar(x0, y0, x, y, 1.6, T.leather); p.bar(x - nx * 2.6, y - ny * 2.6, x + nx * 2.6, y + ny * 2.6, 1.5, T.gold); };
const shaft = (p: Pix, x0: number, y0: number, x1: number, y1: number): void => { const l = Math.hypot(x1 - x0, y1 - y0), c = (x1 - x0) / l, s = (y1 - y0) / l; p.bar(x0, y0, x1 - c * 3, y1 - s * 3, 1.3, T.wood); p.poly([[x1, y1], [x1 - c * 5 - s * 2.4, y1 - s * 5 + c * 2.4], [x1 - c * 5 + s * 2.4, y1 - s * 5 - c * 2.4]], T.steel, 0.3); for (const q of [0, 1.8]) p.line(x0 + c * q, y0 + s * q, x0 + c * q - s * 2 - c, y0 + s * q + c * 2 - s, 0xd8ccb0); };
const drop = (p: Pix, x: number, y: number, r: number, t: Tones): void => { p.ball(x, y, r, t); p.poly([[x, y - r * 2.4], [x + r * 0.8, y - r * 0.4], [x - r * 0.8, y - r * 0.4]], t, 0.36); };
const skull = (p: Pix, x: number, y: number, r: number): void => { p.ball(x, y, r, T.bone, r * 0.94); p.bar(x - r * 0.4, y + r, x + r * 0.4, y + r, r * 0.7, T.bone); for (const s of [-1, 1]) p.ball(x + s * r * 0.42, y + r * 0.1, r * 0.28, T.ink); };
const bone = (p: Pix, x0: number, y0: number, x1: number, y1: number, w = 2): void => { p.bar(x0, y0, x1, y1, w, T.bone); for (const [x, y] of [[x0, y0], [x1, y1]] as const) { p.ball(x - 1, y + 0.6, w * 0.72, T.bone); p.ball(x + 1, y - 0.6, w * 0.72, T.bone); } };
const soil = (p: Pix, y: number, t: Tones = T.earth, seed = 1): void => { p.fill(0, y - 1, 19, 19, (x, q) => (q > y + noise(x >> 1, 0, seed) * 1.6 ? tone(t, 0.42 + (q - y) * 0.1, x, q) : -1)); };
const pool = (p: Pix, x: number, y: number, w: number, h: number, t: Tones, seed = 2): void => { p.fill(x - w, y - h, x + w, y + h, (a, b) => { const d = Math.hypot((a - x) / w, (b - y) / h) + (noise(a >> 1, b, seed) - 0.5) * 0.2; return d > 1 ? -1 : d > 0.8 ? t[3] : tone(t, 0.3 + (b - y + h) * 0.08, a, b); }); };
const jaws = (p: Pix): void => { p.fill(1, 6, 18, 18, (x, y) => { const d = Math.hypot((x - 10) / 8.4, (y - 12) / 5); return d < 1.06 && d > 0.72 ? tone(T.iron, 0.2 + (y - 7) * 0.06, x, y) : -1; }); for (let i = 0; i < 6; i++) { const x = 3.4 + i * 2.6; p.poly([[x - 1.1, 9], [x + 1.1, 9], [x, 13]], T.steel, 0.3); } p.ball(10, 14, 1.6, T.gold); };
const candle = (p: Pix, x: number, y: number, h: number, f = 5): void => { p.bar(x, y, x, y - h, 3.4, T.linen); p.flame(x, y - h - 1, f, f * 0.62, 1); };
const plate = (p: Pix, x: number, y: number, t: Tones): void => { p.poly([[x - 6, y], [x, y - 2], [x + 6, y], [x + 5, y + 5], [x, y + 8], [x - 5, y + 5]], t, 0.4); };
const boot = (p: Pix, x: number, y: number, t: Tones): void => { p.poly([[x - 3, y - 9], [x + 2, y - 9], [x + 2, y - 3], [x + 7, y - 1], [x + 7, y + 2], [x - 3, y + 2]], t, 0.42); p.bar(x - 3, y + 2, x + 7, y + 2, 1.2, T.ink); };
const eye = (p: Pix, x: number, y: number, iris: Tones): void => { p.fill(x - 8, y - 5, x + 8, y + 5, (a, b) => (Math.abs(b - y) < 4.6 * (1 - ((a - x) / 8) ** 2) ? tone(T.linen, 0.1 + Math.abs(a - x) * 0.05, a, b) : -1)); p.ball(x, y, 3.2, iris); p.ball(x, y, 1.3, T.ink); };
const plume = (p: Pix, x0: number, y0: number, x1: number, y1: number, t: Tones = T.linen): void => { p.bar(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2, 2.4, t, 6); p.bar((x0 + x1) / 2, (y0 + y1) / 2, x1, y1, 6, t, 1.4); p.line(x0, y0, x1, y1, t[3]); };
const glass = (p: Pix, t: Tones): void => { p.poly([[5, 3], [15, 3], [11, 10], [15, 17], [5, 17], [9, 10]], T.blue, 0.5); p.poly([[7, 6], [13, 6], [10.4, 10], [9.6, 10]], t, 0.3); p.poly([[10, 12], [13.6, 16], [6.4, 16]], t, 0.3); for (const y of [2, 18]) p.bar(4, y, 16, y, 2, T.wood); };

const MOD: Record<string, Draw> = {
  echo(p) { p.slash(4, 16, 13, 270, 355, 3.4, T.ash, 1); p.tint(0x15161a, 0.42); p.slash(1, 19, 13, 270, 355, 4.2, T.steel, 1); },
  split(p) { for (const [x, y] of [[17, 3], [18, 10], [17, 17]] as const) blade(p, 7, 10, x, y, 2); p.ball(4, 10, 2.6, T.iron); },
  wide(p) { p.slash(10, 19, 17, 200, 340, 3.6, T.steel, 0.9); p.slash(10, 19, 9, 212, 328, 2.2, T.iron, 0.9); p.ball(10, 17, 1.8, T.leather); },
  narrow(p) { for (const [x, y] of [[1, 2], [18, 2], [1, 17], [18, 17]] as const) p.bar(x, y, 10 + (x - 10) * 0.4, 10 + (y - 10) * 0.4, 1, T.iron, 3); p.ball(10, 10, 3.2, T.fire); },
  embers(p) { soil(p, 15); p.flame(6, 16, 9, 5, 1); p.flame(13, 16, 13, 7, 3); },
  hallow(p) { pool(p, 10, 16, 9, 3, T.holy); for (const [x, h] of [[4, 5], [10, 11], [16, 6]] as const) p.bar(x, 15, x, 15 - h, 1.8, T.holy, 0.8); },
  taintmark(p) { pool(p, 10, 15, 9, 4, T.taint); p.ball(7, 12, 2.2, T.taint); p.ball(13, 9, 1.8, T.taint); p.ball(11, 4, 1.2, T.taint); },
  blood(p) { drop(p, 10, 12, 5.4, T.blood); p.set(8, 10, 0xffd8c0); p.set(8, 11, 0xffd8c0); },
  trap(p) { soil(p, 15); p.bar(10, 16, 10, 9, 1.6, T.wood); blade(p, 10, 2, 10, 16, 2.4); for (const x of [3, 16]) p.bar(x, 17, x + (x < 10 ? 2 : -2), 12, 1.4, T.wood, 0.6); p.line(3, 13, 16, 13, 0xc9b48c); },
  pull(p) { p.fill(5, 6, 16, 19, (x, y) => { const d = Math.hypot(x - 10, y - 12); return d < 6 && d > 3.4 && !(x > 11 && y < 12) ? tone(T.steel, 0.2 + (y - 6) * 0.06, x, y) : -1; }); p.poly([[4, 11], [7, 7], [8, 12]], T.steel, 0.3); for (let i = 0; i < 4; i++) p.ball(14 + (i % 2), 11 - i * 2.8, 1.5, T.iron); },
  hammer(p) { p.bar(5, 19, 11, 8, 2.2, T.wood); p.poly([[3, 6], [12, 1], [18, 9], [9, 14]], T.iron, 0.4); p.crack(5, 17, 6, 3, 4); },
  burst(p) { for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2, r = 6 + noise(i, 4) * 4; p.bar(10 + Math.cos(a) * 3, 10 + Math.sin(a) * 3, 10 + Math.cos(a) * r, 10 + Math.sin(a) * r, 2.6, i % 3 ? T.blood : T.bone, 0.8); } p.ball(10, 10, 2.6, T.fire); },
  chain(p) { skull(p, 4, 5, 3.2); skull(p, 15, 8, 3.2); skull(p, 6, 15, 3.2); p.line(7, 5, 12, 7, 0xffd060); p.line(13, 11, 9, 14, 0xffd060); },
  return(p) { p.fill(1, 2, 18, 18, (x, y) => { const d = Math.hypot(x - 9, y - 10); return d < 7.6 && d > 5 && !(x < 8 && y > 8 && y < 16) ? tone(T.wood, 0.2 + (y - 3) * 0.05, x, y) : -1; }); p.poly([[0, 9], [7, 9], [4, 15]], T.steel, 0.3); },
  seek(p) { eye(p, 10, 8, T.blood); shaft(p, 1, 19, 9, 13); },
  thirst(p) { p.poly([[2, 3], [18, 3], [16, 8], [4, 8]], T.red, 0.5); for (const x of [5, 14]) p.poly([[x - 1.6, 7], [x + 1.6, 7], [x, 14]], T.bone, 0.3); drop(p, 10, 16, 2.4, T.blood); },
  wound(p) { p.fill(1, 1, 18, 18, (x, y) => tone(T.leather, 0.3 + noise(x >> 1, y >> 1, 6) * 0.2, x, y)); p.poly([[2, 15], [7, 8], [17, 3], [12, 11]], T.blood, 0.6); for (const [x, h] of [[7, 5], [11, 7]] as const) p.bar(x, 11, x, 11 + h, 1.6, T.blood); },
  around(p) { for (const [x, y] of [[10, 0], [19, 10], [10, 19], [0, 10]] as const) blade(p, 10 + (x - 10) * 0.12, 10 + (y - 10) * 0.12, x, y, 2.4); p.ball(10, 10, 2, T.leather); },
  swift(p) { plume(p, 2, 18, 17, 2); p.line(1, 8, 6, 5, 0x94bcd0); p.line(9, 18, 14, 14, 0x94bcd0); },
  linger(p) { glass(p, T.gold); },
};

const TALENT: Record<string, Draw> = {
  edge(p) { p.poly([[1, 13], [13, 9], [18, 13], [6, 18]], T.stone, 0.4); blade(p, 2, 15, 17, 1, 3); p.set(14, 9, 0xffe9a0); p.set(16, 7, 0xfff4c0); },
  tempo(p) { for (const [y, t] of [[5, T.iron], [10, T.steel], [15, T.blue]] as const) blade(p, 1, y + 2, 18, y - 1, 2.2, t); },
  deep(p) { for (const [i, w] of [1.2, 1.8, 3].entries()) { const x = 3 + i * 5; p.bar(x, 15, x + 5, 3, w, T.blood, 0.8); } drop(p, 15, 16, 2.2, T.blood); }, press(p) { blade(p, 2, 18, 17, 3, 3.2); for (const [x, y] of [[1, 9], [4, 4], [9, 1]] as const) p.line(x, y, x + 4, y - 3, 0xc43a30); p.ball(15, 14, 2, T.blood); },
  execute(p) { p.bar(3, 1, 3, 19, 2, T.wood); p.bar(16, 1, 16, 19, 2, T.wood); p.poly([[4, 3], [15, 3], [15, 7], [4, 13]], T.steel, 0.36); p.line(5, 13, 15, 8, 0xc43a30); p.bar(3, 17, 16, 17, 2.4, T.wood); },
  heft(p) { p.poly([[5, 7], [15, 7], [18, 18], [2, 18]], T.iron, 0.42); p.fill(6, 0, 14, 8, (x, y) => { const d = Math.hypot(x - 10, y - 5); return d < 4.4 && d > 2 ? tone(T.iron, 0.2 + y * 0.07, x, y) : -1; }); },
  crack(p) { p.ball(10, 9, 7.4, T.steel); p.poly([[3, 10], [17, 10], [16, 18], [4, 18]], T.steel, 0.44); p.fill(5, 10, 15, 11, () => 0x0d0c10); p.line(12, 1, 9, 6, 0x0d0c10); p.line(9, 6, 13, 9, 0x0d0c10); p.line(13, 9, 11, 17, 0x0d0c10); },
  steady(p) { p.bar(10, 0, 10, 10, 5, T.wood); for (const [x, y] of [[1, 16], [6, 19], [14, 19], [19, 15]] as const) p.bar(10, 9, x, y, 3.6, T.wood, 1.2); },
  aftershock(p) { soil(p, 13); p.crack(10, 15, 9, 6, 3); for (const [x, h] of [[3, 7], [8, 10], [15, 8]] as const) p.poly([[x - 2, 14], [x, 14 - h], [x + 2.4, 14]], T.stone, 0.4); },
  echoes(p) { p.fill(4, 3, 16, 16, (x, y) => (Math.abs(x - 10) < (y < 6 ? 2.6 + (y - 3) * 0.6 : 4.4 + (y > 12 ? (y - 12) * 0.7 : 0)) ? tone(T.bronze, 0.2 + (x - 5) * 0.07, x, y) : -1)); p.ball(10, 17, 1.8, T.iron); for (const s of [-1, 1]) for (const r of [8, 10]) p.line(10 + s * r, 6, 10 + s * r, 12, 0xe0b050); },
  aim(p) { p.ball(11, 9, 8, T.linen); p.ball(11, 9, 5.4, T.red); p.ball(11, 9, 2.4, T.linen); shaft(p, 1, 19, 11, 9); },
  far(p) { p.poly([[0, 17], [6, 7], [10, 13], [14, 4], [19, 17]], T.stone, 0.5); p.poly([[12, 8], [14, 4], [16, 9]], T.linen, 0.3); p.bar(1, 19, 9, 13, 3.4, T.bronze); p.bar(8, 14, 11, 11.6, 4.6, T.bronze); },
  traps: jaws, fork(p) { shaft(p, 2, 18, 17, 9); shaft(p, 2, 18, 10, 1); }, light(p) { boot(p, 6, 16, T.leather); plume(p, 7, 10, 18, 2); },
  coal(p) { p.poly([[2, 14], [5, 7], [12, 5], [18, 11], [15, 18], [5, 18]], T.ink, 0.4); for (const [x, y, u, v] of [[6, 10, 10, 13], [10, 13, 9, 17], [10, 13, 15, 10]] as const) p.line(x, y, u, v, 0xf5922e); p.set(10, 13, 0xfff4c0); },
  spread(p) { p.flame(4, 19, 8, 5, 1); p.flame(10, 17, 15, 7, 2); p.flame(16, 19, 9, 5, 4); }, brew(p) { p.bar(10, 1, 10, 7, 3.6, T.blue); p.ball(10, 13, 6, T.blue); p.fill(4, 12, 16, 19, (x, y) => (Math.hypot(x - 10, y - 13) < 5 ? tone(T.red, 0.2 + (y - 12) * 0.08, x, y) : -1)); p.bar(8, 1, 12, 1, 2, T.wood); },
  fuel(p) { drop(p, 7, 13, 5, T.ink); p.set(5, 12, 0x8a86a8); p.flame(14, 18, 14, 8, 2); }, inferno(p) { p.flame(10, 19, 19, 17, 2); p.flame(10, 19, 9, 6, 3, T.holy); },
  wick(p) { candle(p, 10, 19, 8, 9); p.ball(6, 18, 1.8, T.linen); }, solace(p) { p.ball(10, 9, 9, T.holy); p.poly([[4, 4], [16, 4], [16, 11], [10, 19], [4, 11]], T.steel, 0.42); p.bar(10, 6, 10, 14, 1.4, T.gold); },
  mark(p) { p.fill(1, 1, 18, 18, (x, y) => (Math.hypot(x - 10, y - 10) < 8.6 ? tone(T.leather, 0.3 + noise(x >> 1, y >> 1, 2) * 0.24, x, y) : -1)); p.bar(10, 4, 10, 16, 2.4, T.fire); p.bar(5, 8, 15, 8, 2.4, T.fire); },
  rest(p) { p.poly([[4, 19], [4, 12], [7, 9], [12, 9], [15, 12], [15, 19]], T.stone, 0.42); p.ball(10, 4, 3.6, T.holy); p.set(4, 6, 0xffeeb0); p.set(16, 5, 0xffeeb0); }, vigil(p) { eye(p, 10, 12, T.gold); candle(p, 10, 5, 0, 5); for (const x of [4, 10, 16]) p.line(x, 17, x + (x - 10) * 0.2, 19, 0xa89a80); },
  filth(p) { pool(p, 10, 13, 9.4, 5.6, T.taint, 5); p.fill(4, 9, 15, 13, (x, y) => (Math.hypot((x - 9) / 4, (y - 11) / 1.6) < 1 ? 0xb0c858 : -1)); drop(p, 14, 6, 2.2, T.taint); },
  graves(p) { soil(p, 14); p.bar(4, 15, 14, 2, 1.8, T.wood); p.poly([[1, 13], [6, 12], [8, 17], [3, 19]], T.iron, 0.4); for (const x of [12, 14, 16]) p.bar(x, 15, x + (x - 14) * 0.5, 9, 1.5, T.bone); },
  price(p) { p.ball(9, 9, 7, T.gold); p.ball(9, 9, 4.4, T.bronze); p.bar(9, 6, 9, 12, 1.6, T.gold); drop(p, 14, 15, 3.4, T.blood); }, contagion(p) { for (const [x, y, r] of [[5, 13, 4.4], [13, 7, 3.6], [16, 15, 2.4]] as const) { p.ball(x, y, r, T.taint); p.ball(x - r * 0.2, y - r * 0.1, r * 0.35, T.ink); } p.bar(7, 11, 11, 8, 1.4, T.taint); p.bar(14, 10, 15, 13, 1.2, T.taint); },
  hollow(p) { p.bar(10, 1, 10, 19, 2, T.bone); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { p.bar(10, 4 + i * 3.8, 10 + s * 7, 5 + i * 3.6, 1.5, T.bone); p.bar(10 + s * 7, 5 + i * 3.6, 10 + s * 5, 7.4 + i * 3.4, 1.3, T.bone); } p.ball(10, 10, 3, T.violet); },
  marrow(p) { bone(p, 4, 16, 16, 4, 3.6); }, plate(p) { plate(p, 13, 3, T.iron); plate(p, 10, 6, T.bronze); plate(p, 7, 10, T.steel); }, mend(p) { bone(p, 3, 17, 9, 11, 2.8); bone(p, 11, 9, 17, 3, 2.8); for (const k of [-1.8, 0, 1.8]) p.bar(8 + k, 8 + k * -1 + 0.4, 12 + k, 12 - k + 0.4, 1.1, T.red); },
  spite(p) { p.bar(1, 15, 18, 6, 2.4, T.green); for (const [x, y, u, v] of [[5, 13, 3, 6], [9, 11, 12, 18], [13, 8, 10, 2], [16, 7, 19, 13]] as const) p.bar(x, y, u, v, 2.4, T.bone, 0.6); }, stubborn(p) { p.poly([[2, 2], [18, 2], [18, 10], [10, 19], [2, 10]], T.iron, 0.42); p.bar(10, 3, 10, 17, 1.6, T.bronze); for (const [x, y, u, v] of [[15, 2, 12, 8], [12, 8, 16, 11], [4, 5, 7, 9]] as const) p.line(x, y, u, v, 0x0d0c10); p.bar(1, 1, 6, 6, 1.4, T.wood); },
  breath(p) { for (const [x, y, r, w] of [[13, 7, 4.4, 2], [9, 14, 3.2, 1.8]] as const) { p.fill(x - r - 1, y - r - 1, x + r + 1, y + r + 1, (a, b) => { const d = Math.hypot(a - x, b - y); return Math.abs(d - r) < w / 2 && !(a < x && b > y) ? tone(T.blue, 0.1 + (b - y + r) * 0.06, a, b) : -1; }); p.bar(x - 11, y - r, x, y - r, w, T.blue); } p.bar(1, 11, 9, 11, 1.8, T.blue); },
  stride(p) { boot(p, 4, 12, T.leather); boot(p, 11, 17, T.leather); }, focus(p) { eye(p, 10, 11, T.blue); p.bar(3, 4, 17, 4, 1.4, T.leather); p.set(10, 11, 0xffffff); }, flow(p) { for (let i = 0; i < 3; i++) p.fill(0, 3 + i * 5, 19, 9 + i * 5, (x, y) => { const c = 5 + i * 5 + Math.sin(x * 0.7 + i * 2) * 1.8; return Math.abs(y - c) < 1.5 ? tone(T.blue, 0.2 + i * 0.16 + (y - c) * 0.1, x, y) : -1; }); }, overflow(p) { p.poly([[4, 8], [16, 8], [14, 16], [6, 16]], T.bronze, 0.4); p.bar(6, 18, 14, 18, 2, T.bronze); p.fill(3, 4, 17, 9, (x, y) => (Math.hypot((x - 10) / 7, (y - 8) / 4) < 1 ? tone(T.blue, 0.1 + (y - 4) * 0.08, x, y) : -1)); for (const x of [3, 17]) p.bar(x, 8, x, 15, 2, T.blue); },
};

/** 建てる物。札の大きさで見て、立てた時の姿と同じ物に見えるように。 */
const BUILD: Record<string, Draw> = {
  palisade(p) { for (let i = 0; i < 5; i++) { const x = 2.4 + i * 3.8, t = 4 + (i % 2) * 1.6; p.bar(x, 18, x, t + 1, 3.2, T.wood); p.set(x, t - 1, 0xd8b080); } p.bar(0, 11, 19, 10, 1.8, T.leather); },
  wall(p) { p.fill(1, 6, 18, 18, (x, y) => { const r = Math.floor((y - 6) / 4), u = (x + (r % 2) * 3) % 6; return (y - 6) % 4 === 3 || u === 5 ? 0x24211f : tone(T.stone, 0.25 + noise(Math.floor((x + (r % 2) * 3) / 6), r, 4) * 0.4, x, y); }); for (const x of [1, 8, 15]) p.fill(x, 2, x + 3, 5, (a, b) => tone(T.stone, 0.2 + (b - 2) * 0.1, a, b)); },
  gate(p) { p.fill(4, 4, 15, 18, (x) => (x === 9 || x === 10 ? 0x1c1410 : tone(T.wood, 0.35 + ((x - 4) % 3) * 0.16, x, 0))); p.bar(4, 8, 15, 8, 1.6, T.iron); p.bar(4, 14, 15, 14, 1.6, T.iron); p.bar(2, 18, 2, 2, 3, T.stone); p.bar(17, 18, 17, 2, 3, T.stone); p.bar(1, 3, 18, 3, 2.4, T.wood); },
  spikes(p) { p.fill(1, 14, 18, 18, (x, y) => tone(T.wood, 0.4 + (y - 14) * 0.12, x, y)); for (let i = 0; i < 5; i++) { p.bar(3 + i * 3.6, 15, 4.4 + i * 3.6, 5 + (i % 2) * 3, 2.4, T.bone, 0.5); } },
  firepot(p) { p.poly([[4, 10], [16, 10], [14, 17], [6, 17]], T.iron, 0.4); p.bar(6, 18, 4, 19.4, 1.8, T.iron); p.bar(14, 18, 16, 19.4, 1.8, T.iron); p.flame(10, 10, 9, 8, 2); p.bar(5, 14, 3, 18, 1.4, T.ink); },
  ballista(p) { p.bar(3, 18, 10, 11, 2, T.wood); p.bar(17, 18, 10, 11, 2, T.wood); p.bar(2, 9, 7, 4, 2.4, T.wood); p.bar(7, 4, 13, 4, 2.4, T.wood); p.bar(13, 4, 18, 9, 2.4, T.wood); p.line(2, 10, 10, 14, 0xe8dcc0); p.line(18, 10, 10, 14, 0xe8dcc0); shaft(p, 10, 15, 10, 0); },
  holylamp(p) { p.bar(10, 19, 10, 12, 2.6, T.stone); p.bar(6, 19, 14, 19, 1.8, T.stone); p.ball(10, 7, 5.4, T.holy); p.poly([[5, 4], [10, 0], [15, 4]], T.bronze, 0.4); p.bar(5, 4, 5, 11, 1.2, T.bronze); p.bar(15, 4, 15, 11, 1.2, T.bronze); p.bar(5, 12, 15, 12, 1.6, T.bronze); },
  brazier(p) { p.poly([[3, 10], [17, 10], [13, 14], [7, 14]], T.iron, 0.4); p.bar(10, 14, 10, 18, 2, T.iron); p.bar(5, 19, 15, 19, 1.8, T.iron); p.flame(6.6, 10, 6, 4.4, 3); p.flame(11, 10, 10, 7, 1); },
  smithy(p) { p.poly([[2, 7], [18, 7], [15, 11], [12, 12], [12, 15], [15, 18], [5, 18], [8, 15], [8, 12], [5, 11]], T.iron, 0.42); p.bar(6, 5, 13, 1, 1.6, T.wood); p.poly([[2, 4], [5, 1], [8, 4], [5, 7]], T.steel, 0.4); },
  herbs(p) { p.bar(1, 13, 18, 13, 2.4, T.wood); p.bar(3, 14, 3, 19, 1.8, T.wood); p.bar(16, 14, 16, 19, 1.8, T.wood); p.bar(5, 11, 5, 5, 3.4, T.blue); p.fill(4, 8, 6, 11, () => 0xa83a30); for (const [x, y] of [[10, 4], [13, 6], [12, 2], [15, 4]] as const) p.ball(x, y, 1.8, T.green); p.line(12, 6, 12, 11, 0x76884a); },
  tower(p) { p.bar(5, 19, 7, 8, 1.8, T.wood); p.bar(15, 19, 13, 8, 1.8, T.wood); p.line(6, 17, 14, 11, 0x86623c); p.line(14, 17, 6, 11, 0x86623c); p.fill(4, 6, 16, 9, (x, y) => tone(T.wood, 0.3 + (y - 6) * 0.14, x, y)); p.bar(5, 7, 5, 4, 1.4, T.wood); p.bar(15, 7, 15, 4, 1.4, T.wood); p.ball(10, 5, 1.6, T.gold); p.poly([[3, 4.6], [9.5, 0], [10.5, 0], [17, 4.6]], T.stone, 0.7); }, // 急な板屋根の物見櫓。軒を反らせない
  grave(p) { soil(p, 16); p.poly([[5, 17], [5, 6], [7, 3], [13, 3], [15, 6], [15, 17]], T.stone, 0.42); p.bar(10, 6, 10, 13, 1.4, T.ink); p.bar(7.4, 8, 12.6, 8, 1.4, T.ink); },
};

const LINE_BACK: Record<string, number> = { blade: 0x2a3440, weight: 0x3a3022, string: 0x28351f, ash: 0x43241a, light: 0x40361e, rot: 0x26301c, bone: 0x37332c, wind: 0x213440, mod: 0x2c2638, build: 0x33302b };
const cache = new Map<string, string>();
function paint(key: string, back: number, draw: Draw | undefined): string {
  let u = cache.get(key); if (u) return u;
  const n = MARK_SIZE, bg = new Pix(n), art = new Pix(n); bg.fill(0, 0, n, n, (x, y) => (Math.hypot(x - 10, y - 9) + noise(x, y, 7) * 2 < 9 ? back : ((back >> 1) & 0x7f7f7f)));
  draw?.(art); art.outline(); u = bg.over(art).url(); cache.set(key, u); return u;
}
export const modIcon = (id: string): string => paint(`m:${id}`, LINE_BACK.mod, MOD[id]);
export const talentIcon = (id: string, line: string): string => paint(`t:${id}`, LINE_BACK[line], TALENT[id]);
export const buildIcon = (id: string): string => paint(`b:${id}`, LINE_BACK.build, BUILD[id]);
export const MARKED = { mods: Object.keys(MOD), builds: Object.keys(BUILD), talents: Object.keys(TALENT) };
