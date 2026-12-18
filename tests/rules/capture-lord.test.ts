import { expect, test } from 'vitest';
import { newGame, place as placeHero } from '../helpers/game';
import { famishedSite, lordName, lordOf, plagueSite } from '../../src/game/expedition';
import { place, survey } from '../../src/capture/survey';
import { Timeline } from '../../src/capture/timeline';
import { FAMISHED_RES } from '../../src/art/figures';
import { hyena, HY_POSES } from '../../src/art/stack/hyena';
import { blob, BLOB_POSES } from '../../src/art/stack/blob';
import { lord, LD_POSES } from '../../src/art/stack/lord';
import type { Model } from '../../src/art/stack/kit';
import { SQ } from '../../src/render/stack';
import { inspect, project } from '../../src/capture/inspect';
import { actorPoint, applyCamera } from '../../src/capture/camera';
import { Camera } from '../../src/render/camera';
import { FAMISHED } from '../../src/game/undead';
import { validateScene } from '../../src/capture/scene';

// 各ボクセルを縦と横に最も大きく投影する角度で調べる。カメラが回転しても余白の計算に使える上限。
function bound<P extends string>(poses: [P, number][], model: (p: P, f: number) => Model, half: number) {
  let radius = 0;
  for (const [pose, frames] of poses) {
    if (pose === 'down') continue;
    for (let f = 0; f < frames; f++) {
      const m = model(pose, f);
      for (let i = 0; i < m.mat.length; i++) if (m.mat[i]) {
        const x = i % m.w + 0.5 - m.c, y = Math.floor(i / m.w) % m.d + 0.5 - m.c;
        const z = Math.floor(i / (m.w * m.d)) + 0.5;
        const d = Math.hypot(x, y);
        radius = Math.max(radius, d, Math.abs(z - half) + d * SQ);
      }
    }
  }
  return radius;
}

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
  const p = actorPoint(g, u, 0);
  // 中心点は見えても、大きな主の体は切れる。fit で引けば8方向すべてで余白が残る。
  applyCamera(g, cam, { target, frame: 0.44 }, 0);
  expect(project(cam, p).inFrame).toBe(true);
  expect(project(cam, p).edge).toBeLessThan(0);
  for (let angle = 22.5; angle < 360; angle += 45) {
    applyCamera(g, cam, { target: ['hero', target], frame: 0.44, angle, fit: true }, 0);
    expect(project(cam, p).edge).toBeGreaterThan(0.03);
    expect(project(cam, actorPoint(g, g.body, 0)).edge).toBeGreaterThan(0.03);
  }
  if (kind === 'famished') {
    const other = actorPoint(g, { ...u, form: undefined, boss: undefined }, 0);
    expect(bound(LD_POSES, lord, other.half)).toBeLessThan(other.extent!);
    for (const fed of [0, 4]) {
      expect(bound(HY_POSES, (pose, f) => hyena(pose, f, fed, FAMISHED_RES), p.half)).toBeLessThan(p.extent!);
    }
  } else {
    expect(bound(BLOB_POSES, (pose, f) => blob(pose, f, FAMISHED_RES), p.half)).toBeLessThan(p.extent!);
  }
  const replay = Timeline.resume(start);
  for (let i = 0; i < 30; i++) replay.step();
  expect(replay.fingerprint()).toEqual(t.fingerprint());

  // 一度浄化した後は、次の町の跡に主を置き直さない。
  g.siteState[site.id].everPurified = true;
  expect(survey(g, { kind })).toEqual([]);
  expect(() => place(g, kind)).toThrow(/survey/);
});
