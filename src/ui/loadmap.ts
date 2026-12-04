// 起動の画面の「育つ地図」（設計書 §9）。世界を作る段ごとに、出来上がった物を粗い地図に描き足す：
// 高さ → 川 → 土地の種類 → 最初の集落の灯 → 滅んだ町 → 道。最後は灰に沈み、主人公の集落の灯だけが残る。
// §42 に合わせ、世界全体は描かない：世界の真ん中のまわり（主人公の集落は必ずこの中に建つ。World.pickHome）だけを描き、
// 縁は点描で下地へ溶かして、四角い端が世界の端に見えないようにする。1 画素は 32 単位の粗さで、細かな場所は覚えられない。
import type { World, WorldStage } from '../world/world';
import { G_ROAD } from '../world/world';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE } from '../world/terrain';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H } from '../game/constants';

/** 地図の 1 画素の広さ（ワールドの単位）と、描く範囲（画素）。 */
const PX = 32;
const MW = 128, MH = 64;
const X0 = WORLD_W / 2 - (MW * PX) / 2, Y0 = WORLD_H / 2 - (MH * PX) / 2;
/** 点描の閾値（ミニマップの霧の縁と同じ 4×4。src/ui/map.ts）。 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

type RGB = [number, number, number];
/** 土地の色（ミニマップの地面の色に寄せる）。 */
const BIOME: Record<number, RGB> = {
  [B_FARM]: [78, 80, 58], [B_FOREST]: [48, 58, 42], [B_SWAMP]: [52, 62, 54], [B_ASH]: [44, 40, 37], [B_HIGH]: [92, 90, 82], [B_BATTLE]: [84, 70, 54],
};
const BARE: RGB = [70, 66, 56];
const WATER: RGB = [40, 56, 66];
const ROAD: RGB = [104, 96, 78];
const RUIN: RGB = [120, 66, 48];
const LIGHT: RGB = [236, 196, 120];

/** 段（World.build が次に入る段）の順。その段より前の段は作り終えている。 */
const ORDER: (WorldStage | 'people')[] = ['land', 'rivers', 'biomes', 'settle', 'history', 'roads', 'things', 'dead', 'people'];

export class LoadMap {
  private lamp: HTMLCanvasElement;
  /** 地形の明るさ（高さと、北西からの光の陰影）。 */
  private shade: Float32Array | null = null;
  private water: Uint8Array | null = null;
  private biome: Uint8Array | null = null;
  private road: Uint8Array | null = null;
  /** 縁の溶け具合（1＝描く、0＝下地）。 */
  private edge = new Float32Array(MW * MH);

