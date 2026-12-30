import { expect, test } from 'vitest';
import { Rng } from '../../src/core/rng';
import { relicDrop } from '../../src/game/death';
import { Game } from '../../src/game/game';
import { BASES, makeItem, pattern, relicPool } from '../../src/game/gear';
import { stopsFor } from '../../src/game/itinerary';
import { fitsWish } from '../../src/game/leads';
import { partners } from '../../src/game/partners';
import { rollVirtues } from '../../src/game/properties';
import { possibleRelic, relicSource } from '../../src/game/relic-search';
import { GIFTS, REGIONAL, giftsOf } from '../../src/game/rewards';
import { loadGame, saveGame } from '../../src/game/save';
import { deepen } from '../../src/game/spots';
import { UNIQUES } from '../../src/game/uniques';
import { Trail } from '../../src/ui/trail';

test('全固有品で、初めの一品と一巡後は土地の抽選どおり。除外した細工が手記にも再抽選にも紛れない', () => {
  const g = new Game({ seed: 47 });
  const expected = new Rng(69), actual = new Rng(69);
  for (const u of Object.values(UNIQUES)) {
    const unique = u.id, pool = relicPool(unique).map(q => q.id);
    expect(pool.length).toBeGreaterThan(1);
    expect(makeItem(actual, { level: 25, unique, source: 'smith', seenGifts: pool }).virtues).toEqual([]);
    const w = { unique, id: pool[0] };
    expect(possibleRelic(g, w)).toBe(false);
    g.found.add(unique);
    expect(possibleRelic(g, w)).toBe(true);
    expect(partners(w)).toEqual([]);
    expect(possibleRelic(g, { ...w, pair: pool[1] })).toBe(false);
    for (const id of u.exclude ?? []) {
      expect(pool).not.toContain(id);
      expect(possibleRelic(g, { unique, id })).toBe(false);
    }
    for (const local of Object.values(REGIONAL)) {
      const gifts = u.boss ? [...GIFTS[u.boss], ...local] : local;
      for (const seenGifts of [undefined, pool]) {
        const original = rollVirtues(expected, u.kind, BASES[u.base].fam, 1, gifts, false, u.exclude);
        const it = makeItem(actual, { level: 25, unique, seenGifts, gifts });
        expect(it.virtues).toEqual(original);
        expect(actual.state).toBe(expected.state);
        expect(pool).toContain(it.virtues[0]);
      }
    }
  }
});

test('群鴉の弓に連射を見た後は他の細工に出会いやすい。連射も引け、農地の貫通には偏りが残る', () => {
  const g = new Game({ seed: 73, origin: 'hunter' }), n = 1000;
  const tally = (known: string[], zone: string) => {
    g.rng.state = 27;
    g.relicGifts.murder = known;
    const out: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const it = relicDrop(g, 50, 'murder', giftsOf(zone));
      const id = it.virtues[0];
      out[id] = (out[id] ?? 0) + 1;
    }
    return out;
  };
  const first = tally([], 'field'), next = tally(['salvo'], 'field'), away = tally(['salvo'], 'high');
  expect(next.salvo).toBeLessThan(first.salvo / 2);
  expect(next.salvo).toBeGreaterThan(0);
  expect(next.drill).toBeGreaterThan(away.drill * 4);
  expect(next.blight).toBeUndefined();
  expect(Object.keys(next).sort()).toEqual(relicPool('murder').map(v => v.id).sort());
  g.wish = { unique: 'murder', id: 'salvo' };
  expect(tally(['salvo'], 'field')).toEqual(next);
});

