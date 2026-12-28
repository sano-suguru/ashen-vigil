// エフェクトのコマ。一枚ずつドットで描いて焼き、人物と同じ粗さ（1 単位＝1 ピクセル）で置く。
// 描く人は「技の向きを x、右を y、上を z」とした空間で描く。どの向きから見た絵になるかは、ここが引き受ける。
import { fxTiles, type Tile } from './atlas';
import { SQ } from './stack';
import type { Model } from '../art/stack/kit';
import { shadeFigure } from '../art/stack/kit';

export type P3 = readonly [number, number, number];
export interface Cel { tile: Tile; ax: number; ay: number; /** 自分で光る画素だけの画像。夜でも色が沈まない。 */ glow: Tile | null }

/** 決まった揺らぎ（0..1）。同じ種なら同じ値なので、コマが進んでも欠け方が跳ねない。 */
export function rand(a: number, b = 0, c = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** なめらかな揺らぎ（0..1）。 */
export function noise(x: number, y: number, seed = 0): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const a = rand(i, j, seed), b = rand(i + 1, j, seed), c = rand(i, j + 1, seed), d = rand(i + 1, j + 1, seed);
  return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 網点。薄さを半透明ではなく点の数で表す（ぼかしに見せないため）。 */
export const dith = (X: number, Y: number, k: number): boolean => k > (BAYER[(X & 3) + (Y & 3) * 4] + 0.5) / 16;

/** 一コマの下書き。色は 0xRRGGBB、光る画素は glow に濃さ（0..1）を添える。 */
export class Sheet {
  readonly w: number; readonly h: number; readonly ox: number; readonly oy: number;
  readonly px: Uint32Array;
  readonly gl: Uint8Array;
  readonly c: number; readonly s: number;
  /** 色の置き換え（力の宿った武器の技・敵の振り）。形は変えない。 */
  dye: ReadonlyMap<number, number> | null = null;
  /** angle は画面の上での技の向き。reach は水平に届く長さ、up は上へ届く高さ。 */
  constructor(readonly angle: number, reach: number, up: number, down = 0) {
    this.c = Math.cos(angle); this.s = Math.sin(angle);
    this.w = Math.ceil(reach * 2) + 6; this.h = Math.ceil(reach * SQ * 2 + up + down) + 6;
    this.ox = this.w >> 1; this.oy = Math.ceil(reach * SQ + up) + 3;
    this.px = new Uint32Array(this.w * this.h); this.gl = new Uint8Array(this.w * this.h);
  }
  dot(X: number, Y: number, rgb: number, glow = 0): void {
    X += this.ox; Y += this.oy;
    if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return;
    const i = X + Y * this.w; this.px[i] = (rgb | 0xff000000) >>> 0; this.gl[i] = glow * 255;
  }
  at(p: P3): [number, number] { return [p[0] * this.c - p[1] * this.s, (p[0] * this.s + p[1] * this.c) * SQ - p[2]]; }
  /** 空間の一点に、w×h の粒を置く。 */
  put(p: P3, rgb: number, glow = 0, w = 1, h = w): void { const [x, y] = this.at(p), X = Math.round(x - w / 2), Y = Math.round(y - h / 2); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(X + i, Y + j, rgb, glow); }
  /**
   * 傾いた面（z = z0 + kx·x + ky·y）の上を画素ごとに塗る。fn は面の上の位置から色を返す（0 は塗らない）。
   * 光らせる時は、色に GLOW を足す。
   */
  plane(z0: number, kx: number, ky: number, reach: number, fn: (x: number, y: number, X: number, Y: number) => number): void {
    const { c, s, w, h, ox, oy } = this, det = SQ - c * ky - s * kx;
    if (Math.abs(det) < 0.08) return;
    const A = c * SQ - ky, B = s, C = -(s * SQ - kx), D = c, R2 = reach * reach;
    for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) {
      const u = X - ox + 0.5, v = Y - oy + 0.5 + z0, x = (A * u + B * v) / det, y = (C * u + D * v) / det;
      if (x * x + y * y > R2) continue;
      const q = fn(x, y, X, Y);
      if (q) { const i = X + Y * w; this.px[i] = ((q & 0xffffff) | 0xff000000) >>> 0; this.gl[i] = q >= GLOW ? 255 : 0; }
    }
  }
  /** 太さの変わる線。w は太さ、色は端からの割合で選べる。 */
  stroke(pts: readonly { p: P3; w: number }[], col: number | ((t: number, e: number) => number)): void {
    // 画素ごとに、いちばん芯に近い節を選ぶ。節を順に塗り重ねると、継ぎ目が縞になる。
    const q = pts.map((o) => { const [x, y] = this.at(o.p); return { x, y, w: o.w / 2 }; }), n = q.length - 1;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const o of q) { const m = Math.max(o.w, 0.5) + 1; x0 = Math.min(x0, o.x - m); x1 = Math.max(x1, o.x + m); y0 = Math.min(y0, o.y - m); y1 = Math.max(y1, o.y + m); }
    x0 = Math.floor(x0); y0 = Math.floor(y0); const W = Math.ceil(x1) - x0 + 1, H = Math.ceil(y1) - y0 + 1, best = new Float32Array(W * H).fill(2), at = new Float32Array(W * H);
    for (let k = 0; k < n; k++) {
      const a = q[k], b = q[k + 1], m = Math.max(a.w, b.w, 0.5) + 0.5, dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
      for (let Y = Math.floor(Math.min(a.y, b.y) - m); Y <= Math.max(a.y, b.y) + m; Y++) for (let X = Math.floor(Math.min(a.x, b.x) - m); X <= Math.max(a.x, b.x) + m; X++) {
        const t = Math.max(0, Math.min(1, ((X + 0.5 - a.x) * dx + (Y + 0.5 - a.y) * dy) / l2)), r = Math.max(0.55, a.w + (b.w - a.w) * t), e = Math.hypot(X + 0.5 - a.x - dx * t, Y + 0.5 - a.y - dy * t) / r, i = X - x0 + (Y - y0) * W;
        if (e <= 1 && e < best[i]) { best[i] = e; at[i] = (k + t) / n; }
      }
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const e = best[i + j * W]; if (e > 1) continue; const v = typeof col === 'number' ? col : col(at[i + j * W], e); if (v) this.dot(i + x0, j + y0, v & 0xffffff, v >= GLOW ? 1 : 0); }
  }
  line(a: P3, b: P3, col: number, w0 = 1, w1 = w0): void { this.stroke([{ p: a, w: w0 }, { p: b, w: w1 }], col); }
  /**
   * 刃や板のように、二つの面を持つ細長い形。half は端からの割合での半分の幅、col は位置と面（v は上の縁 -1 から下の縁 1）から色を返す。
   * 芯からの近さだけで塗る stroke では、鎬（しのぎ）を挟んだ明暗を描けず、刃が光の筋に見えてしまう。
   */
  blade(a: P3, b: P3, half: (t: number) => number, col: (t: number, v: number, X: number, Y: number) => number, ink = 0): void {
    const [x0, y0] = this.at(a), [x1, y1] = this.at(b), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1) return;
    const ux = dx / L, uy = dy / L, sg = ux >= 0 ? 1 : -1; let m = 0; for (let i = 0; i <= 12; i++) m = Math.max(m, half(i / 12)); m += 2;
    for (let Y = Math.floor(Math.min(y0, y1) - m); Y <= Math.max(y0, y1) + m; Y++) for (let X = Math.floor(Math.min(x0, x1) - m); X <= Math.max(x0, x1) + m; X++) {
      const qx = X + 0.5 - x0, qy = Y + 0.5 - y0, u = qx * ux + qy * uy, d = (qy * ux - qx * uy) * sg; if (u < -1 || u > L + 1) continue;
      const t = Math.max(0, Math.min(1, u / L)), h = Math.max(0.5, half(t));
      if (Math.abs(d) <= h && u >= 0 && u <= L) { const c = col(t, d / h, X, Y); if (c) this.dot(X, Y, c & 0xffffff, c >= GLOW ? 1 : 0); } else if (ink && Math.abs(d) <= h + 1 && col(t, Math.sign(d), X, Y)) this.dot(X, Y, ink);
    }
  }
  /** 立った炎の舌。根元 p から高さ h、幅 w。ramp は芯から縁へ。 */
  tongue(p: P3, h: number, w: number, ramp: readonly number[], seed: number, lean = 0): void {
    const [x0, y0] = this.at(p), H = Math.max(1, Math.round(h));
    for (let j = 0; j < H; j++) {
      const t = j / H, sway = Math.sin(t * 4 + seed * 6.3) * t * w * 0.5 + lean * t * H, half = (w / 2) * Math.sin(Math.min(1, t * 2.6 + 0.35) * 1.5708) * (1 - t) ** 0.75 + 0.35;
      for (let i = -Math.ceil(half); i <= Math.ceil(half); i++) {
        const e = Math.abs(i) / (half + 0.01);
        if (e > 1) continue;
        const k = Math.min(ramp.length - 1, Math.floor((e * 0.62 + t * 0.62) * ramp.length));
        this.dot(Math.round(x0 + i + sway), Math.round(y0 - j), ramp[k], k < ramp.length - 1 ? 1 : 0.4);
      }
    }
  }
  /** 画面の上の丸い塊（煙・土煙）。ramp は明るい側から暗い側へ。k は残っている割合で、減ると虫食いに消える。 */
  puff(p: P3, r: number, ramp: readonly number[], k = 1, seed = 0, glow = 0): void {
    const [x0, y0] = this.at(p), R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const d = Math.hypot(i, j * 1.12) / (r * (0.66 + 0.6 * noise((i + 40) * 0.3, (j + 40) * 0.3, seed)));
      if (d > 1) continue;
      const X = Math.round(x0 + i), Y = Math.round(y0 + j);
      if (d > 0.78 && !dith(X + 64, Y + 64, 0.62)) continue;
      if (k < 1 && (noise((X + 90) * 0.42, (Y + 90) * 0.42, seed + 7) > k * 1.25 || d > 0.55 && !dith(X + 64, Y + 64, k * 1.6))) continue;
      const lit = (-i * 0.4 - j * 0.6) / r + (noise((i + 70) * 0.5, (j + 70) * 0.5, seed + 3) - 0.5) * 1.3, q = lit > 0.42 ? 0 : lit > -0.05 ? 1 : lit > -0.5 ? 2 : 3;
      this.dot(X, Y, ramp[Math.min(ramp.length - 1, q)], glow);
    }
  }
  /** 立体（鐘・骨・壺など）を、技の向きに合わせて焼き付ける。 */
  model(m: Model, p: P3, turn = 0, glow = 0, keep = 1, rim = 0x0b0a0c): void {
    const f = shadeFigure(m, this.angle + turn), [x0, y0] = this.at(p), X0 = Math.round(x0 - f.ax), Y0 = Math.round(y0 - f.ay); // 幅が奇数だと ax は .5 になる。小数のまま渡すと、画素が黙って捨てられる
    for (let j = 0; j < f.height; j++) for (let i = 0; i < f.width; i++) {
      const v = f.pixels[i + j * f.width];
      if (!v || keep < 1 && !dith(i, j, keep)) continue;
      const shade = v & 7, mt = m.mats[v >> 3], rgb = v === 1 ? rim : mt.flat ?? mt.r[Math.min(3, shade)];
      this.dot(X0 + i, Y0 + j, rgb, v === 1 ? 0 : mt.glow ? 1 : glow);
    }
  }
  /** 外側に一画素の縁を足す。物の形をしたエフェクトだけに使う（光や煙には付けない）。 */
  rim(rgb: number): void {
    const { px, w, h } = this, src = px.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = x + y * w; if (!src[i] && (src[i - 1] || src[i + 1] || src[i - w] || src[i + w])) px[i] = (rgb | 0xff000000) >>> 0; }
  }
  bake(): Cel | null {
    const { px, gl, w, h, dye } = this;
    if (dye) for (let i = 0; i < px.length; i++) if (px[i]) { const q = dye.get(px[i] & 0xffffff); if (q !== undefined) { px[i] = ((q & 0xffffff) | 0xff000000) >>> 0; if (q >= GLOW) gl[i] = Math.max(gl[i], 200); } }
    let x0 = w, x1 = -1, y0 = h, y1 = -1, lit = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = x + y * w; if (!px[i]) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (gl[i]) lit = true; }
    if (x1 < 0) return null;
    const W = x1 - x0 + 1, H = y1 - y0 + 1, tile = fxTiles.allocate(W, H), img = tile.image(), glow = lit ? fxTiles.allocate(W, H) : null, gi = glow?.image();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = x + x0 + (y + y0) * w, v = px[i], o = (x + y * W) * 4;
      if (!v) continue;
      img.data[o] = v >> 16 & 255; img.data[o + 1] = v >> 8 & 255; img.data[o + 2] = v & 255; img.data[o + 3] = 255;
      if (gi && gl[i]) { gi.data[o] = v >> 16 & 255; gi.data[o + 1] = v >> 8 & 255; gi.data[o + 2] = v & 255; gi.data[o + 3] = gl[i]; }
    }
    tile.put(img); if (glow) glow.put(gi!);
    return { tile, ax: this.ox - x0, ay: this.oy - y0, glow };
  }
}
/** 色にこれを足すと、その画素が自分で光る。 */
export const GLOW = 0x1000000;

const cache = new Map<string, Cel | null>();
/** 焼いたコマ。key には、絵を変える物（技・コマ・向き・大きさ・種）をすべて入れる。 */
export function cel(key: string, make: () => Sheet): Cel | null {
  const hit = cache.get(key);
  if (hit === null || hit && hit.tile.touch() && (!hit.glow || hit.glow.touch())) return hit;
  const c = make().bake();
  cache.set(key, c);
  if (cache.size > 4000) cache.delete(cache.keys().next().value!);
  return c;
}
export function clearCels(): void { cache.clear(); }
/** 向きを n 段に丸める。 */
export const turnOf = (a: number, n: number): number => ((Math.round((a / 6.283185) * n) % n) + n) % n;
/** 大きさを一割ごとに丸める（少し違うだけの大きさを焼き直さない）。 */
export const sizeOf = (r: number): number => Math.max(4, Math.round(1.1 ** Math.round(Math.log(Math.max(4, r)) / Math.log(1.1))));
