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
  build(g, 'smithy', 2378, 1990, 0); g.level = 7; g.mods.add('wide'); g.points = 2; g.flags['slain:headsman'] = 1; g.enter('field'); g.bag.iron = 5; g.time = 100;
  const data = JSON.parse(JSON.stringify(saveGame(g))), q = loadGame(data)!;
  expect(q.zone.id).toBe('field'); expect(q.bag).toEqual(g.bag); expect(q.store).toEqual(g.store); expect(q.level).toBe(7); expect(q.gear).toEqual(g.gear); expect(q.structs.length).toBe(1); expect(q.flags['slain:headsman']).toBe(1); expect(q.mods.has('wide')).toBe(true); expect(q.time).toBe(100); expect(q.skillBar).toEqual(g.skillBar);
  q.enter('home'); expect(q.zone.fits(2378, 1990, 4)).toBe(false);
});

test('違う版のセーブは読まない。大群と主との戦いの間は保存しない', () => {
  const g = new Game({ seed: 5 }); g.enter('home'); const d = JSON.parse(JSON.stringify(saveGame(g))); expect(loadGame({ ...d, v: SAVE_VERSION - 1 })).toBeNull();
  g.schedule(0); g.beginHorde(); expect(canSave(g)).toBe(false);
});
