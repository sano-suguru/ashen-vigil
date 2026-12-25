// アイコンの筆。形は曲線で描いて 1 画素ずつ硬く抜き、面は光の向きから塗り分ける。
// 縁は黒ではなく、その物のいちばん暗い色で取る。黒で囲むと、物が背から切り離されて貼り紙のように見える。
import { Pix } from './draw';

/** 明るい方から五段と、縁の色。光は黄へ、影は紫や青へずらす。 */
export type Ramp = readonly [number, number, number, number, number, number];
/** 点。三つめが 1 なら、そこで折れる。 */
export type Pt = readonly [number, number, 1?];
/** 塗り方。r は縁から面が立ち上がる幅、base は平らな所の段（0 が最も明るい）、k は光の強さ、ink は縁を取るか、g は場所ごとの足し引き。 */
export interface Paint { r?: number; base?: number; k?: number; ink?: boolean; g?: (x: number, y: number) => number }
const LX = -0.6, LY = -0.8;

/** 閉じた曲線を折れ線にする。 */
export function curve(p: readonly Pt[]): [number, number][] {
  const n = p.length, out: [number, number][] = [], q = (i: number): Pt => p[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const a = q(i), b = q(i + 1), z = q(i - 1), c = q(i + 2), t0 = a[2] ? [b[0] - a[0], b[1] - a[1]] : [(b[0] - z[0]) / 2, (b[1] - z[1]) / 2], t1 = b[2] ? [b[0] - a[0], b[1] - a[1]] : [(c[0] - a[0]) / 2, (c[1] - a[1]) / 2], N = a[2] && b[2] ? 1 : 8;
    for (let k = 0; k < N; k++) { const t = k / N, u = t * t, v = u * t, h = [2 * v - 3 * u + 1, v - 2 * u + t, 3 * u - 2 * v, v - u]; out.push([0, 1].map((j) => h[0] * (a[j] as number) + h[1] * t0[j] + h[2] * (b[j] as number) + h[3] * t1[j]) as [number, number]); }
  }
  return out;
}
/** 開いた曲線に、両端の細る幅を付けた形。w は最も太い所の幅、peak はその位置。 */
export function stroke(p: readonly (readonly [number, number])[], w: number, peak = 0.7, w0 = 0, w1 = 0): [number, number][] {
  const pts: [number, number][] = [], n = p.length; for (let i = 0; i < n - 1; i++) { const a = p[i], b = p[i + 1], z = p[Math.max(0, i - 1)], c = p[Math.min(n - 1, i + 2)]; for (let k = 0; k < 8 + (i === n - 2 ? 1 : 0); k++) { const t = k / 8, u = t * t, v = u * t; pts.push([0, 1].map((j) => 0.5 * (2 * a[j] + (b[j] - z[j]) * t + (2 * z[j] - 5 * a[j] + 4 * b[j] - c[j]) * u + (3 * a[j] - z[j] - 3 * b[j] + c[j]) * v)) as [number, number]); } }
  const L: [number, number][] = [], R: [number, number][] = [], m = pts.length - 1;
  pts.forEach(([x, y], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = i / m, h = (t < peak ? w0 + (w - w0) * Math.sin((t / peak) * 1.5708) : w1 + (w - w1) * Math.cos(((t - peak) / (1 - peak)) * 1.5708)) / 2, nx = (-(b[1] - a[1]) / l) * h, ny = ((b[0] - a[0]) / l) * h; L.push([x + nx, y + ny]); R.push([x - nx, y - ny]); });
  return [...L, ...R.reverse()];
}
/** 二点を結ぶ向きの座標。t は始点からの長さ、u は進む向きの右への幅。 */
export const axis = (x0: number, y0: number, x1: number, y1: number): ((t: number, u?: number, c?: 1) => Pt) & { len: number } => { const len = Math.hypot(x1 - x0, y1 - y0), c = (x1 - x0) / len, s = (y1 - y0) / len; return Object.assign((t: number, u = 0, k?: 1): Pt => [x0 + c * t - s * u, y0 + s * t + c * u, k], { len }); };

