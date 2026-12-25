// 技・装備・素材の絵。技は「何が起きるか」の一場面、武器は手に持つ物と同じ立体から焼く（絵と実物がずれないように）。
import { BASES } from '../game/gear';
import type { Item } from '../game/types';
import { UNIQUES } from '../game/uniques';
import { ARM_MATS, ARMS, arm, shield, stringOf } from '../art/stack/arms';
import { Model, Part, paintFigure, shadeFigure, type V3 } from '../art/stack/kit';
import { NAMED } from './named-art';
import { noise, Pix, T, tone, type Tones } from './draw';

/** 技の絵の一辺。 */
export const SKILL_SIZE = 26;
/** 装備の絵の一辺。 */
export const ITEM_SIZE = 28;

type Draw = (p: Pix) => void;
/** 技の背の色（系統ごと）。中央が少し明るい。 */
const FIELD: Record<string, readonly [number, number, number]> = { sword: [0x2e3b4c, 0x1d2530, 0x11151c], great: [0x4a2c26, 0x2e1b19, 0x190f0f], spear: [0x2f4038, 0x1d2824, 0x101614], mace: [0x4a3a26, 0x2e2419, 0x18130e], bow: [0x3e4228, 0x27291a, 0x14160e], rite: [0x3a3150, 0x241f33, 0x13111c], fire: [0x5a2814, 0x36180f, 0x1a0c0a], prayer: [0x54452a, 0x352b1a, 0x1b160e], taint: [0x2c3a20, 0x1b2415, 0x0e130c] };
const W0 = 0xf6fbff, PALE = 0xe8dcc0;
const sword = (p: Pix, x0: number, y0: number, x1: number, y1: number, w = 3, hilt: Tones = T.gold): void => { const l = Math.hypot(x1 - x0, y1 - y0), c = (x1 - x0) / l, s = (y1 - y0) / l, at = (t: number, u: number): [number, number] => [x0 + c * t - s * u, y0 + s * t + c * u], b = 5.5; p.poly([at(b, -w / 2), at(l - w, -w / 2), at(l, 0), at(l - w, w / 2), at(b, w / 2)], T.steel, 0.34); const [ax, ay] = at(b, -w * 1.3), [bx, by] = at(b, w * 1.3); p.bar(...at(0, 0), ...at(b, 0), 2, T.leather); p.bar(ax, ay, bx, by, 1.8, hilt); p.ball(...at(-0.6, 0), 1.5, hilt); };
const spear = (p: Pix, x0: number, y0: number, x1: number, y1: number, head = 7): void => { const l = Math.hypot(x1 - x0, y1 - y0), c = (x1 - x0) / l, s = (y1 - y0) / l, at = (t: number, u: number): [number, number] => [x0 + c * t - s * u, y0 + s * t + c * u]; p.bar(x0, y0, ...at(l - head, 0), 1.7, T.wood); p.poly([at(l - head, 0), at(l - head * 0.62, -2.2), at(l, 0), at(l - head * 0.62, 2.2)], T.steel, 0.3); p.set(...at(l - head - 1, 0), 0xb03a30); p.set(...at(l - head - 1, 1), 0xb03a30); };
const arrow = (p: Pix, x0: number, y0: number, x1: number, y1: number, tip = 3.2, plume: Tones = T.linen): void => { const l = Math.hypot(x1 - x0, y1 - y0), c = (x1 - x0) / l, s = (y1 - y0) / l, at = (t: number, u: number): [number, number] => [x0 + c * t - s * u, y0 + s * t + c * u]; p.line(x0, y0, ...at(l - 2, 0), 0xb08a58); p.line(...at(0.5, 1), ...at(l - 3, 1), 0x5e4229); p.poly([at(l - tip, -1.7), at(l, 0), at(l - tip, 1.7)], T.steel, 0.2); for (const u of [-1.6, 1.8]) p.line(...at(-0.5, u), ...at(3, u * 0.55), plume[1]); };
const bell = (p: Pix, x: number, y: number, h: number, t: Tones = T.bronze, tilt = 0): void => { p.fill(x - h, y, x + h, y + h, (X, Y) => { const k = (Y - y) / h, cx = x + tilt * k * h, w = h * (k < 0.16 ? 0.16 + k * 1.3 : 0.36 + 0.06 * k + (k > 0.7 ? ((k - 0.7) / 0.3) ** 1.5 * 0.22 : 0)), u = (X - cx) / w; return Math.abs(u) > 1 ? -1 : k > 0.9 ? t[u < 0.2 ? 1 : 2] : Math.abs(k - 0.62) < 0.05 ? t[3] : tone(t, 0.42 + u * 0.4, X, Y); }); p.ball(x + tilt * h, y + h + 1, 1.4, T.iron); p.bar(x - 1.4, y - 1, x + 1.4, y - 1, 1.6, T.iron); };
const skull = (p: Pix, x: number, y: number, r: number, eye = 0x140e0c, t: Tones = T.bone): void => { p.ball(x, y, r, t, r * 0.92); p.fill(x - r * 0.55, y + r * 0.5, x + r * 0.55, y + r * 1.25, (X, Y) => (Y > y + r * 0.9 && (X - Math.round(x)) & 1 ? t[4] : tone(t, 0.45, X, Y))); for (const s of [-1, 1]) p.fill(x + s * r * 0.42 - r * 0.24, y - r * 0.1, x + s * r * 0.42 + r * 0.24, y + r * 0.34, () => eye); p.set(x, y + r * 0.52, 0x140e0c); };
const lamp = (p: Pix, x: number, y: number, t: Tones = T.fire): void => { p.ball(x, y, 1.9, t); p.flame(x, y, 5, 2.6, x, t); };
const bone = (p: Pix, x0: number, y0: number, x1: number, y1: number): void => { p.bar(x0, y0, x1, y1, 1.9, T.bone); for (const [x, y] of [[x0, y0], [x1, y1]] as const) { p.ball(x - 0.8, y + 0.5, 1.3, T.bone); p.ball(x + 0.8, y - 0.5, 1.3, T.bone); } };
const dustAt = (p: Pix, x: number, y: number, n: number, w: number, t: Tones, seed = 0): void => { for (let i = 0; i < n; i++) p.ball(x + (noise(i, seed) - 0.5) * w, y - noise(i, seed, 2) * 2.6, 1.2 + noise(i, seed, 3) * 1.6, t); };
const hand = (p: Pix, x: number, y: number, t: Tones): void => { for (let i = 0; i < 4; i++) p.bar(x - 3 + i * 2.1, y, x - 4.6 + i * 3, y - 7 - (i === 1 || i === 2 ? 2 : 0), 1.7, t); p.bar(x + 3.4, y + 2, x + 6.6, y - 2, 1.8, t); p.ball(x, y + 2, 3.6, t); p.bar(x, y + 4, x, y + 11, 4, t); };
const shieldAt = (p: Pix, x: number, y: number, r: number): void => { p.poly([[x - r, y - r], [x + r, y - r], [x + r, y + r * 0.15], [x, y + r * 1.35], [x - r, y + r * 0.15]], T.steel, 0.5); p.poly([[x - r + 2, y - r + 2], [x + r - 2, y - r + 2], [x + r - 2, y], [x, y + r * 1.35 - 3], [x - r + 2, y]], T.red, 0.4); p.bar(x, y - r + 2, x, y + r, 1.4, T.gold); p.bar(x - r + 2, y - 1.5, x + r - 2, y - 1.5, 1.4, T.gold); };

