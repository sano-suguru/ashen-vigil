import { test, expect } from 'vitest';
import { arena, learn, wear } from '../helpers/game';
import { UNIQUES } from '../../src/game/uniques';
import { VIRTUES } from '../../src/game/properties';
import { baseStats, compareItems, itemTotals, makeItem, overlaps } from '../../src/game/gear';

test.each(Object.values(UNIQUES).filter(u => u.kind === 'ring'))('$nameを両方の指に着ける。数値は足し、専用の振る舞いは一つ', u => {
  const g = arena();
  g.level = 35; wear(g, u.skill === 'hurl' ? 'spear' : 'sword');
  const a = makeItem(g.rng, { level: 11, unique: u.id, source: 'smith' });
  // 数値だけの寄与は、専用能力を持たない指輪を使った場合と比べる。
  const b = { ...a, unique: undefined, id: 400 };
  g.gear.ring1 = a; g.gear.ring2 = b;
  if (u.skill) learn(g, u.skill);
  g.refresh();
  const stats = g.stats, flags = g.statFlags, params = g.params;
  g.gear.ring2 = { ...b, unique: u.id }; g.refresh();
  expect(g.stats).toEqual(stats);
  expect(g.statFlags).toEqual(flags);
  expect(g.params).toEqual(params);
  expect(compareItems(g.gear.ring2, b, overlaps(g.gear, g.gear.ring2)).shared).toEqual([u.name]);
});

test('同じ細工が別の部位にある。替えても失わず、新たに付けても重ならない', () => {
  const g = arena();
  const a = makeItem(g.rng, { level: 11, kind: 'amulet', rank: 2 });
  const b = makeItem(g.rng, { level: 9, kind: 'amulet', rank: 2 });
  const c = makeItem(g.rng, { level: 12, kind: 'head', rank: 2 });
  a.virtues = ['rearguard', 'tally']; b.virtues = ['bounty', 'quack']; c.virtues = ['rearguard', 'bounty'];
  const { lost, shared } = compareItems(b, a, overlaps({ amulet: a, head: c }, a));
  expect(lost).toEqual([VIRTUES.tally.label]);
  expect(shared).toEqual([VIRTUES.bounty.label]);
});

test('装備の比較は基礎値と追加分を合算する。無くなる数値も数える', () => {
  const g = arena();
  const a = makeItem(g.rng, { level: 5, base: 'mail' });
  const b = makeItem(g.rng, { level: 5, base: 'mail' });
  a.affixes = [['armor', 13], ['crit', 4]]; b.affixes = [['armor', 16]];
  const { before, after, onlyBefore } = compareItems(b, a, overlaps({}));
  expect(onlyBefore).toEqual([['crit', 4]]);
  expect(after.get('armor')! - before.get('armor')!).toBeCloseTo(3);
  expect(after.get('armor')).toBeCloseTo(baseStats(b).find(([k]) => k === 'armor')![1] + 16);
  expect(itemTotals(a).get('crit')).toBe(4);
});
