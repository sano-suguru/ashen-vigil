// 技と一打の絵。一つの技に一つの絵を持たせ、光を消しても、名前を隠しても、何が起きたかを言えるようにする（設計書「描画」）。
// 色と形の決まり：斬＝青白い鋼の三日月と血／突＝白い芯の針と穂先／打＝土と石と黒いひび／火＝舌の形の炎と黒煙／聖＝象牙と金の、鐘・灯・硝子の形／穢＝病んだ緑と黒の、骨と触手。
import { GLOW, Sheet, dith, noise, rand, sizeOf, type P3 } from './cels';
import { bellModel, censerModel, chimeModel, handModel, jawModel, penitentFlail, ribModel } from '../art/stack/fxprops';

const G = GLOW;
export const STEEL = [0xf4f9ff, 0xc6d6ea, 0x8399b8, 0x4c5f80, 0x28334a] as const, BLOOD = [0xc23a34, 0x8c2220, 0x5a1516, 0x340c0e] as const;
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
  /** 技の向きによらず、画面の手前（正）か奥（負）へ並べる量。体を前後から挟む絵に使う。 */
  front?: number;
  /** 揺らぎの種の数（同じ絵が並んで見えないように）。 */
  seeds?: number;
  /** 薄く添える光。 */
  light?: readonly [readonly [number, number, number], number];
}

// ───── 部品

interface Slash { r: number; w: number; a0: number; a1: number; head: number; tail: number; z?: number; kx?: number; ky?: number; ramp?: readonly number[]; keep?: number; seed?: number; glow?: number; /** 弧の中心をずらす（体のまわりでなく、前へ流れる刃に使う）。 */ cx?: number; cy?: number }
/** 刃の通った跡。外の縁が刃で、内側は速さの筋になって切れる。 */
export function slash(s: Sheet, o: Slash): void {
  const { r, w, a0, a1, head, tail } = o, span = Math.abs(a1 - a0), sg = a1 > a0 ? 1 : -1, R = o.ramp ?? STEEL, keep = o.keep ?? 1, sd = o.seed ?? 0, gl = o.glow ?? 1, cx = o.cx ?? 0, cy = o.cy ?? 0;
  s.plane(o.z ?? 13, o.kx ?? 0, o.ky ?? 0, r + 1 + Math.hypot(cx, cy), (x, y) => {
    x -= cx; y -= cy;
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
/** 一つの石くれ。五つの面で切った角のある塊で、上の面だけ明るい。どれも同じ菱形だと、きらめきの印に見える。 */
export function chip(s: Sheet, X: number, Y: number, k: number, q: number, ramp: readonly number[]): void {
  const cut = Array.from({ length: 5 }, (_, i) => { const a = i * 1.257 + rand(i, q, 16) * 0.9; return [Math.cos(a), Math.sin(a), k * (0.6 + 0.45 * rand(i, q, 17))] as const; }), R = Math.ceil(k * 1.3) + 1;
  for (let j = -R; j <= R; j++) for (let u = -R; u <= R; u++) { let m = Infinity; for (const [c, n, d] of cut) m = Math.min(m, d - u * c - j * n); if (m < (k > 1.5 ? -1 : 0)) continue; s.dot(Math.round(X + u), Math.round(Y + j), m < 0 ? 0x14110e : j + u * 0.4 < -k * 0.15 ? ramp[0] : j < k * 0.4 ? ramp[1] : ramp[2]); }
}
/** 跳ね上がる石くれの群れ。 */
export function rocks(s: Sheet, n: number, r0: number, r1: number, rise: number, t: number, q: number, ramp: readonly number[] = STONE, big = 4): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rand(i, q, 11), v = r0 + (r1 - r0) * (0.4 + 0.6 * rand(i, q, 12)) * t, h = rise * (0.4 + 0.8 * rand(i, q, 13)), z = Math.max(0, 4 * h * t * (1 - t * 1.05)), [X, Y] = s.at([Math.cos(a) * v, Math.sin(a) * v, z + 1]);
    chip(s, X, Y, Math.max(1, big * (0.4 + 0.7 * rand(i, q, 14))), i + q * 17, ramp);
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
/** 打ち終わった跡：掘り返された明るい土。黒い窪みを残すと、次に落ちて来る物の影（予兆）に見える。 */
export const turned = (s: Sheet, r: number, q: number, ramp: readonly number[] = EARTH): void => s.plane(0, 0, 0, r * 1.2, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.72 + 0.5 * noise(Math.cos(a) * 2 + 7, Math.sin(a) * 2 + 7, q))); if (d > 1) return 0; const v = noise(X * 0.3 + 40, Y * 0.5 + 40, q); return d > 0.78 && v < 0.5 ? 0 : v > 0.62 ? ramp[0] : v > 0.36 ? ramp[1] : ramp[2]; });
/** 叩き潰された丸い窪み。奥の壁に光が当たり、段になって沈む。縁の石は外へ傾いて起きる。 */
function bowl(s: Sheet, r: number, q: number): void {
  s.plane(0, 0, 0, r * 1.2, (x, y, X, Y) => {
    const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.94 + 0.12 * noise(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5, q))), v = (x * s.s + y * s.c) / r; // v は画面の手前ほど大きい
    if (d > 1.12) return 0; if (d > 0.95) return rand(Math.floor(a * 9), q) < 0.78 ? (v < 0 ? STONE[2] : STONE[1]) : 0;
    const step = d > 0.72 ? 0 : d > 0.45 ? 1 : 2, lit = v < -0.1 ? 1 : 0; if (Math.abs(d - 0.72) < 0.035 || Math.abs(d - 0.45) < 0.035) return v < 0 ? STONE[2] : 0x0a0908;
    return step === 2 ? (dith(X, Y, 0.4) ? 0x1a1714 : 0x0c0a09) : step === 1 ? (lit ? 0x322d27 : 0x14110f) : lit ? 0x47403a : 0x221e1a; });
}
/** 干上がった泥のように割れた地の板。板ごとに持ち上がり方が違う。ひびが放射に走る絵とは、板の継ぎ目が全面にあることで分かれる。 */
function plates(s: Sheet, r: number, f: number, q: number): void {
  const g = 15, at = (i: number, j: number): [number, number] => [(i + 0.15 + 0.7 * rand(i, j, q)) * g, (j + 0.15 + 0.7 * rand(i, j, q + 1)) * g];
  s.plane(0, 0, 0, r, (x, y, X, Y) => {
    let a = 1e9, b = 1e9, ci = 0, cj = 0, bx = 0, by = 0; const i0 = Math.floor(x / g), j0 = Math.floor(y / g);
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const p = at(i, j), d = Math.hypot(x - p[0], y - p[1]); if (d < a) { b = a; a = d; ci = i; cj = j; bx = p[0]; by = p[1]; } else if (d < b) b = d; }
    const far = Math.hypot(bx, by) / r, lift = rand(ci, cj, q + 2) - far * 0.55 - Math.max(0, f - 1) * 0.16 + 0.25; if (far > 0.97 || lift < 0.08) return 0;
    const gap = b - a, v = ((x - bx) * s.s + (y - by) * s.c) / g; if (gap < 2.6 * Math.min(1, 0.5 + lift)) return 0x0d0a08; if (gap < 5 && v < 0) return EARTH[0]; if (gap < 5 && v > 0.12) return EARTH[4];
    return lift > 0.45 ? (dith(X, Y, 0.35) ? EARTH[0] : EARTH[1]) : dith(X, Y, 0.5) ? EARTH[2] : EARTH[1]; });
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
export function flames(s: Sheet, n: number, r: number, h: number, f: number, q: number, k = 1, inner = 0): void {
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
function candles(s: Sheet, n: number, r: number, k: number, f: number): void { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.2 * rand(i, 3), x = Math.cos(a) * r, y = Math.sin(a) * r, h = (6 + 8 * rand(i, 4)) * Math.max(0.2, k); s.stroke([{ p: [x - 2.6, y, 0], w: 2.4 }, { p: [x + 2.6, y, 0], w: 2.4 }], 0x9a8258); s.stroke([{ p: [x, y, -0.5], w: 5.4 }, { p: [x, y, h + 0.6], w: 5 }], 0x2e2214); s.stroke([{ p: [x, y, 0], w: 3.6 }, { p: [x, y, h], w: 3.4 }], (_t, e) => (e < 0.3 ? 0xfff4dc : e < 0.72 ? 0xdccba4 : 0x9a8258)); if (k > 0.35) s.tongue([x, y, h + 1], 9 * k, 4.4, WAXFIRE, rand(i, f)); } }
/** 一本の骨：両端に二つずつの関節の膨らみがあり、胴が細く反る。まっすぐな棒にすると、杭にしか見えない。 */
export function bone(s: Sheet, c: P3, d: P3, len: number, w = 2.6, bow = 1.6): void {
  const [x0, y0] = s.at([c[0] - (d[0] * len) / 2, c[1] - (d[1] * len) / 2, c[2] - (d[2] * len) / 2]), [x1, y1] = s.at([c[0] + (d[0] * len) / 2, c[1] + (d[1] * len) / 2, c[2] + (d[2] * len) / 2]), L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L, k = w / 2;
  const ball = (x: number, y: number, r: number, ink: boolean): void => { const R = Math.ceil(r + 1); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) <= r + (ink ? 1 : 0)) s.dot(Math.round(x + i), Math.round(y + j), ink ? 0x1a1610 : j < -r * 0.2 ? BONE[0] : j < r * 0.5 ? BONE[1] : BONE[2]); };
  for (const ink of [true, false]) { const n = Math.max(3, Math.ceil(L)); for (let i = 0; i <= n; i++) { const t = i / n, b = Math.sin(t * 3.1416) * bow; ball(x0 + (x1 - x0) * t + nx * b, y0 + (y1 - y0) * t + ny * b, k * (0.62 + 0.5 * Math.abs(t * 2 - 1) ** 2), ink); } if (L > w * 1.5) for (const [x, y] of [[x0, y0], [x1, y1]]) for (const g of [-1, 1]) ball(x + nx * g * k * 0.95, y + ny * g * k * 0.95, k * 0.95, ink); }
}
export const HEMP = [0xd8bc84, 0xa8854e, 0x74562e, 0x2a1c10] as const;
/** 撚った縄。斜めの撚り目が道のりに沿って並ぶ（横縞にすると鎖に見える）。 */
export function twine(s: Sheet, pts: readonly P3[], half: number): void {
  const q = pts.map((p) => s.at(p)), len = [0]; for (let i = 1; i < q.length; i++) len[i] = len[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  const R = Math.ceil(half + 1);
  for (const ink of [true, false]) for (let i = 1; i < q.length; i++) { const [ax, ay] = q[i - 1], [bx, by] = q[i], L = len[i] - len[i - 1] || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
    for (let u = 0; u <= L; u += 0.5) { const x = ax + ux * u, y = ay + uy * u; for (let d = -R; d <= R; d += 0.5) { const m = Math.abs(d); if (ink ? m > half + 1 : m > half) continue; const w = (((len[i - 1] + u + d * 1.3) % 5) + 5) % 5; s.dot(Math.round(x - uy * d), Math.round(y + ux * d), ink || w < 1 ? HEMP[3] : d * (ux >= 0 ? 1 : -1) < -half * 0.3 ? HEMP[0] : w < 3.4 ? HEMP[1] : HEMP[2]); } } }
}
/** 縄の結び目。 */
export function knot(s: Sheet, p: P3): void { for (const [a, r] of [[0.6, 3.4], [-0.7, 3]] as const) twine(s, Array.from({ length: 5 }, (_, i) => { const t = i / 4 - 0.5; return [p[0] + Math.cos(a) * r * 2 * t, p[1] + Math.sin(a) * r * 2 * t, p[2] + Math.sin(a * 2) * r * 1.6 * t] as P3; }), 1.5); }
/** 影渡りの影。黒に近い紫で、白は使わない（白い筋にすると表示の乱れに見える）。 */
const SHADE = [0x8a74a8, 0x5e4a7c, 0x3e3056, 0x241c34, 0x0f0c16] as const;
/** 護りの枠：聖堂の窓の、尖った縁飾りだけが体を囲んで立つ。金具の内に硝子の厚みを一筋残し、面は抜く（面まで塗ると主人公が白く溶ける）。side は手前か奥か。k は組み上がった割合。 */
export function cage(s: Sheet, side: 1 | -1, k: number, f: number): void {
  const N = 5, R = 23, H = 44, W = 11.5;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283 + 1.5708, front = Math.sin(a) > 0; if (front !== side > 0) continue; // 手前の真ん中は一枚の開いた枠にして、柱を主人公に重ねない
    // 縁飾りの道のり：左の足元から尖った頂まで上がり、右の足元へ下りる。inset は内側へ寄せる幅
    const path = (u: number, inset: number): P3 => { const h = 1 - Math.abs(u), t = h * k, y = (t < 0.55 ? 1 : Math.cos(((t - 0.55) / 0.45) * 1.5708) ** 0.75) * Math.max(0, W - inset) * Math.sign(u || 1), z = 2 + (H - inset * 1.4) * t; return [Math.cos(a) * R - Math.sin(a) * y, Math.sin(a) * R + Math.cos(a) * y, z]; };
    for (const sg of [-1, 1]) {
      const line = (inset: number, w: number, col: (t: number, e: number) => number): void => s.stroke(Array.from({ length: 18 }, (_, j) => ({ p: path(sg * Math.max(0.0001, 1 - j / 17), inset), w })), col);
      line(0, 5, () => 0x33230e); line(3, 2.2, (t) => { const seg = Math.floor(t * 9); return Math.abs(t * 1.2 - ((f * 0.13 + i * 0.29) % 1.4)) < 0.08 ? 0xf4fbff + G : (t * 9) % 1 < 0.14 ? 0x33230e : [0x5a88b0, 0x8cb4cc, 0xb04a3c, 0x7ca4bc][(seg + i) % 4]; }); line(0, 2.6, (_t, e) => (e < 0.42 ? HOLY[1] : e < 0.8 ? HOLY[2] : HOLY[3]));
      s.put(path(sg, 0), 0x33230e, 0, 6, 4); s.put(path(sg, 0), HOLY[2], 0, 4, 2);
    }
    if (k > 0.9) { const c = path(0.0001, 0), [X, Y] = s.at([c[0], c[1], c[2] + 2]); for (const [x, y] of [[0, -3], [-2, -1], [2, -1], [0, 1]]) { s.dot(Math.round(X + x) + 1, Math.round(Y + y), HOLY[3]); s.dot(Math.round(X + x), Math.round(Y + y), HOLY[1]); s.dot(Math.round(X + x), Math.round(Y + y) + 1, HOLY[2]); } }
  }
}
/** 巡りの祈りの花。age は咲いてからの時：蕾、開き、萎れ。 */
function bloom(s: Sheet, x: number, y: number, age: number, i: number): void {
  if (age > 5.4 + rand(i, 1)) return; const h = Math.min(1, 0.4 + age) * (6 + 4 * rand(i, 2)), [X0, Y0] = s.at([x, y, 0]), X = Math.round(X0), Y = Math.round(Y0), T = Y - Math.round(h), pale = i % 4 === 0;
  for (let j = 0; j < h; j++) s.dot(X, Y - j, j % 3 ? 0x5a6a34 : 0x3a4824); s.dot(X - 1, Y - 2, 0x74843e); s.dot(X + 2, Y - 3, 0x5a6a34); s.dot(X + 1, Y - 2, 0x5a6a34);
  const P = age < 0.5 ? ['.w.', 'wwp', 'wwp', '.p.'] : age < 1.1 ? ['w.w.w', 'wwpww', '.wpp.', '..p..'] : age < 3.8 ? ['..www..', 'ww.w.ww', '.wwoww.', 'wwooopw', '.pwopp.', 'pp.w.pp', '..ppp..'] : ['p.....p', '.pp.pp.', 'pp.o.pp', '..dod..'];
  P.forEach((row, j) => [...row].forEach((c, u) => { if (c !== '.') s.dot(X + u - (row.length >> 1), T - (P.length >> 1) + j, c === 'w' ? (pale ? 0xffe9a8 : 0xfffaf0) : c === 'o' ? 0xd89a34 : c === 'd' ? 0x7a6244 : pale ? 0xd8a850 : 0xc8b898, c === 'o' ? 1 : 0); }));
}
/** 蝋燭の火。油の火より白く小さい。 */
export const WAXFIRE = [0xfffbe6, 0xffe9a8, 0xf0c25a, 0xc88a34] as const;
/** 縁の欠けた塊を地に置く。f は中心からの割合。 */
const blob = (s: Sheet, r: number, q: number, f: (d: number, X: number, Y: number) => number): void => s.plane(0, 0, 0, r * 1.3, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.75 + 0.5 * noise(Math.cos(a) * 1.6 + 7, Math.sin(a) * 1.6 + 7, q))); return d < 1 ? f(d, X, Y) : 0; });
/** 骨の欠片。 */
export function shard(s: Sheet, p: P3, a: number, len: number, w = 2.2): void { const q: P3 = [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len, p[2]]; s.stroke([{ p, w: w + 1.6 }, { p: q, w: 1.6 }], 0x1c1810); s.stroke([{ p, w }, { p: q, w: 0.7 }], (t) => BONE[t > 0.6 ? 0 : 1]); s.put(p, BONE[0], 0, 2, 2); }
export const at4 = (f: number, a: readonly number[]): number => a[Math.min(a.length - 1, f)];
/** 0 から 1 の山なり。端で負の小数にならないようにする（負の数の小数乗は NaN になり、絵が黙って消える）。 */
export const hump = (t: number, p = 1): number => Math.max(0, Math.sin(Math.max(0, Math.min(1, t)) * 3.14159)) ** p;
export const EDGE = 0x12141b;
/** 槍の穂先：鎬で明暗の分かれる木の葉形。突きの技は、光の筋でなくこの形の残像で見せる。 */
export function spearHead(s: Sheet, base: P3, tip: P3, w: number, keep = 1, ramp: readonly number[] = STEEL, ink = true): void {
  s.blade(base, tip, (t) => w * (t < 0.24 ? 0.32 + t * 2.8 : ((1 - t) / 0.76) ** 0.85), (t, v, X, Y) => (keep < 1 && noise(X * 0.4 + 90, Y * 0.55 + 90, 5) * 0.75 + (1 - t) * 0.4 > keep + 0.12 ? 0 : Math.abs(v) < 0.2 && t > 0.08 ? ramp[0] : v < 0 ? (v < -0.75 ? ramp[0] : ramp[1]) : v > 0.75 ? ramp[3] : ramp[2]), ink ? EDGE : 0);
}
/** 柄。 */
/* 薄れる時は、網点で全体を透かさず、根元から欠けていく */
export const pole = (s: Sheet, a: P3, b: P3, w: number, keep = 1): void => s.blade(a, b, () => w, (_t, v, X, Y) => (keep < 1 && !dith(X + 64, Y + 64, keep) ? 0 : v < 0 ? WOOD[0] : WOOD[2]), EDGE);
/** 裂けた地の溝：手前の壁は影、奥の壁は切り立った断面が見える。half は端からの割合での半分の幅。打撃の丸い窪みやひびと、刃の一打を分ける。 */
function cleft(s: Sheet, x0: number, x1: number, half: (t: number) => number, q: number, turn = 0, y0 = 0): void {
  const c = Math.cos(turn), n = Math.sin(turn);
  s.plane(0, 0, 0, Math.max(Math.abs(x0), Math.abs(x1)) + Math.abs(y0) + 14, (X0, Y0) => {
    const x = X0 * c + Y0 * n, y = -X0 * n + Y0 * c - y0, t = (x - x0) / (x1 - x0); if (t < 0 || t > 1) return 0;
    const jag = (rand(Math.floor(x / 5), q, 3) - 0.5) * 2.4, h = half(t), d = y - jag * Math.min(1, h * 0.3);
    if (Math.abs(d) > h + 2.6) return 0;
    if (Math.abs(d) > h) return rand(Math.floor(x / 3), q, d > 0 ? 5 : 6) < 0.72 ? (s.c * d > 0 ? EARTH[2] : 0xc0b094) : 0;
    const far = -d * Math.sign(s.c || 1); // 画面の奥の側の壁に光が当たる
    return far > h * 0.35 ? (rand(Math.floor(x / 4), q, 8) < 0.3 ? EARTH[3] : EARTH[2]) : far > -h * 0.1 ? EARTH[4] : 0x080605;
  });
}
/** 割れて跳ね起きた地の板。角のある平たい断面で、上の縁だけが明るい。lean は倒れる向き。 */
export function slab(s: Sheet, x: number, y: number, dir: number, w: number, h: number, lean: number, ramp: readonly number[] = EARTH, q = 0): void {
  const c = Math.cos(dir), n = Math.sin(dir), lx = -n * lean, ly = c * lean, P = (u: number, v: number): [number, number] => s.at([x + c * u + lx * v, y + n * u + ly * v, v]);
  const k = 0.1 + 0.6 * rand(q, 1), a = P(-w, 0), b = P(w, 0), d = P(w * k, h), e = P(-w * (0.2 + 0.6 * rand(q, 2)), h * (0.5 + 0.35 * rand(q, 3))), poly = [a, b, d, e];
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), inside = (X: number, Y: number, g: number): number => { let m = Infinity; const area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]), sg = area > 0 ? 1 : -1; for (let i = 0; i < 4; i++) { const p = poly[i], r = poly[(i + 1) % 4], ex = r[0] - p[0], ey = r[1] - p[1], l = Math.hypot(ex, ey) || 1; m = Math.min(m, (sg * (ex * (Y - p[1]) - ey * (X - p[0]))) / l + g); } return m; };
  for (let Y = Math.floor(Math.min(...ys)) - 2; Y <= Math.max(...ys) + 2; Y++) for (let X = Math.floor(Math.min(...xs)) - 2; X <= Math.max(...xs) + 2; X++) {
    const m = inside(X + 0.5, Y + 0.5, 0); if (m < -1) continue;
    const top = Y + 0.5 < Math.min(d[1], e[1]) + 2.4; s.dot(X, Y, m < 0 ? 0x16120d : top || m < 1 && Y + 0.5 < (d[1] + a[1]) / 2 ? ramp[0] : noise(X * 0.45 + 60, Y * 0.3 + 60, q) > 0.6 ? ramp[3] : ramp[2]);
  }
}

