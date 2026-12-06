import { dynamicCanvases } from './glcanvas';

/**
 * 煙を、画面の点の粗さに合わせた格子に描く。
 *
 * 煙の粒を一つずつ円で描くと、縁の滑らかな丸が数珠つなぎに見え、点で描いた周りから浮く。
 * そこで、粒の濃さを格子のます目に足し込んでから、ます目一つを一つの点として描く。
 * 重なった粒は一つの塊に溶け、縁は濃さの段と市松のまぜで粗く崩れる。
 * 格子は世界の原点に合わせるので、カメラが動いても点が泳がない。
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
  private gcv: HTMLCanvasElement | null = null;
  private img: ImageData | null = null;
  private gimg: ImageData | null = null;

  /** ます目の大きさ q（画面の画素）と、世界の原点が写る画面の位置から、今のコマの格子を用意する。 */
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
      this.img = this.gimg = null;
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

  /** 足し込んだ煙を場面（ctx）に、火の照り返しを光る物の層（e。場面の esc 倍の大きさ。ない時は描かない）に描き、格子を空にする。 */
  draw(ctx: CanvasRenderingContext2D, e: CanvasRenderingContext2D | null, esc: number): void {
    if (this.n === 0) return;
    const gw = this.gw, gh = this.gh;
    if (!this.cv) {
      this.cv = document.createElement('canvas'); this.gcv = document.createElement('canvas');
      // 毎コマ書き換えるので、?gl2 の器には使うたびに渡し直させる。
      dynamicCanvases.add(this.cv); dynamicCanvases.add(this.gcv);
    }
    const cv = this.cv, gcv = this.gcv!;
    if (!this.img) {
      cv.width = gcv.width = gw;
      cv.height = gcv.height = gh;
      this.img = new ImageData(gw, gh);
      this.gimg = new ImageData(gw, gh);
    }
    const px = this.img.data, gp = this.gimg!.data;
    const dens = this.dens, rgb = this.rgb, gl = this.glow;
    let anyGlow = false;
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
      if (g > 0.02 && lv > 0) {
        anyGlow = true;
        gp[k * 4] = 255;
        gp[k * 4 + 1] = 120;
        gp[k * 4 + 2] = 50;
        gp[k * 4 + 3] = Math.min(1, lv) * g * 0.5 * 255;
      }
    }
    cv.getContext('2d')!.putImageData(this.img, 0, 0);
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, this.ox, this.oy, gw * this.q, gh * this.q);
    ctx.imageSmoothingEnabled = smooth;
    if (anyGlow && e) {
      gcv.getContext('2d')!.putImageData(this.gimg!, 0, 0);
      const es = e.imageSmoothingEnabled;
      e.imageSmoothingEnabled = false;
      e.drawImage(gcv, this.ox * esc, this.oy * esc, gw * this.q * esc, gh * this.q * esc);
      e.imageSmoothingEnabled = es;
    }
    // 次のコマのために、触ったます目だけ空にする。
    for (let m = 0; m < this.n; m++) {
      const k = this.touched[m];
      dens[k] = 0;
      rgb[k * 3] = rgb[k * 3 + 1] = rgb[k * 3 + 2] = 0;
      gl[k] = 0;
      px[k * 4 + 3] = 0;
      gp[k * 4 + 3] = 0;
    }
    this.n = 0;
  }
}
