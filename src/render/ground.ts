// 地面。地形を 1 単位 1 画素で焼き、256 四方の塊に分けて描く。
import { World, G_GRASS, G_ROAD, G_FOREST, G_WATER, G_GRAVE, G_ASH, G_VILLAGE, G_FORD, G_BRIDGE } from '../world/world';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H } from '../game/constants';
import { hash2, valueNoise } from '../core/rng';

export const CHUNK = 256;

type RGB = [number, number, number];
const PAL: Record<number, RGB[]> = {
  [G_GRASS]: [[74, 82, 58], [80, 88, 62], [68, 76, 54], [88, 92, 66], [62, 70, 50]],
  [G_FOREST]: [[52, 60, 44], [58, 64, 46], [46, 54, 40], [64, 66, 48]],
  [G_ROAD]: [[104, 96, 80], [96, 88, 74], [112, 104, 86], [90, 84, 70]],
  [G_WATER]: [[38, 50, 58], [42, 56, 64], [34, 46, 54]],
  [G_GRAVE]: [[78, 74, 64], [72, 68, 58], [84, 80, 68], [66, 64, 56]],
  [G_ASH]: [[62, 58, 54], [56, 52, 50], [70, 64, 58], [50, 48, 46]],
  [G_VILLAGE]: [[96, 88, 70], [88, 84, 64], [80, 84, 62], [102, 94, 74], [76, 80, 58]],
  [G_FORD]: [[62, 72, 74], [70, 78, 78], [56, 66, 70]],
  [G_BRIDGE]: [[92, 72, 52], [84, 66, 48], [100, 78, 56]],
};

export class Ground {
  readonly chunks: HTMLCanvasElement[] = [];
  readonly cols = Math.ceil(WORLD_W / CHUNK);
  readonly rows = Math.ceil(WORLD_H / CHUNK);

  constructor(world: World) {
    for (let cy = 0; cy < this.rows; cy++)
      for (let cx = 0; cx < this.cols; cx++) this.chunks.push(this.bakeChunk(world, cx, cy));
  }

  private bakeChunk(world: World, cx: number, cy: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = CHUNK;
    c.height = CHUNK;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(CHUNK, CHUNK);
    const d = img.data;
    const seed = world.seed;
    for (let py = 0; py < CHUNK; py++) {
      const y = cy * CHUNK + py;
      for (let px = 0; px < CHUNK; px++) {
        const x = cx * CHUNK + px;
        // 境目をぎざぎざにする。
        const h = hash2(x, y, seed);
        const jx = x + (hash2(x >> 1, y >> 1, seed + 1) - 0.5) * 9;
        const jy = y + (hash2(x >> 1, y >> 1, seed + 2) - 0.5) * 9;
        const gx = Math.min(GRID_W - 1, Math.max(0, Math.floor(jx / CELL)));
        const gy = Math.min(GRID_H - 1, Math.max(0, Math.floor(jy / CELL)));
        const g = world.ground[gx + gy * GRID_W];
        const pal = PAL[g] ?? PAL[G_GRASS];
        const low = valueNoise(x / 37, y / 37, seed + 5);
        let col = pal[Math.floor((h * 0.55 + low * 0.45) * pal.length) % pal.length];
        let r = col[0], gg = col[1], b = col[2];
        const m = 0.86 + valueNoise(x / 140, y / 140, seed + 9) * 0.22;
        r *= m; gg *= m; b *= m;
        if (g === G_WATER || g === G_FORD) {
          // 岸に近いほど明るく、流れの筋。
          const rd = world.riverDist(x, y), w = world.riverWidth(y);
          const edge = Math.max(0, 1 - (w - rd) / 6);
          r += edge * 22; gg += edge * 20; b += edge * 14;
          const streak = Math.sin(y * 0.22 + valueNoise(x / 9, y / 30, seed) * 6);
          if (streak > 0.93) { r += 14; gg += 16; b += 16; }
        }
        if (g === G_BRIDGE && (y % 6 === 0)) { r *= 0.7; gg *= 0.7; b *= 0.7; }
        if (g === G_GRASS || g === G_FOREST || g === G_VILLAGE) {
          if (h > 0.985) { r += 18; gg += 16; b += 6; } // 枯れ草
          else if (h < 0.012) { r *= 0.7; gg *= 0.75; b *= 0.7; }
        }
        if (g === G_GRAVE && h > 0.97) { r += 20; gg += 18; b += 16; } // 骨片
        const i = (px + py * CHUNK) * 4;
        d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
        col = pal[0];
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  /**
   * 描く。toScreen はワールド→画面の 2x3 行列 [a,b,c,d,e,f]（setTransform と同じ並び）。
   */
  draw(ctx: CanvasRenderingContext2D, m: number[], view: { x0: number; y0: number; x1: number; y1: number }): void {
    ctx.imageSmoothingEnabled = false;
    const cx0 = Math.max(0, Math.floor(view.x0 / CHUNK)), cx1 = Math.min(this.cols - 1, Math.floor(view.x1 / CHUNK));
    const cy0 = Math.max(0, Math.floor(view.y0 / CHUNK)), cy1 = Math.min(this.rows - 1, Math.floor(view.y1 / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const ox = cx * CHUNK, oy = cy * CHUNK;
        ctx.setTransform(m[0], m[1], m[2], m[3], m[0] * ox + m[2] * oy + m[4], m[1] * ox + m[3] * oy + m[5]);
        // 継ぎ目が見えないよう、ほんの少し大きく描く。
        ctx.drawImage(this.chunks[cx + cy * this.cols], 0, 0, CHUNK + 0.6, CHUNK + 0.6);
      }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
