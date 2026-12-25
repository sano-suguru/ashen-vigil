// UI の絵筆。1 点＝UI の 1 画素。光は左上から当たり、縁は暗く取る（画面の中の人物や物と同じ約束）。
import { pixelURL } from './png';
import { mix, OUT } from '../art/stack/kit';

/** 明るい方から暗い方へ並べた色。 */
export type Tones = readonly number[];
export const T = {
  steel: [0xf2f5f4, 0xb9c2c8, 0x7a848e, 0x464d57, 0x262a31], iron: [0x9a9890, 0x6c6a66, 0x4a494a, 0x302f33, 0x1b1b1f], stone: [0xa09a8c, 0x7c776c, 0x5b574f, 0x3f3c38, 0x282624],
  leather: [0xa07a50, 0x7a5636, 0x573b26, 0x3a271b, 0x231812], wood: [0xb08a58, 0x86623c, 0x5e4229, 0x3e2b1c, 0x271a12], gold: [0xffe9a0, 0xe0b050, 0xa87830, 0x6c4a20, 0x3c2912], bronze: [0xe8c080, 0xb08448, 0x78562e, 0x4c361f, 0x2c2014],
  blood: [0xf08060, 0xc43a30, 0x8c2220, 0x561518, 0x2e0c10], fire: [0xfff4c0, 0xffd060, 0xf5922e, 0xc84a1c, 0x7a2214], holy: [0xffffee, 0xffeeb0, 0xf0c860, 0xb08434, 0x65481c], taint: [0xeaf2a0, 0xb0c858, 0x74903a, 0x42582a, 0x22301a],
  bone: [0xf6eed8, 0xd6c9a8, 0xa2937a, 0x6a5e4e, 0x3e362e], cloth: [0xd8ccb0, 0xa89a80, 0x776b58, 0x4c4439, 0x2e2924], linen: [0xf2ead6, 0xcabfa4, 0x968b74, 0x625a4c, 0x3a352d], ink: [0x4a4658, 0x302e3c, 0x201f29, 0x15141b, 0x0d0c11], green: [0xa8b870, 0x76884a, 0x505f34, 0x354024, 0x202816],
  red: [0xe07058, 0xb03a30, 0x7a2623, 0x4c1a1a, 0x2c1012], blue: [0xd8ecf4, 0x94bcd0, 0x5a86a0, 0x365468, 0x20323f], violet: [0xd4c2ec, 0x9c84c4, 0x685490, 0x423660, 0x282140], ash: [0xc8c4bc, 0x96928a, 0x68655f, 0x45433f, 0x2a2928], earth: [0xa08a68, 0x7a6448, 0x574532, 0x3a2e22, 0x241c15],
} as const satisfies Record<string, Tones>;

