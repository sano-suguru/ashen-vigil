// 技と一打の絵。一つの技に一つの絵を持たせ、光を消しても、名前を隠しても、何が起きたかを言えるようにする（設計書「描画」）。
// 色と形の決まり：斬＝青白い鋼の三日月と血／突＝白い芯の針と穂先／打＝土と石と黒いひび／火＝舌の形の炎と黒煙／聖＝象牙と金の、鐘・灯・硝子の形／穢＝病んだ緑と黒の、骨と触手。
import { GLOW, Sheet, dith, noise, rand, type P3 } from './cels';
import { bellModel, handModel, jawModel, ribModel } from '../art/stack/fxprops';

const G = GLOW;
export const STEEL = [0xf4f9ff, 0xc6d6ea, 0x8399b8, 0x4c5f80, 0x28334a] as const, BLOOD = [0xc23a34, 0x8c2220, 0x5a1516, 0x340c0e] as const, NEEDLE = [0xffffff, 0xffe0d4, 0xe86a56, 0xa62a2c, 0x54141a] as const;
export const EARTH = [0x9a8b74, 0x766852, 0x55493a, 0x382f26, 0x1e1914] as const, STONE = [0xb4ad9e, 0x858072, 0x5b554b, 0x38342e] as const, FIRE = [0xfff2be, 0xffce58, 0xfa922c, 0xd84e1c, 0x8c2612, 0x431410] as const, SMOKE = [0x6a635c, 0x4b4641, 0x33302d, 0x201e1c] as const;
export const HOLY = [0xfffae4, 0xffe6a0, 0xeec054, 0xb0802a, 0x664818] as const, ROT = [0xe2ee9c, 0xa4c050, 0x688630, 0x3a5024, 0x1a2414, 0x0c100a] as const, BONE = [0xe6dcc0, 0xbcb092, 0x857a5e, 0x4e4634] as const, WOOD = [0x9a7448, 0x6e4e30, 0x46301e, 0x281a10] as const;

export const RUST = [0xf0cdb0, 0xc07a5c, 0x7c3a30, 0x48201e, 0x281214] as const;

export interface Strike {
  /** コマ数と、一秒のコマ数。 */
  n: number; fps: number;
  /** 向きを何段に分けて焼くか（1 は向きによらない）。 */
  turn: number;
  /** 水平に届く長さ（r から決める）と、上へ届く高さ。 */
  reach(r: number): number; up: number; down?: number;
  ground?(s: Sheet, f: number, r: number, q: number): void;
  air?(s: Sheet, f: number, r: number, q: number): void;
  /** 奥行きの順：技の向きへどれだけ前の物として並べるか。 */
  ahead?: number;
  /** 揺らぎの種の数（同じ絵が並んで見えないように）。 */
  seeds?: number;
  /** 薄く添える光。 */
  light?: readonly [readonly [number, number, number], number];
}

// ───── 部品

interface Slash { r: number; w: number; a0: number; a1: number; head: number; tail: number; z?: number; kx?: number; ky?: number; ramp?: readonly number[]; keep?: number; seed?: number; glow?: number }
/** 刃の通った跡。外の縁が刃で、内側は速さの筋になって切れる。 */
export function slash(s: Sheet, o: Slash): void {
  const { r, w, a0, a1, head, tail } = o, span = Math.abs(a1 - a0), sg = a1 > a0 ? 1 : -1, R = o.ramp ?? STEEL, keep = o.keep ?? 1, sd = o.seed ?? 0, gl = o.glow ?? 1;
  s.plane(o.z ?? 13, o.kx ?? 0, o.ky ?? 0, r + 1, (x, y) => {
    const d = Math.hypot(x, y), p = Math.atan2(y, x);
    if (d < r - w - 1) return 0;
    let du = (p - a0) * sg; du -= Math.floor(du / 6.28319) * 6.28319;
    const u = du / span; if (u > head || u < tail) return 0;
    const v = (u - tail) / Math.max(0.001, head - tail), th = w * Math.sin(Math.min(1, v * 1.2) * 1.5708) * (v > 0.93 ? (1 - v) / 0.07 : 1), e = (r - d) / Math.max(0.6, th);
    if (e < 0 || e > 1) return 0;
    const st = noise(d * 1.15, p * 4.5 + 40, sd);
    if (keep < 1 && noise(d * 0.8 + 9, p * 9 + 60, sd + 3) > keep) return 0;
    if (r - d < 1.3 && v > 0.25) return R[0] + (gl ? G : 0);
    if (e < 0.32) return R[v > 0.5 ? 0 : 1] + (gl && v > 0.5 ? G : 0);
    if (e < 0.62) return st > 0.34 ? R[v > 0.6 ? 1 : 2] : 0;
    return st > 0.58 ? R[v > 0.5 ? 2 : 3] : 0;
  });
}
/** 飛び散る滴や欠片。t は飛び始めてからの割合。尾を引く。 */
export function spray(s: Sheet, n: number, from: P3, dir: number, wide: number, far: number, rise: number, t: number, ramp: readonly number[], q: number, size = 1.6, glow = 0): void {
  for (let i = 0; i < n; i++) {
    const a = dir + (rand(i, q, 1) - 0.5) * 2 * wide, v = far * (0.35 + 0.65 * rand(i, q, 2)), h = rise * (0.4 + 0.9 * rand(i, q, 3)), at = (k: number): P3 => { const z = from[2] + h * k * 2 - (h * 1.6 + from[2]) * k * k; return [from[0] + Math.cos(a) * v * k, from[1] + Math.sin(a) * v * k, Math.max(0, z)]; };
    const w = size * (0.6 + rand(i, q, 4)) * (1 - t * 0.55), p = at(t); if (rand(i, q, 5) < t * t * 0.9) continue;
    s.stroke([{ p: at(Math.max(0, t - 0.16)), w: w * 0.4 }, { p, w }], ramp[Math.min(ramp.length - 1, Math.floor(rand(i, q, 6) * 2 + t * 1.6))] + (glow && t < 0.7 ? G : 0));
  }
}
/** 跳ね上がる石くれ。角のある塊で、上の面だけ明るい。 */
export function rocks(s: Sheet, n: number, r0: number, r1: number, rise: number, t: number, q: number, ramp: readonly number[] = STONE, big = 4): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rand(i, q, 11), v = r0 + (r1 - r0) * (0.4 + 0.6 * rand(i, q, 12)) * t, h = rise * (0.4 + 0.8 * rand(i, q, 13)), z = Math.max(0, 4 * h * t * (1 - t * 1.05)), k = Math.max(1, Math.round(big * (0.4 + 0.7 * rand(i, q, 14)))), [X, Y] = s.at([Math.cos(a) * v, Math.sin(a) * v, z + 1]), sl = rand(i, q, 15) < 0.5 ? 1 : -1;
    for (let j = -k; j <= k; j++) for (let u = -k; u <= k; u++) { if (Math.abs(u) + Math.abs(j) * 1.2 + (u * sl > 0 && j < 0 ? 1 : 0) > k) continue; s.dot(Math.round(X + u), Math.round(Y + j), ramp[j < -k * 0.25 ? 0 : j < k * 0.35 ? 1 : 2]); }
    for (let u = -k; u <= k; u++) s.dot(Math.round(X + u), Math.round(Y + Math.ceil((k - Math.abs(u)) / 1.2) + 1), 0x14110e);
  }
}
/** 地のひび。k は走った割合。奥の縁に一画素の明るい土を残し、溝の深さを見せる。 */
export function cracks(s: Sheet, r: number, k: number, n: number, q: number, o: { deep?: number; lip?: number; wide?: number; core?: number; glow?: number } = {}): void {
  const deep = o.deep ?? 0x120d09, lip = o.lip ?? EARTH[1];
  const run = (x: number, y: number, a: number, len: number, w: number, d: number, sd: number): void => {
    const m = Math.max(2, Math.round(len / 6)); let px = x, py = y, b = a;
    for (let i = 0; i < m; i++) {
      b += (rand(i, sd, 21) - 0.5) * 1.1; b += (a - b) * 0.4;
      const nx = px + Math.cos(b) * (len / m), ny = py + Math.sin(b) * (len / m), w0 = w * (1 - i / m) + 0.6;
      s.line([px, py, 1], [nx, ny, 1], lip, w0 * 0.7); s.line([px, py, 0], [nx, ny, 0], deep, w0);
      if (o.core && w0 > 1.4) s.line([px, py, 0], [nx, ny, 0], o.core + G, w0 * 0.35);
      if (d && rand(i, sd, 22) < 0.42) run(nx, ny, b + (rand(i, sd, 23) < 0.5 ? 0.9 : -0.9), len * 0.34, w * 0.6, 0, sd * 7 + i);
      px = nx; py = ny;
    }
  };
  for (let i = 0; i < n; i++) run(0, 0, (i / n) * 6.283 + rand(i, q, 20) * 0.7, r * k * (0.7 + 0.3 * rand(i, q, 24)), o.wide ?? 3, 1, q * 31 + i);
}
/** 土煙の輪。輪の線は引かず、塊が押し出されて切れる。 */
export function dust(s: Sheet, n: number, r: number, size: number, k: number, q: number, ramp: readonly number[] = EARTH, z = 3): void {
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rand(i, q, 31) * 0.5, d = r * (0.82 + 0.28 * rand(i, q, 32)); s.puff([Math.cos(a) * d, Math.sin(a) * d, z + rand(i, q, 33) * size * 0.7], size * (0.6 + 0.6 * rand(i, q, 34)), ramp, k, i + q * 9); }
}
/** 抉れた地面。真ん中ほど暗く、縁に土が盛り上がる。 */
function pit(s: Sheet, r: number, q: number, ramp: readonly number[] = EARTH): void {
  s.plane(0, 0, 0, r * 1.25, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.8 + 0.35 * noise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, q))); if (d > 1.12) return 0; if (d > 0.92) return dith(X, Y, 0.75) ? ramp[y > 0 ? 2 : 1] : 0; return d < 0.55 ? ramp[4] : d < 0.78 ? (dith(X, Y, 0.5) ? ramp[4] : ramp[3]) : dith(X, Y, 0.8) ? ramp[3] : 0; });
}
/** 突きの針。白い芯が穂先へ太り、まわりに赤い尾が捩れる。 */
export function needle(s: Sheet, a: number, from: number, to: number, w: number, z: number, keep = 1, ramp: readonly number[] = NEEDLE, q = 0): void {
  const c = Math.cos(a), n = Math.sin(a), at = (u: number, v = 0, h = 0): P3 => [c * u - n * v, n * u + c * v, z + h], L = to - from;
  for (const sg of [-1, 1]) s.stroke(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return { p: at(from + L * (0.1 + t * 0.76), Math.cos(t * 11 + q) * w * 0.95 * (1 - t * 0.6) * sg, Math.sin(t * 11 + q) * w * 0.95 * (1 - t * 0.6) * sg), w: 1.1 + t * 0.5 }; }), (t) => (rand(Math.floor(t * 24), q, 41) > keep ? 0 : ramp[t > 0.6 ? 2 : 3]));
  s.stroke([{ p: at(from), w: 0.6 }, { p: at(from + L * 0.55), w: w * 0.5 * keep + 0.6 }, { p: at(from + L * 0.84), w: w * 0.9 * keep + 0.6 }, { p: at(to), w: 0.6 }], (t, e) => (keep < 1 && rand(Math.floor(t * 30), q, 42) > keep ? 0 : e > 0.66 ? ramp[2] : e > 0.36 ? ramp[1] : ramp[0] + G));
  if (keep >= 1) for (const sg of [-1, 1]) s.stroke([{ p: at(to + 2), w: 1 }, { p: at(to - 6, w * 1.2 * sg), w: 1.4 }, { p: at(to - 12, w * 1.7 * sg), w: 0.7 }], ramp[1]);
}
/** 火の玉から黒煙へ。t は 0..1。 */
export function fireball(s: Sheet, r: number, t: number, q: number, z = 6): void {
  const n = Math.round(7 + r * 0.16), grow = 0.45 + 0.6 * Math.min(1, t * 2.2);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + q, d = r * 0.74 * Math.sqrt((i + 0.4) / n) * grow, h = z + rand(i, q, 51) * r * 0.4 * (0.4 + t) + t * t * r * 0.7, size = r * (0.2 + 0.16 * rand(i, q, 52)) * (t < 0.6 ? 1 : 1.15 - t * 0.35), age = t * 1.5 + rand(i, q, 53) * 0.35, p: P3 = [Math.cos(a) * d, Math.sin(a) * d, h];
    if (age < 0.42) s.puff(p, size, [FIRE[0], FIRE[1], FIRE[2], FIRE[3]], 1, i + q, 1);
    else if (age < 0.78) s.puff(p, size, [FIRE[1], FIRE[2], FIRE[3], FIRE[4]], 1, i + q, 1);
    else if (age < 1.1) { s.puff(p, size, [FIRE[3], SMOKE[2], SMOKE[3], FIRE[5]], 0.9, i + q); }
    else s.puff(p, size, SMOKE, Math.max(0.12, 1.7 - age), i + q);
  }
}
/** 炎の舌を輪や面に並べる。 */
function flames(s: Sheet, n: number, r: number, h: number, f: number, q: number, k = 1, inner = 0): void {
  const list = Array.from({ length: n }, (_, i) => { const a = i * 2.399 + q, d = inner + (r - inner) * Math.sqrt((i + 0.5) / n); return { x: Math.cos(a) * d, y: Math.sin(a) * d, i }; }).sort((a, b) => s.at([a.x, a.y, 0])[1] - s.at([b.x, b.y, 0])[1]);
  for (const { x, y, i } of list) { const w = 0.62 + 0.38 * Math.sin(f * 2.1 + i * 1.9), H = h * (0.55 + 0.6 * rand(i, q, 61)) * w * k; if (H > 2) s.tongue([x, y, 0], H, H * 0.52 + 1.5, FIRE, rand(i, q + f, 62), 0.12 * Math.sin(f + i)); }
}
/** 色硝子の欠片（祈りの護り）。鉛の枠と、金・象牙・淡い青の面。 */
const GLASS = [0xffe9a8, 0xf0c25a, 0xfff8e0, 0xb9d3e6, 0xd8924a] as const;
function pane(s: Sheet, c: P3, w: number, h: number, hue: number, tilt = 0): void {
  const [X, Y] = s.at(c), H = Math.round(h);
  for (let j = 0; j < H; j++) { const half = w * 0.5 * (j < H * 0.3 ? j / (H * 0.3) : j > H * 0.72 ? (H - j) / (H * 0.28) : 1), sh = Math.round((j - H / 2) * tilt); for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) { if (Math.abs(i) > half + 0.2) continue; const lead = Math.abs(i) > half - 0.9 || j === 0 || j === H - 1 || j === Math.round(H * 0.5); s.dot(Math.round(X + i + sh), Math.round(Y + j - H / 2), lead ? 0x4a3a1c : GLASS[(hue + (j > H * 0.5 ? 2 : 0) + (i > 0 ? 1 : 0)) % 5], lead ? 0 : 0.8); } }
}
/** 灯の雫。祈りの火は、舌でなく雫の形で灯る。 */
export function drop(s: Sheet, p: P3, k: number, tail: P3 | null = null): void {
  if (tail) s.stroke([{ p: tail, w: 0.6 }, { p: p, w: 3.4 * k }], (t, e) => (e > 0.6 ? HOLY[3] : t > 0.5 ? HOLY[1] + G : HOLY[2] + G));
  const [X, Y] = s.at(p), h = Math.round(7 * k); for (let j = 0; j < h; j++) { const t = j / h, w = Math.max(0, Math.round((t < 0.62 ? t * 1.7 : Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.42) ** 2)) * 1.05) * 2.4 * k)); for (let i = -w; i <= w; i++) s.dot(Math.round(X + i), Math.round(Y - h * 0.6 + j), Math.abs(i) === w ? HOLY[2] : t > 0.45 ? HOLY[0] : HOLY[1], 1); }
}
/** 黒い触手。根元から立ち上がって先が巻く。 */
function tendril(s: Sheet, p: P3, a: number, h: number, w: number, curl: number, edge = ROT[2]): void {
  const pts = Array.from({ length: 12 }, (_, i) => { const t = i / 11, b = a + curl * t * t * 3; return { p: [p[0] + Math.cos(b) * h * 0.55 * t, p[1] + Math.sin(b) * h * 0.55 * t, p[2] + h * Math.sin(t * 1.9) * 0.95] as P3, w: w * (1 - t) + 0.6 }; });
  s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 1.6 })), edge); s.stroke(pts, (t) => (t > 0.86 ? ROT[1] + G : ROT[5]));
}
/** 腐った泥の飛沫。 */
const gore = (s: Sheet, t: number, r: number, q: number): void => { spray(s, 20, [0, 0, 6], 0, 3.14, r, 26, t, [BLOOD[1], ROT[2], BLOOD[2], ROT[4]], q, 3); };
/** 円の代わりに、地に点々と灯を並べる。 */
function candles(s: Sheet, n: number, r: number, k: number, f: number): void { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, x = Math.cos(a) * r, y = Math.sin(a) * r; s.line([x, y, 0], [x, y, 3], 0xd8ccb0, 1.6); if (k > (i % 3) * 0.2) { s.put([x, y, 5 + (f + i) % 2], HOLY[1], 1, 1, 2); s.put([x, y, 4], HOLY[0], 1, 1, 1); } } }
/** 骨の欠片。 */
function shard(s: Sheet, p: P3, a: number, len: number, w = 2.2): void { const q: P3 = [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len, p[2]]; s.stroke([{ p, w: w + 1.6 }, { p: q, w: 1.6 }], 0x1c1810); s.stroke([{ p, w }, { p: q, w: 0.7 }], (t) => BONE[t > 0.6 ? 0 : 1]); s.put(p, BONE[0], 0, 2, 2); }
/** 踏み割った石畳のような板。 */
function slabs(s: Sheet, r: number, k: number, n: number, q: number): void {
  const list = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + rand(i, q, 71) * 0.5; return { a, d: r * (0.55 + 0.4 * rand(i, q, 72)), i }; }).sort((a, b) => s.at([Math.cos(a.a) * a.d, Math.sin(a.a) * a.d, 0])[1] - s.at([Math.cos(b.a) * b.d, Math.sin(b.a) * b.d, 0])[1]);
  for (const { a, d, i } of list) { const h = (6 + 9 * rand(i, q, 73)) * k * (r / 60 + 0.35), w = 3.5 + 3 * rand(i, q, 74), x = Math.cos(a), y = Math.sin(a); s.stroke([{ p: [x * d, y * d, 0], w: w * 2 }, { p: [x * (d + h * 0.45), y * (d + h * 0.45), h], w: 1.6 }], (t, e) => (e > 0.72 ? EARTH[4] : t > 0.7 ? EARTH[0] : e > 0.3 ? EARTH[2] : EARTH[1])); }
}
const at4 = (f: number, a: readonly number[]): number => a[Math.min(a.length - 1, f)];

