import { Scene, type Paint } from './scene';
import type { Emission } from './layers';

/**
 * 煙を、画面の点の粗さに合わせたグリッドに描く。
 *
 * 煙の粒を一つずつ円で描くと、縁の滑らかな丸が数珠つなぎに見え、点で描いた周りから浮く。
 * そこで、粒の濃さをグリッドのマスに足し込んでから、マス一つを一つの点として描く。
 * 重なった粒は一つの塊に溶け、縁は濃さの段と市松のまぜで粗く崩れる。
 * グリッドは世界の原点に合わせるので、カメラが動いても点が泳がない。
 */
export class SmokeField {
  private q = 4;
  private ox = 0;
  private oy = 0;
  private gw = 0;
  private gh = 0;
  private dens = new Float32Array(0);
  private rgb = new Float32Array(0);
  private glow = new Float32Array(0);
  private touched = new Int32Array(0);
  private n = 0;
  private cv: HTMLCanvasElement | null = null;
  private img: ImageData | null = null;

  /** マスの大きさ q（画面の画素）と、世界の原点が写る画面の位置から、今のフレームのグリッドを用意する。 */
  begin(q: number, originX: number, originY: number, w: number, h: number): void {
    this.q = q;
    this.ox = ((originX % q) + q) % q - q;
    this.oy = ((originY % q) + q) % q - q;
    const gw = Math.ceil(w / q) + 2, gh = Math.ceil(h / q) + 2;
    if (gw !== this.gw || gh !== this.gh) {
      this.gw = gw;
      this.gh = gh;
      this.dens = new Float32Array(gw * gh);
      this.rgb = new Float32Array(gw * gh * 3);
      this.glow = new Float32Array(gw * gh);
      this.touched = new Int32Array(gw * gh);
      this.img = null;
    }
    this.n = 0;
  }

  /** 画面の (sx, sy) を中心に、半径 rad の粒を足す。glow は下から照らされる火の色の強さ（0〜1）。 */
  splat(sx: number, sy: number, rad: number, d: number, r: number, g: number, b: number, glow = 0): void {
    if (d <= 0 || rad <= 0) return;
    const q = this.q, gw = this.gw, gh = this.gh;
    const i0 = Math.max(0, Math.floor((sx - rad - this.ox) / q)), i1 = Math.min(gw - 1, Math.floor((sx + rad - this.ox) / q));
    const j0 = Math.max(0, Math.floor((sy - rad - this.oy) / q)), j1 = Math.min(gh - 1, Math.floor((sy + rad - this.oy) / q));
    const inv = 1 / (rad * rad);
    const dens = this.dens, rgb = this.rgb, gl = this.glow;
    for (let j = j0; j <= j1; j++) {
      const dy = this.oy + (j + 0.5) * q - sy;
      for (let i = i0; i <= i1; i++) {
        const dx = this.ox + (i + 0.5) * q - sx;
        const t = (dx * dx + dy * dy) * inv;
        if (t >= 1) continue;
        const w = d * (1 - t);
        const k = j * gw + i;
        if (dens[k] === 0) this.touched[this.n++] = k;
        dens[k] += w;
        rgb[k * 3] += w * r;
        rgb[k * 3 + 1] += w * g;
        rgb[k * 3 + 2] += w * b;
        gl[k] += w * glow;
      }
    }
  }

  /** 足し込んだ煙を場面（ctx）に、火の照り返しを光る物の層（e。場面の esc 倍の大きさ。ない時は描かない）に描き、グリッドを空にする。 */
  draw(ctx: Paint, e: Emission | null, esc: number): void {
    if (this.n === 0) return;
    const gw = this.gw, gh = this.gh;
    if (!this.img) {
      this.img = new ImageData(gw, gh);
    }
    const px = this.img.data;
    const dens = this.dens, rgb = this.rgb, gl = this.glow;
    for (let m = 0; m < this.n; m++) {
      const k = this.touched[m];
      const d = dens[k];
      const i = k % gw, j = (k - i) / gw;
      // 濃さを 4 段に分け、段の間は 2×2 の市松でまぜる（縁が点の粗さで崩れる）。
      const a = 1 - Math.exp(-d);
      const bayer = ((i & 1) * 2 + (j & 1) * 3) % 4 / 4 + 0.125;
      const lv = Math.floor(a * 4 + bayer) / 4;
      if (lv > 0) {
        px[k * 4] = rgb[k * 3] / d;
        px[k * 4 + 1] = rgb[k * 3 + 1] / d;
        px[k * 4 + 2] = rgb[k * 3 + 2] / d;
        px[k * 4 + 3] = Math.min(1, lv) * 0.85 * 255;
      }
      const g = gl[k] / d;
      if (e && g > 0.02 && lv > 0) {
        const x = this.ox + i * this.q, y = this.oy + j * this.q;
        const x0 = Math.round(x * esc), y0 = Math.round(y * esc);
        e.rect(x0, y0, Math.round((x + this.q) * esc) - x0, Math.round((y + this.q) * esc) - y0,
          [255, 120, 50], Math.min(1, lv) * g * 0.5);
      }
    }
    if (ctx instanceof Scene) {
      for (let m = 0; m < this.n; m++) {
        const k = this.touched[m], t = k * 4;
        if (px[t + 3]) ctx.dot(Math.round(this.ox) + k % gw * this.q, Math.round(this.oy) + Math.floor(k / gw) * this.q,
          this.q, px[t], px[t + 1], px[t + 2], px[t + 3]);
      }
    } else {
      const cv = this.cv ??= document.createElement('canvas');
      if (cv.width !== gw || cv.height !== gh) { cv.width = gw; cv.height = gh; }
      cv.getContext('2d')!.putImageData(this.img, 0, 0);
      const smooth = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cv, this.ox, this.oy, gw * this.q, gh * this.q);
      ctx.imageSmoothingEnabled = smooth;
    }
    // 次のフレームのために、触ったマスだけ空にする。
    for (let m = 0; m < this.n; m++) {
      const k = this.touched[m];
      dens[k] = 0;
      rgb[k * 3] = rgb[k * 3 + 1] = rgb[k * 3 + 2] = 0;
      gl[k] = 0;
      px[k * 4 + 3] = 0;
    }
    this.n = 0;
  }
}