/** 敵の薙ぎ。得物で跡を分ける：錆びた剣は刃こぼれした鈍い鋼、竿は布の尾と巻いた土、斧は血の付いた幅広の帯、鎧の大剣は黒い鉄。どれも光らせず、主人公の青白い鋼と分ける。 */
type Edge = 'rust' | 'pole' | 'axe' | 'iron';
const DULL = [0xcfcabc, 0x9a9488, 0x67615a, 0x413c39, 0x25211f] as const, CLOTH = [0xa0463a, 0x74302a, 0x4c1f1e, 0x2a1213] as const;
const foeCut = (half: number, wide: number, edge: Edge): Strike => ({ n: 5, fps: 18, turn: 32, reach: (r) => r + 8, up: 40, ahead: 8,
  ground(s, f, r) { const m = edge === 'pole' ? 13 : 6; for (let i = 0; i < m; i++) { const u = (i + 0.5) / m, a = -half + u * half * 2, d = r * (0.8 + 0.12 * rand(i, 5) + f * 0.03); if (u > at4(f, [0.6, 1])) continue; s.puff([Math.cos(a) * d, Math.sin(a) * d, 1 + f], (edge === 'pole' ? 6.5 : 4) - f * 0.6, EARTH, 0.85 - f * 0.17, i); } },
  air(s, f, r) { const h = at4(f, [0.62, 1, 1, 1, 1]), t = at4(f, [0, 0.04, 0.32, 0.6, 0.82]), k = at4(f, [1, 1, 0.85, 0.6, 0.4]), w = r * wide, o = { r, a0: -half, a1: half, head: h, tail: t, z: 12, ky: -0.1, keep: k, glow: 0 };
    if (edge === 'pole') { // 竿の先に結んだ旗が、波打って尾を引く
      for (let pass = 0; pass < 2; pass++) s.plane(12, 0, -0.1, r + 6, (x, y) => { const d = Math.hypot(x, y), u = (Math.atan2(y, x) + half) / (half * 2); if (u > h || u < t) return 0; const v = (u - t) / Math.max(0.01, h - t), wave = Math.sin(v * 11 + f * 1.4) * 3.4 * (1 - v * 0.6), e = (d - r * 0.8 - wave) / (r * 0.17 * (0.5 + 0.5 * v)); if (Math.abs(e) > (pass ? 1 : 1.24)) return 0; if (!pass) return 0x180b0b; if (noise(d * 0.6 + 9, u * 22 + 30, 4) > 0.42 + v * 0.75) return 0; const fold = Math.cos(v * 11 + f * 1.4 + e * 0.6); return Math.abs(e - 0.1) < 0.16 && v > 0.2 ? 0xc9b48a : fold > 0.4 ? CLOTH[0] : fold > -0.35 ? CLOTH[1] : CLOTH[2]; });
      if (f < 3) { const a = -half + h * half * 2; s.blade([Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2, 13], [Math.cos(a) * r, Math.sin(a) * r, 13], () => 1.7, (_t, v) => (v < 0 ? WOOD[0] : WOOD[2]), 0x140e08); }
    } else if (edge === 'axe') { // 斧頭の幅のままの帯。内に血が筋を引き、縁から垂れる
      slash(s, { ...o, w: w * 1.15, z: 10, ramp: [BLOOD[2], BLOOD[2], BLOOD[3], 0x1a0608], seed: 3 }); slash(s, { ...o, w: w * 0.62, ramp: [DULL[1], DULL[2], BLOOD[1], BLOOD[2]], seed: 9 }); for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; if (u > h || u < t) continue; const a = -half + u * half * 2, l = 4 + 9 * rand(i, 2) + f * 2; s.stroke([{ p: [Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96, 11], w: 2.6 }, { p: [Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99, 11 - l], w: 1 }], BLOOD[i % 2 ? 1 : 2]); }
    } else if (edge === 'iron') { slash(s, { ...o, w: w * 1.1, z: 10, ramp: [0x2c2e36, 0x23252c, 0x1a1c22, 0x121318], seed: 5 }); slash(s, { ...o, w: w * 0.4, ramp: [0x9aa0ac, 0x666c7a, 0x3e434f, 0x262a33], seed: 7 }); if (f < 4) spray(s, 10, [r * 0.6, 0, 6], 0, 1.4, r * 0.5, 16, f / 5, [0xffd890, 0xd88a40, 0x6a4030], 4, 1.6);
    } else { // 錆びた剣：刃こぼれの数だけ跡が欠け、錆の粉が落ちる
      slash(s, { ...o, w: w * 0.8, z: 11, ramp: [DULL[2], DULL[3], DULL[4], DULL[4]], seed: 3 });
      for (let i = 0; i < 5; i++) { const a = i / 5 + 0.02 * rand(i, 6), b = a + 0.15 + 0.03 * rand(i, 7); if (a > h || b < t) continue; slash(s, { ...o, r: r - 1.6 * rand(i, 8), w: w * (0.3 + 0.12 * rand(i, 9)), a0: -half + a * half * 2, a1: -half + b * half * 2, head: Math.min(1, (h - a) / (b - a)), tail: Math.max(0, (t - a) / (b - a)), ramp: [DULL[0], DULL[1], DULL[2], DULL[3]], seed: 9 + i }); }
      spray(s, 12, [r * 0.55, 0, 13], 0, 1.3, r * 0.45, 5, (f + 0.5) / 5, [0x9a5a3c, 0x6e3a28, 0x43241c], 6, 1.8); }
  } });

// ───── 技

const D = (d: Strike): Strike => d;
// 絞首台（首切り役人の死に際の形）。予兆（omens.ts）と落とす瞬間で同じ台を使う。
export const WOODS = [0x9a7a54, 0x6e5438, 0x4a3726, 0x2a1f17] as const;
/** 床板と落とし戸。open は戸の開き（0〜1）。 */
export function deck(s: Sheet, R: number, open: number, q: number): void {
  const w = R * 0.94, W = R * 0.34;
  s.plane(1, 0, 0, R * 1.3, (x, y, X, Y) => { // 土に置いた板。端は折れて不ぞろいで、隙間から下の闇が見える
    const row = Math.floor((y + w) / 9), end = w * (0.66 + 0.3 * Math.sqrt(Math.max(0, 1 - ((row + 0.5) * 9 / w - 1) ** 2)) + 0.07 * (rand(row, q, 1) - 0.5)); if (Math.abs(y) > w * 0.86 || Math.abs(x) > end) return 0;
    if (Math.abs(x) < W && Math.abs(y) < W) { const edge = W - Math.abs(x); if (Math.abs(x) < W * open + 0.8) return 0x080706; return edge < 1.6 || W - Math.abs(y) < 1.6 ? 0x15100c : Math.abs(((x + W) % 7) - 1) < 0.8 ? WOODS[3] : WOODS[2]; }
    if (Math.abs(x) < W + 2.4 && Math.abs(y) < W + 2.4) return 0x3c3e44; const t = ((y + w) % 9) / 9; if (t < 0.13) return 0x0f0b09; if (Math.abs(x) > end - 1.6) return 0x15100c;
    const v = noise(x * 0.06, row * 7, q); if (noise(x * 0.09, y * 0.09, q + 30) > 0.76 && dith(X, Y, 0.7)) return 0x43201a; return t > 0.8 ? WOODS[2] : v > 0.56 ? WOODS[0] : WOODS[1]; });
}
/** 奥の柱と、手前の中央へ延びる腕木。 */
export function gibbet(s: Sheet, R: number, q: number): void {
  const y = -R * 0.42, x = R * 0.56, z = 92, beam = (a: P3, b: P3, w: number): void => s.stroke([{ p: a, w }, { p: b, w }], (t, e) => (e > 0.45 ? WOODS[3] : e < -0.3 ? WOODS[0] : noise(t * 16, 1, q) > 0.6 ? WOODS[2] : WOODS[1]));
  beam([x, y, 0], [x, y, z], 6.4); beam([x + 5, y, z - 3], [x - R * 0.62, y, z - 3], 5.4); beam([x, y, z - 24], [x - 17, y, z - 5], 4);
}
/** 腕木から下りた縄と輪。z は輪の下端の高さ。 */
export function hangRope(s: Sheet, R: number, z: number, q: number, k: number): void { const y = -4, x = R * 0.02 + Math.sin(q * 2 + k) * 1.4; twine(s, [[R * 0.02, -R * 0.42, 88], [x, y, z + 15]], 1.5); s.stroke([{ p: [x, y, z + 18], w: 4 }, { p: [x, y, z + 12], w: 3.6 }], 0x8a6a3c); twine(s, Array.from({ length: 13 }, (_, i): P3 => { const a = -1.571 + (i / 12) * 6.283; return [x + Math.cos(a) * 6.4, y, z + 5.6 - Math.sin(a) * 7]; }), 1.5); }
// 空の鎧の小手が胸の上を一周した後、逆向きに足元へ戻る。二振り目の構えを土煙で隠さない。
function circlingBlade(high: boolean): Strike {
  return {
    n: 5, fps: 21, turn: 16, reach: r => r + 7, up: 36, ahead: 1,
    air(s, f, r) {
      const dir = high ? -1 : 1, end = high ? 0.52 : -0.26;
      const head = [0.78, 0.94, 1, 1, 1][f], tail = [0, 0.29, 0.57, 0.76, 0.89][f];
      const z = high ? 23 - f * 1.4 : 7 + f * 0.52;
      const start = end - dir * 5.61;
      slash(s, { r, w: r * 0.153, a0: start, a1: end, head, tail, z, ky: dir * 0.069, ramp: DULL,
        keep: [0.9, 0.83, 0.62, 0.48, 0.3][f], glow: 0 });
      if (!high && f < 3) {
        for (let i = 0; i < 6; i++) {
          const a = start + (i + 1) * 0.79, d = r * (0.88 + 0.035 * f);
          s.line([d * Math.cos(a), d * Math.sin(a), 1], [d * Math.cos(a + 0.08), d * Math.sin(a + 0.08), 3 + f],
            f === 0 ? 0xf4d696 : f === 1 ? 0xab7048 : 0x76543d, 1.4, 0.6);
        }
      }
    },
  };
}

