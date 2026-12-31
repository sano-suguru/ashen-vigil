import { expect, test, vi } from 'vitest';
import { Game, SAVE_VERSION } from '../../src/game/game';
import { hurtHero } from '../../src/game/combat';
import { loadGame, saveGame, canSave } from '../../src/game/save';
import { affinity } from '../../src/game/matchup';
import { lastOpponent, wayBack } from '../../src/game/return-trip';
import { WORLD } from '../../src/game/places';
import { nearestPost } from '../../src/ui/return-trip';
import { olderSlots, slotInfo } from '../../src/save-slots';
import { run } from '../helpers/game';

test('主の所で倒れた後、装備と技を選び直す間だけ相手の素の弱点を比べられる', () => {
  const g = new Game({ seed: 42 });
  for (const id of ['home', 'high', 'quarry', 'quarrymid', 'quarrydeep']) g.enter(id);
  const f = g.foes.find(q => q.boss === 'foreman')!;
  g.flags['post:high'] = 1;
  g.hero.ghost = 0; g.hero.hp = 7; g.bag.iron = 9; g.xp = 13;
  const weapon = g.gear.weapon;
  f.cds.shatter = 5;
  expect(affinity(f, 'pierce')).toBe(0);
  hurtHero(g, 600, 'blunt', f.x, f.y, { foe: f });
  expect(canSave(g)).toBe(false);
  expect(g.lastFall).toMatchObject({ zone: 'quarrydeep', cause: { kind: 'foreman' }, type: 'blunt', dropped: true, replaced: false });
  expect(lastOpponent(g)).toBeUndefined();
  run(g, 185);
  expect(g.gear.weapon).toBe(weapon);
  expect(g.xp).toBe(13);
  expect(g.zone.id).toBe('home');
  expect(canSave(g)).toBe(true);
  const saved = loadGame(saveGame(g))!;
  for (const game of [g, saved]) {
    expect(lastOpponent(game)?.kind).toBe('foreman');
    expect(affinity(lastOpponent(game)!, 'pierce')).toBeCloseTo(-0.12);
    expect(affinity(lastOpponent(game)!, 'blunt')).toBeCloseTo(0.2);
    expect(wayBack(game)).toEqual(['home', 'high', 'quarry', 'quarrymid', 'quarrydeep']);
    expect(nearestPost(game)).toBe('high');
    game.flags['post:quarry'] = 1;
    expect(nearestPost(game)).toBe('quarry');
    game.enter('quarry', 'post');
    expect(lastOpponent(game)).toBeUndefined();
    expect(nearestPost(game)).toBeUndefined();
    expect(wayBack(game)).toEqual(['quarry', 'quarrymid', 'quarrydeep']);
    game.enter('quarrydeep');
    expect(game.drops.filter(d => d.key === 'lost')).toHaveLength(1);
    game.placeHero(game.lost!); game.foes = [];
    run(game, 1); run(game, 1, { use: true });
    expect(game.bag.iron).toBe(9);
    expect(game.lost).toBeNull();
    expect(wayBack(game)).toEqual([]);
  }
});

test('手ぶらで倒れた時と荷を落とした時を区別する。地面の火に敵の名を付けない', () => {
  const g = new Game({ seed: 703 });
  g.enter('home'); g.enter('field'); g.bag.wood = 31;
  g.heroDown(null); g.revive();
  const old = g.lost;
  g.enter('field'); g.hero.hp = 1; g.heroDot(300, 'fire');
  expect(g.lastFall).toMatchObject({ type: 'fire', dropped: false, replaced: false });
  expect(g.lastFall?.cause).toBeUndefined();
  g.revive();
  expect(g.lost).toBe(old);
  g.enter('field'); g.bag.iron = 7;
  g.heroDown(null); g.revive();
  expect(g.lastFall).toMatchObject({ dropped: true, replaced: true });
  expect(g.lost?.mats).toMatchObject({ iron: 7, wood: 0 });
  g.schedule(0); g.beginHorde();
  const hp = g.horde!.hp, max = g.horde!.max;
  g.heroDown(null); g.revive();
  expect(g.lastFall).toMatchObject({ raid: true, dropped: false, replaced: false });
  expect(g.horde!.hp).toBeCloseTo(hp - max * 0.22);
  expect(g.lost?.mats.iron).toBe(7);
});

test('歩いた土地からだけ道を引く。全ての土地に聖堂から歩く道がある', () => {
  const g = new Game({ seed: 21 }); g.enter('home');
  g.lost = { zone: 'quarrydeep', mats: { iron: 12, wood: 0, stone: 0, dust: 0 }, x: 0, y: 0 };
  g.flags['seen:high'] = g.flags['seen:quarrymid'] = 1;
  expect(wayBack(g)).toEqual([]);
  for (const id of Object.keys(WORLD)) g.flags['seen:' + id] = 1;
  for (const id of Object.keys(WORLD)) {
    g.lost.zone = id;
    const path = wayBack(g);
    expect(path[0], id).toBe('home');
    expect(path.at(-1), id).toBe(id);
    expect(new Set(path).size).toBe(path.length);
  }
});

test('旧版から何版空いても古い記録を検知する。読込も上書きもしない', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null });
  try {
    for (const key of ['lychgate.save.1', 'lychgate.save.v204.0', `lychgate.save.v${SAVE_VERSION - 1}.2`]) {
      store.set(key, '旧版の記録');
      expect(olderSlots()).toBe(true);
      expect([0, 1, 2].map(slotInfo)).toEqual([null, null, null]);
      expect(store.get(key)).toBe('旧版の記録');
      store.clear();
    }
    expect(olderSlots()).toBe(false);
  } finally { vi.unstubAllGlobals(); }
});
