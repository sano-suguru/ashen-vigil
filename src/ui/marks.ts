// 変化（技に付ける物）・能力・建てる物の絵。変化と能力は、くすんだ銀に彫った紋で揃え、色は属性の一色だけを差す。並べて見る絵なので、一つずつが目立つと画面が騒がしくなる。
import { Cut, type Ramp4 } from './cut';
import { Fine, tone, type Tones } from './draw';
import { along, arrow, bone, fire, M, pool, sword, type Draw, type Pt } from './stuff';
import { bell, jaws, N, skull as face } from './skill-art';

const MARK_SIZE = 24;
/** 紋の地金。 */
const P: Tones = [0xd8d2c4, 0xa39c8f, 0x716b63, 0x4a4642, 0x2d2a29];
const INK = 0x100d0e;
/** 1 画素ずつ切り出す紋の地金。 */
const S: Ramp4 = [0xdcd6c8, 0xa29b8e, 0x6c665f, 0x423e3b];
const ray = (cx: number, cy: number, a: number) => (r: number, w: number): Pt => [cx + Math.cos(a) * r - Math.sin(a) * w, cy + Math.sin(a) * r + Math.cos(a) * w];
/** 二面の楔。q は中心からの向き。 */
const wedge = (p: Cut, q: (r: number, w: number) => Pt, r0: number, r1: number, w: number, t: Ramp4): void => { p.facet([q(r0, -w), q(r1, 0), q(r0, w)], t[2]); const lit = q(r0, -w)[0] + q(r0, -w)[1] < q(r0, w)[0] + q(r0, w)[1] ? -w : w; p.paint([q(r0, lit), q(r1, 0), q(r0, 0)], t[0]); };


const drop = (p: Fine, x: number, y: number, r: number, t: Tones): void => { p.fill(x - r, y - r * 2.5, x + r, y + r, (X, Y) => { const v = (y - Y) / (r * 2.4), w = v <= 0 ? Math.sqrt(Math.max(0, 1 - ((Y - y) / r) ** 2)) : (1 - v) ** 0.8; return v > 1 || Math.abs(X - x) > w * r ? -1 : tone(t, 0.34 + ((X - x) / r) * 0.3 + ((Y - y) / r) * 0.12, X, Y); }); p.ball(x - r * 0.36, y - r * 0.2, r * 0.2, [t[0], t[0]]); };
const ring = (p: Fine, x: number, y: number, r: number, w: number, t: Tones, ry = r): void => { p.fill(x - r, y - ry, x + r, y + ry, (X, Y) => { const u = (X - x) / r, v = (Y - y) / ry, d = Math.hypot(u, v); return d > 1 || d < 1 - w / r ? -1 : tone(t, 0.34 + (u + v) * 0.26, X, Y); }); };
const eye = (p: Fine, x: number, y: number, w: number, iris: Tones): void => { p.fill(x - w, y - w, x + w, y + w, (X, Y) => { const h = w * 0.62 * (1 - ((X - x) / w) ** 2), d = Math.abs(Y - y); return d > h ? -1 : d > h - 1.3 ? tone(P, 0.16 + (Y > y ? 0.34 : 0), X, Y) : 0x1c191b; }); p.ball(x, y, w * 0.36, iris); p.ball(x, y, w * 0.15, [INK, INK]); p.ball(x - w * 0.12, y - w * 0.14, 0.6, [0xf4efe0, 0xf4efe0]); };
const shield = (p: Fine, x: number, y: number, r: number, t: Tones): void => { const o: Pt[] = [[x - r * 0.84, y - r * 0.86], [x, y - r], [x + r * 0.84, y - r * 0.86], [x + r * 0.84, y + r * 0.1], [x + r * 0.5, y + r * 0.64], [x, y + r], [x - r * 0.5, y + r * 0.64], [x - r * 0.84, y + r * 0.1]]; p.poly(o, t, 0.4); p.face([o[1], o[2], o[3], o[4], o[5]].map(([a, b]): Pt => [x + (a - x) * 0.78, y + (b - y) * 0.8]), t[3]); };
const boot = (p: Fine, x: number, y: number, k: number, t: Tones): void => { const q = (a: number, b: number): Pt => [x + a * k, y + b * k]; p.poly([q(-3.6, -9), q(2.8, -9), q(2.6, -0.4), q(8, 2.6), q(8.6, 6), q(-3.8, 6)], t, 0.36); p.bar(...q(-3.6, 6.2), ...q(8.6, 6.2), 1.7, [t[3], t[4]]); p.bar(...q(-3.8, -8.4), ...q(3, -8.4), 1.8, t); };
/** 羽。軸から両側へ、先に向かって細る。 */
const plume = (p: Fine, x0: number, y0: number, x1: number, y1: number, w: number, t: Tones): void => { const { l, at } = along(x0, y0, x1, y1), dx = (x1 - x0) / l, dy = (y1 - y0) / l; p.fill(0, 0, 24, 24, (X, Y) => { const k = ((X - x0) * dx + (Y - y0) * dy) / l, u = (Y - y0) * dx - (X - x0) * dy; if (k < 0.2 || k > 1) return -1; const h = w * Math.sin(((k - 0.2) / 0.8) ** 0.7 * 3.1416) ** 0.7; return Math.abs(u) > h || (Math.abs(((k * 7 + Math.abs(u) * 0.16) % 1) - 0.5) > 0.44 && Math.abs(u) > h * 0.35) ? -1 : tone(t, u < 0 ? 0.16 : 0.48, X, Y); }); p.line(x0, y0, ...at(l * 0.94), t[3], 1); };
const link = (p: Fine, x: number, y: number, a: number, r: number, t: Tones): void => { const c = Math.cos(a), s = Math.sin(a); p.fill(x - r * 1.6, y - r * 1.6, x + r * 1.6, y + r * 1.6, (X, Y) => { const u = (X - x) * c + (Y - y) * s, v = -(X - x) * s + (Y - y) * c, d = Math.hypot(Math.max(0, Math.abs(u) - r * 0.7), v); return d > r * 0.78 || d < r * 0.34 ? -1 : tone(t, 0.36 + ((X - x) + (Y - y)) / r * 0.2, X, Y); }); };
const candle = (p: Fine, x: number, y: number, h: number, w: number, f: number): void => { p.glow(x, y - h, f, 0xd08a3c, 0.4); p.fill(x - w / 2, y - h, x + w / 2, y, (X, Y) => tone(M.bone, 0.2 + ((X - x) / w + 0.5) * 0.5 + (Y - y + h < 1.4 ? -0.16 : 0), X, Y)); fire(p, x, y - h - 0.4, f, f * 0.5, 0.08); };
const flask = (p: Fine, x: number, y: number, r: number, t: Tones): void => { p.poly([[x - r * 0.3, y - r * 1.9], [x + r * 0.3, y - r * 1.9], [x + r * 0.3, y - r * 0.8], [x - r * 0.3, y - r * 0.8]], M.moon, 0.4); p.ball(x, y, r, [0x9fb0ba, 0x5f7788, 0x33424e, 0x232e3a, 0x161d25]); p.fill(x - r, y - r * 0.2, x + r, y + r, (X, Y) => (Math.hypot(X - x, Y - y) < r * 0.8 ? tone(t, 0.3 + (X - x) / r * 0.24 + (Y - y) / r * 0.2, X, Y) : -1)); p.bar(x - r * 0.46, y - r * 1.95, x + r * 0.46, y - r * 1.95, 1.8, M.hide); p.ball(x - r * 0.44, y - r * 0.4, 0.8, [0xf4f6f4, 0xf4f6f4]); };