export const STRIKES: Record<string, Strike> = {
  // 斬り飛ばされた刃は立った時より低く、円を描いたあと麦わらごと土へ刺さる。
  fallingBlade: D({ n: 9, fps: 21, turn: 16, up: 41, reach: r => r + 16,
    air(s,f,r) {
      const t = (f+1)/9, a = Math.min(6.26,8.2*t) + 0.69, z = 1+30*Math.max(0,1-1.54*t*t);
      const at = (d: number, turn: number, h: number): P3 => [d*Math.cos(a+turn),d*Math.sin(a+turn),z+h];
      if (f<8) {
        slash(s,{r:r-3,w:6,z,a0:a-1.77,a1:a,head:1,tail:0.2,glow:0.3,keep:1-t});
        slash(s,{r:r-20,w:2.4,z:z+2,a0:a-1.4,a1:a,head:1,tail:0.1,glow:0,keep:1-t});
      }
      s.line(at(r*0.37,-0.08,1),at(r*0.83,0,6),WOOD[1],4);
      s.line(at(r*0.42,-0.08,2),at(r*0.68,-0.04,6),WOOD[0],1);
      const blade = Array.from({length:7},(_,i)=>({p:at(r*(0.8+0.035*i),0.035*i-0.014*i*i,6-i*0.85),w:7-i}));
      s.stroke(blade,(_t,d)=>d>0.66?STEEL[1]:STEEL[3]);
      if (f>4) for (let i=0;i<13;i++) {
        const q = (f-4)/5, b=rand(i)*0.4-0.2, d=r-31+rand(i,3)*29;
        s.line(at(d,b,2+26*q*(1-q)),at(d-9,b+q*0.08,2+52*q*(1-q)),i%3?0xb28847:0x896739,1,2);
      }
    } }),
  // 断った左右の網が船首まで一気に巻き取られる。
  netCastOff: D({n:9,fps:22,turn:16,reach:r=>r+17,up:36,
    air(s,f,r) {
      const t = f/8, d = r*(1-0.91*t*t);
      for (const sign of [-1,1]) {
        const at = (u:number,b:number):P3 => {
          const a=sign*(0.21+u*2.46), len=d*b;
          return [Math.cos(a)*len, Math.sin(a)*len, (2+Math.sin(u*3.14)*t*23)*b+(1-b)*16];
        };
        twine(s,Array.from({length:14},(_,j)=>at(j/13,1)),1.32);
        for(let i=0;i<9;i++) {
          const u = i/8;
          s.line(at(u,1),at(u+0.19,0.33),i%2?0x5f7164:0xa29170,1);
          s.line(at(u,1),at(u-0.19,0.33),0x968263,1);
          if (i%2===0) s.put(at(u,1),0xd2c4a1,0,3,2);
        }
        for (let i=0;i<3;i++) s.line(at(i/2,1),[0,sign*9,17],0x6c644c,2,1);
      }
    } }),
  draught: D({n:9,fps:21,turn:32,up:39,reach:r=>r+22,
    air(s,f,r){
      for(let i=0;i<46;i++){
        const p=rand(i,1),t=(f+1-p*3)/7;
        if (t<=0||t>=1) continue;
        const d=(r-4)*(1-(1-t)**3)*(0.38+0.62*rand(i,6)), side=(rand(i,2)-0.5)*45;
        const z=4+(1-t)*15+t*t*rand(i,3)*20, q=Math.sin(t*3.14), w=2+5*q*rand(i,2);
        s.line([Math.max(0,d-26),side*0.84,z-2],[Math.max(1,d),side,z],t>0.48?SMOKE[i%3]:FIRE[3]+G,w*0.46,w);
        if(t<0.54)s.put([d,side,z+1],FIRE[i%3],0.66,3,2);
      }
    } }),
  cofferFall: D({n:10,fps:21,turn:16,reach:r=>r+10,up:65,front:8,
    air(s,f,r) {
      if (f<6) {
        const t=f/6, z=51*(1-t*t), x=-15*(1-t), y=-5*(1-t);
        s.line([x-5,y,z],[x+5,y,z-3+4*t],0x4e3924,10);
        s.line([x-5,y,z+4],[x+5,y,z+1+4*t],0xb4944b,5);
        s.line([x,y,z+4],[x,y,z+11],0xf2d696,2);
      } else for(let i=0;i<10;i++) {
        const a=i*0.628, d=r*(f-5)/4;
        s.line([d*Math.cos(a),d*Math.sin(a),1], [d*Math.cos(a),d*Math.sin(a),8-1.4*(f-6)],HOLY[1]+G,1,2);
      }
    } }),
  armorSpin: circlingBlade(true), armorReap: circlingBlade(false),
  sickle: D({ n: 6, fps: 24, turn: 16, reach: (r) => r + 9, up: 32,
    air(s, f, r) {
      // 鎌の先だけが輪を切る。内側の隙間は塗りつぶさない。
      const end = f * 1.17 - 2.25;
      for (const edge of [0.53, 0.96]) {
        const strip = Array.from({ length: 18 }, (_, i) => {
          const a = end - (17 - i) * 0.105;
          return { p: [Math.cos(a) * r * edge, Math.sin(a) * r * edge, 11 + 2 * Math.sin(a)] as P3, w: 0.33 + i * 0.135 };
        });
        s.stroke(strip, (t) => STEEL[t > 0.84 ? 0 : t > 0.6 ? 1 : 3]);
      }
    } }),
  towline: D({ n: 6, fps: 21, turn: 32, up: 26, reach: (r) => r + 10,
    air(s, f, r) {
      const d = r * (1 - (f / 6) ** 2);
      const rope: P3[] = Array.from({ length: 11 }, (_, i) => [d * i / 10, Math.sin(i * 0.73) * (6 - f) * 0.7, 12 - Math.sin(i * 0.3142) * f - i * 0.41]);
      twine(s, rope, 1.25);
      s.line([d - 5, -3, 5], rope[10], STEEL[1], 1, 3);
      s.line([d, 0, 7], [d - 3, 4, 6], STEEL[2], 3, 1);
    } }),
  // 鉄の拳が落ちた所から岩盤が順に起きる。隣の拳の割れ目へは届かない。
  kilnstrike: D({ n: 7, fps: 19, turn: 32, up: 37, reach: r => r + 16,
    ground(s, f, r) {
      for (let i = 0; i < 3; i++) {
        const path = Array.from({ length: 13 }, (_, j) => ({
          p: [j * r / 12, (i - 1) * 12 + 6 * Math.sin(j * 4.2 + 9 * i), 0] as P3,
          w: (4 - f * 0.49) * (j % 2 ? 0.5 : 1),
        }));
        s.stroke(path, (t, e) => e < 0.63 ? EARTH[4] : t < 0.24 && f < 4 ? FIRE[3] : STONE[1]);
      }
    },
    air(s, f, r) {
      for (let i = 0; i < 32; i++) {
        const u = rand(i, 53), t = (f + 0.5 - u * 2) / 5;
        if (t <= 0 || t >= 1) continue;
        const y = (rand(i, 72) - 0.5) * 31;
        const z = Math.sin(t * Math.PI) * (4 + 21 * rand(i, 33)), x = u * r + t * 4;
        s.line([x, y, z], [x + 1, y + 1, z + 2], STONE[i % 4], 2 + 1.5 * (i % 3), 0.8);
      }
    } }),
  // 炉の口から炭が走り、床すれすれに二列の熾きが残る。鉄の格子の隙間から噴く五筋。
  bellows: D({ n: 9, fps: 18, turn: 48, up: 54, reach: r => r + 13, ahead: 20,
    air(s, f, r) {
      for (let i = -2; i <= 2; i++) {
        const strand = Array.from({ length: 23 }, (_, j) => {
          const u = j / 22, shift = i * 0.75 + u * 11 - f * 1.43;
          const y = i * (3.5 + 5.3 * u) + (2.5 + u) * Math.sin(shift);
          const z = 34 * (1-u) ** 4 + 5 + Math.sin(shift + u) * 4 + f * 0.76;
          const tail = Math.max(0, f - 3) * 0.17;
          const w = (5.6 - 0.8 * Math.abs(i)) * (1 - u * 0.56) * (1 - f * 0.09);
          return { p: [r * u, y, z] as P3, w: u >= tail && (j + f - i) % 9 ? w : 0 };
        });
        if (f < 7) s.stroke(strand, (t,e) => t < Math.max(0, f-3)*0.17 ? 0 :
          e > 0.65 || f > 4 ? FIRE[4] : i === 0 && t < 0.37 ? FIRE[1] + G : FIRE[2 + Math.abs(i) % 2]);
      }
      for (let i = 0; i < 38; i++) {
        const x = (0.95 * rand(i, 92) + 0.025 * f) * r;
        if (x > r) continue;
        s.put([x, (rand(i, 87) - 0.5) * 42, 3 + (1 + f) * rand(i, 46) * 2.8], FIRE[1 + i % 4], 0.23, f > 6 ? 1 : 2);
      }
    } }),
  // 香炉は囚人の両手から放さない。判定の線には飛び散った炭だけを残す。
  censer: D({ n: 6, fps: 24, turn: 32, reach: (r) => r + 13, up: 37,
    air(s, f, r) {
      for (let i = 0; i < 24; i++) {
        const u = rand(i, 91), t = (f + 1) / 7;
        const d = u * r + t * 9, h = Math.sin(t * 3.14) * (6 + 11 * rand(i, 42));
        s.put([d, (rand(i, 13) - 0.5) * t * 32, h], FIRE[1 + i % 4], 0.16 * (1 - t), i % 3 ? 1 : 2);
      }
    } }),
  pipes: D({ n: 5, fps: 23, turn: 32, reach: (r) => r + 12, up: 33,
    air(s, f, r) {
      for (let i = 0; i < 8; i++) {
        const x = r * (i + 0.4 + f * 0.11) / 8;
        s.stroke(Array.from({ length: 7 }, (_, j) => ({
          p: [x - 3 * (j - 3) ** 2 / 4, (j - 3) * 3.8, 8 + f * 1.7] as P3,
          w: (j === 3 ? 2 : 1) * (f < 3 ? 1 : 0.6),
        })), BONE[Math.min(3, f)]);
      }
    } }),
  // ── 剣と盾
  lunge: D({ n: 6, fps: 29, turn: 32, reach: r => r+26, up: 38, ahead: 13,
    air(s,f,r) {
      // 軌道の中心は踏み込んだ足元。壁に止められたあとに刃だけが先へ滑らないようにする。
      slash(s, { cx: 10, cy: 0, a0: -1.29, a1: 1.06, head: [0.52,0.85,1,1,1,1][f],
        // 最後の細い弧まで粒を間引くと、刃が消える向きがある。短く鈍い反射を残す。
        tail: [0,0.03,0.31,0.57,0.74,0.84][f], keep: [1,1,1,0.82,0.59,1][f],
        ramp: f === 5 ? [0xadb2be,0x7a7f93,0x5f6675,0x454853] : STEEL,
        r, w: 8.5-f*0.8, z: 12+f, seed: 3, glow: 0 });
      if (f < 4) spray(s,5,[-11,1,2],Math.PI,0.66,19,4,(f+1)/5,EARTH,9,1.6);
    },
  }),
  retort: D({ n: 4, fps: 29, turn: 32, reach: r => r + 5, up: 29, ahead: 12,
    air(s, f, r) {
      // 真鍮の縁が短く立ち、次の剣が通る前に二つに切れる。
      const d = 13 + (r - 16) * [0.1, 0.34, 0.62, 0.9][f];
      for (const side of [-1,1]) {
        const a: P3 = [d - 4, side * (10 + f), 17 - side * 4];
        const b: P3 = [d, side * Math.max(0, 2*f - 2), 17];
        s.line(a, b, 0x673e1e, 2, 5 - f);
        s.line(a, b, f > 1 ? 0xbf7b2e : 0xffe6aa, 1, 3 - f * 0.55);
        spray(s, 4, a, side * 0.57, 0.74, 16, 8, (f+1) / 5, [0xffebbd,0xe5ad50,0xa66b22], side+3, 1.7);
      }
    } }),
  bash: D({ n: 6, fps: 22, turn: 32, reach: r => r+14, up: 39, ahead: 16,
    ground(s, f, r) {
      // 土煙が扇の端まで伝わる。中央は見通せるようにする。
      for (let i=-3;i<=3;i++) {
        const a=i*0.28, d=r*[0.41,0.58,0.79,0.91,0.96,1][f];
        s.puff([Math.cos(a)*d,Math.sin(a)*d,2],3+f*0.81+(Math.abs(i)%2),EARTH,0.79-f*0.14,i+5);
      }
    },
    air(s, f, r) {
      // 鉄縁が空気を押すところだけ。盾は人物の左手にある一枚を見せる。
      const x=r*[0.35,0.53,0.7,0.82,0.94,1][f];
      for (const sign of [-1,1]) {
        const y=sign*(7+f*3);
        if (f<=3) s.stroke([{p:[x-4,y*0.76,24],w:0.65},{p:[x,y,17],w:2.7-f*0.54},{p:[x-5,y*1.37,10],w:0.5}], f===0 ? STEEL[0] : f<2 ? STEEL[1] : STONE[1]);
      }
      rocks(s,6,r*0.41,r*1.1,7,0.08+f*0.17,4,STONE,1.6);
    },
  }),
  riposte: D({ n: 8, fps: 19, turn: 32, reach: () => 22, up: 40, ahead: 9,
    air(s, f) {
      // 返しに備えた刃先を一度だけ光らせる。二本目の長剣を空中に描かない。
      const t=f/7, x=7+1.5*t, y=-3+10*t, z=18+7*t, w=Math.sin(Math.PI*t);
      // 鍔から切っ先まで流れる鈍い反射は構えの始めと終わりにも残る。
      s.line([x-2,y+1,z-2.6],[x+1.6,y-1,z+2.3],STEEL[w>0.2 ? 1 : 2],1.9,1.8);
      if (w>0.1) {
        s.line([x,y-2.4*w,z],[x,y+2.4*w,z],STEEL[1],1.2,1);
        s.line([x,y,z-4.7*w],[x,y,z+4.7*w],STEEL[0],1.4,1.1);
      }
    },
  }),
  riposteBlow: D({ n: 7, fps: 18, turn: 16, reach: (r) => r + 16, up: 56, ahead: 14, light: [[200, 220, 255], 0.22], // 弾き返す：目の前で斜めに交わる二本の太刀筋と、折れて飛ぶ相手の刃。体のまわりを回る輪（旋回斬り）にはしない
    air(s, f, r) { const k = at4(f, [1, 1, 1, 0.85, 0.65, 0.42, 0.25]); for (const sg of f ? [1, -1] : [1]) { const g = at4(f + (sg > 0 ? 1 : 0), [0.5, 0.8, 1, 1, 1, 1, 1, 1]), t0 = at4(f, [0, 0, 0.1, 0.24, 0.38, 0.5, 0.6]), u = r * 0.62, P = (t: number): P3 => { const h = u * (2 * t - 1) * 0.95; return [r * 0.5 + h * s.c, -h * s.s, sg > 0 ? 50 - 50 * t : 50 * t]; }; /* どちらを向いても、画面の上で必ず×に見える */ s.blade(P(t0), P(g), (t) => 6 * Math.sin(Math.min(1, t * 1.1 + 0.02) * 3.0) * (1 - f * 0.08) + 0.4, (t, v, X, Y) => (noise(X * 0.16, Y * 0.16, 5) > k + 0.05 ? 0 : v * sg < -0.45 ? 0xffffff + G : v * sg < 0 ? STEEL[1] : noise(t * 24, v * 2, 3) > 0.5 ? STEEL[2] : STEEL[3])); }
      if (f) { spray(s, 16, [r * 0.5, 0, 14], 0, 1.6, r * 0.6, 16, f / 7, BLOOD, 2, 2.2); for (let i = 0; i < 3; i++) { const u = f / 7, a = -0.5 + i * 0.6, d = r * (0.3 + u * (0.5 + 0.15 * i)), z = 14 + 60 * u * (1 - u), b = f * 1.3 + i * 2, l = 5 + i * 2, p: P3 = [Math.cos(a) * d, Math.sin(a) * d, z]; if (f < 6) s.blade(p, [p[0] + Math.cos(b) * l, p[1] + Math.sin(b) * l, z + Math.sin(b) * l * 0.7], (q) => 1.7 * (1 - q * 0.5), (_q, v) => (v < 0 ? RUST[0] : RUST[1]), EDGE); } } } }),
  whirl: D({ n: 4, fps: 24, turn: 1, reach: (r) => r + 6, up: 26, seeds: 3, light: [[190, 215, 255], 0.12], // 切れ目のない鋼の渦
    ground(s, f, r, q) { for (let i = 0; i < 7; i++) { const a = i * 0.9 + q * 2 + f * 0.8; s.puff([Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 2], 4.5, EARTH, 0.7 - f * 0.12, i); } },
    air(s, f, r, q) { const a = q * 2.1 + f * 1.9; slash(s, { r, w: 13, a0: a, a1: a + 5.4, head: 1, tail: at4(f, [0.35, 0.05, 0.1, 0.45]), z: 14, keep: f === 3 ? 0.6 : 1, seed: q }); slash(s, { r: r * 0.7, w: 6, a0: a + 2.6, a1: a + 6.2, head: 1, tail: 0.2, z: 18, keep: 0.75, seed: q + 5, glow: 0 }); } }),
  // ── 両手武器
  leap: D({ n: 8, fps: 16, turn: 16, reach: (r) => r * 1.45, up: 74, ahead: -6, front: -14, seeds: 2, // 起きた板は主人公の奥に描く。大剣の落ちた一直線の大きな裂け目。両脇の地が、本を開くように外へ起きる
    ground(s, f, r, q) { const k = at4(f, [0.75, 1]); cleft(s, -r * 0.95 * k, r * 1.2 * k, (t) => hump(t, 0.7) * r * 0.2 + 0.4, q); for (const [x, sg, l] of [[-0.5, 1, 0.5], [-0.1, -1, 0.6], [0.34, 1, 0.6], [0.6, -1, 0.45]] as const) s.stroke([{ p: [x * r, sg * r * 0.12, 0], w: 5 }, { p: [(x + 0.1) * r, sg * r * (0.12 + l * 0.5 * k), 0], w: 3 }, { p: [(x + 0.06) * r, sg * r * (0.12 + l * k), 0], w: 0.8 }], (_t, e) => (e > 0.7 ? EARTH[2] : 0x0a0806)); },
    air(s, f, r, q) { const k = at4(f, [0.7, 1.15, 1.2, 1.1, 0.9, 0.62, 0.34, 0.12]);
      const list: [number, number, number][] = []; for (const sg of [-1, 1]) for (let i = 0; i < 5; i++) list.push([r * (-0.62 + i * 0.34 + 0.12 * rand(i, q, sg)), sg, i]);
      list.sort((a, b) => s.at([a[0], a[1] * r * 0.24, 0])[1] - s.at([b[0], b[1] * r * 0.24, 0])[1]); for (const [x, sg, i] of list) { const y = sg * (r * 0.25 - Math.abs(x) * 0.12), h = (9 + 16 * rand(i, sg + 4, q) + 6 * hump((x / r + 1) / 2)) * k * (r / 60), Y = s.at([x, y, 0])[1]; /* 主人公より手前の板は、足首より上へ立てない */ slab(s, x, y, 0, r * (0.15 + 0.07 * rand(i, sg + 2, q)), Y > -2 && Math.abs(s.at([x, y, 0])[0]) < 30 ? Math.min(h, Y + 5) : h, sg * 1.1, EARTH, i * 3 + sg + q + 5); }
      rocks(s, 8, r * 0.2, r * 1.1, 26, 0.08 + f * 0.12, q, EARTH, 3);
      if (f < 3) s.blade([-16, 0, 72], [6, 0, 0], (t) => at4(f, [8, 6, 3]) * (0.25 + t * 0.75), (t, v, X, Y) => (!dith(X, Y, [1.2, 0.75, 0.4][f] * (0.35 + t)) ? 0 : v < -0.6 ? STEEL[0] + G : v < -0.1 ? STEEL[1] : v < 0.2 ? STEEL[3] : STEEL[2])); } }),
  wave: D({ n: 8, fps: 15, turn: 16, reach: () => 44, up: 40, seeds: 3, // 前へ走る裂け目：続いた一本の溝から、刃の形に尖った岩が進む向きへ斜めに突き出る
    ground(s, _f, _r, q) { cleft(s, -24, 26, (t) => 4.6 + hump(t) * 1.6, q); },
    air(s, f, _r, q) { const k = at4(f, [0.55, 1.1, 1, 1, 0.85, 0.6, 0.35, 0.12]); const L = [[-13, -6, 0], [0, 6, 1], [10, -6, 2], [18, 5, 3]] as const;
      for (const [x, y, i] of [...L].sort((a, b) => s.at([a[0], a[1], 0])[1] - s.at([b[0], b[1], 0])[1])) { const h = (17 + 12 * rand(i, q, 81)) * k; s.blade([x, y, 0], [x + h * 0.7, y * 1.3, h], (t) => 4.6 * (1 - t) ** 0.8 + 0.3, (t, v) => (v < -0.35 ? STONE[0] : v < 0.25 ? STONE[1] : t > 0.8 ? STONE[1] : STONE[2]), 0x16120d); }
      if (f < 3) s.blade([-26, 0, 9], [30, 0, 9 + f], (t) => hump(t, 0.8) * [3.4, 2.4, 1.2][f], (t, v) => (rand(Math.floor(t * 18), q, f) < f * 0.3 ? 0 : v < 0 ? STEEL[0] + G : STEEL[2])); rocks(s, 5, 6, 30, 16, 0.1 + f * 0.13, q, STONE, 2); } }),
  sweep: D({ n: 6, fps: 17, turn: 32, reach: (r) => r + 10, up: 36, ahead: 10, light: [[200, 210, 235], 0.16], // 重い刃：暗い鉄の帯に白い縁、血の筋
    ground(s, f, r) { for (let i = 0; i < 11; i++) { const a = -1.9 + i * 0.38, d = r * (0.8 + f * 0.05); s.puff([Math.cos(a) * d, Math.sin(a) * d, 2], 6 - f * 0.5, EARTH, 0.85 - f * 0.15, i); } },
    air(s, f, r) { const h = at4(f, [0.5, 1, 1, 1, 1, 1]), t = at4(f, [0, 0.02, 0.22, 0.48, 0.68, 0.84]), k = at4(f, [1, 1, 1, 0.8, 0.6, 0.4]); slash(s, { r: r * 0.95, w: r * 0.46, a0: -2.1, a1: 2.1, head: h, tail: t, z: 11, ky: -0.08, ramp: [STEEL[2], BLOOD[1], BLOOD[2], 0x2a1a1e], keep: k, seed: 7, glow: 0 }); slash(s, { r, w: r * 0.24, a0: -2.1, a1: 2.1, head: h, tail: t, z: 12, ky: -0.08, keep: k }); if (f) spray(s, 18, [r * 0.55, 0, 12], 0.7, 1.4, r * 0.7, 20, f / 6, BLOOD, 6, 2); } }),
  warcry: D({ n: 9, fps: 12, turn: 1, reach: (r) => r * 1.05, up: 92, ahead: -6, // 声とともに、背に裂けた赤い軍旗の影がひるがえる。足元の土が草ごと外へ薙ぎ倒される
    ground(s, f, r) { const d = r * at4(f, [0.2, 0.42, 0.6, 0.74, 0.85, 0.93, 0.98, 1]); s.plane(0, 0, 0, r, (x, y, X, Y) => { const h = Math.hypot(x, y), a = Math.atan2(y, x), e = (d - h) / (r * 0.3); if (e < 0 || e > 1) return 0; const v = noise(Math.cos(a) * 14 + 40, Math.sin(a) * 14 + 40, 2) * 0.7 + noise(h * 0.08, a * 9 + 30, 4) * 0.3; return v < 0.36 + e * 0.3 || !dith(X, Y, 1.3 - e - f * 0.1) ? 0 : v > 0.68 ? EARTH[0] : v > 0.54 ? EARTH[1] : EARTH[4]; }); },
    air(s, f, r) { rocks(s, 14, r * 0.2, r, 12, 0.1 + f * 0.11, 5, STONE, 2);
      const up = at4(f, [0.45, 0.85, 1, 1, 1, 1, 1, 1, 1]), k = at4(f, [0.8, 1, 1, 1, 1, 0.85, 0.65, 0.4, 0.2]), W = Math.round(48 * at4(f, [0.5, 0.85, 1])), top = Math.round(84 * up), [X0, Y0] = s.at([0, -6, 0]), x0 = Math.round(X0) - 20, y0 = Math.round(Y0);
      for (let j = 0; j < top + 5; j++) for (let i = -1; i <= 1; i++) if (dith(x0 + i + 64, y0 - j + 64, k)) s.dot(x0 + i, y0 - j, j > top + 1 ? (i ? 0x7a5626 : 0xe0b050) : i < 0 ? WOOD[0] : i ? EDGE : WOOD[1]);
      for (let u = 0; u < W; u++) { const t = u / 48, w = Math.sin(t * 7 - f * 1.5) * 4 * Math.min(1, t * 2), lit = Math.cos(t * 7 - f * 1.5), H = 34 - 4 * t; const hem = H - 7 * rand(Math.floor(u / 5), 3) * Math.min(1, t * 2) - (u % 5) * 0.6;
        for (let j = 0; j < hem; j++) { const X = x0 + 2 + u, Y = Math.round(y0 - top + 2 + j + w); if (u > W - 2 - 10 * rand(Math.floor(j / 4), 8) && t > 0.4 || !dith(X + 64, Y + 64, k) || noise(u * 0.2 + 7, j * 0.2 + 7, 3) < 0.17 && t > 0.3) continue; const bend = j - u * 0.62 - 3, mark = bend > -3.5 && bend < 3.5 || bend > 6 && bend < 8, edge = j < 1 || j > hem - 2; s.dot(X, Y, edge ? 0x2a0c0e : mark ? (lit > -0.2 ? 0xd8c49a : 0x9a8258) : lit > 0.55 ? 0xc8402e : lit > -0.25 ? 0x9a2a22 : lit > -0.75 ? 0x6e1c1a : 0x481214); } } } }),
  // ── 槍
  pierce: D({ n: 6, fps: 18, turn: 64, reach: (r) => r + 18, up: 34, ahead: 40, light: [[210, 220, 240], 0.12], // 一本の長い穂：槍がそのまま伸びて突き抜けた残像。根元から欠けて穂先だけが残る
    ground(s, f, r) { if (f < 5) for (let i = 0; i < 8; i++) s.puff([10 + i * r * 0.11, (rand(i, 7) - 0.5) * 8, 1], 3.4, EARTH, 0.75 - f * 0.15, i); },
    air(s, f, r) { const to = r * at4(f, [0.82, 1, 1.02, 1.04, 1.05, 1.06]), from = r * at4(f, [0.08, 0.1, 0.3, 0.52, 0.7, 0.84]), k = at4(f, [1, 1, 1, 0.85, 0.6, 0.35]), hd = Math.min(46, r * 0.36);
      s.blade([from, 0, 13], [to - hd * 0.8, 0, 13], (t) => (0.6 + t * 3.6) * at4(f, [0.9, 1, 0.8, 0.6, 0.5, 0.4]), (t, v, X) => { const n = rand(Math.floor(X / 5), Math.floor(v * 2.5) + 5, 2); return n < 0.16 + (1 - t) * 0.3 + f * 0.08 ? 0 : v < -0.4 ? STEEL[1] : v < 0.3 ? STEEL[2] : STEEL[3]; });
      if (f > 0) for (const sg of [-1, 1]) for (let i = 0; i < 5; i++) { const x = r * (0.42 + i * 0.11 + 0.05 * rand(i, sg + 3)), l = 10 + 12 * rand(i, sg + 5); if (rand(i, sg + 7) > 1.15 - f * 0.16) continue; s.stroke([{ p: [x - l, sg * 1.5, 13], w: 0.7 }, { p: [x, sg * (3 + f * 1.3), 13 + sg * f * 0.4], w: 2.8 - f * 0.3 }, { p: [x + 4, sg * (4 + f * 1.4), 13], w: 0.8 }], BLOOD[(i + (f >> 1)) % 3]); }
      spearHead(s, [to - hd, 0, 13], [to, 0, 13], 5.4, k); if (f > 0) spray(s, 13, [r * 0.7, 0, 13], 0, 0.28, r * 0.4, 9, f / 6, BLOOD, 3, 2.2); } }),
  vault: D({ n: 7, fps: 17, turn: 32, reach: (r) => r + 12, up: 40, ahead: 24, // 前へ扇に蹴り上げた土くれと、後ろへ残る足跡。穂先は三つ、開いて突き出る
    ground(s, f, r) { for (let i = 0; i < 4; i++) { const x = -13 - i * 14, sg = i % 2 ? 1 : -1; if (i > f + 1) continue; s.stroke([{ p: [x + 5, sg * 5, 0], w: 5.6 }, { p: [x - 1, sg * 5, 0], w: 4 }], EARTH[4]); s.stroke([{ p: [x - 5, sg * 5, 0], w: 4 }, { p: [x - 7, sg * 5, 0], w: 3 }], EARTH[4]); s.stroke([{ p: [x + 9, sg * 5 - 3, 0], w: 1 }, { p: [x + 10, sg * 5, 0], w: 2 }, { p: [x + 9, sg * 5 + 3, 0], w: 1 }], EARTH[0]); }
      s.plane(0, 0, 0, r * 0.8, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.42 + 0.34 * noise(a * 7 + 30, 3, 2))); return Math.abs(a) > 0.74 || d > 1 || d < 0.18 ? 0 : d > 0.86 ? (dith(X, Y, 0.7) ? EARTH[0] : 0) : noise(a * 16 + 50, d * 2, 6) > 0.55 ? 0x1a140e : dith(X, Y, 1.15 - d * 0.6) ? EARTH[4] : 0; }); },
    air(s, f, r) { const t = (f + 0.6) / 7; for (let i = 0; i < 34; i++) { const a = -0.8 + 1.6 * ((i * 0.618) % 1), v = r * (0.35 + 0.85 * rand(i, 2)), h = 22 * (0.4 + rand(i, 3)), z = Math.max(0, 6 + 4 * h * t * (1 - t) - 6 * t), k = 1.6 + 2.6 * rand(i, 4) * (1 - t * 0.5), p: P3 = [Math.cos(a) * (12 + v * t), Math.sin(a) * (12 + v * t), z]; if (rand(i, 6) < t * t * 0.8) continue; s.stroke([{ p: [p[0] - Math.cos(a) * 9 * (1 - t), p[1] - Math.sin(a) * 9 * (1 - t), z - 3 * (1 - t * 2)], w: k * 0.6 }, { p, w: k * 1.7 }], (_u, e) => EARTH[e > 0.6 ? 3 : (i % 3 === 0 ? 0 : 1)]); }
      if (f < 5) [-0.5, 0.5, 0].forEach((a, i) => { const to = r * at4(f, [0.72, 0.98, 1.02, 1.04, 1.05]) * (i === 2 ? 1.04 : 0.94), k = at4(f, [1, 1, 0.8, 0.5, 0.28]), P = (u: number): P3 => [Math.cos(a) * u, Math.sin(a) * u, 14]; pole(s, P(to * 0.52), P(to - 20), 0.9, k * 0.6); spearHead(s, P(to - 22), P(to), 4, k); }); } }),
  jab: D({ n: 6, fps: 22, turn: 64, reach: (r) => r + 14, up: 30, ahead: 30, // 槍のふつうの突き：伸びていく同じ穂先が、間を置いて三つ残る
    air(s, f, r) { for (let i = 0; i < 3; i++) { const born = i, age = f - born; if (age < 0 || age > 3) continue; const to = r * (0.52 + i * 0.24), k = at4(age, i === 2 ? [1, 1, 0.7, 0.4] : [0.8, 0.5, 0.3, 0.15]); if (i === 2 && age < 2) pole(s, [to - 40, 0, 13], [to - 17, 0, 13], 0.9, 0.7 - age * 0.3); spearHead(s, [to - 19, 0, 13], [to, 0, 13], 3.6, k, i === 2 ? STEEL : [STEEL[1], STEEL[2], STEEL[3], STEEL[4]], i === 2); } if (f > 2) spray(s, 5, [r * 0.9, 0, 13], 0, 0.5, 16, 7, (f - 2) / 4, BLOOD, 2, 1.8); } }),
  // 六突きの間隔は約4フレーム。一突きにつき、当たりの方角に穂先を一つだけ描く。
  flurry: D({ n: 4, fps: 38, turn: 64, reach: r => r + 11, up: 27, ahead: 23,
    air(s, f, r) {
      const to = r * at4(f, [0.89, 1, 0.94, 0.75]), k = at4(f, [0.89, 1, 0.64, 0.29]);
      const tip: P3 = [to, 0, 15], grip: P3 = [Math.max(21, to - 24), 0, 14];
      pole(s, [21, 0, 13], grip, 0.88, k * 0.86);
      spearHead(s, grip, tip, 2.8, k, [0xefece1, 0xb7b8b0, 0x7e8179, 0x454449]);
    } }),
  recall: D({ n: 5, fps: 18, turn: 1, reach: () => 24, up: 30, ground(s, f) { s.plane(0, 0, 0, 9, (x, y) => { const d = Math.hypot(x, y); return d < 4 ? 0x0c0a08 : d < 7 - f * 0.4 && rand(Math.floor(Math.atan2(y, x) * 4), 2) < 0.8 ? EARTH[y * s.c > 0 ? 1 : 3] : 0; }); }, air(s, f) { rocks(s, 8, 3, 20, 20, 0.12 + f * 0.17, 3, EARTH, 3); if (f < 3) spearHead(s, [0, 0, 4 + f * 9], [0, 0, 22 + f * 9], 4, 1 - f * 0.3); } }),
  // ── 鈍器
  crush: D({ n: 8, fps: 17, turn: 1, reach: (r) => r * 1.7, up: 66, ahead: -4, seeds: 2, // 真上から潰した丸い窪み。灰色の石が輪のまま真上へ噴く
    ground(s, _f, r, q) { bowl(s, r * 0.86, q + 5); },
    air(s, f, r, q) { const t = f / 7, n = 13, up = at4(f, [0.4, 0.85, 1, 0.95, 0.75, 0.45, 0.2, 0]);
      for (const i of Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.sin((a / n) * 6.283) - Math.sin((b / n) * 6.283))) { const a = (i / n) * 6.283, d = r * (0.95 + 0.1 * rand(i, q)), k = 5 + 4 * rand(i, q, 2); slab(s, Math.cos(a) * d, Math.sin(a) * d, a + 1.5708, k, (8 + 7 * rand(i, q, 3)) * (0.35 + 0.65 * at4(f, [0.6, 1, 1, 1, 0.9, 0.7, 0.5, 0.35])), -0.6, STONE, i + q); }
      for (let i = 0; i < 12; i++) { const a = i * 2.4 + q, d = r * 0.6 * Math.sqrt((i + 0.5) / 12) * (1 + t * 0.5), z = (26 + 36 * rand(i, q, 5)) * up, k = 2 + 3 * rand(i, q, 6), [X, Y] = s.at([Math.cos(a) * d, Math.sin(a) * d, z]); if (f > 6) continue; chip(s, X, Y, k, i + q * 9, STONE); if (f < 4) for (let l = 0; l < 8; l++) if (dith(Math.round(X) + 64, Math.round(Y + k + l) + 64, 0.7 - l * 0.08)) s.dot(Math.round(X), Math.round(Y + k + 2 + l), STONE[2]); }
      if (f < 5) dust(s, 8, r * (0.95 + f * 0.1), 7 + f * 0.6, 0.75 - f * 0.17, q + 3, STONE); } }),
  toll: D({ n: 6, fps: 15, turn: 1, reach: (r) => r + 16, up: 28, seeds: 3, // 地の波：草の付いた土が、畝になって外へめくれ上がる
    ground(s, f, r, q) { const R = r - 13 + f * 3; s.plane(0, 0, 0, R + 4, (x, y, X, Y) => { const d = Math.hypot(x, y) - R, a = Math.atan2(y, x); return d < -13 || d > 0 || noise(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + 9, q + 3) < 0.3 || !dith(X, Y, 1.1 + d * 0.06 - f * 0.12) ? 0 : d > -6 ? 0x120d09 : EARTH[4]; }); },
    air(s, f, r, q) { const k = at4(f, [0.7, 1.1, 1, 0.75, 0.45, 0.2]), d = r - 12 + f * 3, n = Math.round((d * 6.283) / 15);
      for (const i of Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.sin((a / n) * 6.283) - Math.sin((b / n) * 6.283))) { const a = (i / n) * 6.283 + rand(i, q) * 0.06; if (noise(Math.cos(a) * 4 + 9, Math.sin(a) * 4 + 9, q + 3) < 0.3) continue; const x = Math.cos(a) * d, y = Math.sin(a) * d, h = (8 + 7 * rand(i, q, 2)) * k; slab(s, x, y, a + 1.5708, 8 + 3 * rand(i, q, 3), h, -0.5, [0x9c8c70, 0x6e5e48, 0x54452f, 0x3a2f22], i + q); const top = s.at([x + Math.cos(a) * h * 0.45, y + Math.sin(a) * h * 0.45, h]); if (h > 5) for (let g = -3; g <= 3; g++) if (rand(i, g + 9, q) < 0.6) for (let u = 0; u < 2 + 2 * rand(g, i); u++) s.dot(Math.round(top[0] + g * 1.6), Math.round(top[1] - u + Math.abs(g) * 0.4), g % 2 ? 0x74803e : 0x4c5828); }
      rocks(s, 6, d * 0.9, d * 1.1, 12, 0.1 + f * 0.17, q, STONE, 2); } }),
  tollBell: D({ n: 8, fps: 14, turn: 1, reach: () => 34, up: 78, ahead: -12, // 打った音が、頭上に青銅の鐘の姿で揺れる
    air(s, f) { s.model(bellModel(26, false, at4(f, [0.1, 0.5, 0.7, 0.4, -0.1, -0.5, -0.3, 0]), true), [0, 0, 32], 0, 0, at4(f, [0.5, 1, 1, 1, 0.9, 0.7, 0.45, 0.2])); } }),
  break: D({ n: 7, fps: 18, turn: 16, reach: (r) => r * 0.9 + 20, up: 50, ahead: 14, // 折れた骨だけが前へ砕けて散る。土は上げない
    air(s, f, r) { const t = (f + 0.6) / 7; if (f < 2) for (const [a, l] of [[0.5, 15], [-0.6, 13]] as const) bone(s, [26 + f * 4, a * 12, 16 + a * 8], [Math.cos(a), Math.sin(a) * 0.3, Math.sin(a) * 0.9], l, 4, 1);
      for (let i = 0; i < 13; i++) { const a = (rand(i, 3) - 0.5) * 2.2, d = 16 + r * 0.8 * t * (0.45 + rand(i, 4) * 0.7), b = a + f * (rand(i, 6) - 0.5) * 2, z = 12 + 60 * t * (1 - t) * rand(i, 5); if (rand(i, 8) > 1.25 - t * 0.6) continue; if (i % 4 === 1) bone(s, [Math.cos(a) * d, Math.sin(a) * d, z], [Math.cos(b) * 0.8, Math.sin(b) * 0.8, 0.5], 10, 2.8); else shard(s, [Math.cos(a) * d, Math.sin(a) * d, z], b, 5 + 6 * rand(i, 7), 2.8); } } }),
  breakBurst: D({ n: 8, fps: 16, turn: 1, reach: (r) => r * 1.15, up: 66, seeds: 2, // 崩れた体から、あばらと長い骨が輪になって弾ける。地は割らず、骨の粉だけを残す
    ground(s, f, r, q) { s.plane(0, 0, 0, r, (x, y, X, Y) => { // 骨の粉は、点を撒かずに、まだらな吹き溜まりにする
      const d = Math.hypot(x, y) / (r * 0.9 * at4(f, [0.4, 0.7, 0.9, 1])), v = noise(x * 0.13 + 40, y * 0.13 + 40, q) - d * 0.34 - f * 0.025; return d > 1 || v < 0.24 ? 0 : v < 0.29 ? (dith(X, Y, 0.5) ? 0x6b6047 : 0) : v < 0.4 ? 0x8d8163 : noise(x * 0.5, y * 0.5, q + 2) > 0.6 ? BONE[2] : BONE[1]; }); },
    air(s, f, r, q) { const t = (f + 0.7) / 8; for (const i of Array.from({ length: 15 }, (_, j) => j).sort((a, b) => Math.sin(a * 0.419) - Math.sin(b * 0.419))) { const a = i * 0.419 + rand(i, q) * 0.3, d = r * 0.98 * Math.sqrt(t) * (0.65 + 0.35 * rand(i, q, 1)), z = 8 + (46 + 26 * rand(i, q, 2)) * t * (1 - t) * 1.6, p: P3 = [Math.cos(a) * d, Math.sin(a) * d, z], b = a + f * 0.7 + i; if (f > 5 && i % 2) continue; if (i % 3 === 0) s.model(ribModel(), p, a + f); else if (i % 3 === 1) bone(s, p, [Math.cos(b) * 0.85, Math.sin(b) * 0.85, 0.5 * Math.sin(b * 2)], 15, 3.6); else shard(s, p, b, 9, 3.2); } if (f < 3) dust(s, 5, r * (0.2 + f * 0.12), 6, 0.6 - f * 0.18, q, BONE, 6); } }),
  tremor: D({ n: 6, fps: 13, turn: 1, reach: (r) => r + 6, up: 26, seeds: 3, // 踏んだ所を中に、地が干割れた板になって浮く
    ground(s, f, r, q) { plates(s, r, f, q * 3); if (r > 20) for (const [x, y] of [[-3, -5], [4, 5]]) { s.stroke([{ p: [x + 3, y, 0], w: 6 }, { p: [x - 3, y, 0], w: 4.4 }], 0x0a0807); } },
    air(s, f, r, q) { const t = 0.14 + f * 0.15; for (let i = 0; i < 9; i++) { const a = i * 0.7 + q, d = r * (0.3 + 0.55 * rand(i, q)), h = (7 + 8 * rand(i, q, 2)) * 4 * t * (1 - t); if (f < 5) slab(s, Math.cos(a) * d, Math.sin(a) * d, a + i, 3.4, 1.6, 0.3, EARTH, i), s.puff([Math.cos(a) * d, Math.sin(a) * d, h + 2], 2.6, EARTH, 1, i); } } }),
  // ── 弓
  volley: D({ n: 6, fps: 16, turn: 32, reach: () => 40, up: 40, ahead: 6, // 弾けた弦のしなりと、ほどけて舞う矢羽根
    air(s, f) { const bend = [-7, 9, -4, 3, 0, 0][f]; if (f < 4) for (const o of [2.6, 1.2]) s.stroke(Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return { p: [10 + (1 - t * t) * bend, t * 5, 16 + t * 17] as P3, w: o }; }), o > 2 ? 0x1a140e : f > 2 ? 0x8c7c58 : 0xd8c8a0);
      for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.16, t = (f + 0.7) / 6, d = 14 + 24 * Math.sqrt(t) * (0.5 + rand(i, 1)), z = 14 + (rand(i, 2) - 0.3) * 18 * t - 6 * t * t, b = a + f * 0.7 + i, p: P3 = [Math.cos(a) * d, Math.sin(a) * d, z]; if (rand(i, 3) < t * t * 0.9) continue; s.blade(p, [p[0] + Math.cos(b) * 9, p[1] + Math.sin(b) * 9, z + 3.4], (u) => (u < 0.24 ? 0.5 : 2.1 * (1 - u) ** 0.6), (u, v) => (Math.abs(v) < 0.24 || u < 0.24 ? 0x6a583c : i % 3 ? (v < 0 ? 0xb8b4a8 : 0x7c7a74) : v < 0 ? 0xa03a30 : 0x6a241e), 0x1a140e); } } }),
  longshot: D({ n: 7, fps: 17, turn: 64, reach: () => 96, up: 40, ahead: 20, // 矢の通った所だけ風が抜ける：地に分かれた草と土の筋、宙には裂けて巻く風の輪
    ground(s, f) { s.plane(0, 0, 0, 94, (x, y, X, Y) => { if (x < 4) return 0; const w = 4 + f * 1.1 + x * 0.04, d = Math.abs(y) - w * (0.8 + 0.5 * noise(x * 0.14 + 9, y > 0 ? 3 : 8, 3)); return d < -3 ? (dith(X, Y, 0.42 - f * 0.05) ? 0x17110c : 0) : d < 0 ? (dith(X, Y, 1.05 - f * 0.12) ? (y * s.c < 0 ? EARTH[0] : EARTH[3]) : 0) : d < 4 && rand(Math.floor(x / 3), y > 0 ? 1 : 2) < 0.34 && f < 6 ? 0x5e6a34 : 0; }); },
    air(s, f) { for (let k = 0; k < 3; k++) { const x = 20 + k * 24 + f * (3 - k), r = (6 + k * 2.4) * (0.8 + f * 0.16), a0 = k * 1.9 + f * 0.7, keep = 1 - f * 0.13; if (f < k - 1) continue; s.stroke(Array.from({ length: 22 }, (_, i) => { const a = a0 + (i / 21) * 4.9; return { p: [x - Math.cos(a * 2) * 2, Math.cos(a) * r, 15 + Math.sin(a) * r] as P3, w: hump(0.05 + (i / 21) * 0.95, 0.7) * 3.6 * keep + 0.3 }; }), (t, e) => (rand(Math.floor(t * 20), k, 4) > keep + 0.1 ? 0 : e > 0.55 ? 0x5c6a74 : t > 0.5 ? 0xb4c2c8 : 0x86959e)); }
      for (let i = 0; i < 8; i++) { const x = 12 + i * 10 + f * 4, sg = i % 2 ? 1 : -1; if (rand(i, 6) < f * 0.13) continue; s.line([x, sg * (5 + f * 2), 5 + 9 * rand(i, 4)], [x - 5, sg * (6 + f * 2.4), 4 + 9 * rand(i, 4)], i % 3 ? 0x74803e : 0x8c7c5a, 1.4); } } }),
  rain: D({ n: 8, fps: 13, turn: 1, reach: (r) => r + 8, up: 104, seeds: 4, // 降って突き立つ矢。刺さった後もしばらく残り、羽根が震える
    ground(s, f, r, q) { for (let i = 0; i < 6; i++) { const [x, y] = rainAt(i, q, r), age = f - 1 - (i % 3); if (age < 0) continue; s.stroke([{ p: [x - 3, y, 0], w: 4 }, { p: [x + 3, y, 0], w: 3 }], 0x14100c); if (age < 4) for (const o of [-5, 4, 0]) s.puff([x + o, y + (o ? 0 : 3), 1 + age], 3.2 - age * 0.4, EARTH, 0.9 - age * 0.2, i + o); } },
    air(s, f, r, q) { for (const i of [0, 1, 2, 3, 4, 5].sort((a, b) => rainAt(a, q, r)[1] - rainAt(b, q, r)[1])) { const [x, y] = rainAt(i, q, r), age = f - 1 - (i % 3), h = age < 0 ? -age * 36 : 0, k = age === 1 ? 1.4 : age === 2 ? -0.8 : 0, tx = x - 6 + k, tz = h + 23; if (age > 4 && rand(i, f, q) < 0.4) continue;
      s.blade([x, y, h], [tx, y, tz], () => 0.9, (_t, v) => (v < 0 ? WOOD[0] : WOOD[1]), 0x120e0a); s.blade([x - 3.6 + k * 0.6, y, h + 14.5], [tx - 0.6, y, tz + 1], (t) => 2.6 * Math.min(1, 0.3 + t * 3), (t, v) => (Math.abs(v) < 0.22 ? WOOD[1] : t > 0.3 && t < 0.55 ? 0x9a342a : v < 0 ? 0xd4d0c4 : 0x8e8a80), 0x120e0a);
      if (h > 0) { s.blade([x + 1, y, h - 5], [x - 0.4, y, h + 2], (t) => 2 * t, (_t, v) => (v < 0 ? STEEL[1] : STEEL[3]), EDGE); s.stroke([{ p: [tx - 1, y, tz + 4], w: 2 }, { p: [tx - 6, y, tz + 24], w: 0.6 }], (t) => (t > 0.6 ? STEEL[3] : STEEL[2])); } } } }),
  snap: D({ n: 7, fps: 15, turn: 16, reach: (r) => Math.max(20, r * 0.7), up: 32, // 閉じる鉄の歯。跳ねた鎖と、噛んだ所から飛ぶ血
    ground(s) { blob(s, 13, 3, (d, X, Y) => (d < 0.75 ? 0x17120e : dith(X, Y, 0.6) ? EARTH[3] : 0)); },
    air(s, f, r) { const p = [0, 2, 0, 0, 0, 0, 0][f]; s.stroke(Array.from({ length: 9 }, (_, i) => ({ p: [-9 - i * 1.6, 5 + Math.sin(i * 0.9 + f) * 2, 1 + Math.max(0, 5 - f * 2) * hump(i / 8)] as P3, w: 2.6 })), (t, e) => (e > 0.7 ? 0x14110e : Math.floor(t * 9) % 2 ? 0x8a8c92 : 0x4c4e54)); s.model(jawModel([0.6, 0, 0, 0, 0, 0, 0][f]), [0, 0, p]); if (f > 0 && f < 6) { spray(s, 14, [0, 0, 9], 0, 3.14, r * 0.6, 18, (f - 0.5) / 6, BLOOD, 3, 2.6); rocks(s, 5, 6, r * 0.6, 12, 0.1 + f * 0.17, 4, EARTH, 2); } } }),
  // ── 杖
  orbit: D({ n: 8, fps: 13, turn: 1, reach: (r) => r + 10, up: 40, light: [[255, 226, 150], 0.12], // 灯籠が外へ振り出された後に、香の煙がたなびく
    air(s, f, r) { const d = r * at4(f, [0.3, 0.62, 0.88, 1, 1, 1, 1, 1]); for (let i = 0; i < 3; i++) { const a0 = i * 2.094 + f * 0.26; for (let k = 0; k < 7; k++) { const a = a0 - 0.16 - k * 0.15, m = 4.6 - k * 0.45 - f * 0.25; if (m > 1) s.puff([Math.cos(a) * d, Math.sin(a) * d, 13 + k * 1.4 + f], m, [0xe4dcc8, 0xb8ae98, 0x847a68, 0x5a5246], 0.9 - f * 0.1 - k * 0.07, k + i * 9); } } } }),
  sending: D({ n: 5, fps: 13, turn: 16, reach: () => 30, up: 40, ahead: 8, // 手元に残る、吹き消えた灯心の煙と、散った蝋の滴
    air(s, f) { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42, p: P3 = [Math.cos(a) * 15, Math.sin(a) * 17, 13]; if (f < 2) s.tongue([p[0] + f * 3, p[1], 13], 10 - f * 4, 5 - f, WAXFIRE, rand(i, f), 0.3); s.stroke(Array.from({ length: 6 }, (_, j) => ({ p: [p[0] - j * 0.7, p[1] + Math.sin(j * 1.2 + f + i) * 1.6, 15 + j * (1.6 + f * 0.8)] as P3, w: 2.2 - j * 0.3 })), (t) => (t < f * 0.2 ? 0 : t > 0.6 ? 0x6e675c : 0xa49c8c)); if (f < 4) s.put([p[0] + f * 4, p[1], 11 - f * 3], 0xe8dcc0, 0, 2, 3 - (f >> 1)); } } }),
  knell: D({ n: 7, fps: 11, turn: 1, reach: (r) => r + 14, up: 40, // 鳴るたび、灰と金の粉が切れ切れの弧に掃き寄せられ、外へ押されていく。点や一本の輪の線にはしない
    ground(s, f, r) { const d = r * at4(f, [0.32, 0.54, 0.72, 0.85, 0.94, 1, 1.03]); for (const [k, n, w] of [[1, 13, 8], [0.7, 8, 6]] as const) for (let i = 0; i < n; i++) { if (rand(i, n, 1) < f * 0.13 - 0.12) continue; const a = ((i + 0.7 * rand(i, n, 2)) / n) * 6.283, h = (2.2 + 1.6 * rand(i, n, 3)) / n, e = d * k * (0.94 + 0.12 * rand(i, n, 4)), m = 7, arc = (o: number): { p: P3; w: number }[] => Array.from({ length: m }, (_, j) => { const u = j / (m - 1), q = a + (u - 0.5) * 2 * h; return { p: [Math.cos(q) * (e - o - 5 * (2 * u - 1) ** 2), Math.sin(q) * (e - o - 5 * (2 * u - 1) ** 2), 0] as P3, w: w * (1 - f * 0.08) * Math.sin(0.25 + u * 2.6) }; });
      s.stroke(arc(3), (u, v) => (noise(u * 9, v * 2 + i, 6) > 0.62 ? 0x5e5850 : 0x8a8274)); s.stroke(arc(0).map((q) => ({ p: q.p, w: q.w * 0.5 })), (u) => (noise(u * 8, i, 2) > 0.58 ? HOLY[3] : f < 3 ? HOLY[1] + G : HOLY[2])); } },
    air(s, f, r) { const d = r * at4(f, [0.32, 0.54, 0.72, 0.85, 0.94, 1, 1.03]); for (let i = 0; i < 16; i++) { const a = i * 0.393 + 0.2, l = 4 + 3 * rand(i, 2); if (f > 5 || rand(i, 3) < f * 0.12) continue; s.blade([Math.cos(a) * d, Math.sin(a) * d, 3 + 3 * rand(i, f)], [Math.cos(a) * (d + l), Math.sin(a) * (d + l), 6 + 3 * rand(i, f)], (t) => 1.7 * hump(0.1 + 0.8 * t), (_t, v) => (v < 0 ? HOLY[0] : HOLY[2]), HOLY[4]); } } }),
  rope: D({ n: 6, fps: 15, turn: 64, reach: (r) => r + 14, up: 40, ahead: 30, // 撚った太い縄が張り、先の輪が締まる。ほつれた端と結び目
    ground(s, f, r) { s.plane(0, 0, 0, r, (x, y, X, Y) => (x > 8 && x < r - 6 && Math.abs(y - Math.sin(x * 0.05 + f) * 2) < 2 && dith(X, Y, 0.45) ? 0x17120c : 0)); },
    air(s, f, r) { const sag = [8, 2, 0, 2, 7, 12][f], n = Math.max(20, Math.round(r / 3)), pt = (t: number): P3 => [9 + (r - 14) * t, Math.sin(t * 9 + f * 2) * (3 - f * 0.4), 14 - Math.sin(t * 3.1416) * sag], pts = Array.from({ length: n }, (_, i) => pt(i / (n - 1)));
      twine(s, pts, 2.3); for (const t of [0.3, 0.64]) knot(s, pt(t)); const R = at4(f, [12, 11, 8, 7, 7, 8]), e: P3 = [r - 5 + R, 0, 14]; twine(s, Array.from({ length: 24 }, (_, i) => { const a = 3.14 + (i / 23) * 6.283; return [e[0] + Math.cos(a) * R, e[1] + Math.sin(a) * R, e[2] - Math.sin(a) * R * 0.45] as P3; }), 1.6); knot(s, [r - 5, 0, 14]); for (let i = 0; i < 4; i++) s.line([r - 7, 0, 13], [r - 11 - i, (i - 1.5) * 2.4, 8 - i % 2 * 2], i % 2 ? HEMP[1] : HEMP[2], 1.2); } }),
  // ── 火（油と薬）
  splash: D({ n: 7, fps: 15, turn: 1, reach: (r) => r + 8, up: 44, // 割れた壺の破片と、王冠の形に跳ねる黒い油
    air(s, f, r) { const t = (f + 0.6) / 7, k = at4(f, [0.7, 1, 0.95, 0.6, 0.25, 0]); for (const i of Array.from({ length: 11 }, (_, j) => j).sort((a, b) => Math.sin(a * 0.571) - Math.sin(b * 0.571))) { const a = i * 0.571 + 0.2, d = r * (0.24 + 0.3 * t), h = (18 + 14 * rand(i, 2)) * k, o = 7 + 9 * t; if (h < 3) continue; const pts = [0, 0.4, 0.75, 1].map((u) => ({ p: [Math.cos(a) * (d + o * u), Math.sin(a) * (d + o * u), h * Math.sin(u * 1.9)] as P3, w: (8 - 5 * u) * (0.6 + 0.4 * k) })); s.stroke(pts, (u, e) => (e < 0.3 && u > 0.35 ? 0x6c6660 : e > 0.75 ? 0x2c2622 : 0x12100f)); s.put([Math.cos(a) * (d + o + 3), Math.sin(a) * (d + o + 3), h + 2], 0x141110, 0, 3, 3); s.put([Math.cos(a) * (d + o + 3), Math.sin(a) * (d + o + 3), h + 3], 0x76706a, 0, 1, 1); }
      rocks(s, 8, 4, r * 0.7, 30, 0.12 + f * 0.13, 2, [0xb08860, 0x7a5236, 0x4a3020], 3.4); } }),
  'hit:oildrop': D({ n: 5, fps: 21, turn: 8, reach: () => 18, up: 13, down: 19, seeds: 3,
    air(s, f, _r, q) {
      // 服には黒い染みが残る。弾かれた滴は落ちるまで、上端にだけ空が映る。
      const t = (f + 1) / 5;
      for (let i = 0; i < 4; i++) {
        const x = (15 * rand(i, q) - 3) * t, y = (rand(i, q, 1) - 0.5) * 19 * t;
        const z = (14 + rand(i, q, 2) * 24) * t * (1 - t) - 12 * t * t;
        s.put([x, y, z], 0x181512, 0, 2, f === 4 ? 1 : 3);
        if (f < 4) s.put([x, y, z + 1], 0x9b9080);
      }
    } }),
  oilflash: D({ n: 6, fps: 22, turn: 1, reach: r => r + 7, up: 24, seeds: 3, front: -6,
    // 火が一瞬裾に絡み、一歩遅れて足元を走る。壺や樽が割れる瞬間と分ける。
    air(s, f, r, q) {
      const t = f / 5, d = r * (0.15 + 0.82 * Math.sin(t * 1.57));
      for (let i = 0; i < 7; i++) {
        const a = i * 0.898 + q, x = Math.cos(a), y = Math.sin(a), u = rand(i, q, 1);
        const z = (1 - t) * (2 + u * (f < 2 ? 5 : 2)), w = 0.7 + 2 * u;
        const m = d * (0.7 + u * 0.3), l = m - (3 + 6 * (1 - t));
        s.stroke([{ p: [x*l, y*l, z], w: 0.6 }, { p: [x*m, y*m, z + t * u * 5], w }], FIRE[f < 2 ? 2 : 3] + G);
        if (f < 4) s.tongue([x*m, y*m, z], (10 - f * 2) * (0.5 + u), w + 1, FIRE.slice(1), u, x * 0.55);
      }
    } }),
  oilpool: D({ n: 8, fps: 18, turn: 1, reach: r => r * 1.12, up: 19, seeds: 3, light: [[255, 127, 57], 0.11],
    ground(s, f, r, q) {
      // 空気の通る縁を先に明るく。中央で殴り合う人には地面の火を重ねない。
      const k = (f + 1) / 8;
      s.plane(0, 0, 0, r, (x, y, X, Y) => {
        const a = noise(x * 0.17, y * 0.17, q);
        const d = Math.hypot(x, y) / r - 0.16 * a;
        if (d > 0.84 || !dith(X, Y, (0.81 - k * 0.66) * Math.min(1, 3.7 * (0.85 - d)))) return 0;
        if (Math.abs(d - 0.87 * k) < 0.08 && a > 0.46) return FIRE[2] + G;
        return d < k && a > 0.6 ? FIRE[4] : 0x231713;
      });
    },
    air(s, f, r, q) {
      const d = r * Math.min(0.91, (f + 3) / 9);
      flames(s, 12, d, 13 - f, f, q, 0.73, d * 0.82);
    } }),
  torch: D({ n: 8, fps: 15, turn: 1, reach: (r) => r * 1.35, up: 52, seeds: 2, light: [[255, 150, 60], 0.19], // 低く広がる火の皿
    ground(s, f, r, q) { s.plane(0, 0, 0, r, (x, y, X, Y) => { const d = Math.hypot(x, y) / r; return d < 0.95 && noise(x * 0.15 + 20, y * 0.15 + 20, q) > d - 0.1 && dith(X, Y, 1.1 - d) ? (f < 3 && noise(x * 0.3, y * 0.3, q) > 0.62 ? FIRE[3] + G : 0x17120f) : 0; }); },
    air(s, f, r, q) { const t = f / 7; if (f < 6) flames(s, 8, r * (0.55 + t * 0.5), 16 * (1 - t * 0.6), f, q); fireball(s, r * 0.36, t, q, 2); if (f < 5) spray(s, 10, [0, 0, 6], 0, 3.14, r * 1.2, 30, 0.1 + t, [FIRE[0], FIRE[2], FIRE[3]], q, 2, 1); rocks(s, 4, 6, r * 0.8, 20, 0.1 + t * 0.9, q + 3, [0xb0785a, 0x7a4630, 0x4a2a1c], 2); } }),
  keg: D({ n: 12, fps: 14, turn: 1, reach: (r) => r * 1.3, up: 150, seeds: 2, light: [[255, 160, 70], 0.6], // 樽が割れ、火柱が立ち、黒い傘になる
    ground(s, f, r, q) { cracks(s, r * 0.9, 1, 9, q + 6, { wide: 4, ...(f < 5 ? { core: FIRE[3] } : {}) }); s.plane(0, 0, 0, r * 0.75, (x, y, X, Y) => { const d = Math.hypot(x, y) / (r * 0.75); return dith(X, Y, 1.25 - d * 1.1) && noise(x * 0.1 + 9, y * 0.1 + 9, q) > d * 0.6 ? 0x15110e : 0; }); },
    air(s, f, r, q) { const t = f / 11, ringK = Math.min(1, 0.4 + t * 1.6); if (f < 7) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + q, d = r * ringK * 0.92; s.puff([Math.cos(a) * d, Math.sin(a) * d, 5 + f], r * 0.13, f < 3 ? [FIRE[1], FIRE[2], FIRE[3], FIRE[4]] : f < 5 ? [FIRE[3], SMOKE[1], SMOKE[2], SMOKE[3]] : SMOKE, 1 - Math.max(0, f - 4) * 0.25, i, f < 3 ? 1 : 0); } const H = 20 + 86 * Math.min(1, t * 1.9); for (let i = 0; i < 7; i++) { const z = (i / 7) * H, hot = t * 1.5 + i * 0.03; s.puff([(rand(i, q) - 0.5) * 9, 0, z], r * (0.13 + 0.05 * rand(i, q, 2)), hot < 0.4 ? [FIRE[0], FIRE[1], FIRE[2], FIRE[3]] : hot < 0.75 ? [FIRE[2], FIRE[3], FIRE[4], SMOKE[3]] : SMOKE, Math.min(1, 1.9 - hot), i, hot < 0.6 ? 1 : 0); } for (let i = 0; i < 9; i++) { const a = i * 0.7 + q, hot = t * 1.4 + rand(i, q, 3) * 0.2; s.puff([Math.cos(a) * r * 0.26 * (0.5 + t), Math.sin(a) * r * 0.26 * (0.5 + t), H + (rand(i, q, 4) - 0.3) * 18], r * 0.2, hot < 0.45 ? [FIRE[0], FIRE[1], FIRE[2], FIRE[3]] : hot < 0.8 ? [FIRE[2], FIRE[3], FIRE[4], SMOKE[3]] : SMOKE, Math.min(1, 1.9 - hot), i + 20, hot < 0.7 ? 1 : 0); } for (let i = 0; i < 8; i++) { const a = i * 0.8 + q, d = r * 1.1 * t * (0.6 + rand(i, q, 5) * 0.5), z = 90 * t * (1 - t) * (1 + rand(i, q, 6)); if (f < 10) s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, z], w: 3 }, { p: [Math.cos(a) * d + Math.cos(f + i) * 8, Math.sin(a) * d + Math.sin(f + i) * 8, z + 3], w: 3 }], i % 3 ? WOOD[1] : 0x5c5e64); } if (f < 5) spray(s, 14, [0, 0, 8], 0, 3.14, r * 1.2, 46, 0.1 + t * 1.6, [FIRE[0], FIRE[1], FIRE[3]], q, 2.4, 1); } }),
  smokeBloom: D({ n: 8, fps: 11, turn: 1, reach: (r) => r + 14, up: 60, // 焚いた薬草の束から灰白の煙が湧き、赤い熾が粉になって昇る
    ground(s, f) { blob(s, 9, 4, (d, X, Y) => (d > 0.7 ? (dith(X, Y, 0.6) ? 0x17120f : 0) : noise(X * 0.6 + 40, Y * 0.6 + 40, f >> 1) > 0.55 ? 0xe8542c + G : 0x2a1a14)); },
    air(s, f, r) {
      const k = at4(f, [0.36,0.57,0.79,0.93,1,1,1,1]);
      // 高い煙は両脇に流し、術者と踏み込んだ相手の手元を残す。
      for (let i=0; i<12; i++) {
        const a = i*2.4, d = r * (0.67+0.24*rand(i,1)) * k;
        const weight = 0.38+0.36*Math.abs(Math.cos(a));
        s.puff([Math.cos(a)*d, Math.sin(a)*d, 3+rand(i,2)*7+f], 6+rand(i,3)*5, HERB, weight * (1-f*0.115), i);
      }
      for (let i=0; i<8; i++) {
        const a = i*1.7, z = 4+f*(2+3*rand(i,5))+6*rand(i,6);
        if (rand(i,7) < f*0.1) continue;
        s.put([Math.cos(a)*r*0.5*k*rand(i,8),Math.sin(a)*r*0.5*k*rand(i,8),z], i%3?0xe8542c:0xffa050, 1, 2, i%2+1);
      }
    },
  }),
  // ── 祈り
  smite: D({ n: 9, fps: 15, turn: 1, reach: (r) => Math.max(38, r), up: 190, light: [[255, 232, 160], 0.3], // 天から落ちて突き立つ、処刑の大剣。鍔・柄・樋まである物の形で、光の帯にしない。最後は欠片に割れて散る
    ground(s, f, r) { cracks(s, r * 1.05, at4(f, [0.4, 0.9, 1]), 6, 5, { wide: 2.4, ...(f < 6 ? { core: HOLY[2], lip: HOLY[3] } : {}) }); },
    air(s, f, r) { const lift = [70, 0, 0, 0, 0, 0][f] ?? 0, k = [1, 1, 1, 1, 0.82, 0.55, 0.28, 0, 0][f]; if (k > 0) { const Z = (z: number): P3 => [0, 0, z + lift], off = (_t: number, _v: number, X: number, Y: number): boolean => k < 1 && noise(X * 0.35 + 50, Y * 0.35 + 50, 2) > k;
        if (f === 0) for (const x of [-7, 0, 7]) s.blade([x, 0, 100 + lift - Math.abs(x) * 2], [x * 0.5, 0, 186], (t) => 1.8 * (1 - t), (_t, v) => (v < 0 ? HOLY[2] : HOLY[3]));
        s.blade(Z(-4), Z(74), (t) => (t < 0.16 ? t * 44 : 7 - t * 0.6), (t, v, X, Y) => (off(t, v, X, Y) ? 0 : Math.abs(v) < 0.2 && t > 0.2 ? HOLY[3] : v > 0.78 ? 0xffffff + G : v > 0 ? HOLY[0] + G : v > -0.72 ? 0xe4d2a0 : HOLY[2]), 0x4a3410);
        s.blade([-18, 0, 77 + lift], [18, 0, 77 + lift], (t) => 2.4 + 2 * Math.abs(t * 2 - 1) ** 3, (t, v, X, Y) => (off(t, v, X, Y) ? 0 : v < -0.2 ? HOLY[1] : v < 0.4 ? HOLY[2] : HOLY[3]), 0x4a3410);
        s.blade(Z(80), Z(96), () => 2, (t, v, X, Y) => (off(t, v, X, Y) ? 0 : (Y & 3) === 0 ? 0x4a2a1a : v < 0 ? 0x9a5a3a : 0x6a3a24), 0x2a1810); s.blade(Z(95), Z(101), (t) => 3.4 * hump(0.15 + t * 0.7, 0.6), (t, v, X, Y) => (off(t, v, X, Y) ? 0 : v < 0 ? HOLY[1] : HOLY[3]), 0x4a3410); }
      if (f > 0 && f < 5) dust(s, 7, r * (0.3 + f * 0.16), 6, 0.85 - f * 0.18, 4, [0xe4d2a0, EARTH[0], EARTH[1], EARTH[2]]);
      if (f > 3) for (let i = 0; i < 14; i++) { const t = (f - 3) / 6, a = i * 0.9 + 0.3, d = 5 + r * 0.8 * t, z = 74 * rand(i, 4) * (1 - t * t) + 4; if (rand(i, 5) > 1.3 - t) continue; pane(s, [Math.cos(a) * d, Math.sin(a) * d, z], 4 + 2 * rand(i, 6), 7 + 4 * rand(i, 7), i, Math.sin(f + i) * 0.8); } } }),
  aegis: D({ n: 7, fps: 14, turn: 1, reach: () => 34, up: 66, front: 9, light: [[255, 232, 170], 0.12], air(s, f) { cage(s, 1, at4(f, [0.25, 0.55, 0.85, 1]), f); } }),
  aegisBack: D({ n: 7, fps: 14, turn: 1, reach: () => 34, up: 66, front: -9, air(s, f) { cage(s, -1, at4(f, [0.25, 0.55, 0.85, 1]), f); } }),
  aegisBreak: D({ n: 8, fps: 15, turn: 1, reach: (r) => r + 14, up: 70, light: [[255, 232, 170], 0.22], // 金具が折れ、厚い硝子が外へ割れて飛ぶ
    air(s, f, r) { const t = (f + 0.6) / 8; for (const i of Array.from({ length: 24 }, (_, j) => j).sort((a, b) => Math.sin(a * 0.262) - Math.sin(b * 0.262))) { const a = i * 0.262 + rand(i, 1) * 0.3, d = 15 + (r - 10) * Math.sqrt(t) * (0.55 + 0.45 * rand(i, 2)), z = 8 + 62 * t * (1 - t) * (0.5 + rand(i, 4)) + 14 * (1 - t) * rand(i, 9), p: P3 = [Math.cos(a) * d, Math.sin(a) * d, z]; if (rand(i, 3) > 1.35 - t) continue; if (i % 4 === 0) { const b = i + f * 0.9; s.stroke([-1, 0, 1].map((u) => ({ p: [p[0] + Math.cos(b) * u * 7, p[1] + Math.sin(b) * u * 7, z + (1 - u * u) * 5] as P3, w: 3.6 })), 0x3a2810); s.stroke([-1, 0, 1].map((u) => ({ p: [p[0] + Math.cos(b) * u * 7, p[1] + Math.sin(b) * u * 7, z + (1 - u * u) * 5] as P3, w: 1.8 })), (_u, e) => (e < 0.5 ? HOLY[1] : HOLY[3])); } else pane(s, p, 6 + rand(i, 5) * 5, 8 + rand(i, 6) * 8, i, Math.sin(i + f * 1.4)); } } }),
  nova: D({ n: 10, fps: 16, turn: 1, reach: (r) => r + 12, up: 44, light: [[255, 236, 200], 0.2], // 外へ広がる花の輪：通った地に白い花が咲いて萎れ、花びらが風に乗る
    ground(s, f, r) { const d = r * Math.min(1, 0.2 + f * 0.13), N = Math.max(10, Math.round((r * r) / 330)); for (const [x, y, q, i] of Array.from({ length: N }, (_, i) => { const a = i * 2.399, q = r * 0.97 * Math.sqrt((i + 0.6) / N); return [Math.cos(a) * q, Math.sin(a) * q, q, i] as const; }).sort((a, b) => a[1] - b[1])) { if (q > d) continue; const age = (d - q) / r * 7 + (f > 6 ? (f - 6) * 1.6 : 0); bloom(s, x, y, age, i); } },
    air(s, f, r) { const d = r * Math.min(1.02, 0.2 + f * 0.13); for (let i = 0; i < 46; i++) { const a = i * 2.4 + f * 0.09, e = d - 2 - 20 * rand(i, 2), z = 6 + 13 * rand(i, 3) + 5 * Math.sin(f * 0.8 + i); if (f > 6 && rand(i, 4) < (f - 6) * 0.32) continue; const x = Math.cos(a) * e, y = Math.sin(a) * e, b = a + 1.6 + Math.sin(f + i), l = 7 + 3 * rand(i, 5); s.blade([x, y, z], [x + Math.cos(b) * l, y + Math.sin(b) * l, z + 3 * Math.sin(f * 1.4 + i)], (t) => 1.9 * hump(0.06 + t * 0.7, 0.8), (t, v) => (t > 0.78 ? HOLY[2] : v < 0.1 ? 0xfffaf0 : 0xd8c8a4)); } } }),
  bellfall: D({ n: 3, fps: 18, turn: 1, reach: (r) => r, up: 150, light: [[255, 226, 150], 0.1], // 千切れた綱を引いて落ちてくる、白い小鐘
    ground(s, f, r) { const k = [0.5, 0.75, 1][f]; blob(s, r * 0.5 * k, 3, (d, X, Y) => (dith(X, Y, 1.2 - d) ? 0x120e08 : 0)); }, air(s, f) { const z = [94, 54, 16][f], w = [0.3, -0.2, 0.1][f]; twine(s, Array.from({ length: 9 }, (_, i) => [Math.sin(i * 0.7 + f * 2) * (1 + i * 0.5), 0, z + 30 + i * 3.6] as P3), 1.2); s.model(chimeModel(w), [0, 0, z]); } }),
  bellland: D({ n: 11, fps: 14, turn: 1, reach: (r) => r * 1.25, up: 66, light: [[255, 226, 150], 0.18], // 斜めにめり込んだ小鐘がしばらく揺れて残り、罅から割れて白い欠片になる。煙は裾だけにして、鐘の形を隠さない
    ground(s, _f, r) { s.plane(0, 0, 0, r * 0.62, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.36 + 0.14 * noise(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, 3))); return d > 1.15 ? 0 : d > 0.88 ? (rand(Math.floor(a * 9), 3) < 0.8 ? ((x * s.s + y * s.c) < 0 ? EARTH[2] : EARTH[0]) : HOLY[3]) : dith(X, Y, 1.3 - d * 0.6) ? 0x15100a : EARTH[4]; }); },
    air(s, f, r) { if (f < 4) dust(s, 8, r * (0.55 + f * 0.13), 4, 0.6 - f * 0.14, 4, [0xe8dcc0, EARTH[0], EARTH[1], EARTH[2]]); const k = [1, 1, 1, 1, 1, 1, 0.8, 0.5, 0.25, 0, 0][f]; if (k > 0) s.model(chimeModel([0.1, 0.5, 0.3, 0.5, 0.4, 0.4, 0.4, 0.4, 0.4][f]), [0, 0, -4], 0.4, 0, k); if (f > 5) { const t = (f - 5) / 6; for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.2, d = 8 + r * 0.8 * t * (0.5 + rand(i, 2) * 0.6), [X, Y] = s.at([Math.cos(a) * d, Math.sin(a) * d, 6 + 70 * t * (1 - t) * (0.4 + rand(i, 3))]); if (rand(i, 4) > 1.3 - t) continue; chip(s, X, Y, 2.2 + 2 * rand(i, 5), i, [0xfff6de, 0xe0c890, 0xa07c3c]); } } } }),
  warden: D({ n: 8, fps: 12, turn: 1, reach: () => 34, up: 56, front: -14, light: [[200, 216, 240], 0.2], // 傾いた墓石が土を割って立ち、冷たい霧が這い出る。墓石は暗い石にして奥へ並べ、呼ばれた者がその前に立つのを隠さない
    ground(s, f) { const k = at4(f, [0.6, 1, 1, 1, 1, 1, 0.9, 0.7]); s.plane(0, 0, 0, 30, (x, y, X, Y) => { const u = x / 15 + 0.12 * (noise(y * 0.3 + 30, 4, 3) - 0.5), v = (y - 10) / (11 * k), d = Math.max(Math.abs(u), Math.abs(v)); return d < 0.8 ? (v < -0.35 ? 0x2a2118 : 0x07080c) : d < 1.3 && noise(x * 0.3 + 20, y * 0.3 + 20, 5) > 0.36 ? EARTH[y < 10 ? 2 : 1] : d < 1.6 && dith(X, Y, 0.4) ? EARTH[2] : 0; }); },
    air(s, f, _r, q) { const DIM = [0x565c68, 0x3c414c, 0x2b2f38, 0x1c1f26], h = Math.round(38 * at4(f, [0.35, 0.8, 1, 1, 1, 1, 0.8, 0.4])), W = 11; for (let j = 0; j < h; j++) { const top = h > 26 && j > h - W ? Math.sqrt(Math.max(0, 1 - ((j - (h - W)) / W) ** 2)) : 1, w = Math.round(W * top), lean = Math.round(j * 0.12); for (let i = -w - 1; i <= w + 5; i++) { const side = i > w, X = i + lean - 2, Y = -j - 11 + (side ? -(i - w) >> 1 : 0), n = noise(i * 0.3 + 30, j * 0.3 + 30, 7); if (i === -w - 1 || i === w + 5) { s.dot(X, Y, 0x101114); continue; } if (h > 34 && j > h - 7 && i > 3 && n > 0.45) continue; s.dot(X, Y, side ? DIM[3] : Math.abs(i - (n - 0.5) * 8 - (j - 14) * 0.3) < 0.6 && j < 27 ? 0x17181b : i > -6 && i < 6 && j > 9 && j < 25 && j % 4 === 1 && rand(i, j, 3) < 0.72 ? DIM[3] : j < 7 && n > 0.45 ? 0x2f3a26 : i < -w + 2 || j > h - 3 ? DIM[0] : n > 0.6 ? DIM[2] : DIM[1]); } }
      for (let i = 0; i < 9; i++) { const u = ((f * 0.14 + i / 9) % 1), a = 0.3 + i * 0.7; if (f > 6) break; s.puff([Math.cos(a) * 22 * u, 10 + Math.sin(a) * 8 * u, 1 + 16 * u * (i % 3 === 0 ? 1.4 : 0.4)], 4.6 * (1 - u * 0.5), [0xd4e0ee, 0x93a8c4, 0x5a6d8e, 0x38465f], 0.85 * (1 - u) + 0.1, i + q); } } }),
  // ── 穢れ
  wallhands: D({ n: 8, fps: 12, turn: 1, reach: () => 28, up: 40, seeds: 3, // 橋脚の人柱：石の間から、積まれた者の手が並んで出る
    ground(s, _f) { cracks(s, 24, 1, 5, 4, { wide: 2.6 }); },
    air(s, f, _r, q) { const k = at4(f, [0.4, 0.9, 1, 1, 1, 0.8, 0.5, 0.2]); [[-7, -4, 0.4], [7, -2, 2.2], [0, 6, 4]].forEach(([x, y, a], i) => s.model(handModel(((f + i + q) % 3) * 0.4, Math.max(4, Math.round((i === 2 ? 19 : 14) * k))), [x, y, 0], a + q)); rocks(s, 7, 6, 24, 16, (f + 1) / 8, q); } }),
  raise: D({ n: 9, fps: 11, turn: 1, reach: () => 40, up: 52, light: [[150, 190, 90], 0.12], // 黒緑の腐りが染み出し、そこから骨の手が何本も伸びる。土煙は上げない
    ground(s, f) { const k = at4(f, [0.55, 0.85, 1]); blob(s, 27 * k, 3, (d, X, Y) => (d > 0.86 ? (dith(X, Y, 0.7) ? ROT[3] : 0) : d > 0.6 ? (noise(X * 0.3 + 40, Y * 0.5 + 40, 3) > 0.55 ? ROT[2] : ROT[4]) : ROT[5])); for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; s.stroke([{ p: [Math.cos(a) * 20, Math.sin(a) * 20, 0], w: 4 }, { p: [Math.cos(a + 0.2) * 29 * k, Math.sin(a + 0.2) * 29 * k, 0], w: 2.4 }, { p: [Math.cos(a) * 37 * k, Math.sin(a) * 37 * k, 0], w: 0.7 }], (_t, e) => (e > 0.6 ? ROT[3] : ROT[5])); } },
    air(s, f) { const k = at4(f, [0.3, 0.7, 1, 1.05, 1, 1, 0.75, 0.45, 0.2]); [[-13, -8, 0], [7, -11, 1.4], [15, 2, 2.6], [-16, 6, 4], [-1, -1, 5.2], [6, 11, 3.4]].forEach(([x, y, a], i) => s.model(handModel(((f + i) % 3) * 0.4, Math.max(4, Math.round((i === 4 ? 25 : 16 + (i % 2) * 3) * k))), [x, y, 0], a)); for (let i = 0; i < 4; i++) tendril(s, [Math.cos(i * 1.6 + 0.8) * 13, Math.sin(i * 1.6 + 0.8) * 13, 0], i * 1.6 + 0.8, 15 * hump((f + 1) / 10), 3.4, i % 2 ? 0.7 : -0.7); } }),
  lance: D({ n: 6, fps: 15, turn: 16, reach: () => 34, up: 40, ahead: 6, // 手首から噴いた黒い血が、棘になって固まる
    ground(s) { blob(s, 9, 2, (d) => (d > 0.8 ? BLOOD[2] : BLOOD[3])); },
    air(s, f) { const k = at4(f, [0.7, 1, 1, 0.75, 0.5, 0.25]); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.46, l = (12 + 8 * rand(i, 3)) * k; s.blade([6, 0, 14], [6 + Math.cos(a) * l, Math.sin(a) * l, 14 + (rand(i, 2) - 0.4) * 16 * k], (t) => (1 - t) * 2.6 + 0.3, (t, v) => (t > 0.86 ? ROT[1] : v < -0.2 ? BLOOD[0] : v < 0.4 ? BLOOD[2] : BLOOD[3]), 0x0c0806); } spray(s, 12, [8, 0, 14], 0, 0.9, 30, 10, (f + 1) / 7, [BLOOD[1], BLOOD[2], BLOOD[3], ROT[3]], 2, 2.6); } }),
  mireBurst: D({ n: 8, fps: 13, turn: 1, reach: (r) => r + 10, up: 50, seeds: 2, // 泥の下の屍の気が膨れて弾ける。黒い泥の泡と、押し上げられたあばら骨
    ground(s, f, r, q) { blob(s, r * at4(f, [0.6, 0.85, 0.95]), q, (d, X, Y) => (d > 0.9 ? (dith(X, Y, 1 - f * 0.09) ? ROT[3] : 0) : dith(X, Y, 1.5 - f * 0.12 - d * 0.4) ? (noise(X * 0.2 + 20, Y * 0.4 + 20, q) > 0.6 ? ROT[4] : 0x0d100a) : 0)); },
    air(s, f, r, q) { const t = (f + 0.5) / 8;
      if (f > 0 && f < 7) for (let i = 0; i < 5; i++) { const h = 26 * hump(t * 0.95 + 0.05, 0.6) * (1 - Math.abs(i - 2) * 0.12); for (const sg of [-1, 1]) { const pts = Array.from({ length: 8 }, (_, j) => { const u = j / 7; return { p: [sg * (3 + 13 * Math.sin(u * 2.6)), (i - 2) * r * 0.22, h * u] as P3, w: 3.4 * (1 - u * 0.6) }; }); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x0d0f08); s.stroke(pts, (_u, e) => (e < 0.45 ? BONE[1] : BONE[2])); } }
      const list = Array.from({ length: 9 }, (_, i) => { const a = i * 2.4 + q, d = r * 0.72 * Math.sqrt((i + 0.4) / 9); return [Math.cos(a) * d, Math.sin(a) * d, i] as const; }).sort((a, b) => a[1] - b[1]);
      for (const [x, y, i] of list) { const g = f - (i % 4) * 0.8, R = 4 + 5 * rand(i, q); if (g < 0) continue; if (g < 2.4) { const k = R * (0.5 + g * 0.24), [X, Y] = s.at([x, y, k * 0.5]); for (let j = -Math.ceil(k); j <= k * 0.6; j++) for (let u = -Math.ceil(k); u <= k; u++) { const d = Math.hypot(u, j) / k; if (d > 1) continue; s.dot(Math.round(X) + u, Math.round(Y) + j, d > 0.84 ? 0x0a0c07 : u < -k * 0.2 && j < -k * 0.3 && d < 0.72 ? ROT[1] : d > 0.6 ? ROT[3] : ROT[4]); } } else spray(s, 7, [x, y, 3], 0, 3.14, 16 + R, 16, Math.min(0.95, (g - 2.4) / 4), [ROT[2], ROT[3], 0x12160c], i, 3); } } }),
  bones: D({ n: 5, fps: 16, turn: 1, reach: () => 56, up: 40, // 背から抜けた骨が、輪に開いて飛び出す
    ground(s, f) { blob(s, 13 + f * 2, 5, (d, X, Y) => (dith(X, Y, 1.1 - d * 0.7 - f * 0.14) ? ROT[d > 0.6 ? 4 : 5] : 0)); },
    air(s, f) { for (const i of Array.from({ length: 12 }, (_, j) => j).sort((a, b) => Math.sin(a * 0.5236) - Math.sin(b * 0.5236))) { const a = i * 0.5236, d = 12 + f * 8; if (f < 3) bone(s, [Math.cos(a) * d, Math.sin(a) * d, 14 + (i % 2) * 4], [Math.cos(a + 0.5) * 0.94, Math.sin(a + 0.5) * 0.94, 0.3], 12, 3, 1.6); if (f > 0) { const p: P3 = [Math.cos(a) * (d - 9), Math.sin(a) * (d - 9), 13]; s.stroke([{ p, w: 2.6 - f * 0.4 }, { p: [Math.cos(a - 0.2) * (d - 18), Math.sin(a - 0.2) * (d - 18), 11], w: 0.6 }], (_t, e) => (e > 0.5 ? ROT[4] : ROT[2])); } } } }),
  shadow: D({ n: 8, fps: 14, turn: 1, reach: () => 42, up: 58, // 外套を着た人の影が、裾から崩れて地へ流れ落ちる
    ground(s, f) { blob(s, 12 + f * 4, 6, (d, X, Y) => (dith(X, Y, 1.3 - d * 0.7 - Math.max(0, f - 4) * 0.25) ? (d > 0.8 ? SHADE[2] : SHADE[4]) : 0)); },
    air(s, f) { const k = f / 8, drop = f * 3.6; for (let j = 0; j < 44; j++) { const y = j / 44, w = y < 0.2 ? 5 * Math.sqrt(Math.max(0, 1 - ((y - 0.11) / 0.11) ** 2)) : y < 0.26 ? 3.4 : y < 0.44 ? 4 + (y - 0.26) * 34 : 10 - (y - 0.44) * 1.5 + 3 * (y - 0.44) ** 2 * (1 + k * 6); for (let i = -Math.ceil(w); i <= w; i++) { if (Math.abs(i) > w) continue; const run = noise(i * 0.42 + 30, 3, 4) * f * 3.4 + drop * (0.3 + y), Y = Math.min(1, Math.round(j - 43 + run)), X = Math.round(i + Math.sin(j * 0.22 + f * 0.7) * k * 6 * y); if (noise(i * 0.35 + 50, (j - run) * 0.16 + 50, 9) > 1.12 - k * 0.95) continue; const e = Math.abs(i) / (w + 0.01); s.dot(X, Y, e > 0.82 ? (i < 0 ? SHADE[0] : SHADE[1]) : noise(i * 0.5 + 9, j * 0.12 + 9, 5) > 0.6 ? SHADE[2] : SHADE[4]); } }
      if (f < 3) for (const v of [-2, 2]) s.dot(v, -38 + Math.round(drop * 0.4), ROT[1], 1);
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.4, l = (13 + f * 4) * (1 - Math.max(0, f - 4) * 0.2); if (l > 4) s.stroke([{ p: [Math.cos(a) * 6, Math.sin(a) * 6, 1], w: 5 - f * 0.4 }, { p: [Math.cos(a + 0.3) * l * 0.7, Math.sin(a + 0.3) * l * 0.7, 2 + 3 * hump(f / 7)], w: 3.4 - f * 0.3 }, { p: [Math.cos(a) * l, Math.sin(a) * l, 0], w: 0.7 }], (_t, e) => (e > 0.62 ? SHADE[2] : SHADE[4])); } } }),
  shadowBurst: D({ n: 7, fps: 17, turn: 1, reach: (r) => r * 1.1, up: 54, seeds: 2, // 影から黒い棘が八方へ
    ground(s, _f, r) { s.plane(0, 0, 0, r * 0.75, (x, y, X, Y) => (dith(X, Y, 1.3 - Math.hypot(x, y) / (r * 0.6)) ? 0x0a0c0a : 0)); },
    air(s, f, r, q) { const k = at4(f, [0.6, 1, 1.05, 1, 0.75, 0.45, 0.2]); for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].sort((a, b) => Math.sin(a * 0.571 + q) - Math.sin(b * 0.571 + q))) { const a = i * 0.571 + q, d = r * 0.3, l = r * (0.5 + 0.28 * rand(i, q)) * k, h = (20 + 16 * rand(i, q, 2)) * k; s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, 0], w: 9 }, { p: [Math.cos(a) * (d + l), Math.sin(a) * (d + l), h], w: 1 }], (t, e) => (e > 0.7 ? ROT[2] : t > 0.88 ? ROT[1] + G : 0x0b0d0b)); } } }),
  corpseburst: D({ n: 8, fps: 16, turn: 1, reach: (r) => r * 1.1, up: 64, seeds: 2, // 腹が裂け、あばらと腸が開く
    ground(s, f, r, q) { s.plane(0, 0, 0, r * 0.8, (x, y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (r * (0.35 + 0.35 * noise(a * 3 + 20, 2, q)) * Math.min(1, 0.5 + f * 0.25)); return d < 1 ? d < 0.7 ? BLOOD[3] : noise(x * 0.3, y * 0.3, q) > 0.5 ? ROT[4] : BLOOD[2] : 0; }); },
    air(s, f, r, q) { const t = (f + 0.6) / 8; if (f < 5) for (let i = 0; i < 8; i++) { const a = i * 0.785 + q, o = Math.min(1, 0.4 + f * 0.3); s.stroke(Array.from({ length: 7 }, (_, j) => { const u = j / 6; return { p: [Math.cos(a) * (4 + u * 13 * o), Math.sin(a) * (4 + u * 13 * o), Math.sin(u * 2.2) * 15] as P3, w: 3.4 - u * 2 }; }), (u, e) => (e > 0.7 ? 0x241c12 : u > 0.7 ? BONE[0] : BONE[1])); } gore(s, t, r, q); if (f < 5) dust(s, 7, r * (0.25 + f * 0.13), 9, 0.85 - f * 0.18, q, [ROT[1], ROT[2], ROT[3], ROT[4]], 9); rocks(s, 7, 6, r, 34, 0.1 + t * 0.85, q, [0xb4544a, 0x7a2a28, 0x4a1618], 3); } }),
  shroud: D({ n: 7, fps: 11, turn: 1, reach: (r) => r, up: 50, front: 6, // 足元から這い上がった腐りが、裾になって体に巻き付く。体は隠さず、膝までに留める
    ground(s, f, r) { blob(s, r * at4(f, [0.3, 0.5, 0.7, 0.8, 0.8, 0.8]), 4, (d, X, Y) => (dith(X, Y, 1.35 - d - Math.max(0, f - 3) * 0.2) ? (noise(X * 0.24 + 40, Y * 0.44 + 40, 3) > 0.58 ? ROT[3] : ROT[5]) : 0)); },
    air(s, f, r) { const w = hump((f + 1.4) / 8, 0.6); for (let i = 0; i < 5; i++) { const a = 0.25 + i * 0.66, sg = i % 2 ? 1 : -1, far = r * 0.42; const pts = Array.from({ length: 14 }, (_, j) => { const t = j / 13, d = far * (1 - t) + 12 * t, b = a + sg * t * t * 1.1; return { p: [Math.cos(b) * d, Math.sin(b) * d, (22 + 6 * rand(i, 2)) * w * t ** 1.4 + 3 * Math.sin(t * 7 + f)] as P3, w: 5.4 * (1 - t) + 1.2 }; }); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 1.8 })), ROT[3]); s.stroke(pts, (t, e) => (t > 0.88 ? ROT[1] : e < 0.3 && t < 0.7 ? ROT[4] : ROT[5])); } } }),
};
/** 薬煙：灰白。黄緑にすると穢れと取り違える。 */
/** 薬煙の灰白。日なたの光は黄みを足すので、青みへ寄せておかないと砂煙に見える。 */
export const HERB = [0xbcc4d0, 0x8f97a4, 0x676e7b, 0x474c57] as const;
const rainAt = (i: number, q: number, r: number): [number, number] => { const a = (i + rand(i, q, 91)) * 1.05 + q, d = r * Math.sqrt(0.08 + 0.85 * rand(i, q, 92)); return [Math.cos(a) * d, Math.sin(a) * d]; };