/** 座標は画素の角を整数とする（一辺 n の絵なら 0〜n）。 */
export class Brush extends Pix {
  constructor(readonly n: number) { super(n); }
  /** 折れ線で囲んだ形を抜く。一画素を 4×4 に分け、半分以上が中なら塗る。絵は画面を開いた時に描くので、点ごとに内外を調べず、横一列の交点から数える。 */
  mask(p: readonly (readonly [number, number, 1?])[]): Uint8Array {
    const n = this.n, m = new Uint8Array(n * n), N = n * 4, x: number[] = [];
    for (let v = 0; v < N; v++) {
      const y = (v + 0.5) / 4; x.length = 0;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a[1] > y !== b[1] > y) x.push(((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]); }
      if (!x.length) continue; x.sort((a, b) => a - b); const row = (v >> 2) * n;
      for (let i = 0; i + 1 < x.length; i += 2) for (let u = Math.max(0, Math.ceil(x[i] * 4 - 0.5)), e = Math.min(N, Math.ceil(x[i + 1] * 4 - 0.5)); u < e; u++) m[row + (u >> 2)]++;
    }
    for (let i = 0; i < m.length; i++) m[i] = m[i] >= 8 ? 1 : 0; return this.trim(m);
  }
  /** 平らな縁に一つだけ飛び出た画素を落とす。曲線の頂がちょうど画素の境に掛かると出る。 */
  private trim(m: Uint8Array): Uint8Array { const n = this.n; for (let y = 1; y < n - 1; y++) for (let x = 2; x < n - 2; x++) { const i = x + y * n; if (!m[i] || m[i - 1] || m[i + 1]) continue; for (const d of [-n, n]) if (!m[i - d] && m[i + d - 2] && m[i + d - 1] && m[i + d] && m[i + d + 1] && m[i + d + 2]) m[i] = 0; } return m; }
  /** 形を面で塗り、まわりに沈めた縁を敷く。 */
  solid(p: readonly (readonly [number, number, 1?])[], t: Ramp, o: Paint = {}): this {
    const n = this.n, m = this.mask(p), { r = 2.6, base = 1.6, k = 1.9, ink = true, g } = o;
    if (ink) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = x + y * n; if (!m[i] && ((x > 0 && m[i - 1]) || (x < n - 1 && m[i + 1]) || (y > 0 && m[i - n]) || (y < n - 1 && m[i + n]))) this.px[i] = t[5]; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!m[x + y * n]) continue; const X = x + 0.5, Y = y + 0.5; let d = 99, lx = 0;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ax = p[j][0], ay = p[j][1], ex = p[i][0] - ax, ey = p[i][1] - ay, l2 = ex * ex + ey * ey; if (l2 < 1e-6) continue; const q = Math.max(0, Math.min(1, ((X - ax) * ex + (Y - ay) * ey) / l2)), vx = ax + ex * q - X, vy = ay + ey * q - Y, e = Math.hypot(vx, vy); if (e < d) { d = e; lx = e > 0.05 ? (vx * LX + vy * LY) / e : lx; } }
      const v = base - (d < r ? 1 - (d / r) * 0.55 : 0) * lx * k + (g ? g(X, Y) : 0); this.px[x + y * n] = t[Math.max(0, Math.min(4, Math.round(v)))];
    }
    return this;
  }
  blob(p: readonly Pt[], t: Ramp, o?: Paint): this { return this.solid(curve(p), t, o); }
  /** 先の細る筆。前の縁が明るく、尾へ沈む。 */
  sweep(p: readonly (readonly [number, number])[], w: number, t: Ramp, o: Paint & { peak?: number; w0?: number; w1?: number } = {}): this { return this.solid(stroke(p, w, o.peak ?? 0.7, o.w0 ?? 0, o.w1 ?? 0), t, { r: w * 0.5, ink: false, ...o }); }
  /** 丸い棒。 */
  rod(x0: number, y0: number, x1: number, y1: number, w: number, t: Ramp, o?: Paint, w1 = w): this { const a = axis(x0, y0, x1, y1), l = a.len; return this.solid([a(0, -w / 2), a(l, -w1 / 2), a(l, w1 / 2), a(0, w / 2)], t, { r: w * 0.6, base: 1.8, ...o }); }
  orb(x: number, y: number, r: number, t: Ramp, ry = r): this { return this.solid(Array.from({ length: 24 }, (_, i): [number, number] => [x + Math.cos(i * 0.2618) * r, y + Math.sin(i * 0.2618) * ry]), t, { r: r * 1.1, base: 1.7, k: 2 }); }
  /** 抜く。穴の際に縁の色を一画素残す。 */
  hole(p: readonly (readonly [number, number, 1?])[], c: number): this { const n = this.n, m = this.mask(p); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = x + y * n; if (m[i]) this.px[i] = m[i - 1] && m[i + 1] && m[i - n] && m[i + n] ? -1 : c; } return this; }
  /** そこの色。塗っていなければ -1。 */
  at(x: number, y: number): number { return x < 0 || y < 0 || x >= this.n || y >= this.n ? -1 : this.px[x + y * this.n]; }
  /** 一色の面。 */
  flat(p: readonly (readonly [number, number, 1?])[], c: number, only = false): this { const m = this.mask(p); for (let i = 0; i < m.length; i++) if (m[i] && (!only || this.px[i] >= 0)) this.px[i] = c; return this; }
  dots(l: readonly (readonly [number, number])[], c: number): this { for (const [x, y] of l) this.set(x, y, c); return this; }
  /** 弾ける光。長さの揃わない棘。 */
  burst(x: number, y: number, r: number, t: readonly number[], n = 9, turn = 0.2, seed = 1): this {
    t.forEach((c, k) => { const s = 1 - k * 0.27, p: [number, number][] = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 6.2832 + turn, w = Math.sin(i * 7.3 + seed * 3.1) * 0.5 + 0.5, R = r * s * (i & 1 ? 0.46 : 0.78 + w * 0.26); p.push([x + Math.cos(a) * R, y + Math.sin(a) * R]); } this.flat(p, c); }); return this;
  }
  /** 半分の大きさ。四つの画素のうち、塗られた物が多い所だけを残し、最も明るい色を採る。 */
  half(): Pix { const n = this.n >> 1, o = new Pix(n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = [0, 1, this.n, this.n + 1].map((d) => this.px[x * 2 + y * 2 * this.n + d]).filter((c) => c >= 0), l = (c: number): number => (c >> 16) * 3 + ((c >> 8) & 255) * 6 + (c & 255); if (q.length > 1) o.px[x + y * n] = q.sort((a, b) => l(b) - l(a))[q.length >> 1]; } return o; }
}
