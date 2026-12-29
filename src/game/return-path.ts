import { CELL as size } from './constants';
import type { Foe } from './types';
import type { Zone } from '../world/zone';

// 距離を詰めて追う所と、勢いの付いた一撃が届く端を分ける。
// 予告の後で主人公が退いても、主の走りや着地だけを引き戻さない。
export const TETHER = 460, ROOM_EDGE = 560;

/** 踏み切る前に、衝撃の中心に足を置けるか調べる。拠点を襲う者には主の間の制限がない。 */
export function landing(z: Zone, f: Foe, x: number, y: number, r = 8): Point {
  const room = f.rank === 3 && !!f.boss;
  const far = (a: number, b: number) => Math.hypot(a - f.homeX, b - f.homeY);
  const d = far(x, y);
  if (room && d > ROOM_EDGE) {
    x = f.homeX + (x - f.homeX) * ROOM_EDGE / d;
    y = f.homeY + (y - f.homeY) * ROOM_EDGE / d;
  }
  const inside = (a: number, b: number) => !room || far(a, b) <= ROOM_EDGE + 0.01;
  const p = z.near(x, y, r, 240, inside);
  return z.fits(p.x, p.y, r) && inside(p.x, p.y) ? p : { x: f.x, y: f.y };
}

/** 構えた方向と主の間の縁が交わるまで。縁の外から戻る一撃は途中で切らない。 */
export function chargeLength(f: Foe, dir: number, dist: number): number {
  if (!f.boss || f.rank !== 3) return dist;
  const dx = f.x - f.homeX, dy = f.y - f.homeY;
  const along = dx * Math.cos(dir) + dy * Math.sin(dir);
  const margin = Math.max(0, ROOM_EDGE ** 2 - dx * dx - dy * dy);
  return Math.min(dist, Math.sqrt(along * along + margin) - along);
}

/** 自分で踏み込んだ一歩だけを認める。敵や主人公からの押し出しには従来の縁を使う。 */
export function committed(f: Foe): void {
  if (f.boss && f.rank === 3) f.out = Math.hypot(f.x - f.homeX, f.y - f.homeY);
}

// 追っている間の距離地図は主人公の所へ下る。主だけが逆に自分の間へ戻る時、
// 廊下の外側から一度遠回りする道も調べる。閉じた戸や幅の狭い隙間を近道にしない。
const CELL = size, RANGE = 112, SIDE = RANGE * 2 + 1;
const NEXT = [1, -1, SIDE, -SIDE, SIDE + 1, SIDE - 1, -SIDE + 1, -SIDE - 1];
type Point = { x: number; y: number };
type Test = (x: number, y: number) => boolean;

function clear(fits: Test, a: Point, b: Point): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2);
  for (let i = 1; i <= n; i++) if (!fits(a.x + dx * i / n, a.y + dy * i / n)) return false;
  return true;
}

// 主の足幅で二マスの間口も通れるよう、マスの境目をたどる。探索の手間を更新ごとに区切る。
function* search(f: Foe, fits: Test): Generator<void, Point[]> {
  const ox = Math.round(f.homeX / CELL) - RANGE, oy = Math.round(f.homeY / CELL) - RANGE;
  const point = (i: number) => ({ x: (ox + i % SIDE) * CELL, y: (oy + Math.floor(i / SIDE)) * CELL });
  const queue = new Uint16Array(SIDE * SIDE), from = new Int32Array(queue.length).fill(-1);
  const x0 = Math.floor(f.x / CELL) - ox, y0 = Math.floor(f.y / CELL) - oy;
  let front = 0, end = 0;
  for (let y = y0; y <= y0 + 1; y++) for (let x = x0; x <= x0 + 1; x++) {
    if (x <= 0 || x >= SIDE - 1 || y <= 0 || y >= SIDE - 1) continue;
    const k = x + y * SIDE;
    if (clear(fits, f, point(k))) { queue[end++] = k; from[k] = -2; }
  }
  while (front < end) {
    if (front && front % 400 === 0) yield;
    const i = queue[front++], p = point(i);
    if ((p.x - f.homeX) ** 2 + (p.y - f.homeY) ** 2 < 24 * 24) {
      const route: Point[] = [];
      for (let k = i; k >= 0; k = from[k]) route.push(point(k));
      return route;
    }
    if (!((i + 1) % SIDE) || !(i % SIDE) || i < SIDE || i >= SIDE * (SIDE - 1)) continue;
    for (const d of NEXT) {
      const k = i + d;
      if (from[k] !== -1) continue;
      const q = point(k);
      if (!fits(q.x, q.y)) { from[k] = -3; continue; }
      if (!clear(fits, p, q)) continue;
      from[k] = i; queue[end++] = k;
    }
  }
  return [];
}

export interface ReturnPath {
  stamp: number;
  origin: Point;
  search?: Generator<void, Point[]>;
  route?: Point[];
}

/** 次に足を着く先。押されたり扉が動いたりして進めなくなった時だけ引き直す。 */
export function towardRoom(z: Zone, f: Foe, r: number): Point | null {
  const fits = (x: number, y: number) => z.fits(x, y, r);
  // 斜めに短く結ぶ時だけ角にゆとりを残す。毎歩の始点で判定の間がずれても壁をかすめない。
  const roomy = (x: number, y: number) => z.fits(x, y, r + 0.8);
  let run = f.homeward;
  if (run && (run.stamp !== z.navStamp || (!run.route?.length && Math.hypot(f.x - run.origin.x, f.y - run.origin.y) > 6))) {
    f.homeward = run = undefined;
  }
  if (!run) {
    const end = { x: f.homeX, y: f.homeY };
    if (clear(roomy, f, end)) return end;
    f.homeward = run = { stamp: z.navStamp, origin: { x: f.x, y: f.y }, search: search(f, fits) };
  }
  if (run.search) {
    const result = run.search.next();
    if (!result.done) return null;
    run.search = undefined;
    run.route = result.value;
  }
  const path = run.route!;
  if (!path.length) return null;
  while (path.length && Math.hypot(path[path.length - 1].x - f.x, path[path.length - 1].y - f.y) < 0.01) path.pop();
  const n = path.length;
  if (!n || !clear(fits, f, path[n - 1])) { f.homeward = undefined; return null; }
  // 壁をかすめる角は残す。通路の真ん中でマスごとに向きを変えさせない。
  let i = n - 1;
  if (Math.hypot(f.x - path[i].x, f.y - path[i].y) < 10) {
    while (i > 0 && n - i < 7 && clear(roomy, f, path[i - 1])) i--;
  }
  path.length = i + 1;
  return path[i];
}
