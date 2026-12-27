// 聖堂の灯から仕掛けへ分ける火。敵の攻撃で削れる本体と混同しない。
// 罠を並べても備蓄は増えない。手入れ・寄付・回収といった操作もいらない。
import type { Game } from './game';
import type { Foe, Hit, Structure } from './types';

export const FIRE_MAX = 48;
export const COST = { spikes: 1, firepot: 3, ballista: 2, tower: 1, holylamp: 1 } as const;
type Support = keyof typeof COST;
export const armed = (b: Structure) => b.hp > 0 && b.kind in COST;

export function spend(g: Game, id: Support): boolean {
  const q = g.horde;
  if (!q || q.lull > 0) return true;
  if (q.fire < COST[id]) {
    if (!q.warned) { q.warned = true; g.note('守り火が消えかけている。敵に攻撃を当てると戻る。', 'warn'); }
    return false;
  }
  q.fire -= COST[id];
  return true;
}

/** 一息のうちに何本の矢や何人を巻き込んでも、戻るのは一度。火の持続・報復・同じ仕掛けからは戻さない。 */
export function rekindle(g: Game, f: Foe, hit: Hit) {
  const q = g.horde;
  if (!q || !f.horde || q.lull > 0 || g.hero.dead > 0 || hit.quiet || hit.hazard || !(hit.basic || hit.skill)) return;
  f.cds.spotted = 2.6;
  if (q.t < q.nextFire) return;
  q.fire = Math.min(FIRE_MAX, q.fire + 10);
  q.nextFire = q.t + 0.38;
}