// ───── ふつうの一打（系統 × 三段）

export const arcs = (list: readonly [number, number, number, number, number][], o: { w: number; n?: number; heavy?: boolean; z?: number }): Strike[] => list.map(([a0, a1, ky, kx, dz], i) => D({
  n: i === 2 ? 5 : 4, fps: i === 2 ? 20 : 24, turn: 32, reach: (r) => r + 6, up: 34, ahead: 10,
  air(s, f, r) { const last = i === 2, h = at4(f, [0.62, 1, 1, 1, 1]), t = at4(f, last ? [0, 0, 0.3, 0.58, 0.8] : [0, 0.12, 0.5, 0.78]), k = at4(f, [1, 1, 0.85, 0.6, 0.4]), w = o.w * (last ? 1.45 : 1); if (o.heavy) slash(s, { r: r * 0.94, w: w * 1.7, a0, a1, head: h, tail: t, z: (o.z ?? 13) + dz, kx, ky, ramp: [STEEL[3], STEEL[4], 0x1e2434, 0x161a26], keep: k * 0.9, seed: i + 8, glow: 0 }); slash(s, { r, w, a0, a1, head: h, tail: t, z: (o.z ?? 13) + dz, kx, ky, keep: k, seed: i, ramp: i === 1 && !o.heavy ? [STEEL[0], STEEL[1], STEEL[2], STEEL[3]] : STEEL }); if (last && f < 4) for (let j = 0; j < 7; j++) s.puff([Math.cos(-1 + j * 0.33) * r * 0.85, Math.sin(-1 + j * 0.33) * r * 0.85, 1], 4.5 - f, EARTH, 0.8 - f * 0.2, j); },
}));
/** 打ち物の跡：刃の光ではなく、鈍い灰色の塊が押した空気と土。 */
export const blunt = (a0: number, a1: number, ky: number, dz: number): Strike => D({ n: 4, fps: 22, turn: 32, reach: (r) => r + 8, up: 34, ahead: 10,
  air(s, f, r) { const h = at4(f, [0.6, 1, 1, 1]), t = at4(f, [0.1, 0.3, 0.62, 0.84]), sg = a1 > a0 ? 1 : -1; for (let i = 0; i < 9; i++) { const u = t + (h - t) * (i / 8), a = a0 + (a1 - a0) * u, y = Math.sin(a) * r * 0.86; s.puff([Math.cos(a) * r * 0.86, y, 13 + dz + y * ky], 1.6 + 4.6 * (i / 8) * (1 - f * 0.12), [EARTH[0], EARTH[1], EARTH[2], EARTH[3]], i === 8 ? 1 : 0.35 + 0.5 * (i / 8) - f * 0.1, i); } const a = a0 + (a1 - a0) * h; if (f < 2) for (const o of [-0.34, 0, 0.34]) s.line([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 13 + dz], [Math.cos(a + sg * 0.3 + o) * r * 1.12, Math.sin(a + sg * 0.3 + o) * r * 1.12, 13 + dz], STONE[0], 2 - f * 0.6, 0.8); } });
