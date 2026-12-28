import type { Game } from './game';

// 一振りで囲みを抜けた時の取り分は大きく。攻撃を受け続けながら吸い直すことはできない。
// 最大体力が変わるので、吸った量は割合で覚える。器を空にしても武器ごと替えても同じ。
const CAP = 0.16;
const PER_SECOND = 0.08;
const PAUSE = 4 * 60;

/** tick は吸った分が戻り始める時刻。傷を負っても、今すぐ吸える分は残る。 */
export function available(g: Game): number {
  const p = g.hero.drained;
  if (!p) return CAP;
  const elapsed = Math.max(0, g.tick - p.tick) / 60;
  return CAP - Math.max(0, p.used - elapsed * PER_SECOND);
}

export function hasDrain(g: Game): boolean {
  return g.stats.leech > 0 || !!g.flag('v.bite') || g.skillBar.some(q => q?.id === 'bones');
}

export function drainLevel(g: Game): number {
  return hasDrain(g) ? Math.round(available(g) / CAP * 16) : -1;
}

export function wounded(g: Game): void {
  g.hero.drained = { tick: g.tick + PAUSE, used: CAP - available(g) };
}

export function drawLife(g: Game, amount: number): void {
  const h = g.hero, hp = g.stats.hp;
  if (h.dead > 0 || h.hp <= 0 || h.hp >= hp || amount <= 0) return;
  const left = available(g), n = Math.min(hp - h.hp, hp * left, amount);
  if (n <= 0) return;
  h.drained = { tick: Math.max(g.tick, h.drained?.tick ?? 0), used: Math.min(CAP, CAP - left + n / hp) };
  g.heal(n, true);
}