  constructor(private host: HTMLElement) {
    this.lamp = this.canvas('loading-map-lamp');
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++) {
        // 楕円の縁へ向かって薄れる（真ん中の 6 割ははっきり、その外で溶ける）。
        const dx = (x + 0.5 - MW / 2) / (MW / 2), dy = (y + 0.5 - MH / 2) / (MH / 2);
        const r = Math.sqrt(dx * dx + dy * dy);
        this.edge[x + y * MW] = Math.max(0, Math.min(1, (1 - r) / 0.4));
      }
  }

  private canvas(cls: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = MW;
    c.height = MH;
    c.className = cls;
    // 灯はいつも一番上に置き、地図の絵はその下へ積む。
    if (this.lamp) this.host.insertBefore(c, this.lamp);
    else this.host.appendChild(c);
    return c;
  }

  /** `next` の段に入る前に、そこまでに出来た物を描く。 */
  draw(world: World, next: WorldStage | 'people'): void {
    const done = (s: WorldStage) => ORDER.indexOf(next) > ORDER.indexOf(s);
    if (done('land') && !this.shade) this.shade = this.makeShade(world);
    if (done('rivers') && !this.water) this.water = this.sample((x, y) => { const r = world.riverAt(x, y); return r.d < r.w + 10 ? 1 : 0; });
    if (done('biomes') && !this.biome) this.biome = this.sample((x, y) => world.biomeAt(x, y));
    if (done('roads') && !this.road) this.road = this.roads(world);
    // 描き足すたびに新しい絵を上に重ね、ふわっと現れさせる（古い絵は二枚より前を捨てる）。
    const c = this.canvas('loading-map-base');
    this.paintBase(c);
    this.paintLights(c, world, done('settle'), done('history'));
    // 前の絵は現れきった姿で残す（段が続けて来ると、どの絵も現れる途中で薄く見えるので）。
    const old = this.host.querySelectorAll('.loading-map-base');
    for (let i = 0; i < old.length - 1; i++) {
      if (i < old.length - 2) old[i].remove();
      else old[i].classList.add('settled');
    }
  }

  /** 灰に沈む：地図は薄れ、主人公の集落（x, y）の灯だけが残る（動きは loading.css）。 */
  sink(x: number, y: number): void {
    const ctx = this.lamp.getContext('2d');
    if (ctx) {
      const px = Math.floor((x - X0) / PX), py = Math.floor((y - Y0) / PX);
      // 灯は少し大きく、にじみを二重に（地図が沈んだ後に、一つだけ目に留まるように）。
      ctx.fillStyle = `rgba(${LIGHT.join(',')},0.18)`;
      ctx.fillRect(px - 2, py - 1, 5, 3);
      ctx.fillRect(px - 1, py - 2, 3, 5);
      ctx.fillStyle = `rgba(${LIGHT.join(',')},0.5)`;
      ctx.fillRect(px - 1, py, 3, 1);
      ctx.fillRect(px, py - 1, 1, 3);
      ctx.fillStyle = `rgb(${LIGHT.join(',')})`;
      ctx.fillRect(px, py, 1, 1);
    }
    this.host.classList.add('sunk');
  }

  private sample(f: (x: number, y: number) => number): Uint8Array {
    const a = new Uint8Array(MW * MH);
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++) a[x + y * MW] = f(X0 + (x + 0.5) * PX, Y0 + (y + 0.5) * PX);
    return a;
  }

  private makeShade(world: World): Float32Array {
    const h = new Float32Array(MW * MH);
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++) h[x + y * MW] = world.terrain.hAt(X0 + (x + 0.5) * PX, Y0 + (y + 0.5) * PX);
    const s = new Float32Array(MW * MH);
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++) {
        const i = x + y * MW;
        const nw = h[Math.max(0, x - 1) + Math.max(0, y - 1) * MW];
        // 高い所は明るく、北西に向いた坂は明るく、南東に向いた坂は暗く。
        s[i] = 0.95 + h[i] * 0.7 + (h[i] - nw) * 10;
      }
    return s;
  }

  /** 道の通る画素（地図の 1 画素に、道の升目が一つでもあれば）。 */
  private roads(world: World): Uint8Array {
    const a = new Uint8Array(MW * MH);
    const gx0 = Math.max(0, Math.floor(X0 / CELL)), gy0 = Math.max(0, Math.floor(Y0 / CELL));
    const gx1 = Math.min(GRID_W, Math.ceil((X0 + MW * PX) / CELL)), gy1 = Math.min(GRID_H, Math.ceil((Y0 + MH * PX) / CELL));
    for (let gy = gy0; gy < gy1; gy++)
      for (let gx = gx0; gx < gx1; gx++) {
        if (world.ground[gx + gy * GRID_W] !== G_ROAD) continue;
        const x = Math.floor((gx * CELL - X0) / PX), y = Math.floor((gy * CELL - Y0) / PX);
        if (x >= 0 && y >= 0 && x < MW && y < MH) a[x + y * MW] = 1;
      }
    return a;
  }

  private paintBase(c: HTMLCanvasElement): void {
    const ctx = c.getContext('2d');
    if (!ctx || !this.shade) return;
    const img = ctx.createImageData(MW, MH), d = img.data;
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++) {
        const i = x + y * MW;
        if (this.edge[i] <= BAYER[(x & 3) + (y & 3) * 4]) continue;
        let c: RGB = this.biome ? BIOME[this.biome[i]] ?? BARE : BARE;
        if (this.water?.[i]) c = WATER;
        else if (this.road?.[i]) c = ROAD;
        const k = this.water?.[i] ? 1 : this.shade[i];
        d[i * 4] = c[0] * k; d[i * 4 + 1] = c[1] * k; d[i * 4 + 2] = c[2] * k; d[i * 4 + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
  }

  /** 最初の集落の灯と、滅んだ町の跡（灰に沈む時に、地図と一緒に消える）。 */
  private paintLights(c: HTMLCanvasElement, world: World, settled: boolean, fallen: boolean): void {
    const base = c.getContext('2d');
    if (!base) return;
    const at = (wx: number, wy: number) => ({ x: Math.floor((wx - X0) / PX), y: Math.floor((wy - Y0) / PX) });
    if (fallen)
      for (const t of world.history.towns) {
        if (t.home) continue;
        const p = at(t.x, t.y);
        base.fillStyle = `rgb(${RUIN.join(',')})`;
        base.fillRect(p.x, p.y, 1, 1);
      }
    if (!settled) return;
    for (const s of world.starts) {
      const p = at(s.x, s.y);
      base.fillStyle = `rgba(${LIGHT.join(',')},0.3)`;
      base.fillRect(p.x - 1, p.y, 3, 1);
      base.fillRect(p.x, p.y - 1, 1, 3);
      base.fillStyle = `rgb(${LIGHT.join(',')})`;
      base.fillRect(p.x, p.y, 1, 1);
    }
  }
}
