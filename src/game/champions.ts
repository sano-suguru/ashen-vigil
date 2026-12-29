// 強敵の加護は、周りの兵を崩すか、本人を孤立させれば消える。壁の裏やまだ気付いていない兵は数えない。
import { arrive } from './calls/common';
import type { Game } from './game';
import type { Foe } from './types';
import { regionOf } from './rewards';

export const DRAUGHTS = 3;

/** 盾や膜を通った傷だけを吸う。一連の爪や重なった矢で吸い続けない。
 * 体力が大きく違う相手でも、奪った量と自分の体力の両方から上限を決める。 */
export function drink(g: Game, f: Foe, wound: number): void {
  if (wound <= 0 || f.hp <= 0 || f.hp >= f.max || f.cds.drinking > 0 || !f.traits.includes('drinking')) return;
  const left = f.draughts ?? DRAUGHTS;
  if (left <= 0) return;
  const amount = Math.min(f.max - f.hp, f.max * 0.08, 0.48 * f.max * wound / g.stats.hp, wound * 7);
  f.hp += amount;
  f.draughts = left - 1;
  f.cds.drinking = 2.4;
  g.fx({ k: 'drinkBlood', x: f.x, y: f.y, z: 12 * f.scale, n: amount });
}

export const ESCORT_RANGE = 96;
export function escort(g: Game, f: Foe): Foe | undefined {
  return g.foesNear(f.x, f.y, ESCORT_RANGE).find(q => q !== f && q.hp > 0 && q.state !== 'dead' &&
    q.state !== 'sleep' && q.state !== 'rise' && q.state !== 'stagger' && !q.hidden && q.rank < 3 &&
    Math.hypot(q.x - f.x, q.y - f.y) <= ESCORT_RANGE && g.zone.sees(f.x, f.y, q.x, q.y));
}

// 地中から出る者と頭上から別れて来る者。呼ぶ主と同じ生活圏にいる小規模な組に限る。
function attendants(g: Game, f: Foe): string[] {
  if (f.kind === 'rat' || f.kind === 'dog' || f.kind === 'leech') return [f.kind, f.kind, f.kind];
  if (f.hunt === 'birdwife') return ['kite','kite'];
  switch (regionOf(g.zone.id)) {
    case 'marsh':
      if (f.kind === 'werewolf') return ['dog', 'dog'];
      if (f.kind === 'hanged' || f.kind === 'tree') return ['crow', 'crow', 'crow'];
      return f.kind === 'wraith' ? ['boglight', 'hanged'] : ['leech', 'leech', 'stilt'];
    case 'high': return f.kind === 'coal' || f.kind === 'climber' ? ['beetle','beetle','beetle'] : ['skeleton','archer'];
    case 'city': return f.kind === 'penitent' || f.kind === 'organ' ? ['hand','hand','hand','hand'] : ['hand','hand','wraith'];
    case 'home': return ['zombie','zombie','zombie'];
    default:
      if (f.kind === 'gleaner' || f.kind === 'crow') return ['rat','rat','rat','rat'];
      if (f.kind === 'cart') return ['crow','crow','zombie'];
      return ['archer','pavise','deadknight','banner','skeleton'].includes(f.kind) ? ['skeleton','skeleton'] : ['zombie','zombie','zombie'];
  }
}

/** 体力半分の呼び声。一度だけ。殺し切るか、よろめかせると届かない。 */
export function callForHelp(g: Game, f: Foe): void {
  if (f.cds.called || f.hp <= 0 || f.hp >= f.max * 0.5) return;
  f.cds.called = -1; // 戦闘が長引いても呼び直さない。残り秒を減らすのは正値だけ。
  if (f.state === 'stagger') return;
  f.cds.calling = 0.9;
  g.fx({ k: 'horn', x:f.x, y:f.y });
}

// 呼び声も体の動きと同じ時計。死・撤退・時の停止をすり抜けて増援だけが来ることを防ぐ。
export function answer(g: Game, f: Foe): void {
  if (f.state === 'stagger' || f.state === 'sleep') return;
  const band = attendants(g, f);
  for (let i=0; i<band.length; i++) {
    const a = f.heading + Math.PI*(0.55 + 0.9*i/(band.length-1)), d = g.rng.range(31,64);
    const at = g.zone.near(f.x + Math.cos(a)*d, f.y + Math.sin(a)*d, 5, 43);
    if (g.zone.free(at.x, at.y)) arrive(g, f, band[i], at);
  }
}
