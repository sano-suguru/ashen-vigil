import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { practiced, promptFor, taught } from '../../src/game/guide';
import { makeItem } from '../../src/game/gear';
import { loadGame, saveGame } from '../../src/game/save';
import { arena, foe, run } from '../helpers/game';

test('通常攻撃を出して記録し直しても、回避と盾の扱いをまだ知らなければ戦いの間に伝える', () => {
  const a = new Game({ seed: 42, origin: 'knight' });
  a.enter('field'); a.foes = [];
  run(a, 3, { attack: true });
  practiced(a);
  expect(a.flags['hint:attack']).toBe(1);
  const g = loadGame(JSON.parse(JSON.stringify(saveGame(a))))!;
  g.foes = [];
  foe(g, 'zombie', 68);
  expect(promptFor(g)?.id).toBe('dodge');
  taught(g, 'dodge');
  expect(promptFor(g)?.id).toBe('shield');
  taught(g, 'shield');
  expect(promptFor(g)?.id).toBe('skill');
  taught(g, 'skill');
  expect(promptFor(g)).toBeUndefined();
});

test('見えない待ち伏せや遠くの追跡で戦闘の案内を出さず、のけぞりの最中に袋を勧めない', () => {
  const g = arena({ origin: 'hunter' });
  taught(g, 'move');
  const bow = makeItem(g.rng, { base: 'bow', level: 2, rank: 1 });
  g.items.push(makeItem(g.rng, { base: 'sword', level: 2, rank: 1 }), bow);
  const f = foe(g, 'zombie', 85);
  f.hidden = true;
  expect(promptFor(g)?.item).toBe(bow);
  f.hidden = false;
  for (const kind of ['act', 'stagger', 'rise', 'chase'] as const) {
    f.state = kind;
    expect(promptFor(g)?.id).toBe('attack');
  }
  taught(g, 'attack'); taught(g, 'dodge');
  expect(promptFor(g)?.id).toBe('skill');
  g.hero.hp = 1;
  expect(promptFor(g)?.id).toBe('flask');
  g.hero.hp = g.stats.hp;
  f.x += 1000;
  expect(promptFor(g)?.item).toBe(bow);
});

test('旅に出たら地図、武器の二つ目の技を習う頃に技の入れ替えを案内する', () => {
  const g = new Game({ seed: 71 });
  g.enter('field'); g.foes = [];
  expect(promptFor(g)?.id).toBe('move');
  taught(g, 'move');
  expect(promptFor(g)?.id).toBe('map');
  taught(g, 'map');
  expect(promptFor(g)).toBeUndefined();
  g.level = 3;
  expect(promptFor(g)?.id).toBe('skills');
});
