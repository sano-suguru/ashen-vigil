// 区画の高さ・湿り気・土地の種類。高さから水と崖と土地の種類が決まる（設計書「生成の決まり」）。
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, CELL, GRID_W, GRID_H } from '../game/constants';

const WORLD_W = WORLD_W_, WORLD_H = WORLD_H_;
export const B_FARM = 0, B_FOREST = 1, B_SWAMP = 2, B_ASH = 3, B_HIGH = 4, B_BATTLE = 5;
export type Biome = 0 | 1 | 2 | 3 | 4 | 5;

/** 高さと湿り気を持つ粗いマスの大きさ。 */
export const TCELL = 16;
export const TW = WORLD_W_ / TCELL;
export const TH = WORLD_H_ / TCELL;

export class Terrain {
  readonly h = new Float32Array(TW * TH);
  readonly m = new Float32Array(TW * TH);
  readonly biome = new Uint8Array(GRID_W * GRID_H);
  /** 崖の立つ等高線の高さ。 */
  cliffLevels: number[] = [];

  constructor(readonly seed: number) {}

  fill(f: (x: number, y: number) => number): void {
    for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) this.h[tx + ty * TW] = f((tx + 0.5) * TCELL, (ty + 0.5) * TCELL);
  }

  hAt(x: number, y: number): number { return this.sample(this.h, x, y); }
  mAt(x: number, y: number): number { return this.sample(this.m, x, y); }

  private sample(a: Float32Array, x: number, y: number): number {
    const fx = Math.max(0, Math.min(TW - 1.001, x / TCELL - 0.5)), fy = Math.max(0, Math.min(TH - 1.001, y / TCELL - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const i = x0 + y0 * TW;
    const a0 = a[i] + (a[i + 1] - a[i]) * tx, a1 = a[i + TW] + (a[i + TW + 1] - a[i + TW]) * tx;
    return a0 + (a1 - a0) * ty;
  }

  biomeAt(x: number, y: number): Biome {
    const gx = Math.max(0, Math.min(GRID_W - 1, Math.floor(x / CELL))), gy = Math.max(0, Math.min(GRID_H - 1, Math.floor(y / CELL)));
    return this.biome[gx + gy * GRID_W] as Biome;
  }

  /** 水の抜ける辺を開ける：その辺へ向けてゆるく傾け、帯を低くする。川はここから区画の外へ出る。 */
  openOutlet(edge: 0 | 1 | 2 | 3, a0: number, a1: number): void {
    const across = edge === 0 || edge === 2 ? WORLD_H : WORLD_W, fade = (a1 - a0) * 0.25;
    for (let ty = 0; ty < TH; ty++)
      for (let tx = 0; tx < TW; tx++) {
        const x = tx * TCELL + TCELL / 2, y = ty * TCELL + TCELL / 2;
        const a = edge === 0 || edge === 2 ? x : y;
        const d = edge === 0 ? y : edge === 1 ? WORLD_W - x : edge === 2 ? WORLD_H - y : x;
        const t = d / across, inBand = Math.max(0, Math.min(1, (a - a0) / fade, (a1 - a) / fade));
        const band = inBand * inBand * (3 - 2 * inBand), near = Math.max(0, 1 - d / (across * 0.18));
        this.h[tx + ty * TW] += 0.14 * t - band * near * near * 0.09;
      }
  }
}

/** a を入れ替えて、小さい方から k 番目（0 から）の値を返す（並べた時の a[k]）。 */
export function selectKth(a: Float64Array, k: number): number {
  let lo = 0, hi = a.length - 1;
  while (hi > lo) {
    const mid = (lo + hi) >> 1, x = a[lo], y = a[mid], z = a[hi];
    const pivot = x < y ? (y < z ? y : x < z ? z : x) : x < z ? x : y < z ? z : y;
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < pivot) i++;
      while (a[j] > pivot) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else return a[k];
  }
  return a[k];
}
