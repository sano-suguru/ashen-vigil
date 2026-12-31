import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { PAIRS, discoveries, firstCombination, quickScrap, newCombinations, unreadGifts, fitsWish, huntClues, leadSlot, leads, partnerGroups, sources, target } from '../../src/game/leads';
import { BASES, makeItem, overlaps, slotFor } from '../../src/game/gear';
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

test('今の装備、袋の相手、二つ揃った別の品を分ける。別々の弓の細工を同時には勧めない', () => {
  const rng = new Rng(71);
  const item = (base: string, ...virtues: string[]) => ({
    ...makeItem(rng, { base, rank: virtues.length > 1 ? 2 : 1, level: 9 }), virtues,
  });
  const bow = item('bow', 'tripwire');
  const worn = [item('boots', 'sentry'), item('bow', 'bank')];
  const bag = [item('gauntlets', 'setpiece'), item('bow', 'tripwire', 'plunge')];
  const group = partnerGroups(bow, leads(bow), worn, bag);
  expect(group.wearing.map(l => l.w.id)).toEqual(['sentry']);
  expect(group.carried.map(l => l.w.id)).toEqual(['setpiece']);
  expect(group.replace.map(l => l.w)).toEqual([{ id: 'plunge', pair: 'tripwire', family: 'bow' }]);
  expect(group.seek.map(l => l.w.id)).toEqual(['bank']);
  const pair = item('bow', 'tripwire', 'bank');
  const swap = partnerGroups(bow, leads(bow), [pair], []);
  expect(swap.wearing).toHaveLength(0);
  expect(swap.replace.map(l => l.w.id)).toEqual(['bank']);
  expect(partnerGroups(pair, leads(pair), [pair], []).replace).toHaveLength(0);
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

test('未読の細工は一度ずつ。探す品と細工付きの並を埋もれさせず、同じ細工を持つ別の品は未確認のまま残す', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['hallow'] });
  const old = makeItem(g.rng, { level: 2, rank: 0, base: 'bow' });
  old.virtues = ['fork']; g.addItem(old);
  const sea = makeItem(g.rng, { level: 15, rank: 2, base: 'bow' });
  sea.virtues = ['fork', 'bank']; g.addItem(sea);
  const plain = makeItem(g.rng, { level: 4, rank: 0, base: 'bow' });
  plain.virtues = ['drill']; g.addItem(plain);
  const newer = makeItem(g.rng, { level: 27, rank: 2, base: 'bow' });
  newer.virtues = ['drill', 'hallow']; g.addItem(newer);
  const before = JSON.stringify(g.items);
  const all = discoveries(g);
  expect([...unreadGifts(g, all).entries()]).toEqual([[plain, ['drill']], [old, ['fork']], [sea, ['bank']]]);
  g.wish = { id: 'fork', pair: 'bank', family: 'bow' };
  const wished = discoveries(g);
  expect([...unreadGifts(g, wished).entries()]).toEqual([[sea, ['fork', 'bank']], [plain, ['drill']]]);
  expect(JSON.stringify(g.items)).toEqual(before);
  sea.seen = true; newer.seen = true;
  expect(unreadGifts(g, wished).size).toBe(0);
  expect(discoveries(g).map(d => d.it)).toEqual([plain, old]);
  g.salvage(sea);
  expect([...unreadGifts(g, discoveries(g)).entries()]).toEqual([[old, ['fork']]]);
});

test('袋の中で確認できる全細工を網羅する。選んで、確認して、最後まで進んでも取りこぼさない', () => {
  const g = arena();
  for (const [base, b] of Object.entries(BASES)) for (const v of virtuesFor(b.kind, undefined, b.fam)) {
    const it = makeItem(g.rng, { level: 17, rank: 2, base });
    it.virtues = [v.id, ...it.virtues.filter(k => compatible(k, [v.id]))].slice(0, 2);
    g.addItem(it);
  }
  const all = discoveries(g), received = new Set<string>();
  for (let i = 0; i < VIRTUE_IDS.length; i++) {
    const unread = unreadGifts(g, all);
    const next = unread.keys().next().value;
    if (!next) break;
    const left = VIRTUE_IDS.filter(k => !received.has(k)), offered = [...unread.values()].flat();
    expect(offered.length).toBe(left.length);
    expect(new Set(offered)).toEqual(new Set(left));
    next.seen = true;
    next.virtues.forEach(k => received.add(k));
  }
  expect(received).toEqual(new Set(VIRTUE_IDS));
  expect(unreadGifts(g, all).size).toBe(0);
  expect(discoveries(g).length).toBeGreaterThan(0);
});

