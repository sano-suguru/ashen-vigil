import { behindLine } from './calls/common';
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
 * 印のない援軍は主人公の足元も避ける。床に出した印、卵や墓、主の寝床はここに渡さない。 */
export function standApart(g: Game, f: Foe, caller?: Foe): void {
  const answering = !!caller;
  const z = g.zone, r = Math.min(f.r, 7), h = g.hero;
  const room = (x: number, y: number, margin: number) =>
    (!answering || Math.hypot(x - h.x, y - h.y) >= f.r + h.r + 5) && roomInPack(g.foes, f, x, y, margin);
  if (z.fits(f.x, f.y, r) && room(f.x, f.y, answering ? 1 : 4)) return;
  const settle = (x: number, y: number) => {
    f.x = f.homeX = f.tx = x; f.y = f.homeY = f.ty = y;
  };
  // 間仕切りや水の向こうには移さない。詰まった所は通り幅を満たす一番近い候補も控える。
  function settleNear(fine = false) {
    const rays = fine ? 64 : 16, tilt = fine ? 0 : f.heading;
    const start = fine ? 3 : 4, end = fine ? 54 : 36, step = fine ? 1.5 : 4;
    const margin = fine ? 0 : answering ? 4 : 10;
    let spot: { x: number; y: number } | undefined;
    for (let d = start; d <= end; d += step) for (let i = 0; i < rays; i++) {
      const a = tilt + i * (2 * Math.PI / rays), u = Math.cos(a), v = Math.sin(a);
      const x = f.x + u * d, y = f.y + v * d;
      if (!z.fits(x, y, r)) continue;
      if (!z.walks(f.x, f.y, x, y) || (caller?.horde && !behindLine(g, caller, x, y))) continue;
      if (room(x, y, margin)) { settle(x, y); return true; }
      if (margin && !spot && room(x, y, 0)) spot = { x, y };
    }
    if (spot) settle(spot.x, spot.y);
    return !!spot;
  }
  if (settleNear() || !answering) return;
  // 蛇行する岸や寝台の隙間では、16 方位の間にしか足場がない場合がある。
  // 地中からの合図を出す前にだけ細かく探す。四方を囲まれた時も壁越しに飛ばさない。
  settleNear(true);
}
