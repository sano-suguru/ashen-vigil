// アイコンを切り出す道具。1 画素ずつ硬く決め、中間色でぼかさない。形を重ねるたびに暗い縁を敷き、重なっても輪郭が読めるようにする。
import { INK, Pix } from './draw';

export type Ramp4 = readonly [number, number, number, number];
type Pt = readonly [number, number];
export type Tone = number | ((x: number, y: number) => number);

export class Cut extends Pix {
  /** 形の縁の色。 */
  ink = INK;
  constructor(readonly n: number, ground: ((x: number, y: number) => number) | null = null) { super(n); if (ground) super.fill(0, 0, n, n, ground); }
  /** 中なら色、外なら -1 を返す形を置く。line は敷く縁の太さ（0 なら敷かない）。 */
  shape(f: (x: number, y: number) => number, line = 1): this {
    const n = this.n, m = new Int32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) m[x + y * n] = f(x, y);
    if (line) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[x + y * n] < 0 && ((x > 0 && m[x - 1 + y * n] >= 0) || (x < n - 1 && m[x + 1 + y * n] >= 0) || (y > 0 && m[x + (y - 1) * n] >= 0) || (y < n - 1 && m[x + (y + 1) * n] >= 0))) this.px[x + y * n] = this.ink;
    for (let i = 0; i < m.length; i++) if (m[i] >= 0) this.px[i] = m[i];
    return this;
  }
  /** 多角形。頂点は画素の角（.5）に置くと、辺がきれいに並ぶ。 */
  facet(p: readonly Pt[], c: Tone, line = 1): this { return this.shape((x, y) => (inside(p, x, y) ? (typeof c === 'number' ? c : c(x, y)) : -1), line); }
  /** 塗った所の上だけに色を置く（影と照り）。 */
  paint(p: readonly Pt[], c: number): this { return this.shape((x, y) => (inside(p, x, y) ? c : -1), 0); }
  dot(x: number, y: number, c: number, w = 1, h = 1): this { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  disc(cx: number, cy: number, r: number, c: Tone, line = 1, sq = 1): this { return this.shape((x, y) => (Math.hypot(x - cx, (y - cy) / sq) <= r ? (typeof c === 'number' ? c : c(x, y)) : -1), line); }
  /** 球。左上から三つの面に割る。 */
  orb(cx: number, cy: number, r: number, t: Ramp4, line = 1): this { return this.disc(cx, cy, r, (x, y) => { const d = Math.hypot(x - cx + r * 0.36, y - cy + r * 0.4); return d < r * 0.42 ? t[0] : d < r * 1.02 ? t[1] : t[2]; }, line); }
  /** 三日月。外の円から、ずらした内の円を抜く。外の縁が光り、内が沈む。 */
  moon(cx: number, cy: number, r: number, ix: number, iy: number, ir: number, t: Ramp4, line = 0, sq = 1): this {
    return this.shape((x, y) => { const d = Math.hypot(x - cx, (y - cy) / sq), e = Math.hypot(x - ix, (y - iy) / sq); if (d > r || e < ir) return -1; const w = r - d, k = e - ir; return w < 1.3 && k > 1.2 ? t[0] : k < 1.1 && w > 1 ? t[2] : t[1]; }, line);
  }
  /** 輪。 */
  ring(cx: number, cy: number, r: number, w: number, c: Tone, line = 0, sq = 1, a0 = -4, a1 = 4): this { return this.shape((x, y) => { const d = Math.hypot(x - cx, (y - cy) / sq), a = Math.atan2(y - cy, x - cx); return d <= r && d > r - w && a >= a0 && a <= a1 ? (typeof c === 'number' ? c : c(x, y)) : -1; }, line); }
  /** 四つ角の光。 */
  spark(cx: number, cy: number, r: number, c: number, core: number, line = 0): this { this.shape((x, y) => (Math.sqrt(Math.abs(x - cx)) + Math.sqrt(Math.abs(y - cy)) <= Math.sqrt(r) + 0.01 ? c : -1), line); return this.shape((x, y) => (Math.sqrt(Math.abs(x - cx)) + Math.sqrt(Math.abs(y - cy)) <= Math.sqrt(r * 0.42) ? core : -1), 0); }
  /** 右上（s = 1）か右下（s = -1）へ 45 度に伸びる帯の座標で置く。a は長さの向き、b は幅の向き（負が左上）。どちらも画素の目に沿うので、辺が乱れない。 */
  diag(cx: number, cy: number, s: 1 | -1, f: (a: number, b: number) => number, line = 1): this { return this.shape((x, y) => { const u = x - cx, v = (y - cy) * s; return f(u - v, (u + v) * s); }, line); }
  /** 半分の大きさの絵。2×2 で最も多い色を選び、縁は取り直す（縁ごと縮めると、細い所が黒くつぶれる）。 */
  half(): Pix {
    const n = this.n >> 1, out = new Pix(n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = [0, 1, 2, 3].map((i) => this.px[x * 2 + (i & 1) + (y * 2 + (i >> 1)) * this.n]).filter((c) => c >= 0 && c !== this.ink); if (q.length > 1) out.px[x + y * n] = q.reduce((a, c) => (q.filter((v) => v === c).length > q.filter((v) => v === a).length ? c : a)); }
    return out.outline(this.ink);
  }
  /** 文字で置いた絵。mirror なら右端を軸に折り返す（軸の列は重ねない）。 */
  art(rows: readonly string[], x: number, y: number, pal: Readonly<Record<string, number>>, mirror = false, line = 1): this {
    const w = Math.max(...rows.map((r) => r.length)); return this.shape((X, Y) => { let i = X - x; const j = Y - y; if (mirror && i >= w) i = 2 * (w - 1) - i; const c = rows[j]?.[i]; return c === undefined ? -1 : (pal[c] ?? -1); }, line);
  }
}
export function inside(p: readonly Pt[], x: number, y: number): boolean { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, ay] = p[i], [bx, by] = p[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on; } return on; }
