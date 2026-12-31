// 目指す所からの遠さの地図。敵はこれを下って歩く。一度に全部は計算せず、更新ごとに決まった数のマスだけ進める
// （区切りは時間ではなく仕事の量：設計書「技術」）。
import { GRID_W as GRID_W_, GRID_H as GRID_H_, CELL as CELL_ } from './constants';
import { FREE as FREE_, WALLED as WALLED_, GATED as GATED_, type Zone } from '../world/zone';

const GRID_W = GRID_W_, GRID_H = GRID_H_, CELL = CELL_, FREE = FREE_, WALLED = WALLED_, GATED = GATED_;
const FAR = 65535, BUCKETS = 128;
/** 1 マスしかない隙間は、体が真ん中に揃わないと通れない。よほど遠回りでなければ避ける（BUCKETS を超えない手間にする）。 */
const PINCH = 60;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

const DELTA = DX.map((x,i) => x+DY[i]*GRID_W);

export class Flow {
  /** いま読める地図と、作りかけの地図。 */
  private cur = new Uint16Array(GRID_W * GRID_H).fill(FAR);
  private next = new Uint16Array(GRID_W * GRID_H).fill(FAR);
  private readonly buckets: number[][] = Array.from({ length: BUCKETS }, () => []);
  private at = 0;
  private left = 0;
  busy = false;
  ready = false;
  /** 作り始めてから、誰かが道を尋ねたか。誰も尋ねない間は、作り直さずに済ませる。 */
  asked = false;
  /** 作り始めた時の目的地と、塞がりの印。 */
  gx = -1;
  gy = -1;
  stamp = -1;

  /** walls：置いた壁を、壊して通る道として数える。max：これより遠くは測らない（歩く手間）。 */
  constructor(private readonly walls: boolean, private readonly max: number) {}

  reset(): void { this.busy = this.ready = false; this.gx = -1; for (const b of this.buckets) b.length = 0; }

  begin(z: Zone, x: number, y: number): void {
    this.gx = Math.floor(x / CELL); this.gy = Math.floor(y / CELL); this.stamp = z.navStamp;
    this.next.fill(FAR);
    for (const b of this.buckets) b.length = 0;
    const k = this.gx + this.gy * GRID_W;
    this.next[k] = 0; this.buckets[0].push(k); this.at = 0; this.left = 1; this.busy = true; this.asked = false;
  }

  step(z: Zone, cells: number): void {
    if (!this.busy) return;
    const { next, buckets, max, walls } = this, nav = z.nav;
    let n = cells, at = this.at, left = this.left;
    while (left > 0 && n > 0) {
      const b = buckets[at % BUCKETS];
      if (!b.length) { at++; continue; }
      const k = b.pop()!; left--; n--;
      const d = next[k];
      if (d !== at || d > max) continue;
      const x = k % GRID_W, y = (k / GRID_W) | 0;
      if (x < 1 || y < 1 || x > GRID_W - 2 || y > GRID_H - 2) continue;
      // 平地の歩数でも近道にならない方角をまとめて省く。上位から DX・DY の順で調べる。
      // 同じ手間のマスを積む順を変えると、更新の切れ目で敵の辿る道まで変わってしまう。
      const east = k + 1, west = k - 1, north = k - GRID_W, south = k + GRID_W;
      const straight = d + 5, diagonal = d + 7;
      let open =
        (Number(next[east] > straight) << 31) |
        (Number(next[west] > straight) << 30) |
        (Number(next[south] > straight) << 29) |
        (Number(next[north] > straight) << 28) |
        (Number(next[south + 1] > diagonal) << 27) |
        (Number(next[north + 1] > diagonal) << 26) |
        (Number(next[south - 1] > diagonal) << 25) |
        (Number(next[north - 1] > diagonal) << 24);
      while (open) {
        const i = Math.clz32(open);
        open ^= 0x80000000 >>> i;
        const j = k + DELTA[i];
        let cost = i < 4 ? straight : diagonal;
        const v = nav[j];
        if (v !== FREE) {
          if (!walls || (v !== WALLED && v !== GATED)) continue;
          cost += v === GATED ? 34 : 46;
        } else if (i >= 4 && (nav[k + DX[i]] !== FREE || nav[k + DY[i] * GRID_W] !== FREE)) continue;
        // 塞がりの脇は遠回りに数え、壁を擦らずに歩かせる。
        if (nav[j + 1] !== FREE || nav[j - 1] !== FREE || nav[j + GRID_W] !== FREE || nav[j - GRID_W] !== FREE) cost += 5;
        if (i < 4 && v === FREE) {
          const o = i < 2 ? GRID_W : 1;
          if ((nav[k + o] !== FREE || nav[j + o] !== FREE) && (nav[k - o] !== FREE || nav[j - o] !== FREE)) cost += PINCH;
        }
        if (cost < next[j]) { next[j] = cost; buckets[cost % BUCKETS].push(j); left++; }
      }
    }
    this.at = at; this.left = left;
    if (this.left <= 0) { this.next = this.cur; this.cur = next; this.busy = false; this.ready = true; }
  }

