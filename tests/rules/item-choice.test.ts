import { test, expect } from 'vitest';
import { WEAPONS } from '../../src/game/weapons';
import { statsFor } from '../../src/game/hero';
import { armorCut } from '../../src/game/scale';
import { hurtHero } from '../../src/game/combat';
import { foe, arena, learn, wear, run } from '../helpers/game';
import { AIMS, choices, engrave, change, temper } from '../../src/game/craft';
import { BASES, affixRange, affixText, changeLabel, changeUnit, shownDelta } from '../../src/game/gear';
import { UNIQUES } from '../../src/game/uniques';
import { VIRTUES } from '../../src/game/properties';
import { alternatives, baseStats, compareItems, matchingGear, plain, inspected, materialsOf, itemScore, itemTotals, makeItem, overlaps, samePattern, slotFor } from '../../src/game/gear';

test('拾った指輪で示す比較相手を装備でも使い、選んだ指は勝手に替えない', () => {
  const g = arena();
  const [a, b, c] = ['slick', 'moths', 'moths'].map(unique => makeItem(g.rng, { level: 12, unique }));
  for (const it of [a,b,c]) g.addItem(it);
  expect(slotFor(g.gear, a)).toBe('ring1');
  g.equip(a);
  expect(slotFor(g.gear, b)).toBe('ring2');
  g.equip(b);
  expect(slotFor(g.gear, c)).toBe('ring2');
  g.equip(c);
  expect(g.gear.ring1).toBe(a);
  expect(g.gear.ring2).toBe(c);
  expect(g.items).toContain(b);
  g.equip(b, 'ring1');
  expect(g.gear.ring1).toBe(b);
  expect(g.gear.ring2).toBe(c);
  expect(slotFor(g.gear, c)).toBe('ring2');
  expect(g.items).toContain(a);
});

test('同型の欄には、細工の違う同じ型か、同名の固有品だけを出す', () => {
  const g = arena();
  const a = makeItem(g.rng, { level: 3, base: 'bow', make: 1, rank: 0 });
  const b = makeItem(g.rng, { level: 31, base: 'bow', make: 1, rank: 2 });
  const c = makeItem(g.rng, { level: 31, base: 'bow', make: 0, rank: 2 });
  const u = makeItem(g.rng, { level: 3, unique: 'murder' });
  const v = makeItem(g.rng, { level: 30, unique: 'murder', source: 'smith' });
  expect(samePattern(a, b)).toBe(true);
  expect(samePattern(a, c)).toBe(false);
  expect(samePattern(a, u)).toBe(false);
  expect(samePattern(u, c)).toBe(false);
  expect(samePattern(u, v)).toBe(true);
});

