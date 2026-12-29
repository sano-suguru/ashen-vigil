import { test, expect } from 'vitest';
import { foe, learn, run, wear, poolAt } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { quiver, crossing } from '../../src/game/javelins';
import { forecast } from '../../src/game/skill-forecast';
import { hitFoe } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';

const launch = (i: number) => ({ skills: +!i, ax: 2361, ay: 2048 });
const dummy = { hp: 1e6, still: true };

test('飛行中に最後の槍を呼び戻し、戻る間に横へ歩く。空の手元から四本目が出ない', () => {
  const g = heirloom('spear');
  learn(g, 'hurl');
  for (let n = 1; n < 4; n++) {
    run(g, 24, launch);
    expect(quiver(g, g.params[0]!)).toEqual({ n, max: 3 });
    expect(g.shots.filter(s => s.plant)).toHaveLength(1);
  }
  expect(g.stuck).toHaveLength(2);
  run(g, 9, launch);
  expect(g.stuck).toHaveLength(0);
  expect(g.shots).toHaveLength(3);
  expect(g.shots.every(s => s.back && s.vx < 0)).toBe(true);
  const target = foe(g, 'zombie', 25, 36, dummy);
  run(g, 55, { my: 1 });
  expect(g.stuck).toHaveLength(0);
  expect(g.shots).toHaveLength(0);
  expect(target.hp).toBeLessThan(target.max);
});

test('槍呼びの一投で手前の一体に三本は当たらない。奥で分かれた三列をそれぞれ刺す', () => {
  const g = heirloom('spear', 'tether');
  const row = [foe(g, 'zombie', 34, 0, dummy), ...[-48, 0, 48].map(y => foe(g, 'zombie', 200, y, dummy))];
  const hits = row.map(() => 0);
  g.probe = (f, h) => { if (h?.skill === 'hurl') hits[row.indexOf(f)]++; };
  run(g, 49, launch);
  expect(hits).toEqual([1, 1, 1, 1]);
  expect(g.stuck).toHaveLength(3);
  run(g, 49, launch);
  expect(hits).toEqual([2, 2, 2, 2]);
});

test('銅貨を狙うと六本あっても渡る一打を表示し、外すと束ねる六本を表示する', () => {
  const g = heirloom('spear', 'tether', 'farecoin');
  run(g, 51, launch);
  // 一投目と同じ所を狙うと六本揃う前に渡ってしまう。
  run(g, 51, i => ({ ...launch(i), ay: 1765 }));
  expect(g.stuck).toHaveLength(6);
  const q = g.stuck[1];
  g.lastIntent.ax = 1870;
  expect(forecast(g, 'hurl').count).toBe(6);
  g.lastIntent.ax = q.x; g.lastIntent.ay = q.y;
  const next = forecast(g, 'hurl');
  expect(next.count).toBe(1);
  expect(next.throwNext?.passage?.spear).toBe(q);
  const f = foe(g, 'zombie', 154, 0, dummy);
  const hits: number[] = [];
  g.probe = (target, h) => { if (target === f && h?.skill === 'hurl') hits.push(h.dmg); };
  run(g, 21, i => ({ ax: q.x, ay: q.y, skills: +!i }));
  expect(hits).toHaveLength(1);
  expect(hits[0]).toBeCloseTo(next.near);
  expect(g.stuck).toHaveLength(5);
  expect(g.hero.x).toBeCloseTo(next.throwNext!.passage!.p.x);
  expect(g.hero.y).toBeCloseTo(next.throwNext!.passage!.p.y);
});

test('六本は照準で二度まで突き、束ねた一撃だけが主人公へ向かう', () => {
  const g = heirloom('spear', 'tether');
  run(g, 51, launch);
  run(g, 51, launch);
  expect(g.stuck).toHaveLength(6);
  const f = foe(g, 'armor', 230, 115, dummy);
  const line = foe(g, 'zombie', 76, 38, dummy);
  g.takeFx();
  run(g, 69, i => ({ ax: f.x, ay: f.y, skills: +!i }));
  expect(g.stuck).toHaveLength(0);
  const hit = g.takeFx();
  expect(hit.filter(e => e.k === 'gather')).toHaveLength(1);
  expect(hit.filter(e => e.k === 'bundle')).toHaveLength(1);
  expect(hit.filter(e => e.id === f.id && e.k === 'hit')).toHaveLength(3);
  expect(hit.filter(e => e.id === line.id && e.k === 'hit')).toHaveLength(1);
  expect(g.shots).toHaveLength(0);
});

