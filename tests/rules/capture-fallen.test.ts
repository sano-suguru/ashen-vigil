import { expect, test } from 'vitest';
import { restore, snapshot } from '../../src/capture/checkpoint';
import { inspect } from '../../src/capture/inspect';
import { place, survey } from '../../src/capture/survey';
import { Timeline } from '../../src/capture/timeline';
import { isRemnant, isStanding } from '../../src/game/buildings';
import { clearStep, remnantsOf } from '../../src/game/fallen';
import * as R from '../../src/game/residents';
import { Camera } from '../../src/render/camera';
import { newGame } from '../helpers/game';

test('経路探索に失敗して片付けを中断した住民は、復元後も別の残骸を選ぶ', () => {
  const g = newGame(), s = g.settlements[0];
  const r = g.rOf(s).find(r => r.age >= 15 && r.id !== g.heroRid && r.job !== 'knight')!;
  g.detailed = new Set([s.id]);
  g.clock.t = 30;
  g.corpses.length = 0;
  r.job = 'gatherer';
  r.task = null;
  r.inside = null;
  r.x = s.x + 120;
  r.y = s.y;
  R.update(g, 1 / 60);
  const t = g.resident(r.id)!.task!;
  expect(t).toMatchObject({ kind: 'clear', phase: 0 });
  r.path = [];
  r.pathFor = `${Math.round(t.x)},${Math.round(t.y)},${g.world.navVersion}`;
  r.pathFail = 3;
  R.update(g, 1 / 60);
  expect(r.task).toBeNull();
  const replay = restore(snapshot(g));
  R.update(g, 1 / 60);
  R.update(replay, 1 / 60);
  const next = g.resident(r.id)!.task!;
  expect(next.kind).toBe('clear');
  expect(next.targetId).not.toBe(t.targetId);
  expect(replay.resident(r.id)!.task).toMatchObject({ kind: next.kind, targetId: next.targetId });
});

test('焼け跡と荷車は撮影対象になるが、集落の建物数・種類と minBuildings からは除く', () => {
  const g = newGame(), s = g.settlements[0];
  const remnants = remnantsOf(g, s);
  const standing = g.bOf(s).filter(b => !isRemnant(b.type) && isStanding(b));
  expect(survey(g, { kind: 'village', limit: 100 }).find(p => p.sid === s.id)).toMatchObject({
    buildings: standing.length, types: [...new Set(standing.map(b => b.type))], remnants: remnants.length,
  });
  expect(survey(g, { kind: 'village', minBuildings: standing.length + 1 }).some(p => p.sid === s.id)).toBe(false);
  const spots = survey(g, { kind: 'remnant', limit: 100 });
  expect(spots).toHaveLength(remnants.length);
  const b = remnants.find(b => b.type === 'burnthouse')!;
  const id = `building:${b.id}`;
  expect(spots.find(p => p.id === id)).toMatchObject({ x: b.x, y: b.y, sid: s.id });
  expect(place(g, id)).toEqual({ x: b.x, y: b.y });
  expect(inspect(g, new Camera(), { target: id }).subject).toMatchObject({ kind: b.type, left: b.left });
});

test('残骸への修復と攻撃をエラーにする', () => {
  const g = newGame(), id = remnantsOf(g, g.settlements[0])[0].id;
  const base = { name: '焼け跡', duration: 1 };
  expect(() => new Timeline(g, { ...base, buildings: [{ id, op: 'repair' }] })).toThrow(/残骸/);
  expect(() => new Timeline(g, { ...base, enemies: { count: 1, target: `building:${id}` } })).toThrow(/残骸/);
});

test('片付けと弔いの進捗をリプレイの比較対象に含める', () => {
  const g = newGame(), s = g.settlements[0];
  const t = new Timeline(g, { name: '復興', duration: 1 });
  const b = remnantsOf(g, s).find(b => b.left?.wood)!;
  const before = t.fingerprint();
  b.left!.wood! -= 1;
  expect(t.fingerprint()).not.toEqual(before);
  const less = t.fingerprint();
  s.clearWork = (s.clearWork ?? 0) + 1;
  expect(t.fingerprint()).not.toEqual(less);
  const after = t.fingerprint();
  g.corpses[0].work = (g.corpses[0].work ?? 0) + 1;
  expect(t.fingerprint()).not.toEqual(after);
});

test('最後の資材を回収した時点で残骸の撤去を一度記録する', () => {
  const g = newGame(), s = g.settlements[0];
  const t = new Timeline(g, { name: '撤去', duration: 1 });
  const b = remnantsOf(g, s).find(b => b.left?.wood)!;
  b.left = { wood: 2 };
  const removals = () => t.state.events.filter(e => e.type === 'remnantCleared');
  clearStep(g, b, 1);
  expect(removals()).toHaveLength(0);
  clearStep(g, b, 1);
  expect(removals()).toMatchObject([{ target: b.id, sid: s.id, kind: b.type, x: b.x, y: b.y }]);
  expect(g.building(b.id)).toBeUndefined();
});
