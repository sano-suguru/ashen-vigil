import type { Game } from './game';
import { heroFacing as shieldFacing } from './handling';
export { shieldFacing };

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
