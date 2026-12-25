// 技の絵（一辺 26）。一枚に主役は一つ。色は材を一つか二つと、属性の差し色まで。起きることは、背に薄く敷く振りの跡と光で示す。
import { Fine, tone, type Tones } from './draw';

export type Draw = (p: Fine) => void;
export type Pt = readonly [number, number];
/** くすませた材。画面で最も明るい点は、刃先と火の芯だけに残す。 */
export const M = {
  steel: [0xdfe3e2, 0xa3aaae, 0x6c747c, 0x434a54, 0x262a32], dark: [0x7d7c7c, 0x575659, 0x3d3c41, 0x29292e, 0x1a1a1e], brass: [0xe6cc94, 0xb98f52, 0x846039, 0x523a24, 0x2c2015],
  wood: [0x9c7a50, 0x735538, 0x523a28, 0x37271c, 0x231913], hide: [0x8c6a4a, 0x694c35, 0x4b3526, 0x33241b, 0x201713], bone: [0xe6dcc4, 0xbfb196, 0x8e806a, 0x5f5447, 0x393129], stone: [0x918b80, 0x6f6a61, 0x504c47, 0x383531, 0x252321],
  red: [0xc8604c, 0x963a32, 0x6a2726, 0x431a1b, 0x261012], blood: [0xe08070, 0xb03a34, 0x7a2224, 0x4a1518, 0x280c10], ember: [0xffe2a0, 0xf6b04c, 0xd9722c, 0x98401e, 0x551f14], light: [0xfff6d8, 0xf0d898, 0xc8a05c, 0x8a683a, 0x4c3a24],
  moon: [0xd4e0e6, 0x93aab8, 0x5f7788, 0x3d4f5e, 0x232e3a], rot: [0xd0d890, 0x94a656, 0x647a3c, 0x40502c, 0x242e1c], dusk: [0xb8aacc, 0x83749e, 0x584c72, 0x393149, 0x221d2e], cloth: [0xb8aa90, 0x8c806b, 0x655c4e, 0x443e36, 0x2a2622], earth: [0x8c7558, 0x67553f, 0x4a3d2e, 0x322a21, 0x1f1a16],
} as const satisfies Record<string, Tones>;

/** 装備と素材の絵で使う材の名。 */
export const G = {
  steel: M.steel, iron: M.dark, leather: M.hide, wood: M.wood, gold: [0xf2dca0, 0xc99f58, 0x916a3a, 0x5a4025, 0x302316], bronze: [0xcfa572, 0x9a7146, 0x6d4d31, 0x463120, 0x271c14], stone: M.stone, blood: M.blood, fire: M.ember, holy: M.light, taint: M.rot, bone: M.bone, cloth: M.cloth,
  linen: [0xdcd3be, 0xb5aa93, 0x867c69, 0x575045, 0x353029], ink: [0x5a5764, 0x3c3a46, 0x282730, 0x1b1a21, 0x121116], green: [0x8c9868, 0x66724a, 0x485236, 0x303726, 0x1e2319], red: M.red, blue: M.moon, violet: M.dusk, ash: [0xa8aa98, 0x858878, 0x64685a, 0x484c42, 0x33372f],
} as const satisfies Record<string, Tones>;

/** 線に沿った座標を作る。t は根元からの長さ、u は右への幅。 */
export const along = (x0: number, y0: number, x1: number, y1: number): { l: number; at: (t: number, u?: number) => Pt } => { const l = Math.hypot(x1 - x0, y1 - y0), c = (x1 - x0) / l, s = (y1 - y0) / l; return { l, at: (t, u = 0) => [x0 + c * t - s * u, y0 + s * t + c * u] }; };
/** 両刃の剣身。稜の左上が光り、右下が沈む。 */
export const blade = (p: Fine, x0: number, y0: number, x1: number, y1: number, w: number, t: Tones = M.steel, tip = w * 1.5, w1 = w * 0.84): void => {
  const { l, at } = along(x0, y0, x1, y1), h = w / 2, e = w1 / 2, up = at(0, 1)[0] + at(0, 1)[1] < x0 + y0 ? 1 : -1;
  p.face([at(0), at(0, h * up), at(l - tip, e * up), at(l), at(l - tip)], t[0]); p.face([at(0), at(0, -h * up), at(l - tip, -e * up), at(l), at(l - tip)], t[2]); p.face([at(0, h * 0.3), at(l - tip * 1.4, e * 0.2), at(l - tip * 1.4, -e * 0.2), at(0, -h * 0.3)], t[1]);
};
export const sword = (p: Fine, x0: number, y0: number, x1: number, y1: number, w = 3.4, t: Tones = M.steel, hilt: Tones = M.brass): void => { const { at } = along(x0, y0, x1, y1); blade(p, ...at(5.4), x1, y1, w, t); p.bar(...at(0.4), ...at(5), 1.7, M.hide); p.bar(...at(5.4, -w * 1.15), ...at(5.4, w * 1.15), 1.7, hilt); p.ball(...at(0), 1.35, hilt); };
/** 木の葉形の穂先。 */
export const spear = (p: Fine, x0: number, y0: number, x1: number, y1: number, head = 8, w = 4, shaft = 1.5): void => {
  const { l, at } = along(x0, y0, x1, y1), up = at(0, 1)[0] + at(0, 1)[1] < x0 + y0 ? 1 : -1, b = l - head; p.bar(x0, y0, ...at(b + 1), shaft, M.wood); p.bar(...at(b - 1.4), ...at(b + 0.4), shaft + 0.9, M.brass);
  p.face([at(b), at(b + head * 0.34, (w / 2) * up), at(l), at(b + head * 0.34, 0.1 * up)], M.steel[0]); p.face([at(b), at(b + head * 0.34, (-w / 2) * up), at(l), at(b + head * 0.34, 0.1 * up)], M.steel[2]);
};

