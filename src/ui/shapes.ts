// アイコンに繰り返し出る色と部品。
import { axis, type Brush, curve, type Paint, type Pt, type Ramp } from './brush';

export type Draw = (p: Brush) => void;
export const C = {
  steel: [0xf6f4e6, 0xc6ced2, 0x8c98aa, 0x586078, 0x363752, 0x1c1a2c], iron: [0xb4b6ba, 0x7e8290, 0x565a6c, 0x3a3a50, 0x272538, 0x15131f], gold: [0xfff2b4, 0xf0bc58, 0xbe7c36, 0x804a2c, 0x4e2a28, 0x28141a], wood: [0xd8a468, 0xa4703e, 0x744a30, 0x4c2e2a, 0x322024, 0x1a1016],
  bone: [0xfcf2d2, 0xdccaa0, 0xac9270, 0x7a6052, 0x4e3a3e, 0x281c22], flame: [0xfffac8, 0xffd860, 0xfb9a34, 0xdc5a26, 0x98302a, 0x4a161c], blood: [0xffb494, 0xe8584a, 0xb22a34, 0x741a30, 0x481226, 0x240a16], holy: [0xffffea, 0xffeeaa, 0xf0c25c, 0xb87e38, 0x744a2e, 0x34201c],
  blue: [0xf0fafa, 0xb0d6e4, 0x6e9ec0, 0x446a98, 0x2e426e, 0x161c38], teal: [0xecfade, 0xa2d8b4, 0x5ca48e, 0x347072, 0x224a56, 0x10242e], leaf: [0xf6f8b4, 0xc2d668, 0x82a444, 0x4e743a, 0x304c34, 0x16241c], rot: [0xf4fa9c, 0xb8d850, 0x74a438, 0x446e34, 0x2a4830, 0x12221a], dusk: [0xe8d4f8, 0xb094d8, 0x7a60ae, 0x503e80, 0x342858, 0x1a1230], oil: [0xc8c4e8, 0x6e6a94, 0x3e3a5a, 0x282440, 0x1a162c, 0x0e0a18], smoke: [0xe6e8c8, 0xb4bc9c, 0x86907a, 0x5e685e, 0x424a4a, 0x20262a], earth: [0xc49a6c, 0x8e6848, 0x624636, 0x422e2c, 0x2c1f24, 0x160f14],
} as const satisfies Record<string, Ramp>;
/** 両刃の剣。元から先へ細り、中ほどに溝が通る。 */
export const sword = (p: Brush, x0: number, y0: number, x1: number, y1: number, w = 4.6, t: Ramp = C.steel, h: Ramp = C.gold, g = 1): void => {
  const a = axis(x0, y0, x1, y1), l = a.len, s = 5.4 * g; p.solid(curve([a(s, -w * 0.5, 1), a(s + 3, -w * 0.4), a(l * 0.8, -w * 0.4), a(l, 0, 1), a(l * 0.8, w * 0.4), a(s + 3, w * 0.4), a(s, w * 0.5, 1)]), t, { r: w * 0.62, base: 1.7, k: 1.7 });
  p.rod(...xy(a(1)), ...xy(a(s)), 2 * g, C.wood); p.blob([a(s - 1.3, -w * 0.62, 1), a(s + 0.6, -w * 1.15), a(s + 1.6, -w * 1.1), a(s + 0.9, 0), a(s + 1.6, w * 1.1), a(s + 0.6, w * 1.15), a(s - 1.3, w * 0.62, 1)], h, { r: 1.4, base: 1.4 }); p.orb(...xy(a(0.4)), 1.7 * g, h);
};
export const xy = (q: Pt): [number, number] => [q[0], q[1]];
/** 木の葉形の穂。 */
export const spear = (p: Brush, x0: number, y0: number, x1: number, y1: number, head = 11, w = 6.4, t: Ramp = C.steel, s: Ramp = C.wood): void => { const a = axis(x0, y0, x1, y1), l = a.len, b = l - head; p.rod(x0, y0, ...xy(a(b + 1)), 2.1, s); p.blob([a(b - 0.6, -1.2, 1), a(b + 2.4, -w * 0.5), a(b + head * 0.52, -w * 0.32), a(l, 0, 1), a(b + head * 0.52, w * 0.32), a(b + 2.4, w * 0.5), a(b - 0.6, 1.2, 1)], t, { r: w * 0.6, k: 1.8, base: 1.7 }); p.rod(...xy(a(b - 2)), ...xy(a(b - 0.2)), 3, C.gold); };
export const arrow = (p: Brush, x0: number, y0: number, x1: number, y1: number, tip = 6, w = 5.6, f: Ramp = C.leaf, t: Ramp = C.steel): void => {
  const a = axis(x0, y0, x1, y1), l = a.len; p.rod(...xy(a(1)), ...xy(a(l - tip + 1)), 1.5, C.wood); for (const s of [-1, 1]) p.solid([a(0, s * 0.5), a(-0.8, s * 2.9), a(4, s * 2.7), a(6, s * 0.5)], f, { r: 1.6, base: s < 0 ? 1.2 : 2.2 });
  p.blob([a(l - tip - 0.8, -w / 2, 1), a(l - tip * 0.4, -w * 0.26), a(l, 0, 1), a(l - tip * 0.4, w * 0.26), a(l - tip - 0.8, w / 2, 1), a(l - tip + 0.8, 0, 1)], t, { r: w * 0.5, k: 1.8 });
};
/** 炎。舌が三つに分かれ、芯へ明るくなる。lean は先の流れる向き。 */
export const flame = (p: Brush, x: number, y: number, h: number, w: number, lean = 0.2, t: Ramp = C.flame): void => {
  const f = (k: number): Pt[] => { const q = (u: number, v: number, c?: 1): Pt => [x + (u * w * 0.5 + v * v * lean * h) * (v > 0 ? 1 : 1) * (k < 1 ? k + 0.04 : 1), y - v * h * k, c]; return [q(0, -0.05), q(-0.8, 0.06), q(-1, 0.3), q(-0.78, 0.62, 1), q(-0.5, 0.44), q(-0.28, 0.72), q(-0.02, 1, 1), q(0.3, 0.62), q(0.52, 0.5), q(0.86, 0.74, 1), q(0.96, 0.3), q(0.76, 0.06)]; };
  p.blob(f(1), t, { k: 0, base: 3 }); p.blob(f(0.8), t, { k: 0, base: 2, ink: false }); p.blob(f(0.58), t, { k: 0, base: 1, ink: false }); p.blob(f(0.34), t, { k: 0, base: 0, ink: false });
};
/** 飛ぶ破片。 */
export const chips = (p: Brush, l: readonly (readonly [number, number, number, number])[], t: Ramp): void => { for (const [x, y, r, a] of l) { const c = Math.cos(a), s = Math.sin(a); p.solid([[x + c * r * 1.5, y + s * r * 1.5], [x - s * r * 0.8, y + c * r * 0.8], [x - c * r, y - s * r], [x + s * r * 0.7, y - c * r * 0.7]], t, { r, base: 1.4 }); } };
/** 弧の点。角は度。 */
export const arc = (x: number, y: number, r: number, a0: number, a1: number, sq = 1, r1 = r): [number, number][] => Array.from({ length: 9 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / 8) * Math.PI) / 180, R = r + ((r1 - r) * i) / 8; return [x + Math.cos(a) * R, y + Math.sin(a) * R * sq]; });
/** 斬った跡。太い一筋に、細い筋が二本添う。 */
export const slash = (p: Brush, x: number, y: number, r: number, a0: number, a1: number, w: number, t: Ramp, sq = 1): void => { p.sweep(arc(x, y, r, a0, a1, sq), w, t, { peak: 0.72, base: 1.4, k: 1.5 }); p.sweep(arc(x, y, r - w * 0.86, a0 + (a1 - a0) * 0.2, a0 + (a1 - a0) * 0.86, sq), w * 0.3, t, { k: 0, base: 2 }); };
export const shield = (p: Brush, x: number, y: number, k: number, tilt: number, rim: Ramp, f: Ramp, g: Ramp): void => {
  const c = Math.cos(tilt), s = Math.sin(tilt), q = (u: number, v: number, e?: 1): Pt => [x + (u * c - v * s) * k, y + (u * s + v * c) * k, e], o = (m: number): Pt[] => [q(-0.86 * m, -0.92 * m, 1), q(-0.4 * m, -0.84 * m), q(0, -1.04 * m, 1), q(0.4 * m, -0.84 * m), q(0.86 * m, -0.92 * m, 1), q(0.88 * m, -0.1 * m), q(0.62 * m, 0.6 * m), q(0, 1.22 * m, 1), q(-0.62 * m, 0.6 * m), q(-0.88 * m, -0.1 * m)];
  p.blob(o(1), rim, { r: 1.8, k: 1.7, base: 1.4 }); p.blob(o(0.76), f, { r: k * 0.6, k: -0.6, base: 2, ink: false, g: (X, Y) => ((X - x) * c + (Y - y) * s > 0 ? 0.9 : 0) }); p.rod(...xy(q(0, -0.8)), ...xy(q(0, 0.94)), k * 0.24, g, { ink: false }); p.rod(...xy(q(-0.7, -0.24)), ...xy(q(0.7, -0.24)), k * 0.24, g, { ink: false }); p.orb(...xy(q(0, -0.24)), k * 0.24, g);
};
export const bell = (p: Brush, x: number, y: number, k: number, tilt: number, t: Ramp): void => {
  const c = Math.cos(tilt), s = Math.sin(tilt), q = (u: number, v: number, e?: 1): Pt => [x + (u * c - v * s) * k, y + (u * s + v * c) * k, e];
  p.orb(...xy(q(0.06, 1.12)), k * 0.24, t); p.blob([q(-0.16, -1), q(0.16, -1), q(0.44, -0.78), q(0.54, 0.1), q(0.72, 0.6), q(1, 0.94, 1), q(0, 1.08), q(-1, 0.94, 1), q(-0.72, 0.6), q(-0.54, 0.1), q(-0.44, -0.78)], t, { r: k * 0.6, k: 1.7, base: 1.5 }); p.flat(curve([q(-0.7, 0.56, 1), q(0, 0.68), q(0.7, 0.56, 1), q(0.76, 0.7, 1), q(0, 0.84), q(-0.76, 0.7, 1)]), t[3], true); p.solid(curve([q(-0.26, -1.02), q(0, -1.34), q(0.26, -1.02), q(0, -0.86)]), t, { r: 1 });
};
export const skull = (p: Brush, x: number, y: number, k: number, t: Ramp = C.bone, eye = 0x140c12): void => {
  const q = (u: number, v: number, c?: 1): Pt => [x + u * k, y + v * k, c]; p.blob([q(0, -1), q(0.62, -0.86), q(0.96, -0.36), q(0.92, 0.16), q(0.66, 0.42), q(0.6, 0.9, 1), q(0, 1.04), q(-0.6, 0.9, 1), q(-0.66, 0.42), q(-0.92, 0.16), q(-0.96, -0.36), q(-0.62, -0.86)], t, { r: k * 0.8, k: 1.5, base: 1.3 });
  for (const s of [-1, 1]) p.flat(curve([q(s * 0.14, 0.02), q(s * 0.3, -0.26), q(s * 0.66, -0.2), q(s * 0.7, 0.16), q(s * 0.36, 0.28)]), eye); p.flat([q(0, 0.22), q(0.16, 0.54), q(-0.16, 0.54)], eye); for (const u of [-0.3, 0, 0.3]) p.flat([q(u - 0.05, 0.68), q(u + 0.07, 0.68), q(u + 0.07, 1.1), q(u - 0.05, 1.1)], t[4]);
};
export const boot = (p: Brush, x: number, y: number, k: number, tilt: number, t: Ramp, cuff: Ramp): void => {
  const c = Math.cos(tilt), s = Math.sin(tilt), q = (u: number, v: number, e?: 1): Pt => [x + (u * c - v * s) * k, y + (u * s + v * c) * k, e];
  p.blob([q(-0.62, -1.2, 1), q(0.34, -1.2, 1), q(0.3, -0.4), q(0.5, 0.04), q(1.06, 0.3), q(1.3, 0.72, 1), q(-0.66, 0.72, 1), q(-0.74, 0.2), q(-0.5, -0.4)], t, { r: k * 0.36, base: 1.8 }); p.solid([q(-0.72, 0.7), q(1.3, 0.7), q(1.3, 0.92), q(-0.72, 0.92)], t, { base: 3.4, k: 0.4 }); p.solid([q(-0.74, -1.34), q(0.46, -1.34), q(0.42, -0.94), q(-0.7, -0.94)], cuff, { r: 1.2 }); p.flat([q(-0.56, -0.16), q(0.42, 0.1), q(0.36, 0.26), q(-0.62, 0)], t[4]);
};
/** 頭巾をかぶった顔。 */
export const cowl = (p: Brush, x: number, y: number, k: number, t: Ramp, eye: number): void => {
  const q = (u: number, v: number, c?: 1): Pt => [x + u * k, y + v * k, c]; p.blob([q(0.08, -1.2, 1), q(0.6, -0.76), q(0.86, -0.1), q(0.8, 0.5), q(1.24, 1.16, 1), q(-1.24, 1.16, 1), q(-0.8, 0.5), q(-0.86, -0.1), q(-0.56, -0.8)], t, { r: k * 0.46, k: 1.8, base: 1.9 });
  p.blob([q(0.04, -0.72), q(0.48, -0.3), q(0.52, 0.28), q(0.02, 0.86, 1), q(-0.52, 0.28), q(-0.46, -0.3)], [0x0c0810, 0x0c0810, 0x0c0810, 0x0c0810, 0x0c0810, t[4]], {}); for (const s of [-1, 1]) p.flat([q(s * 0.1, 0.12), q(s * 0.4, -0.08), q(s * 0.36, 0.16), q(s * 0.18, 0.24)], eye);
};
/** 灰色の石。 */
export const ROCK: Ramp = [0xd0ccc4, 0x9a9490, 0x6e6a6c, 0x4c484f, 0x343039, 0x18151c];
/** 地から突き出る赤い岩。 */
export const STONE: Ramp = [0xd8b498, 0x9a7468, 0x6a4a4c, 0x46303a, 0x2e1f2a, 0x170e16];