/** 大きな形一つで示す紋。1 画素ずつ切り出す。頭の字は m が変化、t が能力。 */
const HARD: Record<string, (p: Cut) => void> = {
  'm:echo'(p) { p.moon(16, 11.5, 9.4, 21, 12.5, 8.4, [S[2], S[2], S[3], S[3]], 1); p.moon(11, 11.5, 10.4, 17, 12.5, 9.4, S, 1); },
  'm:split'(p) { p.facet([[0.5, 10.5], [8.5, 10.5], [8.5, 12.5], [0.5, 12.5]], S[1]); for (const a of [-0.62, 0.62, 0]) wedge(p, ray(6, 11.5, a), 4, 17, 3, S); p.orb(6.5, 11.5, 3, N.gold); },
  'm:wide'(p) { p.moon(11.5, 14, 12, 11.5, 20, 12.4, S, 1); p.orb(11.5, 19, 3, N.gold); },
  'm:narrow'(p) { for (let i = 0; i < 4; i++) wedge(p, ray(11.5, 11.5, 0.7854 + i * 1.5708), 15, 4.6, 3.6, S); p.orb(11.5, 11.5, 3, N.flame); },
  'm:embers'(p) { const f = (x: number, h: number, w: number): void => { for (const [k, c] of [[1, N.flame[2]], [0.7, N.flame[1]], [0.4, N.flame[0]]] as const) p.shape((X, Y) => { const v = (17 - Y) / (h * k), u = X - x - Math.sin(v * 3) * w * 0.16; return v >= 0 && v <= 1 && Math.abs(u) <= (w / 2) * k * (v < 0.25 ? 0.8 + v * 0.8 : ((1 - v) / 0.75) ** 0.8) ? c : -1; }, k === 1 ? 1 : 0); }; f(6, 10, 8); f(17, 9, 7); f(12, 16, 10); p.facet([[1.5, 16.5], [21.5, 16.5], [18.5, 21.5], [4.5, 21.5]], (x, y) => (y < 18 ? S[1] : x < 11 ? S[2] : S[3])); },
  'm:trap'(p) { for (const a of [-1.5708, 2.618, 0.5236]) wedge(p, ray(11.5, 13, a), 1, 12.4, 3.8, S); p.orb(11.5, 13, 3, N.blood); },
  'm:burst'(p) { for (let i = 0; i < 8; i++) { const q = ray(11.5, 11.5, i * 0.7854 + 0.3927); p.facet([q(5, -3.6), q(12.6, 0), q(5, 3.6)], i & 1 ? N.blood[2] : N.blood[1], 0); } face(p, 5, 5, S); },
  'm:chain'(p) { const link = (cx: number, cy: number, t: Ramp4): void => { p.shape((x, y) => { const u = (x - cx - (y - cy)) * 0.7071, v = (x - cx + (y - cy)) * 0.7071, d = Math.hypot(Math.max(0, Math.abs(u) - 3), v); return d <= 4 && d > 1.7 ? (v < -0.4 ? t[0] : v < 2 ? t[1] : t[2]) : -1; }); }; link(5.5, 17.5, S); link(17.5, 5.5, S); link(11.5, 11.5, N.gold); },
  'm:return'(p) { p.ring(11.5, 11.5, 10, 4, (x, y) => (y > 12 && x > 9 ? -1 : x + y < 18 ? S[0] : x + y < 24 ? S[1] : S[2]), 1); p.facet([[10.5, 11.5], [22.5, 12.5], [18.5, 21.5]], S[0]); p.paint([[14.5, 12.5], [22.5, 12.5], [18.5, 21.5]], S[1]); },
  't:aftershock'(p) { for (const [a, b, x, y] of [[0.5, 9.5, 4, 11], [13.5, 22.5, 19, 9], [5.5, 17.5, 12, 1]] as const) { p.facet([[a, 20.5], [x, y], [b, 20.5]], S[2]); p.paint([[a, 20.5], [x, y], [a + (b - a) * 0.42, 20.5]], S[0]); } p.facet([[-0.5, 19.5], [23.5, 19.5], [23.5, 21.5], [-0.5, 21.5]], S[3]); },
  't:traps'(p) { jaws(p, 11.5, 13.5, 11, 6.6, 7.4, S, N.blood[1]); },
  't:fork'(p) { for (const [a, r] of [[-1.35, 13], [-0.22, 13]] as const) { const q = ray(10, 13.5, a); p.facet([q(0, -1.4), q(r - 5, -1.4), q(r - 5, 1.4), q(0, 1.4)], N.wood[1]); wedge(p, q, r - 5, r + 1, 3.4, N.steel); } const q = ray(10, 13.5, 2.356); p.facet([q(-2, -2), q(12, -2), q(12, 2), q(-2, 2)], (x, y) => (x + y < 23 ? N.wood[0] : N.wood[1])); },
  'm:around'(p) { for (let i = 0; i < 4; i++) wedge(p, ray(11.5, 11.5, i * 1.5708), 2, 11.8, 3.4, S); p.orb(11.5, 11.5, 3, N.gold); },
  't:tempo'(p) { for (const [y, x, w] of [[4.5, 16, 2.6], [18.5, 16, 2.6], [11.5, 22, 3.6]] as const) { p.facet([[x - 17, y], [x - 5, y - w], [x, y], [x - 5, y + w]], S[2]); p.paint([[x - 17, y], [x - 5, y - w], [x, y]], S[0]); } },
  't:echoes'(p) { for (const s of [-1, 1]) p.ring(11.5, 11.5, 11.8, 1.5, (x) => ((x - 11.5) * s > 7.6 ? S[1] : -1), 1); bell(p, 5, 3, N.gold); },
};