const SKILL: Record<string, Draw> = {
  lunge(p) { p.slash(11, 15, 13, 150, 338, 5, T.blue, 0.62); for (const y of [9, 14, 19]) p.line(0, y + 2, 7, y, 0x5a86a0); sword(p, 5, 21, 25, 4, 3.4); },
  bash(p) { for (const [x, y, x1, y1] of [[17, 4, 24, 1], [19, 10, 25, 9], [19, 16, 25, 18], [16, 21, 21, 25]]) { p.bar(x, y, x1, y1, 1.8, T.gold); } shieldAt(p, 10, 11, 8); },
  riposte(p) { sword(p, 24, 24, 5, 4, 2.6, T.iron); sword(p, 2, 24, 21, 3, 3.4); for (let i = 0; i < 8; i++) p.line(13 + Math.cos(i * 0.785) * 2, 13 + Math.sin(i * 0.785) * 2, 13 + Math.cos(i * 0.785) * (i % 2 ? 5 : 8), 13 + Math.sin(i * 0.785) * (i % 2 ? 5 : 8), i % 2 ? 0xffd060 : W0); p.ball(13, 13, 2, T.fire); },
  whirl(p) { for (let i = 0; i < 3; i++) p.slash(13, 13, 12, i * 120 - 30, i * 120 + 84, 4.6, T.blue, 0.78); p.ball(13, 12, 2.6, T.leather); sword(p, 13, 14, 24, 7, 2.6); },
  leap(p) { for (const [x, d] of [[5, -1], [21, 1]] as const) p.poly([[x - 5, 25], [x - 4, 15], [x + d * -3, 11], [x + 4, 16], [x + 5, 25]], T.stone, 0.42); p.fill(10, 14, 16, 25, () => 0x0d0c10); p.bar(24, 1, 13, 9, 2.2, T.wood); p.poly([[9, 1], [15, 4], [18, 10], [17, 16], [12, 21], [7, 15], [6, 8]], T.steel, 0.36); p.bar(8, 16, 12, 21, 1.4, T.linen); for (const [x, y] of [[3, 9], [21, 9], [23, 13]] as const) p.ball(x, y, 1.2, T.stone); },
  wave(p) { p.crack(4, 22, 9, 5, 1); for (let i = 0; i < 5; i++) { const x = 3 + i * 4.6, h = 5 + i * 3.2; p.poly([[x - 2, 23 - i * 0.6], [x + 2.2, 23 - i * 0.6 - h], [x + 3.4, 23 - i * 0.6]], T.earth, 0.36); } dustAt(p, 20, 24, 6, 12, T.earth, 2); },
  sweep(p) { p.slash(13, 20, 18, 178, 362, 7, T.steel, 0.74); p.slash(13, 20, 11, 190, 350, 2.4, T.red, 0.7); p.bar(5, 24, 14, 17, 2, T.wood); dustAt(p, 13, 25, 5, 20, T.earth, 5); },
  warcry(p) { p.ball(8, 12, 6, T.iron); p.fill(2, 10, 13, 12, (x, y) => (x > 6 && y < 12 ? 0x0d0a0a : -1)); p.poly([[8, 13], [14, 12], [13, 19], [7, 18]], T.leather); p.ball(12, 15.6, 2, [0x2c0c0c, 0x2c0c0c]); p.bar(7, 6, 1, 2, 1.8, T.red); for (let i = 0; i < 3; i++) p.slash(8, 15, 9 + i * 4.4, -46, 46, 1.6 + i * 0.4, T.red); },
  pierce(p) { p.ball(17, 9, 4.6, T.bone); p.fill(14, 6, 21, 11, (x, y) => ((x === 15 || x === 19) && y === 8 ? 0x140e0c : -1)); spear(p, 1, 25, 25, 1, 9); for (const [x, y] of [[22, 9], [23, 12], [20, 14], [13, 3]]) p.ball(x, y, 1.2, T.blood); },
  hurl(p) { for (const [a, b] of [[4, 17], [9, 23]]) spear(p, a - 3, b, a + 9, b - 11, 5); p.line(1, 12, 9, 5, 0x76884a); p.line(4, 14, 12, 7, 0x505f34); spear(p, 7, 15, 25, 2, 8); },
  vault(p) { p.bar(3, 23, 1, 17, 2.4, T.leather); p.slash(17, 28, 20, 196, 268, 2.6, T.green, 1); dustAt(p, 19, 24, 5, 9, T.earth, 3); for (const y of [4, 10, 16]) spear(p, 6, 13, 25, y, 6); },
  flurry(p) { for (const [y, x] of [[4, 21], [9, 25], [14, 22], [19, 25], [23, 20]]) { p.line(0, y, x - 9, y, 0x505f34); spear(p, 3, y, x, y, 6); } },
  crush(p) { p.crack(13, 22, 13, 8, 7); p.fill(4, 19, 22, 24, (x, y) => { const d = Math.hypot((x - 13) / 9, (y - 21.5) / 2.6); return d > 1 ? -1 : d > 0.75 ? 0x574532 : 0x16100d; }); p.bar(23, 2, 14, 11, 2.2, T.wood); p.poly([[5, 11], [14, 5], [20, 14], [11, 20]], T.iron, 0.4); p.line(6, 11, 12, 19, 0xc8c4bc); for (const [x, y] of [[3, 15], [22, 17], [2, 19], [24, 13]]) p.poly([[x - 1.4, y], [x, y - 2.4], [x + 1.6, y]], T.stone); },
  toll(p) { for (const r of [12, 8]) p.fill(0, 14, 25, 25, (x, y) => { const d = Math.hypot(x - 13, (y - 20) * 2.2); return Math.abs(d - r) < 1.1 ? tone(T.earth, 0.2 + (y - 14) * 0.05, x, y) : -1; }); bell(p, 13, 3, 14); p.line(3, 6, 5, 9, 0xe8c080); p.line(23, 6, 21, 9, 0xe8c080); p.line(1, 11, 4, 12, 0xb08448); p.line(25, 11, 22, 12, 0xb08448); },
  break(p) { bone(p, 2, 8, 11, 12); bone(p, 15, 14, 24, 18); for (const [x, y, u, v] of [[13, 3, 13, 9], [18, 5, 15, 10], [8, 21, 11, 16], [14, 23, 13, 17], [6, 3, 10, 9]]) p.line(x, y, u, v, 0xffe9a0); p.ball(13, 13, 2.4, T.fire); for (const [x, y] of [[8, 5], [19, 9], [6, 16], [17, 22]]) p.set(x, y, PALE); },
  tremor(p) { p.crack(12, 21, 13, 7, 11); for (const r of [12, 8]) p.slash(12, 22, r, 186, 354, 1.8, T.earth, 0.42); p.poly([[8, 1], [15, 1], [15, 13], [22, 17], [22, 20], [8, 20]], T.leather, 0.42); p.bar(8, 20, 22, 20, 1.8, T.iron); p.bar(8, 6, 15, 6, 1.6, T.iron); for (const [x, y] of [[3, 12], [24, 11], [2, 17], [20, 7]]) p.poly([[x - 1.2, y + 1], [x, y - 1.4], [x + 1.4, y + 1]], T.stone); },
  volley(p) { for (const [x, y] of [[1, 9], [6, 3], [13, 1], [20, 3], [25, 9]]) arrow(p, 13 + (x - 13) * 0.25, 22 + (y - 22) * 0.2, x, y); p.slash(13, 12, 12, 24, 156, 2.6, T.wood, 0.95); p.line(2, 17, 13, 24, PALE); p.line(24, 17, 13, 24, PALE); },
  longshot(p) { for (const [x, y, r] of [[8, 18, 6], [14, 12, 4.4]]) p.fill(x - r, y - r, x + r, y + r, (X, Y) => { const u = (X - x) * 0.707 - (Y - y) * 0.707, v = (X - x) * 0.707 + (Y - y) * 0.707, d = Math.hypot(u * 2.6, v); return Math.abs(d - r) < 0.8 ? 0x94bcd0 : -1; }); arrow(p, 2, 24, 25, 1, 6, T.red); },
  rain(p) { p.fill(1, 18, 25, 25, (x, y) => { const d = Math.hypot((x - 13) / 12, (y - 21.5) / 3.6); return d < 1 && d > 0.82 ? 0x505f34 : d <= 0.82 ? 0x1c1f12 : -1; }); for (const [x, y] of [[5, 21], [12, 23], [19, 20], [9, 14], [16, 12], [23, 15]]) arrow(p, x + 4, y - 11, x, y, 2.6); },
  snare(p) { p.fill(1, 10, 25, 25, (x, y) => { const d = Math.hypot((x - 13) / 11, (y - 18) / 6); return d < 1.05 && d > 0.76 ? tone(T.iron, 0.2 + (y - 10) * 0.04, x, y) : -1; }); for (let i = 0; i < 6; i++) { const x = 4 + i * 3.6, b = 18 - Math.sqrt(Math.max(0, 1 - ((x - 13) / 11) ** 2)) * 6, f = 18 + Math.sqrt(Math.max(0, 1 - ((x - 13) / 11) ** 2)) * 6; p.poly([[x - 1.4, b + 1], [x, b - 6], [x + 1.4, b + 1]], T.steel, 0.3); p.poly([[x - 1.4, f], [x, f - 6], [x + 1.4, f]], T.steel, 0.3); } p.ball(13, 18, 2.4, T.leather); p.ball(2, 18, 1.8, T.leather); p.ball(24, 18, 1.8, T.leather); },
  orbit(p) { p.fill(0, 0, 25, 25, (x, y) => { const d = Math.hypot(x - 13, (y - 15) * 1.7), a = Math.atan2((y - 15) * 1.7, x - 13); return Math.abs(d - 10.4) < 0.9 && ((a + 6.283) * 1.1) % 2.1 > 0.7 ? 0xa87830 : -1; }); p.bar(13, 24, 13, 14, 4.6, T.ink, 3); p.ball(13, 11, 2.6, T.ink); lamp(p, 4, 13); lamp(p, 22, 13); lamp(p, 13, 22); },
  sending(p) { for (const [x, y, k] of [[21, 6, 1], [12, 5, 0], [22, 15, 2], [13, 13, 3], [5, 21, 4]]) { p.line(x - 7, y + 6, x - 1, y + 1, 0x6c4a20); p.line(x - 4, y + 4, x - 1, y + 1, 0xe0b050); p.ball(x, y, 1.8, T.fire); p.flame(x + 0.3, y, 5, 3, k); } },
  knell(p) { p.fill(1, 17, 25, 25, (x, y) => { const d = Math.hypot((x - 13) / 12, (y - 21) / 4); return d < 1 && d > 0.8 ? 0x685490 : -1; }); p.bar(5, 23, 7, 3, 2.2, T.wood); p.bar(21, 23, 19, 3, 2.2, T.wood); p.bar(4, 3, 22, 3, 2.4, T.wood); bell(p, 13, 6, 11, T.bronze, 0.1); for (const x of [2, 24]) p.flame(x, 23, 5, 3, x); },
  rope(p) { for (const [x, y, u, v] of [[1, 25, 8, 17]]) p.bar(x, y, u, v, 2.4, T.leather); p.fill(4, 1, 25, 21, (x, y) => { const u = (x - 15) / 9.4, w = (y - 10.6) / 7.6, d = Math.hypot(u, w), a = Math.atan2(w, u); return d < 1.08 && d > 0.76 ? (Math.floor(a * 6 + d * 9) & 1 ? 0xd6bd8c : 0x86623c) : -1; }); p.ball(8.6, 16.4, 2.8, T.wood); for (const x of [12, 15, 18]) p.bar(x, 6, x, 15, 2, T.bone); p.bar(11, 10, 19, 10, 1.8, T.wood); },
  oil(p) { p.fill(0, 17, 25, 25, (x, y) => { const d = Math.hypot((x - 14) / 12, (y - 22) / 3.4) + (noise(x >> 1, y, 3) - 0.5) * 0.22; return d > 1 ? -1 : d < 0.4 && x > 10 && y < 22 ? 0x5a5680 : (x + y) % 7 === 0 ? 0x6a5a3a : 0x120f10; }); p.bar(13, 13, 20, 21, 3, T.ink, 4); p.ball(8, 9, 6.6, T.leather); p.bar(12, 12, 15, 15, 4, T.wood); p.fill(3, 5, 12, 8, (x, y) => (Math.abs(y - 6.5 - (x - 8) * 0.2) < 1 ? 0xd6bd8c : -1)); },
  torch(p) { p.flame(13, 23, 21, 15, 1); p.flame(6, 24, 12, 8, 2); p.flame(20, 24, 13, 8, 4); p.ball(13, 19, 4.6, T.leather); p.bar(11, 14, 15, 14, 2.2, T.linen); },
  firewalk(p) { p.crack(4, 23, 6, 4, 2); for (let i = 0; i < 6; i++) { const k = i / 5; p.flame(3 + i * 4.3, 24 - i * 3, 7 + k * 9, 5 + k * 3.4, i * 2); } p.bar(20, 25, 25, 20, 1.8, T.ink); },
  keg(p) { p.fill(5, 8, 21, 25, (x, y) => { const k = (y - 8) / 16, w = 6.6 + Math.sin(k * 3.14) * 1.8, u = (x - 13) / w; if (Math.abs(u) > 1 || k > 1) return -1; if (Math.abs(k - 0.2) < 0.06 || Math.abs(k - 0.78) < 0.06) return tone(T.iron, 0.35 + u * 0.4, x, y); return (x - 13) % 4 === 0 ? 0x3e2b1c : tone(T.wood, 0.38 + u * 0.4, x, y); }); p.poly([[10, 13], [16, 13], [13, 19]], T.red, 0.3); p.bar(13, 8, 17, 3, 1.4, T.linen); p.flame(18, 4, 5, 4, 1); for (const [x, y] of [[22, 2], [15, 0], [23, 6]]) p.set(x, y, 0xffd060); },
  smoke(p) { p.bar(9, 24, 17, 24, 3, T.iron); p.fill(7, 18, 19, 24, (x, y) => (Math.abs(x - 13) < 6 - (y - 18) * 0.3 ? tone(T.iron, 0.3 + (x - 7) * 0.05, x, y) : -1)); for (const [x, y, r] of [[13, 15, 4.4], [8, 11, 4.4], [18, 10, 4.8], [12, 6, 5], [20, 4, 3.4], [5, 5, 3.4]]) p.ball(x, y, r, T.ash); p.bar(10, 18, 7, 14, 1.4, T.green); p.bar(16, 18, 19, 14, 1.4, T.green); for (const [x, y] of [[10, 17], [16, 17], [13, 18]]) p.set(x, y, 0xf5922e); },
  smite(p) { p.fill(3, 18, 23, 25, (x, y) => { const d = Math.hypot((x - 13) / 10, (y - 21.5) / 3.4); return d > 1 ? -1 : d > 0.78 ? 0xb08434 : d < 0.35 ? 0xffeeb0 : -1; }); p.poly([[10.4, 0], [15.6, 0], [15.6, 13], [13, 22], [10.4, 13]], T.holy, 0.22); p.line(13, 0, 13, 19, 0xffffff); p.bar(6, 6, 20, 6, 2.2, T.holy); for (const [x, y] of [[4, 14], [22, 13], [7, 17], [20, 17]]) p.line(x, y, x, y + 2, 0xf0c860); },
  aegis(p) { p.fill(2, 1, 24, 25, (x, y) => { const u = (x - 13) / 10, v = y < 12 ? (y - 12) / 10 : (y - 12) / 12.4, d = Math.hypot(u, v); if (d > 1) return -1; if (d > 0.84) return tone(T.holy, 0.2 + (u + v) * 0.3 + 0.2, x, y); return (x + y * 2) % 9 === 0 || (x - y * 2) % 9 === 0 ? 0x7a5c28 : -1; }); p.bar(13, 23, 13, 14, 5, T.linen, 3.4); p.ball(13, 10, 3, T.linen); p.bar(10, 16, 13, 13.6, 1.8, T.bone); p.bar(16, 16, 13, 13.6, 1.8, T.bone); },
  nova(p) { for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + 0.3, x = 13 + Math.cos(a) * 10.4, y = 15 + Math.sin(a) * 7.4; p.line(13 + Math.cos(a) * 4.6, 15 + Math.sin(a) * 3.2, 13 + Math.cos(a) * 7, 15 + Math.sin(a) * 5, 0x65481c); p.ball(x, y, 1.6, T.holy); p.flame(x, y, 4.4, 2.8, i, T.holy); } p.bar(13, 12, 13, 19, 2, T.gold); p.bar(10.6, 14, 15.4, 14, 1.8, T.gold); },
  hammers(p) { for (const [x, y] of [[7, 1], [18, 5]]) for (const o of [-3, 0, 3]) p.line(x + o, 0, x + o, y + 2, 0x65481c); bell(p, 7, 1, 10, T.holy, -0.06); bell(p, 18, 9, 11, T.holy, 0.1); p.crack(17, 23, 7, 6, 4); },
  warden(p) { p.poly([[2, 25], [2, 14], [5, 11], [9, 11], [11, 14], [11, 25]], T.stone, 0.44); p.line(6, 14, 6, 20, 0x3f3c38); p.line(4, 16, 9, 16, 0x3f3c38); p.poly([[11, 25], [11, 11], [15, 6], [20, 11], [22, 25]], T.blue, 0.46); p.ball(15.4, 7, 3.4, T.blue); p.fill(13, 6, 19, 8, (x, y) => (y === 7 && (x === 14 || x === 17) ? 0xffffff : -1)); p.bar(22, 24, 23, 2, 1.6, T.wood); p.poly([[21, 6], [23, 0], [25, 6]], T.steel); },
  raise(p) { p.fill(0, 19, 25, 25, (x, y) => (y > 20 + noise(x >> 1, 0, 4) * 2.4 ? tone(T.earth, 0.5 + (y - 20) * 0.09, x, y) : -1)); hand(p, 12, 12, T.bone); for (const [x, y] of [[4, 18], [21, 18], [3, 13], [23, 14]]) p.poly([[x - 1.4, y + 1], [x, y - 1.6], [x + 1.6, y + 1]], T.earth); p.flame(20, 21, 5, 3, 1, T.taint); },
  lance(p) { for (const [x, y, u, v] of [[1, 20, 8, 16], [6, 25, 10, 18]]) p.line(x, y, u, v, 0x8c2220); p.poly([[3, 23], [8, 14], [25, 1], [13, 19]], T.blood, 0.34); p.line(9, 15, 24, 2, 0xf6b0a0); for (const [x, y, r] of [[4, 24, 1.6], [16, 21, 1.4], [20, 14, 1.2], [6, 9, 1.4], [12, 6, 1]]) p.ball(x, y, r, T.blood); },
  mire(p) { p.fill(0, 11, 25, 25, (x, y) => { const d = Math.hypot((x - 13) / 12.6, (y - 18.6) / 6.4) + (noise(x >> 1, y >> 1, 3) - 0.5) * 0.16; return d > 1 ? -1 : d > 0.86 ? 0x74903a : tone(T.taint, 0.66 + noise(x >> 2, y, 8) * 0.3, x, y); }); for (const [x, y, r] of [[7, 17, 2.4], [17, 20, 2], [19, 14, 1.6], [12, 14, 1.4]]) p.ball(x, y, r, T.taint); for (const [x, s] of [[9, 0], [15, 2], [20, 4]]) for (let i = 0; i < 9; i++) p.set(x + Math.sin(i * 0.8 + s) * 1.8, 11 - i, i % 3 ? 0x74903a : 0xb0c858); p.bar(12, 21, 14, 17, 1.8, T.bone); },
  bones(p) { for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 - 1.57, c = Math.cos(a), s = Math.sin(a); p.poly([[13 + c * 4 - s * 1.8, 13 + s * 4 + c * 1.8], [13 + c * 12.6, 13 + s * 12.6], [13 + c * 4 + s * 1.8, 13 + s * 4 - c * 1.8]], T.bone, 0.32); } p.ball(13, 13, 3, T.blood); },
  shadow(p) { p.poly([[2, 24], [4, 12], [7, 9], [10, 12], [12, 24]], T.violet, 0.75); p.ball(7, 8, 2.8, T.violet); p.tint(0x101014, 0.42); p.slash(12, 22, 12, 215, 325, 2, T.violet, 0.9); p.poly([[14, 24], [15, 12], [19, 8], [23, 12], [24, 24], [20, 21], [18, 25]], T.ink, 0.36); p.ball(19, 8, 3.2, T.ink); p.set(18, 8, 0xd4c2ec); p.set(20, 8, 0xd4c2ec); },
  corpseburst(p) { for (let i = 0; i < 11; i++) { const a = i * 0.571, r = 8 + noise(i, 2) * 5; p.line(13 + Math.cos(a) * 4, 14 + Math.sin(a) * 4, 13 + Math.cos(a) * r, 14 + Math.sin(a) * r * 0.9, i % 2 ? 0x8c2220 : 0xc43a30); p.ball(13 + Math.cos(a) * r, 14 + Math.sin(a) * r * 0.9, 1.2, T.blood); } p.ball(13, 14, 5, T.blood); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { p.bar(13 + s * 2, 11 + i * 3, 13 + s * 8, 7 + i * 4, 1.6, T.bone, 1.2); } skull(p, 13, 5, 3.4); },
  shroud(p) { for (let i = 0; i < 6; i++) { const x = 3 + i * 4; for (let q = 0; q < 12; q++) p.set(x + Math.sin(q * 0.6 + i * 2) * 2, 24 - q * 2, q % 2 ? 0x42582a : 0x74903a); } p.poly([[4, 25], [6, 11], [13, 3], [20, 11], [22, 25], [18, 22], [15, 25], [11, 22], [8, 25]], T.green, 0.62); p.ball(13, 10, 4, [0x181f12, 0x0c100a]); p.set(11, 10, 0xeaf2a0); p.set(15, 10, 0xeaf2a0); },
};

