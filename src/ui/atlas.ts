// ドット絵の地図（設計書 §9・§42）。起動の画面の「育つ地図」（src/ui/loadmap.ts）と、手帳の地図（src/ui/map.ts）が同じ描き方を使う。
// 世界を 32 単位のマスに分け、マス一つを 3×3 ドットで描く。明るさは高さと北西からの光で三段、森は木、高地は山の印、
// 川は光の筋、道は点線。描くのは土地だけで、集落の灯や滅んだ町の跡は、使う側が描き足す。
import type { World } from '../world/world';
import { G_ROAD } from '../world/world';
import { B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, B_FARM } from '../world/terrain';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H } from '../game/constants';
import { hash2 } from '../core/rng';

/** 地図のマスの広さ（ワールドの単位）と、マス一つを描くドットの数（3×3）。 */
export const PX = 32, D = 3;
/** 世界全体のマスの数。 */
export const FW = WORLD_W / PX, FH = WORLD_H / PX;
/** 世界全体の地図のドットの数（576×288）。 */
export const AW = FW * D, AH = FH * D;

export type RGB = readonly [number, number, number];
/** 土地の色（ミニマップの地面の色に寄せ、ドット絵として少し澄ませる）。 */
const BIOME: Record<number, RGB> = {
  [B_FARM]: [90, 90, 60], [B_FOREST]: [50, 64, 44], [B_SWAMP]: [56, 68, 60], [B_ASH]: [56, 51, 47], [B_HIGH]: [98, 94, 84], [B_BATTLE]: [94, 76, 58],
};
const BARE: RGB = [86, 80, 66];
const WATER: RGB = [44, 66, 82];
const WATER_HI: RGB = [92, 124, 140];
const ROAD: RGB = [138, 120, 90];
const WOOD_BRIDGE: RGB = [150, 122, 84];
const STONE_BRIDGE: RGB = [160, 156, 144];
const FORD_STONE: RGB = [120, 126, 118];
const EMBER: RGB = [118, 64, 46];

export const mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** 地形の明るさ：高さ `h` と、北西へ 1 マス（32 単位）の所の高さ `nw` から。高い所は明るく、北西に向いた坂は明るく、南東に向いた坂は暗く。 */
export const shadeOf = (h: number, nw: number): number => 0.9 + h * 0.55 + (h - nw) * 9;
/** 明るさを三段に分ける（段の境はくっきり。等高線の地図のように）。ミニマップの地面も同じ段を使う（src/ui/map.ts）。 */
export const level = (s: number): number => (s < 0.97 ? 0.84 : s < 1.13 ? 1 : 1.14);

/** 世界から地図のマスごとの値を取り出したもの。値は使う時に一度だけ作る（起動の画面では、世界を作る段に合わせて）。 */
export class Atlas {
  private shade: Float32Array | null = null;
  private water: Uint8Array | null = null;
  private biome: Uint8Array | null = null;
  private road: Uint8Array | null = null;

  constructor(private world: World) {}