test.each(Object.values(UNIQUES).filter(u => u.kind === 'ring'))('「$name」を両方の指に着ける。数値は足し、専用の振る舞いは一つ', u => {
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

test('表示した二品の数値を引くと矢印の増減になる。攻撃力は四分の一、防具は合算した値の小数第一位まで', () => {
  expect(affixText('wpn', 19.75)).toBe('攻撃力 19.75');
  expect(shownDelta('wpn', 19, 19.75)).toBe(-0.75);
  expect(shownDelta('armor', 40.392, 134.688)).toBe(-94.3);
  expect(shownDelta('move', 12.6, 4)).toBe(8.6);
  const g = arena();
  for (const base of ['bow', 'mail', 'helm', 'gauntlets', 'boots']) {
    let last = 0;
    for (let level = 1; level <= 50; level++) {
      const it = makeItem(g.rng, { base, level, rank: 2 });
      const k = base === 'bow' ? 'wpn' : 'armor';
      const v = itemTotals(it).get(k)!;
      const text = (n: number) => Number(affixText(k, n).match(/\d+(?:\.\d+)?/)![0]);
      expect(text(v) - text(last)).toBeCloseTo(shownDelta(k, v, last), 8);
      last = v;
    }
  }
});

test('自動で選ぶ時にも未習得の技や既に働く細工を二重に評価しない', () => {
  const g = arena();
  const glove = makeItem(g.rng, { level: 3, unique: 'poacher', source: 'smith' });
  expect(itemScore(glove, {}, undefined, ['volley'])).toEqual(itemScore({ ...glove, unique: undefined }));
  expect(itemScore(glove, {}, undefined, ['snare'])).toBeGreaterThan(itemScore({ ...glove, unique: undefined }));
  const ring = makeItem(g.rng, { level: 12, rank: 2, base: 'ring' });
  ring.virtues = ['tally', 'echo'];
  const current = overlaps({ ring2: ring });
  expect(itemScore(ring, {}, current)).toEqual(itemScore({ ...ring, virtues: [] }));
  expect(itemScore({ ...ring, virtues: ['bite', 'echo'] }, {}, current)).toBeGreaterThan(itemScore(ring, {}, current));
});

test('自動で選ぶ時は今の段階の体力と減傷を比較し、重い鎧と祈祷衣を使う技で選び分ける', () => {
  const g = arena();
  for (const level of [9, 16, 30, 50]) {
    const armor = (unique: string) => makeItem(g.rng, { unique, level, source: 'smith' });
    const stone = armor('keystone'), thorn = armor('thorncoat');
    const score = (it: typeof stone, id: string) => itemScore(it, {}, undefined, [id], level);
    expect(score(stone, 'volley')).toBeLessThan(score(thorn, 'volley'));
    expect(score(stone, 'wave')).toBeGreaterThan(score(thorn, 'wave'));
    expect(score(stone, 'aegis')).toBeLessThan(score(thorn, 'aegis'));
    // 古い品に同じ段階の品が追いついていないと誤認しない。
    const early = makeItem(g.rng, { unique: 'keystone', level: 4, source: 'smith' });
    expect(score(stone, 'wave')).toBeGreaterThan(score(early, 'wave'));
  }
});

test('並の掘り出し物と鍛えた品をまとめて選ばない。分解した時に戻る鉄と残滓は見積もりどおり', () => {
  const g = arena();
  const good = makeItem(g.rng, { level: 6, rank: 1, base: 'bow' });
  const lucky = { ...good, rank: 0, seen: true };
  expect(plain(lucky)).toBe(false);
  expect(inspected(lucky)).toBe(false);
  expect(inspected(good)).toBe(false);
  good.seen = true;
  expect(inspected(good)).toBe(true);
  for (const change of [{ reworked: 0 }, { forged: 1 }, { tempered: true }, { lock: true }, { taint: 'sour' }, { unique: 'murder' }, { virtues: ['hound', 'relay', 'fork'] }]) {
    expect(inspected({ ...good, ...change })).toBe(false);
  }
  for (const rank of [0, 1, 2, 3]) {
    const it = { ...good, rank };
    const old = { ...g.store };
    g.addItem(it); g.salvage(it);
    const { dust, iron } = materialsOf(it);
    expect(g.store.dust).toBe(old.dust + dust);
    expect(g.store.iron).toBe(old.iron + iron);
  }
});

test('袋の中身やレベルにかかわらず、手に入れた型を試すまでに勝手に分解しない', () => {
  const g = arena();
  g.level = 20;
  const before = { ...g.store };
  for (let i = 0; i < 60; i++) g.addItem(makeItem(g.rng, { rank: 1, level: 22 }));
  const shot = (make: number) => makeItem(g.rng, { rank: 0, base: 'bow', level: 3, make, source: 'starter' });
  const a = shot(2), b = shot(1);
  g.addItem(a);
  expect(g.items).toContain(a);
  a.seen = true;
  g.addItem(b);
  expect(g.items.slice(-2)).toEqual([a, b]);
  expect(g.store).toEqual(before);
  g.equip(b); g.equip(a);
  expect(g.gear.weapon).toBe(a); expect(g.items).toContain(b);
});

test('鍛えた並は地金に戻さず、次の装備が来ても袋に残す', () => {
  const g = arena();
  g.store.iron = g.store.dust = 999; g.level = 8;
  const early = makeItem(g.rng, { level: 1, rank: 0, base: 'bow', source: 'starter' });
  g.addItem(early);
  expect(temper(g, early)).toBe(true);
  expect(plain(early)).toBe(false);
  g.level = 11;
  for (let i = 0; i < 80; i++) g.addItem(makeItem(g.rng, { level: 15, rank: 1, base: 'bow' }));
  expect(g.items).toContain(early);
});

test('打ち替えと追加の見本にない数値は付かない。候補がなければ費用も取らない', () => {
  const g = arena();
  g.store.dust = 99999;
  for (const base in BASES) for (const aim of AIMS) for (const i of [0, null]) {
    const it = makeItem(g.rng, { level: 24, rank: 1, base });
    const pool = choices(it, i, aim), before = g.store.dust;
    const done = i == null ? engrave(g, it, aim.id) : change(g, it, i, aim.id);
    expect(done).toBe(!!pool.length);
    if (!done) { expect(g.store.dust).toBe(before); continue; }
    const [k, v] = it.affixes[i ?? it.affixes.length - 1], d = pool.find(q => q.key === k)!;
    expect(aim.keys).toContain(k);
    expect(affixRange(d, it.level)).not.toContain('{}');
    expect(v).toBeGreaterThanOrEqual(d.lo + 0.8 * d.grow * (it.level - 1) - 0.5);
    expect(v).toBeLessThanOrEqual(d.hi + d.grow * (it.level - 1) + 0.5);
    expect(new Set(it.affixes.map(q => q[0])).size).toBe(it.affixes.length);
  }
});

test('武器本体に、別の系統の物理ダメージだけが付かない', () => {
  const g = arena();
  for (const base in WEAPONS) {
    const type = WEAPONS[base as keyof typeof WEAPONS].type;
    const memo = new Set<string>();
    for (let i = 0; i < 250; i++) {
      const it = makeItem(g.rng, { level: 32, base, rank: 2 });
      for (const [q] of it.affixes) memo.add(q);
    }
    expect([...memo].filter(q => ['cut', 'pierce', 'blunt'].includes(q))).toEqual(type === 'holy' ? [] : [type]);
  }
});

test('火炎の弓の通常射撃と連ね矢は、刺突と火の補正をそれぞれ一度受ける', () => {
  const result = (v: number, w: number) => {
    const g = arena();
    wear(g, 'bow', 'weapon', { virtues: ['flame'], affixes: [['pierce', v], ['fire', w]] });
    learn(g, 'volley');
    const P = g.params[0]!;
    run(g, 14, { attack: true });
    expect(g.shots.length).toBeGreaterThan(0);
    expect(g.shots[0].hit.type).toBe('fire');
    expect(P.type).toBe('fire');
    return [g.shots[0].hit.dmg, g.power(P.type, 'bow', ['shot'])];
  };
  const zero = result(0, 0), mixed = result(10, 15);
  for (let i = 0; i < zero.length; i++) expect(mixed[i] / zero[i]).toBeCloseTo(1.25);
});

test('袋で細工を重ねて絞る。持ち替えたら、残った品に当てはまる条件を残す', () => {
  const g = arena();
  const bow = (...virtues: string[]) => ({ ...makeItem(g.rng, { base: 'bow', level: 17 }), virtues });
  const one = bow('bank', 'fork'), two = bow('drill', 'bank', 'fork'), three = bow('fork', 'drill'), four = bow('bank', 'fan');
  const stock = [one, two, three, four];
  const first = matchingGear(stock, ['bank']);
  expect(first.list).toEqual([one, two, four]);
  expect(Object.fromEntries(first.counts)).toEqual({ fork: 2, drill: 1, fan: 1 });
  const second = matchingGear(stock, [...first.filters, 'fork']);
  expect(second.list).toEqual([one, two]);
  expect(Object.fromEntries(second.counts)).toEqual({ drill: 1 });
  const last = matchingGear(stock, ['bank', 'fork', 'drill']);
  expect(last.list).toEqual([two]);
  expect(last.counts.size).toBe(0);
  expect(matchingGear([one, three], last.filters).filters).toEqual(['bank', 'fork']);
  expect(matchingGear([three], last.filters).filters).toEqual(['fork', 'drill']);
  expect(matchingGear([], last.filters).filters).toEqual([]);
  expect(stock.every(it => !it.seen)).toBe(true);
});

test('同じ細工を比べる時は等級・装備の型・並び順を問わず、系統や固有の働きが違う物は混ぜない', () => {
  const g = arena();
  const a = makeItem(g.rng, { level: 4, base: 'bow', make: 0, rank: 2 });
  a.virtues = ['bank', 'fan'];
  const b = { ...a, level: 32, make: 3, virtues: ['fan', 'bank'] };
  const c = { ...a, virtues: ['fan'] };
  const d = { ...a, base: 'rite' };
  const e = { ...a, make: 1, virtues: ['bank', 'fan', 'drill'] };
  const u = { ...makeItem(g.rng, { level: 4, unique: 'murder' }), virtues: ['fan'] };
  const v = { ...u, level: 22 };
  const w = { ...u, virtues: ['bank'] };
  const x = { ...makeItem(g.rng, { level: 4, unique: 'starfall' }), virtues: ['fan'] };
  const y = { ...a };
  const stock = [a, b, c, d, e, u, v, w, x, y];
  expect(alternatives(a, stock)).toEqual({ patterns: [a, c, y], gifts: [a, b, y], count: 4 });
  expect(alternatives(b, stock).gifts).toEqual([a, b, y]);
  expect(alternatives(c, stock).gifts).toEqual([c]);
  expect(alternatives(u, stock)).toEqual({ patterns: [u, v, w], gifts: [u, v], count: 3 });
  expect(a.virtues).toEqual(['bank', 'fan']);
});

test('同じ細工の指輪は別の型も含めるが、細工が空の品はまとめない', () => {
  const g = arena();
  const a = makeItem(g.rng, { level: 5, base: 'ring', kind: 'ring', rank: 1, make: 0 });
  a.virtues = ['bite'];
  const b = { ...a, level: 18, make: 1 };
  const c = { ...b, virtues: [] }, d = { ...a, virtues: [] };
  const stock = [a, b, c, d];
  expect(alternatives(a, stock)).toEqual({ patterns: [a, d], gifts: [a, b], count: 3 });
  expect(alternatives(c, stock)).toEqual({ patterns: [b, c], gifts: [], count: 2 });
});

test('着替える前に見た体力と軽減率は、能力・穢れ・弔いを含む着替え後の値と一致する', () => {
  const g = arena({ hard: 1 }), h = g.hero;
  g.level = 30; g.rites = [['hp', 25], ['armor', 12]]; g.talents = { plate: 2, steady: 1 };
  wear(g, 'bow');
  const vest = wear(g, 'mail', 'body', { taint: 'weight', affixes: [['armor', 65]], virtues: ['stitch'] });
  const next = makeItem(g.rng, { level: 25, unique: 'thorncoat', source: 'starter' });
  g.addItem(next); g.refresh();
  h.hp = 177; h.buffs.stitch = 3;
  const initial = g.stats, params = g.params, seed = g.rng.state, kit = g.kit;
  const { stats, flags } = statsFor(g, { ...g.gear, body: next });
  expect(g.stats).toBe(initial); expect(g.params).toBe(params); expect(g.kit).toBe(kit);
  expect(g.gear.body).toBe(vest); expect(h.hp).toBe(177);
  expect(h.buffs.stitch).toBe(3); expect(g.rng.state).toBe(seed);
  expect(stats.hp).toBeGreaterThan(initial.hp);
  expect(stats.armor).toBeLessThan(initial.armor);
  expect(flags.heavyarmor).toBeUndefined();
  g.equip(next, 'body');
  expect(g.stats).toEqual(stats);
  expect(h.buffs.stitch).toBeUndefined();
  const f = foe(g, 'zombie', -64, 0, { level: g.level });
  const hp = h.hp;
  hurtHero(g, 70, 'blunt', f.x, f.y, { foe: f });
  expect(hp - h.hp).toBeCloseTo(70 * (1 - armorCut(stats.armor, g.level)));
});

test('合計の耐性と吸収が上限をまたぐ指輪。地金の値は残し、人物と同じ値で見積もる', () => {
  const g = arena();
  g.gear = {};
  wear(g, 'gauntlets', 'hands', { affixes: [['resist', 53], ['leech', 4.6]] });
  const old = wear(g, 'ring', 'ring1', { affixes: [] });
  const ring = { ...old, id: 97, affixes: [['resist', 11], ['leech', 1.2]] as typeof old.affixes };
  const next = statsFor(g, { ...g.gear, ring1: ring }).stats;
  expect(g.stats).toMatchObject({ resist: 53, leech: 4.6 });
  expect(next).toMatchObject({ resist: 60, leech: 5 });
  expect(itemTotals(ring).get('resist')).toBe(11);
  g.items.push(ring);
  g.equip(ring, 'ring1');
  expect(g.stats).toEqual(next);
  const still = statsFor(g, { ...g.gear, ring2: { ...ring, id: 98 } }).stats;
  expect(still.resist).toBe(next.resist);
  expect(still.leech).toBe(next.leech);
});

test('負担と軽減率を取り違えない。表示した額から比較の減少分を読むとゼロに戻る', () => {
  for (const k of ['cost', 'cdr'] as const) {
    expect(affixText(k, 6.85588)).toContain('-6.9%');
    expect(changeLabel(k)).toBe(k === 'cost' ? '消費気力軽減' : 'クールダウン短縮');
    expect(shownDelta(k, 0, 6.85588)).toBe(-6.9);
    expect(shownDelta(k, 9, 6.85588)).toBe(2.1);
    expect(changeUnit(k)).toBe('%');
  }
  for (const k of ['wpn', 'hp', 'regen', 'spiritHit', 'thorns', 'dodge'] as const) expect(changeUnit(k)).toBe('');
  for (const k of ['hpPct', 'leech', 'speed', 'dmg', 'critDmg', 'taken'] as const) expect(changeUnit(k)).toBe('%');
  expect(changeLabel('regen')).toBe('毎秒の自然回復');
});
