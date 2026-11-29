// 経路探索。住民と騎士は A*、アンデッドは流れ場（Dijkstra）で村へ向かう。
import { CELL, GRID_W, GRID_H } from '../game/constants';
import { World, N_FREE, N_BLOCK, N_BUILDING, N_WALL, N_GATE } from './world';

class Heap {
  private k: number[] = [];
  private p: number[] = [];
  get size(): number {
    return this.k.length;
  }
  push(key: number, pri: number): void {
    const k = this.k, p = this.p;
    k.push(key);
    p.push(pri);
    let i = k.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (p[j] <= p[i]) break;
      [k[i], k[j]] = [k[j], k[i]];
      [p[i], p[j]] = [p[j], p[i]];
      i = j;
    }
  }
  pop(): number {
    const k = this.k, p = this.p;
    const top = k[0];
    const lk = k.pop()!, lp = p.pop()!;
    if (k.length) {
      k[0] = lk;
      p[0] = lp;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < k.length && p[l] < p[m]) m = l;
        if (r < k.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [k[i], k[m]] = [k[m], k[i]];
        [p[i], p[m]] = [p[m], p[i]];
        i = m;
      }
    }
    return top;
  }
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

/** 味方（住民・騎士）が通れるか。門は通れる。 */
export function friendlyPassable(v: number): boolean {
  return v === N_FREE || v === N_GATE;
}

/** 住民が通れるか。木や岩の間はすり抜ける。 */
export function residentPassable(world: World, k: number): boolean {
  const v = world.nav[k];
  return v === N_FREE || v === N_GATE || (v === N_BLOCK && world.propCell[k] >= 0 && world.navOwner[k] < 0);
}

const gScore = new Float32Array(GRID_W * GRID_H);
const came = new Int32Array(GRID_W * GRID_H);
const stamp = new Uint32Array(GRID_W * GRID_H);
let curStamp = 1;

/**
 * A*。始点から終点までの格子番号の列を返す（始点を含まない）。
 * 終点が塞がっていれば、その手前の最も近い通れる格子まで。
 * allowCell: 目的の建物の格子は通れるとみなす（扉に入るため）。
 */
export function findPath(world: World, sx: number, sy: number, tx: number, ty: number, allowOwner = -1, maxNodes = 30000): number[] | null {
  const start = world.cellOf(sx, sy);
  let goal = world.cellOf(tx, ty);
  const ok = (k: number) => residentPassable(world, k) || (allowOwner >= 0 && world.navOwner[k] === allowOwner);
  if (!ok(goal)) {
    // 近くの通れる格子を目的にする。
    let best = -1, bd = 1e9;
    const gx0 = goal % GRID_W, gy0 = (goal / GRID_W) | 0;
    for (let r = 1; r < 6 && best < 0; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const gx = gx0 + dx, gy = gy0 + dy;
          if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) continue;
          const k = gx + gy * GRID_W;
          if (!ok(k)) continue;
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = k; }
        }
    if (best < 0) return null;
    goal = best;
  }
  if (start === goal) return [];
  curStamp++;
  if (curStamp > 4e9) { stamp.fill(0); curStamp = 1; }
  const gx1 = goal % GRID_W, gy1 = (goal / GRID_W) | 0;
  const h = (k: number) => {
    const dx = Math.abs((k % GRID_W) - gx1), dy = Math.abs(((k / GRID_W) | 0) - gy1);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };
  const open = new Heap();
  stamp[start] = curStamp;
  gScore[start] = 0;
  came[start] = -1;
  open.push(start, h(start));
  let nodes = 0;
  while (open.size) {
    const cur = open.pop();
    if (cur === goal) {
      const out: number[] = [];
      let c = cur;
      while (c !== start && c >= 0) {
        out.push(c);
        c = came[c];
      }
      return out.reverse();
    }
    if (++nodes > maxNodes) return null;
    const cx = cur % GRID_W, cy = (cur / GRID_W) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const nk = nx + ny * GRID_W;
      if (!ok(nk)) continue;
      // 斜めは角を切らない。
      if (d >= 4 && (!ok(cx + DX[d] + cy * GRID_W) || !ok(cx + (cy + DY[d]) * GRID_W))) continue;
      const g = gScore[cur] + DC[d];
      if (stamp[nk] === curStamp && g >= gScore[nk]) continue;
      stamp[nk] = curStamp;
      gScore[nk] = g;
      came[nk] = cur;
      open.push(nk, g + h(nk) * 1.001);
    }
  }
  return null;
}