test('渡しの先を一本選ぶと、残った五本はそのまま。もう一度投げると空いた一本だけを補う', () => {
  const g = heirloom('spear', 'tether', 'farecoin'), h = g.hero;
  run(g, 50, launch);
  run(g, 50, i => ({ ...launch(i), ay: 1765 }));
  const q = g.stuck[1];
  expect(crossing(g, q.x, q.y)).toBe(q);
  poolAt(g, q);
  run(g, 50, i => ({ ax: q.x, ay: q.y, skills: +!i }));
  expect(Math.hypot(h.x - q.x, h.y - q.y)).toBeLessThan(10);
  expect(h.wet).toBeCloseTo(12 / 14);
  expect(g.stuck).toHaveLength(5);
  run(g, 19, i => ({ ax: q.x + 151, ay: q.y + 123, skills: +!i }));
  expect(g.shots.filter(s => s.plant)).toHaveLength(1);
  expect(quiver(g, g.params[0]!)).toEqual({ n: 6, max: 6 });
});

test('壁の向こうへ渡らない。呼び戻しても壁を通らない', () => {
  const g = heirloom('spear', 'farecoin');
  run(g, 50, launch);
  const q = g.stuck[0];
  g.zone.nav[g.zone.cellOf(2220, 2048)] = SOLID;
  expect(crossing(g, q.x, q.y)).toBeUndefined();
  run(g, 50, i => ({ ax: q.x, ay: q.y, skills: +!i }));
  expect(g.hero.x).toBe(2048);
  const f = foe(g, 'zombie', 83, 0, dummy);
  g.stuck = [q, q, q];
  run(g, 45, launch);
  expect(g.stuck).toHaveLength(0);
  expect(f.hp).toBe(f.max);
});

test('持ち替え前に投げた六本を三本の束として何度も引けない', () => {
  const g = heirloom('spear', 'tether');
  run(g, 48, launch);
  run(g, 48, launch);
  expect(g.stuck).toHaveLength(6);
  wear(g, 'gauntlets', 'hands');
  run(g, 12, launch);
  expect(g.shots).toHaveLength(3);
  expect(g.shots.every(s => s.back)).toBe(true);
  expect(g.stuck).toHaveLength(0);
  run(g, 52);
  expect(g.shots).toHaveLength(0);
});

test.each([true, false])('羽根は着地する時の狙いで曲がる。同じ相手に当たると再使用できる（命中 %s）', hit => {
  const g = heirloom('spear', 'heel');
  const far = foe(g, 'skeleton', 140, 102, dummy);
  run(g, 46, i => ({ skills: +!i, ax: 2188, ay: i < 9 ? 2048 : hit ? 2150 : 1946 }));
  expect(g.hero.x).toBeLessThan(1970);
  expect(g.takeFx().filter(e => e.id === far.id && e.k === 'hit')).toHaveLength(hit ? 2 : 0);
  expect(g.hero.cds.vault <= 0).toBe(hit);
});

test('抜けた釘が近くの敵を打つ。貫きを連打しても足止めが切れる', () => {
  const g = heirloom('spear', 'longnail');
  const f = foe(g, 'zombie', 197, 1, dummy), side = foe(g, 'zombie', 207, -37, dummy);
  run(g, 30, launch);
  expect(f.root).toBeGreaterThan(0);
  expect(side.hp).toBe(side.max);
  run(g, 33);
  expect(side.hp).toBeLessThan(side.max);
  expect(g.takeFx().filter(e => e.art === 'nailHole')).toHaveLength(1);
  for (let i = 0; i < 10; i++) {
    hitFoe(g, f, { dmg: 1, type: 'pierce', root: 1.7 }, 2048, 2048);
    run(g, 13);
  }
  expect(f.root).toBeLessThanOrEqual(0);
  run(g, 55);
  hitFoe(g, f, { dmg: 1, type: 'pierce', root: 1.7 }, 2048, 2048);
  expect(f.root).toBeGreaterThan(1);
});
