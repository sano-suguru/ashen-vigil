import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { BASES, makeItem } from '../../src/game/gear';
import { fitsWish, quickScrap, type Wish } from '../../src/game/leads';
import { pairTrail } from '../../src/game/pair-trail';
import { alreadyPaired, partners } from '../../src/game/partners';
import { compatible, VIRTUE_IDS, virtuesFor } from '../../src/game/properties';
import { loadGame, saveGame } from '../../src/game/save';

test('任意の細工から、同じ品に一緒に出る相手だけを部位・系統別に引ける。逆順でも同じ組になる', () => {
  const actual: string[] = [], expected = new Set<string>();
  const key = (w: Wish) => [w.slot ?? w.family, w.pair, w.id].join('/');
  for (const id of VIRTUE_IDS) {
    const all = partners({ id });
    expect(all.length, id).toBeGreaterThan(0);
    for (const { first, choices } of all) {
      expect(first.id).toBe(id);
      expect(partners(first)).toEqual([{ first, choices }]);
      for (const q of choices) {
        expect(q.pair).toBe(id);
        actual.push(key(q));
      }
    }
  }
  for (const { kind, fam } of Object.values(BASES)) {
    const pool = virtuesFor(kind, undefined, fam);
    for (const a of pool) for (const b of pool) if (compatible(b.id, [a.id])) {
      expected.add([fam ?? kind, a.id, b.id].join('/'));
    }
  }
  expect(actual.sort()).toEqual([...expected].sort());
});

test('持っている三つから選ぶ。組み直しても最初の条件を保ち、同じ三突き目を奪い合う相手は出ない', () => {
  const g = new Game({ seed: 3 });
  const it = makeItem(g.rng, { base: 'spear', level: 15, rank: 2 });
  it.virtues = ['spit', 'brace', 'butt'];
  const all = alreadyPaired(it);
  expect(all.map(w => [w.pair, w.id])).toEqual([['spit','brace'], ['spit','butt'], ['brace','butt']]);
  expect(all.every(w => fitsWish(it, w))).toBe(true);
  const [q] = partners(all[0]);
  expect(q.first).toEqual({ family: 'spear', id: 'spit' });
  expect(q.choices).toContainEqual(all[0]);
  expect(q.choices.map(c => c.id)).not.toContain('javelin');
  expect(partners({ id: 'spit', family: 'sword' })).toEqual([]);
  expect(partners({ id: 'spit', slot: 'ring' })).toEqual([]);
});

test('指輪の目印は片方の指に二つがそろった時だけ付く。兜と首飾りを混ぜず、分解保護と保存を通しても残る', () => {
  const g = new Game({ seed: 8 }); g.enter('field');
  const it = makeItem(g.rng, { base: 'ring', level: 15, rank: 2 });
  const w = partners({ id: 'stray', slot: 'ring' })[0].choices.find(q => q.id === 'tally')!;
  expect(w).toEqual({ pair: 'stray', id: 'tally', slot: 'ring' });
  it.virtues = ['stray'];
  expect(fitsWish(it,w)).toBe(false);
  expect(fitsWish({ ...it, virtues: ['tally'] },w)).toBe(false);
  it.virtues.push('tally');
  expect(quickScrap(it,null)).toBe(true);
  expect(quickScrap(it,w)).toBe(false);
  expect(fitsWish(it,w)).toBe(true);
  expect(fitsWish({ ...it, kind: 'head' },w)).toBe(false);
  expect(alreadyPaired(it)).toEqual([w]);
  g.wish = w;
  g.addItem(it);
  const copy = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(copy.wish).toEqual(w);
  expect(copy.items.filter(i => fitsWish(i,copy.wish)).map(i => i.id)).toEqual([it.id]);
});

test('両方が同じ戦利品の候補でも、その土地で重なる組とは区別する。まだ知らせのない大群は伏せる', () => {
  const g = new Game({ seed: 27 });
  g.enter('home');
  const w: Wish = { id: 'stitch', pair: 'lining', slot: 'body' };
  g.plan = { day: g.day + 2, kind: 'plague', roads: [], lead: null, big: false };
  expect(pairTrail(g, w)).toBeUndefined();
  ++g.day;
  expect(pairTrail(g, w)).toMatchObject({ both: true, via: 'raid', zone: 'home' });
  expect(pairTrail(g, { ...w, id: 'molt' })).toBeUndefined();
  g.flags['horde:' + g.plan.day] = 1;
  expect(pairTrail(g, w)).toBeUndefined();
});