/** 左右対称の形。右半分の点を上から並べる。 */
export const pair = (h: readonly Pt[], c = 14): Pt[] => [...h.map(([x, y, k]): Pt => [c + x, y, k]), ...h.filter(([x]) => x > 0).map(([x, y, k]): Pt => [c - x, y, k]).reverse()];
/** 手。甲をこちらへ向け、指を立てる。x は手首の中ほど、y は手首の高さ。cut は小指の欠け。 */
export const hand = (p: Brush, x: number, y: number, t: Ramp, cut = 0): void => {
  [[-4.8, 9, -1.6, 2.6], [-1.7, 11.6, -0.6, 2.8], [1.4, 11.8, 0.6, 2.8], [4.4, 9.8, 1.8, 2.6]].forEach(([u, h, l, w], i) => { const H = i === 3 ? h - cut : h, k = H / h; p.solid(curve([[x + u - w / 2, y - 4, 1], [x + u + l * k - w / 2, y - 4 - H * 0.8], [x + u + l * k, y - 4 - H], [x + u + l * k + w / 2, y - 4 - H * 0.8], [x + u + w / 2, y - 4, 1]]), t, { r: 1.7, base: 1.5, k: 1.8 }); });
  p.blob([[x + 3.6, y - 0.6, 1], [x + 8.4, y - 4], [x + 10.6, y - 7.6], [x + 9, y - 8.8], [x + 5, y - 5.4, 1]], t, { r: 1.8, base: 2 }); p.blob([[x - 6.2, y - 6.2, 1], [x, y - 7], [x + 6, y - 6.2, 1], [x + 5.6, y - 2], [x + 3.6, y + 0.8, 1], [x - 4, y + 0.8, 1], [x - 5.8, y - 2.4]], t, { r: 3.6, base: 1.6, k: 1.7 });
};
/** 手首を覆う裾。 */
export const cuff = (p: Brush, x: number, y: number, h: number, t: Ramp, w0 = 3.8, w1 = 5.8, o: Paint = {}): void => { p.solid(curve([[x - w0, y, 1], [x, y + 0.8], [x + w0, y, 1], [x + w1, y + h, 1], [x, y + h + 1], [x - w1, y + h, 1]]), t, { r: 3.4, base: 1.6, k: 1.8, ...o }); };
/** 輪。sq は縦のつぶれ。 */
export const hoop = (p: Brush, x: number, y: number, r: number, w: number, t: Ramp, g?: Paint['g'], sq = 1): void => { const c = (R: number): Pt[] => Array.from({ length: 12 }, (_, i): Pt => [x + Math.cos(i * 0.5236) * R, y + Math.sin(i * 0.5236) * R * sq]); p.solid(curve(c(r)), t, { r: w, base: 1.6, k: 1.6, g: (X, Y) => (g ? g(X, Y) : 0) + (Math.hypot(X - x, (Y - y) / sq) < r - w * 0.55 ? (X - x + (Y - y) > 0 ? -0.6 : 1.5) : 0) }); p.hole(curve(c(r - w)), t[5]); };
/** 首から提げる紐。二本が下の一点に寄る。 */
export const cord = (p: Brush, y: number, t: Ramp, x = 14): void => { for (const s of [-1, 1]) p.sweep([[x + s * 10.6, 0.4], [x + s * 8, y * 0.5], [x + s * 1, y]], 2, t, { w0: 1.8, w1: 1.8, peak: 0.5, ink: true, g: (X, Y) => ((X * s + Y) % 3 < 1 ? 1.2 : 0) }); };
/** 靴の一足。 */
export const boots = (p: Brush, t: Ramp, c: Ramp, k = 6.6): void => { const d: Ramp = [t[1], t[2], t[3], t[4], t[4], t[5]], e: Ramp = [c[1], c[2], c[3], c[4], c[4], c[5]]; boot(p, 7, 18.4 - k * 0.76, k, 0, d, e); boot(p, 14.8, 25.6 - k * 1.04, k, 0, t, c); };
/** 胴の衣。sleeve は袖の長さ、w は裾の広がり。 */
export const torso = (p: Brush, t: Ramp, o: { sleeve?: number; w?: number; y1?: number; arm?: Ramp; g?: Paint['g']; waist?: number } = {}): void => {
  const { sleeve = 0, w = 8.6, y1 = 25, g, waist = 6.8 } = o, A = o.arm ?? t; if (sleeve) for (const s of [-1, 1]) p.blob([[14 + s * 5, 3.2, 1], [14 + s * 9.4, 4.8], [14 + s * (11 + sleeve * 0.1), 4 + sleeve * 0.6], [14 + s * (12.6), 4 + sleeve, 1], [14 + s * 8.2, 5 + sleeve, 1], [14 + s * 6.4, 10]], A, { r: 2.6, base: 1.8, g });
  p.blob(pair([[3, 2.4, 1], [6.4, 3.2], [8.4, 5, 1], [7.4, 10], [waist, 15], [w, y1, 1], [0, y1 + 0.4]]), t, { r: 4.4, base: 1.6, k: 1.8, g }); p.blob(pair([[3.4, 1.6, 1], [2.6, 4.4], [0, 6]]), [0x120c10, 0x120c10, 0x120c10, 0x120c10, 0x120c10, t[5]], {});
};
/** 腰の帯。 */
export const belt = (p: Brush, y: number, w: number, t: Ramp, h = 2.2, b: Ramp | null = C.gold): void => { p.solid(curve([[14 - w, y, 1], [14, y + 0.9], [14 + w, y, 1], [14 + w, y + h, 1], [14, y + h + 0.9], [14 - w, y + h, 1]]), t, { r: 1.4, base: 1.6 }); if (b) p.solid([[12.6, y], [15.4, y], [15.4, y + h + 1.4], [12.6, y + h + 1.4]], b, { r: 1.2, base: 1 }); };
