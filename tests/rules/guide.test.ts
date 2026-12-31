import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { addStruct } from '../../src/game/base';
import { firstRoad, goal } from '../../src/game/goals';
import { walkingArrow } from '../../src/ui/north';
import { Camera } from '../../src/render/camera';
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

test('初めての旅では、墓にぶつかる直線を避け、灯、店、曲がりくねった東の道を案内する', () => {
  const g = new Game({ seed: 23520, origin: 'knight' });
  g.enter('home');
  const h = g.hero, z = g.zone, door = z.portals.find(p => p.to === 'field')!;
  expect(goal(g)).toContain('灯');
  const turn = firstRoad(g)!;
  expect(turn.x).toBe(z.mark('lamp').x);
  expect(turn.y).toBeGreaterThan(z.mark('lamp').y);
  expect(turn.y).toBeLessThan(h.y);
  const cam = new Camera();
  let last: number | undefined;
  // 0.4秒ごとに今の矢印のキーを押す。シードにより街道の外の茂みに突き当たっていた。
  for (let i = 0; i < 40; i++) {
    const target = firstRoad(g);
    if (!target) break;
    last = walkingArrow(h, target, cam.angle, last);
    const m = cam.screenDirToWorld(Math.cos(last), Math.sin(last));
    const x = h.x, y = h.y;
    run(g, 24, { mx: m.x, my: m.y });
    expect(Math.hypot(h.x - x, h.y - y)).toBeGreaterThan(12);
  }
  expect(g.near?.portal).toBe(door);
  expect(firstRoad(g)).toBeUndefined();
  run(g, 1, { use: true });
  expect(g.zone.id).toBe('field');
  g.enter('home');
  expect(firstRoad(g)).toBeUndefined();
});

test('倒れた時、聖堂に施設を建てた後は最初の道を示さない', () => {
  const g = new Game({ seed: 42 });
  g.enter('home');
  const h = g.hero;
  expect(firstRoad(g)).toBeDefined();
  h.dead = 2;
  expect(firstRoad(g)).toBeUndefined();
  h.dead = 0;
  addStruct(g, 'tower', h.x - 70, h.y, 0, 1);
  expect(firstRoad(g)).toBeUndefined();
});