test('手記に残すのは拾った品の細工。一品ずつ分解しても、深い夜や中断を挟んでも消えない', () => {
  const g = new Game({ seed: 42, origin: 'hunter' });
  g.enter('home');
  const shot = { ...pattern('murder', 10), virtues: ['salvo'] };
  for (let i = 0; i < 2; i++) g.dropItem(422, 458, { ...shot });
  g.wish = { unique:'murder', id:'salvo' };
  const data = saveGame(g);
  g.dropItem(422, 458, { ...shot, virtues: ['hound'] });
  expect(g.relicGifts.murder).toEqual(['salvo', 'hound']);
  const h = loadGame(data)!;
  expect(h.relicGifts.murder).toEqual(['salvo']);
  expect(h.wish).toEqual(g.wish);
  const matches = h.items.filter(it => fitsWish(it, h.wish));
  expect(matches).toHaveLength(2);
  expect(fitsWish({ ...matches[0], unique:undefined }, h.wish)).toBe(false);
  expect(fitsWish(pattern('murder', 10), h.wish)).toBe(false);
  expect(fitsWish({ ...matches[0], virtues:['hound'] }, h.wish)).toBe(false);
  matches.forEach(i => h.salvage(i));
  expect(h.items.some(it => fitsWish(it, h.wish))).toBe(false);
  deepen(h);
  const k = loadGame(saveGame(h))!;
  expect(k.relicGifts).toEqual({ murder:['salvo'] });
  expect(k.wish).toEqual(h.wish);
  expect(relicDrop(k, 44, 'murder')).toEqual(relicDrop(h, 44, 'murder'));
  for (const bad of [null, [], {murder:['missing']}, {murder:['salvo','salvo']}, {murder:['blight']}, {murder:'salvo'}, {nope:[]}])
    expect(loadGame({ ...data, s:{ ...data.s, relicGifts:bad } })).toBeNull();
  expect(loadGame({ ...data, s:{ ...data.s, wish:{ unique:'murder', id:'blight' } } })).toBeNull();
});

test('手記で知った弓を処刑場の丘で探す。沼には追う細工だけが多い。入口の段階が足りない地方へ案内しない', () => {
  const g = new Game({ seed: 13 }), w = { unique:'murder', id:'hound' };
  g.level = 50;
  g.flags['seen:field'] = 1;
  expect(stopsFor(g, w)).toEqual([]);
  g.flags['read:gallows-pit'] = 1;
  g.flags['seen:gallows'] = 1;
  const first = stopsFor(g, w);
  expect(first.map(q => [q.kind, q.zone])).toEqual([['relic','gallows']]);
  g.flags['seen:marsh'] = 1;
  expect(stopsFor(g, w).map(q => [q.kind, q.zone])).toEqual([['relic','gallows'],['chance','marsh']]);
  expect(stopsFor(g, { ...w, id:'blight' })).toEqual([]);
  expect(relicSource(g, w.unique).favored('drill')).toBe(true);
  expect(relicSource(g, w.unique).favored('hound')).toBe(false);
  const late = {unique:'longnail',id:'brace'};
  g.found.add(late.unique);
  expect(possibleRelic(g, late)).toBe(true);
  expect(stopsFor(g, late)).toEqual([]);
  deepen(g);
  expect(stopsFor(g, late)).toMatchObject([{kind:'chance', zone:'field'}]);
});

test('主の品の入手先は一つ。騎手を討つと案内を外し、ほかの敵や箱を勧めない', () => {
  const g = new Game({ seed: 132 });
  g.enter('home');
  g.wish = { unique:'riderboot', id:'stubble' };
  g.flags['known:rider'] = g.flags['seen:bridge'] = g.flags['seen:field'] = 1;
  g.tracks.rider = 'bridge';
  const stops = stopsFor(g, g.wish);
  expect(stops).toMatchObject([{ kind:'lord', key:'rider', zone:'bridge', unique:'riderboot' }]);
  const trail = new Trail();
  trail.set(g, stops[0]);
  trail.update(g);
  expect(trail.stop).toBe(stops[0]);
  g.flags['slain:rider'] = 1;
  trail.update(g);
  expect(trail.stop).toBeUndefined();
  expect(stopsFor(g, g.wish)).toEqual([]);
  deepen(g);
  expect(stopsFor(g, g.wish)).toEqual(stops);
});