/** 敵の刃の一振り。half は開きの半分、wide は届く長さに対する帯の厚み。 */
const foeCut = (half: number, wide: number): Strike => ({ n: 5, fps: 18, turn: 32, reach: (r) => r + 6, up: 34, ahead: 8,
  ground(s, f, r) { for (let i = 0; i < 9; i++) { const a = -half + (i / 8) * half * 2, d = r * (0.86 + f * 0.03); if (i / 8 > at4(f, [0.6, 1, 1, 1, 1])) continue; s.puff([Math.cos(a) * d, Math.sin(a) * d, 1], 5 - f * 0.6, EARTH, 0.85 - f * 0.17, i); } },
  air(s, f, r) { const h = at4(f, [0.62, 1, 1, 1, 1]), t = at4(f, [0, 0.04, 0.32, 0.6, 0.82]), k = at4(f, [1, 1, 0.85, 0.6, 0.4]); slash(s, { r: r * 0.97, w: r * wide, a0: -half, a1: half, head: h, tail: t, z: 11, ky: -0.1, ramp: [RUST[1], RUST[2], RUST[3], RUST[4]], keep: k, seed: 3, glow: 0 }); slash(s, { r, w: r * wide * 0.4, a0: -half, a1: half, head: h, tail: t, z: 12, ky: -0.1, ramp: [0xf6ead8, 0xd8b090, RUST[1], RUST[2]], keep: k, seed: 9, glow: 0 }); } });

// ───── 技