const cache = new Map<string, string>();
const once = (k: string, f: () => string): string => { let u = cache.get(k); if (!u) cache.set(k, (u = f())); return u; };
export const skillIcon = (id: string, fam?: string): string => once(`s:${id}`, () => {
  const n = SKILL_SIZE, art = new Pix(n), back = new Pix(n), f = FIELD[fam ?? FAM[id] ?? 'sword'];
  back.fill(0, 0, n, n, (x, y) => { const d = Math.hypot(x - n / 2, y - n / 2 + 1) / (n * 0.62) + (noise(x, y, 9) - 0.5) * 0.14; return f[d < 0.42 ? 0 : d < 0.86 ? 1 : 2]; });
  (SKILL[id] ?? ((p) => p.ball(13, 13, 6, T.iron)))(art); art.outline(); return back.over(art).url();
});
const FAM: Record<string, string> = {};
/** 技の系統を教える（起動時に一度。技の表は規則の側にあるので、絵の側に写しを持たない）。 */
export function skillFamilies(list: Record<string, { fam: string }>): void { for (const id in list) FAM[id] = list[id].fam; }

// ───── 装備

/** 武器：実際に持つ立体を、斜めに立てて焼く。 */
function weaponPix(id: string, size: number): Pix {
  const A = ARMS[id], two = id.startsWith('sword'), bow = /^(bow|murder|starfall)/.test(id), d: V3 = [0.68, 0, 0.73], e: V3 = [0.73, 0, -0.68];
  for (let r = 1.35; ; r *= 0.93) {
    const m = new Model(r, ARM_MATS, 34, 64), o: V3 = bow ? [0, 0, 22] : [-6, 0, 14 + A.back * 0.73]; arm(m, id, Part.ItemR, o, d, e);
    if (bow) { const [p, q] = stringOf(id, o, d, e); m.cap(Part.ItemL, p, q, Math.max(0.5, 0.62 / r), 6, true); }
    if (two) shield(m, +id[5], Part.ItemL, [6, 4, 14], [0, 1, 0], 9);
    const b = shadeFigure(m, 0), im = new ImageData(b.width, b.height); paintFigure(b, im, ARM_MATS);
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) if (im.data[(x + y * im.width) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (Math.max(w, h) > size && r > 0.55) continue;
    return new Pix(size).stamp(im, Math.round((size - w) / 2) - x0, Math.round((size - h) / 2) - y0);
  }
}
const METAL: readonly Tones[] = [T.leather, T.iron, T.steel, T.gold];
const FABRIC: readonly Tones[] = [T.cloth, T.green, T.violet, T.linen];
/** 防具と飾り。等級（0..3）で、材だけでなく形も変わる。 */
const WEAR: Record<string, (p: Pix, g: number) => void> = {
  helm(p, g) {
    const t = METAL[g];
    if (g === 0) { p.ball(14, 13, 8, t); p.fill(5, 13, 23, 25, (x, y) => { const u = Math.abs(x - 14); return u < 8.4 - (y - 13) * 0.2 && u > 3.6 ? tone(t, 0.4 + (x - 14) * 0.05, x, y) : -1; }); p.bar(6, 13, 22, 13, 2, T.wood); return; }
    if (g === 1) { p.ball(14, 12, 9, t, 8.4); p.fill(1, 14, 27, 19, (x, y) => { const d = Math.hypot((x - 14) / 13, (y - 15) / 3.4); return d < 1 ? tone(t, 0.25 + (y - 13) * 0.13, x, y) : -1; }); p.bar(14, 4, 14, 14, 1.8, T.steel); return; }
    if (g === 2) { p.poly([[5, 9], [10, 3], [18, 3], [23, 9], [23, 22], [14, 26], [5, 22]], t, 0.4); p.fill(6, 11, 22, 13, () => 0x0d0c10); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) p.set(14 + s * (2 + i * 1.6), 18 + (i % 2) * 2, 0x14161c); p.bar(14, 3, 14, 25, 1.6, T.iron); p.poly([[14, 3], [18, -1], [25, 5], [22, 8]], T.red, 0.4); return; }
    p.poly([[4, 8], [9, 3], [19, 3], [24, 8], [24, 24], [4, 24]], T.steel, 0.4); p.fill(5, 11, 23, 12, () => 0x0d0c10); p.bar(14, 4, 14, 24, 2.2, T.gold); p.bar(5, 9, 23, 9, 1.8, T.gold); p.bar(5, 14, 23, 14, 1.8, T.gold); for (let i = 0; i < 5; i++) p.poly([[4 + i * 4.4, 4], [6 + i * 4.4, -1], [8 + i * 4.4, 4]], T.gold, 0.3);
  },
  hood(p, g) {
    if (g === 2) { // ウィンプル：頭と喉を包む白い布。額の帯から、薄い垂れ布が肩へ落ちる。
      p.poly([[3, 26], [4, 11], [9, 4], [19, 4], [24, 11], [25, 26]], T.cloth, 0.5); p.ball(14, 14, 7.6, T.linen, 9); p.poly([[6, 17], [22, 17], [21, 26], [14, 28], [7, 26]], T.linen, 0.4);
      p.fill(9, 9, 19, 20, (x, y) => (Math.hypot((x - 14) / 4.2, (y - 14) / 5.2) < 1 ? 0x100d10 : -1)); p.bar(7, 9, 21, 9, 2, T.linen); for (const x of [10, 14, 18]) p.line(x, 21, x + (x - 14) * 0.3, 26, T.linen[3]); p.ball(19, 21, 1.2, T.gold); return;
    }
    if (g === 3) { // ミトラ：前後に尖った二枚の板。金の帯が額と中央を走り、後ろから二本の房が下がる。
      for (const x of [9, 19]) p.bar(x, 20, x + (x - 14) * 0.3, 27, 3, T.red); p.poly([[8, 17], [7, 8], [17, 0], [23, 9], [21, 17]], T.cloth, 0.56); p.poly([[5, 21], [5, 11], [12, 0], [21, 11], [22, 21]], T.linen, 0.38);
      p.bar(5.6, 20, 21.6, 20, 3.6, T.gold); p.bar(12.4, 3, 13, 18, 2.6, T.gold); for (const x of [7.6, 13.4, 19]) p.ball(x, 20, 1.2, T.red); for (const x of [8.6, 17.4]) p.ball(x, 13, 1.7, T.gold); return;
    }
    const t = FABRIC[g]; p.poly(g === 0 ? [[6, 25], [5, 12], [12, 4], [18, 5], [23, 13], [22, 25]] : [[3, 25], [6, 11], [15, 1], [21, 9], [25, 25]], t, 0.44);
    p.fill(8, 9, 20, 24, (x, y) => (Math.hypot((x - 14) / 5.2, (y - 17) / 7) < 1 ? 0x100d10 : -1)); if (g === 1) p.bar(6, 24, 22, 24, 2.4, T.leather); 
  },
  mail(p, g) {
    const body: [number, number][] = [[8, 4], [20, 4], [21, 14], [19, 25], [9, 25], [7, 14]];
    if (g === 0) { p.poly([[3, 6], [10, 3], [18, 3], [25, 6], [25, 15], [21, 14], [21, 25], [7, 25], [7, 14], [3, 15]], T.iron, 0.4); for (let y = 4; y < 25; y++) for (let x = 3; x < 26; x++) if (p.get(x, y) >= 0 && (x + (y >> 1)) % 3 === 0 && y & 1) p.set(x, y, 0x1b1b1f); p.fill(11, 2, 17, 6, (x, y) => (Math.abs(x - 14) < 4 - (y - 2) ? 0x100d10 : -1)); return; }
    const t = g === 1 ? T.iron : T.steel; for (const s of [-1, 1]) p.ball(14 + s * 8.4, 8, g > 1 ? 5.4 : 4, t, g > 1 ? 5 : 3.6); p.poly(body, t, 0.42); p.bar(14, 5, 14, 17, 1.6, g === 3 ? T.gold : T.steel); for (const y of [18, 21]) p.line(8, y, 20, y, 0x30343c); p.fill(11, 3, 17, 5, () => 0x100d10);
    if (g === 1) { p.bar(9, 5, 19, 16, 1.6, T.leather); } if (g === 2) { p.poly([[10, 10], [18, 10], [18, 16], [14, 21], [10, 16]], T.red, 0.36); } if (g === 3) { p.poly([[14, 7], [16, 11], [20, 12], [16, 14], [14, 19], [12, 14], [8, 12], [12, 11]], T.gold, 0.3); for (const s of [-1, 1]) p.slash(14 + s * 8.4, 8, 5.4, 180, 360, 1.8, T.gold); p.bar(8, 24, 20, 24, 1.8, T.gold); }
  },
  leather(p, g) {
    if (g === 1) { // ギャンベゾン：綿を詰めて縦に刺した、襟の高い布鎧。
      p.poly([[2, 8], [9, 3], [19, 3], [26, 8], [25, 18], [21, 17], [22, 27], [6, 27], [7, 17], [3, 18]], T.linen, 0.44); for (let x = 5; x < 25; x += 3) for (let y = 4; y < 27; y++) if (p.get(x, y) >= 0) p.set(x, y, T.linen[y % 3 ? 2 : 4]);
      p.bar(10, 3, 18, 3, 3, T.cloth); for (let y = 7; y < 26; y += 4) p.bar(12, y, 16, y, 1.5, T.leather); return;
    }
    if (g === 3) { // キュイラス：煮固めた革を、胸と腹の形に打ち出した胴。肩と脇は革紐で締める。
      for (const s of [-1, 1]) { p.bar(14 + s * 8, 3, 14 + s * 6, 9, 3, T.leather); for (let i = 0; i < 3; i++) p.bar(14 + s * 8, 13 + i * 4, 14 + s * 11, 14 + i * 4, 1.6, T.leather); }
      p.poly([[5, 8], [10, 7], [14, 10], [18, 7], [23, 8], [23, 15], [20, 21], [8, 21], [5, 15]], T.ink, 0.3); for (const s of [-1, 1]) { p.ball(14 + s * 4, 12.6, 3.9, T.ink, 3); p.line(14 + s * 7, 9, 14 + s * 8, 14, 0x6a6680); } p.line(14, 11, 14, 20, 0x0d0c11); p.line(10, 17, 18, 17, 0x15141b);
      for (let i = 0; i < 5; i++) p.poly([[6 + i * 3.4, 21], [9 + i * 3.4, 21], [9 + i * 3.4, 27], [6 + i * 3.4, 27]], i % 2 ? T.leather : T.wood, 0.42); p.bar(7, 21, 21, 21, 2, T.bronze); return;
    }
    const t = T.leather; p.poly([[3, 7], [10, 3], [18, 3], [25, 7], [24, 15], [20, 13], [21, 25], [7, 25], [8, 13], [4, 15]], t, 0.46); p.line(14, 4, 14, 24, 0x1a120d); p.bar(7, 18, 21, 18, 2, T.wood); p.ball(14, 18, 1.4, T.bronze);
    if (g === 2) for (let y = 6; y < 25; y += 3) for (let x = 9; x < 21; x += 3) if (x !== 14) p.set(x, y, 0xe8c080);
  },
  robe(p, g) {
    const t = [T.cloth, T.green, T.violet, T.linen][g]; p.poly([[2, 12], [9, 3], [19, 3], [26, 12], [23, 17], [20, 12], [23, 27], [5, 27], [8, 12], [5, 17]], t, 0.42); p.line(11, 12, 9, 26, t[3]); p.line(17, 13, 19, 26, t[3]); p.fill(11, 2, 17, 6, (x, y) => (Math.abs(x - 14) < 4 - (y - 2) ? 0x100d10 : -1)); p.bar(8, 14, 20, 14, 1.8, g === 0 ? T.leather : T.wood);
    if (g === 1) p.bar(14, 6, 14, 20, 1.6, T.linen); if (g === 2) { p.bar(6, 25, 22, 25, 2, T.gold); p.line(14, 5, 14, 24, 0xe0b050); } if (g === 3) { for (const s of [-1, 1]) p.bar(14 + s * 3, 4, 14 + s * 3, 25, 2.6, T.red); p.set(11, 22, 0xffe9a0); p.set(17, 22, 0xffe9a0); p.bar(6, 26, 22, 26, 1.6, T.gold); }
  },
  gauntlets(p, g) {
    if (g === 1) { // チェインミトン：指を分けない袋の形に編んだ鎖。掌は革。
      for (const [x, y, s] of [[9, 12, -1], [19, 15, 1]] as const) { p.poly([[x - 5, y + 12], [x - 4, y - 4], [x - 2, y - 9], [x + 2, y - 9], [x + 4, y - 4], [x + 5, y + 12]], T.iron, 0.4); p.bar(x + s * 3.6, y, x + s * 6.4, y - 5, 3, T.iron); p.bar(x - 4.4, y + 6, x + 4.4, y + 6, 1.8, T.leather); }
      for (let y = 1; y < 28; y++) for (let x = 1; x < 28; x++) { const c = p.get(x, y); if (c >= 0 && !T.leather.includes(c as never) && y & 1 && (x + (y >> 1)) % 2 === 0) p.set(x, y, 0x1b1b1f); } return;
    }
    const t = METAL[g]; for (const [x, y, s] of [[10, 13, -1], [19, 15, 1]] as const) { p.poly([[x - 5, y + 11], [x - 3.4, y + 1], [x + 3.4, y + 1], [x + 5, y + 11]], t, 0.42); p.ball(x, y - 1, 4, g ? T.iron : t); for (let i = 0; i < 4; i++) p.bar(x - 3 + i * 2, y - 2, x - 3.4 + i * 2.2, y - 8 + Math.abs(i - 1.5), 1.8, t); p.bar(x + s * 4, y, x + s * 6, y - 4, 1.8, t); if (g >= 2) for (const q of [4, 7, 10]) p.line(x - 4, y + q, x + 4, y + q, 0x30343c); if (g === 3) p.ball(x, y - 1, 1.6, T.red); }
  },
  boots(p, g) {
    const t = METAL[g]; for (const [x, y] of [[8, 1], [16, 4]] as const) { p.poly([[x - 3, y + 1], [x + 4, y + 1], [x + 4, y + 13], [x + 10, y + 17], [x + 10, y + 21], [x - 3, y + 21]], t, 0.42); p.bar(x - 3, y + 21, x + 10, y + 21, 1.8, T.ink); if (g === 0) p.bar(x - 3, y + 3, x + 4, y + 3, 2.4, T.cloth); if (g === 1) for (let i = 0; i < 3; i++) p.bar(x - 2, y + 5 + i * 4, x + 3, y + 5 + i * 4, 1.4, T.bronze); if (g >= 2) { p.ball(x + 0.5, y + 6, 3, t); for (let i = 0; i < 3; i++) p.line(x + 4 + i * 2, y + 14 + i, x + 3 + i * 2, y + 19, 0x30343c); } if (g === 3) { p.poly([[x - 3, y], [x + 5, y], [x + 1, y - 3]], T.gold); } }
  },
  ring(p, g) {
    const t = [T.iron, T.bronze, T.steel, T.gold][g]; p.fill(2, 6, 26, 28, (x, y) => { const d = Math.hypot(x - 14, (y - 17) * 1.05); return d < 9.4 && d > 6 ? tone(t, 0.3 + ((x - 14) + (y - 17)) * 0.028 + Math.abs(d - 7.7) * 0.12, x, y) : -1; });
    if (g === 0) p.poly([[10, 6], [18, 6], [17, 11], [11, 11]], T.iron, 0.4); else if (g === 1) { p.ball(14, 7, 3.6, T.green); p.bar(10, 9, 18, 9, 1.6, T.bronze); } else if (g === 2) { p.poly([[10, 6], [14, 1], [18, 6], [14, 11]], T.blue, 0.3); } else { p.ball(14, 6.6, 4.4, T.red); for (const a of [-140, -90, -40]) p.set(14 + Math.cos((a * Math.PI) / 180) * 5.4, 7 + Math.sin((a * Math.PI) / 180) * 5.4, 0xffe9a0); p.bar(9, 10, 19, 10, 1.6, T.gold); }
  },
  charm(p, g) {
    for (let i = 0; i <= 40; i++) { const k = i / 40, t = g > 1 ? T.steel : T.leather; p.set(4 + k * 20, 1 + Math.sin(k * 3.1416) * 9, t[i % 3 ? 1 : 3]); p.set(4 + k * 20, 2 + Math.sin(k * 3.1416) * 9, t[2]); } if (g === 0) { skull(p, 14, 17, 4.6); } else if (g === 1) { p.poly([[9, 13], [19, 13], [20, 24], [14, 27], [8, 24]], T.wood, 0.4); p.ball(14, 19, 2.6, [0x271a12, 0x3e2b1c]); p.set(14, 19, 0xe0b050); } else if (g === 2) { p.bar(14, 12, 14, 26, 3, T.steel); p.bar(9, 17, 19, 17, 3, T.steel); p.ball(14, 17, 1.8, T.blue); } else { p.fill(5, 9, 23, 27, (x, y) => { const d = Math.hypot(x - 14, y - 18); return d < 8.4 && d > 5.6 ? tone(T.gold, 0.3 + (x + y - 32) * 0.03, x, y) : -1; }); p.bar(14, 11, 14, 25, 1.8, T.gold); p.bar(7, 18, 21, 18, 1.8, T.gold); p.ball(14, 18, 2.4, T.fire); }
  },
};
export const gradeOf = (it: { level: number }): number => Math.min(3, Math.floor(it.level / 12));
export function itemPix(base: string, grade: number, unique?: string, size = ITEM_SIZE): Pix {
  if (unique && ARMS[unique]) return weaponPix(unique, size);
  const b = BASES[base]; if (b.fam) return weaponPix(`${b.fam}${grade}`, size);
  const p = new Pix(size); (unique ? NAMED[unique] : (q: Pix): void => WEAR[base](q, grade))(p);
  return p.outline();
}
export const itemArt = (it: Pick<Item, 'base' | 'level' | 'unique'>): string => once(`i:${it.base}:${gradeOf(it)}:${it.unique ?? ''}`, () => itemPix(it.base, gradeOf(it), it.unique).url());
export const uniqueArt = (id: string): string => itemArt({ base: UNIQUES[id].base, level: 36, unique: id });
export const baseIcon = (id: string): string => once(`i:${id}:2:`, () => itemPix(id, 2).url());