const MOD: Record<string, Draw> = {
  hallow(p) { ring(p, 12, 17, 9.4, 1.5, M.brass, 4.4); p.bar(12, 3.4, 12, 17, 2.4, M.light); p.bar(7.4, 7.6, 16.6, 7.6, 2.4, M.light); },
  taintmark(p) { pool(p, 12, 16.4, 9.6, 4.6, M.rot); p.ball(9, 14.6, 2.6, M.rot); p.ball(15.4, 11.4, 1.7, M.rot); p.ball(12.4, 6.4, 1.2, M.rot); },
  blood(p) { drop(p, 12, 14.4, 5.8, M.blood); },
  pull(p) { p.fill(3, 7, 20, 23, (X, Y) => { const d = Math.hypot(X - 11, Y - 14.4); return d < 6.8 && d > 4 && !(X < 11 && Y < 13) ? tone(P, 0.2 + (X - 6) * 0.05, X, Y) : -1; }); p.face([[2.8, 14.6], [5.6, 7.6], [8.6, 14.6]], P[0]); for (let i = 0; i < 2; i++) link(p, 16.4, 9.6 - i * 5.6, 1.5708, 2.8, [P[1], P[2], P[3], P[4]]); },
  hammer(p) { const { at } = along(4.4, 21.4, 15.6, 7); p.bar(...at(0), ...at(16), 2.2, M.wood); p.poly([at(11, -7), at(18.6, -7), at(18.6, 7), at(11, 7)], P, 0.42); p.bar(...at(11.4, 0), ...at(18.2, 0), 2, M.brass); },
  seek(p) { eye(p, 12, 10.6, 10.4, M.red); p.face([[9.4, 18], [14.6, 18], [12, 22.6]], M.blood[1]); },
  thirst(p) { p.poly([[2.6, 4.4], [21.4, 4.4], [19, 9.4], [5, 9.4]], M.red, 0.46); for (const x of [6.8, 17.2]) { p.face([[x - 2, 8.4], [x + 0.2, 8.4], [x, 16.6]], P[0]); p.face([[x + 0.2, 8.4], [x + 2, 8.4], [x, 16.6]], P[2]); } drop(p, 12, 19.4, 2.7, M.blood); },
  wound(p) { p.face([[2.6, 20.4], [8, 9.4], [21.4, 3.4], [15.4, 14.8]], M.blood[3]); p.face([[4.6, 18.4], [9.6, 10.6], [19.6, 4.8], [14, 13]], M.blood[1]); p.face([[7.6, 15], [11, 11], [17, 6.6], [12.6, 11.6]], M.blood[0]); drop(p, 17.6, 20, 2, M.blood); },
  swift(p) { for (const [x, y, x1, y1, w] of [[4, 19.4, 21, 14.4, 2.4], [4, 17.4, 21.6, 8.6, 2.6], [4, 15, 19.4, 2.8, 2.6]] as const) plume(p, x, y, x1, y1, w, P); p.ball(4.6, 17.4, 2.2, M.brass); },
  linger(p) { p.face([[6, 4.4], [18, 4.4], [12.8, 12], [18, 19.6], [6, 19.6], [11.2, 12]], 0x2c363e); p.face([[8.2, 7.6], [15.8, 7.6], [12.2, 12], [11.8, 12]], M.brass[0]); p.face([[12, 13.4], [16.4, 19], [7.6, 19]], M.brass[1]); p.line(6, 4.4, 11.2, 12, P[1], 1.1); p.line(11.2, 12, 6, 19.6, P[1], 1.1); p.line(18, 4.4, 12.8, 12, P[2], 1.1); p.line(12.8, 12, 18, 19.6, P[2], 1.1); for (const y of [3.4, 20.6]) p.bar(4.6, y, 19.4, y, 2.2, P); },
};

