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
    expect(dropSlot(1, slotInfo(1)!)).toBe(true); expect(readSlot(1)).toBeNull();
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

test('長旅の袋を開き直しても、細工の順と鍛えた数値、打ち直せる一枠を失わない', async () => {
  const { BASES, makeItem } = await import('../../src/game/gear');
  const { UNIQUE_IDS } = await import('../../src/game/uniques');
  const { tempered } = await import('../../src/game/craft');
  const { TAINT_IDS } = await import('../../src/game/taints');
  const g = new Game({ seed: 123456, origin: 'hunter' });
  g.enter('home');
  for (const unique of UNIQUE_IDS) g.addItem(makeItem(g.rng, { level: 22, unique }));
  for (const base of Object.keys(BASES)) {
    for (let i = 0; i < 64; i++) {
      const it = makeItem(g.rng, { level: 1 + i, base, rank: i % 3 });
      if (i % 3 === 2) { it.reworked = i % it.affixes.length; it.forged = i; }
      if (i % 5 === 0) it.taint = TAINT_IDS[i % TAINT_IDS.length];
      if (i % 7 === 0) { it.seen = true; it.lock = i % 2 === 0; }
      g.addItem(i % 4 ? it : tempered(it, it.level + 10));
    }
  }
  const original = JSON.stringify(g.items);
  const s = saveGame(g);
  expect(JSON.stringify(s.items).length).toBeLessThan(0.65 * original.length);
  const serialized = JSON.stringify(s);
  const verify = (saved: typeof s) => {
    const q = loadGame(saved)!;
    expect(q.items).toStrictEqual(JSON.parse(original));
    expect(q.itemSeq).toBe(g.itemSeq);
    return q;
  };
  const scratch = (game: Game) => {
    const it = game.items[0];
    it.affixes[0][1]++;
    it.virtues.length = 0;
    it.lock = true;
    game.items.pop();
  };
  scratch(g);
  scratch(verify(s));
  expect(JSON.stringify(s)).toEqual(serialized);
  verify(JSON.parse(serialized));
});

test('袋の中に読めない個体があれば、勝手にその品を捨てて旅を始めない', async () => {
  const { makeItem } = await import('../../src/game/gear');
  const { vi } = await import('vitest');
  const { readSlot, slotInfo } = await import('../../src/save-slots');
  const g = new Game({ seed: 53 });
  g.enter('home');
  g.addItem(makeItem(g.rng, { level: 2, rank: 1, base: 'bow' }));
  const d = saveGame(g);
  const write = vi.fn(), erase = vi.fn();
  vi.stubGlobal('localStorage', {
    getItem: () => JSON.stringify({ d, at: 121 }),
    setItem: write, removeItem: erase,
  });
  try {
    expect(readSlot(0)?.items).toEqual(g.items);
    d.items.push(d.items[0]);
    expect(readSlot(0)).toBeNull();
    d.items.pop();
    for (const q of [null, [], [1, 'bow', 1, 2, 1, ['???'], []], [1, 'sword', 2, 1, 100, [], []],
      [1, 'bow', 1, 3, 0, [], [], { reworked: 0 }], [1, 'sword', 2, 1, 0, [], [], { lock: 'false' }]]) {
      d.items[0] = q as typeof d.items[number];
      expect(slotInfo(0)).not.toBeNull();
      expect(readSlot(0)).toBeNull();
    }
    expect(write).not.toHaveBeenCalled();
    expect(erase).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

test('時刻が同じでも、古いタブや題の削除確認で別のタブの旅を潰さない', async () => {
  const { vi } = await import('vitest');
  const { writeSlot, readSlot, slotInfo, dropSlot, freeSlot, matchesSlot, changedSlot } = await import('../../src/save-slots');
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, val: string) => store.set(k, val),
    removeItem: (k: string) => store.delete(k),
  });
  const clock = vi.spyOn(Date, 'now').mockReturnValue(123);
  try {
    const a = new Game({ seed: 823, origin: 'watch' }); a.enter('home');
    expect(writeSlot(0, a)).toBe(true);
    const first = slotInfo(0)!, b = readSlot(0)!;
    expect(matchesSlot(0, first)).toBe(true);
    b.level = 19; b.refresh();
    expect(writeSlot(0, b)).toBe(true);
    expect(slotInfo(0)?.at).toBe(first.at);
    expect(changedSlot(0, a)).toBe(true);
    expect(changedSlot(0, b)).toBe(false);
    expect(matchesSlot(0, first)).toBe(false);
    expect(dropSlot(0, first)).toBe(false);
    a.level = 8; a.refresh();
    const conflict = vi.fn();
    expect(writeSlot(0, a, conflict)).toBe(false);
    expect(conflict).toHaveBeenCalledOnce();
    expect(readSlot(0)?.level).toBe(19);
    expect(freeSlot(0)).toBe(1);
    // 退避のボタンを押すまでの間に空き枠が埋まる。
    const torn = `lychgate.save.v${SAVE_VERSION}.1`;
    store.set(torn, '破損');
    expect(writeSlot(1, a)).toBe(false);
    expect(store.get(torn)).toBe('破損');
    expect(freeSlot(0)).toBe(2);
    expect(writeSlot(2, a)).toBe(true);
    expect(freeSlot(0)).toBe(-1);
    a.level++; a.refresh(); b.level++; b.refresh();
    expect(writeSlot(2, a)).toBe(true);
    expect(writeSlot(0, b)).toBe(true);
    expect(readSlot(0)?.level).toBe(20);
    expect(readSlot(2)?.level).toBe(9);
    const bad = slotInfo(1)!;
    store.set(torn, '別の記録');
    expect(dropSlot(1, bad)).toBe(false);
    expect(dropSlot(0, slotInfo(0)!)).toBe(true);
    expect(changedSlot(0, b)).toBe(true);
    expect(writeSlot(0, b)).toBe(false);
    expect(slotInfo(0)).toBeNull();
    expect(freeSlot(0)).toBe(-1);
  } finally { clock.mockRestore(); vi.unstubAllGlobals(); }
});
