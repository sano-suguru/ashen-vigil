import type { Game } from './game';
import { WHIRL_STEP } from './handling';
import type { Hero } from './types';

/** 盾を払う瞬間も含め、見えている向きと同じ角度を使う。 */
export function shieldFacing(h: Hero): number {
  const a = h.act;
  if (!a) return h.heading;
  if (a.kind === 'stagger') return a.dir + Math.PI;
  return a.pose === 'spin' && a.fired ? a.dir + Math.min(Math.max(3,a.step+1), Math.max(0, a.t - a.hitAt) / WHIRL_STEP) * 2 * Math.PI : a.dir;
}

export function facesShield(g: Game, dx: number, dy: number): boolean {
  const h = g.hero;
  if (g.family() !== 'sword' || h.act?.kind === 'stagger' || h.act?.kind === 'rise' || h.act?.kind === 'dodge' || !(dx || dy)) return false;
  return Math.cos(Math.atan2(dy, dx) - shieldFacing(h)) > Math.cos(1.1);
}

export function blocked(g: Game, angle: number, returned = false): void {
  const h = g.hero;
  if (g.flag('v.retort')) g.buff('retort', 2);
  // 多段攻撃の一発ごとに画面や音が跳ねないよう、盾の戻り始めまでまとめる。
  if (g.buffed('block') && !returned) return;
  g.buff('block', 0.15);
  g.fx({ k: 'shield', x: h.x + Math.cos(angle) * 11, y: h.y + Math.sin(angle) * 11, z: 14, a: angle, n: returned ? 1 : 0 });
}
