// 起動の画面の「育つ地図」（設計書 §9）。世界を作る段ごとに、出来上がった物を地図の層として一枚ずつ重ねる：
// 高さ → 川 → 土地の種類（木々・高地の陰・沼の水・灰）→ 最初の集落の灯 → 滅んだ町の跡 → 道。最後は灰に沈み、主人公が始まる所の灯だけが残る。
//
// 見せ方は、作る速さから切り離す：層は出来た時に描くが、現れるのは決まった拍（BEAT）ごと。拍の動きは透明度と位置の動きだけで書くので、
// 世界を作ったり最初のフレームを描いたりして画面の仕事が止まっている間も、ブラウザが進めてくれる。
//
// §42 に合わせ、世界全体は見せない：地図は世界全体を描くが、見せるのは窓（世界の 3 分の 2 四方）の中だけで、
// 窓の縁は点描の霧で下地へ溶かす。窓ははじめ世界の真ん中にあり、最後に主人公が始まる所へ寄る。窓は世界の外へは出ないので、
// 世界の端は霧に隠れたまま見えない。場所は 32 単位の粗いマスでしか描かず、細かな場所は覚えられない。
import type { World } from '../world/world';
import { Atlas, PX, D, FW, FH, type RGB } from './atlas';

/** 見せる窓のマスの数。 */
const MW = 128, MH = 64;
/** 点描の閾値（ミニマップの霧の縁と同じ 4×4。src/ui/map.ts）。 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** 拍の長さ（ms）。層と語りは、この間を空けて一つずつ現れる。 */
export const BEAT = 230;

const RUIN: RGB = [160, 84, 58];
const LIGHT: RGB = [244, 206, 128];
/** 起動の画面の下地（#0c0d0f）。 */
const BG: RGB = [12, 13, 15];

/** 地図の層（拍の順）。 */
export type MapLayer = 'land' | 'rivers' | 'biomes' | 'settle' | 'history' | 'roads';
export const LAYERS: readonly MapLayer[] = ['land', 'rivers', 'biomes', 'settle', 'history', 'roads'];

export class LoadMap {
  /** 窓の下で動く地図の板（地図の層と灯を載せる）。 */
  private pan: HTMLElement;
  private lamp: HTMLCanvasElement;
  /** 土地の描き方（src/ui/atlas.ts）。最初の層を描く時に作る。 */
  private atlas: Atlas | null = null;

  constructor(private host: HTMLElement) {
    this.pan = document.createElement('div');
    this.pan.className = 'loading-map-pan';
    host.appendChild(this.pan);
    this.lamp = this.canvas('loading-map-lamp');
    this.look((FW - MW) / 2, (FH - MH) / 2);
    host.appendChild(this.fog());
  }

  /** 窓の縁の霧（楕円の縁へ向かって、4×4 の点描で下地の色に溶ける。真ん中の 8 割ははっきり）。 */
  private fog(): HTMLCanvasElement {
    const W = MW * D, H = MH * D;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    c.className = 'loading-map-fog';
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    const img = ctx.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = (x + 0.5 - W / 2) / (W / 2), dy = (y + 0.5 - H / 2) / (H / 2);
        const edge = Math.max(0, Math.min(1, (1 - Math.sqrt(dx * dx + dy * dy)) / 0.22));
        if (edge > BAYER[(x & 3) + (y & 3) * 4]) continue;
        const i = (x + y * W) * 4;
        d[i] = BG[0]; d[i + 1] = BG[1]; d[i + 2] = BG[2]; d[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  /** 窓の左上を、地図のこのマスに合わせる（動きは loading.css）。 */
  private look(mx: number, my: number): void {
    this.pan.style.setProperty('--mx', String(Math.round(Math.max(0, Math.min(FW - MW, mx)))));
    this.pan.style.setProperty('--my', String(Math.round(Math.max(0, Math.min(FH - MH, my)))));
  }

  private canvas(cls: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = FW * D;
    c.height = FH * D;
    c.className = cls;
    // 灯はいつも一番上に置き、地図の層はその下へ積む。
    if (this.lamp) this.pan.insertBefore(c, this.lamp);
    else this.pan.appendChild(c);
    return c;
  }

  /** 層を描き、`delay` ms 後に現れさせる。層は、それまでの物をすべて描き直した一枚として前の層の上に重ねる。 */
  layer(world: World, which: MapLayer, delay: number): void {
    const k = LAYERS.indexOf(which);
    if (!this.atlas) this.atlas = new Atlas(world);
    const c = this.canvas('loading-map-base');
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(c.width, c.height);
    this.atlas.paint(img, k >= 1, k >= 2, k >= 5);
    if (k >= 4) this.paintRuins(img, world);
    if (k >= 3) for (const s of world.starts) glow(img, Math.floor(s.x / PX) * D + 1, Math.floor(s.y / PX) * D + 1, 1);
    ctx.putImageData(img, 0, 0);
    c.style.animationDelay = `${Math.round(delay)}ms`;
  }

  /** `delay` ms 後に灰に沈む：窓が主人公の始まる所（x, y）へ寄り、地図は薄れて、そこの灯だけが残る（動きは loading.css）。 */
  sink(x: number, y: number, delay: number): void {
    const px = Math.floor(x / PX), py = Math.floor(y / PX);
    this.look(px - MW / 2, py - MH / 2);
    const ctx = this.lamp.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(this.lamp.width, this.lamp.height);
      glow(img, px * D + 1, py * D + 1, 1);
      ctx.putImageData(img, 0, 0);
    }
    this.host.style.setProperty('--sink-delay', `${Math.round(delay)}ms`);
    this.host.classList.add('sunk');
  }

  /** 滅んだ町の跡：崩れた四角（四隅と、欠けた辺）。 */
  private paintRuins(img: ImageData, world: World): void {
    const W = img.width, H = img.height, d = img.data;
    const pts = [[0, 0], [1, 0], [4, 0], [0, 1], [4, 1], [0, 3], [0, 4], [3, 4], [4, 4], [4, 3]];
    for (const t of world.history.towns) {
      if (t.home) continue;
      const x0 = Math.floor(t.x / PX) * D - 1, y0 = Math.floor(t.y / PX) * D - 1;
      for (const [dx, dy] of pts) {
        const x = x0 + dx, y = y0 + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const i = (x + y * W) * 4;
        d[i] = RUIN[0]; d[i + 1] = RUIN[1]; d[i + 2] = RUIN[2]; d[i + 3] = 255;
      }
    }
  }
}

/** 灯：真ん中の明るい点、十字のにじみ、その外の淡い輪。 */
function glow(img: ImageData, x: number, y: number, k: number): void {
  const W = img.width, H = img.height, d = img.data;
  const blend = (px: number, py: number, a: number) => {
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    // 透けない色の上へ重ねる（ImageData は透明度を掛けていない色なので、重ねた後の透明度で割り戻す）。
    const i = (px + py * W) * 4, aa = a * k, ba = d[i + 3] / 255, oa = aa + ba * (1 - aa);
    if (oa <= 0) return;
    for (let c = 0; c < 3; c++) d[i + c] = Math.round((LIGHT[c] * aa + d[i + c] * ba * (1 - aa)) / oa);
    d[i + 3] = Math.round(255 * oa);
  };
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const r = Math.abs(dx) + Math.abs(dy);
      if (r === 0) blend(x, y, 1);
      else if (r === 1) blend(x + dx, y + dy, 0.7);
      else if (r === 2) blend(x + dx, y + dy, 0.32);
      else if (r === 3 && (dx === 0 || dy === 0)) blend(x + dx, y + dy, 0.14);
    }
}