const D = (d: Strike): Strike => d;
export const STRIKES: Record<string, Strike> = {
  // ── 剣と盾
  lunge: D({ n: 5, fps: 20, turn: 32, reach: () => 116, up: 34, ahead: 30, light: [[190, 215, 255], 0.16],
    ground(s, f) { for (let i = 0; i < 6; i++) if (f < 4) s.puff([i * 13, (rand(i, 3) - 0.5) * 12, 2], 5 - f, EARTH, 0.85 - f * 0.2, i); },
    air(s, f) { const h = at4(f, [0.6, 1, 1, 1, 1]), tl = at4(f, [0, 0.1, 0.35, 0.62, 0.8]); // 滑り込む一直線の刃：長い柳の葉の形
      s.stroke(Array.from({ length: 20 }, (_, i) => { const t = tl + (h - tl) * (i / 19); return { p: [t * 104 - 4, Math.sin(t * 3.1) * -9 + 4, 12 + t * 3] as P3, w: Math.sin(i / 19 * 3.1416) ** 0.7 * at4(f, [9, 12, 8, 4, 2]) + 0.6 }; }), (t, e) => (f > 2 && rand(Math.floor(t * 30), f) < 0.4 ? 0 : e > 0.7 ? STEEL[3] : e > 0.38 ? STEEL[1] : STEEL[0] + G));
      if (f > 0) spray(s, 9, [76, 0, 13], 0, 0.5, 34, 12, f / 5, BLOOD, 5); } }),
  bash: D({ n: 5, fps: 18, turn: 16, reach: (r) => r + 20, up: 44, ahead: 22,
    ground(s, f, r) { for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.2, d = r * (0.5 + 0.13 * f); s.puff([Math.cos(a) * d, Math.sin(a) * d, 3], 6 + f - (i % 3), EARTH, 1 - f * 0.2, i); } },
    air(s, f, r) { // 押し出された空気が、盾の形のまま前へ飛ぶ
      const d = r * at4(f, [0.4, 0.62, 0.82, 0.95, 1]), k = 1 - f * 0.19, W = 11 + f * 2.6, H = 16 + f * 3;
      for (let j = -H; j <= H; j++) { const w = j < H * 0.1 ? W : W * (1 - ((j - H * 0.1) / (H * 0.95)) ** 1.6); for (let y = -w; y <= w; y += 0.5) { const e = Math.max(Math.abs(y) / Math.max(1, w), Math.abs(j) / H); const edge = Math.abs(y) > w - 2.2 || j < -H + 2, boss = y * y + j * j < 9, rib = Math.abs(y) < 1; if (!(edge || boss || rib && e < 0.9)) continue; if (rand(Math.round(y * 2), j, f) > k) continue; s.put([d - (y * y) * 0.018, y, 14 - j * 0.8], edge ? STONE[0] : STONE[1]); } }
      rocks(s, 7, r * 0.4, r * 1.1, 11, 0.15 + f * 0.2, 4, STONE, 2); } }),
  riposte: D({ n: 4, fps: 16, turn: 16, reach: () => 24, up: 34, ahead: 8, // 構え：刃を立て、鍔元に星が一つ
    air(s, f) { const z = 15, k = at4(f, [1, 0.8, 0.5, 0.25]); s.stroke([{ p: [9, -7, z - 9], w: 1 }, { p: [9, 1, z + 4], w: 2.6 * k + 0.6 }, { p: [9, 6, z + 14], w: 0.8 }], (_t, e) => (e > 0.6 ? STEEL[2] : STEEL[0] + G)); for (let i = -5; i <= 5; i++) if (Math.abs(i) < 6 * k) { s.put([9, 1 + i, z + 4], STEEL[0], 1); s.put([9, 1, z + 4 + i], STEEL[0], 1); } } }),
  riposteBlow: D({ n: 6, fps: 20, turn: 16, reach: (r) => r + 8, up: 40, ahead: 4, light: [[200, 220, 255], 0.22], // 弾き返す：交わる二つの三日月
    air(s, f, r) { const h = at4(f, [0.6, 1, 1, 1, 1, 1]), t = at4(f, [0, 0, 0.3, 0.55, 0.72, 0.85]), k = at4(f, [1, 1, 1, 0.8, 0.6, 0.4]); slash(s, { r, w: 17, a0: -2.6, a1: 2.4, head: h, tail: t, z: 15, ky: 0.24, keep: k }); slash(s, { r: r * 0.92, w: 14, a0: 2.7, a1: -2.3, head: f ? h : 0.3, tail: t, z: 13, ky: -0.24, keep: k, seed: 4 }); if (f) spray(s, 14, [r * 0.5, 0, 14], 0, 1.6, r * 0.6, 16, f / 6, BLOOD, 2); } }),
  whirl: D({ n: 4, fps: 24, turn: 1, reach: (r) => r + 6, up: 26, seeds: 3, light: [[190, 215, 255], 0.12], // 切れ目のない鋼の渦
    ground(s, f, r, q) { for (let i = 0; i < 7; i++) { const a = i * 0.9 + q * 2 + f * 0.8; s.puff([Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 2], 4.5, EARTH, 0.7 - f * 0.12, i); } },
    air(s, f, r, q) { const a = q * 2.1 + f * 1.9; slash(s, { r, w: 13, a0: a, a1: a + 5.4, head: 1, tail: at4(f, [0.35, 0.05, 0.1, 0.45]), z: 14, keep: f === 3 ? 0.6 : 1, seed: q }); slash(s, { r: r * 0.7, w: 6, a0: a + 2.6, a1: a + 6.2, head: 1, tail: 0.2, z: 18, keep: 0.75, seed: q + 5, glow: 0 }); } }),
  // ── 両手武器
  leap: D({ n: 8, fps: 16, turn: 16, reach: (r) => r * 1.4, up: 62, ahead: -6, seeds: 2, // 割れて跳ね上がる地の板
    ground(s, f, r, q) { cracks(s, r * 1.1, at4(f, [0.6, 1]), 9, q + 3, { wide: 5 }); pit(s, r * 0.42, q); },
    air(s, f, r, q) { slabs(s, r * 0.8, at4(f, [0.7, 1.25, 1.3, 1.15, 0.9, 0.6, 0.3, 0.1]), 11, q); rocks(s, 12, r * 0.3, r * 1.25, 30, 0.08 + f * 0.12, q); if (f < 5) dust(s, 13, r * (0.72 + f * 0.13), 7 + f * 0.8, 0.8 - f * 0.15, q); if (f < 2) s.stroke([{ p: [-6, 0, 58], w: 2 }, { p: [2, 0, 26], w: 12 - f * 5 }, { p: [10, 0, 0], w: 2 }], (_t, e) => (e > 0.7 ? STEEL[2] : e > 0.4 ? STEEL[1] : STEEL[0] + G)); } }),
  wave: D({ n: 8, fps: 15, turn: 16, reach: () => 40, up: 34, seeds: 3, // 走る裂け目：牙のように立つ岩
    ground(s, f, _r, q) { s.stroke([{ p: [-20, (rand(q, 1) - 0.5) * 6, 0], w: 6 }, { p: [-6, (rand(q, 2) - 0.5) * 9, 0], w: 10 }, { p: [8, (rand(q, 3) - 0.5) * 9, 0], w: 9 }, { p: [22, (rand(q, 4) - 0.5) * 6, 0], w: 6 }], (_t, e) => (e > 0.75 ? EARTH[1] : e > 0.5 ? EARTH[3] : 0x0e0a07)); if (f < 7) cracks(s, 26, 1, 5, q + 9, { wide: 2 }); },
    air(s, f, _r, q) { const k = at4(f, [0.6, 1.1, 1, 1, 0.85, 0.6, 0.35, 0.15]); for (const [i, y] of [[0, -7], [1, 7], [2, -4], [3, 5]] as const) { const h = (12 + 13 * rand(i, q, 81)) * k, x = -12 + i * 9; s.stroke([{ p: [x, y, 0], w: 8 }, { p: [x + 5, y * 1.5, h], w: 1.2 }], (t, e) => (e > 0.78 ? EARTH[4] : t > 0.72 ? STONE[0] : e > 0.25 ? STONE[2] : STONE[1])); } rocks(s, 5, 6, 30, 16, 0.1 + f * 0.13, q, STONE, 2); if (f < 5) dust(s, 5, 14 + f * 3, 6, 0.9 - f * 0.17, q); } }),
  sweep: D({ n: 6, fps: 17, turn: 32, reach: (r) => r + 10, up: 36, ahead: 10, light: [[200, 210, 235], 0.16], // 重い刃：暗い鉄の帯に白い縁、血の筋
    ground(s, f, r) { for (let i = 0; i < 11; i++) { const a = -1.9 + i * 0.38, d = r * (0.8 + f * 0.05); s.puff([Math.cos(a) * d, Math.sin(a) * d, 2], 6 - f * 0.5, EARTH, 0.85 - f * 0.15, i); } },
    air(s, f, r) { const h = at4(f, [0.5, 1, 1, 1, 1, 1]), t = at4(f, [0, 0.02, 0.22, 0.48, 0.68, 0.84]), k = at4(f, [1, 1, 1, 0.8, 0.6, 0.4]); slash(s, { r: r * 0.95, w: r * 0.46, a0: -2.1, a1: 2.1, head: h, tail: t, z: 11, ky: -0.08, ramp: [STEEL[2], BLOOD[1], BLOOD[2], 0x2a1a1e], keep: k, seed: 7, glow: 0 }); slash(s, { r, w: r * 0.24, a0: -2.1, a1: 2.1, head: h, tail: t, z: 12, ky: -0.08, keep: k }); if (f) spray(s, 18, [r * 0.55, 0, 12], 0.7, 1.4, r * 0.7, 20, f / 6, BLOOD, 6, 2); } }),
  warcry: D({ n: 7, fps: 14, turn: 1, reach: (r) => r * 1.05, up: 46, // 声：八方へ裂けて走る土煙と、跳ねる小石。赤い旗の切れ端のような息
    ground(s, f, r) { const d = r * at4(f, [0.18, 0.4, 0.58, 0.72, 0.84, 0.93, 1]); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + 0.2, l = r * 0.2 * (1 - f * 0.1); for (const o of [-0.09, 0.09]) s.line([Math.cos(a) * d, Math.sin(a) * d, 1], [Math.cos(a + o) * (d - l), Math.sin(a + o) * (d - l), 1], f > 4 ? EARTH[2] : i % 2 ? 0xa8442e : EARTH[0], 3 - f * 0.35, 1); } },
    air(s, f, r) { rocks(s, 14, r * 0.2, r, 12, 0.1 + f * 0.13, 5, STONE, 2); if (f < 5) dust(s, 12, r * (0.3 + f * 0.14), 7, 0.85 - f * 0.17, 8); if (f < 4) for (let i = 0; i < 7; i++) { const a = i * 0.9; s.stroke([{ p: [Math.cos(a) * 8, Math.sin(a) * 8, 24], w: 3 - f * 0.6 }, { p: [Math.cos(a) * (16 + f * 7), Math.sin(a) * (16 + f * 7), 32 + f * 2], w: 1 }], [0xe06a48, 0xb03c2c, 0x7a2420, 0x4a1616][f]); } } }),
  // ── 槍
  pierce: D({ n: 5, fps: 18, turn: 64, reach: (r) => r + 14, up: 30, ahead: 40, light: [[255, 210, 200], 0.14], // 一本の長い針。通った後に血の霧
    ground(s, f, r) { if (f < 4) for (let i = 0; i < 8; i++) s.puff([10 + i * r * 0.11, (rand(i, 7) - 0.5) * 8, 1], 3.4, EARTH, 0.75 - f * 0.18, i); },
    air(s, f, r) { needle(s, 0, at4(f, [6, 10, r * 0.35, r * 0.6, r * 0.8]), at4(f, [r * 0.8, r, r + 4, r + 6, r + 8]), at4(f, [6, 8, 6, 4, 2]), 13, at4(f, [1, 1, 0.8, 0.5, 0.3])); if (f) spray(s, 13, [r * 0.55, 0, 13], 0, 0.28, r * 0.42, 9, f / 5, BLOOD, 3); } }),
  vault: D({ n: 5, fps: 18, turn: 32, reach: (r) => r + 10, up: 32, ahead: 24, // 三本に開く突き
    ground(s, f) { if (f < 4) for (let i = 0; i < 6; i++) s.puff([-10 - i * 7, (rand(i, 2) - 0.5) * 14, 2], 5.5 - f, EARTH, 0.9 - f * 0.2, i); },
    air(s, f, r) { [-0.52, 0, 0.52].forEach((a, i) => { const g = f - i * 0.4; if (g >= 0) needle(s, a, r * Math.min(0.75, 0.1 + g * 0.17), r * (0.86 + 0.04 * g) * (i === 1 ? 1.08 : 1), 5.5 - g * 0.7, 13, Math.max(0.3, 1.1 - g * 0.22), NEEDLE, i * 2); }); } }),
  flurry: D({ n: 3, fps: 26, turn: 64, reach: (r) => r + 12, up: 26, ahead: 30, // 短い突き：穂先の残像が一つ
    air(s, f, r) { needle(s, 0, r * at4(f, [0.4, 0.55, 0.75]), r * at4(f, [0.96, 1, 1.02]), 4.2 - f, 13, at4(f, [1, 0.8, 0.45]), NEEDLE, 1); if (f === 0) s.stroke([{ p: [r * 0.88, 0, 13], w: 5 }, { p: [r * 0.98, 0, 13], w: 3 }, { p: [r * 1.08, 0, 13], w: 0.8 }], (_t, e) => (e > 0.6 ? STEEL[3] : STEEL[0] + G)); } }),
  recall: D({ n: 4, fps: 18, turn: 1, reach: () => 22, up: 26, air(s, f) { for (let i = 0; i < 5; i++) { const a = i * 1.26; s.line([Math.cos(a) * (4 + f * 4), Math.sin(a) * (4 + f * 4), 3 + f * 3], [Math.cos(a) * (8 + f * 4), Math.sin(a) * (8 + f * 4), 6 + f * 4], NEEDLE[1 + (f >> 1)], 1.4); } } }),
  // ── 鈍器
  crush: D({ n: 8, fps: 17, turn: 16, reach: (r) => r * 1.7, up: 56, ahead: -4, seeds: 2, // 一点が深く凹み、石が真上へ噴く
    ground(s, f, r, q) { cracks(s, r * 1.25, at4(f, [0.7, 1]), 7, q + 11, { wide: 4 }); pit(s, r * 0.62, q + 5); },
    air(s, f, r, q) { const t = f / 7; if (f < 2) for (let i = 0; i < 9; i++) { const a = i * 0.7; s.stroke([{ p: [Math.cos(a) * 6, Math.sin(a) * 6, 2], w: 4 }, { p: [Math.cos(a) * r * (0.7 + f * 0.35), Math.sin(a) * r * (0.7 + f * 0.35), 9 + f * 6], w: 1 }], i % 2 ? STONE[0] : EARTH[0]); } rocks(s, 15, 4, r * 1.1, 34, 0.1 + t * 0.85, q, STONE, 5); if (f < 6) dust(s, 9, r * (0.5 + f * 0.13), 9 + f, 1 - f * 0.17, q + 3); } }),
  toll: D({ n: 5, fps: 15, turn: 1, reach: (r) => r + 14, up: 24, seeds: 3, // 地の波：畝になって盛り上がる土と石
    ground(s, f, r, q) { const R = r - 14 + f * 4; s.plane(0, 0, 0, R + 8, (x, y, X, Y) => { const d = Math.hypot(x, y), a = Math.atan2(y, x), b = R + 5 * (noise(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9, q) - 0.5), e = d - b; if (Math.abs(e) > 7 || noise(a * 6 + 30, 4, q) < 0.24 || !dith(X, Y, 1.15 - f * 0.22)) return 0; return e < -3 ? EARTH[4] : e < 0 ? EARTH[2] : e < 4 ? EARTH[1] : EARTH[3]; }); },
    air(s, f, r, q) { const n = Math.round(r / 5), k = at4(f, [0.7, 1, 0.8, 0.5, 0.25]); for (const i of Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.sin((a / n) * 6.283) - Math.sin((b / n) * 6.283))) { const a = (i / n) * 6.283 + rand(i, q) * 0.2, h = (4 + 7 * rand(i, q, 2)) * k, d = r - 14 + f * 4; if (rand(i, q, 5) < 0.3) continue; s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, 0], w: 6 }, { p: [Math.cos(a) * (d + 2), Math.sin(a) * (d + 2), h], w: 2 }], (t, e) => (e > 0.74 ? EARTH[4] : t > 0.6 ? STONE[0] : STONE[2])); } } }),
  tollBell: D({ n: 8, fps: 14, turn: 1, reach: () => 34, up: 78, ahead: -12, // 打った音が、頭上に青銅の鐘の姿で揺れる
    air(s, f) { s.model(bellModel(26, false, at4(f, [0.1, 0.5, 0.7, 0.4, -0.1, -0.5, -0.3, 0]), true), [0, 0, 32], 0, 0, at4(f, [0.5, 1, 1, 1, 0.9, 0.7, 0.45, 0.2])); } }),
  break: D({ n: 6, fps: 18, turn: 16, reach: (r) => r * 0.9 + 18, up: 46, ahead: 14, // 白い骨が砕けて散る
    air(s, f, r) { const t = (f + 0.6) / 6; for (let i = 0; i < 9; i++) { const a = (rand(i, 3) - 0.5) * 2.4, d = 12 + r * 0.75 * t * (0.5 + rand(i, 4) * 0.6); if (rand(i, 8) > 1.2 - t * 0.7) continue; shard(s, [Math.cos(a) * d, Math.sin(a) * d, 12 + 26 * t * (1 - t) * rand(i, 5) * 2], a + f * (rand(i, 6) - 0.5) * 2, 5 + 6 * rand(i, 7), 2.6); } if (f < 3) { for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3; s.stroke([{ p: [22 + Math.cos(a) * 5, Math.sin(a) * 5, 14], w: 3 - f }, { p: [22 + Math.cos(a) * (13 + f * 6), Math.sin(a) * (13 + f * 6), 14 + (i % 3) * 3], w: 0.8 }], f ? BONE[1] : BONE[0]); } } } }),
  breakBurst: D({ n: 7, fps: 17, turn: 1, reach: (r) => r * 1.15, up: 56, seeds: 2, // 崩れた体から、あばらが輪になって弾ける
    ground(s, f, r, q) { cracks(s, r * 0.8, 1, 7, q + 2, { wide: 2.4 }); if (f > 5) return; },
    air(s, f, r, q) { const t = (f + 0.7) / 7; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + rand(i, q), d = r * 0.95 * Math.sqrt(t) * (0.7 + 0.3 * rand(i, q, 1)); if (f > 4 && i % 2) continue; if (i % 3) shard(s, [Math.cos(a) * d, Math.sin(a) * d, 8 + 40 * t * (1 - t)], a + f * 0.5, 10, 3.4); else s.model(ribModel(), [Math.cos(a) * d, Math.sin(a) * d, 6 + 44 * t * (1 - t)], a + f); } if (f < 4) dust(s, 9, r * (0.3 + f * 0.17), 10, 1 - f * 0.25, q, BONE, 6); } }),
  tremor: D({ n: 5, fps: 13, turn: 1, reach: (r) => r + 6, up: 20, seeds: 3, // 足の下だけが割れて、小石が跳ねる
    ground(s, f, r, q) { cracks(s, r * 0.95, at4(f, [0.6, 1]), 6, q * 5 + 1, { wide: 2.6 - f * 0.2 }); s.plane(0, 0, 0, 14, (x, y) => ((x / 9) ** 2 + ((y - 3) / 4) ** 2 < 1 || (x / 7) ** 2 + ((y + 5) / 3) ** 2 < 1 ? EARTH[4] : 0)); },
    air(s, f, r, q) { rocks(s, 16, r * 0.25, r * 0.95, 9, 0.12 + f * 0.17, q, STONE, 2); } }),
  // ── 弓
  volley: D({ n: 3, fps: 20, turn: 32, reach: () => 34, up: 28, ahead: 6, // 弦のうなり：弓なりに弾けた弦と羽根
    air(s, f) { for (let i = -2; i <= 2; i++) { const a = i * 0.22; s.line([12 + f * 5, Math.sin(a) * 14, 14 + i], [20 + f * 6 - Math.abs(i), Math.sin(a) * 20, 14 + i], f > 1 ? 0x8c8468 : 0xece4c8, 1); } s.stroke(Array.from({ length: 9 }, (_, i) => { const t = i / 8 - 0.5; return { p: [8 + (0.25 - t * t) * (f === 1 ? -14 : 16), t * 6, 14 + t * 24] as P3, w: 1 }; }), 0xd8d0b0); } }),
  longshot: D({ n: 5, fps: 18, turn: 64, reach: () => 74, up: 34, ahead: 20, // 風の輪を三つ残して抜ける
    ground(s, f) { for (let i = 0; i < 8; i++) s.puff([8 + i * 7, (i % 2 ? 1 : -1) * (6 + f * 2), 1], 4, EARTH, 0.75 - f * 0.15, i); },
    air(s, f) { for (let k = 0; k < 3; k++) { const x = 18 + k * 20, r = (5 + k * 1.6) * (0.7 + f * 0.2), keep = 1 - f * 0.18 - k * 0.05; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; if (rand(i, k, f) > keep) continue; s.put([x - Math.cos(a * 2) * 1.5, Math.cos(a) * r, 14 + Math.sin(a) * r], k ? 0xd4ccb4 : 0xf4eeda, 0, 1, 1); } } if (f < 3) needle(s, 0, 8 + f * 14, 70, 3.4 - f, 14, 1 - f * 0.25, [0xffffff, 0xece4c8, 0xc0b48c, 0x8a7c58, 0x4a4028]); } }),
  rain: D({ n: 5, fps: 15, turn: 1, reach: (r) => r + 8, up: 96, seeds: 4, // 降って突き立つ矢
    ground(s, f, r, q) { for (let i = 0; i < 6; i++) { const [x, y] = rainAt(i, q, r); s.puff([x, y, 1], 2 + f, EARTH, 0.8 - f * 0.16, i); } },
    air(s, f, r, q) { for (let i = 0; i < 6; i++) { const [x, y] = rainAt(i, q, r), h = f < 2 ? Math.max(0, 58 - f * 46 - (i % 3) * 12) : 0, l = 17; s.line([x - 3, y, h + l], [x, y, h], 0x120e0a, 3); s.line([x - 3, y, h + l], [x, y, h], WOOD[0], 1); s.line([x - 3.6, y, h + l + 1], [x - 2.4, y, h + l - 4], 0xe8e2d0, 3); s.put([x - 3, y, h + l - 2], 0xa03a30, 0, 1, 3); if (h > 0) { s.line([x, y, h], [x, y, h - 2], 0xf0f4f8, 1.6); s.line([x - 3.6, y, h + l + 4], [x - 7, y, h + l + 26], 0xb8b49c, 1); } } } }),
  snap: D({ n: 5, fps: 16, turn: 16, reach: (r) => Math.max(18, r * 0.7), up: 26, // 閉じる歯
    air(s, f, r) { s.model(jawModel([0.4, 0, 0, 0, 0][f]), [0, 0, 0]); if (f < 3) { spray(s, 8, [0, 0, 8], 0, 3.14, r * 0.5, 14, (f + 0.5) / 4, [0xffffff, ...BLOOD], 3); for (let i = 0; i < 6; i++) { const a = i * 1.05; s.line([Math.cos(a) * 9, Math.sin(a) * 9, 10], [Math.cos(a) * (14 + f * 3), Math.sin(a) * (14 + f * 3), 13], f ? STEEL[2] : STEEL[0], 1.6 - f * 0.4); } } } }),
  // ── 祭具
  orbit: D({ n: 5, fps: 13, turn: 1, reach: (r) => r + 8, up: 32, air(s, f, r) { for (let i = 0; i < 3; i++) { const a0 = i * 2.094 + f * 0.5; for (let k = 0; k < 9; k++) { const a = a0 - k * 0.12, d = r * at4(f, [0.4, 0.75, 1, 1, 1]); if (dith(k, f, 1.1 - k * 0.09 - f * 0.12)) s.put([Math.cos(a) * d, Math.sin(a) * d, 13], k < 3 ? HOLY[1] : HOLY[3], 0.8, k < 4 ? 2 : 1); } } }, light: [[255, 226, 150], 0.12] }),
  sending: D({ n: 4, fps: 14, turn: 16, reach: () => 26, up: 34, ahead: 6, air(s, f) { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5; drop(s, [Math.cos(a) * (9 + f * 3), Math.sin(a) * (9 + f * 3), 13 + f], 0.7 - f * 0.12); } } }),
  knell: D({ n: 6, fps: 12, turn: 1, reach: (r) => r + 6, up: 40, light: [[255, 226, 150], 0.12], // 地に並ぶ灯が、鳴るたびに揃って伏せ、響きが草を分ける
    ground(s, f, r) { const d = r * at4(f, [0.3, 0.52, 0.7, 0.84, 0.94, 1]); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, l = 5 - (i % 3); if (i % 5 === 4 || f > 3 && i % 2) continue; s.line([Math.cos(a) * d, Math.sin(a) * d, 0], [Math.cos(a + 0.05) * (d + l), Math.sin(a + 0.05) * (d + l), 1], HOLY[f < 3 ? 1 : 3] + (f < 3 ? G : 0), 1.8); } } }),
  rope: D({ n: 5, fps: 16, turn: 64, reach: (r) => r + 10, up: 34, ahead: 30, // 撚った縄。結び目と輪
    ground(s, _f, r) { s.stroke(Array.from({ length: 16 }, (_, i) => ({ p: [8 + (r - 8) * i / 15, 0, 0] as P3, w: 1 })), (t) => (Math.floor(t * 40) % 2 ? 0x1a140e : 0)); },
    air(s, f, r) { const sag = [9, 2, 0, 3, 8][f], pt = (t: number): P3 => [8 + (r - 10) * t, Math.sin(t * 9 + f * 2) * (2.6 - f * 0.4), 14 - Math.sin(t * 3.1416) * sag]; const pts = Array.from({ length: 40 }, (_, i) => pt(i / 39)); s.stroke(pts.map((p) => ({ p, w: 4 })), 0x1c140c); s.stroke(pts.map((p) => ({ p, w: 2.2 })), (t) => (Math.floor(t * r * 0.55) % 3 === 0 ? 0x6e5230 : Math.floor(t * r * 0.55) % 3 === 1 ? 0xc8a468 : 0xa07e4a)); for (const t of [0.34, 0.67]) { s.put(pt(t), 0x1c140c, 0, 6, 6); s.put(pt(t), 0xc8a468, 0, 4, 4); s.put(pt(t), 0x8a6a3c, 0, 2, 4); } const e: P3 = [r, 0, 14]; for (const w of [4, 2] as const) s.stroke(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * 6.283; return { p: [e[0] + Math.cos(a) * 7, e[1] + Math.sin(a) * 7, e[2] + Math.sin(a) * 3] as P3, w }; }), w === 4 ? 0x1c140c : 0xc8a468); } }),
  // ── 火（油と薬）
  splash: D({ n: 5, fps: 16, turn: 1, reach: (r) => r + 6, up: 34, air(s, f, r) { spray(s, 24, [0, 0, 4], 0, 3.14, r * 0.95, 20, (f + 0.5) / 5, [0x5a5248, 0x24201c, 0x141210], 4, 3.4); rocks(s, 6, 4, r * 0.5, 14, 0.2 + f * 0.16, 2, [0xb08860, 0x7a5236, 0x4a3020], 2); } }),
  torch: D({ n: 8, fps: 15, turn: 1, reach: (r) => r * 1.35, up: 70, seeds: 2, light: [[255, 150, 60], 0.4], // 低く広がる火の皿
    ground(s, f, r, q) { s.plane(0, 0, 0, r, (x, y, X, Y) => { const d = Math.hypot(x, y) / r; return d < 0.95 && noise(x * 0.15 + 20, y * 0.15 + 20, q) > d - 0.1 && dith(X, Y, 1.1 - d) ? (f < 3 && noise(x * 0.3, y * 0.3, q) > 0.62 ? FIRE[3] + G : 0x17120f) : 0; }); },
    air(s, f, r, q) { const t = f / 7; if (f < 6) flames(s, 16, r * (0.55 + t * 0.5), 26 * (1 - t * 0.6), f, q); fireball(s, r * 0.62, t, q, 4); if (f < 5) spray(s, 10, [0, 0, 6], 0, 3.14, r * 1.2, 30, 0.1 + t, [FIRE[0], FIRE[2], FIRE[3]], q, 2, 1); rocks(s, 4, 6, r * 0.8, 20, 0.1 + t * 0.9, q + 3, [0xb0785a, 0x7a4630, 0x4a2a1c], 2); } }),
  keg: D({ n: 12, fps: 14, turn: 1, reach: (r) => r * 1.3, up: 150, seeds: 2, light: [[255, 160, 70], 0.6], // 樽が割れ、火柱が立ち、黒い傘になる
    ground(s, f, r, q) { cracks(s, r * 0.9, 1, 9, q + 6, { wide: 4, ...(f < 5 ? { core: FIRE[3] } : {}) }); s.plane(0, 0, 0, r * 0.75, (x, y, X, Y) => { const d = Math.hypot(x, y) / (r * 0.75); return dith(X, Y, 1.25 - d * 1.1) && noise(x * 0.1 + 9, y * 0.1 + 9, q) > d * 0.6 ? 0x15110e : 0; }); },
    air(s, f, r, q) { const t = f / 11, ringK = Math.min(1, 0.4 + t * 1.6); if (f < 7) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + q, d = r * ringK * 0.92; s.puff([Math.cos(a) * d, Math.sin(a) * d, 5 + f], r * 0.13, f < 3 ? [FIRE[1], FIRE[2], FIRE[3], FIRE[4]] : f < 5 ? [FIRE[3], SMOKE[1], SMOKE[2], SMOKE[3]] : SMOKE, 1 - Math.max(0, f - 4) * 0.25, i, f < 3 ? 1 : 0); } const H = 20 + 86 * Math.min(1, t * 1.9); for (let i = 0; i < 7; i++) { const z = (i / 7) * H, hot = t * 1.5 + i * 0.03; s.puff([(rand(i, q) - 0.5) * 9, 0, z], r * (0.13 + 0.05 * rand(i, q, 2)), hot < 0.4 ? [FIRE[0], FIRE[1], FIRE[2], FIRE[3]] : hot < 0.75 ? [FIRE[2], FIRE[3], FIRE[4], SMOKE[3]] : SMOKE, Math.min(1, 1.9 - hot), i, hot < 0.6 ? 1 : 0); } for (let i = 0; i < 9; i++) { const a = i * 0.7 + q, hot = t * 1.4 + rand(i, q, 3) * 0.2; s.puff([Math.cos(a) * r * 0.26 * (0.5 + t), Math.sin(a) * r * 0.26 * (0.5 + t), H + (rand(i, q, 4) - 0.3) * 18], r * 0.2, hot < 0.45 ? [FIRE[0], FIRE[1], FIRE[2], FIRE[3]] : hot < 0.8 ? [FIRE[2], FIRE[3], FIRE[4], SMOKE[3]] : SMOKE, Math.min(1, 1.9 - hot), i + 20, hot < 0.7 ? 1 : 0); } for (let i = 0; i < 8; i++) { const a = i * 0.8 + q, d = r * 1.1 * t * (0.6 + rand(i, q, 5) * 0.5), z = 90 * t * (1 - t) * (1 + rand(i, q, 6)); if (f < 10) s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, z], w: 3 }, { p: [Math.cos(a) * d + Math.cos(f + i) * 8, Math.sin(a) * d + Math.sin(f + i) * 8, z + 3], w: 3 }], i % 3 ? WOOD[1] : 0x5c5e64); } if (f < 5) spray(s, 14, [0, 0, 8], 0, 3.14, r * 1.2, 46, 0.1 + t * 1.6, [FIRE[0], FIRE[1], FIRE[3]], q, 2.4, 1); } }),
  smokeBloom: D({ n: 6, fps: 11, turn: 1, reach: (r) => r + 10, up: 44, air(s, f, r) { for (let i = 0; i < 16; i++) { const a = i * 2.4, d = r * 0.85 * Math.sqrt((i + 0.4) / 16) * at4(f, [0.4, 0.65, 0.85, 1, 1, 1]); s.puff([Math.cos(a) * d, Math.sin(a) * d, 6 + rand(i, 2) * 12], 9 + rand(i, 3) * 6, HERB, 1 - f * 0.16, i); } } }),
  // ── 祈り
  smite: D({ n: 7, fps: 16, turn: 1, reach: (r) => Math.max(30, r), up: 176, light: [[255, 232, 160], 0.4], // 天から落ちる一振りの剣の形の光。突き立ってから硝子に割れる
    ground(s, f, r) { cracks(s, r * 1.05, at4(f, [0.4, 0.9, 1]), 6, 5, { wide: 2.2, ...(f < 5 ? { core: HOLY[1], lip: HOLY[3] } : {}) }); },
    air(s, f, r) { const lift = [34, 0, 0, 0, 0, 0, 0][f], k = [1, 1, 1, 0.85, 0.5, 0.2, 0][f]; if (k > 0) { const w = f < 2 ? 7 : 6 - f * 0.6; for (let z = 0; z < 168; z++) { let half = z < 12 ? (z / 12) * w * 0.5 : w * 0.5; const guard = z > 56 && z < 60, grip = z >= 60 && z < 76; if (guard) half = 13; else if (grip) half = 1.6; else if (z >= 76) { if (z < 80) half = 3.4; else half = 0.7; } const X = 0; for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) { if (Math.abs(i) > half) continue; const Y = -z - lift; if (rand(i + 9, z, f) > k * (z >= 80 ? 0.55 * (1 - z / 168) + 0.2 : 1)) continue; const e = Math.abs(i) / (half + 0.01); s.dot(X + i, Y, z >= 80 ? HOLY[2] : e > 0.7 ? HOLY[2] : e < 0.25 && !grip ? HOLY[1] : HOLY[0], 1); } } } if (f > 0) for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, t = f / 6, d = 7 + r * 0.75 * t; if (rand(i, 4) > 1.25 - t) continue; pane(s, [Math.cos(a) * d, Math.sin(a) * d, 6 + 48 * t * (1 - t)], 5, 8, i, Math.sin(f + i) * 0.6); } } }),
  aegis: D({ n: 5, fps: 12, turn: 1, reach: () => 30, up: 44, light: [[255, 232, 170], 0.16], air(s, f) { for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.2, k = at4(f, [0.35, 0.7, 1, 1, 1]); if (i > f * 3 + 1) continue; pane(s, [Math.cos(a) * 17, Math.sin(a) * 17, 4 + 14 * k], 11, 24 * k, i); } } }),
  aegisBreak: D({ n: 7, fps: 16, turn: 1, reach: (r) => r + 10, up: 54, light: [[255, 232, 170], 0.3], // 硝子が外へ割れて飛ぶ
    air(s, f, r) { const t = (f + 0.6) / 7; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + rand(i, 1) * 0.3, d = 14 + (r - 10) * Math.sqrt(t) * (0.6 + 0.4 * rand(i, 2)); if (rand(i, 3) > 1.3 - t) continue; pane(s, [Math.cos(a) * d, Math.sin(a) * d, 10 + 34 * t * (1 - t) * (0.5 + rand(i, 4))], 5 + rand(i, 5) * 4, 7 + rand(i, 6) * 6, i, Math.sin(i + f * 1.4)); } } }),
  nova: D({ n: 9, fps: 17, turn: 1, reach: (r) => r + 10, up: 40, light: [[255, 232, 170], 0.3], // 外へ歩く灯の列。過ぎた跡の地に金の草が伏せる
    ground(s, f, r) { const d = r * Math.min(1, 0.16 + f * 0.13); for (let i = 0; i < 54; i++) { const a = i * 2.399, q = r * Math.sqrt((i + 0.5) / 54); if (q > d || q < d - r * 0.42) continue; s.line([Math.cos(a) * q, Math.sin(a) * q, 0], [Math.cos(a) * (q + 6), Math.sin(a) * (q + 6), 1], q > d - r * 0.2 ? HOLY[2] + G : HOLY[4], 1.6); } },
    air(s, f, r) { const d = r * Math.min(1, 0.16 + f * 0.13), n = 18; if (f > 7) return; for (const i of Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.sin(a / n * 6.283) - Math.sin(b / n * 6.283))) { const a = (i / n) * 6.283; if (f > 5 && i % 2) continue; drop(s, [Math.cos(a) * d, Math.sin(a) * d, 9 + (i % 2) * 3], 1.35 - f * 0.08); s.put([Math.cos(a) * d, Math.sin(a) * d, 1], HOLY[3], 0.5, 5, 1); } } }),
  bellfall: D({ n: 3, fps: 18, turn: 1, reach: (r) => r, up: 130, light: [[255, 226, 150], 0.12], ground(s, f, r) { const k = [0.5, 0.75, 1][f]; s.plane(0, 0, 0, r * 0.7 * k, (_x, _y, X, Y) => (dith(X, Y, 0.62) ? 0x120e08 : 0)); }, air(s, f) { s.model(bellModel(30, true, 0, false), [0, 0, [88, 50, 14][f]], 0, 1); } }),
  bellland: D({ n: 7, fps: 15, turn: 1, reach: (r) => r * 1.25, up: 60, light: [[255, 226, 150], 0.26], // 地に落ちた金の鐘が傾き、砕けて灯に戻る
    ground(s, _f, r) { cracks(s, r, 1, 7, 8, { wide: 2.6, lip: HOLY[3] }); },
    air(s, f, r) { if (f < 5) s.model(bellModel(30, true, [0, 0.2, 0.35, 0.35, 0.35][f], false), [0, 0, -4], 0.4, 1, [1, 1, 0.9, 0.6, 0.3][f]); if (f < 5) dust(s, 10, r * (0.5 + f * 0.13), 7, 0.9 - f * 0.18, 4, [HOLY[1], EARTH[0], EARTH[1], EARTH[2]]); if (f > 1) for (let i = 0; i < 8; i++) { const a = i * 0.8; s.put([Math.cos(a) * 12, Math.sin(a) * 12, 6 + f * 4 + i % 3 * 4], HOLY[1], 1, 2); } } }),
  warden: D({ n: 8, fps: 12, turn: 1, reach: () => 30, up: 56, light: [[200, 216, 240], 0.2], // 墓石が立ち、その前から影が起きる
    ground(s, f) { s.plane(0, 0, 0, 24, (x, y) => (Math.abs(x) < 9 && Math.abs(y) < 16 - f * 0.4 ? (Math.abs(x) > 7.5 || Math.abs(y) > 14 ? HOLY[3] + G : 0x0c0b10) : 0)); },
    air(s, f) { const h = 26 * at4(f, [0.4, 0.8, 1, 1, 1, 0.9, 0.5, 0.2]), [X, Y] = s.at([0, -16, 0]); for (let j = 0; j < h; j++) { const w = j > h - 7 ? 8 * Math.sqrt(Math.max(0, 1 - ((j - h + 7) / 7) ** 2)) : 8; for (let i = -Math.round(w); i <= w; i++) s.dot(Math.round(X + i), Math.round(Y - j), Math.abs(i) > w - 1.4 || j > h - 1.5 ? HOLY[2] : (i === 0 && j > h * 0.4 && j < h * 0.86) || (j === Math.round(h * 0.7) && Math.abs(i) < 4) ? HOLY[1] : 0x8a8676, i === 0 ? 1 : 0.3); } for (let i = 0; i < 7; i++) { const z = 3 + f * 5 + i * 3; if (z < 48) s.put([(rand(i, 3) - 0.5) * 18, (rand(i, 5) - 0.5) * 10, z], 0xdce6f4, 1, 1, 3); } } }),
  // ── 穢れ
  raise: D({ n: 8, fps: 12, turn: 1, reach: () => 34, up: 40, light: [[150, 190, 90], 0.16], // 土から骨の手が突き出る
    ground(s, _f) { s.plane(0, 0, 0, 24, (x, y, X, Y) => { const d = Math.hypot(x, y * 1.2) / 22; return d < 1 && dith(X, Y, 1.4 - d * 1.2) ? d < 0.5 ? ROT[5] : EARTH[3] : 0; }); cracks(s, 28, 1, 6, 3, { wide: 2.4, core: ROT[1] }); },
    air(s, f) { const k = at4(f, [0.3, 0.7, 1, 1, 1, 0.8, 0.5, 0.2]); [[-9, -5, 0], [6, -8, 1.4], [10, 5, 2.6], [-4, 8, 4], [0, 0, 5.2]].forEach(([x, y, a], i) => s.model(handModel(((f + i) % 3) * 0.4, Math.max(4, Math.round((i === 4 ? 17 : 12) * k))), [x, y, 0], a)); for (let i = 0; i < 6; i++) s.put([(rand(i, 6) - 0.5) * 32, (rand(i, 7) - 0.5) * 30, 4 + f * 4 * rand(i, 8)], ROT[1], 1, 1, 2); } }),
  lance: D({ n: 4, fps: 16, turn: 16, reach: () => 30, up: 34, ahead: 6, air(s, f) { for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.5; s.stroke([{ p: [6, 0, 14], w: 3 }, { p: [6 + Math.cos(a) * (10 + f * 5), Math.sin(a) * (10 + f * 5), 14 + Math.sin(i) * 6], w: 0.8 }], f < 2 ? BLOOD[i % 2] : BLOOD[2]); } spray(s, 10, [8, 0, 14], 0, 0.9, 26, 10, (f + 1) / 5, BLOOD, 2); } }),
  mireBurst: D({ n: 7, fps: 13, turn: 1, reach: (r) => r + 8, up: 44, air(s, f, r) { const t = (f + 0.5) / 7; for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.4; if (f < 6) tendril(s, [Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0], a, 24 * Math.sin(t * 3.1), 4, (i % 2 ? 1 : -1) * 0.7); } spray(s, 14, [0, 0, 4], 0, 3.14, r * 0.8, 20, t, ROT.slice(1), 5, 2.6); } }),
  bones: D({ n: 4, fps: 17, turn: 1, reach: () => 46, up: 32, air(s, f) { for (let i = 0; i < 12; i++) { const a = i * 0.5236, d = 12 + f * 8; shard(s, [Math.cos(a) * d, Math.sin(a) * d, 13], a, 9 - f, 2.6 - f * 0.3); } } }),
  shadow: D({ n: 6, fps: 15, turn: 1, reach: () => 34, up: 44, // 体の形の黒い布がほどける
    air(s, f) { const k = 1 - f * 0.17; for (let j = 0; j < 30; j++) { const w = (j < 7 ? 3.4 : j < 12 ? 6.5 : 6 + (j - 12) * 0.12) * (1 - f * 0.05); for (let i = -Math.ceil(w); i <= w; i++) if (Math.abs(i) <= w && rand(i + 20, j, f) < k) s.dot(Math.round(i + Math.sin(j * 0.4 + f) * f), j - 31, Math.abs(i) > w - 1.2 ? ROT[3] : 0x090a09); } for (let i = 0; i < 6; i++) tendril(s, [0, 0, 1], i * 1.05 + f * 0.3, 20 * Math.sin((f + 1) * 0.5), 4, 0.8); } }),
  shadowBurst: D({ n: 7, fps: 17, turn: 1, reach: (r) => r * 1.1, up: 54, seeds: 2, // 影から黒い棘が八方へ
    ground(s, _f, r) { s.plane(0, 0, 0, r * 0.75, (x, y, X, Y) => (dith(X, Y, 1.3 - Math.hypot(x, y) / (r * 0.6)) ? 0x0a0c0a : 0)); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1, 1.05, 1, 0.75, 0.45, 0.2]); for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].sort((a, b) => Math.sin(a * 0.571 + q) - Math.sin(b * 0.571 + q))) { const a = i * 0.571 + q, d = r * 0.3, l = r * (0.5 + 0.28 * rand(i, q)) * k, h = (20 + 16 * rand(i, q, 2)) * k; s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, 0], w: 9 }, { p: [Math.cos(a) * (d + l), Math.sin(a) * (d + l), h], w: 1 }], (t, e) => (e > 0.7 ? ROT[2] : t > 0.88 ? ROT[1] + G : 0x0b0d0b)); } } }),
  corpseburst: D({ n: 8, fps: 16, turn: 1, reach: (r) => r * 1.1, up: 64, seeds: 2, // 腹が裂け、あばらと腸が開く
    ground(s, f, r, q) { s.plane(0, 0, 0, r * 0.8, (x, y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.35 + 0.35 * noise(a * 3 + 20, 2, q)) * Math.min(1, 0.5 + f * 0.25)); return d < 1 ? d < 0.7 ? BLOOD[3] : noise(x * 0.3, y * 0.3, q) > 0.5 ? ROT[4] : BLOOD[2] : 0; }); },
    air(s, f, r, q) { const t = (f + 0.6) / 8; if (f < 5) for (let i = 0; i < 8; i++) { const a = i * 0.785 + q, o = Math.min(1, 0.4 + f * 0.3); s.stroke(Array.from({ length: 7 }, (_, j) => { const u = j / 6; return { p: [Math.cos(a) * (4 + u * 13 * o), Math.sin(a) * (4 + u * 13 * o), Math.sin(u * 2.2) * 15] as P3, w: 3.4 - u * 2 }; }), (u, e) => (e > 0.7 ? 0x241c12 : u > 0.7 ? BONE[0] : BONE[1])); } gore(s, t, r, q); if (f < 5) dust(s, 7, r * (0.25 + f * 0.13), 9, 0.85 - f * 0.18, q, [ROT[1], ROT[2], ROT[3], ROT[4]], 9); rocks(s, 7, 6, r, 34, 0.1 + t * 0.85, q, [0xb4544a, 0x7a2a28, 0x4a1618], 3); } }),
  shroud: D({ n: 6, fps: 12, turn: 1, reach: (r) => r, up: 40, air(s, f, r) { for (let i = 0; i < 9; i++) tendril(s, [Math.cos(i * 0.7) * 12, Math.sin(i * 0.7) * 12, 2], i * 0.7, r * 0.42 * Math.sin((f + 1) * 0.45), 5, 0.7); } }),
};
const HERB = [0xb6bc98, 0x8b9474, 0x646e54, 0x464e3c] as const;
const rainAt = (i: number, q: number, r: number): [number, number] => { const a = (i + rand(i, q, 91)) * 1.05 + q, d = r * Math.sqrt(0.08 + 0.85 * rand(i, q, 92)); return [Math.cos(a) * d, Math.sin(a) * d]; };