export const SWINGS: Record<string, readonly Strike[]> = {
  sword: arcs([[1.28, -1.06, 0.22, 0.06, 1], [-1.17, 1.16, 0.2, 0, 0], [1.58, -1.49, 0, 0, 0]], { w: 9 }),
  great: [...arcs([[1.51, -1.35, 0.24, 0.05, 2], [-1.53, 1.43, 0.18, 0, 0]], { w: 13, heavy: true }), STRIKES.leap],
  spear: [STRIKES.jab, STRIKES.jab, D({
    n: 5, fps: 22, turn: 64, reach: r => r+9, up: 24, ahead: 35,
    air(s, f, r) {
      const end = r * [0.73,1,1,0.99,0.95][f], begin = end - [34,42,33,22,12][f];
      s.line([begin-10,0,14],[end-16,0,14],0xb39a78,3-f*0.5,0.9-f*0.18);
      spearHead(s, [end-18,0,14], [end,0,14], 4-f*0.48, 1-f*0.17);
      if (f < 3) for (const sign of [-1,1]) s.line([begin-9,sign*4,14],[end-10,sign*3,14],STEEL[1],1,0.72-f*0.22);
    },
  })],
  mace: [blunt(1.5, -0.9, 0.24, 4), blunt(-1.3, 1, 0.2, -2), D({
    n: 6, fps: 20, turn: 16, reach: r => r+8, up: 43, ahead: 6,
    ground(s, f, r) { cracks(s, r * 0.9, [0.37,0.86,1,1,1,1][f], 6, 19, {wide:2.2, deep:0x221c16}); },
    air(s, f, r) {
      if (f < 3) s.stroke([{p:[-18,12,38],w:1}, {p:[-5,4,19],w:5}, {p:[0,0,6],w:10-f*2}],
        (t,e) => e > 0.7 ? STONE[2] : t > 0.68 ? STONE[0] : STONE[1]);
      rocks(s,8,5,r*0.76,10,(f+0.45)/6,7,EARTH,2.6);
      dust(s,9,r*(0.32+0.12*f),6.5-f*0.6,0.9-f*0.16,6);
    },
  })],
  bow: [STRIKES.volley, STRIKES.volley, STRIKES.volley],
  rite: [STRIKES.sending, STRIKES.sending, D({
    n: 6, fps: 21, turn: 1, reach: r => r + 12, up: 38,
    ground(s, f, r) {
      const d = r * [0.35,0.64,0.85,1,1.03,1.05][f];
      // 一周を一枚に描く。八片ごとに同じ床を塗り直さない。
      s.plane(1,0,0,d+1,(x,y) => {
        const w = 4-f*0.56, v = d-Math.hypot(x,y);
        if (v < 0 || v > w) return 0;
        const a = ((Math.atan2(y,x)+Math.PI)*4/Math.PI)%1;
        return a > 0.91 || v > w*Math.sin(a*3.43) || rand(x,y,f) < 0.13*f ? 0 : v < 1.1 ? HOLY[1] : HOLY[3];
      });
    },
    air(s, f, r) {
      if (f < 3) s.line([0,0,2], [0,0,28 - f*9], HOLY[1], 4 - f, 0.85);
      dust(s, 11, r * Math.min(1, 0.44 + 0.22*f), 4 + f, 0.73 - f*0.13, 5);
    },
  })],
};
/** 両手武器の三段目：刃が地に食い込み、割れ目が前へ一筋走る。跳んで割る技（輪の板）とは別の絵にする。 */
SWINGS.great = [SWINGS.great[0], SWINGS.great[1], D({ n: 7, fps: 17, turn: 16, reach: (r) => r * 1.5, up: 60, ahead: 2,
  ground(s, _f, r) { s.stroke([{ p: [-r * 0.6, 0, 0], w: 3 }, { p: [0, 1, 0], w: 9 }, { p: [r * 0.6, -2, 0], w: 6 }, { p: [r * 1.25, 1, 0], w: 1 }], (_t, e) => (e > 0.74 ? EARTH[1] : e > 0.5 ? EARTH[3] : 0x0d0a07)); cracks(s, r * 0.7, 1, 6, 13, { wide: 2 }); },
  air(s, f, r) { if (f < 3) s.stroke(Array.from({ length: 14 }, (_, i) => { const a = 2.1 - (i / 13) * 2.3; return { p: [-r * 0.7 + Math.cos(a) * r * 1.15, 0, 6 + Math.sin(a) * 46] as P3, w: (i / 13) * [15, 11, 5][f] + 0.8 }; }), (t, e) => (f && rand(Math.floor(t * 26), f) < f * 0.2 ? 0 : e > 0.72 ? STEEL[3] : e > 0.4 ? STEEL[1] : STEEL[0] + G)); for (const [x, y, h] of [[-8, -7, 9], [2, 8, 13], [14, -8, 11], [24, 6, 8]] as const) s.stroke([{ p: [x, y, 0], w: 7 }, { p: [x + 3, y * 1.6, h * at4(f, [0.8, 1.2, 1.1, 0.9, 0.7, 0.4, 0.15])], w: 1.4 }], (t, e) => (e > 0.75 ? EARTH[4] : t > 0.65 ? EARTH[0] : EARTH[2])); rocks(s, 7, 6, r, 14, 0.1 + f * 0.14, 6, STONE, 2.9); if (f < 5) dust(s, 7, r * (0.45 + f * 0.13), 6, 0.9 - f * 0.18, 5); } })];