const TALENT: Record<string, Draw> = {
  // 刃
  edge(p) { sword(p, 4, 20.4, 20.6, 3.4, 3.8, P); p.glow(16.4, 7.4, 5, 0xf0e8d0, 0.7); p.line(13.6, 4.4, 19.4, 10.4, 0xfffbf0, 0.8); },
  deep(p) { for (const [x, l] of [[4.4, 0], [9.6, 1.4], [14.8, 0]] as const) { p.face([[x, 21 + l * 0.4], [x + 1.4, 12], [x + 5.4, 3 - l * 0.6], [x + 4, 13]], M.blood[1]); p.face([[x, 21 + l * 0.4], [x + 4, 13], [x + 5.4, 3 - l * 0.6], [x + 3, 12]], M.blood[3]); } },
  press(p) { sword(p, 20, 20.4, 4.4, 3.4, 3.2, [P[1], P[2], P[3]], [M.brass[2], M.brass[3]]); sword(p, 4, 20.4, 19.6, 3.4, 3.2, P); },
  execute(p) { p.bar(4, 2.6, 4, 21.6, 2, M.wood); p.bar(20, 2.6, 20, 21.6, 2, M.wood); p.bar(2.8, 3, 21.2, 3, 2.2, M.wood); p.poly([[5.6, 5.4], [18.4, 5.4], [18.4, 10.4], [5.6, 16]], P, 0.4); p.face([[5.6, 14.4], [18.4, 8.8], [18.4, 10.6], [5.6, 16.4]], M.blood[1]); p.bar(3, 21, 21, 21, 2.2, M.wood); },
  // 重み
  heft(p) { ring(p, 12, 6.4, 4.4, 2, P); p.poly([[7, 9], [17, 9], [21, 21], [3, 21]], P, 0.48); p.bar(6.4, 17, 17.6, 17, 1.2, [P[3], P[3]]); },
  crack(p) { p.poly([[3.6, 11.6], [5.4, 5.6], [9.4, 2.8], [14.6, 2.8], [18.6, 5.6], [20.4, 11.6], [19.6, 19], [12, 21.6], [4.4, 19]], P, 0.42); p.face([[4.6, 10.8], [19.4, 10.8], [19.4, 12.6], [4.6, 12.6]], INK); p.line(12, 12, 12, 21, P[3], 1); for (const [x, y, u, v] of [[15.4, 2.8, 12.6, 6.4], [12.6, 6.4, 15.6, 8.4], [15.6, 8.4, 14, 11]] as const) p.line(x, y, u, v, INK, 1.2); },
  steady(p) { p.poly([[9, 1.8], [15, 1.8], [15, 11], [18.4, 15.4], [22.4, 20.4], [16, 17.8], [14.4, 22.4], [12, 17.4], [9.6, 22.4], [8, 17.8], [1.6, 20.4], [5.6, 15.4], [9, 11]], M.wood, 0.4); for (const x of [11, 13.4]) p.line(x, 3, x, 13, M.wood[3], 0.7); },
  // 弦
  aim(p) { ring(p, 13, 11, 9.4, 2, P); ring(p, 13, 11, 4.8, 1.7, M.red); arrow(p, 2.4, 21.6, 13.4, 10.6, 5, M.cloth); },
  far(p) { const { at } = along(3, 19, 21, 6.4); for (const [a, b, w] of [[0, 7, 3.4], [6.6, 14, 4.8], [13.6, 20.6, 6.4]] as const) { p.poly([at(a, -w / 2), at(b, -w / 2), at(b, w / 2), at(a, w / 2)], M.brass, 0.42); p.bar(...at(b, -w * 0.56), ...at(b, w * 0.56), 1.5, P); } p.ball(...at(21.4), 1.2, M.moon); },
  light(p) { plume(p, 3.4, 20.6, 20.6, 3.4, 4.8, P); },
  // 灰
  coal(p) { p.poly([[3, 14.4], [5.6, 7.4], [11, 4], [18, 6], [21.4, 12.4], [18.4, 19.6], [8, 20.6]], M.dark, 0.6); for (const [x, y, u, v] of [[6, 9.6, 11, 12.4], [11, 12.4, 9, 19], [11, 12.4, 18.6, 9]] as const) p.line(x, y, u, v, 0xe8832e, 1.3); p.ball(11, 12.4, 1.5, [0xffe2a0, 0xf6b04c]); },
  spread(p) { fire(p, 5.4, 20.4, 8.4, 4.8, 0.14); fire(p, 18.6, 20.4, 9.4, 5, -0.12); fire(p, 12, 20.8, 17, 8.6, 0.12); },
  brew(p) { flask(p, 12, 14.6, 6.6, M.red); },
  fuel(p) { drop(p, 12, 14.6, 5.8, [0x8a8498, 0x4e4858, 0x2c2834, 0x1c1922, 0x121016]); fire(p, 12, 17.8, 6.4, 3.8, 0.08); },
  inferno(p) { fire(p, 12, 20, 18.4, 12, 0.14); fire(p, 18.4, 20.4, 9, 4.6, 0.1); fire(p, 5.8, 20.4, 7.4, 4.2, 0.16); },
  // 灯
  wick(p) { candle(p, 12, 20.4, 8.4, 5.4, 9.4); p.bar(6.4, 20.8, 17.6, 20.8, 1.9, M.brass); },
  solace(p) { p.glow(12, 12, 11, 0xd8b060, 0.4); shield(p, 12, 11.8, 9.6, P); fire(p, 12, 16.4, 9.4, 5, 0.08, M.light); },
  mark(p) { ring(p, 12, 12, 9.8, 1.8, P); p.bar(12, 5, 12, 19, 2.6, M.light); p.bar(7.4, 9.6, 16.6, 9.6, 2.6, M.light); },
  rest(p) { p.poly([[5, 21.4], [5, 12.4], [7.6, 8.6], [12, 7.2], [16.4, 8.6], [19, 12.4], [19, 21.4]], P, 0.48); p.bar(12, 11, 12, 18, 1.5, [P[4], P[4]]); p.bar(9.4, 13.2, 14.6, 13.2, 1.5, [P[4], P[4]]); fire(p, 12, 6.6, 5.4, 3, 0.08, M.light); },
  vigil(p) { eye(p, 12, 15, 9.8, M.brass); fire(p, 12, 7.8, 6.4, 3.6, 0.1); },
  // 泥
  filth(p) { p.fill(2, 4, 22, 22, (X, Y) => { const e = 13.4 + [2, 7.4, 3.4, 5.8, 1.4][Math.min(4, Math.max(0, Math.floor((X - 2) / 4)))] * Math.sin((((X - 2) % 4) / 4) * 3.1416) ** 0.7, top = 9.6 - Math.sqrt(Math.max(0, 1 - ((X - 12) / 10) ** 2)) * 4.8; return Y > e || Y < top ? -1 : tone(M.rot, 0.24 + (Y - 5) * 0.045, X, Y); }); p.ball(8, 8.4, 1.4, [0xe4e8b4, 0xc0cc80]); },
  graves(p) { const { at } = along(20, 3, 7, 18.4); p.bar(...at(0, -2.2), ...at(0, 2.2), 1.9, M.wood); p.bar(...at(0), ...at(13), 1.9, M.wood); p.poly([at(11.4, -3.8), at(11.4, 3.8), at(17, 3.4), at(21.4, 0), at(17, -3.4)], P, 0.38); p.line(...at(12), ...at(18), P[3], 0.9); },
  price(p) { p.ball(11, 10.6, 8.4, M.brass); ring(p, 11, 10.6, 6.4, 1.1, [M.brass[3], M.brass[3]]); p.bar(11, 7, 11, 14.2, 1.5, [M.brass[3], M.brass[4]]); drop(p, 17.6, 18.4, 3.5, M.blood); },
  contagion(p) { for (const [x, y, u, v] of [[7, 15.6, 16.4, 7.4], [7, 15.6, 18.4, 18.4]] as const) p.bar(x, y, u, v, 1.6, [M.rot[2], M.rot[3]]); for (const [x, y, r] of [[7.4, 14.6, 4.9], [16.6, 7, 3.8], [18.4, 18.2, 2.8]] as const) { p.ball(x, y, r, M.rot); p.ball(x, y, r * 0.34, [M.rot[4], M.rot[4]]); } },
  hollow(p) { p.bar(12, 2.4, 12, 21.6, 2, P); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = 5 + i * 4.2, w = [7.4, 9, 8.8, 6.6][i]; p.bar(12, y, 12 + s * w * 0.72, y - 0.6, 1.7, P); p.bar(12 + s * w * 0.72, y - 0.6, 12 + s * w, y + 2.4, 1.6, P, 0.8); } p.ball(12, 11.4, 3.2, M.dusk); },
  // 骨
  marrow(p) { bone(p, 5.4, 18.6, 18.6, 5.4, 4); },
  plate(p) { for (const [i, t] of [[2, [P[2], P[3], P[4]]], [1, [P[1], P[2], P[3], P[4]]], [0, P]] as const) { const y = 2.4 + i * 5.2, w = 5.6 + i * 1.9; p.poly([[12 - w, y + 4.6], [12 - w * 0.5, y + 1], [12, y], [12 + w * 0.5, y + 1], [12 + w, y + 4.6], [12 + w * 0.92, y + 8.4], [12, y + 6], [12 - w * 0.92, y + 8.4]], t, 0.36); for (const s of [-1, 1]) p.ball(12 + s * w * 0.72, y + 5, 0.8, M.brass); } },
  mend(p) { bone(p, 5.4, 18.6, 18.6, 5.4, 3.6); for (const k of [-2.4, 0, 2.4]) p.bar(9.6 + k, 9.6 - k, 14.4 + k, 14.4 - k, 1.6, M.red); },
  spite(p) { for (let i = 0; i < 12; i++) { const x = 1.8 + i * 1.8; p.bar(x, 15.8 - i * 0.7 + Math.sin(i * 0.9) * 1.4, x + 1.8, 15.1 - i * 0.7 + Math.sin(i * 0.9 + 0.9) * 1.4, 2.4, [M.rot[2], M.rot[3], M.rot[4]]); } for (const [x, y, u, v] of [[5, 14.4, 3, 6.6], [9.4, 13, 13, 21], [13, 11, 10.8, 2.8], [18, 9.4, 21, 17]] as const) { p.face([[x - 1.5, y], [u, v], [x + 0.2, y]], P[0]); p.face([[x + 0.2, y], [u, v], [x + 1.7, y]], P[2]); } },
  stubborn(p) { shield(p, 12, 11.8, 9.8, P); for (const [x, y, u, v] of [[17.4, 3.6, 14, 8.4], [14, 8.4, 17.6, 12], [6, 13.6, 9.6, 17]] as const) p.line(x, y, u, v, INK, 1.2); p.ball(12, 11, 2.6, M.brass); },
  // 息
  breath(p) { for (const [x, y, r] of [[15.4, 7.6, 4.6], [17, 16.4, 3.8]] as const) { p.fill(x - r - 1, y - r - 1, x + r + 1, y + r + 1, (X, Y) => { const d = Math.hypot(X - x, Y - y); return Math.abs(d - r + 1) < 1 && !(X < x && Y > y - 1) ? tone(M.moon, 0.14 + (Y - y + r) * 0.06, X, Y) : -1; }); } for (const [x0, x1, y] of [[3, 15.4, 4], [5.4, 17, 13.6]] as const) p.bar(x0, y, x1, y, 1.1, M.moon, 2); p.bar(2.4, 18.6, 10.6, 18.6, 1, M.moon, 1.8); },
  stride(p) { boot(p, 9.4, 13.4, 1.12, M.hide); },
  focus(p) { eye(p, 12, 12, 10.4, M.moon); },
  flow(p) { for (let i = 0; i < 3; i++) p.fill(1, 1, 23, 23, (X, Y) => { const c = 6.4 + i * 5.8 + Math.sin(X * 0.58 + i * 0.5) * 2, w = 1.7 * Math.min(1, (X - 1) / 4, (23 - X) / 4); return Math.abs(Y - c) < w ? tone(M.moon, 0.1 + i * 0.16 + (Y - c + 1.6) * 0.08, X, Y) : -1; }); },
  overflow(p) { p.poly([[4.4, 7], [19.6, 7], [16.8, 14], [13.4, 15.6], [13.4, 18.6], [17, 21.4], [7, 21.4], [10.6, 18.6], [10.6, 15.6], [7.2, 14]], M.brass, 0.42); p.ball(12, 6.8, 8, M.moon, 2.2); for (const [x, h] of [[4.6, 8], [19.6, 5.4]] as const) { p.bar(x, 7, x, 7 + h, 2, M.moon, 1.6); p.ball(x, 7.4 + h, 1.4, M.moon); } },
};