// ───── ふつうの一打（系統 × 三段）

const arcs = (list: readonly [number, number, number, number, number][], o: { w: number; n?: number; heavy?: boolean; z?: number }): Strike[] => list.map(([a0, a1, ky, kx, dz], i) => D({
  n: i === 2 ? 5 : 4, fps: i === 2 ? 20 : 24, turn: 32, reach: (r) => r + 6, up: 34, ahead: 10,
  air(s, f, r) { const last = i === 2, h = at4(f, [0.62, 1, 1, 1, 1]), t = at4(f, last ? [0, 0, 0.3, 0.58, 0.8] : [0, 0.12, 0.5, 0.78]), k = at4(f, [1, 1, 0.85, 0.6, 0.4]), w = o.w * (last ? 1.45 : 1); if (o.heavy) slash(s, { r: r * 0.94, w: w * 1.7, a0, a1, head: h, tail: t, z: (o.z ?? 13) + dz, kx, ky, ramp: [STEEL[3], STEEL[4], 0x1e2434, 0x161a26], keep: k * 0.9, seed: i + 8, glow: 0 }); slash(s, { r, w, a0, a1, head: h, tail: t, z: (o.z ?? 13) + dz, kx, ky, keep: k, seed: i, ramp: i === 1 && !o.heavy ? [STEEL[0], STEEL[1], STEEL[2], STEEL[3]] : STEEL }); if (last && f < 4) for (let j = 0; j < 7; j++) s.puff([Math.cos(-1 + j * 0.33) * r * 0.85, Math.sin(-1 + j * 0.33) * r * 0.85, 1], 4.5 - f, EARTH, 0.8 - f * 0.2, j); },
}));
/** 打ち物の跡：刃の光ではなく、鈍い灰色の塊が押した空気と土。 */
const blunt = (a0: number, a1: number, ky: number, dz: number): Strike => D({ n: 4, fps: 22, turn: 32, reach: (r) => r + 8, up: 34, ahead: 10,
  air(s, f, r) { const h = at4(f, [0.6, 1, 1, 1]), t = at4(f, [0.1, 0.3, 0.62, 0.84]), sg = a1 > a0 ? 1 : -1; for (let i = 0; i < 9; i++) { const u = t + (h - t) * (i / 8), a = a0 + (a1 - a0) * u, y = Math.sin(a) * r * 0.86; s.puff([Math.cos(a) * r * 0.86, y, 13 + dz + y * ky], 1.6 + 4.6 * (i / 8) * (1 - f * 0.12), [EARTH[0], EARTH[1], EARTH[2], EARTH[3]], i === 8 ? 1 : 0.35 + 0.5 * (i / 8) - f * 0.1, i); } const a = a0 + (a1 - a0) * h; if (f < 2) for (const o of [-0.34, 0, 0.34]) s.line([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 13 + dz], [Math.cos(a + sg * 0.3 + o) * r * 1.12, Math.sin(a + sg * 0.3 + o) * r * 1.12, 13 + dz], STONE[0], 2 - f * 0.6, 0.8); } });
