import { expect, test } from 'vitest';
import { hitFoe } from '../../src/game/combat';
import { arena, foe, run, wear } from '../helpers/game';

const slash = { type:'cut' as const, dmg:137, crit:-2, stop:0, basic:true };
function fight(level = 27) {
  const g = arena();
  g.level = level;
  wear(g, 'sword', 'weapon', { level, affixes:[['leech', 1.1]] });
  const h = g.hero;
  h.hp = 12;
  const f = foe(g, 'zombie', 84, 0, { still:true, hp:1e5 });
  const hit = (extra = {}) => hitFoe(g, f, { ...slash, ...extra }, h.x, h.y);
  return { g, h, f, hit };
}

test.each([1, 8, 27, 44])('装備の体力吸収は段階%sでも表示どおり。とどめの余りを吸わない', lvl => {
  const { h, f, hit } = fight(lvl);
  const n = hit();
  expect(h.hp).toBeCloseTo(12 + n * 0.011, 5);
  hit({ far:true });
  expect(h.hp).toBeCloseTo(12 + n * 0.011, 5);
  f.hp = 1;
  hit();
  expect(h.hp).toBeCloseTo(12 + (n + 1) * 0.011, 5);
});

test('大群の中の一撃は最大体力の16%まで。持ち替えでは戻らず、経過時間で戻る', () => {
  const { g, h, hit } = fight();
  const health = g.stats.hp;
  for (let i = 0; i < 90; i++) hit();
  expect(h.hp).toBeCloseTo(12 + health * 0.16);
  wear(g, 'great', 'weapon', { level:27, affixes:[['leech', 2]] });
  hit();
  expect(h.hp).toBeCloseTo(12 + health * 0.16);
  const from = g.tick;
  run(g, 60);
  const old = h.hp;
  for (let i = 0; i < 50; i++) hit();
  expect(h.hp).toBeCloseTo(old + g.stats.hp * 0.08 * (g.tick - from) / 60);
});
