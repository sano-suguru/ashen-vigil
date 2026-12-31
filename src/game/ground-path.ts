// 地面を伝わる攻撃に、射線とは違う柵と石塀の止まり方を使う。
import type { Game } from './game';
import { WALLED } from '../world/zone';
import { hypot } from '../core/math';

export function solid(g: Game, x: number, y: number): boolean {
  const z = g.zone;
  return z.blocksShot(x, y) || z.nav[z.cellOf(x, y)] === WALLED;
}

/** 両脇へ伸びる途中に壁があれば、抜けた先が空いていても手前に留まる。 */
export function freeFraction(g: Game, x: number, y: number, dx: number, dy: number, dry = false): number {
  const n = Math.ceil(hypot(dx, dy) / 4);
  for (let i = 1; i <= n; i++) {
    const u = x + dx * i / n, v = y + dy * i / n;
    // 足元に残した火は橋や浅瀬には載るが、深い水の向こうへは渡らない。
    if (dry ? !g.zone.pass(u,v) : solid(g,u,v)) return (i - 1) / n;
  }
  return 1;
}

/** 溝を掘る際は、当たる点の間も調べる。キャラクターが撃てる高さの柵でも亀裂は止まる。 */
export function runOn(g: Game, x: number, y: number, a: number, reach: number): number {
  const u = Math.cos(a), v = Math.sin(a);
  let prev = 0;
  for (let d = 3; d < reach + 3; d += 3) {
    const l = Math.min(d, reach);
    if (solid(g, x + u * l, y + v * l)) break;
    prev = l;
  }
  return prev;
}

/** 手から先までの線分を調べる判定で、壁に当たる位置を絞る。 */
export function beforeCover(open: (x: number, y: number) => boolean, x: number, y: number, a: number, r: number): number {
  const c = Math.cos(a), s = Math.sin(a);
  if (open(x + c * r, y + s * r)) return r;
  let lo = 0, hi = r;
  for (let i = 0; i < 9; i++) {
    const d = (lo + hi) / 2;
    if (open(x + c * d, y + s * d)) lo = d;
    else hi = d;
  }
  return lo;
}