export const SWINGS: Record<string, readonly Strike[]> = {
  sword: arcs([[-1.75, 1.15, -0.22, 0.06, 1], [1.5, -1.35, -0.2, 0, 0], [-1.75, 1.75, 0, 0, 0]], { w: 9 }),
  great: [...arcs([[-1.8, 1.4, -0.24, 0.05, 2], [1.7, -1.6, -0.18, 0, 0]], { w: 13, heavy: true }), STRIKES.leap],
  spear: [STRIKES.flurry, STRIKES.flurry, D({ ...STRIKES.pierce, reach: (r) => r + 14 })],
  mace: [blunt(-1.5, 0.9, -0.24, 4), blunt(1.3, -1, 0.2, -2), STRIKES.crush],
  bow: [STRIKES.volley, STRIKES.volley, STRIKES.volley],
  rite: [STRIKES.sending, STRIKES.sending, STRIKES.nova],
};
/** 両手武器の三段目：刃が地に食い込み、割れ目が前へ一筋走る。跳んで割る技（輪の板）とは別の絵にする。 */
SWINGS.great = [SWINGS.great[0], SWINGS.great[1], D({ n: 7, fps: 17, turn: 16, reach: (r) => r * 1.5, up: 60, ahead: 2,
  ground(s, _f, r) { s.stroke([{ p: [-r * 0.6, 0, 0], w: 3 }, { p: [0, 1, 0], w: 9 }, { p: [r * 0.6, -2, 0], w: 6 }, { p: [r * 1.25, 1, 0], w: 1 }], (_t, e) => (e > 0.74 ? EARTH[1] : e > 0.5 ? EARTH[3] : 0x0d0a07)); cracks(s, r * 0.7, 1, 6, 13, { wide: 2 }); },
  air(s, f, r) { if (f < 3) s.stroke(Array.from({ length: 14 }, (_, i) => { const a = 2.1 - (i / 13) * 2.3; return { p: [-r * 0.7 + Math.cos(a) * r * 1.15, 0, 6 + Math.sin(a) * 46] as P3, w: (i / 13) * [15, 11, 5][f] + 0.8 }; }), (t, e) => (f && rand(Math.floor(t * 26), f) < f * 0.2 ? 0 : e > 0.72 ? STEEL[3] : e > 0.4 ? STEEL[1] : STEEL[0] + G)); for (const [x, y, h] of [[-8, -7, 9], [2, 8, 13], [14, -8, 11], [24, 6, 8]] as const) s.stroke([{ p: [x, y, 0], w: 7 }, { p: [x + 3, y * 1.6, h * at4(f, [0.8, 1.2, 1.1, 0.9, 0.7, 0.4, 0.15])], w: 1.4 }], (t, e) => (e > 0.75 ? EARTH[4] : t > 0.65 ? EARTH[0] : EARTH[2])); rocks(s, 8, 6, r, 24, 0.1 + f * 0.14, 6); if (f < 5) dust(s, 7, r * (0.45 + f * 0.13), 8, 0.9 - f * 0.18, 5); } })];
