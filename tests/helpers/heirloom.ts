import { makeItem, SLOTS } from '../../src/game/gear';
import { UNIQUES } from '../../src/game/uniques';
import { arena, learn, wear } from './game';

// 無作為に付く細工を除く。専用の能力だけで行動の違いが出るかを比べる。
export function heirloom(base: string, ...ids: string[]) {
  const g = arena();
  g.level = 34;
  wear(g, base);
  for (const unique of ids) {
    const u = UNIQUES[unique], it = makeItem(g.rng, { level: 8, unique, source: 'smith' });
    it.virtues = []; it.affixes = [];
    const slot = SLOTS.find(s => s.kind === u.kind && (s.slot !== 'ring1' || !g.gear.ring1?.unique))!.slot;
    g.gear[slot] = it;
    if (u.skill) learn(g, u.skill);
  }
  g.refresh();
  g.hero.hp = g.stats.hp; g.hero.spirit = g.stats.spirit;
  return g;
}
