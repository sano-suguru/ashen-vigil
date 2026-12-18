import { expect, test } from 'vitest';
import { newGame, place as placeHero } from '../helpers/game';
import { famishedSite, lordName, lordOf, plagueSite } from '../../src/game/expedition';
import { place, survey } from '../../src/capture/survey';
import { Timeline } from '../../src/capture/timeline';
import { inspect } from '../../src/capture/inspect';
import { applyCamera } from '../../src/capture/camera';
import { Camera } from '../../src/render/camera';
import { FAMISHED } from '../../src/game/undead';
import { validateScene } from '../../src/capture/scene';

test('骸を食らう飢えの獣の出現と、近づいて起こした瞬間を区別する', () => {
  const g = newGame(), s = famishedSite(g)!;
  const t = new Timeline(g, { name: '飢えの町', duration: 3, place: 'famished', time: 'noon', hero: { dy: FAMISHED.see - 30 } });
  for (let i = 0; i < 18; i++) t.step();
  const u = lordOf(g, s.id)!;
  expect(inspect(g, new Camera(), { target: `enemy:${u.id}` }).subject).toMatchObject({ form: 'famished', action: 'feed' });
  expect(t.state.events.some(e => e.type === 'spawn' && e.actor === u.id)).toBe(true);
  expect(t.state.events.some(e => e.type === 'lordAwake')).toBe(false);
  placeHero(g, u.x, u.y + 50);
  t.step();
  expect(t.state.events.filter(e => e.type === 'lordAwake')).toMatchObject([{ tick: 19, actor: u.id, kind: 'famished' }]);
});

test.each(['famished', 'plague'] as const)('主の系統 %s を下見し、本物の主が起きた瞬間を保存して再生する', kind => {
  const g = newGame();
  const site = (kind === 'famished' ? famishedSite(g) : plagueSite(g))!;
  const at = { x: site.sourceX, y: site.sourceY };
  const rng = g.rng.state;
  expect(survey(g, { kind })).toMatchObject([{ id: kind, name: lordName(g, site), ...at }]);
  expect(place(g, kind)).toEqual(at);
  expect(g.rng.state).toBe(rng);
  const scene = {
    name: kind, duration: 2, place: kind, time: 'noon', hero: { dy: 60 },
    camera: { target: ['hero', kind] }, expect: { events: ['lordAwake'] },
  };
  validateScene(scene);
  const t = new Timeline(g, scene);
  expect(lordOf(g, site.id)).toBeUndefined();
  const start = t.save();
  for (let i = 0; i < 30; i++) t.step();
  const u = lordOf(g, site.id)!;
  const awake = t.state.events.filter(e => e.type === 'lordAwake');
  expect(awake).toMatchObject([{ actor: u.id, kind }]);
  expect(awake[0].tick).toBeGreaterThan(0);
  const cam = new Camera(), target = `enemy:${u.id}`;
  cam.h = 360; cam.w = 640;
  applyCamera(g, cam, { target }, 0);
  expect(inspect(g, cam, { target }).subject).toMatchObject({
    kind: 'sourcelord', form: kind, screen: { inFrame: true },
  });
  const replay = Timeline.resume(start);
  for (let i = 0; i < 30; i++) replay.step();
  expect(replay.fingerprint()).toEqual(t.fingerprint());

  // 一度浄化した後は、次の町の跡に主を置き直さない。
  g.siteState[site.id].everPurified = true;
  expect(survey(g, { kind })).toEqual([]);
  expect(() => place(g, kind)).toThrow(/survey/);
});
