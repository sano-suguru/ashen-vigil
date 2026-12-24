import type { Scene } from './scene';
import type { Emission } from './layers';

/**
 * 煙を、画面の点の粗さに合わせたグリッドに描く。
 *
 * 煙のパーティクルを一つずつ円で描くと、縁の滑らかな丸が数珠つなぎに見え、点で描いた周りから浮く。
 * そこで、パーティクルの濃さをグリッドのマスに足し込んでから、マス一つを一つの点として描く。
 * 重なったパーティクルは一つの塊に溶け、縁は濃さの段と市松のまぜで粗く崩れる。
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
  private readonly color = new Uint8ClampedArray(4);

  /** マスの大きさ q（画面のピクセル）と、世界の原点が投影される画面の位置から、今のフレームのグリッドを用意する。 */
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
    }
    this.n = 0;
  }

  /** 画面の (sx, sy) を中心に、半径 rad のパーティクルを足す。glow は下から照らされる火の色の強さ（0〜1）。 */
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

  /** 足し込んだ煙をシーン（ctx）に、火の照り返しを光る物のレイヤー（e。シーンの esc 倍の大きさ）に描き、グリッドを空にする。 */
  draw(ctx: Scene, e: Emission, esc: number): void {
    if (this.n === 0) return;
    const gw = this.gw, px = this.color;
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
        px[0] = rgb[k * 3] / d;
        px[1] = rgb[k * 3 + 1] / d;
        px[2] = rgb[k * 3 + 2] / d;
        px[3] = Math.min(1, lv) * 0.85 * 255;
        ctx.dot(Math.round(this.ox) + i * this.q, Math.round(this.oy) + j * this.q, this.q, px[0] / 255, px[1] / 255, px[2] / 255, px[3] / 255);
      }
      const g = gl[k] / d;
      if (g > 0.02 && lv > 0) {
        const x = this.ox + i * this.q, y = this.oy + j * this.q;
        const x0 = Math.round(x * esc), y0 = Math.round(y * esc);
        e.rect(x0, y0, Math.round((x + this.q) * esc) - x0, Math.round((y + this.q) * esc) - y0,
          [255, 120, 50], Math.min(1, lv) * g * 0.5);
      }
    }
    // 次のフレームのために、触ったマスだけ空にする。
    for (let m = 0; m < this.n; m++) {
      const k = this.touched[m];
      dens[k] = 0;
      rgb[k * 3] = rgb[k * 3 + 1] = rgb[k * 3 + 2] = 0;
      gl[k] = 0;
    }
    this.n = 0;
  }
}
