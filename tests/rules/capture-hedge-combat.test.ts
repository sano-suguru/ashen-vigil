import { expect, test } from 'vitest';
import { Timeline } from '../../src/capture/timeline';
import type { Game } from '../../src/game/game';
import { hedgeless, planHedge } from '../../src/game/hedge';
import { campOf, newGame } from '../helpers/game';

function planAtHouse(g: Game) {
  const s = campOf(g), own = g.bOf(s);
  for (const h of hedgeless(own)) {
    const b = planHedge(g, s, h, own);
    if (b) return b;
  }
  throw new Error('垣を立てられる家がない');
}

test('屍者が垣を叩く構えから撮り直しても、垣が破れ、騎士が斬り返す時刻と相手が一致する', () => {
  const g = newGame();
  const { id, sid, house, x, y, maxHp } = planAtHouse(g);
  const t = new Timeline(g, {
    name: '垣の攻防', duration: 1.5, settlement: sid, time: 'noon', clearEnemies: true,
    buildings: [{ id, op: 'complete' }, { id, op: 'damage', amount: maxHp - 1 }],
    hero: { x, y: y + 10, facing: -90 },
    enemies: { x, y: y - 10, facing: 90, target: `building:${id}`, attackDelay: 0 },
    actions: [{ at: 0.8, aim: [x, y - 10], attack: true }],
  });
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