  /**
   * 地面をドットで描く。明るさは高さと坂の向きで三段に分け、段の境はくっきり（等高線の地図のように。点描でならさない）。
   * `rivers` で川、`typed` で土地の種類と記号（森は木・高地は山・沼は水の筋・灰の荒野は燃え殻・古戦場は黒ずみ）、`roads` で道を描く。
   * 記号をどの土地に置くかは土地の種類が決め、マスの場所から決まる揺らぎは、木や山の間の空きと、少しのずれだけに使う（§15）。
   */
  paint(img: ImageData, rivers: boolean, typed: boolean, roads: boolean): void {
    const world = this.world;
    if (!this.shade) this.shade = this.makeShade();
    // 水：1 は水の縁のあたり、2 は深い所（川の真ん中・湖の奥）。
    if (rivers && !this.water) this.water = this.sample((x, y) => { const e = world.waterEdge(x, y); return e < -10 ? 2 : e < 10 ? 1 : 0; });
    if (typed && !this.biome) this.biome = this.sample((x, y) => world.biomeAt(x, y));
    if (roads && !this.road) this.road = this.roads();
    const W = img.width, H = img.height, d = img.data;
    const shade = this.shade;
    const water = rivers ? this.water : null;
    const biome = typed ? this.biome : null;
    const put = (x: number, y: number, c: RGB) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = (x + y * W) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    };
    const biomeAt = (cx: number, cy: number) => (biome && cx >= 0 && cy >= 0 && cx < FW && cy < FH ? biome[cx + cy * FW] : -1);
    // 下地：マスごとに一色（明るさ三段）。川は真ん中の列に、ところどころ光の筋。
    for (let cy = 0; cy < FH; cy++)
      for (let cx = 0; cx < FW; cx++) {
        const i = cx + cy * FW, b = biomeAt(cx, cy);
        const wv = water?.[i] ?? 0, wet = wv > 0;
        const base = mul(b >= 0 ? BIOME[b] ?? BARE : BARE, level(shade[i]));
        const h = hash2(cx, cy, 77);
        for (let sy = 0; sy < D; sy++)
          for (let sx = 0; sx < D; sx++) {
            let c: RGB = base;
            // 水は深い所ほど暗く、光は筋ではなく、ところどころの一点（流れの向きの筋に見えないように）。
            if (wet) c = wv === 2 ? mul(WATER, 0.72) : hash2(cx * D + sx, cy * D + sy, 79) > 0.93 ? WATER_HI : WATER;
            else if (b === B_SWAMP && sy === 1 && sx !== (h > 0.5 ? 0 : 2)) c = mul(WATER, 0.85);
            else if (b === B_ASH && h > 0.6 && sx === Math.floor(h * 7) % 3 && sy === Math.floor(h * 13) % 3) c = EMBER;
            else if (b === B_BATTLE && h > 0.65 && sx === 1 && sy === 1) c = [64, 46, 36];
            put(cx * D + sx, cy * D + sy, c);
          }
      }
    if (typed) {
      // 記号：木と山。マスのグリッドからずらして置き、重なりは下（手前）の記号が上に来るよう、上の行から描く。
      // 濃さは土地で決める（§15）：同じ土地に深く囲まれた所ほど密に、縁や川のそばは疎らに
      // （道は数えない。起動の画面では道は後のレイヤーで現れるので、数えると道のレイヤーで木が並び替わって見える）。
      const depth = (cx: number, cy: number, b: number) => {
        let same = 0, open = false;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue;
            if (biomeAt(nx, ny) === b) same++;
            if (water?.[nx + ny * FW]) open = true;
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
    }
    if (roads && this.road) {
      // 道：マスの真ん中に点、隣の道のマスへ点線でつなぐ（川の上には描かない）。
      const road = this.road;
      for (let cy = 0; cy < FH; cy++)
        for (let cx = 0; cx < FW; cx++) {
          const i = cx + cy * FW;
          if (!road[i] || water?.[i]) continue;
          put(cx * D + 1, cy * D + 1, ROAD);
          for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || nx >= FW || ny >= FH || !road[nx + ny * FW] || water?.[nx + ny * FW]) continue;
            put(cx * D + 1 + Math.trunc((dx * D) / 2), cy * D + 1 + Math.trunc((dy * D) / 2), mul(ROAD, 0.72));
          }
        }
      this.crossings(put);
    }
  }

  /** 橋と浅瀬の印（道のレイヤーで、道と一緒に描く）。橋は川に直角の短い板の線、浅瀬は川を横切る石の点。 */
  private crossings(put: (x: number, y: number, c: RGB) => void): void {
    for (const b of this.world.bridges) {
      const c: RGB = b.kind === 'stone' ? STONE_BRIDGE : WOOD_BRIDGE;
      const ax = Math.cos(b.ang), ay = Math.sin(b.ang), n = Math.max(2, Math.round(((b.half + 6) * 2 * D) / PX));
      for (let k = 0; k <= n; k++) {
        const t = (k / n - 0.5) * 2 * (b.half + 6);
        put(Math.round(((b.x + ax * t) / PX) * D), Math.round(((b.y + ay * t) / PX) * D), c);
      }
    }
    for (const f of this.world.fords) {
      const ax = Math.cos(f.ang), ay = Math.sin(f.ang);
      for (const t of [-12, 0, 12]) put(Math.round(((f.x + ax * t) / PX) * D), Math.round(((f.y + ay * t) / PX) * D), FORD_STONE);
    }
  }

  private sample(f: (x: number, y: number) => number): Uint8Array {
    const a = new Uint8Array(FW * FH);
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) a[x + y * FW] = f((x + 0.5) * PX, (y + 0.5) * PX);
    return a;
  }

  private makeShade(): Float32Array {
    const h = new Float32Array(FW * FH);
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) h[x + y * FW] = this.world.terrain.hAt((x + 0.5) * PX, (y + 0.5) * PX);
    const s = new Float32Array(FW * FH);
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        const i = x + y * FW;
        s[i] = shadeOf(h[i], h[Math.max(0, x - 1) + Math.max(0, y - 1) * FW]);
      }
    return s;
  }

  /** 道の通るマス（地図のマスに、道のセルが一つでもあれば）。 */
  private roads(): Uint8Array {
    const a = new Uint8Array(FW * FH);
    const ground = this.world.ground;
    for (let gy = 0; gy < GRID_H; gy++)
      for (let gx = 0; gx < GRID_W; gx++) {
        if (ground[gx + gy * GRID_W] !== G_ROAD) continue;
        a[Math.floor((gx * CELL) / PX) + Math.floor((gy * CELL) / PX) * FW] = 1;
      }
    return a;
  }
}
