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
  const next = follow(run, f, fits, roomy);
  if (next === false) { f.homeward = undefined; return null; }
  return next;
}

// false なら道の終点か、押されて最初の角へ戻れない。null は探索中か、通れる道がない。
function follow(run: ReturnPath, f: Foe, fits: Test, roomy: Test): Point | null | false {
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
  if (!n || !clear(fits, f, path[n - 1])) return false;
  // 壁をかすめる角は残す。通路の真ん中でマスごとに向きを変えさせない。
  let i = n - 1;
  if (Math.hypot(f.x - path[i].x, f.y - path[i].y) < 10) {
    while (i > 0 && n - i < 7 && clear(roomy, f, path[i - 1])) i--;
  }
  path.length = i + 1;
  return path[i];
}

// 歩く巨体は人の通る距離地図を下れず、目的地自体に入れない場合もある。
// 半マス単位で曲がり角を調べ、見通せる足場までの道を取る。主の帰り道より細い刻みが
// 必要なのは、船底や炉が五マスの橋の中央しか通れない一方、岩の間は斜めに抜けるため。
function* crossingPath(z: Zone, from: Point, end: Point, fits: Test, offset: number, reach: number): Generator<void, Point[]> {
  // 広い場所は一マスずつ。通れる橋の中心は足幅の違いで半マスずれる。
  // 岩間や斜めの浅瀬で曲がり切れない時だけ、足の置き場を細かく探す。
  const path = yield* corners(z, from, end, fits, CELL, offset, reach);
  // 岩二つの隙間を見落とし、山を丸ごと一周する道を選ぶことがある。
  if (path.length && path.length * CELL < 2 * Math.hypot(from.x - end.x, from.y - end.y) + 96) return path;
  const shorter = yield* corners(z, from, end, fits, CELL / 2, 0, reach, path.length ? 1800 : 12800);
  return shorter.length && (!path.length || shorter.length < path.length * 2) ? shorter : path;
}

function* corners(z: Zone, from: Point, end: Point, fits: Test, unit: number, offset: number, reach: number, limit = 12800): Generator<void, Point[]> {
  // 艀を回り込んで岸の反対側へ出るまで、通過点は追跡限界の内側。添字は16ビットに収める。
  const coarse = unit === CELL, span = coarse ? 158 : 252;
  const ox = (Math.round((end.x + from.x) / (2 * unit)) - span / 2) * unit + offset;
  const oy = (Math.round((end.y + from.y) / (2 * unit)) - span / 2) * unit + offset;
  const point = (i: number) => ({ x: ox + i % span * unit, y: oy + Math.floor(i / span) * unit });

  // 近くの角から先に調べる。最短距離の保証は要らない。狭い場所で同じ点を何度も列に入れない。
  const previous = new Int32Array(span * span);
  const next = new Uint16Array(previous.length);
  const cost = new Uint16Array(previous.length);
  const front = new Uint16Array(2048);
  let head = front.length;
  const add = (i: number, p: Point, prev: number, distance: number) => {
    const dx = Math.abs(p.x-end.x), dy = Math.abs(p.y-end.y);
    const score = Math.min(front.length-1, Math.floor((dx+dy) * 0.25 + Math.max(dx,dy) * 0.51) + distance);
    previous[i] = prev; cost[i] = distance;
    next[i] = front[score]; front[score] = i;
    head = Math.min(head, score);
  };
  const x0 = Math.floor((from.x - ox) / unit), y0 = Math.floor((from.y - oy) / unit);
  for (let y = y0; y <= y0+1; y++) for (let x = x0; x <= x0+1; x++) {
    const k = y*span + x, p = point(k);
    if (clear(fits, from, p)) add(k, p, -1, 0);
  }
  const directions = [1,-1,span,-span,span+1,span-1,1-span,-1-span];
  for (let checked = 0; checked < limit; checked++) {
    while (head < front.length && !front[head]) head++;
    if (head === front.length) break;
    if (checked && checked % (coarse ? 128 : 160) === 0) yield;
    const i = front[head], p = point(i);
    front[head] = next[i];
    const dist = (p.x - end.x) ** 2 + (p.y - end.y) ** 2;
    if (dist > 695 ** 2) continue;
    if (dist <= reach * reach && z.sees(p.x, p.y, end.x, end.y)) {
      const route: Point[] = [];
      for (let j = i; j > 0; j = previous[j]) route.push(point(j));
      return route;
    }
    for (let n = 0; n < directions.length; n++) {
      const j = i + directions[n];
      if (previous[j] || j <= span || j >= previous.length - span || j % span === 0 || j % span === span-1) continue;
      const q = point(j);
      if (!fits(q.x, q.y)) { previous[j] = -2; continue; }
      if (coarse ? !clear(fits, p, q) : !fits((p.x+q.x)/2, (p.y+q.y)/2)) continue;
      add(j, q, i, cost[i] + (n < 4 ? 3 : 4) * (coarse ? 2 : 1));
    }
  }
  return [];
}

export interface Crossing extends ReturnPath {
  target: Point;
}

/** 主人公の追跡中だけ、体の幅で渡れる道を引き直す。人用の距離地図を下れない船底もこちらを使う。
 * 探している間だけ立ち止まる。通れない細道に逃げた相手には、近い岸からの攻撃を残す。 */
export function across(z: Zone, f: Foe, target: Point, fits: Test, roomy: Test, offset: number, reach: number): Point | false | null {
  let run = f.crossing;
  if (run) {
    // 相手が走るたびに探索中の道を捨てると、壁裏を小走りするだけで巨体が止まり続ける。
    // 一度選んだ角に向けて歩を進めてから、相手がその先を離れた時に引き直す。
    const walked = Math.hypot(f.x - run.origin.x, f.y - run.origin.y);
    const drift = Math.hypot(target.x - run.target.x, target.y - run.target.y);
    const lost = run.search ? walked > 6 : run.route?.length ? walked > 88 && drift > 128 : walked > 80 || drift > 64;
    if (lost || run.stamp !== z.navStamp) f.crossing = run = undefined;
  }
  if (!run) {
    const end = { x: target.x, y: target.y };
    const origin = { x: f.x, y: f.y };
    f.crossing = run = { stamp: z.navStamp, origin, target: end, search: crossingPath(z, origin, end, fits, offset, reach) };
    f.detour = undefined;
  }
  const next = follow(run, f, fits, roomy);
  if (next === false) f.crossing = undefined;
  if (next) return next;
  return run.search ? null : false;
}
