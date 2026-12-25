// 装備・紋・建物の絵で使い回す、材の色と部品。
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

/** 炎。外から芯へ三枚重ね、先だけがわずかに傾く。x,y は根元の中ほど。 */
export const fire = (p: Fine, x: number, y: number, h: number, w: number, lean = 0.12, t: Tones = M.ember): void => {
  for (const [k, c] of [[1, t[2]], [0.74, t[1]], [0.42, t[0]]] as const) p.fill(x - w, y - h, x + w, y + w * 0.3, (X, Y) => { const v = (y - Y) / (h * k); if (v > 1) return -1; const half = v < 0 ? Math.sqrt(Math.max(0, 1 - (v * h * k / (w * 0.3)) ** 2)) * (w / 2) * k : (w / 2) * k * (1 - v) ** 0.72 * (1 + v * 0.9), mid = x + Math.sin(v * 2.6) * h * lean * k * v; return Math.abs(X - mid) < half ? c : -1; });
};
export const arrow = (p: Fine, x0: number, y0: number, x1: number, y1: number, tip = 4.4, fletch: Tones = M.cloth): void => {
  const { l, at } = along(x0, y0, x1, y1); p.bar(...at(0.6), ...at(l - tip + 0.6), 1.15, M.wood); for (const s of [-1, 1]) p.face([at(0, s * 1.9), at(1.6, s * 0.3), at(5, s * 0.3), at(3.4, s * 1.9)], fletch[s > 0 ? 1 : 0]);
  p.face([at(l - tip, 1.9), at(l), at(l - tip * 0.74)], M.steel[0]); p.face([at(l - tip, -1.9), at(l), at(l - tip * 0.74)], M.steel[1]);
};
export const skull = (p: Fine, x: number, y: number, r: number, t: Tones = M.bone): void => { p.poly([[x - r * 0.58, y + r * 0.4], [x + r * 0.58, y + r * 0.4], [x + r * 0.46, y + r * 1.28], [x - r * 0.46, y + r * 1.28]], t, 0.5); p.ball(x, y, r, t, r * 0.92); for (const s of [-1, 1]) p.ball(x + s * r * 0.42, y + r * 0.2, r * 0.27, [0x120d0c, 0x120d0c], r * 0.31); p.face([[x, y + r * 0.42], [x + r * 0.15, y + r * 0.76], [x - r * 0.15, y + r * 0.76]], 0x1c1512); };
export const bone = (p: Fine, x0: number, y0: number, x1: number, y1: number, w = 2.2, ends = 3): void => { const { l, at } = along(x0, y0, x1, y1); p.bar(x0, y0, x1, y1, w, M.bone); for (const [k, on] of [[0, ends & 1], [l, ends & 2]] as const) if (on) for (const s of [-1, 1]) p.ball(...at(k, s * w * 0.5), w * 0.68, M.bone); };
export const pool = (p: Fine, x: number, y: number, w: number, h: number, t: Tones): void => { p.fill(x - w, y - h, x + w, y + h, (X, Y) => { const d = Math.hypot((X - x) / w, (Y - y) / h) + Math.sin(X * 1.1 + Y) * 0.03; return d > 1 ? -1 : d > 0.86 ? t[1] : tone(t, 0.62 + (Y - y) / h * 0.2, X, Y); }); };
