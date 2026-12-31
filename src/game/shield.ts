import { countDefense } from './kindling';
import type { Game } from './game';
import type { Hero } from './types';
import { guardTurn, heroFacing, retortStep, strokeStep } from './handling';

export function shieldFacing(h: Hero): number {
  const a = h.act;
  if (a && retortStep(a) >= 0) return a.dir;
  if (a && (a.pose === 'rearGuard' || a.pose === 'rearHigh')) {
    return a.dir + guardTurn(strokeStep(a));
  }
  return heroFacing(h);
}

/** 盾の軽減と、ほかの武器でも身に着けられる「盾の衝撃」で正面の角度をそろえる。 */
export function inFront(g: Game, incoming: number): boolean {
  return Math.cos(incoming - shieldFacing(g.hero)) > Math.cos(1.1);
}

export function facesShield(g: Game, dx: number, dy: number): boolean {
  const h = g.hero;
  if (g.family() !== 'sword' || h.act?.kind === 'stagger' || h.act?.kind === 'rise' || h.act?.kind === 'dodge' || !(dx || dy)) return false;
  return inFront(g, Math.atan2(dy, dx));
}

export function blocked(g: Game, angle: number, returned = false): void {
  const h = g.hero;
  // 盾の構え直しはまとめて見せても、受けた打撃と射返した矢の数はそのまま。
  if (g.duel) g.duel.blocks++;
  if (g.horde) countDefense(g, returned ? 'reflected' : 'fronts');
  if (g.gear.weapon?.unique === 'wellchain') g.relics.keeps.dropHook(g);
  if (g.flag('v.retort')) g.buff('retort', 2);
  // 多段攻撃の一発ごとに画面や音が跳ねないよう、盾の戻り始めまでまとめる。
  if (g.buffed('block') && !returned) return;
  g.buff('block', 0.15);
  g.fx({ k: 'shield', x: h.x + Math.cos(angle) * 11, y: h.y + Math.sin(angle) * 11, z: 14, a: angle, n: returned ? 1 : 0 });
}
