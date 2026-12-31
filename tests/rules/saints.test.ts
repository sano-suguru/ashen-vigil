import { expect, test } from 'vitest';
import { ALTAR_STEP, offering } from '../../src/world/land/belongings';
import { Game } from '../../src/game/game';
import { mechOf } from '../../src/game/mechanisms';
import { spot } from '../../src/game/paths/wayside';
import { vigilSeat } from '../../src/game/paths/saints';
import { onBossDead, spotLook, spotShown, useSpot } from '../../src/game/spots';
import { loadGame, saveGame } from '../../src/game/save';

function at(id: string) { const g = new Game({ seed: 22 }); g.enter('home'); g.enter(id); return g; }
const press = (g: Game, id: string) => useSpot(g, spot(g, id));
const guard = (g: Game, name: string) => g.foes.filter(q => g.zone.packs[q.pack - 1]?.guard === name);
const open = (g: Game, name: string) => g.zone.props.find(p => p.tag === 'saint:' + name)?.low ?? false;

test.each(['helm', 'lamp', 'sword'])('地下墓所の %s。遺品一つで門が開く。対応する棺だけが初めから開く', name => {
  const g = at('crypt'), list = ['helm', 'lamp', 'sword'], i = list.indexOf(name);
  const table = spot(g, 'altar' + i);
  expect(g.zone.props.find(p => p.kind === 'altar' && p.x === table.x && p.y === table.y - ALTAR_STEP)).toBeDefined();
  expect(spotLook(g, table)).toEqual(offering(i, true));
  press(g, 'altar' + i); expect(g.flags['crypt/open']).toBeUndefined();
  press(g, 'relic' + i);
  expect(spotLook(g, spot(g, 'relic' + i))).toBeUndefined();
  press(g, 'altar' + i);
  expect(spotLook(g, table)).toEqual(offering(i));
  expect(g.flags['crypt/open']).toBe(1); expect(open(g, name)).toBe(true);
  expect(guard(g, 'thief:' + i)).toHaveLength(0);
  const z = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(z.zone.id).toBe('crypt');
  for (const k of list) expect(open(z, k)).toBe(k === name);
  expect(spotShown(z, spot(z, 'altar' + i))).toBe(false);
  expect(spotLook(z, spot(z, 'altar' + i))).toEqual(offering(i));
});

test('別の名に戻すと棺が残る。元の台に同じ品を戻せず、同じ荷を何度も取れない', () => {
  const g = at('crypt');
  press(g, 'relic0');
  expect(spot(g, 'altar1').label).toContain('墓荒らし');
  press(g, 'altar1');
  expect(open(g, 'helm')).toBe(false); expect(open(g, 'lamp')).toBe(false);
  expect(g.flags['crypt/open']).toBe(1);
  press(g, 'altar0'); expect(g.flags['crypt/altar0']).toBeUndefined();
  const thieves = guard(g, 'thief:1');
  expect(thieves.length).toBeGreaterThan(0);
  for (const f of thieves) { f.hp = 0; f.state = 'dead'; g.onFoeDead(f); }
  expect(g.drops.filter(d => d.item)).toHaveLength(1);
  g.enter('home'); g.enter('crypt');
  expect(guard(g, 'thief:1')).toHaveLength(0);
  expect(spot(g, 'altar1').look).toEqual(spot(g, 'relic0').look);
});

test('弔鐘には宿した土地からだけ追っ手が来る。弔った灯は番人の前で自分から近づいた時だけ一度働く', () => {
  const g = at('home');
  g.flags['bound:lampkeeper'] = g.flags['buried:manor'] = 1;
  g.enter('cathedral');
  expect(spot(g, 'vespers').label).toContain('1組');
  press(g, 'vespers');
  expect(guard(g, 'march:0')).toHaveLength(0);
  expect(guard(g, 'march:1')).toHaveLength(3);
  expect(guard(g, 'march:2')).toHaveLength(0);
  const point = vigilSeat(g, 2);
  g.hero.x = point.x; g.hero.y = point.y; g.tick = 100;
  const advance = () => mechOf('cathedral')!.tick!(g, 1 / 60);
  advance(); expect(g.hero.ward).toBe(0);
  const bishop = g.foes.find(f => f.boss === 'bishop')!;
  expect(g.flags['cathedral/open']).toBeUndefined();
  onBossDead(g, bishop); expect(g.flags['cathedral/open']).toBe(1);
  g.boss = g.foes.find(f => f.boss === 'firstkeeper')!;
  advance(); expect(g.hero.ward).toBeGreaterThan(0);
  g.hero.ward = 0; advance(); expect(g.hero.ward).toBe(0);
  expect(g.flags['cathedral/spent2']).toBe(1);
  expect(g.flags['cathedral/seat1']).toBeUndefined();
});