  /** (x, y) に届くまでだけ測る。届けば true（そこから下る道は揃う。それより遠い所は未定）。 */
  until(z: Zone, x: number, y: number): boolean {
    const k = Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W, map = this.next;
    while (this.busy && map[k] > this.at) this.step(z, 3000);
    if (this.busy) { this.next = this.cur; this.cur = map; this.busy = false; this.ready = true; }
    return map[k] !== FAR;
  }

  /** (x, y) の遠さ。地図の外は FAR。 */
  dist(x: number, y: number): number { return this.cur[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W] ?? FAR; }

  /** 下る向き。行き止まりなら null。 */
  dir(x: number, y: number): number | null {
    this.asked = true;
    if (!this.ready) return null;
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    if (gx < 2 || gy < 2 || gx > GRID_W - 3 || gy > GRID_H - 3) return null;
    const cur = this.cur, k = gx + gy * GRID_W;
    let best = cur[k], bi = -1;
    for (let i = 0; i < 8; i++) {
      const j = k + DX[i] + DY[i] * GRID_W; let v = cur[j];
      if (i < 4 && v < best) { const o = i < 2 ? GRID_W : 1; if ((cur[k + o] === FAR || cur[j + o] === FAR) && (cur[k - o] === FAR || cur[j - o] === FAR)) v += PINCH; }
      if (v < best && (i < 4 || (cur[k + DX[i]] !== FAR && cur[k + DY[i] * GRID_W] !== FAR))) { best = v; bi = i; }
    }
    if (bi < 0) return best === FAR ? null : 0;
    // 一つ先まで見て、向きをなめらかにする。塞がりの脇では、角を切って引っかからないよう隣のマスの真ん中へ向かう。
    let nx = gx + DX[bi], ny = gy + DY[bi], open = true;
    for (let i = 0; i < 8; i++) if (cur[k + DX[i] + DY[i] * GRID_W] === FAR || cur[nx + DX[i] + (ny + DY[i]) * GRID_W] === FAR) { open = false; break; }
    for (let s = 0; open && s < 2; s++) {
      const q = nx + ny * GRID_W; let b2 = cur[q], j = -1;
      for (let i = 0; i < 8; i++) { const v = cur[q + DX[i] + DY[i] * GRID_W]; if (v < b2 && (i < 4 || (cur[q + DX[i]] !== FAR && cur[q + DY[i] * GRID_W] !== FAR))) { b2 = v; j = i; } }
      if (j < 0 || Math.abs(DX[j] - DX[bi]) + Math.abs(DY[j] - DY[bi]) > 1) break;
      nx += DX[j]; ny += DY[j];
    }
    return Math.atan2(ny * CELL + CELL / 2 - y, nx * CELL + CELL / 2 - x);
  }
}
