// 起動の画面の「育つ地図」（設計書 §9）。世界を作る段ごとに、出来上がった物を地図の層として一枚ずつ重ねる：
// 高さ → 川 → 土地の種類（木々・高地の陰・沼の水・灰）→ 最初の集落の灯 → 滅んだ町の跡 → 道。最後は灰に沈み、主人公が始まる所の灯だけが残る。
//
// 見せ方は、作る速さから切り離す：層は出来た時に描くが、現れるのは決まった拍（BEAT）ごと。拍の動きは透明度と位置の動きだけで書くので、
// 世界を作ったり最初のコマを描いたりして画面の仕事が止まっている間も、ブラウザが進めてくれる。
//
// §42 に合わせ、世界全体は見せない：地図は世界全体を描くが、見せるのは窓（世界の 3 分の 2 四方）の中だけで、
// 窓の縁は点描の霧で下地へ溶かす。窓ははじめ世界の真ん中にあり、最後に主人公が始まる所へ寄る。窓は世界の外へは出ないので、
// 世界の端は霧に隠れたまま見えない。場所は 32 単位の粗い升目でしか描かず、細かな場所は覚えられない。
import type { World } from '../world/world';
import { G_ROAD } from '../world/world';
import { B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, B_FARM } from '../world/terrain';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H } from '../game/constants';
import { hash2 } from '../core/rng';

/** 地図の升目の広さ（ワールドの単位）と、升目一つを描くドットの数（3×3）。 */
const PX = 32, D = 3;
/** 世界全体の升目の数と、見せる窓の升目の数。 */
const FW = WORLD_W / PX, FH = WORLD_H / PX;
const MW = 128, MH = 64;
/** 点描の閾値（ミニマップの霧の縁と同じ 4×4。src/ui/map.ts）。 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** 拍の長さ（ms）。層と語りは、この間を空けて一つずつ現れる。 */
export const BEAT = 230;

type RGB = readonly [number, number, number];
/** 土地の色（ミニマップの地面の色に寄せ、ドット絵として少し澄ませる）。 */
const BIOME: Record<number, RGB> = {
  [B_FARM]: [90, 90, 60], [B_FOREST]: [50, 64, 44], [B_SWAMP]: [56, 68, 60], [B_ASH]: [56, 51, 47], [B_HIGH]: [98, 94, 84], [B_BATTLE]: [94, 76, 58],
};
const BARE: RGB = [86, 80, 66];
const WATER: RGB = [44, 66, 82];
const WATER_HI: RGB = [92, 124, 140];
const ROAD: RGB = [138, 120, 90];
const RUIN: RGB = [160, 84, 58];
const EMBER: RGB = [118, 64, 46];
const LIGHT: RGB = [244, 206, 128];
/** 起動の画面の下地（#0c0d0f）。 */
const BG: RGB = [12, 13, 15];

/** 地図の層（拍の順）。 */
export type MapLayer = 'land' | 'rivers' | 'biomes' | 'settle' | 'history' | 'roads';
export const LAYERS: readonly MapLayer[] = ['land', 'rivers', 'biomes', 'settle', 'history', 'roads'];

const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

export class LoadMap {
  /** 窓の下で動く地図の板（地図の層と灯を載せる）。 */
  private pan: HTMLElement;
  private lamp: HTMLCanvasElement;
  /** 地形の明るさ（高さと、北西からの光の陰影）。 */
  private shade: Float32Array | null = null;
  private water: Uint8Array | null = null;
  private biome: Uint8Array | null = null;
  private road: Uint8Array | null = null;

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

  /** 窓の左上を、地図のこの升目に合わせる（動きは loading.css）。 */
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
    if (!this.shade) this.shade = this.makeShade(world);
    if (k >= 1 && !this.water) this.water = this.sample((x, y) => { const r = world.riverAt(x, y); return r.d < r.w + 10 ? 1 : 0; });
    if (k >= 2 && !this.biome) this.biome = this.sample((x, y) => world.biomeAt(x, y));
    if (k >= 5 && !this.road) this.road = this.roads(world);
    const c = this.canvas('loading-map-base');
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(c.width, c.height);
    this.paintGround(img, k >= 2, k >= 5);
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

