import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { PAIRS, fitsWish, huntClues, leads, sources, target } from '../../src/game/leads';
import { BASES, makeItem } from '../../src/game/gear';
import { VIRTUE_IDS, compatible, virtuesFor } from '../../src/game/properties';
import { Rng } from '../../src/core/rng';
import { loadGame, saveGame } from '../../src/game/save';
import { arena, run, wear } from '../helpers/game';

test('勧める二つは実在する武器と部位で入手・併用できる。固有品に二枠を求めない', () => {
  const seen = new Set<string>(), pairs = new Set<string>(), rng = new Rng(42);
  const bases = Object.keys(BASES);
  const key = (a: string, b: string) => [a, b].sort().join('/');
  const usable = (base: string) => virtuesFor(BASES[base].kind, undefined, BASES[base].fam).map(v => v.id);
  for (const base of bases) for (const id of usable(base)) {
    const it = makeItem(rng, { base, rank: 1, level: 1 });
    it.virtues = [id];
    for (const l of leads(it)) {
      if (!l.from) continue;
      const w = target(it, l);
      expect(bases.some(q => {
        const v = BASES[q];
        if (w.pair && (v.kind !== it.kind || !usable(q).includes(id) || !compatible(w.id, [id]))) return false;
        if (!w.pair && it.kind !== 'ring' && v.kind === it.kind) return false;
        return usable(q).includes(w.id) && fitsWish({ ...it, base: q, kind: v.kind, virtues: w.pair ? [id, w.id] : [w.id] }, w);
      }), base + ' ' + id + ' → ' + l.id).toBe(true);
      seen.add(id);
      pairs.add(key(l.from, l.id));
    }
    expect(leads({ ...it, unique: 'murder' }).some(l => l.together)).toBe(false);
  }
  expect(VIRTUE_IDS.filter(id => !seen.has(id))).toEqual([]);
  expect(PAIRS.filter(p => !pairs.has(key(p.lhs, p.rhs)))).toEqual([]);
  expect(pairs.size).toBe(PAIRS.length);
});

test('一品の両方を探す目印と遭遇の記録は保存し、未知の敵と別の武器は含めない', () => {
  const g = new Game({ seed: 123 }); g.enter('field');
  const it = makeItem(g.rng, { base: 'bow', rank: 2, level: 2 });
  it.virtues = ['bank'];
  const state = g.rng.state;
  g.wish = target(it, leads(it).find(l => l.id === 'fork')!);
  expect(fitsWish(it, g.wish)).toBe(false);
  it.virtues.push('fork');
  expect(fitsWish(it, g.wish)).toBe(true);
  expect(fitsWish({ ...it, base: 'rite' }, g.wish)).toBe(false);
  expect(sources(g, 'bank').beasts).toEqual([]);
  g.tracks.armor = 'quarry';
  expect(g.rng.state).toBe(state);
  const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(q.wish).toEqual(g.wish);
  expect(sources(q, 'bank').beasts).toEqual(['armor']);
  expect(sources(q, 'bank').giants).toEqual([]);
  expect(sources(q, 'fork').lands).toContain('high');
});

test('着地の衝撃で二打目から三打目へ。振りかぶりで中止した二打目は数えない', () => {
  const result = (landing: boolean, finish: boolean) => {
    const g = arena(), h = g.hero;
    wear(g, 'great', 'weapon', { virtues: ['cleave'] });
    if (landing) wear(g, 'boots', 'feet', { virtues: ['landing'] });
    for (let i = 0; i < 120 && !(h.combo === 2 && h.act?.fired === finish); i++) run(g, 1, { attack: true });
    expect(h.combo).toBe(2);
    expect(h.act?.fired).toBe(finish);
    run(g, 1, { dodge: true });
    run(g, 19);
    run(g, 1, { attack: true });
    expect(h.act?.kind).toBe('attack');
    return h.act?.step;
  };
  expect(result(false, true)).toBe(0);
  expect(result(true, false)).toBe(0);
  expect(result(true, true)).toBe(2);
});

test('地図の入口では、探す細工を落としやすく、実際にそこで倒した相手だけを思い出す', () => {
  const g = new Game({ seed: 42 });
  g.wish = { id: 'salvo', pair: 'drill', family: 'bow', slot: 'weapon' };
  g.flags['seen:fort'] = 1;
  expect(huntClues(g, 'fort')).toEqual([]);
  g.tracks.archer = 'fort';
  expect(huntClues(g, 'fort')).toEqual([{ effect: 'salvo', kind: 'archer' }, { effect: 'drill', kind: 'archer' }]);
  g.tracks.archer = 'gallows';
  expect(huntClues(g, 'fort')).toEqual([]);
  expect(huntClues(g, 'gallows')).toEqual([]);
  g.flags['seen:gallows'] = 1; g.tracks.headsman = 'gallows';
  g.wish = { id: 'butcher' };
  g.flags['slain:headsman'] = 1; expect(huntClues(g, 'gallows')).toEqual([]);
  delete g.flags['slain:headsman'];
  expect(huntClues(g, 'gallows')).toEqual([{ effect: 'butcher', kind: 'headsman' }]);
});