/** 香炉の三段目：鎖の先の香炉を大きく振り回し、香の煙が弧に尾を引く。地に灯を並べる絵は敵の大技に使うので、こちらでは使わない。 */
export const CENSER = D({ n: 7, fps: 16, turn: 16, reach: (r) => r + 14, up: 42, light: [[255, 200, 120], 0.12],
  air(s, f, r) { const a0 = 1.38, a = a0 - 2.76 * at4(f, [0.54, 0.85, 1, 1, 1, 1, 1]), d = r * at4(f, [0.85, 1, 0.91, 0.8, 0.64, 0.5, 0.32]), n = Math.round((a0 - a) / 0.14);
    for (let i = 0; i < n; i++) { const b = a0 - 0.14 * i, age = (b - a) / 2.76 + f * 0.06; if (age > 0.95) continue; s.puff([Math.cos(b) * d * (1 + age * 0.05), Math.sin(b) * d * (1 + age * 0.05), 12 + age * 13], 2.4 + 4.6 * Math.min(1, age * 2.4), [0xece4d0, 0xc0b69e, 0x8c826e, 0x5e5648], 1 - age * 0.95, i); if (i % 3 === 0 && age < 0.5) s.put([Math.cos(b) * d, Math.sin(b) * d, 9 - age * 14], FIRE[2], 1, 1, 2); }
    if (f < 6) { const e: P3 = [Math.cos(a) * d, Math.sin(a) * d, 9], m = Math.round(d / 5); for (let i = 3; i < m; i++) { const t = i / m; link(s, [e[0] * t, e[1] * t, 18 + (12 - 18) * t - Math.sin(t * 3.14) * 3], i % 2 === 0, [0xe0b858, 0x9a7030, 0x4c3414]); } s.model(censerModel(), [e[0], e[1], 4], a); } } });

// ───── 当たった手応え（傷の種類 × 体の作り）

/** 体から出る物：肉は血、骨は粉と欠片、鉄は火花、木は木片、虫は翅、霊は霧。 */
export type Stuff = ReturnType<typeof import('../game/foes').struck>;
const OUT: Record<Stuff, readonly number[]> = { flesh: BLOOD, bone: BONE, shell: [0xd5ceb8, 0x796579, 0x342f40, 0x201f2b], metal: [0xfff0c0, 0xffc860, 0xc87a30], wood: WOOD, ghost: [0xdce8f4, 0x9cb4cc, 0x5c7490] };
const hitArt = (wound: string, stuff: Stuff, big: boolean): Strike => { const L = big ? 1.55 : 1; return D({ n: big ? 6 : 4, fps: big ? 22 : 26, turn: 16, reach: () => (big ? 46 : 30), up: 34, down: 16, ahead: 8, seeds: 2,
  air(s, f, _r, q) {
    const t = (f + 0.5) / (big ? 6 : 4);
    if (wound === 'cut') { const w = at4(f, big ? [5, 6, 4, 2, 1] : [4, 3, 1.4, 0]); if (w) { const tilt = q % 2 ? 1 : -1, flake = OUT[stuff]; s.stroke([{ p: [-3, -13 * L * tilt, 8 * L], w: 0.6 }, { p: [1, 0, 1], w }, { p: [-3, 13 * L * tilt, -7 * L], w: 0.6 }], (_t, e) => (f > 1 ? (e > 0.5 ? flake[2] : flake[0]) : e > 0.6 ? flake[1] : e > 0.3 ? STEEL[1] : STEEL[0] + G)); } }
    else if (wound === 'pierce') { const out = [6, 16, 13, 5][f] ?? 0; if (f < 4) spearHead(s, [out * L - 15 * L, 0, 0], [out * L, 0, 0], 3 * L, 1 - f * 0.2); /* 背へ抜けた穂先と、口を開けた傷 */ s.blade([1, -3.4 * L, 2 * L], [1, 3.4 * L, -2 * L], (t) => (2.6 - f * 0.4) * hump(0.1 + t * 0.8), (_t, v) => (v < -0.3 ? BLOOD[0] : BLOOD[3]));  }
    else if (wound === 'blunt') { const n = big ? 9 : 6; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rand(i, q), d = (4 + 20 * t * (0.6 + 0.6 * rand(i, q, 2))) * L; chip(s, ...s.at([4 * t, Math.cos(a) * d, Math.sin(a) * d * 0.8 - 8 * t * t]), (2.6 - t * 1.4) * L, i + q, stuff === 'metal' ? STONE : OUT[stuff]); } dust(s, big ? 6 : 4, 6 + f * 4, 4.5 * L, 0.8 - f * 0.2, q, STONE, 0); }
    else if (wound === 'fire') { for (let i = 0; i < (big ? 6 : 4); i++) { const a = i * 1.6 + q; s.tongue([Math.cos(a) * 6 * L, Math.sin(a) * 6 * L, -7 + f * 3], (17 - f * 4) * L * (0.7 + 0.4 * rand(i, q)), 6 * L * (1 - f * 0.18), FIRE, rand(i, q, f), 0.2 * (i % 2 ? 1 : -1)); } spray(s, 6, [0, 0, 0], 0, 1.2, 24 * L, 14, t, [FIRE[1], FIRE[2], FIRE[4]], q, 1.6, 1); }
    else if (wound === 'holy') { // 焼き印：鐘の輪郭だけが灼けた線で浮き、内は体の陰影をそのまま見せる。面で塗ると、体が丸ごと白く抜ける
      const [X0, Y0] = s.at([4, 0, 0]), n = Math.round((big ? 8 : 6) * at4(f, [0.85, 1, 1, 1, 1, 1])), C = at4(f, big ? [HOLY[0], HOLY[1], HOLY[1], HOLY[2], HOLY[3], HOLY[4]] : [HOLY[0], HOLY[1], HOLY[2], HOLY[4]]), hot = f < (big ? 4 : 3), half = (j: number): number => { const v = (j + n) / (2 * n); return n * (v < 0.18 ? 0.3 : v < 0.72 ? 0.4 + (v - 0.18) * 0.62 : 0.94); };
      for (let j = -n; j <= n * 0.72; j++) { const h = Math.round(half(j)), top = j === -n || j > n * 0.72 - 1; for (let i = -h - 1; i <= h + 1; i++) { const a = Math.abs(i); if (a === h + 1 || top && a <= h + 1 && j === -n) { if (noise(i * 0.6 + 20, j * 0.6 + 20, q) > 0.35) s.dot(Math.round(X0) + i, Math.round(Y0) + j - (top && j === -n ? 1 : 0), 0x2a1a10); } if (a === h || top && a < h) s.dot(Math.round(X0) + i, Math.round(Y0) + j, C, hot ? 0.8 : 0); } } s.dot(Math.round(X0), Math.round(Y0 + n * 0.72) + 2, C, hot ? 0.8 : 0); s.dot(Math.round(X0), Math.round(Y0 + n * 0.72) + 3, C, hot ? 0.8 : 0);
      for (let i = 0; i < (big ? 4 : 2); i++) { const a = i * 1.7 + q + 0.6; s.tongue([2, Math.cos(a) * n * 1.1, n * 0.2 + f * 2 + 4 * rand(i, q)], (9 - f * 1.4) * L * (0.6 + 0.5 * rand(i, q, 3)), 3 * L, WAXFIRE.slice(1), rand(i, q, f), 0.12 * (i % 2 ? 1 : -1)); } spray(s, 5, [0, 0, 2], 0, 1.4, 20 * L, 14, t, [HOLY[1], HOLY[2], HOLY[3]], q, 1.5, 1); }
    else { for (let i = 0; i < 4; i++) tendril(s, [0, 0, -4], i * 1.6 + q, 15 * L * Math.sin((f + 1) * 0.7), 3, i % 2 ? 0.8 : -0.8); spray(s, 7, [0, 0, 0], 0, 1.6, 20 * L, 12, t, ROT.slice(1), q, 2.2); }
    if (wound !== 'fire' && wound !== 'taint') spray(s, big ? 15 : 8, [2, 0, 1], 0, wound === 'blunt' ? 1.5 : wound === 'pierce' ? 0.35 : 0.8, (wound === 'pierce' ? 36 : 28) * L, 13 * L, t, OUT[stuff], q + 2, big ? 2.6 : 2, stuff === 'metal' ? 1 : 0);
    if (stuff === 'bone' && big) for (let i = 0; i < 4; i++) { const a = (rand(i, q, 3) - 0.5) * 2; shard(s, [Math.cos(a) * 26 * t, Math.sin(a) * 26 * t, 16 * t * (1 - t) * 3], a + f, 6, 2); }
  } }); };