/** 祭具の三段目：足元の灯が一度だけ円に起きる。 */
SWINGS.rite = [STRIKES.sending, STRIKES.sending, D({ n: 6, fps: 16, turn: 1, reach: (r) => r + 8, up: 30, light: [[255, 230, 160], 0.18], ground(s, f, r) { candles(s, 14, r * at4(f, [0.4, 0.7, 0.92, 1, 1, 1]), 1 - f * 0.12, f); } })];

// ───── 当たった手応え（傷の種類 × 体の作り）

/** 体から出る物：肉は血、骨は粉と欠片、鉄は火花、木は木片、霊は霧。 */
export type Stuff = 'flesh' | 'bone' | 'metal' | 'wood' | 'ghost';
const OUT: Record<Stuff, readonly number[]> = { flesh: BLOOD, bone: BONE, metal: [0xfff0c0, 0xffc860, 0xc87a30], wood: WOOD, ghost: [0xdce8f4, 0x9cb4cc, 0x5c7490] };
const hitArt = (wound: string, stuff: Stuff, big: boolean): Strike => { const L = big ? 1.55 : 1; return D({ n: big ? 6 : 4, fps: big ? 22 : 26, turn: 16, reach: () => (big ? 46 : 30), up: 34, down: 16, ahead: 8, seeds: 2,
  air(s, f, _r, q) {
    const t = (f + 0.5) / (big ? 6 : 4);
    if (wound === 'cut') { const w = at4(f, big ? [5, 6, 4, 2, 1] : [4, 3, 1.4, 0]); if (w) { const tilt = q ? 1 : -1; s.stroke([{ p: [-3, -13 * L * tilt, 8 * L], w: 0.6 }, { p: [1, 0, 1], w }, { p: [-3, 13 * L * tilt, -7 * L], w: 0.6 }], (_t, e) => (f > 1 ? (e > 0.5 ? BLOOD[2] : BLOOD[0]) : e > 0.6 ? BLOOD[1] : e > 0.3 ? STEEL[1] : STEEL[0] + G)); } }
    else if (wound === 'pierce') { if (f < 3) { s.stroke([{ p: [-13 * L, 0, 0], w: 0.8 }, { p: [3, 0, 0], w: 3.4 - f }, { p: [15 * L, 0, 0], w: 0.7 }], (_t, e) => (e > 0.55 ? NEEDLE[2] : NEEDLE[0] + G)); for (let i = 0; i < 5; i++) { const a = -0.5 + i * 0.25; s.line([8, 0, 0], [8 + Math.cos(a) * (9 + f * 5) * L, Math.sin(a) * (9 + f * 5) * L, (i - 2) * 2], NEEDLE[3], 1.4 - f * 0.3); } } }
    else if (wound === 'blunt') { const n = big ? 9 : 6; if (f < 3) for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.4, d0 = 4 + f * 4, d1 = (9 + f * 5) * L * (i % 2 ? 0.75 : 1.1); const p = (d: number): P3 => [0, Math.cos(a) * d, Math.sin(a) * d]; s.stroke([{ p: p(d0), w: 3.4 - f }, { p: p(d1), w: 0.8 }], f ? STONE[1] : STONE[0]); } dust(s, big ? 6 : 4, 6 + f * 4, 4.5 * L, 0.8 - f * 0.2, q, STONE, 0); }
    else if (wound === 'fire') { for (let i = 0; i < (big ? 6 : 4); i++) { const a = i * 1.6 + q; s.tongue([Math.cos(a) * 6 * L, Math.sin(a) * 6 * L, -7 + f * 3], (17 - f * 4) * L * (0.7 + 0.4 * rand(i, q)), 6 * L * (1 - f * 0.18), FIRE, rand(i, q, f), 0.2 * (i % 2 ? 1 : -1)); } spray(s, 6, [0, 0, 0], 0, 1.2, 24 * L, 14, t, [FIRE[1], FIRE[2], FIRE[4]], q, 1.6, 1); }
    else if (wound === 'holy') { for (let i = 0; i < (big ? 8 : 5); i++) { const a = i * (6.283 / (big ? 8 : 5)) + 0.3, d = (5 + f * 5) * L; if (rand(i, f, q) > 1.2 - t) continue; pane(s, [0, Math.cos(a) * d, Math.sin(a) * d], 4, 6 - f * 0.6, i, 0.3 * (i % 3 - 1)); } if (f < 2) for (let i = -6; i <= 6; i++) { s.put([0, i, 0], HOLY[0], 1); s.put([0, 0, i * 1.4], HOLY[0], 1); } }
    else { for (let i = 0; i < 4; i++) tendril(s, [0, 0, -4], i * 1.6 + q, 15 * L * Math.sin((f + 1) * 0.7), 3, i % 2 ? 0.8 : -0.8); spray(s, 7, [0, 0, 0], 0, 1.6, 20 * L, 12, t, ROT.slice(1), q, 2.2); }
    if (wound !== 'fire' && wound !== 'taint') spray(s, big ? 15 : 8, [2, 0, 1], 0, wound === 'blunt' ? 1.5 : wound === 'pierce' ? 0.35 : 0.8, (wound === 'pierce' ? 36 : 28) * L, 13 * L, t, OUT[stuff], q + 2, big ? 2.6 : 2, stuff === 'metal' ? 1 : 0);
    if (stuff === 'bone' && big) for (let i = 0; i < 4; i++) { const a = (rand(i, q, 3) - 0.5) * 2; shard(s, [Math.cos(a) * 26 * t, Math.sin(a) * 26 * t, 16 * t * (1 - t) * 3], a + f, 6, 2); }
  } }); };
for (const w of ['cut', 'pierce', 'blunt', 'fire', 'holy', 'taint']) for (const st of ['flesh', 'bone', 'metal', 'wood', 'ghost'] as const) for (const b of [0, 1]) STRIKES[`hit:${w}:${st}:${b}`] = hitArt(w, st, !!b);

// ───── 敵と場の出来事

