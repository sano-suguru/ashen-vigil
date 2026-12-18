import { expect, test } from 'vitest';
import { Timeline } from '../../src/capture/timeline';
import { validateScene } from '../../src/capture/scene';
import { newGame } from '../helpers/game';
import config from '../../tools/capture/scenes/hedge.json';

test('屍者が垣を叩く構えから撮り直しても、垣が破れ、騎士が斬り返す時刻と相手が一致する', () => {
  validateScene(config);
  const g = newGame(config.seed), t = new Timeline(g, config);
  const { id, sid, house, x, y } = g.buildings.find(b => b.type === 'hedge' && b.sid === config.settlement)!;
  while (t.state.tick < 20) t.step();
  const z = g.undead[0];
  expect(z).toMatchObject({ winding: true, targetKind: 'building', targetId: id });
  const point = t.save();
  while (t.state.tick < 90) t.step();
  const events = t.state.events.filter(e => !e.setup && (e.type === 'buildingBroken' || e.type === 'hit'));
  expect(events).toMatchObject([
    { type: 'buildingBroken', kind: 'hedge', target: id, sid, x, y, abstract: false },
    { type: 'hit', actor: g.heroRid, target: z.id },
  ]);
  expect(events[0].tick).toBeGreaterThan(point.state.tick);
  expect(events[1].tick).toBeGreaterThan(events[0].tick);

  const again = Timeline.resume(point);
  expect(again.game.building(id)).toMatchObject({ house, hp: 1 });
  expect(again.game.world.navOwner[g.world.cellOf(x, y)]).toBe(id);
  while (again.state.tick < t.state.tick) again.step();
  expect(again.fingerprint()).toEqual(t.fingerprint());
});