for (const w of ['cut', 'pierce', 'blunt', 'fire', 'holy', 'taint']) for (const st of Object.keys(OUT) as Stuff[]) for (const b of [0, 1]) STRIKES[`hit:${w}:${st}:${b}`] = hitArt(w, st, !!b);

// ───── 敵と場の出来事

export const link = (s: Sheet, p: P3, flat: boolean, ramp: readonly number[]): void => { const [X, Y] = s.at(p), x = Math.round(X), y = Math.round(Y); for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) { const e = flat ? Math.abs(j) : Math.hypot(i / 1.5, j); if (flat ? e > 0.6 || Math.abs(i) > 2 : e > 2.2 || e < 0.9) { continue; } s.dot(x + i, y + j, j < 0 ? ramp[0] : j > 0 ? ramp[2] : ramp[1]); } };
// 鎖の影は先に一続きに敷く。画面奥へ投げても手前の輪が奥の金属を塗り潰さない。
function drawChain(s: Sheet, points: P3[], gate: boolean) {
  const n = points.length - 1;
  s.stroke(points.map(p => ({ p, w: 3.8 })), 0x171514);
  for (let i = 1; i < points.length; i++) {
    const [x, y, z] = points[i], [u, v, h] = points[i - 1];
    if (i % 2 && i < n) {
      s.line([u, v, h], [x, y, z], 0x86827e, 1.8);
      continue;
    }
    const w = gate && i === n ? 3.5 : 2.2;
    const top: P3 = [(x + u) / 2, (y + v) / 2 + w, (z + h) / 2 + 1.2];
    const bottom: P3 = [(x + u) / 2, (y + v) / 2 - w, (z + h) / 2 - 1.2];
    s.line([u, v, h], bottom, 0x6f665e, 2);
    s.line(bottom, [x, y, z], 0x90816b, 1.8);
    s.line([u, v, h], top, 0xada7a2, 1.7);
    s.line(top, [x, y, z], gate && i === n ? 0xeed295 : 0xd6d3cc, 1.7);
  }
}