// ───── 素材と印（12〜14 画素で見る小さな絵）

const MISC: Record<string, [number, Draw]> = {
  wood: [14, (p) => { p.bar(1.5, 9.5, 10, 4, 4.4, T.wood); p.ball(11, 3.6, 2.1, T.bone); p.set(11, 4, 0x86623c); p.bar(3, 12, 11.4, 9.4, 3.4, T.wood); p.ball(11.6, 9.4, 1.6, T.bone); }],
  stone: [14, (p) => { p.poly([[1, 12], [2, 5], [6, 3], [9, 6], [9, 12]], T.stone, 0.4); p.poly([[7, 12], [8, 7], [11, 6], [13, 9], [13, 12]], T.stone, 0.5); }],
  iron: [14, (p) => { p.poly([[0.6, 12], [3, 7], [11, 7], [13, 12]], T.iron, 0.4); p.poly([[3, 7], [5, 3], [10, 3], [11.4, 7]], T.steel, 0.4); }],
  dust: [14, (p) => { p.poly([[7, 0], [10, 5], [9, 9], [7, 12], [4, 9], [4, 5]], T.violet, 0.34); p.poly([[2, 13], [1, 9], [3, 7], [5, 13]], T.violet, 0.5); p.poly([[9, 13], [11, 8], [13, 10], [12, 13]], T.violet, 0.5); }],
  flask: [22, (p) => { p.bar(11, 2, 11, 4, 4, T.wood); p.bar(11, 5, 11, 9, 4, T.blue); p.fill(3, 7, 19, 21, (x, y) => { const d = Math.hypot(x - 11, y - 14) / 7; return d > 1 ? -1 : d > 0.84 ? 0x94bcd0 : y < 11 ? 0x20323f : y === 11 ? 0xf08060 : tone(T.blood, 0.22 + (x - 6) * 0.04 + (y - 11) * 0.03, x, y); }); p.set(8, 11, 0xffffff); p.set(7, 12, 0xffffff); p.bar(7, 7, 15, 7, 1.4, T.leather); }],
  taint: [18, (p) => { p.ball(9, 9, 7, T.taint); p.fill(2, 2, 16, 16, (x, y) => (noise(x >> 1, y >> 1, 2) > 0.7 && Math.hypot(x - 9, y - 9) < 6.6 ? 0x22301a : -1)); p.ball(9, 9, 2.4, [0x0c100a, 0x0c100a]); p.set(8, 8, 0xeaf2a0); }],
  lock: [14, (p) => { p.slash(7, 6, 4, 180, 360, 1.8, T.iron); p.poly([[2, 6], [12, 6], [12, 13], [2, 13]], T.bronze, 0.4); p.fill(6, 8, 7, 11, () => 0x140e0c); }],
  attack: [18, (p) => sword(p, 3, 15, 16, 2, 2.8)],
};
export const miscIcon = (id: string): string => once(`m:${id}`, () => { const [n, f] = MISC[id] ?? MISC.mod, p = new Pix(n); f(p); return p.outline().url(); });