export function cellCenter(k: number): { x: number; y: number } {
  return { x: (k % GRID_W) * CELL + CELL / 2, y: ((k / GRID_W) | 0) * CELL + CELL / 2 };
}

/**
 * アンデッドの流れ場。集落の標的（住民のいる建物の扉、聖堂）からの距離。
 * 柵や門は壊せば通れるので、高い費用で通れるものとして扱う。
 * 世界全体ではなく、集落の周り（窓）だけを計算する。窓の外では -1 を返すので、呼ぶ側は集落へまっすぐ向かう。
 */
export class FlowField {
  /** 窓の左上の格子と大きさ。 */
  gx0 = 0;
  gy0 = 0;
  w = 0;
  h = 0;
  cost = new Float32Array(0);

  /** 窓（中心 cx, cy・半径 half）を決めて計算する。 */
  compute(world: World, cx: number, cy: number, half: number, targets: { x: number; y: number }[], wallCost: (owner: number) => number): void {
    const gx0 = Math.max(1, Math.floor((cx - half) / CELL)), gy0 = Math.max(1, Math.floor((cy - half) / CELL));
    const gx1 = Math.min(GRID_W - 2, Math.ceil((cx + half) / CELL)), gy1 = Math.min(GRID_H - 2, Math.ceil((cy + half) / CELL));
    const w = gx1 - gx0 + 1, h = gy1 - gy0 + 1;
    if (this.cost.length !== w * h) this.cost = new Float32Array(w * h);
    this.gx0 = gx0; this.gy0 = gy0; this.w = w; this.h = h;
    const cost = this.cost;
    cost.fill(1e9);
    const open = new Heap();
    for (const t of targets) {
      const tx = Math.floor(t.x / CELL) - gx0, ty = Math.floor(t.y / CELL) - gy0;
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const k = tx + ty * w;
      cost[k] = 0;
      open.push(k, 0);
    }
    const nav = world.nav;
    while (open.size) {
      const cur = open.pop();
      const c0 = cost[cur];
      const lx = cur % w, ly = (cur / w) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = lx + DX[d], ny = ly + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nk = nx + ny * w;
        const wk = nx + gx0 + (ny + gy0) * GRID_W;
        const v = nav[wk];
        if (v === N_BLOCK || v === N_BUILDING) continue;
        let step = DC[d];
        if (v === N_WALL || v === N_GATE) step += wallCost(world.navOwner[wk]);
        const nc = c0 + step;
        if (nc < cost[nk]) {
          cost[nk] = nc;
          open.push(nk, nc);
        }
      }
    }
  }

  /** その地点の距離（窓の外・届かない所は 1e9）。 */
  costAt(world: World, x: number, y: number): number {
    const k = world.cellOf(x, y);
    const lx = (k % GRID_W) - this.gx0, ly = ((k / GRID_W) | 0) - this.gy0;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return 1e9;
    return this.cost[lx + ly * this.w];
  }

  /** 次に向かう隣の格子（世界の格子番号）。窓の外や行き止まりは -1。 */
  next(world: World, x: number, y: number): number {
    const k = world.cellOf(x, y);
    const lx = (k % GRID_W) - this.gx0, ly = ((k / GRID_W) | 0) - this.gy0;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return -1;
    let best = -1, bc = this.cost[lx + ly * this.w];
    if (bc >= 1e9) return -1;
    for (let d = 0; d < 8; d++) {
      const nx = lx + DX[d], ny = ly + DY[d];
      if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
      const c = this.cost[nx + ny * this.w] + (d >= 4 ? 0.01 : 0);
      if (c < bc) { bc = c; best = nx + this.gx0 + (ny + this.gy0) * GRID_W; }
    }
    return best;
  }
}

export { N_FREE, N_BLOCK, N_BUILDING, N_WALL, N_GATE };