/** 炎。外から芯へ三枚重ね、先だけがわずかに傾く。x,y は根元の中ほど。 */
export const fire = (p: Fine, x: number, y: number, h: number, w: number, lean = 0.12, t: Tones = M.ember): void => {
  for (const [k, c] of [[1, t[2]], [0.74, t[1]], [0.42, t[0]]] as const) p.fill(x - w, y - h, x + w, y + w * 0.3, (X, Y) => { const v = (y - Y) / (h * k); if (v > 1) return -1; const half = v < 0 ? Math.sqrt(Math.max(0, 1 - (v * h * k / (w * 0.3)) ** 2)) * (w / 2) * k : (w / 2) * k * (1 - v) ** 0.72 * (1 + v * 0.9), mid = x + Math.sin(v * 2.6) * h * lean * k * v; return Math.abs(X - mid) < half ? c : -1; });
};
/** 地に走る割れ目。根元から枝分かれし、先は細る。 */
const rift = (p: Fine, x: number, y: number, ends: readonly Pt[]): void => { for (const [u, v] of ends) { const mx = x + (u - x) * 0.45, my = y + (v - y) * 0.2; p.face([[x - 1, y - 0.6], [mx, my - 0.9], [u, v], [mx, my + 0.7], [x + 1, y + 0.9]], 0x0d0a09); } };
const soil = (p: Fine, y: number, t: Tones = M.earth): void => { p.fill(0, y - 2, 25, 25, (X, Y) => (Y > y + Math.sin(X * 0.9) * 0.45 + Math.abs(X - 13) * 0.08 ? tone(t, 0.28 + (Y - y) * 0.13, X, Y) : -1)); };
export const arrow = (p: Fine, x0: number, y0: number, x1: number, y1: number, tip = 4.4, fletch: Tones = M.cloth): void => {
  const { l, at } = along(x0, y0, x1, y1); p.bar(...at(0.6), ...at(l - tip + 0.6), 1.15, M.wood); for (const s of [-1, 1]) p.face([at(0, s * 1.9), at(1.6, s * 0.3), at(5, s * 0.3), at(3.4, s * 1.9)], fletch[s > 0 ? 1 : 0]);
  p.face([at(l - tip, 1.9), at(l), at(l - tip * 0.74)], M.steel[0]); p.face([at(l - tip, -1.9), at(l), at(l - tip * 0.74)], M.steel[1]);
};
export const skull = (p: Fine, x: number, y: number, r: number, t: Tones = M.bone): void => { p.poly([[x - r * 0.58, y + r * 0.4], [x + r * 0.58, y + r * 0.4], [x + r * 0.46, y + r * 1.28], [x - r * 0.46, y + r * 1.28]], t, 0.5); p.ball(x, y, r, t, r * 0.92); for (const s of [-1, 1]) p.ball(x + s * r * 0.42, y + r * 0.2, r * 0.27, [0x120d0c, 0x120d0c], r * 0.31); p.face([[x, y + r * 0.42], [x + r * 0.15, y + r * 0.76], [x - r * 0.15, y + r * 0.76]], 0x1c1512); };
export const bone = (p: Fine, x0: number, y0: number, x1: number, y1: number, w = 2.2, ends = 3): void => { const { l, at } = along(x0, y0, x1, y1); p.bar(x0, y0, x1, y1, w, M.bone); for (const [k, on] of [[0, ends & 1], [l, ends & 2]] as const) if (on) for (const s of [-1, 1]) p.ball(...at(k, s * w * 0.5), w * 0.68, M.bone); };
/** 頭巾をかぶった影。顔は闇で、目だけが見える。 */
const hooded = (p: Fine, x: number, y: number, h: number, t: Tones, eye: number): void => {
  const w = h * 0.4; p.fill(x - w, y, x + w, y + h, (X, Y) => { const k = Math.max(0, (Y - y) / h), u = (X - x) / w, half = k < 0.36 ? 0.62 * Math.sin((k / 0.36) * 1.5708) ** 0.7 : 0.62 + (k - 0.36) * 0.62, hem = 1 - Math.abs(Math.sin(u * 5.6)) * 0.12; return k > hem || Math.abs(u) > half ? -1 : tone(t, 0.32 + u * 0.34 + (Math.abs(Math.sin(u * 7)) < 0.24 && k > 0.42 ? 0.16 : 0) + k * 0.14, X, Y); });
  p.fill(x - w, y, x + w, y + h, (X, Y) => (Math.hypot((X - x) / (h * 0.15), (Y - y - h * 0.24) / (h * 0.17)) < 1 ? 0x0d0b0f : -1)); for (const s of [-1, 1]) p.ball(x + s * h * 0.062, y + h * 0.25, 0.75, [eye, eye]);
};
export const pool = (p: Fine, x: number, y: number, w: number, h: number, t: Tones): void => { p.fill(x - w, y - h, x + w, y + h, (X, Y) => { const d = Math.hypot((X - x) / w, (Y - y) / h) + Math.sin(X * 1.1 + Y) * 0.03; return d > 1 ? -1 : d > 0.86 ? t[1] : tone(t, 0.62 + (Y - y) / h * 0.2, X, Y); }); };
const lantern = (p: Fine, x: number, y: number, h: number): void => { const w = h * 0.3; p.glow(x, y + h * 0.55, h * 1.05, 0xd08a3c, 0.6); p.poly([[x - w, y + h * 0.28], [x + w, y + h * 0.28], [x + w * 0.82, y + h * 0.88], [x - w * 0.82, y + h * 0.88]], M.ember, 0.3); fire(p, x, y + h * 0.82, h * 0.44, h * 0.24, 0.05, [0xfffbe8, 0xffeab0, 0xffd07a, 0, 0]); for (const s of [-1, 1]) p.bar(x + s * w, y + h * 0.28, x + s * w * 0.82, y + h * 0.88, 1.1, M.dark); p.bar(x - w * 1.15, y + h * 0.92, x + w * 1.15, y + h * 0.92, 1.7, M.dark); p.poly([[x - w * 1.25, y + h * 0.29], [x - w * 0.3, y + h * 0.08], [x + w * 0.3, y + h * 0.08], [x + w * 1.25, y + h * 0.29]], M.dark, 0.34); p.fill(x - 3, y - h * 0.12, x + 3, y + h * 0.1, (X, Y) => { const d = Math.hypot(X - x, Y - y); return d < 1.9 && d > 0.9 ? M.dark[0] : -1; }); };
/** 斧の刃。柄に沿った座標 at の、t の位置に、u の側へ開く。 */
const axeHead = (p: Fine, at: (t: number, u?: number) => Pt, t: number, s: number, w: number, d: number): void => { const n = 9, rim: Pt[] = [], inn: Pt[] = []; for (let i = 0; i <= n; i++) { const a = -1 + (2 * i) / n; rim.push(at(t + a * w, s * (d - a * a * d * 0.24))); inn.push(at(t + a * w * 0.86, s * (d * 0.76 - a * a * d * 0.2))); } p.poly([at(t - w * 0.36, s * 0.6), ...rim, at(t + w * 0.36, s * 0.6)], M.dark, 0.22); p.face([...rim, ...inn.reverse()], M.steel[0]); };

