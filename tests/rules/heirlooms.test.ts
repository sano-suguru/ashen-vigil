import { test, expect } from 'vitest';
import { arena, foe, wear } from '../helpers/game';
import { makeFoe, wakePack } from '../../src/game/foe-ai';
import { pattern } from '../../src/game/gear';
import { TRACES, beside, traced } from '../../src/game/heirlooms';
import { commission, canCommission, orderBook } from '../../src/game/craft';
import { UNIQUE_IDS, UNIQUES } from '../../src/game/uniques';
import { NOTES } from '../../src/game/story';
import { BOSSES } from '../../src/game/deep-bosses';
import { WORLD } from '../../src/game/places';
import { VIRTUES } from '../../src/game/properties';
import { GIFTS } from '../../src/game/rewards';
import { loot, heirloom } from '../../src/game/death';
import { useSpot } from '../../src/game/spots';

test('全ての主に固有の一品と手口を写す逸品。主の品は名のない箱から出ない', () => {
  const g = arena({ seed: 142 });
  g.level = 34;
  const earned = new Set<string>();
  const boss = foe(g, 'deadknight', 47, 32, { rank: 3, level: 31 });
  for (const id of Object.keys(BOSSES)) {
    g.drops = [];
    boss.boss = id;
    loot(g, boss);
    const items = g.drops.flatMap(d => d.item ? [d.item] : []);
    const owned = items.filter(t => t.unique);
    expect(owned, id).toHaveLength(1);
    const it = owned[0], unique = it.unique!;
    expect(UNIQUES[unique].boss).toBe(id);
    expect(it.virtues).toHaveLength(1);
    expect(items.some(t => t.rank === 2 && t.virtues.some(q => GIFTS[id].includes(q))), id).toBe(true);
    earned.add(unique);
  }
  expect(earned.size).toEqual(Object.keys(BOSSES).length);
  for (let i = 0; i < 500; i++) expect(earned.has(heirloom(g, 36)!)).toBe(false);
  expect([...earned, ...TRACES.map(t => t.id)].sort()).toEqual([...UNIQUE_IDS].sort());
});

test('記録を読むと、一度も拾っていない品の形を起こせる。専用能力に野の細工は付かない', () => {
  const g = arena();
  g.level = 35;
  g.store.iron = g.store.dust = 100000;
  expect(new Set(TRACES.map(t => t.note)).size).toBe(TRACES.length);
  for (const { note, id, place } of TRACES) {
    expect(beside[note].id).toBe(id);
    expect(NOTES[note].title).toBeTruthy();
    expect(WORLD[place].level + 1).toBeGreaterThanOrEqual(UNIQUES[id].from);
    expect(traced(g, id)).toBe(false);
    expect(commission(g, id)).toBeNull();
    useSpot(g, { kind: 'note', data: note, id: note, label: NOTES[note].title, x: g.hero.x, y: g.hero.y, r: 6 });
    expect(g.found.has(id)).toBe(false);
    expect(canCommission(g, id)).toBe(true);
    const it = commission(g, id)!;
    expect(it.unique).toBe(id);
    expect(it.virtues).toEqual([]);
    expect(it).toMatchObject({ ...pattern(id, g.level), id: it.id });
    expect(g.found.has(id)).toBe(true);
  }
});

test('縁の土地では狙った固有品が多く、未発見の品ばかりにはならない。序盤から災厄の跡にも当たりがある', () => {
  const g = arena({ seed: 112 });
  const sample = (place: string) => {
    Object.assign(g.zone, { id: place });
    return Array.from({ length: 512 }, () => heirloom(g, 35)!);
  };
  g.found.add('murder');
  expect(sample('gallows').filter(id => id === 'murder').length).toBeGreaterThan(229);
  expect(sample('crypt').filter(id => id === 'murder').length).toBeLessThan(28);
  const late = sample('laundry');
  expect(late.filter(id => id === 'pall').length).toBeGreaterThan(224);
  expect(new Set(late).size).toBeGreaterThan(14);
  for (const tier of [1, 2, 3]) {
    let power = 0, materials = 0;
    for (let i = 0; i < 200; i++) {
      g.drops = [];
      useSpot(g, { kind: 'chest', data: String(tier), id: `chest${tier}.${i}`, label: '箱', x: g.hero.x, y: g.hero.y, r: 10 });
      if (g.drops.some(d => d.mat)) materials++;
      const base = g.drops.flatMap(d => d.item && !d.item.unique ? [d.item] : []);
      expect(base.length).toBeLessThanOrEqual(1);
      if (tier > 1) expect(base[0].rank).toBeGreaterThanOrEqual(tier - 1);
      if (base[0]?.virtues.some(k => VIRTUES[k])) power++;
    }
    expect(power).toBeGreaterThan(tier === 1 ? 20 : 199);
    expect(materials).toBe(200);
  }
});

test('主を起こしただけで、まだ落としていない固有品の見本が開かない', () => {
  const g = arena();
  g.level = 8;
  const lord = makeFoe(g, 'headsman', g.hero.x + 60, g.hero.y, 3, { boss: 'headsman' });
  g.foes.push(lord);
  lord.state = 'sleep';
  wakePack(g, lord);
  expect(lord.state).not.toBe('sleep');
  expect(g.flags['known:headsman']).toBeUndefined();
  expect(canCommission(g, 'headsman')).toBe(false);
});

test('初めの鍛冶場。持つ武器に合わせて注文控えを開き、まだ見ぬ地方も主の品も先に明かさない', () => {
  const g = arena();
  for (const family of ['sword', 'great', 'mace', 'bow', 'spear', 'rite']) {
    wear(g, family);
    const { wanted, known } = orderBook(g);
    expect(known).toEqual([]);
    expect(wanted).toHaveLength(6);
    expect(UNIQUES[wanted[0]].base).toBe(family);
    expect(wanted.every(id => !canCommission(g, id))).toBe(true);
  }
});

test('訪れた先の古い注文を見つけ、読めば型を見られる。鍛えられるのは腕が追いついてから', () => {
  const g = arena();
  for (const t of TRACES) g.flags['seen:' + t.place] = 1;
  expect(orderBook(g).wanted.sort()).toEqual(TRACES.map(t => t.id).sort());
  expect(new Set(TRACES.map(t => t.order)).size).toEqual(TRACES.length);
  for (const { note, id } of TRACES) {
    const u = UNIQUES[id];
    g.flags['read:' + note] = 1;
    g.level = u.from - 1;
    const { known, wanted } = orderBook(g);
    expect(wanted).not.toContain(id);
    expect(known).toContain(id);
    expect(canCommission(g, id)).toBe(false);
    g.level++;
    expect(canCommission(g, id)).toBe(true);
  }
  expect(orderBook(g).wanted).toHaveLength(0);
  g.found = new Set(UNIQUE_IDS);
  expect(orderBook(g).known.sort()).toEqual([...UNIQUE_IDS].sort());
});