/** 建てる物。札の大きさで見て、立てた時の姿と同じ物に見えるように。 */
const BUILD: Record<string, Draw> = {
  palisade(p) { for (let i = 0; i < 5; i++) { const x = 3.4 + i * 4.3, t = 5 + (i % 2) * 1.8; p.poly([[x - 2, 21.4], [x - 2, t + 2], [x, t - 1.6], [x + 2, t + 2], [x + 2, 21.4]], M.wood, 0.38); } for (const y of [10.6, 17]) p.bar(1.4, y, 22.6, y - 0.4, 1.7, [M.hide[1], M.hide[2], M.hide[3]]); },
  wall(p) { const course = (y: number, xs: readonly number[]): void => { for (let i = 0; i < xs.length - 1; i++) p.poly([[xs[i] + 0.3, y], [xs[i + 1] - 0.3, y], [xs[i + 1] - 0.3, y + 4.4], [xs[i] + 0.3, y + 4.4]], M.stone, 0.32 + ((i * 7 + y) % 3) * 0.1); }; p.face([[1.6, 7.4], [22.4, 7.4], [22.4, 21.6], [1.6, 21.6]], M.stone[4]); for (const x of [1.6, 9.2, 16.8]) p.poly([[x, 3], [x + 5.6, 3], [x + 5.6, 7.4], [x, 7.4]], M.stone, 0.32); course(7.6, [1.6, 8, 15.4, 22.4]); course(12.4, [1.6, 5, 12, 18.6, 22.4]); course(17.2, [1.6, 8.8, 15, 22.4]); },
  gate(p) { for (const x of [3.4, 20.6]) p.poly([[x - 2.2, 3.4], [x + 2.2, 3.4], [x + 2.2, 21.6], [x - 2.2, 21.6]], M.stone, 0.4); for (let i = 0; i < 4; i++) p.poly([[5.8 + i * 3.1, 5.4], [8.7 + i * 3.1, 5.4], [8.7 + i * 3.1, 21.4], [5.8 + i * 3.1, 21.4]], M.wood, 0.42); for (const y of [9.4, 16.8]) p.bar(6, y, 18, y, 1.8, M.dark); p.bar(2, 3.6, 22, 3.6, 2.6, M.wood); p.ball(13.4, 13.2, 1.3, M.brass); },
  spikes(p) { for (let i = 0; i < 5; i++) { const x = 3 + i * 4.2, y = 5.4 + (i % 2) * 3; p.face([[x - 1.5, 18], [x + 2.4, y], [x + 0.6, 18]], M.wood[0]); p.face([[x + 0.6, 18], [x + 2.4, y], [x + 2.2, 18]], M.wood[2]); } p.poly([[1.6, 16.6], [22.4, 16.6], [22.4, 21.4], [1.6, 21.4]], M.wood, 0.5); },
  firepot(p) { fire(p, 12, 12.4, 11, 7.6, 0.12); p.poly([[4.4, 11.4], [19.6, 11.4], [17, 18], [7, 18]], M.dark, 0.32); p.bar(4, 11.4, 20, 11.4, 1.9, [M.dark[0], M.dark[1], M.dark[2]]); for (const s of [-1, 1]) p.bar(12 + s * 4, 18, 12 + s * 6.4, 22, 1.8, M.dark); },
  ballista(p) { p.bar(4.6, 21.6, 12, 13.4, 2, M.wood); p.bar(19.4, 21.6, 12, 13.4, 2, M.wood); p.fill(1, 1, 23, 14, (X, Y) => { const d = Math.hypot((X - 12) / 10.4, (Y - 12.4) / 7.4); return Y < 12 && d < 1 && d > 0.72 ? tone(M.wood, 0.2 + (X - 4) * 0.03, X, Y) : -1; }); p.line(2.6, 11.6, 12, 16, M.bone[1], 0.9); p.line(21.4, 11.6, 12, 16, M.bone[1], 0.9); arrow(p, 12, 19, 12, 1.4, 6, [M.wood[2], M.wood[3]]); },
  holylamp(p) { p.glow(12, 9, 11, 0xe0b458, 0.4); p.bar(12, 15, 12, 20, 2.6, M.stone); p.bar(7, 21, 17, 21, 2.2, M.stone); p.poly([[7.4, 6], [16.6, 6], [15.6, 14.4], [8.4, 14.4]], M.light, 0.24); fire(p, 12, 13.6, 6.4, 3.4, 0.06, [0xffffff, 0xfff6d8, 0xf6d890]); for (const s of [-1, 1]) p.bar(12 + s * 4.7, 6, 12 + s * 3.8, 14.6, 1.2, M.brass); p.poly([[5.6, 6.4], [12, 1.4], [18.4, 6.4]], M.brass, 0.4); p.bar(7.4, 14.8, 16.6, 14.8, 1.7, M.brass); },
  brazier(p) { fire(p, 12, 11.4, 10, 8, 0.12); p.fill(3, 10, 21, 17, (X, Y) => (Math.hypot((X - 12) / 8.6, (Y - 10.4) / 5.4) < 1 && Y > 10.4 ? tone(M.dark, 0.2 + (Y - 10) * 0.08 + (X - 4) * 0.015, X, Y) : -1)); p.bar(3, 10.8, 21, 10.8, 1.8, [M.dark[0], M.dark[1], M.dark[2]]); p.bar(12, 15.6, 12, 20.4, 2.2, M.dark); p.bar(7, 21.2, 17, 21.2, 1.9, M.dark); },
  smithy(p) { p.poly([[1.6, 7.4], [7, 6.4], [21.6, 6.4], [21.6, 9.6], [16.4, 12.4], [15.4, 16], [18.6, 18.6], [18.6, 21.4], [5.4, 21.4], [5.4, 18.6], [8.8, 16], [8, 12.4], [4, 10.4]], M.dark, 0.34); p.bar(7, 6.6, 21.4, 6.6, 1.2, [M.steel[1], M.steel[2]]); const { at } = along(20.4, 1.4, 10.4, 4.2); p.bar(...at(0), ...at(9), 1.5, M.wood); p.poly([at(7, -2.4), at(11, -2.4), at(11, 2.4), at(7, 2.4)], P, 0.36); },
  herbs(p) { p.poly([[8.4, 13.4], [15.6, 13.4], [17.4, 17.4], [15, 21.4], [9, 21.4], [6.6, 17.4]], M.hide, 0.4); for (const [x, y, u, v, w] of [[12, 13.4, 12, 2.6, 2.4], [11.4, 13.4, 5.4, 5.4, 2.1], [12.6, 13.4, 18.6, 5.4, 2.1]] as const) { const { l, at } = along(x, y, u, v); p.line(x, y, u, v, M.rot[3], 0.9); for (let i = 1; i < 4; i++) for (const s of [-1, 1]) p.face([at(i * l * 0.26, 0), at(i * l * 0.26 + 2.4, s * w), at(i * l * 0.26 + 4, s * 0.2)], M.rot[s > 0 ? 1 : 2]); } p.bar(8, 14, 16, 14, 1.6, M.cloth); },
  tower(p) { for (const s of [-1, 1]) p.bar(12 + s * 6.4, 21.8, 12 + s * 4.4, 9, 1.9, M.wood); p.line(6.6, 19.4, 16.6, 13, M.wood[2], 1.1); p.line(17.4, 19.4, 7.4, 13, M.wood[2], 1.1); for (const s of [-1, 1]) p.bar(12 + s * 5.4, 9, 12 + s * 5.4, 6, 1.4, M.wood); p.poly([[4.6, 9], [19.4, 9], [19.4, 12.6], [4.6, 12.6]], M.wood, 0.4); p.poly([[3.6, 6.6], [12, 1], [20.4, 6.6]], M.stone, 0.44); }, // 急な板屋根の物見櫓。軒を反らせない
  grave(p) { p.poly([[5.6, 20.4], [5.6, 8.4], [8, 4.4], [12, 3], [16, 4.4], [18.4, 8.4], [18.4, 20.4]], M.stone, 0.4); p.bar(12, 7.4, 12, 15.4, 1.6, [M.stone[4], M.stone[4]]); p.bar(9, 10, 15, 10, 1.6, [M.stone[4], M.stone[4]]); p.fill(2, 18, 22, 23, (X, Y) => (Math.hypot((X - 12) / 10, (Y - 21.6) / 2.4) < 1 ? tone(M.earth, 0.3 + (Y - 19) * 0.14, X, Y) : -1)); },
};

const cache = new Map<string, string>();
/** half は、素材と同じ 14 画素の欄に出す小さな絵。 */
const paint = (key: string, draw: Draw | undefined, half = false): string => {
  const at = `${key}${half ? '/2' : ''}`; let u = cache.get(at); if (u) return u;
  if (HARD[key]) { const p = new Cut(half ? 28 : MARK_SIZE); HARD[key](p); u = (half ? p.half() : p).url(); } else { const p = new Fine(half ? 28 : MARK_SIZE); draw?.(p); u = p.settle(half).url(); }
  cache.set(at, u); return u;
};
export const modIcon = (id: string): string => paint(`m:${id}`, MOD[id]);
export const modIconSmall = (id: string): string => paint(`m:${id}`, MOD[id], true);
export const talentIcon = (id: string): string => paint(`t:${id}`, TALENT[id]);
export const buildIcon = (id: string): string => paint(`b:${id}`, BUILD[id]);
const hard = (k: string): string[] => Object.keys(HARD).filter((q) => q.startsWith(k)).map((q) => q.slice(2));
export const MARKED = { mods: [...hard('m:'), ...Object.keys(MOD)], builds: Object.keys(BUILD), talents: [...hard('t:'), ...Object.keys(TALENT)] };
