import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { PAIRS, discoveries, fitsWish, huntClues, leadSlot, leads, sources, target } from '../../src/game/leads';
import { BASES, makeItem } from '../../src/game/gear';
import { VIRTUE_IDS, compatible, virtuesFor } from '../../src/game/properties';
import { pairTrail } from '../../src/game/pair-trail';
import { HUNTS } from '../../src/game/hunts';
import { prize } from '../../src/game/death';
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

test('地図の入口では、探す細工を落としやすい既知の敵のうち、今夜はまだ倒していない主を思い出す', () => {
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
  g.wish = { id: 'cleave' };
  g.flags['slain:headsman'] = 1; expect(huntClues(g, 'gallows')).toEqual([]);
  delete g.flags['slain:headsman'];
  expect(huntClues(g, 'gallows')).toEqual([{ effect: 'cleave', kind: 'headsman' }]);
  g.wish = { id: 'butcher' }; // 基本の出血は処刑場の主が保証するものから外れた
  expect(huntClues(g, 'gallows')).toEqual([]);
});

test('一点で成立する例だけを勧める。外す弓の細工や、既に組めた細工は含めない', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['bank', 'plunge'] });
  wear(g, 'mail', 'body', { virtues: ['spines'] });
  const put = (base: string, ...virtues: string[]) => {
    const it = { ...makeItem(g.rng, { base, rank: 2, level: 3 }), virtues };
    g.addItem(it);
    return it;
  };
  const fork = put('bow', 'fork'), first = put('helm', 'bounty'), pair = put('bow', 'bank', 'fork');
  const already = put('bow', 'drill', 'fan'); already.seen = true;
  g.wish = { family: 'bow', id: 'fork', pair: 'bank' };
  const items = discoveries(g);
  expect(items.map(d => d.it.id)).toEqual([pair.id, first.id, fork.id]);
  expect(items[0]).toMatchObject({ slot: 'weapon', sought: true, pair: { lhs: 'bank', rhs: 'fork' } });
  expect(items[1]).toMatchObject({ slot: 'head', sought: false, pair: { lhs: 'plunge', rhs: 'bounty' } });
  expect(items[2].pair).toBeUndefined();
  expect(g.items.filter(q => q.seen)).toEqual([already]);
  wear(g, 'charm', 'amulet', { virtues: ['bounty'] });
  expect(discoveries(g).some(d => d.it === first && d.pair)).toBe(false);
});

test('六体撃破が残る方の指で比べる。並の細工と三つ付きも値やレベルで埋もれない', () => {
  const g = arena(), tally = wear(g, 'ring', 'ring1', { virtues: ['tally'] });
  const left = wear(g, 'ring', 'ring2', { virtues: ['echo'] });
  const ring = { ...makeItem(g.rng, { base: 'ring', rank: 0, level: 1 }), virtues: ['miniature'] };
  const bow = { ...makeItem(g.rng, { base: 'bow', rank: 2, level: 25 }), virtues: ['bank', 'fork', 'salvo'] };
  g.addItem(ring); g.addItem(bow);
  const [a, b] = discoveries(g);
  expect(a.rare).toBe(true);
  expect(b).toMatchObject({ it: ring, slot: 'ring2', pair: { lhs: 'tally', rhs: 'miniature' }, rare: true });
  expect(g.gear).toMatchObject({ ring1: tally, ring2: left });
  g.gear.ring1 = left; g.gear.ring2 = tally;
  expect(discoveries(g)[1].slot).toEqual('ring1');
});

test('相性から指輪を探す。左右のどちらから調べても、地図から戻っても、組にする方の指輪を残す',()=>{
  for (const [from,id] of [['stray','ossuary'],['ossuary','stray'],['tally','miniature'],['miniature','tally']]) {
    for (const slot of ['ring1','ring2'] as const) {
      const g=arena(), other=slot==='ring1'?'ring2':'ring1';
      const source=wear(g,'ring',slot,{virtues:[from]}), free=wear(g,'ring',other,{virtues:['contagion']});
      const w=target(source,leads(source).find(l=>l.id===id)!);
      const item={...makeItem(g.rng,{level:1,base:'ring',rank:1}),virtues:[id]};
      g.addItem(item);
      expect(fitsWish(item,w)).toBe(true);
      expect(leadSlot(g.gear,item,w,source)).toBe(other);
      expect(leadSlot(g.gear,item,w,null)).toBe(other);
      expect(leadSlot(g.gear,source,{id:from},source)).toBe(slot);
      g.equip(item,leadSlot(g.gear,item,w,source));
      expect(g.gear[slot]).toBe(source);
      expect(g.items.includes(free)).toBe(true);
      expect(g.flag('v.'+from)).toBeTruthy();
      expect(g.flag('v.'+id)).toBeTruthy();
    }
  }
});

test('二つの細工が同じ弓に付く場所を、引き受けた頼みと土地から併せて引く', () => {
  const g = arena(), w = { family: 'bow', id: 'fan', pair: 'drill' } as const;
  g.enter('city'); g.sighting = null; g.plan = null;
  wear(g, 'bow');
  expect(pairTrail(g, w)).toBeUndefined();
  const hunt = HUNTS.find(h => h.id === 'queue')!;
  g.flags['hunt:queue'] = 1;
  const seed = g.rng.state;
  expect(pairTrail(g, w)).toEqual({ via: 'hunt', zone: 'city', name: hunt.name, place: hunt.place, prize: 'drill', local: 'fan' });
  expect(pairTrail(g, { ...w, id: 'drill', pair: 'fan' })).toEqual(pairTrail(g, w));
  expect(pairTrail(g, { ...w, family: 'great' })).toBeUndefined();
  expect(pairTrail(g, { id: 'fan', pair: 'stake', family: 'bow' })).toBeUndefined();
  expect(g.rng.state).toBe(seed);
  const finds = Array.from({ length: 100 }, () => prize(g, 25, hunt.find));
  expect(finds.some(it => fitsWish(it, w))).toBe(true);
  expect(finds.some(it => !fitsWish(it, w))).toBe(true);
  g.flags['won:hunt/queue'] = 1;
  expect(pairTrail(g, w)).toBeUndefined();
});

test('過去の遭遇と、今いる一団や知らせの来た大群を区別する。終わった防衛は勧めない', () => {
  const g = arena(), w = { family: 'bow', id: 'bank', pair: 'fork' } as const;
  g.enter('valley'); g.sighting = null; g.plan = null;
  const other = { via: 'land', zone: 'high' };
  expect(pairTrail(g, w)).toEqual(other);
  g.tracks.kiln = 'valley';
  expect(pairTrail(g, w)).toMatchObject({ via: 'track', kind: 'kiln', zone: 'valley', local: 'fork', prize: 'bank' });
  g.plan = { day: g.day + 2, kind: 'under', roads: [], lead: null, big: false };
  expect(pairTrail(g, w)?.via).toBe('track');
  g.plan.day--;
  expect(pairTrail(g, w)).toMatchObject({ via: 'raid', zone: 'home', prize: 'fork', local: 'bank' });
  g.sighting = { index: 0, x: 0, y: 0, group: { find: ['bank'], lead: 'armor', sign: '', mat: 'iron', party: [] } };
  expect(pairTrail(g, w)?.via).toBe('passing');
  g.sighting = null; g.flags['horde:' + g.plan.day] = 1;
  expect(pairTrail(g, w)?.via).toBe('track');
  delete g.flags['seen:valley'];
  expect(pairTrail(g, w)).toEqual(other);
});
