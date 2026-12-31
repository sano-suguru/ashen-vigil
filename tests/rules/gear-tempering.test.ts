import { expect, test } from 'vitest';
import { PLANS } from '../../tools/lib/bot';
import { Player } from '../../tools/lib/play';
import { addStruct } from '../../src/game/base';
import { arena, wear } from '../helpers/game';
import { AFFIXES, affixBounds, makeItem, rollValue, shownValue } from '../../src/game/gear';
import { temper, tempered, temperCost } from '../../src/game/craft';
import { UNIQUE_IDS } from '../../src/game/uniques';
import type { Item } from '../../src/game/types';

test('体力の付いた古い鎧を鍛えても、当たりが上限を超えず、外れが下限から取り残されない', () => {
  const g = arena(), it = makeItem(g.rng, { base: 'mail', level: 1, rank: 2 });
  it.affixes = [['hp', 15], ['regen', 0.6], ['armor', 7], ['thorns', 10]];
  expect(tempered(it, 30).affixes).toEqual([['hp', 76], ['regen', 3.4], ['armor', 46], ['thorns', 74]]);
  expect(it.affixes[0][1]).toBe(15);
});

test.each([1, 7, 15, 29])('レベル %i から小刻みに鍛えても全補正が抽選幅の同じ位置に届く', from => {
  const g = arena();
  // 様々な部位の補正を一つの見本に集め、上下限と中間の実際の抽選値を通す。
  for (const mode of ['low', 'roll', 'high']) {
    const it = makeItem(g.rng, { base: 'boots', level: from, rank: 1 });
    it.affixes = AFFIXES.map(d => [d.key, mode === 'roll' ? rollValue(g.rng, d, from) : affixBounds(d, from)[mode === 'low' ? 0 : 1]]);
    let last = it;
    const checks: string[] = [];
    for (let level = from + 1; level <= 60; level++) {
      const step = tempered(last, level), full = tempered(it, level);
      for (const [i, d] of AFFIXES.entries()) {
        const [lo, hi] = affixBounds(d, level), v = step.affixes[i][1], w = full.affixes[i][1];
        if (v < last.affixes[i][1] || v < lo - 1e-8 || v > hi + 1e-8 || Math.abs(v - w) > 1e-8 ||
          shownValue(d.key, v) !== shownValue(d.key, w)) checks.push(`${level} ${d.key} ${v} ${w}`);
      }
      last = step;
    }
    expect(checks, mode).toEqual([]);
  }
});

test('見本には支払いも再抽選もない。現物通りの型と細工と穢れを残し、費用は一度だけ受け取る', () => {
  const g = arena();
  g.level = 35;
  g.store.iron = g.store.dust = 1e6;
  const items: Item[] = [...UNIQUE_IDS.map(unique => makeItem(g.rng, { unique, level: 7 })),
    ...[0, 1, 2].map(rank => makeItem(g.rng, { level: 1, base: 'bow', make: 3, rank }))];
  for (const it of items) {
    g.addItem(it);
    it.taint = 'hunger'; it.lock = true;
    const old = structuredClone(it), rng = g.rng.state, store = { ...g.store }, fee = temperCost(g, it);
    const shown = tempered(it, g.level);
    expect(it).toEqual(old);
    expect(g.store).toEqual(store);
    expect(temper(g, it)).toBe(true);
    expect(temper(g, it)).toBe(false);
    expect(it).toEqual(shown);
    expect(it).toEqual({ ...old, level: g.level, tempered: true, affixes: shown.affixes });
    expect(g.rng.state).toBe(rng);
    expect([g.store.iron, g.store.dust]).toEqual([store.iron - fee.iron!, store.dust - fee.dust!]);
  }
});

test.each([0, 2] as const)('自動プレイは拾った鈍器の細工を生かし、同じ良品を何本も打たない　等級 %i', rank => {
  const g = arena({ origin: 'sexton', seed: 9587 });
  g.enter('home'); g.level = 12;
  const lamp = g.zone.mark('lamp');
  addStruct(g, 'smithy', lamp.x + 250, lamp.y + 40, 0, 1);
  g.store = { iron: 5000, wood: 5000, stone: 5000, dust: 5000 };
  const it = wear(g, 'mace', 'weapon', { level: 10, rank, virtues: rank ? ['quarry', 'giant'] : ['quarry'] });
  const p = new Player(g, PLANS.find(v => v.id === 'breaker')!);
  p.home();
  expect(it.level).toBe(12);
  expect(it.virtues).toHaveLength(2);
  expect(it.virtues[0]).toBe('quarry');
  const traits = [...it.virtues];
  p.home(); p.bot.falls = 1; p.home();
  expect(it.virtues).toEqual(traits);
  expect(g.gear.weapon).toBe(it);
  expect(g.items.filter(i => i.base === 'mace')).toHaveLength(0);
});
