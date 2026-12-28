import type { Zone } from '../world/zone';
import type { Game } from './game';
import type { Foe } from './types';

export function roomInPack(foes: readonly Foe[], f: Foe, x: number, y: number, margin = 4): boolean {
  for (const other of foes) {
    const dx = x - other.x, dy = y - other.y, gap = f.r + other.r + margin;
    if (dx * dx + dy * dy < gap * gap && other !== f && other.state !== 'dead' && !other.hidden) return false;
  }
  return true;
}

/** 体が収まらなければ、立てる幅を確保する。元の足元が通れる時は段差の向こうに出さない。
 * 出現の予兆の中で動かせるよう、一マスより短い距離から探す。 */
export function footing(z: Zone, x: number, y: number, radius: number, hero: { x: number; y: number }, sight: number) {
  if (!z.free(x, y)) {
    // 崖や地図の外へはみ出した候補には、もとの足場自体がない。
    // 遠くで待つ相手を主人公の目の前に湧かせない。足場が一か所しかない時は出現そのものを優先する。
    if (Math.hypot(hero.x - x, hero.y - y) >= sight) {
      const outside = z.near(x, y, radius, 560, (u, v) => Math.hypot(hero.x - u, hero.y - v) >= sight);
      if (outside.x !== x || outside.y !== y) return outside;
    }
    return z.near(x, y, radius, 560);
  }
  for (const d of [1, 2, 3, 4, 6, 8, 12, 16, 24, 32]) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, u = Math.cos(a), v = Math.sin(a);
      const xx = x + u * d, yy = y + v * d;
      if (!z.fits(xx, yy, radius)) continue;
      let clear = true;
      for (let t = 2; t < d; t += 2) if (!z.free(x + u * t, y + v * t)) { clear = false; break; }
      if (clear) return { x: xx, y: yy };
    }
  }
  return { x, y };
}

/** 隣り合う二つの群れが同じ場所に寄せられた時、大きい敵の足元に小さい敵を隠さない。
 * 戦闘中の呼び出しや主は、地上に出した印や寝床の位置を動かさない。 */
export function standApart(g: Game, f: Foe): void {
  const z = g.zone, r = Math.min(f.r, 7);
  if (z.fits(f.x, f.y, r) && roomInPack(g.foes, f, f.x, f.y)) return;
  const settle = (x: number, y: number) => {
    f.x = f.homeX = f.tx = x; f.y = f.homeY = f.ty = y;
  };
  // 間仕切りや水の向こうには移さない。詰まった所は通り幅を満たす一番近い候補も控える。
  let spot: { x: number; y: number } | undefined;
  for (let d = 4; d <= 36; d += 4) {
    for (let i = 0; i < 16; i++) {
      const a = f.heading + i * (Math.PI / 8), u = Math.cos(a), v = Math.sin(a);
      const x = f.x + u*d, y = f.y + v*d;
      if (!z.fits(x, y, r)) continue;
      let across = false;
      for (let j = 4; j < d; j += 4) if (!z.free(f.x + u*j, f.y + v*j)) { across = true; break; }
      if (across) continue;
      if (!spot && roomInPack(g.foes, f, x, y, 0)) spot = { x, y };
      if (roomInPack(g.foes, f, x, y, 10)) { settle(x, y); return; }
    }
  }
  if (spot) settle(spot.x, spot.y);
}
