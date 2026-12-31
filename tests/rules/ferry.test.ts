import { expect, test } from 'vitest';
import { MARSHSET } from '../../src/world/land/marshset';
import { Flow } from '../../src/game/flow';
import { buildZone } from '../../src/game/places';
import { Game } from '../../src/game/game';
import { ORIGIN_IDS } from '../../src/game/origins';
import { loadGame, saveGame } from '../../src/game/save';
import { fitted, localPart } from '../../src/game/builds';
import { addStruct } from '../../src/game/base';
import { PLANS } from '../../tools/lib/bot';
import { Player } from '../../tools/lib/play';

test.each([5, 10, 29, 42, 9377])('水門 %i では船着きから鍵と番小屋の前へ出られ、畑に櫃が埋まらない', seed => {
  const z = buildZone('marsh', seed);
  expect(z.props.some(p => p.kind === 'farm')).toBe(false);
  const roof = z.props.find(p => p.kind === 'marshset' && p.variant === MARSHSET.lockhouse)!;
  const key = z.spots.find(p => p.id === 'key')!;
  const ferry = z.mark('lock');
  expect(z.blocksShot(roof.x, roof.y)).toBe(true);
  expect(z.fits(key.x, key.y, 6)).toBe(true);
  expect(z.fits(ferry.x, ferry.y, 5)).toBe(true);
  expect(Math.hypot(key.x - roof.x, key.y - roof.y)).toBeGreaterThan(50);
  const flow = new Flow(false, 60000), door = z.near(roof.x - 13, roof.y + 38, 6);
  flow.begin(z, ferry.x, ferry.y); flow.step(z, 1e9);
  expect(flow.dist(key.x, key.y)).toBeLessThan(65535);
  expect(flow.dist(door.x, door.y)).toBeLessThan(65535);
});

test.each(ORIGIN_IDS)('自動探索は舟から網を狙い、対岸に降りてから鍵を拾って帰る　%s', origin => {
  const g = new Game({ seed: 42, origin });
  g.enter('home');
  addStruct(g, 'spikes', 2290, 1980, 0, 2);
  g.enter('marsh');
  const p = new Player(g, PLANS.find(q => q.origin === origin && q.fam === g.family())!);
  // 出発点と上陸先の間に他の用事はない。水上で経路が取れずに完了した場合、対岸の鍵は残ってしまう。
  g.foes = [];
  g.zone.packs.length = 0;
  const spots = g.zone.spots;
  spots.splice(0, spots.length, ...spots.filter(s => s.kind === 'ferry' || s.id === 'key'));
  g.placeHero(g.zone.mark('pier'));
  const r = p.clear('marsh', 30);
  expect(r.done).toBe(true);
  expect(g.mechState.aboard).toBe(0);
  expect(g.flags['got:key']).toBe(1);
  expect(g.flags['salvage:marsh']).toBe(1);
  expect(p.bot.todo()).toHaveLength(0);
  const q = loadGame(saveGame(g))!;
  const b = q.structs.find(b => b.kind === localPart('marsh')!.kind)!;
  expect(b.level).toBe(2);
  expect(fitted(q, b.kind)).toBe(true);
});

test('葬列の鐘を目指す時は、狙いを決めた後に動いた分も追う', () => {
  const g = new Game({ seed: 42 });
  g.enter('city'); g.foes = [];
  const p = new Player(g, PLANS.find(q => q.id === 'counter')!);
  const bell = p.bot.todo().find(s => s.id === localPart('city')!.spot)!;
  const start = { ...bell };
  for (let i = 0; i < 118; i++) p.tick(null);
  expect(Math.hypot(bell.x - start.x, bell.y - start.y)).toBeGreaterThan(55);
  g.placeHero(g.zone.near(start.x, start.y));
  for (let i = 0; i < 300 && !fitted(g, 'holylamp'); i++) p.tick(bell, true, 10);
  expect(fitted(g, 'holylamp')).toBe(true);
  expect(p.bot.todo().some(s => s.id === bell.id)).toBe(false);
});