test('拾い物から直接分解候補を選べるのは、手を加えていない普通の品だけ', () => {
  const g = arena();
  const it = makeItem(g.rng, { base: 'bow', level: 15, rank: 2 });
  it.virtues = ['bank', 'fork'];
  const before = JSON.stringify(it);
  expect(quickScrap(it, g.wish)).toBe(true);
  expect(quickScrap(it, { id: 'bank', pair: 'fork', family: 'bow' })).toBe(false);
  expect(quickScrap(it, { id: 'bank', pair: 'drill', family: 'bow' })).toBe(true);
  expect(quickScrap(it, { id: 'bank', family: 'rite' })).toBe(true);
  for (const rest of [{ lock: true }, { tempered: true }, { reworked: 0 }, { forged: 1 }, { taint: 'blood' },
    { rank: 0, virtues: ['bank'] }, { virtues: ['bank', 'fork', 'drill'] }, { rank: 3, unique: 'murder', virtues: ['bank'] }])
    expect(quickScrap({ ...it, ...rest }, g.wish)).toBe(false);
  expect(quickScrap({ ...it, rank: 1, virtues: ['bank'] }, g.wish)).toBe(true);
  expect(quickScrap({ ...it, rank: 0, virtues: [] }, g.wish)).toBe(true);
  expect(JSON.stringify(it)).toBe(before);
});

test('どれも読んだ細工でも一品にそろって初めて使える組がある。同じ組の順・型・等級だけの差はまとめる', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['hound', 'relay'] });
  const add = (base: string, virtues: string[], unique?: string) => {
    const it = makeItem(g.rng, { base, unique, level: 15, rank: virtues.length === 1 ? 1 : 2 });
    it.virtues = virtues;
    g.addItem(it);
    return it;
  };
  for (const id of ['bank', 'fork', 'drill']) add('bow', [id]).seen = true;
  const worn = add('bow', ['relay', 'hound']);
  const a = add('bow', ['fork', 'bank']);
  const staff = add('rite', ['bank', 'fork']);
  const three = add('bow', ['bank', 'drill', 'fork']);
  const b = add('bow', ['bank', 'fork']);
  a.make = 1; b.make = 3;
  const one = add('bow', ['bank'], 'murder');
  const two = add('bow', ['bank'], 'starfall');
  const plain = add('bow', [], 'murder');
  const single = add('bow', ['drill']);
  expect([worn, a, staff, three, b, one, two, plain, single].map(it => firstCombination(g, it)))
    .toEqual([false, true, true, true, false, true, true, false, false]);
  const all = discoveries(g), before = JSON.stringify(g.items);
  const fresh = () => newCombinations(g, all).map(d => d.it);
  expect(unreadGifts(g, all).size).toBe(0);
  expect(fresh()).toEqual([two, one, b, three, staff]);
  expect(JSON.stringify(g.items)).toBe(before);
  a.seen = true;
  expect(fresh()).toEqual([two, one, three, staff]);
  expect(b.seen).toBeFalsy();
  one.seen = true;
  expect(fresh()).toEqual([two, three, staff]);
  g.salvage(a);
  expect(firstCombination(g, b)).toBe(true);
  expect(newCombinations(g, discoveries(g)).map(d => d.it)).toEqual([two, b, three, staff]);
});

test('連携の例が複数ある品も、細工の並び順を変えても、着替えた後に増える掲載順で最初の一組を示す', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['bank', 'fork'] });
  wear(g, 'ring', 'ring1', { virtues: ['echo', 'tally'] });
  wear(g, 'ring', 'ring2', { virtues: ['cross'] });
  wear(g, 'charm', 'amulet', { virtues: ['bounty', 'drummer'] });
  const before = overlaps(g.gear).gifts;
  for (const [base, b] of Object.entries(BASES)) for (let i = 0; i < 70; i++) {
    const item = makeItem(g.rng, { base, level: 20, rank: 2 });
    if (i < 2) item.virtues = [];
    if (i % 2 === 0) item.virtues.reverse();
    expect(item.kind).toBe(b.kind);
    g.addItem(item);
  }
  const list = discoveries(g);
  expect(list.length).toBe(g.items.length);
  for (const { it, slot, pair } of list) {
    const first = slotFor(g.gear, it);
    const testSlot = (k: typeof slot) => {
      const after = overlaps({ ...g.gear, [k]: it }).gifts;
      return PAIRS.find(p => !(before.has(p.lhs) && before.has(p.rhs)) && after.has(p.lhs) && after.has(p.rhs));
    };
    const direct = testSlot(first);
    const other = first === 'ring1' ? 'ring2' : 'ring1';
    const second = it.kind === 'ring' && !direct ? testSlot(other) : undefined;
    expect(pair).toBe(direct ?? second);
    expect(slot).toBe(second ? other : first);
  }
});
