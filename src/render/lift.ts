// 地面の見た目の高さ（world/cliffs.ts の CliffMap.lift）を、描くたびに測り直さないよう、粗いマスごとに測って覚える。
// 描くだけに使う（歩く・当たるは平らなまま）。崖を片付けると高さが変わるので、塊を焼き直す時に覚えた所を捨てる。
import type { CliffMap, CliffWall } from '../world/cliffs';

/** 覚える一枚の広さ（ワールドの単位）と、その中で測る間隔。崖の壁（幅 6）が段々に見えないよう、細かく測る。 */
const TILE = 64, STEP = 2, N = TILE / STEP + 1;
/** 壁の覚え一点あたりの数の個数（CliffWall の d, a, v, nx, ny, hard）。 */
const WS = 6;

export class LiftField {
  private readonly tiles = new Map<number, Float32Array>();
  /** 壁（CliffWall の d, a, v, nx, ny, hard を並べる）。描く網を作る時だけ使うので、別に覚える。 */
  private readonly walls = new Map<number, Float32Array>();
  /** 一枚ごとの、覚えた点のいちばん高い所（at は点の間を直線でつなぐので、一枚の中の at はこれを超えない）。 */
  private readonly tops = new Map<number, number>();
  private readonly cols: number;

  constructor(private readonly map: CliffMap, readonly w: number, readonly h: number) {
    this.cols = Math.ceil(w / TILE) + 1;
  }

  /** (x, y) の地面の高さ（覚えた点の間は直線でつなぐ）。 */
  at(x: number, y: number): number {
    if (x < 0) x = 0; else if (x > this.w) x = this.w;
    if (y < 0) y = 0; else if (y > this.h) y = this.h;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const t = this.tile(tx, ty);
    const fx = (x - tx * TILE) / STEP, fy = (y - ty * TILE) / STEP;
    let i = Math.floor(fx), j = Math.floor(fy);
    if (i >= N - 1) i = N - 2;
    if (j >= N - 1) j = N - 2;
    const u = fx - i, v = fy - j, k = i + j * N;
    const a = t[k] + (t[k + 1] - t[k]) * u, b = t[k + N] + (t[k + N + 1] - t[k + N]) * u;
    return a + (b - a) * v;
  }

  /** 矩形 (x0, y0)〜(x1, y1) の中の at のいちばん高い所（一枚ごとの上限をまとめた、それ以上にはならない値）。 */
  maxIn(x0: number, y0: number, x1: number, y1: number): number {
    const tx0 = Math.floor(clampTo(x0, this.w) / TILE), tx1 = Math.floor(clampTo(x1, this.w) / TILE);
    const ty0 = Math.floor(clampTo(y0, this.h) / TILE), ty1 = Math.floor(clampTo(y1, this.h) / TILE);
    let top = -Infinity;
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const key = tx + ty * this.cols;
        let m = this.tops.get(key);
        if (m === undefined) { this.tile(tx, ty); m = this.tops.get(key)!; }
        if (m > top) top = m;
      }
    return top;
  }

  /** 測る間隔の点の上の高さ（x, y は STEP の倍数）。塊の網の頂点に使う。 */
  atGrid(x: number, y: number): number {
    if (x < 0) x = 0; else if (x > this.w) x = this.w;
    if (y < 0) y = 0; else if (y > this.h) y = this.h;
    const tx = Math.min(Math.floor(x / TILE), Math.floor(this.w / TILE)), ty = Math.min(Math.floor(y / TILE), Math.floor(this.h / TILE));
    const t = this.tile(tx, ty);
    const i = Math.round((x - tx * TILE) / STEP), j = Math.round((y - ty * TILE) / STEP);
    return t[Math.min(N - 1, i) + Math.min(N - 1, j) * N];
  }

  /** 測る間隔の点の上の壁（x, y は STEP の倍数）。out に入れて返す。 */
  wallGrid(x: number, y: number, out: CliffWall): CliffWall {
    if (x < 0) x = 0; else if (x > this.w) x = this.w;
    if (y < 0) y = 0; else if (y > this.h) y = this.h;
    const tx = Math.min(Math.floor(x / TILE), Math.floor(this.w / TILE)), ty = Math.min(Math.floor(y / TILE), Math.floor(this.h / TILE));
    const key = tx + ty * this.cols;
    let t = this.walls.get(key);
    if (!t) {
      t = new Float32Array(N * N * WS);
      const m = this.map, x0 = tx * TILE, y0 = ty * TILE, w: CliffWall = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0.5 };
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        m.lift(x0 + i * STEP, y0 + j * STEP, w);
        const o = (i + j * N) * WS;
        t[o] = w.d; t[o + 1] = w.a; t[o + 2] = w.v; t[o + 3] = w.nx; t[o + 4] = w.ny; t[o + 5] = w.hard;
      }
      this.walls.set(key, t);
    }
    const k = Math.min(N - 1, Math.round((x - tx * TILE) / STEP)) + Math.min(N - 1, Math.round((y - ty * TILE) / STEP)) * N;
    const o = k * WS;
    out.d = t[o]; out.a = t[o + 1]; out.v = t[o + 2]; out.nx = t[o + 3]; out.ny = t[o + 4]; out.hard = t[o + 5];
    return out;
  }

  /** 覚えずに測る（網の点を壁の折れ目へ寄せた所の高さ）。 */
  exact(x: number, y: number, wall?: CliffWall): number {
    return this.map.lift(x, y, wall);
  }

  /** 範囲にかかる覚えた所を捨てる（崖を片付けた時）。 */
  forget(x0: number, y0: number, x1: number, y1: number): void {
    for (let ty = Math.floor(y0 / TILE) - 1; ty <= Math.floor(y1 / TILE) + 1; ty++)
      for (let tx = Math.floor(x0 / TILE) - 1; tx <= Math.floor(x1 / TILE) + 1; tx++) { this.tiles.delete(tx + ty * this.cols); this.walls.delete(tx + ty * this.cols); this.tops.delete(tx + ty * this.cols); }
  }

  private tile(tx: number, ty: number): Float32Array {
    const key = tx + ty * this.cols;
    let t = this.tiles.get(key);
    if (t) return t;
    t = new Float32Array(N * N);
    const m = this.map, x0 = tx * TILE, y0 = ty * TILE;
    let top = -Infinity;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = i + j * N;
      t[k] = m.lift(x0 + i * STEP, y0 + j * STEP);
      if (t[k] > top) top = t[k];
    }
    this.tiles.set(key, t);
    this.tops.set(key, top);
    return t;
  }
}

function clampTo(v: number, hi: number): number {
  return v < 0 ? 0 : v > hi ? hi : v;
}