export const noise = (x: number, y: number, s = 0): number => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 0（明るい）〜1（暗い）を、網点で混ぜながら色の段へ割り当てる。 */
export function tone(t: Tones, k: number, x: number, y: number, dither = 0.55): number { const v = k * (t.length - 1) + ((BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16 - 0.5) * dither; return t[Math.max(0, Math.min(t.length - 1, Math.round(v)))]; }

export class Pix {
  readonly px: Int32Array;
  constructor(readonly w: number, readonly h = w) { this.px = new Int32Array(w * h).fill(-1); }
  get(x: number, y: number): number { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.px[x + y * this.w]; }
  set(x: number, y: number, c: number): void { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[x + y * this.w] = c; }
  /** 形を塗る。f は中なら色、外なら -1。 */
  fill(x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number) => number): this { for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, x1); x++) { const c = f(x, y); if (c >= 0) this.px[x + y * this.w] = c; } return this; }
  /** 球。 */
  ball(cx: number, cy: number, r: number, t: Tones, ry = r): this { return this.fill(cx - r, cy - ry, cx + r, cy + ry, (x, y) => { const u = (x - cx) / r, v = (y - cy) / ry, d = u * u + v * v; return d > 1.05 ? -1 : tone(t, 0.12 + 0.5 * ((u + v) * 0.62 + 0.55) + d * 0.22, x, y); }); }
  /** 丸い棒。 */
  bar(x0: number, y0: number, x1: number, y1: number, w: number, t: Tones, w1 = w): this {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, side = nx + ny > 0 ? 1 : -1, W = Math.max(w, w1) / 2 + 1;
    return this.fill(Math.min(x0, x1) - W, Math.min(y0, y1) - W, Math.max(x0, x1) + W, Math.max(y0, y1) + W, (x, y) => { const k = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (l * l))), px = x - x0 - dx * k, py = y - y0 - dy * k, h = (w + (w1 - w) * k) / 2; if (Math.hypot(px, py) > h + 0.12) return -1; const u = ((px * nx + py * ny) * side) / Math.max(0.6, h); return tone(t, 0.42 + u * 0.36, x, y, 0.3); });
  }
  /** 面のある多角形。左上の縁が光り、右下の縁が沈む。 */
  poly(p: readonly (readonly [number, number])[], t: Tones, base = 0.42, slope = 0): this {
    const X = p.map((q) => q[0]), Y = p.map((q) => q[1]), n = p.length;
    return this.fill(Math.min(...X) - 1, Math.min(...Y) - 1, Math.max(...X) + 1, Math.max(...Y) + 1, (x, y) => {
      let on = false, best = 9, lit = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [ax, ay] = p[i], [bx, by] = p[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
        const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey || 1, k = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), qx = ax + ex * k - x, qy = ay + ey * k - y, d = Math.hypot(qx, qy);
        if (d < best) { best = d; lit = (qx + qy) / (d || 1); }
      }
      if (!on && best > 0.35) return -1;
      return tone(t, base + (best < 1.1 ? (lit < -0.2 ? -0.36 : lit > 0.2 ? 0.32 : 0) : 0) + slope * ((x - X[0]) / 24), x, y, 0.08);
    });
  }
  /** 弧の刃（振った軌跡）。角は度。先へ行くほど太く明るい。 */
  slash(cx: number, cy: number, r: number, a0: number, a1: number, w: number, t: Tones, squash = 1): this {
    const n = Math.ceil(Math.abs(a1 - a0) / 2);
    for (let i = 0; i <= n; i++) { const k = i / n, a = ((a0 + (a1 - a0) * k) * Math.PI) / 180, W = w * Math.sin(Math.min(1, k * 1.25) * 1.9) ** 0.9 * (k > 0.9 ? 0.6 : 1); for (let q = 0; q < Math.max(1, W * 1.6); q++) { const u = q / Math.max(1, W * 1.6), rr = r - u * W, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * squash; if (k < 0.45 && noise(Math.round(x), Math.round(y), 5) > k * 2.1) continue; this.set(x, y, t[Math.min(t.length - 2, Math.floor(u * 2.6 + (1 - k) * 1.8))]); } }
    return this;
  }
  /** 炎。x,y は根元。 */
  flame(x: number, y: number, h: number, w: number, seed = 0, t: Tones = T.fire): this {
    return this.fill(x - w, y - h - 1, x + w, y + 1, (X, Y) => { const k = (y - Y) / h; if (k < 0 || k > 1) return -1; const sway = Math.sin(k * 5 + seed) * w * 0.28 * k, half = (w / 2) * (k < 0.25 ? 0.72 + k * 1.1 : (1 - (k - 0.25) / 0.75) ** 0.8), d = Math.abs(X - x - sway) / Math.max(0.35, half); return d > 1 ? -1 : t[Math.min(t.length - 2, Math.floor((d * 1.7 + k * 2.1) * 0.95))]; });
  }
  /** 線（1 画素）。 */
  line(x0: number, y0: number, x1: number, y1: number, c: number): this { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c); return this; }
  /** 地割れ。 */
  crack(x: number, y: number, r: number, n: number, seed = 0, lip = 0x8a7758): this { for (let i = 0; i < n; i++) { let a = (i / n) * 6.283 + noise(i, seed) * 0.7, X = x, Y = y; for (let q = 0; q < r; q++) { a += (noise(i, q, seed) - 0.5) * 0.7; X += Math.cos(a); Y += Math.sin(a) * 0.5; this.set(X, Y + 1, lip); this.set(X, Y, 0x0f0c0b); if (q < r * 0.5) this.set(X + 1, Y, 0x0f0c0b); } } return this; }
  /** 立体のモデルを焼いた画素を載せる。 */
  stamp(im: ImageData, x: number, y: number): this { for (let j = 0; j < im.height; j++) for (let i = 0; i < im.width; i++) { const a = (i + j * im.width) * 4; if (im.data[a + 3] > 100) this.set(x + i, y + j, (im.data[a] << 16) | (im.data[a + 1] << 8) | im.data[a + 2]); } return this; }
  /** 別の絵を重ねる。 */
  over(p: Pix, x = 0, y = 0): this { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const c = p.px[i + j * p.w]; if (c >= 0) this.set(x + i, y + j, c); } return this; }
  /** 塗った形のまわりに暗い縁を足す。 */
  outline(c = OUT): this { const src = this.px.slice(), W = this.w; for (let y = 0; y < this.h; y++) for (let x = 0; x < W; x++) { const i = x + y * W; if (src[i] >= 0) continue; if ((x > 0 && src[i - 1] >= 0) || (x < W - 1 && src[i + 1] >= 0) || (y > 0 && src[i - W] >= 0) || (y < this.h - 1 && src[i + W] >= 0)) this.px[i] = c; } return this; }
  /** 色を寄せる（使えない物を沈める・染める）。 */
  tint(c: number, k: number): this { for (let i = 0; i < this.px.length; i++) if (this.px[i] >= 0) this.px[i] = mix(this.px[i], c, k); return this; }
  image(): ImageData { const im = new ImageData(this.w, this.h); for (let i = 0; i < this.px.length; i++) { const c = this.px[i]; if (c < 0) continue; im.data[i * 4] = c >> 16; im.data[i * 4 + 1] = (c >> 8) & 255; im.data[i * 4 + 2] = c & 255; im.data[i * 4 + 3] = 255; } return im; }
  url(): string { return pixelURL(this.image()); }
}