/** 敵の刃の跡。主人公の青白い鋼と取り違えないよう、錆びた赤と骨の色にする。 */
const link = (s: Sheet, p: P3, flat: boolean, ramp: readonly number[]): void => { const [X, Y] = s.at(p), x = Math.round(X), y = Math.round(Y); for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) { const e = flat ? Math.abs(j) : Math.hypot(i / 1.5, j); if (flat ? e > 0.6 || Math.abs(i) > 2 : e > 2.2 || e < 0.9) { continue; } s.dot(x + i, y + j, j < 0 ? ramp[0] : j > 0 ? ramp[2] : ramp[1]); } };
const chainArt = (iron: boolean): Strike => D({ n: 5, fps: 13, turn: 64, reach: (r) => r + 8, up: 26, ahead: 30, air(s, f, r) { const k = at4(f, [0.7, 1, 1, 0.9, 0.7]), n = Math.round((r * k) / 5); for (let i = 1; i < n; i++) { const t = i / n, y = Math.sin(t * 7 + f) * (5 - f) * 0.7; if (f > 3 && rand(i, f) < 0.4) continue; if (iron) { s.put([t * r * k, y, 9], 0x141210, 0, 7, 5); link(s, [t * r * k, y, 10], i % 2 === 0, [0xb4b0a8, 0x76726c, 0x3c3a3a]); } } if (iron) s.stroke([{ p: [r * k - 4, 0, 10], w: 5 }, { p: [r * k + 4, 0, 10], w: 1.4 }], 0x9a968e); } });
Object.assign(STRIKES, {
  // 敵の刃：錆びた鉄の幅広い帯。刃の届く所から内へ厚く、通った道そのものを塗らずに筋で見せる
  foeswing: foeCut(1.1, 0.46), foewide: foeCut(1.7, 0.4),
  claws: D({ n: 5, fps: 18, turn: 16, reach: (r) => r + 6, up: 30, ahead: 8, air(s, f, r) { // 三本の爪あと。肉の色の溝が、上から下へ裂ける
    const h = at4(f, [0.55, 1, 1, 1, 1]), t = at4(f, [0, 0, 0.25, 0.5, 0.75]);
    for (let k = -1; k <= 1; k++) { const pts = Array.from({ length: 11 }, (_, i) => { const u = t + (h - t) * (i / 10), a = -0.75 + u * 1.5; return { p: [Math.cos(a) * (r * 0.72 + k * 7), Math.sin(a) * r * 0.72 + k * 2, 24 - u * 20] as P3, w: Math.sin((i / 10) * 3.1416) * (6 - f * 0.8) + 0.6 }; }); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x1c0c0c); s.stroke(pts, (u, e) => (e > 0.6 ? BLOOD[1] : u > 0.6 ? 0xf0d8c0 : BLOOD[0])); }
    if (f) spray(s, 7, [r * 0.7, 0, 12], 0, 1, r * 0.5, 10, f / 5, BLOOD, 3); } }),
  bite: D({ n: 5, fps: 18, turn: 16, reach: (r) => r + 8, up: 34, ahead: 8, air(s, f, r) { // 上下から閉じる牙
    const g = at4(f, [11, 4, 0, 0, 1]), x = r * 0.62; for (const v of [-1, 1]) for (let i = -3; i <= 3; i++) { const a = i * 0.3, l = 9 - Math.abs(i), p: P3 = [x + Math.cos(a) * 6 - 4, Math.sin(a) * 13, 12 + v * (g + l)]; if (f > 3 && i % 2) continue; s.stroke([{ p, w: 6 }, { p: [p[0], p[1], 12 + v * g * 0.6], w: 1.8 }], 0x1a120e); s.stroke([{ p, w: 4 }, { p: [p[0], p[1], 12 + v * g * 0.6], w: 0.8 }], (t) => BONE[t > 0.5 ? 0 : 1]); }
    if (f > 1) spray(s, 9, [x, 0, 12], 0, 2.4, r * 0.6, 12, (f - 1) / 4, BLOOD, 6); } }),
  lash: D({ n: 5, fps: 17, turn: 32, reach: (r) => r + 6, up: 34, ahead: 8, air(s, f, r) { // しなる枝の束。先の小枝が土を引っ掻く
    const a0 = -1 + at4(f, [0.3, 1, 1.6, 1.9, 2]); for (let k = 0; k < 3; k++) { if (f > 3 && k) continue; const pts = Array.from({ length: 10 }, (_, i) => { const u = i / 9, a = a0 - u * u * (0.9 - f * 0.14) + k * 0.12; return { p: [Math.cos(a) * r * u, Math.sin(a) * r * u, 20 * (1 - u) + k * 4 + 3] as P3, w: 5.4 * (1 - u) + 1 }; }); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x140e08); s.stroke(pts, (_u, e) => e > 0.62 ? 0x1c1612 : e > 0.3 ? 0x3a2e24 : 0x5c4a38); }
    for (let i = 0; i < 6; i++) { const a = a0 - 0.5 - i * 0.1; s.puff([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 2], 4.4 - f * 0.6, EARTH, 0.8 - f * 0.15, i); } } }),
  foechop: D({ n: 6, fps: 17, turn: 32, reach: (r) => r + 8, up: 56, ahead: 12, ground(s, _f, r) { s.stroke([{ p: [8, 0, 0], w: 4 }, { p: [r * 0.5, 2, 0], w: 11 }, { p: [r * 0.85, -2, 0], w: 6 }, { p: [r, 0, 0], w: 1 }], (_t, e) => (e > 0.76 ? EARTH[1] : e > 0.52 ? EARTH[3] : 0x0d0a07)); }, air(s, f, r) { if (f < 2) s.stroke(Array.from({ length: 12 }, (_, i) => { const a = 1.9 - (i / 11) * 1.9; return { p: [Math.cos(a) * r * 0.92, 0, 4 + Math.sin(a) * 48] as P3, w: (i / 11) * (13 - f * 6) + 0.6 }; }), (_t, e) => (e > 0.7 ? RUST[2] : e > 0.36 ? RUST[1] : RUST[0])); for (let i = 0; i < 6; i++) { const x = r * (0.25 + i * 0.13); s.stroke([{ p: [x, (i % 2 ? 7 : -7), 0], w: 6 }, { p: [x + 3, (i % 2 ? 11 : -11), (7 + 6 * rand(i, 3)) * at4(f, [0.8, 1.2, 1, 0.7, 0.4, 0.15])], w: 1.4 }], (t, e) => (e > 0.75 ? EARTH[4] : t > 0.6 ? EARTH[0] : EARTH[2])); } if (f < 5) for (let i = 0; i < 6; i++) s.puff([r * (0.2 + i * 0.15), (rand(i, 2) - 0.5) * 26, 3 + f * 2], 7 + f, EARTH, 0.85 - f * 0.17, i); } }),
  slam: D({ n: 7, fps: 16, turn: 1, reach: (r) => r * 1.25, up: 44, seeds: 3, ground(s, f, r, q) { cracks(s, r, at4(f, [0.7, 1]), 8, q + 21, { wide: 3.4 }); pit(s, r * 0.36, q + 2); }, air(s, f, r, q) { rocks(s, 9, r * 0.2, r, 20, 0.1 + f * 0.14, q + 4, STONE, 3); if (f < 6) dust(s, 11, r * (0.45 + f * 0.11), 8 + r * 0.04 + f, 0.95 - f * 0.16, q); } }),
  ring: D({ ...STRIKES.toll }),
  chain: chainArt(true),
  roots: D({ n: 9, fps: 11, turn: 1, reach: (r) => r + 10, up: 54, seeds: 3, ground(s, _f, r, q) { cracks(s, r, 1, 7, q + 40, { wide: 3 }); }, air(s, f, r, q) { const k = at4(f, [0.5, 1, 1.05, 1, 1, 0.9, 0.7, 0.4, 0.15]), n = Math.max(6, Math.round(r / 5)); for (let i = 0; i < n; i++) { const a = i * 2.4 + q, d = r * 0.82 * Math.sqrt((i + 0.4) / n), h = (16 + 18 * rand(i, q)) * k, x = Math.cos(a) * d, y = Math.sin(a) * d, b = a + 2; const pts = [0, 0.35, 0.7, 1].map((t) => ({ p: [x + Math.cos(b) * h * 0.4 * t * t, y + Math.sin(b) * h * 0.4 * t * t, h * Math.sin(t * 1.7)] as P3, w: 5 * (1 - t) + 1 })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 1.8 })), 0x18110a); s.stroke(pts, (t, e) => (e < 0.35 ? WOOD[0] : t > 0.8 ? WOOD[0] : WOOD[1])); } if (f < 3) dust(s, 6, r * 0.6, 6, 0.8 - f * 0.25, q); } }),
  rootring: D({ n: 9, fps: 9, turn: 1, reach: (r) => r + 10, up: 60, air(s, f, r) { const k = at4(f, [0.5, 1, 1, 1, 1, 1, 0.8, 0.5, 0.2]), n = Math.round(r / 3.4); for (const i of Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.sin(a / n * 6.283) - Math.sin(b / n * 6.283))) { const a = (i / n) * 6.283, d = r * (0.8 + 0.12 * rand(i, 1)), h = (26 + 16 * rand(i, 2)) * k, pts = [0, 0.5, 1].map((t) => ({ p: [Math.cos(a) * (d - h * 0.35 * t * t), Math.sin(a) * (d - h * 0.35 * t * t), h * t] as P3, w: 5.5 * (1 - t) + 1 })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 1.8 })), 0x18110a); s.stroke(pts, (_t, e) => (e < 0.4 ? WOOD[0] : WOOD[1])); } } }),
  gore: D({ ...STRIKES.corpseburst }),
  foeblast: D({ ...STRIKES.torch, reach: (r) => r * 1.35 }),
  rock: D({ n: 7, fps: 16, turn: 1, reach: (r) => r * 1.3, up: 40, seeds: 3, ground(s, _f, r, q) { pit(s, r * 0.6, q); cracks(s, r * 0.9, 1, 6, q, { wide: 2.4 }); }, air(s, f, r, q) { rocks(s, 6, 0, r * 0.35, 5, 0.3 + f * 0.05, q, STONE, 7); rocks(s, 10, r * 0.2, r * 1.1, 24, 0.1 + f * 0.14, q + 5, STONE, 3); if (f < 6) dust(s, 9, r * (0.5 + f * 0.12), 8 + f, 0.95 - f * 0.16, q, [STONE[0], STONE[1], STONE[2], STONE[3]]); } }),
  beam: D({ n: 5, fps: 18, turn: 64, reach: (r) => r + 6, up: 24, ahead: 20, light: [[190, 215, 255], 0.2], air(s, f, r) { const w = at4(f, [10, 8, 5, 3, 1.4]); s.stroke([{ p: [4, 0, 12], w: w * 0.5 }, { p: [r * 0.5, 0, 12], w }, { p: [r, 0, 12], w: w * 0.6 }], (t, e) => (rand(Math.floor(t * r * 0.4), f, 3) < f * 0.12 ? 0 : e > 0.72 ? 0x5a78b0 : e > 0.4 ? 0xa9c6ee : 0xf2f8ff + G)); for (let i = 0; i < r / 26; i++) { const x = 14 + i * 26, k = 5 - f; if (k > 0) for (let j = -k; j <= k; j++) { s.put([x, j, 12], 0xf2f8ff, 1); s.put([x, 0, 12 + j], 0xf2f8ff, 1); } } } }),
  ray: D({ n: 2, fps: 22, turn: 64, reach: (r) => r + 6, up: 24, ahead: 20, air(s, f, r) { for (let i = 0; i < r / 7; i++) { const x = 8 + i * 7, sg = (i + f) % 2 ? 1 : -1; s.stroke([{ p: [x, 4 * sg, 12], w: 1 }, { p: [x + 4, 0, 12], w: 4 }, { p: [x + 9, -4 * sg, 12], w: 1 }], (_t, e) => (e > 0.6 ? HOLY[3] : HOLY[f ? 1 : 0] + G)); } } }),
  bell: D({ n: 8, fps: 13, turn: 1, reach: (r) => r + 8, up: 40, ground: STRIKES.toll.ground! , air: (s, f, r, q) => { if (f < 5) STRIKES.toll.air!(s, f, r * (0.55 + f * 0.11), q); } }),
  // 号令に応えた者：目に赤い火が入り、足が土を掻く
  roused: D({ n: 7, fps: 10, turn: 1, reach: () => 20, up: 44, seeds: 3, air(s, f, _r, q) { const k = at4(f, [2, 5, 7, 6, 4, 2, 1]); for (const v of [-2.4, 1.4]) { s.put([v, 0, 19], f < 4 ? 0xffb090 : 0xd84a34, 1, 2, 2); s.stroke([{ p: [v + 1, 0, 20], w: 1.6 }, { p: [v + 1 + k * 0.5, 0, 20 + k], w: 0.6 }], 0xb83426 + G); } if (f < 4) for (let i = 0; i < 4; i++) s.puff([(i - 1.5) * 5, 2, 1 + f], 3.2 - f * 0.5, EARTH, 0.8 - f * 0.18, i + q); } }),
  horn: D({ n: 7, fps: 12, turn: 1, reach: () => 40, up: 62, air(s, f) { for (let i = 0; i < 9; i++) { const a = -2.6 + i * 0.26 * 1.25, d = 10 + f * 4.6, w = 4 - f * 0.4; const p = (o: number): P3 => [Math.cos(a) * (d + o), 0, 24 - Math.sin(a) * (d + o) * 0.9]; if ((i + f) % 3 === 0) continue; const q = s.angle; void q; s.stroke([{ p: p(0), w }, { p: p(6), w: 1 }], f < 3 ? 0xd8674a : f < 5 ? 0x9a3a30 : 0x5c2420); } } }),
  kill: D({ n: 7, fps: 13, turn: 16, reach: () => 40, up: 40, seeds: 3, air(s, f, _r, q) { const t = (f + 0.5) / 7; for (let i = 0; i < 7; i++) { const a = i * 0.9 + q; s.puff([Math.cos(a) * (6 + f * 2.5), Math.sin(a) * (6 + f * 2.5), 5 + f * 3.4 + rand(i, q) * 8], 7 + f * 0.6, [0x5c5650, 0x423e3a, 0x2c2a28, 0x1c1b1a], 0.95 - f * 0.15, i + q); } spray(s, 9, [0, 0, 12], 0, 0.9, 34, 22, t, [0x8a8070, 0x5a5044, 0x342e28], q, 2.2); } }),
  vanish: D({ n: 7, fps: 13, turn: 1, reach: () => 26, up: 50, seeds: 2, air(s, f, _r, q) { for (let j = 0; j < 34; j += 1) for (let i = -8; i <= 8; i++) { const w = j < 8 ? 4 : 7; if (Math.abs(i) > w || rand(i + 20, j + (f >> 1), q) < 0.3 + f * 0.12) continue; const dx = Math.round(Math.sin(j * 0.35 + f * 0.8) * f * 1.2); s.dot(i + dx, -2 - j - f * 2, j % 5 === 0 ? 0xd6e0ec : 0x7e90a8, j % 5 === 0 ? 0.6 : 0.2); } } }),
  stagger: D({ n: 5, fps: 14, turn: 1, reach: () => 24, up: 50, air(s, f) { for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.2, d0 = 8 + f * 3, d1 = d0 + 9 - f * 1.5; s.stroke([{ p: [Math.cos(a) * d0, 0, 26 + Math.sin(a) * d0 * 0.8], w: 3 - f * 0.45 }, { p: [Math.cos(a) * d1, 0, 26 + Math.sin(a) * d1 * 0.8], w: 0.8 }], f < 2 ? 0xf6ecd2 : 0xb8a888); } } }),
  spark: D({ n: 5, fps: 24, turn: 16, reach: () => 34, up: 34, seeds: 3, ahead: 6, light: [[255, 226, 160], 0.2], air(s, f, _r, q) { spray(s, 16, [9, 0, 14], 0, 1.3, 30, 14, (f + 0.5) / 5, [0xfff6d8, 0xffd070, 0xd08030], q, 1.7, 1); if (f < 2) for (let i = -7; i <= 7; i++) { const w = 7 - f * 3; if (Math.abs(i) > w) continue; s.put([9, i, 14 + i], 0xffffff, 1); s.put([9, i, 14 - i], 0xffffff, 1); } } }),
  puffs: D({ n: 6, fps: 14, turn: 16, reach: (r) => r + 12, up: 26, seeds: 3, air(s, f, r, q) { dust(s, 6, r * (0.4 + f * 0.12), 5 + r * 0.05, 0.85 - f * 0.15, q); } }),
  dodge: D({ n: 6, fps: 16, turn: 16, reach: () => 34, up: 18, air(s, f) { for (let i = 0; i < 6; i++) s.puff([-6 - f * 3 - i * 3, (rand(i, 2) - 0.5) * 18, 2 + f], 5.5 - Math.abs(i - 2) * 0.6, EARTH, 0.85 - f * 0.16, i); } }),
  debris: D({ n: 8, fps: 14, turn: 1, reach: () => 48, up: 50, seeds: 2, air(s, f, _r, q) { const t = (f + 0.5) / 8; for (let i = 0; i < 11; i++) { const a = i * 0.6 + q, d = 38 * t * (0.4 + 0.6 * rand(i, q)), z = 70 * t * (1 - t) * (0.5 + rand(i, q, 2)), b = a + f * 0.8; s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, z], w: 3.4 }, { p: [Math.cos(a) * d + Math.cos(b) * 9, Math.sin(a) * d + Math.sin(b) * 9, z + 3], w: 2.4 }], i % 4 === 0 ? 0x6c6e74 : WOOD[i % 3]); } if (f < 6) dust(s, 8, 10 + f * 4, 8, 0.9 - f * 0.16, q); } }),
  shards: D({ n: 7, fps: 16, turn: 1, reach: () => 34, up: 34, seeds: 2, air(s, f, _r, q) { rocks(s, 11, 2, 28, 16, 0.1 + f * 0.14, q, [0xc09070, 0x8a5a40, 0x54342a], 3); if (f < 3) dust(s, 4, 8, 6, 0.6 - f * 0.2, q); } }),
  // 落ちた星の石：黒い石が床に刺さり、割れ目から青白い光が抜けて冷める
  starfall: D({ n: 8, fps: 15, turn: 1, reach: (r) => r * 1.35, up: 92, seeds: 3, light: [[170, 205, 255], 0.24],
    ground(s, f, r, q) { pit(s, r * 0.55, q); cracks(s, r * 0.95, 1, 7, q + 9, { wide: 2.8, ...(f < 5 ? { core: f < 3 ? 0xdcecff : 0x7f9cd0 } : {}) }); },
    air(s, f, r, q) {
      if (f < 2) s.stroke([{ p: [-16, 0, 88], w: 1 }, { p: [-6, 0, 40], w: 5 - f * 2 }, { p: [0, 0, 6], w: 9 - f * 4 }], (_t, e) => (e > 0.66 ? 0x5a78b0 : e > 0.34 ? 0xa9c6ee : 0xf4f9ff + G));
      const h = at4(f, [12, 15, 15, 14, 13, 12, 9, 5]); s.stroke([{ p: [0, 0, 0], w: 13 }, { p: [-1, 0, h * 0.6], w: 11 }, { p: [-3, 0, h], w: 4 }], (t, e) => (e > 0.74 ? 0x14121c : f < 5 && rand(Math.floor(t * 7), q) < 0.4 && e < 0.3 ? 0xb8d2f6 + G : e > 0.3 ? 0x34313f : 0x6a6580));
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + q, d = r * (0.3 + f * 0.1), l = 7 - f * 0.8; if (l > 1) s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, 2 + f * 2], w: 3 - f * 0.3 }, { p: [Math.cos(a) * (d + l), Math.sin(a) * (d + l), 6 + f * 3], w: 0.7 }], f < 3 ? 0xe4f0ff + G : 0x7f9cd0); }
      rocks(s, 6, r * 0.2, r, 20, 0.1 + f * 0.12, q + 2, STONE, 2); if (f < 5) dust(s, 7, r * (0.4 + f * 0.1), 6, 0.7 - f * 0.12, q, STONE);
    } }),
  // 太鼓の一打で、地の下のあばらが突き上がる：曲がった骨が輪の内から立ち、土を割って沈む
  ribrise: D({ n: 8, fps: 15, turn: 1, reach: (r) => r * 1.1 + 6, up: 52, seeds: 3,
    ground(s, f, r, q) { cracks(s, r * 0.9, at4(f, [0.6, 1]), 6, q + 51, { wide: 2.8 }); },
    air(s, f, r, q) { const k = at4(f, [0.55, 1.08, 1, 1, 0.92, 0.7, 0.4, 0.15]), n = Math.max(5, Math.round(r / 5)), all = Array.from({ length: n }, (_, i) => { const a = i * 2.4 + q, d = r * 0.78 * Math.sqrt((i + 0.4) / n); return { a, x: Math.cos(a) * d, y: Math.sin(a) * d, h: (20 + 18 * rand(i, q, 81)) * k }; }).sort((p, o) => p.y - o.y);
      for (const { a, x, y, h } of all) { const pts = [0, 0.35, 0.7, 1].map((t) => ({ p: [x + Math.cos(a) * h * 0.34 * Math.sin(t * 2.6), y + Math.sin(a) * h * 0.34 * Math.sin(t * 2.6), h * t] as P3, w: 4.6 * (1 - t) + 1 })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 1.8 })), 0x1c1810); s.stroke(pts, (t, e) => (e > 0.6 ? BONE[2] ?? BONE[1] : t > 0.7 || e < 0.25 ? BONE[0] : BONE[1])); }
      if (f < 5) dust(s, 7, r * (0.4 + f * 0.1), 6 + f, 0.8 - f * 0.15, q); } }),
  // 冷えた星の光が弾ける：白い芯から長短の棘が開き、霜の輪を残して消える
  starnova: D({ n: 8, fps: 16, turn: 1, reach: (r) => r * 1.15 + 6, up: 60, seeds: 2, light: [[170, 205, 255], 0.3],
    ground(s, f, r, q) { cracks(s, r * 0.8, at4(f, [0.5, 1]), 8, q + 3, { wide: 2.2, lip: 0x7f9cd0, ...(f < 4 ? { core: 0xdcecff } : {}) }); const n = Math.round(r / 2.6), d = r * at4(f, [0.4, 0.7, 0.9, 0.98, 1, 1, 1, 1]); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, e = d * (0.94 + 0.08 * rand(i, q)), l = 3 + 5 * rand(i, q, 2); if (rand(i, f, q) < f * 0.11) continue; s.line([Math.cos(a) * e, Math.sin(a) * e, 0], [Math.cos(a) * (e - l), Math.sin(a) * (e - l), 0], f < 4 ? 0xb8d2f6 + G : 0x5a78b0, 1.6); } },
    air(s, f, r, q) { const k = at4(f, [0.35, 0.8, 1, 1, 0.95, 0.9]), n = 18; if (f > 5) return; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rand(i, q) * 0.2, d1 = r * k * (i % 3 === 0 ? 1 : 0.5 + 0.25 * rand(i, q, 1)), d0 = d1 * at4(f, [0, 0.1, 0.35, 0.6, 0.78, 0.9]), z = 12 + (i % 2) * 5; s.stroke([{ p: [Math.cos(a) * d0, Math.sin(a) * d0, z], w: 1 }, { p: [Math.cos(a) * (d0 * 0.6 + d1 * 0.4), Math.sin(a) * (d0 * 0.6 + d1 * 0.4), z], w: 6 - f }, { p: [Math.cos(a) * d1, Math.sin(a) * d1, z * 0.5], w: 0.6 }], (_t, e) => (e > 0.66 ? 0x5a78b0 : e > 0.36 ? 0xa9c6ee : 0xf4f9ff + G)); } } }),
  // 星の側の者が回す光。金の灯の筋（ray）と違い、青白い束が途切れずに走る
  coldray: D({ n: 2, fps: 22, turn: 64, reach: (r) => r + 6, up: 24, ahead: 20, air(s, f, r) { const m = Math.max(3, Math.round(r / 16)); s.stroke(Array.from({ length: m + 1 }, (_, i) => ({ p: [8 + (i / m) * (r - 8), ((i + f) % 2 ? 1 : -1) * 1.1, 12] as P3, w: i === 0 ? 3 : 7 + ((i + f) % 3) })), (_t, e) => (e > 0.74 ? 0x3c5488 : e > 0.42 ? 0x8fb2e6 : 0xf4f9ff + G)); for (let i = 0; i < r / 34; i++) { const x = 20 + i * 34 + f * 12, d = (i + f) % 2 ? 1 : -1; s.line([x, 5 * d, 12], [x + 7, 9 * d, 15], 0xb8d2f6 + G, 1.4); } } }),
  // 岩の目に沿って、床が一筋に割れる。割れ目の両側で石の板が跳ね、奥から手前へ順に沈む
  crackline: D({ n: 8, fps: 15, turn: 32, reach: (r) => r + 10, up: 34, ahead: 10,
    ground(s, f, r) { const k = at4(f, [0.6, 1]), m = Math.max(4, Math.round(r / 22)), pts = Array.from({ length: m + 1 }, (_, i) => ({ p: [(i / m) * r * k, (rand(i, 5) - 0.5) * 11 * (i ? 1 : 0), 0] as P3, w: 9 * (1 - (i / m) ** 2) + 2 })); s.stroke(pts, (_t, e) => (e > 0.76 ? STONE[1] : e > 0.5 ? STONE[3] : 0x0c0a09)); for (let i = 1; i < m; i++) { const p = pts[i].p, d = i % 2 ? 1 : -1; s.stroke([{ p, w: 3 }, { p: [p[0] + 9, p[1] + d * (9 + rand(i, 6) * 7), 0], w: 0.8 }], 0x14110e); } },
    air(s, f, r) { const m = Math.round(r / 19); for (let i = 0; i < m; i++) { const x = ((i + 0.6) / m) * r, d = i % 2 ? 1 : -1, t = f - (i / m) * 1.6; if (t < 0) continue; const h = Math.max(0, Math.sin(Math.min(3.14, (t + 0.4) * 0.62))) * (9 + rand(i, 8) * 9); if (h < 1) continue; s.stroke([{ p: [x, d * 5, 0], w: 7 }, { p: [x + 3, d * (8 + h * 0.3), h], w: 3 }], (u, e) => (e > 0.7 ? STONE[3] : u > 0.6 ? STONE[0] : STONE[1])); if (f < 5) s.puff([x, d * 9, 3 + f], 5.4 - f * 0.7, STONE, 0.75 - f * 0.14, i); } } }),
  rise: D({ n: 8, fps: 12, turn: 1, reach: () => 28, up: 36, seeds: 2, ground(s, _f, _r, q) { pit(s, 13, q); cracks(s, 22, 1, 6, q, { wide: 2.4 }); }, air(s, f, _r, q) { rocks(s, 9, 6, 24, 20, 0.05 + f * 0.13, q, EARTH, 3); if (f < 6) dust(s, 6, 9 + f * 2, 6, 0.85 - f * 0.14, q); } }),
  water: D({ n: 6, fps: 15, turn: 1, reach: () => 28, up: 34, air(s, f) { spray(s, 16, [0, 0, 2], 0, 3.14, 22, 22, (f + 0.5) / 6, [0xdceaea, 0x94b0b4, 0x54747c], 2, 2.2); } }),
  flare: D({ n: 12, fps: 12, turn: 1, reach: () => 40, up: 150, light: [[255, 210, 130], 0.5], air(s, f) { const k = Math.sin(((f + 1) / 13) * 3.1416); for (let i = 0; i < 9; i++) { const a = i * 0.7; s.tongue([Math.cos(a) * 11 * k, Math.sin(a) * 11 * k, 0], (60 + 60 * rand(i, 3)) * k, 12 * k + 2, FIRE, rand(i, f), 0.05 * (i % 2 ? 1 : -1)); } spray(s, 18, [0, 0, 50], 0, 3.14, 34, 50, (f + 0.5) / 12, [FIRE[0], FIRE[1], FIRE[2]], 5, 2, 1); } }),
  candles: D({ n: 9, fps: 11, turn: 1, reach: (r) => r + 6, up: 26, light: [[255, 220, 150], 0.1], air(s, f, r) { candles(s, Math.max(7, Math.round(r / 3.4)), r, at4(f, [0.4, 0.8, 1, 1, 1, 1, 0.7, 0.4, 0.2]), f); } }),
  crown: D({ n: 11, fps: 12, turn: 1, reach: () => 34, up: 70, light: [[255, 226, 160], 0.35], air(s, f) { for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + f * 0.12, z = 4 + f * 5.4 + (i % 2) * 4, d = 20 - f * 0.6; if (f > 7 && i % 2) continue; drop(s, [Math.cos(a) * d, Math.sin(a) * d, z], 1.1 - f * 0.05); } } }),
  heal: D({ n: 8, fps: 12, turn: 1, reach: () => 18, up: 50, air(s, f) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4, z = 4 + f * 4 + i * 2.2; if (rand(i, f) < f * 0.1) continue; const p: P3 = [Math.cos(a) * 11, Math.sin(a) * 9, z]; s.put(p, 0x5f7a34, 0, 5, 3); s.put([p[0], p[1], z + 1], 0xb8d47c, 0.7, 3, 1); s.put([p[0], p[1], z + 2.4], 0x86a850, 0.5, 1, 3); } } }),
  bloodpay: D({ n: 5, fps: 16, turn: 1, reach: () => 20, up: 40, air(s, f) { for (let i = 0; i < 9; i++) { const a = i * 0.7, d = 15 - f * 3; s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, 12 + f * 2], w: 2.4 }, { p: [Math.cos(a) * (d + 5), Math.sin(a) * (d + 5), 10 + f * 2], w: 0.7 }], BLOOD[i % 2]); } } }),
  hurt: D({ n: 6, fps: 18, turn: 16, reach: () => 42, up: 40, seeds: 3, ahead: 6, air(s, f, _r, q) { spray(s, 20, [0, 0, 15], 0, 0.9, 34, 16, (f + 0.5) / 6, BLOOD, q, 2.8); if (f < 3) s.stroke([{ p: [-4, -11, 22], w: 0.7 }, { p: [2, 0, 15], w: 4 - f }, { p: [-4, 11, 8], w: 0.7 }], (_t, e) => (e > 0.5 ? BLOOD[2] : BLOOD[0])); } }),
  soot: D({ n: 9, fps: 10, turn: 1, reach: () => 34, up: 70, seeds: 2, air(s, f, _r, q) { for (let i = 0; i < 9; i++) s.puff([(rand(i, q) - 0.5) * 30, (rand(i, q, 2) - 0.5) * 30, 6 + f * 5 + rand(i, q, 3) * 14], 6 + f * 0.8, SMOKE, 0.9 - f * 0.1, i); } }),
  grab: D({ n: 8, fps: 12, turn: 1, reach: () => 30, up: 50, air(s, f) { for (let i = 0; i < 9; i++) tendril(s, [Math.cos(i * 0.7) * 17, Math.sin(i * 0.7) * 17, 0], i * 0.7 + 3.14, 34 * Math.sin((f + 1) * 0.36), 5, i % 2 ? 0.5 : -0.5); } }),
  dressfire: D({ n: 6, fps: 15, turn: 1, reach: (r) => r + 4, up: 36, seeds: 2, light: [[255, 150, 60], 0.24], air(s, f, r, q) { flames(s, Math.round(6 + r / 8), r * 0.9, 20 * (1 - f * 0.13), f, q); } }),
  dressholy: D({ n: 6, fps: 14, turn: 1, reach: (r) => r + 4, up: 40, seeds: 2, light: [[255, 230, 160], 0.2], air(s, f, r, q) { const n = Math.round(5 + r / 12); for (let i = 0; i < n; i++) { const a = i * 2.4 + q, d = r * 0.9 * Math.sqrt((i + 0.5) / n); if (rand(i, f) < f * 0.14) continue; drop(s, [Math.cos(a) * d, Math.sin(a) * d, 6 + f * 3], 0.85); } } }),
  dresstaint: D({ n: 6, fps: 14, turn: 1, reach: (r) => r + 4, up: 34, seeds: 2, air(s, f, r, q) { const n = Math.round(4 + r / 14); for (let i = 0; i < n; i++) { const a = i * 2.4 + q, d = r * 0.85 * Math.sqrt((i + 0.5) / n); tendril(s, [Math.cos(a) * d, Math.sin(a) * d, 0], a, 20 * Math.sin((f + 1) * 0.45), 3.4, i % 2 ? 0.8 : -0.8); } } }),
} satisfies Record<string, Strike>);