  private sample(f: (x: number, y: number) => number): Uint8Array {
    const a = new Uint8Array(FW * FH);
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) a[x + y * FW] = f((x + 0.5) * PX, (y + 0.5) * PX);
    return a;
  }

  private makeShade(world: World): Float32Array {
    const h = new Float32Array(FW * FH);
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) h[x + y * FW] = world.terrain.hAt((x + 0.5) * PX, (y + 0.5) * PX);
    const s = new Float32Array(FW * FH);
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        const i = x + y * FW;
        const nw = h[Math.max(0, x - 1) + Math.max(0, y - 1) * FW];
        // 高い所は明るく、北西に向いた坂は明るく、南東に向いた坂は暗く。
        s[i] = 0.9 + h[i] * 0.55 + (h[i] - nw) * 9;
      }
    return s;
  }

  /** 道の通る升目（地図の升目に、道の格子が一つでもあれば）。 */
  private roads(world: World): Uint8Array {
    const a = new Uint8Array(FW * FH);
    for (let gy = 0; gy < GRID_H; gy++)
      for (let gx = 0; gx < GRID_W; gx++) {
        if (world.ground[gx + gy * GRID_W] !== G_ROAD) continue;
        a[Math.floor((gx * CELL) / PX) + Math.floor((gy * CELL) / PX) * FW] = 1;
      }
    return a;
  }

  /**
   * 地面をドットで描く。明るさは高さと坂の向きで三段に分け、段の境はくっきり（等高線の地図のように。点描でならさない）。
   * 土地の種類が分かってからは、記号を描く：森は木（梢・幹の影）、高地は山の記号、沼は水の筋、灰の荒野は燃え殻、古戦場は黒ずみ。
   * 記号をどの土地に置くかは土地の種類が決め、升目の場所から決まる揺らぎは、木や山の間の空きと、少しのずれだけに使う（§15）。
   */
  private paintGround(img: ImageData, typed: boolean, roads: boolean): void {
    const W = img.width, H = img.height, d = img.data;
    const shade = this.shade!;
    const put = (x: number, y: number, c: RGB) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = (x + y * W) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    };
    const level = (s: number) => (s < 0.97 ? 0.84 : s < 1.13 ? 1 : 1.14);
    const biomeAt = (cx: number, cy: number) => (typed && this.biome && cx >= 0 && cy >= 0 && cx < FW && cy < FH ? this.biome[cx + cy * FW] : -1);
    // 下地：升目ごとに一色（明るさ三段）。川は真ん中の列に、ところどころ光の筋。
    for (let cy = 0; cy < FH; cy++)
      for (let cx = 0; cx < FW; cx++) {
        const i = cx + cy * FW, b = biomeAt(cx, cy);
        const water = this.water?.[i] === 1;
        const base = mul(b >= 0 ? BIOME[b] ?? BARE : BARE, level(shade[i]));
        const h = hash2(cx, cy, 77);
        for (let sy = 0; sy < D; sy++)
          for (let sx = 0; sx < D; sx++) {
            let c: RGB = base;
            if (water) c = sx === 1 ? ((cy + (h > 0.5 ? 1 : 0)) % 3 === 0 ? WATER_HI : WATER) : mul(WATER, 0.78);
            else if (b === B_SWAMP && sy === 1 && sx !== (h > 0.5 ? 0 : 2)) c = mul(WATER, 0.85);
            else if (b === B_ASH && h > 0.6 && sx === Math.floor(h * 7) % 3 && sy === Math.floor(h * 13) % 3) c = EMBER;
            else if (b === B_BATTLE && h > 0.65 && sx === 1 && sy === 1) c = [64, 46, 36];
            put(cx * D + sx, cy * D + sy, c);
          }
      }
    if (!typed) return this.paintRoads(put, roads);
    // 記号：木と山。升目の格子からずらして置き、重なりは下（手前）の記号が上に来るよう、上の行から描く。
    // 濃さは土地で決める（§15）：同じ土地に深く囲まれた所ほど密に、縁や川のそばは疎らに
    // （道は後の層で現れるので、数えない。数えると道の層で木が並び替わって見える）。
    const water = this.water;
    const depth = (cx: number, cy: number, b: number) => {
      let same = 0, open = false;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue;
          const j = nx + ny * FW;
          if (biomeAt(nx, ny) === b) same++;
          if (water?.[j]) open = true;
        }
      return (same / 8) * (open ? 0.45 : 1);
    };
    for (let cy = 0; cy < FH; cy++)
      for (let cx = 0; cx < FW; cx++) {
        const b = biomeAt(cx, cy);
        if (water?.[cx + cy * FW] || (b !== B_FOREST && b !== B_HIGH)) continue;
        const deep = depth(cx, cy, b);
        const h = hash2(cx, cy, 91), ox = cx * D + Math.floor(hash2(cx, cy, 92) * 3) - 1, oy = cy * D + Math.floor(hash2(cx, cy, 93) * 2) - 1;
        const tone = level(shade[cx + cy * FW]);
        if (b === B_FOREST && h < 0.12 + 0.72 * deep) {
          // 木：丸い梢（上が明るい）と、幹の下の影。
          const leaf = mul(BIOME[B_FOREST], tone * 1.3), lit = mul(BIOME[B_FOREST], tone * 1.65), dark = mul(BIOME[B_FOREST], 0.5);
          put(ox + 1, oy, lit);
          put(ox, oy + 1, leaf); put(ox + 1, oy + 1, lit); put(ox + 2, oy + 1, leaf);
          put(ox, oy + 2, dark); put(ox + 1, oy + 2, leaf); put(ox + 2, oy + 2, dark);
          put(ox + 1, oy + 3, dark);
        } else if (b === B_HIGH && h < 0.06 + 0.4 * deep) {
          // 山：北西の面は明るく、南東の面は暗い。
          const lit = mul(BIOME[B_HIGH], tone * 1.4), dark = mul(BIOME[B_HIGH], 0.58);
          put(ox + 2, oy, lit);
          put(ox + 1, oy + 1, lit); put(ox + 3, oy + 1, dark);
          put(ox, oy + 2, lit); put(ox + 4, oy + 2, dark);
        }
      }
    this.paintRoads(put, roads);
  }

  /** 道：升目の真ん中に点、隣の道の升目へ点線でつなぐ（川の上には描かない）。 */
  private paintRoads(put: (x: number, y: number, c: RGB) => void, on: boolean): void {
    if (!on || !this.road) return;
    const road = this.road;
    for (let cy = 0; cy < FH; cy++)
      for (let cx = 0; cx < FW; cx++) {
        const i = cx + cy * FW;
        if (!road[i] || this.water?.[i]) continue;
        put(cx * D + 1, cy * D + 1, ROAD);
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || nx >= FW || ny >= FH || !road[nx + ny * FW] || this.water?.[nx + ny * FW]) continue;
          put(cx * D + 1 + Math.trunc((dx * D) / 2), cy * D + 1 + Math.trunc((dy * D) / 2), mul(ROAD, 0.72));
        }
      }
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