const chainArt = (gate: boolean): Strike => D({ n: 5, fps: gate ? 18 : 13, turn: 64, reach: r => r + 9, up: 26, ahead: 30,
  air(s, f, r) {
    const k = at4(f, gate ? [0.89, 1, 0.94, 0.68, 0.29] : [0.73, 1, 1, 0.9, 0.7]);
    const first = gate ? Math.min(12, r * 0.22) : 0, end = Math.max(first + 3, r * k);
    const n = Math.max(2, Math.round((end - first) / 6.5));
    const points = Array.from({ length: n + 1 }, (_, i): P3 => {
      const t = i / n, lift = Math.sin(t * Math.PI) * (gate ? 6 - f : 2);
      return [first + (end - first) * t, Math.sin(t * 7 + f) * (5 - f) * 0.65, (gate ? 16 - 9 * t : 10) + lift];
    });
    drawChain(s, points, gate);
  },
});
Object.assign(STRIKES, {
  // 敵の刃：弧の広さは一打の広さで選ぶ
  foeswing: foeCut(1.1, 0.42, 'rust'), foewide: foeCut(1.7, 0.36, 'rust'), poleswing: foeCut(1.1, 0.4, 'pole'), polewide: foeCut(1.7, 0.36, 'pole'), axeswing: foeCut(1.1, 0.46, 'axe'), axewide: foeCut(1.7, 0.4, 'axe'), ironswing: foeCut(1.1, 0.46, 'iron'), ironwide: foeCut(1.7, 0.4, 'iron'),
  // 血は傷を受けた側で出す。回避した時や壁を叩いた時にも同じ軌跡が残る。
  claws: D({ n: 5, fps: 22, turn: 16, reach: r => r + 6, up: 30, ahead: 8, air(s, f, r) {
    const head = at4(f, [0.44, 0.82, 1, 1, 1]), tail = at4(f, [0, 0, 0.24, 0.54, 0.77]);
    const spread = Math.min(6, r * 0.131), breadth = Math.min(4.2, r * 0.079) * (1 - f * 0.154);
    for (let i = -1; i <= 1; i++) {
      const nail = Array.from({ length: 11 }, (_, j) => {
        const u = tail + (head - tail) * j / 10, a = -0.68 + u * 1.36, d = r * 0.72 + i * spread;
        const p: P3 = [Math.cos(a) * d, Math.sin(a) * d + i * 1.5, (1 - u) * 18 + 3];
        return { p, w: Math.sin(j * Math.PI / 10) * breadth + 0.53 };
      });
      s.stroke(nail.map(o => ({ p: o.p, w: o.w + 1.3 })), 0x211716);
      s.stroke(nail, (u, e) => e > 0.51 ? RUST[2] : u > 0.63 ? BONE[0] : RUST[1]);
    }
  } }),
  // 両側の鋏が内向きに走り、先端だけが交差して離れる。
  pincers: D({ n: 5, fps: 25, turn: 16, reach: r => r + 3, up: 12, ahead: 7, air(s, f, r) {
    const gap = [0.19, 0.08, -0.07, -0.04, 0.04][f], base = [0.12, 0.11, 0.1, 0.08, 0.066][f];
    for (const side of [-1, 1]) {
      const marks = Array.from({ length: 9 }, (_, i) => {
        const u = i / 8, bend = Math.sin(u * Math.PI);
        const x = (0.16 + u * 0.76 + bend * 0.068 - Math.max(0, f - 2) * 0.048) * r;
        const y = side * (base * (1 - u) + gap * u + bend * (0.21 - f * 0.015)) * r;
        return { p: [x, y, 3.6 + 1.1 * bend + side * 0.65] as P3, w: (0.45 + bend * 1.84) * (1 - 0.12 * f) };
      });
      const tip = marks[8].p;
      marks.push({ p: [tip[0] - 0.6, tip[1] - side * 1.55, tip[2]], w: 0.45 });
      s.stroke(marks.map(o => ({ p: o.p, w: o.w + 1.36 })), 0x16141c);
      s.stroke(marks, (u, edge) => BONE[u > 0.69 ? 0 : edge < 0.46 ? 1 : 2]);
    }
  } }),
  lash: D({ n: 5, fps: 17, turn: 32, reach: (r) => r + 6, up: 34, ahead: 8, air(s, f, r) { // しなる枝の束。先の小枝が土を引っ掻く
    const a0 = -1 + at4(f, [0.3, 1, 1.6, 1.9, 2]); for (let k = 0; k < 3; k++) { if (f > 3 && k) continue; const pts = Array.from({ length: 10 }, (_, i) => { const u = i / 9, a = a0 - u * u * (0.9 - f * 0.14) + k * 0.12; return { p: [Math.cos(a) * r * u, Math.sin(a) * r * u, 20 * (1 - u) + k * 4 + 3] as P3, w: 5.4 * (1 - u) + 1 }; }); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 2 })), 0x140e08); s.stroke(pts, (_u, e) => e > 0.62 ? 0x1c1612 : e > 0.3 ? 0x3a2e24 : 0x5c4a38); }
    for (let i = 0; i < 6; i++) { const a = a0 - 0.5 - i * 0.1; s.puff([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 2], 4.4 - f * 0.6, EARTH, 0.8 - f * 0.15, i); } } }),
  foechop: D({ n: 6, fps: 17, turn: 32, reach: (r) => r + 8, up: 56, ahead: 12, ground(s, _f, r) { s.stroke([{ p: [8, 0, 0], w: 4 }, { p: [r * 0.5, 2, 0], w: 11 }, { p: [r * 0.85, -2, 0], w: 6 }, { p: [r, 0, 0], w: 1 }], (_t, e) => (e > 0.76 ? EARTH[1] : e > 0.52 ? EARTH[3] : 0x0d0a07)); }, air(s, f, r) { if (f < 2) s.stroke(Array.from({ length: 12 }, (_, i) => { const a = 1.9 - (i / 11) * 1.9; return { p: [Math.cos(a) * r * 0.92, 0, 4 + Math.sin(a) * 48] as P3, w: (i / 11) * (13 - f * 6) + 0.6 }; }), (_t, e) => (e > 0.7 ? DULL[3] : e > 0.36 ? DULL[2] : DULL[0])); for (let i = 0; i < 6; i++) { const x = r * (0.25 + i * 0.13); s.stroke([{ p: [x, (i % 2 ? 7 : -7), 0], w: 6 }, { p: [x + 3, (i % 2 ? 11 : -11), (7 + 6 * rand(i, 3)) * at4(f, [0.8, 1.2, 1, 0.7, 0.4, 0.15])], w: 1.4 }], (t, e) => (e > 0.75 ? EARTH[4] : t > 0.6 ? EARTH[0] : EARTH[2])); } if (f < 5) for (let i = 0; i < 6; i++) s.puff([r * (0.2 + i * 0.15), (rand(i, 2) - 0.5) * 26, 3 + f * 2], 7 + f, EARTH, 0.85 - f * 0.17, i); } }),
  // 土を割る予兆の続き。中央を空けて、突き出した頭骨の両脇から短い肋骨が跳ねる。
  'slam:worm': D({ n: 7, fps: 21, turn: 1, reach: r => r + 6, up: 18, seeds: 3,
    ground(s, f, r, q) {
      turned(s, r * 0.62, q);
      cracks(s, r * (f === 0 ? 0.83 : 1), 1, 6, q);
    },
    air(s, f, r, q) {
      rocks(s, 7, r * 0.59, r * 1.05, 10, (f + 1) / 7, q, EARTH, 2.6);
      const h = [7, 11, 8, 5, 2, 0, 0][f];
      if (!h) return;
      for (let j = 0; j < 7; j++) {
        const a = (j + 0.2 * rand(j, q)) * Math.PI * 2 / 7, c = Math.cos(a), t = Math.sin(a);
        const d = r * (0.67 + rand(j, q, 1) * 0.16);
        const rib = [
          { p: [c * d, t * d, 0] as P3, w: 2.5 },
          { p: [c * (d + 3), t * (d + 3), h * 0.5] as P3, w: 1.8 },
          { p: [c * (d + 1), t * (d + 1), h] as P3, w: 0.7 },
        ];
        s.stroke(rib.map(o => ({ p: o.p, w: o.w + 1.7 })), 0x1a120e);
        s.stroke(rib, u => BONE[u < 0.5 ? 2 : 0]);
      }
    },
  }),
  slam: D({ n: 7, fps: 16, turn: 1, reach: (r) => r * 1.25, up: 44, seeds: 3, ground(s, f, r, q) { if (f > 3) { turned(s, r * 0.5, q + 2); return; } cracks(s, r, at4(f, [0.7, 1]), 8, q + 21, { wide: 3.4 }); pit(s, r * 0.36, q + 2); }, air(s, f, r, q) { rocks(s, 9, r * 0.2, r, 20, 0.1 + f * 0.14, q + 4, STONE, 3); if (f < 6) dust(s, 11, r * (0.45 + f * 0.11), 8 + r * 0.04 + f, 0.95 - f * 0.16, q); } }),
  ring: D({ ...STRIKES.toll }),
  chain: chainArt(false), 'chain:firstkeeper': chainArt(true),
  'chain:penitent': D({ n: 8, fps: 24, turn: 64, reach: r => r + 9, up: 35, ahead: 20,
    air(s, f, r) {
      // 鋲付きの錘がまず伸び切り、地面すれすれに跳ねて手元へ戻る。
      const k = r / 88, fist = f < 4 ? [13, 4, 16] : [8, 7, 11];
      const start = k * fist[0], d = r * [0.86, 1, 0.98, 0.88, 0.71, 0.48, 0.28, 0.2][f];
      const h = k * [18, 9, 4, 6, 9, 7, 4, 5][f], n = Math.max(2, Math.round((d - start) / 5));
      const points = Array.from({ length: n + 1 }, (_, i): P3 => {
        const t = i / n, bow = Math.sin(t * Math.PI);
        return [start + (d - start) * t, fist[1] * k * (1 - t) + bow * Math.sin(t * 4 + f * 0.85) * (f + 1),
          Math.max(1.8, fist[2] * k * (1 - t) + h * t + bow * (f < 2 ? 7 : -3))];
      });
      drawChain(s, points, false);
      const [x, y, z] = points[n];
      s.model(penitentFlail(), [x, y, z - 4], f * 0.37);
    } }),
  // 番人の横木。鎖の先が床を両脇から擦り、閂の縁に沿って石の粉が跳ねる。
  'gatebar:firstkeeper': D({ n: 6, fps: 17, turn: 64, reach: r => r + 17, up: 28,
    ground(s, f, r) {
      for (const v of [-18, 18]) {
        const x = r * (f < 1 ? 0.66 : 0.95);
        s.line([12 + 8 * f, v, 1], [x, v, 1], STONE[3], 5 - 0.6 * f);
        if (f < 3) s.line([x - 15, v, 1], [x, v, 1], STONE[0], 2);
      }
    },
    air(s, f, r) {
      for (let i = 0; i < 21; i++) {
        const t = (f + 0.5 - rand(i, 4)) / 5.5;
        if (t < 0 || t >= 1) continue;
        const y = (rand(i, 2) - 0.5) * 42;
        const x = (r - 8 * rand(i, 6)) * (f ? 0.94 : 0.7) + 14 * t;
        s.line([x - 4, y, 1], [x, y * (1 + 0.35 * t), 2 + t * (1 - t) * 62 * rand(i, 5)], STONE[i % 4], 3 - t * 2);
      }
    },
  }),
  hang: D({ n: 7, fps: 11, turn: 1, seeds: 3, reach: (r) => r * 1.05, up: 96, // 落とし戸が開き、頭に袋を被せた体が落ちて縄が張る
    ground(s, _f, r, q) { deck(s, sizeOf(r), 1, q); }, air(s, f, r, q) { const R = sizeOf(r); gibbet(s, R, q); const y = -4, sw = at4(f, [0, 2, -4, 5, -5, 4, -2]), z = at4(f, [38, 14, 7, 10, 8, 9, 9]), top: P3 = [R * 0.02, -R * 0.42, 88], n: P3 = [R * 0.02 + sw * 0.6, y, z + 27];
      const body: P3 = [R * 0.02 + sw, y, z + 8]; s.stroke([{ p: [n[0] + 2, y, z + 33], w: 12 }, { p: [n[0] + 1, y, z + 24], w: 12 }, { p: [n[0], y, z + 16], w: 19 }, { p: [body[0], y, z + 2], w: 17 }, { p: [body[0] + sw * 0.3, y, z - 11], w: 13 }], 0x120e0c); /* 暗い縁取り。床板や土に紛れさせない */ for (const k of [-1, 1]) s.stroke([{ p: [body[0] + k * 2.4, y, z + 6], w: 5.4 }, { p: [body[0] + k * 2.4 + sw * 0.3, y, z - 9], w: 4 }], (u, e) => (u > 0.74 ? 0x8c8676 : e < 0 ? 0x4a4238 : 0x2f2922));
      s.stroke([{ p: [n[0], y, z + 21], w: 8 }, { p: [n[0] + sw * 0.1, y, z + 16], w: 15 }, { p: [body[0], y, z + 3], w: 12.4 }], (u, e) => (Math.abs(u - 0.62) < 0.07 ? 0x6e4c28 : e > 0.5 ? 0x5a5248 : e < -0.35 ? 0xd0c6ae : 0x9a907c)); // 腕ごと縛られた体
      s.stroke([{ p: [n[0] + 1, y, z + 24], w: 8 }, { p: [n[0] + 2, y, z + 28], w: 11 }, { p: [n[0] + 2.4, y, z + 32], w: 8 }], (_u, e) => (e < -0.3 ? 0xd0bc90 : e > 0.4 ? 0x6c5a3e : 0xa28c62)); /* 頭の袋 */ twine(s, [top, n], 1.4); twine(s, [[n[0] - 4, y, z + 21.6], [n[0], y, z + 20.4], [n[0] + 4, y, z + 21.6]], 1.4);
      if (f < 4) for (let i = 0; i < 6; i++) { const a = i * 1.05 + q, d = 6 + f * 6 * (0.6 + rand(i, q)); chip(s, ...s.at([Math.cos(a) * d, Math.sin(a) * d * 0.7, 8 + 16 * f * 0.4 - f * f * 2.2]), 1.6 + 1.4 * rand(i, q, 2), i, WOODS); } } }),
  cordwhip: D({ n: 6, fps: 17, turn: 64, reach: (r) => r + 10, up: 40, ahead: 24, air(s, f, r) { // 縄を鞭に打つ：波が手元から先へ走り、ほつれた先が弾ける。輪を掛ける縄（rope）と分ける
    const k = at4(f, [0.72, 1, 1, 0.92, 0.8, 0.66]), amp = at4(f, [15, 9, 4, 6, 9, 11]), P = (t: number): P3 => [4 + (r * k - 4) * t, Math.sin(t * 5.4 - f * 1.5) * amp * Math.sin(t * 2.6), 13 * (1 - t) + at4(f, [14, 4, 0, 0, 0, 0]) * Math.sin(t * 3.14) + 1]; twine(s, Array.from({ length: 22 }, (_, i) => P(i / 21)), 1.3);
    const e = P(1); for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45, l = 7 + 3 * rand(i, 2); s.stroke([{ p: e, w: 1.6 }, { p: [e[0] + Math.cos(a) * l, e[1] + Math.sin(a) * l, e[2] + 2], w: 0.6 }], HEMP[i % 3]); } if (f > 0 && f < 5) { for (let i = 0; i < 4; i++) s.puff([e[0] + (rand(i, 3) - 0.3) * 12, e[1] + (rand(i, 4) - 0.5) * 14, 1 + f], 5 - f * 0.6, EARTH, 0.95 - f * 0.17, i); } } }),
  roots: D({ n: 9, fps: 11, turn: 1, reach: (r) => r + 10, up: 54, seeds: 3, ground(s, _f, r, q) { cracks(s, r, 1, 7, q + 40, { wide: 3 }); }, air(s, f, r, q) { const k = at4(f, [0.5, 1, 1.05, 1, 1, 0.9, 0.7, 0.4, 0.15]), n = Math.max(6, Math.round(r / 5)); for (let i = 0; i < n; i++) { const a = i * 2.4 + q, d = r * 0.82 * Math.sqrt((i + 0.4) / n), h = (16 + 18 * rand(i, q)) * k, x = Math.cos(a) * d, y = Math.sin(a) * d, b = a + 2; const pts = [0, 0.35, 0.7, 1].map((t) => ({ p: [x + Math.cos(b) * h * 0.4 * t * t, y + Math.sin(b) * h * 0.4 * t * t, h * Math.sin(t * 1.7)] as P3, w: 5 * (1 - t) + 1 })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 1.8 })), 0x18110a); s.stroke(pts, (t, e) => (e < 0.35 ? 0x7c6448 : t > 0.8 ? 0x7c6448 : 0x4e3c2a)); } if (f < 3) dust(s, 6, r * 0.6, 6, 0.8 - f * 0.25, q); } }),
  bough: D({ n: 8, fps: 13, turn: 32, reach: r => r+22, up: 48, seeds: 2, air(s,f,r,q) {
    // 横木の重い方が先に地を打つ。節で二つに割れ、両端だけが少し跳ねる。
    for (const d of [-1,1]) {
      const jump = d < 0 ? [2,5,7,4,1,0,0,0][f] : [10,2,1,5,3,1,0,0][f];
      const at = (t:number): P3 => [d*(f+r*t*0.9),d*(f*t + 2*Math.sin(t*6)),2+jump*t];
      if (f<7) {
        s.stroke([0,0.35,0.68,1].map(t => ({ p:at(t), w:(12-4*t)*Math.min(1,(7-f)*0.38) })),
          (u,e) => u<0.045 ? 0xbf9560 : e>0.45 ? WOODS[3] : e< -0.42 ? WOODS[0] : WOODS[1]);
        const a=at(0.54);
        s.stroke([{p:a,w:4},{p:[a[0]+d*10,a[1]+d*12,a[2]+12-f],w:1.3}],WOODS[2]);
      }
      for (let i=0; i<8; i++) {
        const v = (f+0.22)/8, t = rand(i,q,7);
        chip(s,...s.at([r*t*d,(i%2?-1:1)*(5+v*17),v*(1-v)*(22+t*69)]),3-v*1.8,i,WOODS);
      }
    }
  } }),
  rootring: D({ n: 9, fps: 9, turn: 1, reach: (r) => r + 10, up: 60, air(s, f, r) { const k = at4(f, [0.5, 1, 1, 1, 1, 1, 0.8, 0.5, 0.2]), n = Math.round(r / 3.4); for (const i of Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.sin(a / n * 6.283) - Math.sin(b / n * 6.283))) { const a = (i / n) * 6.283, d = r * (0.8 + 0.12 * rand(i, 1)), h = (26 + 16 * rand(i, 2)) * k, pts = [0, 0.5, 1].map((t) => ({ p: [Math.cos(a) * (d - h * 0.35 * t * t), Math.sin(a) * (d - h * 0.35 * t * t), h * t] as P3, w: 5.5 * (1 - t) + 1 })); s.stroke(pts.map((o) => ({ p: o.p, w: o.w + 1.8 })), 0x18110a); s.stroke(pts, (_t, e) => (e < 0.4 ? 0x7c6448 : 0x4e3c2a)); } } }),
  gore: D({ ...STRIKES.corpseburst }),
  foeblast: D({ ...STRIKES.torch, reach: (r) => r * 1.35 }),
  // 鑿か切っ先が床を走った溝：縁に白い石の粉、奥は暗い。溝に沿って欠片が順に跳ねる
  gouge: D({ n: 7, fps: 14, turn: 64, reach: (r) => r + 10, up: 30, seeds: 2,
    ground(s, f, r, q) { const wob = (t: number): number => (noise(t * 0.09, 3, q) - 0.5) * 5, w = at4(f, [9, 8, 7, 6, 5, 4, 3]); for (let t = 0; t < r; t += 5) { s.line([t, wob(t), 1], [t + 6, wob(t + 5), 1], STONE[f < 3 ? 0 : 1], w + 3.5); } for (let t = 0; t < r; t += 5) s.line([t, wob(t), 0], [t + 6, wob(t + 5), 0], rand(t, q, 3) < 0.2 ? STONE[2] : 0x15110e, w); for (let i = 0; i < r / 16; i++) { const t = rand(i, q, 4) * r, d = rand(i, q, 5) < 0.5 ? -1 : 1; s.line([t, wob(t) + d * 4, 0], [t + 7, wob(t) + d * (11 + rand(i, q, 6) * 8), 0], 0x1b1612, 1.6); } },
    air(s, f, r, q) { for (let i = 0; i < r / 9; i++) { const t0 = rand(i, q, 7) * r, k = (f + 0.5 - (t0 / r) * 1.6) / 5; if (k <= 0 || k >= 1) continue; const d = (rand(i, q, 8) - 0.5) * 44 * k, z = 60 * k * (1 - k) * (0.5 + rand(i, q, 9)); s.stroke([{ p: [t0, d, z], w: 4 * (1 - k * 0.5) }, { p: [t0 + 5, d * 1.2, z + 3], w: 1.4 }], STONE[Math.floor(rand(i, q, 10) * 2.6)]); } if (f < 5) for (let i = 0; i < r / 18; i++) s.puff([i * 18 + 6, (rand(i, q, 2) - 0.5) * 12, 3 + f * 2.4], 6 + f, [STONE[0], STONE[1], STONE[2], STONE[2]], 0.75 - f * 0.15, i); } }),
  // 床の下の骨が、割れ目から束になって突き出る
  bonerise: D({ n: 9, fps: 12, turn: 1, reach: (r) => r + 12, up: 62, seeds: 3,
    ground(s, f, r, q) { if (f > 4) { turned(s, r * 0.7, q + 8); return; } cracks(s, r, at4(f, [0.6, 1]), 7, q + 60, { wide: 3.2 }); pit(s, r * 0.4, q + 8); },
    air(s, f, r, q) { const k = at4(f, [0.45, 1, 1.06, 1, 1, 0.85, 0.6, 0.35, 0.15]), n = Math.max(6, Math.round(r / 4)); for (let i = 0; i < n; i++) { const a = i * 2.4 + q, d = r * 0.78 * Math.sqrt((i + 0.4) / n), h = (15 + 22 * rand(i, q)) * k, x = Math.cos(a) * d, y = Math.sin(a) * d, lx = Math.cos(a) * h * 0.28, ly = Math.sin(a) * h * 0.28, c = BONE[i % 3 ? 0 : 1]; s.stroke([{ p: [x, y, 0], w: 4.4 }, { p: [x + lx * 0.6, y + ly * 0.6, h * 0.7], w: 3 }, { p: [x + lx, y + ly, h], w: 4.6 }], (_t, e) => (e > 0.62 ? BONE[3] : e > 0.3 ? BONE[1] : c)); } if (f < 6) dust(s, 7, r * (0.4 + f * 0.1), 7 + f, 0.8 - f * 0.14, q); } }),
  rock: D({ n: 7, fps: 16, turn: 1, reach: (r) => r * 1.3, up: 40, seeds: 3, ground(s, f, r, q) { if (f > 2) { turned(s, r * 0.72, q); return; } pit(s, r * 0.6, q); cracks(s, r * 0.9, 1, 6, q, { wide: 2.4 }); }, air(s, f, r, q) { rocks(s, 6, 0, r * 0.35, 5, 0.3 + f * 0.05, q, STONE, 7); rocks(s, 10, r * 0.2, r * 1.1, 24, 0.1 + f * 0.14, q + 5, STONE, 3); if (f < 6) dust(s, 9, r * (0.5 + f * 0.12), 8 + f, 0.95 - f * 0.16, q, [STONE[0], STONE[1], STONE[2], STONE[3]]); } }),
  beam: D({ n: 5, fps: 18, turn: 64, reach: (r) => r + 6, up: 26, ahead: 20, light: [[190, 215, 255], 0.2], air(s, f, r) { // 氷の柱が、線に沿って次々に突き出ては砕ける
    const n = Math.max(3, Math.round(r / 9)); for (let i = 0; i < n; i++) { const x = 8 + (i / n) * (r - 8), g = f - (rand(i, 4) < 0.5 ? 0 : 1); if (g < 0) continue; const h = (9 + 11 * rand(i, 1)) * at4(g, [0.8, 1, 0.9, 0.55, 0.25]), y = (rand(i, 2) - 0.5) * 9, l = (rand(i, 3) - 0.3) * 9; s.blade([x, y, 0], [x + l, y + (rand(i, 5) - 0.5) * 6, h], (t) => 2.8 * (1 - t) + 0.3, (t, v, X, Y) => (!dith(X + 64, Y + 64, 1.2 - f * 0.18) ? 0 : t > 0.7 ? 0xf2f8ff + G : v < -0.2 ? 0xc6dcf8 : v < 0.4 ? 0x86a6d8 : 0x4a6298), 0x1c2438); } spray(s, Math.round(r / 12), [r * 0.5, 0, 4], 0, 3.14, r * 0.5, 14, (f + 0.5) / 5, [0xf2f8ff, 0xa9c6ee, 0x5a78b0], 3, 1.8); } }),
  // 血が払われた技の着弾点。浮いた雫が一本の刃に集まるまで、主人公は移動できる。
  'clot:martyr': D({ n: 6, fps: 16, turn: 1, reach: () => 20, up: 42,
    air(s, f) {
      const z = 19 + f * 1.4, r = 15 - f * 2.5;
      for (let i = 0; i < 5; i++) {
        const a = i * 2.513 + f * 0.38;
        s.line([Math.cos(a - 0.55) * (r + 4), Math.sin(a - 0.55) * (r + 4), z - 8],
          [Math.cos(a) * r, Math.sin(a) * r, z - 2], BLOOD[i % 2], 0.4, 2);
      }
      s.blade([0, 0, z - 5 - f], [0, 0, z + f + 2], t => Math.sin(t * Math.PI) * 2.8,
        (t, v) => v > 0 ? BLOOD[1] : t > 0.54 ? 0xffc1a3 : 0xe05a49, BLOOD[3]);
    } }),
  'ray:martyr': D({ n: 5, fps: 24, turn: 64, reach: r => r + 10, up: 33, ahead: 13,
    air(s, f, r) {
      // 第一コマで当たる筋を出す。縁と血の尾は主人公の方へ引き戻して消す。
      const to = Math.min(r, r * (0.32 + f * 0.29)), from = Math.max(0, to - Math.min(44, r * 0.6) * (1 - f * 0.14));
      const at = (d: number): P3 => [d, 0, 22 - 12 * d / r];
      if (f < 3) s.line(at(r * 0.29 * f), at(r), BLOOD[2], 4 - f, 2);
      if (!f) s.line(at(0), at(r), 0xf18868, 2, 1);
      s.blade(at(from), at(to), t => Math.sin(Math.PI * Math.sqrt(t)) * (4 - f * 0.55),
        (t, v) => v < -0.56 ? 0xffd9b3 : v < 0 ? 0xe04e45 : t < 0.7 ? BLOOD[2] : BLOOD[1], BLOOD[3]);
      for (let i = 0; i < 9; i++) {
        const d = r * rand(i, 2), k = f - 2 * d / r;
        if (k > 0) s.put([d + 4 * k, (i % 2 ? 1 : -1) * k, 20 - 11 * d / r - k * k], BLOOD[i % 3], 0, 2, 2);
      }
    } }),
  ray: D({ n: 3, fps: 20, turn: 64, reach: (r) => r + 6, up: 24, ahead: 20, air(s, f, r) { // 溶けた光が帯になって流れ、縁から蝋のように垂れる
    const w = at4(f, [4.6, 3.6, 2]); s.stroke(Array.from({ length: 18 }, (_, i) => { const t = i / 17; return { p: [8 + (r - 8) * t, Math.sin(t * r * 0.05 + f * 2) * 1.4, 12] as P3, w: w * (1.4 + 0.9 * noise(t * r * 0.12 + 9, f + 5, 3)) }; }), (t, e) => (e > 0.8 ? HOLY[4] : e > 0.6 ? HOLY[3] : e > 0.4 ? HOLY[1] + G : rand(Math.floor(t * r * 0.25), f) < 0.3 ? HOLY[2] + G : HOLY[0] + G)); for (let i = 0; i < r / 13; i++) { const x = 10 + i * 13 + 6 * rand(i, f), l = 3 + 7 * rand(i, f, 2); s.stroke([{ p: [x, 0, 11], w: 2.2 }, { p: [x, 0, 11 - l], w: 1.2 }], (t) => (t < 0.5 ? HOLY[2] : HOLY[3])); } } }),
  bell: D({ n: 8, fps: 13, turn: 1, reach: (r) => r + 8, up: 40, ground: STRIKES.toll.ground! , air: (s, f, r, q) => { if (f < 5) STRIKES.toll.air!(s, f, r * (0.55 + f * 0.11), q); } }),
  // 号令に応えた者：目に赤い火が入り、足が土を掻く
  // 奮い立った者は足を踏み鳴らす。続いている間は、体から赤い火の粉が立つ（renderer の motes）ので、頭の上には印を出さない。
  roused: D({ n: 4, fps: 11, turn: 1, reach: () => 20, up: 20, seeds: 3, air(s, f, _r, q) { for (let i = 0; i < 4; i++) s.puff([(i - 1.5) * 5, 2 + (i % 2) * 2, 1 + f], 3.2 - f * 0.5, EARTH, 0.8 - f * 0.18, i + q); } }),
  horn: D({ n: 7, fps: 12, turn: 1, reach: () => 46, up: 66, seeds: 2, air(s, f, _r, q) { for (let i = 0; i < 12; i++) { const a = -0.5 + i * 0.36 + 0.2 * rand(i, q), d = 8 + f * 5 * (0.7 + 0.5 * rand(i, q, 2)); s.puff([Math.cos(a) * d, 0, 26 + Math.sin(a) * d * 0.8], 3 + 3.4 * rand(i, q, 3) + f * 0.5, [0xb0604c, 0x7c3a30, 0x4c2320, 0x2a1514], 0.9 - f * 0.13, i + q); } } }),
  kill: D({ n: 7, fps: 13, turn: 16, reach: () => 40, up: 40, seeds: 3, air(s, f, _r, q) { const t = (f + 0.5) / 7; for (let i = 0; i < 7; i++) { const a = i * 0.9 + q; s.puff([Math.cos(a) * (6 + f * 2.5), Math.sin(a) * (6 + f * 2.5), 5 + f * 3.4 + rand(i, q) * 8], 7 + f * 0.6, [0x5c5650, 0x423e3a, 0x2c2a28, 0x1c1b1a], 0.95 - f * 0.15, i + q); } spray(s, 9, [0, 0, 12], 0, 0.9, 34, 22, t, [0x8a8070, 0x5a5044, 0x342e28], q, 2.2); } }),
  vanish: D({ n: 6, fps: 13, turn: 1, reach: () => 26, up: 50, seeds: 2, air(s, f, _r, q) { for (let j = 0; j < 34; j += 1) for (let i = -8; i <= 8; i++) { const w = j < 8 ? 4 : 7; if (Math.abs(i) > w || rand(i + 20, j + (f >> 1), q) < 0.3 + f * 0.12) continue; const dx = Math.round(Math.sin(j * 0.35 + f * 0.8) * f * 1.2); s.dot(i + dx, -2 - j - f * 2, j % 5 === 0 ? 0xd6e0ec : 0x7e90a8, j % 5 === 0 ? 0.6 : 0.2); } } }),
  stagger: D({ n: 5, fps: 14, turn: 1, reach: () => 28, up: 54, seeds: 2, air(s, f, _r, q) { const t = (f + 0.5) / 5; for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3 * rand(i, q), d = 7 + 17 * t * (0.6 + 0.6 * rand(i, q, 2)), z = 25 + Math.sin(a) * d * 0.6 + 10 * t * (1 - 1.5 * t), b = a + f * 0.9 * (i % 2 ? 1 : -1), l = 3 + 4 * rand(i, q, 3), p: P3 = [Math.cos(a) * d, 0, z]; if (f > 3 && i % 2) continue; if (i % 3) s.blade(p, [p[0] + Math.cos(b) * l, 0, z + Math.sin(b) * l], (u) => 1.9 * (1 - u * 0.6), (_u, v) => (v < 0 ? DULL[1] : DULL[3]), EDGE); else chip(s, ...s.at(p), 2.2, i + q, STONE); } dust(s, 5, 8 + f * 3, 5, 0.7 - f * 0.16, q, STONE, 24); } }),
  spark: D({ n: 5, fps: 24, turn: 16, reach: () => 36, up: 36, seeds: 3, ahead: 6, light: [[255, 226, 160], 0.2], air(s, f, _r, q) { spray(s, 18, [9, 0, 14], 0, 1.5, 32, 14, (f + 0.5) / 5, [0xfff6d8, 0xffd070, 0xd08030], q, 1.8, 1); if (f < 3) { const [X, Y] = s.at([9, 0, 14]), n = [7, 5, 2][f]; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) / (n * (0.45 + 0.75 * noise(Math.atan2(j, i) * 1.6 + 9, f + 3, q))); if (d < 1) s.dot(Math.round(X) + i, Math.round(Y) + j, d < 0.5 ? 0xffffff : d < 0.8 ? 0xffe9a8 : 0xe89a40, 1); } } for (let i = 0; i < 4; i++) { const a = -1 + i * 0.7, d = 9 + f * 6, b = f * 1.4 + i; if (f) s.blade([Math.cos(a) * d, Math.sin(a) * d, 14 + 5 * f - f * f * 1.6], [Math.cos(a) * d + Math.cos(b) * 3.4, Math.sin(a) * d + Math.sin(b) * 3.4, 15 + 5 * f - f * f * 1.6], () => 1.1, (_t, v) => (v < 0 ? DULL[0] : DULL[2]), EDGE); } } }),
  // 石落としが墜ちた時だけ、接地した翼から左右へ土が走る。頭には被せない。
  'dirt:kite': D({ n: 5, fps: 18, turn: 16, reach: () => 28, up: 17, seeds: 2,
    ground(s, f, _r, q) {
      const t = f / 5;
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
        const a = (i - 1) * 0.7, d = 6 + (0.8 + rand(q, i, side) * 0.6) * 15 * t;
        s.puff([a * d - 3, side * d * Math.cos(a), 2.3 + 2 * t], 2.8 + 1.6 * t, EARTH, 0.78 - 0.7 * t, q + i);
      }
    } }),
  puffs: D({ n: 6, fps: 14, turn: 16, reach: (r) => r + 12, up: 26, seeds: 3, air(s, f, r, q) { dust(s, 6, r * (0.4 + f * 0.12), 5 + r * 0.05, 0.85 - f * 0.15, q); } }),
  dodge: D({ n: 5, fps: 16, turn: 16, reach: () => 34, up: 18, air(s, f) { for (let i = 0; i < 6; i++) s.puff([-6 - f * 3 - i * 3, (rand(i, 2) - 0.5) * 18, 2 + f], 5.5 - Math.abs(i - 2) * 0.6, EARTH, 0.85 - f * 0.16, i); } }),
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
  starnova: D({ n: 8, fps: 16, turn: 1, reach: (r) => r * 1.15 + 6, up: 60, seeds: 2, light: [[170, 205, 255], 0.16],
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
  heal: D({ n: 8, fps: 12, turn: 1, reach: () => 24, up: 56, air(s, f) { // 薬草の葉がほどけて、体のまわりを巻きながら上がる
    for (let i = 0; i < 8; i++) { const a = i * 2.4 + f * 0.35, z = 3 + f * 4.4 + i * 2.4, k = Math.min(1, (f + 1.6) * 0.5, (8.4 - f - rand(i, 7) * 1.5) * 0.5); if (k <= 0.1) continue; const p: P3 = [Math.cos(a) * 13, Math.sin(a) * 9, z], b = f * 0.9 + i * 1.7; s.blade(p, [p[0] + Math.cos(b) * 8 * k, p[1], z + Math.sin(b) * 5 * k], (u) => 9 * k * u * (1 - u) + 0.5, (u, v) => (Math.abs(v) < 0.25 && u < 0.8 ? 0xd8e6a0 : v < 0 ? 0x8cae52 : 0x567a34), 0x1c2a14); } } }),
  // 骸の射手の蹴り：踵の形に押し固まった土と、前へ飛ぶ土くれ。爪や刃の筋は出さない
  foekick: D({ n: 5, fps: 18, turn: 16, reach: (r) => r + 18, up: 34, seeds: 2, ahead: 8, air(s, f, r, q) { const x = r * (0.55 + f * 0.1);
    if (f < 3) s.stroke([{ p: [x - 6, -1, 13], w: 5 }, { p: [x + 2, 0, 14], w: 13 - f * 3 }, { p: [x + 5, 0, 15], w: 15 - f * 4 }], (u, e) => (u > 0.86 ? BONE[0] : e > 0.5 ? EARTH[2] : dith(Math.round(u * 20), Math.round(e * 8), 0.8) ? BONE[0] : BONE[1]));
    for (let i = 0; i < 9; i++) { const a = (rand(i, q) - 0.5) * 1.5, d = x + f * 6 * (0.5 + rand(i, q, 1)); chip(s, ...s.at([Math.cos(a) * d, Math.sin(a) * d, 12 + rand(i, 2) * 6 + f * 3 - f * f * 1.6]), 2.4 - f * 0.25, q + i, i % 3 ? EARTH : BONE); } for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.3; s.puff([Math.cos(a) * (x + f * 3), Math.sin(a) * (x + f * 3), 6 + f * 2], 6 - f * 0.6, EARTH, 0.95 - f * 0.18, i + q); } } }),
  // 屍者の掴み：破れた袖の腕が左右から回り込んで、前で組み合う
  foeclutch: D({ n: 6, fps: 15, turn: 32, reach: (r) => r + 16, up: 36, ahead: 10, air(s, f, r) { const c = at4(f, [0.3, 0.75, 1, 1, 0.9, 0.7]), keep = at4(f, [1, 1, 1, 1, 0.8, 0.45]);
    for (const k of [-1, 1]) { const P = (u: number): P3 => { const a = k * (1.5 - u * 1.42 * c), d = r * (0.5 + 0.42 * Math.sin(u * 2.4)); return [Math.cos(a) * d, Math.sin(a) * d, 15 + k * 1.5 - u * 2]; }, n = 9;
      s.stroke(Array.from({ length: n }, (_, i) => ({ p: P((i / (n - 1)) * keep), w: 7.6 - (i / n) * 3 })), (u, e) => (u < 0.42 + 0.05 * Math.sin(e * 9) ? (e > 0.3 ? 0x2c2822 : 0x575040) : e > 0.4 ? 0x3c4a2c : e < -0.35 ? 0xb4c48a : 0x7c8f5a));
      const h = P(keep); for (let j = 0; j < 4; j++) { const t = (j - 1.5) * 3.2; s.stroke([{ p: [h[0] + t * 0.4, h[1], h[2] + t], w: 3 }, { p: [h[0] + 1 + t * 0.4, h[1] - k * 6, h[2] + t * 1.2], w: 2.4 }, { p: [h[0] - 1, h[1] - k * 9, h[2] + t * 1.1 - 1], w: 1.2 }], (u) => (u > 0.8 ? 0xe8e0bc : u > 0.4 ? 0x9cae72 : 0x6c7c4e)); } } } }),
  bloodpay: D({ n: 5, fps: 16, turn: 1, reach: () => 20, up: 40, air(s, f) { for (let i = 0; i < 9; i++) { const a = i * 0.7, d = 15 - f * 3; s.stroke([{ p: [Math.cos(a) * d, Math.sin(a) * d, 12 + f * 2], w: 2.4 }, { p: [Math.cos(a) * (d + 5), Math.sin(a) * (d + 5), 10 + f * 2], w: 0.7 }], BLOOD[i % 2]); } } }),
  hurt: D({ n: 6, fps: 18, turn: 16, reach: () => 42, up: 40, seeds: 3, ahead: 6, air(s, f, _r, q) { spray(s, 20, [0, 0, 15], 0, 0.9, 34, 16, (f + 0.5) / 6, BLOOD, q, 2.8); if (f < 3) s.stroke([{ p: [-4, -11, 22], w: 0.7 }, { p: [2, 0, 15], w: 4 - f }, { p: [-4, 11, 8], w: 0.7 }], (_t, e) => (e > 0.5 ? BLOOD[2] : BLOOD[0])); } }),
  soot: D({ n: 9, fps: 10, turn: 1, reach: () => 34, up: 70, seeds: 2, air(s, f, _r, q) { for (let i = 0; i < 9; i++) s.puff([(rand(i, q) - 0.5) * 30, (rand(i, q, 2) - 0.5) * 30, 6 + f * 5 + rand(i, q, 3) * 14], 6 + f * 0.8, SMOKE, 0.9 - f * 0.1, i); } }),
  grab: D({ n: 8, fps: 12, turn: 1, reach: () => 30, up: 50, air(s, f) { for (let i = 0; i < 9; i++) tendril(s, [Math.cos(i * 0.7) * 17, Math.sin(i * 0.7) * 17, 0], i * 0.7 + 3.14, 34 * Math.sin((f + 1) * 0.36), 5, i % 2 ? 0.5 : -0.5); } }),
  dressfire: D({ n: 6, fps: 15, turn: 1, reach: (r) => r + 4, up: 36, seeds: 2, light: [[255, 150, 60], 0.24], air(s, f, r, q) { flames(s, Math.round(6 + r / 8), r * 0.9, 20 * (1 - f * 0.13), f, q); } }),
  dressholy: D({ n: 6, fps: 14, turn: 1, reach: (r) => r + 4, up: 40, seeds: 2, light: [[255, 230, 160], 0.2], air(s, f, r, q) { const n = Math.round(5 + r / 12); for (let i = 0; i < n; i++) { const a = i * 2.4 + q, d = r * 0.9 * Math.sqrt((i + 0.5) / n); if (rand(i, f) < f * 0.14) continue; drop(s, [Math.cos(a) * d, Math.sin(a) * d, 6 + f * 3], 0.85); } } }),
  dresstaint: D({ n: 6, fps: 14, turn: 1, reach: (r) => r + 4, up: 34, seeds: 2, air(s, f, r, q) { const n = Math.round(4 + r / 14); for (let i = 0; i < n; i++) { const a = i * 2.4 + q, d = r * 0.85 * Math.sqrt((i + 0.5) / n); tendril(s, [Math.cos(a) * d, Math.sin(a) * d, 0], a, 20 * Math.sin((f + 1) * 0.45), 3.4, i % 2 ? 0.8 : -0.8); } } }),
} satisfies Record<string, Strike>);
