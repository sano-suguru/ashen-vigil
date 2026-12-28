import type { Game } from './game';
import type { Item } from './types';
import { familyOf } from './gear';
import { afford } from './base';
import { BUILDS } from './builds';

export type Lesson = 'move' | 'attack' | 'dodge' | 'skill' | 'shield' | 'flask' | 'traits'
  | 'gear' | 'detail' | 'map' | 'points' | 'skills' | 'build' | 'recall';
export interface Prompt { id: Lesson; item?: Item }

/** 操作して覚えたことと時間をかけて読んだことは、同じ記録に残す。 */
export function taught(g: Game, id: Lesson): void {
  g.flags['hint:' + id] ??= 1;
}

export function practiced(g: Game): void {
  const h = g.hero, k = h.act?.kind;
  if (h.moving) taught(g, 'move');
  if (k === 'attack' || k === 'dodge' || k === 'skill') taught(g, k);
  if (k === 'drink') taught(g, 'flask');
  if (g.recall > 0) taught(g, 'recall');
}

/** 今できることを一つだけ。離れた相手を追う敵や、待ち伏せの正体を教えない。 */
export function promptFor(g: Game): Prompt | undefined {
  if (g.horde || g.boss || g.hero.dead > 0) return;
  const f = g.flags, h = g.hero;
  const needs = (id: Lesson) => !f['hint:' + id];
  if (needs('flask') && h.hp < g.stats.hp * 0.5 && h.flasks > 0) return { id: 'flask' };
  // のけぞりや起き上がりで戦いが終わったと見なすと、敵の構えと袋の案内が交互に出る。
  let danger = false, traits = false;
  for (const q of g.foes) {
    if (q.hidden || q.hp <= 0 || q.state === 'sleep' || q.state === 'dead') continue;
    const dx = q.x - h.x, dy = q.y - h.y, d = dx * dx + dy * dy;
    if (d > 420 ** 2) continue;
    danger = true;
    if (q.traits.length && d < 235 ** 2) { traits = true; break; }
  }
  if (danger) {
    if (needs('attack')) return { id: 'attack' };
    if (needs('dodge')) return { id: 'dodge' };
    if (traits && needs('traits')) return { id: 'traits' };
    if (needs('shield') && g.family() === 'sword') return { id: 'shield' };
    if (needs('skill') && (g.skillBar[0] || g.skillBar[1])) return { id: 'skill' };
    return;
  }
  if (needs('move')) return { id: 'move' };
  if (needs('detail')) {
    const item = g.items.find(i => !i.seen && i.virtues.length && i.kind === 'weapon' && familyOf(i) === g.family())
      ?? g.items.find(i => !i.seen && i.virtues.length);
    if (item) return { id: 'detail', item };
  }
  if (needs('gear') && g.items.some(i => !i.seen)) return { id: 'gear' };
  if (needs('points') && g.points > 0) return { id: 'points' };
  if (g.zone.id === 'home') {
    if (needs('build') && !f['built:smithy'] && afford(g.store, BUILDS.smithy.cost)) return { id: 'build' };
  } else {
    if (needs('recall') && g.zone.portals.length && (h.flasks === 0 || f['slain:headsman'])) return { id: 'recall' };
    if (needs('map') && g.zone.portals.length) return { id: 'map' };
  }
  if (needs('skills') && g.level >= 3) return { id: 'skills' };
}
