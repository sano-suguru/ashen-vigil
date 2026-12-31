import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { FOES } from '../../src/game/foes';
import { startHorde } from '../../src/game/hordes';
import { hitFoe, stagger } from '../../src/game/combat';

function beetle() {
  const g = arena(), h = g.hero;
  wear(g, 'ring', 'ring1', { virtues: ['bite'] });
  h.hp = 10;
  const f = foe(g, 'beetle', 21, 0, { hp: 500 });
  f.think = 0;
  const hit = (skill = false) => hitFoe(g, f, {
    type: 'cut', dmg: 4, stop: 0, basic: !skill, skill: skill ? 'lunge' : undefined,
  }, h.x, h.y);
  return { g, h, f, hit };
}

test('骸喰い虫が噛みつきに来ても、技を当てる前に指輪から体力を得られない', () => {
  const { g, h, f, hit } = beetle();
  run(g, 2);
  expect(f.state).toBe('act');
  const before = h.hp;
  hit();
  expect(h.hp).toBe(before);
  hit(true);
  hit();
  expect(h.hp).toBeGreaterThan(before);
});

test('ライフスティールで出血させても虫の噛みつきを封じない', () => {
  const { g, f, hit } = beetle();
  hit(true);
  expect(f.bleedT).toBeGreaterThan(0);
  run(g, 2);
  expect(f.state).toBe('act');
  expect(g.tells.some(q => q.foe === f.id)).toBe(true);
});

test('落ちて来た光の降り注ぐ破片と、手甲の骨片には別々の待ちがある', () => {
  const g = arena(), h = g.hero;
  wear(g, 'gauntlets', 'hands', { virtues: ['shards'] });
  const f = foe(g, 'fallenstar', 118, 0);
  for (const m of FOES[f.kind].moves) if (m.id !== 'shards') f.delays.set(m.id, 9);
  f.think = 0;
  run(g, 2);
  const left = f.delays.get('shards')!;
  expect(left).toBeGreaterThan(3);
  stagger(g, f);
  for (let i = 0; i < 2; i++) hitFoe(g, f, { type: 'cut', dmg: 4, basic: true }, h.x, h.y);
  expect(g.shots.filter(s => s.look === 'bone' && s.team === 'hero')).toHaveLength(5);
  expect(f.delays.get('shards')).toBe(left);
});

test('宿した灯芯が大群を率いる時、炎の命中を火の鞭の使用と取り違えない', () => {
  const g = arena(), h = g.hero;
  g.homeZone = g.zone;
  g.zone.marks.set('lamp', { x: h.x, y: h.y });
  g.horde = startHorde(g, { day: 1, kind: 'herd', roads: [0, 1], lead: 'wickman', big: true });
  g.horde.spawnT = 60;
  const f = foe(g, 'wickman', 56, 0, { rank: 3 });
  f.boss = f.kind; f.horde = true; f.think = 0;
  for (const m of FOES[f.kind].moves) if (m.id !== 'flare') f.delays.set(m.id, 9);
  hitFoe(g, f, { type: 'fire', dmg: 12, stop: 0, basic: true }, h.x, h.y);
  run(g, 2);
  expect(f.cds.flare).toBeGreaterThan(0);
  expect(f.delays.get('flare')).toBeGreaterThan(1.5);
  expect(f.state).toBe('act');
});

test('技の再使用待ちと付着した効果は同じだけ止まり、主との仕切り直しで両方とも消える', () => {
  const g = arena(), f = foe(g, 'broodmother', 92, 0, { rank: 3 });
  f.boss = f.kind; f.stop = 2;
  f.delays.set('bite', 2);
  f.delays.set('bite', 1.75);
  f.cds.bite = 4;
  f.delays.recover = f.inSight = f.driven = f.spotted = f.reroute = 0.9;
  f.detour = { x: 0, y: 0, left: 0.9, stamp: g.zone.navStamp, steps: [] };
  const marks = () => [f.delays.recover, f.inSight, f.driven, f.spotted, f.reroute];
  run(g, 2);
  expect(f.delays.get('bite')).toBe(1.75);
  expect(f.cds.bite).toBe(4);
  expect(marks().every(t => t === 0.9)).toBe(true);
  expect(f.detour.left).toBe(0.9);
  run(g, 1);
  expect(f.cds.bite).toBeLessThan(4);
  for (const t of marks()) expect(0.9 - t).toBeCloseTo(4 - f.cds.bite);
  expect(f.cds.bite - f.delays.get('bite')!).toBeCloseTo(2.25);
  g.bossReset(f);
  expect(f.delays.get('bite')).toBeUndefined();
  expect(f.cds.bite).toBeUndefined();
  expect(marks().every(t => t === 0)).toBe(true);
  expect(f.detour).toBeUndefined();
});
