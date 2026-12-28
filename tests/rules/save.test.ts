// セーブとロード、再現性：同じシードと同じ操作なら同じ結果になる（設計書「技術」）。
import { expect, test } from 'vitest';
import { Game, SAVE_VERSION } from '../../src/game/game';
import { canSave, loadGame, saveGame } from '../../src/game/save';
import { build } from '../../src/game/base';
import { Bot, PLANS } from '../../tools/lib/bot';

const print = (g: Game): string => JSON.stringify([g.tick, g.day, g.time, g.zone.id, g.hero.x, g.hero.y, g.hero.hp, g.level, g.xp, g.bag, g.store, g.rng.state, g.foes.map((f) => [f.kind, f.x, f.y, f.hp]), g.items, g.gear, g.flags]);

test('同じシードと同じ操作なら、最後の値まで同じになる', () => {
  const play = (): string => { const g = new Game({ seed: 21 }), b = new Bot(g, PLANS[0]); g.enter('home'); g.enter('gallows'); for (let i = 0; i < 60 * 40; i++) { if (i % 60 === 0) b.outfit(); g.update(b.step(b.todo()[0] ?? null, true)); } expect(g.tally.kills).toBeGreaterThan(0); return print(g); };
  expect(play()).toBe(play());
});

test('保存して読み込むと、装備・技・本拠地・印・時刻が戻る', () => {
  const g = new Game({ seed: 5, origin: 'hunter' }); g.enter('home'); g.store = { wood: 300, stone: 300, iron: 300, dust: 300 };
  build(g, 'smithy', 2378, 1990, 0); g.level = 7; g.gear.weapon!.virtues = ['retort', 'reflect']; g.points = 2; g.flags['slain:headsman'] = 1; g.enter('field'); g.bag.iron = 5; g.time = 100;
  const data = JSON.parse(JSON.stringify(saveGame(g))), q = loadGame(data)!;
  expect(q.zone.id).toBe('field'); expect(q.bag).toEqual(g.bag); expect(q.store).toEqual(g.store); expect(q.level).toBe(7); expect(q.gear).toEqual(g.gear); expect(q.structs.length).toBe(1); expect(q.flags['slain:headsman']).toBe(1); expect(q.gear.weapon!.virtues).toEqual(['retort', 'reflect']); expect(q.time).toBe(100); expect(q.skillBar).toEqual(g.skillBar);
  q.enter('home'); expect(q.zone.fits(2378, 1990, 4)).toBe(false);
});

test('違う版のセーブは読まない。大群と主との戦いの間は保存しない', () => {
  const g = new Game({ seed: 5 }); g.enter('home'); const d = JSON.parse(JSON.stringify(saveGame(g))); expect(loadGame({ ...d, v: SAVE_VERSION - 1 })).toBeNull();
  g.schedule(0); g.beginHorde(); expect(canSave(g)).toBe(false);
});
test('初期装備と、保存した時に地面にあった二つの品を別々に保護・分解できる', async () => {
  const { makeItem } = await import('../../src/game/gear');
  const g = new Game({ seed: 98, origin: 'knight' });
  g.enter('home');
  const first = g.itemSeq;
  for (const base of ['bow', 'spear']) g.dropItem(g.hero.x, g.hero.y, makeItem(g.rng, { base, level: 2, rank: 2 }));
  const data = saveGame(g);
  expect(g.itemSeq).toBe(first); expect(g.drops).toHaveLength(2);
  const q = loadGame(data)!;
  q.items[0].lock = true; const firstLoot = q.items[0];
  q.equip(q.items[1]); q.addItem(makeItem(q.rng, { base: 'mace', level: 3, rank: 1 }));
  const all = [...q.items, ...Object.values(q.gear)];
  expect(new Set(all.map(x => x!.id)).size).toBe(all.length);
  q.salvage(firstLoot); expect(q.items).toContain(firstLoot);
  q.salvage(q.items.find(i => i.base === 'sword')!); expect(q.items).toHaveLength(2);
  expect(q.items.find(i => i.lock)).toBe(firstLoot);
});

test('保存と明示的な消去は今の版の枠だけを触る', async () => {
  const { vi } = await import('vitest'), { writeSlot, readSlot, dropSlot, slotInfo } = await import('../../src/save-slots');
  const old = ['lychgate.save.1', 'lychgate.save.v203.1', 'ashen.save', 'vigil'];
  const store = new Map(old.map(k => [k, '旧記録']));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, val: string) => store.set(k, val),
    removeItem: (k: string) => store.delete(k),
  });
  try {
    const g = new Game({ seed: 58, origin: 'watch' }); g.enter('home');
    expect(slotInfo(1)).toBeNull();
    expect(writeSlot(1, g)).toBe(true);
    expect(slotInfo(1)?.line).toContain('近衛兵');
    expect(readSlot(1)?.seed).toBe(58);
    dropSlot(1); expect(readSlot(1)).toBeNull();
    expect([...store.keys()]).toEqual(old);
    expect(old.map(k => store.get(k))).toEqual(old.map(() => '旧記録'));
  } finally { vi.unstubAllGlobals(); }
});

test('保存先が一杯なら古い記録を消さない。空きができれば同じ枠へ書き直せる', async () => {
  const { vi } = await import('vitest'), { writeSlot, readSlot } = await import('../../src/save-slots');
  let full = false;
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem(k: string, val: string) {
      if (full) throw new Error('QuotaExceededError');
      store.set(k, val);
    },
  });
  try {
    const g = new Game({ seed: 164, origin: 'knight' }); g.enter('home');
    expect(writeSlot(0, g)).toBe(true);
    const original = [...store];
    g.level = 4; g.refresh();
    full = true;
    expect(writeSlot(0, g)).toBe(false);
    expect([...store]).toEqual(original);
    expect(readSlot(0)?.level).toBe(1);
    full = false;
    expect(writeSlot(0, g)).toBe(true);
    expect(readSlot(0)?.level).toBe(4);
  } finally { vi.unstubAllGlobals(); }
});

test('壊れた記録と読み出しを拒まれた記録を空き枠として勧めない', async () => {
  const { vi } = await import('vitest'), { readSlot, slotInfo } = await import('../../src/save-slots');
  const bad = ['{"d":', JSON.stringify({ at: 8, d: { v: SAVE_VERSION, s: {} } }), JSON.stringify({ at: 8, d: { v: SAVE_VERSION - 1 } })];
  let current: string | null = null;
  const write = vi.fn(), erase = vi.fn();
  vi.stubGlobal('localStorage', {
    getItem: () => { if (current === 'refuse') throw new Error('SecurityError'); return current; },
    setItem: write, removeItem: erase,
  });
  try {
    expect(slotInfo(1)).toBeNull();
    for (current of bad) {
      expect(slotInfo(1)?.problem).toBe('damaged');
      expect(readSlot(1)).toBeNull();
    }
    current = 'refuse';
    expect(slotInfo(1)?.problem).toBe('access');
    expect(readSlot(1)).toBeNull();
    expect(write).not.toHaveBeenCalled(); expect(erase).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});