export const SKILL: Record<string, Draw> = {
  // ───── 剣と盾
  lunge(p) { p.trail(6, 23.4, 19, -96, 2, 6, 0x7f98aa, 0.6); sword(p, 4.6, 21.4, 22.4, 3.6, 3.8); },
  bash(p) {
    p.glow(13, 12, 13, 0x8a7a58, 0.3); const o: Pt[] = [[5, 4.6], [13, 3], [21, 4.6], [21, 12.4], [17.6, 18.6], [13, 22.6], [8.4, 18.6], [5, 12.4]], q = o.map(([x, y]): Pt => [13 + (x - 13) * 0.76, 12 + (y - 12) * 0.78]);
    p.poly(o, M.steel, 0.42); p.face(q.slice(0, 2).concat(q.slice(5)), M.red[1]); p.face(q.slice(1, 6), M.red[2]); p.ball(13, 11.4, 3, M.brass); p.ball(13, 11.4, 1.4, M.steel);
  },
  riposte(p) { p.glow(15.4, 9.4, 9, 0xe0b060, 0.6); blade(p, 25, 15.4, 5, 4.6, 3, M.dark); sword(p, 6.4, 23, 18.6, 2.6, 3.8); p.ball(14.6, 9.4, 1.5, [0xfff6d8, 0xf6c870]); for (const [x, y] of [[19.4, 5.4], [20, 9.2], [11.4, 5.6]] as const) p.line(14.6 + (x - 14.6) * 0.5, 9.4 + (y - 9.4) * 0.5, x, y, 0xf0cc80, 0.9); },
  whirl(p) { p.trail(13, 13, 12, -186, -14, 4.8, 0xb4c4ce, 0.8, 0.86); p.trail(13, 13, 12, -6, 166, 4.8, 0xb4c4ce, 0.8, 0.86); sword(p, 6.6, 19, 20.4, 6.2, 3.7); },
  // ───── 両手武器
  leap(p) { p.glow(11, 21, 11, 0x7a4a34, 0.5, 5); rift(p, 8.6, 21.4, [[0.6, 23], [20, 22.6], [12, 25.4]]); const { at } = along(21.4, 2.6, 7.4, 17.6); p.bar(...at(0), ...at(19), 1.9, M.wood); axeHead(p, at, 14.4, 1, 5.4, 6.4); axeHead(p, at, 14.4, -1, 5.4, 6.4); p.bar(...at(11.8), ...at(17), 2.8, M.dark); },
  wave(p) { p.glow(17, 20, 12, 0x8a5038, 0.5, 6); for (const [x, y, h, w] of [[4.8, 21.4, 5.4, 4], [10.4, 21.8, 10, 5], [17.6, 22.4, 17, 7]] as const) { p.face([[x - w * 0.52, y], [x + w * 0.22, y - h], [x + w * 0.06, y + 0.8]], M.stone[1]); p.face([[x + w * 0.06, y + 0.8], [x + w * 0.22, y - h], [x + w * 0.62, y]], M.stone[3]); } p.bar(1, 23, 24, 23.6, 1.4, [0x0f0c0b, 0x0f0c0b], 0.8); },
  sweep(p) { p.trail(13, 22.6, 20.6, -172, -14, 9, 0xb45a4a, 0.62, 0.92); const { at } = along(3.4, 22.6, 22, 8.6); p.bar(...at(0), ...at(6.4), 1.9, M.hide); p.ball(...at(0), 1.5, M.brass); blade(p, ...at(7), ...at(23.4), 5.2, M.steel, 6); p.bar(...at(7, -4.6), ...at(7, 4.6), 1.8, M.dark); },
  warcry(p) {
    for (const r of [10, 13.6]) p.trail(9, 15.4, r, 34, -40, 2, 0xc06a54, 0.62); p.poly([[3, 14], [3.6, 7.6], [8, 3.4], [13, 4.4], [15.4, 8.6], [15.4, 12], [10, 12], [10, 15], [15, 15.6], [13.4, 21.6], [8, 23], [4, 20]], M.dark, 0.3);
    p.face([[10, 12], [15.4, 12], [15, 15.6], [10, 15]], 0x120c0c); p.face([[9.4, 8.6], [15.4, 8.4], [15.4, 9.8], [9.4, 10]], 0x120c0c); p.bar(3.6, 13, 9.6, 13, 1.3, M.brass); p.bar(8.6, 3.8, 6, 12.4, 1.2, M.steel);
  },
  // ───── 槍
  pierce(p) { p.glow(17, 9, 10, 0x9a4038, 0.4); spear(p, 1.6, 24.4, 23.6, 2.4, 13, 6.4, 1.9); p.ball(20.6, 14.4, 1.3, M.blood); p.ball(11.4, 7, 1.1, M.blood); },
  hurl(p) { for (const [x, y, l, a] of [[3, 14.4, 9, 0.5], [9.6, 21, 9, 0.5]] as const) p.under((X, Y) => { const u = (X - x + (y - Y)) * 0.707, v = Math.abs((X - x) - (y - Y)) * 0.707; return u > 0 && u < l && v < 0.6 ? a * (u / l) : 0; }, 0xa8c0b4); spear(p, 3, 22.4, 23, 3, 9, 4.8, 1.6); },
  vault(p) { p.trail(13.4, 21.4, 12.6, -30, -176, 3.6, 0x9cb8a8, 0.66); spear(p, 3.4, 5.6, 22.6, 20.4, 9.6, 5, 1.6); p.glow(3.4, 21, 5, 0x9cb8a8, 0.5, 3); },
  flurry(p) { for (const [y, y1, x, k] of [[13, 4.6, 19, 1], [13, 21.4, 19, 1], [13, 13, 24, 0]] as const) { p.under((X, Y) => { const f = (X - 2) / (x - 4), c = y + (y1 - y) * f; return X > 0 && X < x - 5 && Math.abs(Y - c) < 1.1 ? 0.34 * f : 0; }, 0x9cb4a8); spear(p, k ? 8 : 4, y + (y1 - y) * 0.36, x, y1, 7.4, 4.2, 1.4); } },
  // ───── 鈍器
  crush(p) { p.glow(10, 21, 11, 0x7a5c3c, 0.6, 5); rift(p, 9.6, 21.4, [[0.6, 23], [21, 22.6], [13, 25.4]]); const { at } = along(22, 2.6, 8.6, 15.4), f = (t: number, u: number): Pt => at(t, u); p.bar(...at(0), ...at(12), 1.9, M.wood); p.poly([f(9, -6.4), f(16.4, -6.4), f(16.4, 6.4), f(9, 6.4)], M.dark, 0.28); p.face([f(15.2, -6.2), f(16.6, -6.2), f(16.6, 6.2), f(15.2, 6.2)], M.steel[1]); p.bar(...f(9.4, 0), ...f(16, 0), 2.2, M.brass); },
  toll(p) { for (const [a, b] of [[214, 146], [-34, 34]] as const) p.trail(13, 13, 12.4, a, b, 1.7, 0xc89a58, 0.7); bell(p, 13, 4.2, 14.6); },
  break(p) { p.glow(13, 13, 10, 0xd8883c, 0.66); bone(p, 4.4, 20.6, 11, 14.8, 3, 1); bone(p, 21.6, 5.4, 15, 11.2, 3, 1); p.face([[10, 12.4], [12, 13.6], [13.6, 16.8], [10.4, 16.4]], M.bone[1]); p.face([[16, 13.6], [14, 12.4], [12.4, 9.2], [15.6, 9.6]], M.bone[1]); for (const [x, y] of [[8.6, 7.4], [17.4, 18.6]] as const) p.line(13 + (x - 13) * 0.4, 13 + (y - 13) * 0.4, x, y, 0xf6d08a, 1.1); },
  tremor(p) { p.glow(12.6, 22.6, 12, 0x7a5c3c, 0.66, 4); rift(p, 13, 23.2, [[0.6, 24], [25, 23.6]]); p.poly([[7.6, 2.4], [14.6, 2.4], [14.4, 12.6], [20.4, 16.2], [21.4, 20.6], [7.4, 20.6]], M.hide, 0.34); p.poly([[7, 19.2], [21.8, 19.2], [21.8, 21.6], [7, 21.6]], M.dark, 0.34); p.bar(7.4, 3.4, 14.8, 3.4, 2.4, M.cloth); p.bar(7.6, 12.2, 14.2, 12.2, 1.5, M.brass); },
  // ───── 弓
  volley(p) { for (const [x, y] of [[4.4, 6.6], [21.6, 6.6], [13, 2.4]] as const) arrow(p, 13 + (x - 13) * 0.1, 22.4, x, y, 5); },
  longshot(p) { p.under((X, Y) => { const u = (X - 15 + (10.6 - Y)) * 0.707, v = (X - 15 - (10.6 - Y)) * 0.707, d = Math.hypot(u * 2.7, v); return d > 6 && d < 7.6 ? 0.7 : 0; }, 0x9aa87c); arrow(p, 3, 22.6, 23.4, 2.6, 7, M.red); },
  rain(p) { p.glow(12.6, 22, 12, 0x7c8a4c, 0.6, 3.6); for (const [x, y, l] of [[6, 21.4, 15], [19, 20.4, 14], [12.4, 23.6, 19]] as const) arrow(p, x + l * 0.2, y - l, x, y, 4.8); },
  snare(p) {
    const ring = (f: (Y: number) => boolean): void => { p.fill(1, 8, 25, 23, (X, Y) => { const d = Math.hypot((X - 13) / 11, (Y - 16) / 6); return d < 1 && d > 0.8 && f(Y) ? tone(M.dark, 0.12 + (Y - 10) * 0.05, X, Y) : -1; }); }, tooth = (x: number, y: number, h: number): void => { p.face([[x - 1.7, y], [x, y - h], [x + 0.2, y]], M.steel[0]); p.face([[x + 0.2, y], [x, y - h], [x + 1.7, y]], M.steel[2]); };
    p.glow(13, 17, 12, 0x5c6440, 0.4, 7); ring((Y) => Y < 16); for (const x of [6.4, 10.8, 15.2, 19.6]) tooth(x, 13.2 + Math.abs(x - 13) * 0.2, 6); p.ball(13, 16.6, 3, M.brass, 1.7); ring((Y) => Y >= 16); for (const x of [4.6, 8.8, 13, 17.2, 21.4]) tooth(x, 21.6 - ((x - 13) / 8.4) ** 2 * 3, 6);
  },
  // ───── 祭具
  orbit(p) { p.under((X, Y) => { const d = Math.hypot((X - 13) / 11, (Y - 14.4) / 6.4); return d > 0.94 && d < 1.06 ? 0.5 : 0; }, 0xb08448); lantern(p, 13, 5.4, 15); for (const [x, y] of [[3.6, 12.4], [21.6, 19]] as const) { p.glow(x, y, 5, 0xd08038, 0.5); fire(p, x, y + 1.6, 5.4, 3.2, 0.1); } },
  sending(p) { for (const [x, y, h, k] of [[16.6, 12.6, 10, 0.3], [7.6, 15, 7.6, 0.24], [14.4, 22.4, 6.6, 0.3]] as const) { p.glow(x, y - h * 0.3, h, 0xd08038, 0.46); fire(p, x, y, h, h * 0.5, k); } },
  knell(p) { p.glow(13, 15, 12, 0x7a68a0, 0.44); p.bar(4.8, 23, 6.4, 4, 2.2, M.wood); p.bar(21.2, 23, 19.6, 4, 2.2, M.wood); bell(p, 13, 6.2, 11.6); p.bar(3.4, 4, 22.6, 4, 2.6, M.wood); },
  rope(p) { for (let k = 0; k < 3; k++) p.fill(2, 2, 24, 24, (X, Y) => { const cx = 14 - k * 0.5, cy = 9 + k * 2.1, u = (X - cx) / 9.4, v = (Y - cy) / 5.6, d = Math.hypot(u, v); return d < 1 && d > 0.76 ? (((Math.atan2(v, u) * 5.4 + d * 4 + 20) % 1.3) < 0.36 ? M.hide[3] : tone(M.cloth, 0.1 + (Y - cy + 5) * 0.045 + (1 - d) * 0.8, X, Y)) : -1; }); for (let i = 0; i < 9; i++) p.bar(6.4 - i * 0.36, 15.4 + i * 1, 6 - i * 0.36, 16.4 + i * 1, 2.4, i % 2 ? M.cloth : [M.cloth[1], M.cloth[2], M.hide[3]]); },
  // ───── 火と薬
  oil(p) { pool(p, 15, 21, 9.6, 3, [0x6a6478, 0x4a4452, 0x211d26, 0x131116, 0x0c0a0e]); p.bar(17.4, 13.4, 18, 20.4, 2.6, [0x5a5464, 0x2a2630, 0x141118], 2); const { at } = along(3.4, 5, 17, 12.4); p.ball(8.6, 8.8, 6.2, M.hide, 5.8); p.poly([at(10, -3), at(14.6, -2), at(14.6, 2.4), at(10, 3)], M.hide, 0.46); p.bar(...at(14.8, -3), ...at(14.8, 3.2), 1.7, M.brass); p.bar(...at(9.6, -4), ...at(9.6, 4.2), 1.3, M.cloth); },
  torch(p) { p.glow(13, 11, 13, 0xd06a28, 0.5); fire(p, 13, 17.4, 15.4, 9.6, 0.14); p.ball(13, 18.8, 5.4, M.hide, 4.4); p.bar(9.2, 15.4, 16.8, 15.4, 1.9, M.brass); },
  firewalk(p) { p.glow(13, 18, 14, 0xc05a24, 0.5, 8); p.under((X, Y) => { const v = Math.abs(Y - (23.4 - X * 0.24)); return v < 1.9 ? 0.9 : 0; }, 0x140c0a); for (const [x, y, h, k] of [[20, 19, 15, 0.14], [12.4, 20.8, 10.6, 0.16], [5.8, 22.4, 6.6, 0.18]] as const) fire(p, x, y, h, h * 0.5, k); },
  keg(p) {
    p.fill(4, 7, 22, 24, (X, Y) => { const k = (Y - 7.4) / 16; if (k < 0 || k > 1) return -1; const w = 6 + Math.sin(k * 3.1416) * 1.6, u = (X - 12.6) / w; if (Math.abs(u) > 1) return -1; if (Math.abs(k - 0.2) < 0.055 || Math.abs(k - 0.8) < 0.055) return tone(M.dark, 0.2 + Math.abs(u + 0.3) * 0.5, X, Y); return Math.abs((((u + 1) * 2.5) % 1) - 0.5) > 0.42 ? M.wood[3] : tone(M.wood, 0.14 + Math.abs(u + 0.34) * 0.5, X, Y); });
    p.ball(12.6, 7.6, 5.4, M.wood, 1.4); p.line(12.6, 7.4, 15, 4.6, M.cloth[0], 1.1); p.line(15, 4.6, 19, 5, M.cloth[1], 1.1); p.glow(20, 4.6, 7, 0xe08a34, 0.8); p.ball(20, 4.6, 1.8, [0xfff6d8, 0xffd890, 0xf0983c]); for (const [x, y] of [[23.4, 2.4], [22.6, 7.6], [18.4, 1.6]] as const) p.line(20 + (x - 20) * 0.6, 4.6 + (y - 4.6) * 0.6, x, y, 0xf6c060, 0.8);
  },
  smoke(p) { for (const [x, y, r] of [[16.4, 5.4, 4], [10.6, 6.6, 4.6], [14.4, 10.6, 4], [11.4, 13.4, 3]] as const) p.ball(x, y, r, [0xa8aa98, 0x858878, 0x64685a, 0x484c42, 0x33372f]); p.poly([[5, 16], [21, 16], [18, 21.4], [8, 21.4]], M.dark, 0.32); p.bar(4.4, 16, 21.6, 16, 1.8, M.brass); p.bar(9, 23, 17, 23, 1.9, M.dark); p.bar(13, 21, 13, 23, 2.6, M.dark); for (const x of [9.6, 13, 16.4]) p.ball(x, 15, 1.1, [0xffd080, 0xe08030]); },
  // ───── 祈り
  smite(p) { p.glow(13, 21.4, 12, 0xd8a850, 0.66, 4.6); p.under((X, Y) => (Y < 22 ? Math.max(0, 1 - Math.abs(X - 13) / (3.4 + Y * 0.18)) * 0.6 : 0), 0xf0d490); blade(p, 13, 8.4, 13, 23, 4.2, M.light); p.bar(8, 8.4, 18, 8.4, 1.9, M.light); p.bar(13, 4.4, 13, 7.4, 1.8, M.brass); p.ball(13, 3.8, 1.5, M.light); },
  aegis(p) {
    const inside = (X: number, Y: number, g: number): boolean => { const x = Math.abs(X - 13); return Y < 23 - g && Y > 2 && (Y > 11 ? x < 8 - g : Math.hypot(x + 6, Y - 11) < 14 - g); }; p.glow(13, 13, 14, 0xd8b060, 0.5);
    p.fill(4, 1, 22, 24, (X, Y) => (inside(X, Y, 0) ? (inside(X, Y, 1.9) ? (Math.abs(X - 13) < 0.5 || Math.abs(Y - 13.6) < 0.5 ? M.dark[2] : tone(M.light, 0.1 + Math.hypot(X - 13, Y - 10) * 0.058 + (((X > 13 ? 1 : 0) + (Y > 13.6 ? 1 : 0)) % 2) * 0.13, X, Y)) : tone(M.stone, 0.24 + (X - 5) * 0.03, X, Y)) : -1)); p.ball(13, 13.6, 2.3, M.red);
  },
  nova(p) { p.glow(13, 13, 13, 0xe0b860, 0.6); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a), l = i % 2 ? 9 : 11.4, w = i % 2 ? 1.5 : 2.1; p.face([[13 + c * 4.4 - s * w, 13 + s * 4.4 + c * w], [13 + c * l, 13 + s * l], [13 + c * 4.4, 13 + s * 4.4]], M.light[1]); p.face([[13 + c * 4.4 + s * w, 13 + s * 4.4 - c * w], [13 + c * l, 13 + s * l], [13 + c * 4.4, 13 + s * 4.4]], M.light[2]); } p.fill(8, 8, 18, 18, (X, Y) => { const d = Math.hypot(X - 13, Y - 13); return d < 4.6 && d > 2.8 ? tone(M.brass, 0.1 + (X + Y - 20) * 0.05, X, Y) : -1; }); p.ball(13, 13, 2, [0xfffbe8, 0xffecb8, 0xf0c878]); },
  hammers(p) { p.glow(12, 20, 13, 0xe0b860, 0.4, 6); for (const [x, w] of [[17.6, 2.6], [12.6, 2], [21.6, 1.4]] as const) p.under((X, Y) => { const c = x + (11 - Y) * 0.16; return Y < 12 && Math.abs(X - c) < w / 2 ? 0.4 * (Y / 12) : 0; }, 0xf0d490); bell(p, 14.6, 6.4, 14, M.light, -0.2); rift(p, 10, 24, [[1, 24.6], [20, 24.8]]); },
  warden(p) { p.glow(12, 11, 13, 0x6a8ca0, 0.5); p.bar(20.4, 24, 20.4, 7, 1.5, M.moon); p.face([[18.2, 8], [20.4, 1.6], [20.4, 8.6]], M.moon[0]); p.face([[20.4, 8.6], [20.4, 1.6], [22.6, 8]], M.moon[2]); p.poly([[3.4, 25], [4.4, 16.6], [8, 13.6], [14, 13.6], [17.4, 16.6], [18.4, 25]], M.moon, 0.56); p.poly([[6.6, 13], [6.6, 7], [8.6, 3.8], [11, 2.8], [13.4, 3.8], [15.4, 7], [15.4, 13], [11, 15.4]], M.moon, 0.42); p.face([[7.6, 8], [14.4, 8], [14.4, 9.6], [7.6, 9.6]], 0x10161c); p.line(11, 9.6, 11, 14, 0x232e3a, 0.9); },
  // ───── 穢れ
  raise(p) { p.glow(13, 20, 12, 0x8ca048, 0.44, 7); hand(p, 13, 11, M.bone); soil(p, 20.4); },
  lance(p) { p.glow(14, 11, 12, 0xa03030, 0.44); const { at } = along(3.6, 22.4, 23.4, 2.6), up = 1; p.face([at(0), at(9, 2.4 * up), at(16, 3.4 * up), at(28), at(12, 0)], M.blood[1]); p.face([at(0), at(9, -2.2 * up), at(16, -3 * up), at(28), at(12, 0)], M.blood[3]); p.face([at(8, -1.2), at(17, -2), at(25, -0.2), at(16, -0.7)], M.blood[0]); p.ball(6.4, 14, 1.4, M.blood); p.ball(13.4, 21.4, 1.7, M.blood); },
  mire(p) { p.glow(13, 14, 12, 0x7c9040, 0.4); pool(p, 13, 18, 11.4, 5.4, M.rot); for (const [x, y, r] of [[9, 16.4, 3.2], [17.4, 18.4, 2.2], [15, 13.6, 1.7]] as const) { p.ball(x, y, r, M.rot); p.ball(x - r * 0.34, y - r * 0.36, r * 0.24, [0xf0f4c8, 0xf0f4c8]); } for (const [x, y, r] of [[10, 9, 1.3], [16.4, 6.4, 1]] as const) p.ball(x, y, r, M.rot); },
  bones(p) { p.glow(13, 13, 12, 0x8a4038, 0.4); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 - 1.2, c = Math.cos(a), s = Math.sin(a), q = (t: number, u: number): Pt => [13 + c * t - s * u, 13 + s * t + c * u]; p.face([q(4.4, 0), q(6.4, 2.1), q(12, -0.8), q(7, 0)], M.bone[s < 0.2 ? 0 : 1]); p.face([q(4.4, 0), q(6, -1.7), q(12, -0.8), q(7, 0)], M.bone[2]); } p.fill(7, 7, 19, 19, (X, Y) => { const d = Math.hypot(X - 13, Y - 13); return d < 4.4 && d > 2.6 ? tone(M.bone, 0.2 + (X + Y - 20) * 0.05, X, Y) : -1; }); },
  shadow(p) { for (const [x, a] of [[5.4, 0.3], [9.6, 0.5]] as const) p.under((X, Y) => { const k = (Y - 3.4) / 21, u = Math.abs(X - x) / 8.6, half = k < 0.36 ? 0.62 * Math.sin((k / 0.36) * 1.5708) ** 0.7 : 0.62 + (k - 0.36) * 0.62; return k > 0 && k < 0.95 && u < half ? a * (1 - k * 0.6) : 0; }, 0x7a689c); hooded(p, 15.6, 2.6, 21.6, [0x6c6480, 0x4a445c, 0x322e40, 0x211e2c, 0x15131c], 0xd8c4f4); },
  corpseburst(p) { p.glow(13, 13, 13.4, 0xc23c30, 0.86); p.bar(13, 4.4, 13, 21.6, 2, M.bone); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = 6.6 + i * 3.6, w = [6.4, 8, 7.8, 6][i]; p.bar(13, y, 13 + s * w * 0.7, y - 0.8, 1.7, M.bone); p.bar(13 + s * w * 0.7, y - 0.8, 13 + s * w, y + 2.2 - i * 0.5, 1.6, M.bone, 0.8); } p.ball(13, 11.6, 3, M.blood, 3.4); p.ball(12.2, 10.4, 0.8, [0xffd8c0, 0xffd8c0]); for (const [x, y, r] of [[3.4, 4.6, 1.2], [22.8, 5.4, 1.3], [22.4, 20.6, 1.3], [3.8, 19.6, 1.1]] as const) p.ball(x, y, r, M.blood); },
  shroud(p) { p.glow(13, 13, 14, 0x8ca048, 0.6); for (const [x, s] of [[3.6, 0], [22.4, 2]] as const) p.under((X, Y) => (Y > 5 && Math.abs(X - x - Math.sin(Y * 0.6 + s) * 1.5) < 0.9 ? 0.5 * ((Y - 3) / 21) : 0), 0xa0b060); hooded(p, 13, 2.4, 21.8, [0x8c9464, 0x687048, 0x4a5236, 0x323826, 0x1f2418], 0xdcec90); },
};
export function bell(p: Fine, x: number, y: number, h: number, t: Tones = M.brass, tilt = 0): void {
  p.ball(x + tilt * h, y + h + 0.8, 1.7, M.dark);
  p.fill(x - h, y, x + h, y + h, (X, Y) => { const k = (Y - y) / h, cx = x + tilt * k * h, w = h * (k < 0.14 ? 0.12 + Math.sqrt(k / 0.14) * 0.2 : 0.32 + 0.1 * k + (k > 0.66 ? ((k - 0.66) / 0.34) ** 1.6 * 0.16 : 0)), u = (X - cx) / w; if (Math.abs(u) > 1 || k < 0) return -1; const b = Math.abs(k - 0.24) < 0.03 || Math.abs(k - 0.7) < 0.03; return tone(t, Math.min(1, (u < -0.5 ? 0.42 + (-0.5 - u) * 0.5 : 0.12 + (u + 0.5) * 0.46) + (b ? 0.2 : 0) + (k > 0.92 ? 0.12 : 0)), X, Y); });
  p.bar(x - 1.2, y - 0.6, x + 1.2, y - 0.6, 1.8, t);
}
export function hand(p: Fine, x: number, y: number, t: Tones): void {
  for (const s of [-1, 1]) p.bar(x + s * 1.1, y + 3, x + s * 1.3, y + 13, 1.7, t);
  for (const [a, b, c, d, e, f] of [[-3, 0, -4.8, -4, -5.4, -7.4], [-1, -0.8, -1.8, -5.6, -1.8, -9.4], [1, -0.8, 1.4, -5.6, 1.8, -9], [2.8, 0, 4, -4, 4.8, -6.8]] as const) { p.bar(x + a, y + b, x + c, y + d, 1.6, t); p.bar(x + c, y + d - 0.5, x + e, y + f, 1.4, t, 0.9); }
  p.bar(x + 3, y + 2.4, x + 6.4, y - 0.6, 1.6, t); p.bar(x + 6.6, y - 1, x + 7.6, y - 3.4, 1.4, t, 0.9); p.ball(x, y + 1.4, 3.5, t, 3); for (const u of [-1.2, 0.8]) p.line(x + u, y + 0.2, x + u * 0.8, y + 3, t[3], 0.7);
}
const FIELD: Record<string, number> = { sword: 0x2a323c, great: 0x3a2826, spear: 0x2a3531, mace: 0x382f24, bow: 0x31352a, rite: 0x302b3e, fire: 0x3e261c, prayer: 0x3c3425, taint: 0x29321f };
/** 技の背。左上がわずかに明るい、系統の色を含んだ暗い地。 */
export const ground = (fam: string): ((x: number, y: number) => number) => { const c = FIELD[fam] ?? FIELD.sword, m = (k: number): number => ((((c >> 16) * k) | 0) << 16) | (((((c >> 8) & 255) * k) | 0) << 8) | (((c & 255) * k) | 0); return (x, y) => m(Math.max(0.36, 1.02 - Math.hypot(x - 10, y - 8) * 0.036)); };
