import { expect, test } from 'vitest';
import { newGame } from '../helpers/game';
import { Camera } from '../../src/render/camera';
import { applyCamera } from '../../src/capture/camera';
import { inspect } from '../../src/capture/inspect';
import { validateScene } from '../../src/capture/scene';
import { MissingSubject } from '../../src/capture/survey';
import { Timeline } from '../../src/capture/timeline';
import spear from '../../tools/capture/examples/spear.json';

test('見張りを選んで垣の内側に立たせると、役目の槍で垣を越えて突ける。前の騎士は NPC になる', () => {
  const g = newGame(), cam = new Camera(), old = g.heroRid;
  cam.w = 640; cam.h = 360;
  applyCamera(g, cam, { target: 'hero' }, 0);
  const id = spear.hero.residentId;
  const first = inspect(g, cam, { job: 'watchman', limit: 1 });
  expect(first.cast).toHaveLength(1);
  expect(first.cast![0]).toMatchObject({ id, job: 'watchman', sid: 1 });
  expect(inspect(g, cam).cast).toBeUndefined();
  expect(() => inspect(g, cam, { job: 'typo' })).toThrow(/inspect.job/);
  validateScene(spear);
  const t = new Timeline(g, spear);
  expect(g.heroRid).toBe(id);
  expect(g.homeSid).toBe(g.resident(id)!.sid);
  expect(g.npcs.filter(n => n.rid === old)).toHaveLength(1);
  expect(inspect(g, cam).hero).toMatchObject({ rid: id, weapon: 'spear', kind: 'watchman' });
  const b = g.buildings.find(b => b.type === 'hedge' && b.sid === spear.settlement)!;
  const point = t.save();
  while (t.state.tick < 45) t.step();
  expect(b.hp).toBe(b.maxHp);
  expect(t.state.events).toContainEqual(expect.objectContaining({ type: 'hit', actor: id, target: g.undead[0].id }));
  const again = Timeline.resume(point);
  while (again.state.tick < t.state.tick) again.step();
  expect(again.fingerprint()).toEqual(t.fingerprint());
});

test('旅の途中や負傷で倒れた人を交代候補に入れず、世代交代のシーンでは別の人を指定できない', () => {
  const g = newGame(), cam = new Camera();
  cam.w = 640; cam.h = 360;
  const target = g.resident(spear.hero.residentId)!;
  const current = () => inspect(g, cam, { job: 'watchman', limit: 200 }).cast!.some(c => c.id === target.id);
  for (const patch of [{ hp: 0 }, { hidden: true }, { age: 9 }, { trip: {} }, { down: {} }, { beast: 1 }, { alive: false }, { carrying: {} }, { task: { kind: 'haul' } }]) {
    const saved = { ...target };
    Object.assign(target, patch);
    expect(current()).toBe(false);
    expect(() => new Timeline(g, { name: '配役', duration: 2, hero: { residentId: target.id } })).toThrow(MissingSubject);
    for (const key of Object.keys(patch)) Reflect.deleteProperty(target, key);
    Object.assign(target, saved);
  }
  for (const residentId of [-1, true, 3.5, 'watchman']) {
    expect(() => validateScene({ ...spear, hero: { residentId } })).toThrow(/residentId/);
  }
  expect(() => validateScene({ ...spear, preset: 'grave' })).toThrow(/residentId/);
});
