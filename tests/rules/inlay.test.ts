import { expect, test } from 'vitest';
import { affixRoom, change, engrave, forgeCost, inlay, inlays, wishInlay, openWork, orders, temper } from '../../src/game/craft';
import { BASES, makeItem, plain, untouched } from '../../src/game/gear';
import { compatible, virtuesFor } from '../../src/game/properties';
import { fireWeapon } from '../../src/game/ballistics';
import { loadGame, saveGame } from '../../src/game/save';
import { Game } from '../../src/game/game';
import { arena, run, wear } from '../helpers/game';

test('どの部位の掘り出し物にも、重複・競合しない基本の細工を足せる。野にしかない細工は選べない', () => {
  const g = arena();
  g.store.dust = g.store.iron = 100000;
  for (const [base, b] of Object.entries(BASES)) {
    const known = orders(base).map(q => q.gift.id);
    const pool = virtuesFor(b.kind, undefined, b.fam);
    for (const v of pool) {
      const it = makeItem(g.rng, { base, level: 4, rank: 0 });
      it.virtues = [v.id]; g.addItem(it);
      const opts = inlays(it);
      expect(opts.length, base + '/' + v.id).toBeGreaterThan(0);
      expect(opts.map(o => o.id)).toEqual(known.filter(id => compatible(id, [v.id])));
      expect(opts.some(o => o.foundOnly)).toBe(false);
      const stock = { ...g.store };
      for (const q of pool) if (q.foundOnly || !compatible(q.id, [v.id])) expect(inlay(g, it, q.id)).toBe(false);
      expect(g.store).toEqual(stock);
      expect(inlay(g, it, opts[0].id)).toBe(true);
      expect(it.virtues).toEqual([v.id, opts[0].id]);
      expect(inlays(it)).toEqual([]);
      expect(it.seen).toBe(true);
      expect(untouched(it)).toBe(false);
    }
  }
});

test('持っていない品、無印の並、良品、逸品、固有、空きがない時は追加できず素材を取らない', () => {
  const g = arena();
  g.store.dust = g.store.iron = 100;
  const stock = { ...g.store };
  const it = wear(g, 'bow', 'weapon', { rank: 0, virtues: [], affixes: [] });
  const rng = g.rng.state;
  expect(plain(it)).toBe(true);
  expect(inlay(g, it, 'tripwire')).toBe(false);
  it.virtues = ['bank'];
  expect(inlay(g, { ...it }, 'tripwire')).toBe(false);
  for (const rank of [1, 2, 3]) {
    it.rank = rank;
    expect(inlay(g, it, 'tripwire')).toBe(false);
  }
  it.rank = 0;
  it.affixes = [['dmg', 2], ['crit', 4], ['pierce', 2], ['shot', 5]];
  expect(inlay(g, it, 'tripwire')).toBe(false);
  expect(g.store).toEqual(stock);
  expect(g.rng.state).toBe(rng);
});

test('弦の罠を足したバウンド弓は数値を一枠減らし、装備中なら次の射撃から弦を張る', () => {
  const g = arena(), { x, y } = g.hero;
  const it = wear(g, 'bow', 'weapon', { rank: 0, make: 1, virtues: ['bank'], affixes: [] });
  const cost = forgeCost(g);
  g.store.iron = cost.iron!; g.store.dust = cost.dust! - 1;
  expect(inlay(g, it, 'tripwire')).toBe(false);
  expect(g.store.iron).toBe(cost.iron);
  expect(affixRoom(it)).toBe(4);
  g.store.dust++;
  expect(inlay(g, it, 'tripwire')).toBe(true);
  expect(g.store).toMatchObject({ iron: 0, dust: 0 });
  expect(affixRoom(it)).toBe(3);
  expect(g.flag('v.bank') && g.flag('v.tripwire')).toBeTruthy();
  for (const step of [1, 2]) {
    const a = step === 1 ? 0 : Math.PI / 2;
    g.lastIntent = { ...g.lastIntent, ax: x + 160 * Math.cos(a), ay: y + 160 * Math.sin(a) };
    fireWeapon(g, step, a, { type: 'pierce', dmg: 18, basic: true, step }, 160, 1, 0);
    run(g, 32);
  }
  expect(g.wires).toHaveLength(1);
});

test('数値だけ打ち替え、レベルを上げ、保存しても、二つ目の細工は移せない。選んだ枠も戻らない', () => {
  const g = new Game({ seed: 42 }); g.enter('home');
  g.store.iron = g.store.dust = 9999;
  const it = makeItem(g.rng, { base: 'bow', rank: 0, level: 10, make: 1 });
  it.virtues = ['bank']; it.affixes = [['crit', 2]];
  g.addItem(it);
  expect(change(g, it, 0, 'steel')).toBe(true);
  expect(inlay(g, it, 'flame')).toBe(true);
  expect(engrave(g, it, 'fire')).toBe(true);
  expect(engrave(g, it, 'edge')).toBe(true);
  expect(engrave(g, it, 'edge')).toBe(false);
  g.level = 24;
  expect(temper(g, it)).toBe(true);
  const next = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  const same = next.items.find(q => q.id === it.id)!;
  expect(same).toMatchObject({ level: 24, make: 1, reworked: 0, virtues: ['bank', 'flame'] });
  expect(affixRoom(same)).toBe(1);
  expect(openWork(same)).toBe(false);
  expect(change(next, same, 1, 'edge')).toBe(false);
  expect(inlay(next, same, 'tripwire')).toBe(false);
});

test('組の片方から鍛えられる並は、最後の一手が実際に打てる品だけ。目印の順は問わない', () => {
  const g = arena();
  const bow = makeItem(g.rng, { base: 'bow', rank: 0, level: 11 });
  bow.virtues = ['bank'];
  const watch = { id: 'flame', pair: 'bank', family: 'bow' } as const;
  const flipped = { ...watch, id: 'bank', pair: 'flame' };
  g.addItem(bow); g.wish = watch;
  g.store.dust = g.store.iron = 1000;
  const before = JSON.stringify([g.store, g.items, g.rng.state]);
  expect(wishInlay(bow, watch)?.id).toBe('flame');
  expect(wishInlay(bow, flipped)?.id).toBe('flame');
  expect(wishInlay(bow, { ...watch, pair: undefined })).toBeUndefined();
  expect(wishInlay(bow, { ...watch, id: 'fork' })).toBeUndefined();
  expect(wishInlay(bow, { ...watch, family: 'rite' })).toBeUndefined();
  expect(wishInlay({ ...bow, virtues: ['flame'] }, watch)).toBeUndefined();
  expect(wishInlay({ ...bow, rank: 1 }, watch)).toBeUndefined();
  expect(wishInlay({ ...bow, affixes: [['crit', 2], ['hp', 3], ['resist', 2], ['speed', 4]] }, watch)).toBeUndefined();
  expect(wishInlay(bow, null)).toBeUndefined();
  expect(JSON.stringify([g.store, g.items, g.rng.state])).toEqual(before);
  expect(inlay(g, bow, wishInlay(bow, watch)!.id)).toBe(true);
  expect(wishInlay(bow, watch)).toBeUndefined();
  expect(bow.virtues).toEqual(['bank', 'flame']);
});
