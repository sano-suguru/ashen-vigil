import { expect, test } from 'vitest';
import { Timeline } from '../../src/capture/timeline';
import { validateScene } from '../../src/capture/scene';
import { newGame } from '../helpers/game';
import { Camera } from '../../src/render/camera';
import { Renderer } from '../../src/render/renderer';
import { applyCamera } from '../../src/capture/camera';
import { measure } from '../../src/capture/inspect';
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

test('垣と重なる脚と、さらに別の建物に重なる頭や胴を区別できる', () => {
  validateScene(config);
  const g = newGame(config.seed);
  new Timeline(g, config);
  const cam = new Camera();
  cam.w = 640; cam.h = 360;
  applyCamera(g, cam, { target: 'hero', angle: 112.5, frame: 0.32 }, 0);
  const renderer: Renderer = Object.assign(Object.create(Renderer.prototype), { cam });
  const screen = () => measure(g, cam, renderer).hero.screen;
  expect(screen()).toMatchObject({ occlusion: 'possible', covered: ['legs'] });
  const paneHidden: Renderer['paneHidden'] = (game, p, chapel, trees, probe) => {
    // 垣で一部だけ遮られた後も、手前にあるほかの建物を調べる。
    if (renderer.paneHidden(game, p, chapel, trees, probe)) return true;
    return probe!('building:0', 'house', 0, p, 0, 2);
  };
  expect(measure(g, cam, { paneHidden }).hero.screen).toMatchObject({ covered: ['head', 'torso', 'legs'] });
});
