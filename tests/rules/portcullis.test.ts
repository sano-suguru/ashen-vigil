import { expect, test } from 'vitest';
import { SOLID } from '../../src/world/zone';
import { foe, run } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';

test('砦の格子、要石の鎧、墓門の閂が互いに消えない。各々が敵弾を止め、元の寿命で消える', () => {
  const g = heirloom('great', 'lychkey', 'keystone'), h = g.hero;
  const x = h.x, y = h.y;
  for (const sign of [-1, 1]) g.relics.walls.push({ x, y: y + sign * 155, dir: Math.PI / 2, half: 81, time: 0, life: 11, kind: 'bars' });
  run(g, 33, i => ({ skills: +!i }));
  const piles = g.relics.walls.find(w => w.kind === 'piles')!;
  expect(piles.x - x).toBeCloseTo(206);
  const soldier = foe(g, 'zombie', 211, -53, { still: true, hp: 1e5 });
  run(g, 23, i => ({ mx: -1, dodge: !i }));
  expect(soldier.root).toBeGreaterThan(0);
  expect(g.relics.walls.map(w => w.kind)).toEqual(['bars', 'bars', 'piles', 'bolt']);
  for (const w of g.relics.walls) {
    const u = Math.cos(w.dir), v = Math.sin(w.dir);
    expect(g.relics.across(w.x - u, w.y - v, w.x + u, w.y + v, 7)).toBe(w);
    g.shoot({ team: 'foe', x: w.x - 22 * u, y: w.y - 22 * v, z: 13, vx: u * 480, vy: v * 480, r: 5, hit: { type: 'pierce', dmg: 18 }, life: 0.8, pierce: 1, chain: 0, ret: false, home: 0, look: 'foearrow' });
  }
  run(g, 7);
  expect(g.shots).toHaveLength(0);
  run(g, 79);
  expect(g.relics.walls.map(w => w.kind)).toEqual(['bars', 'bars', 'piles']);
  run(g, 62);
  expect(g.relics.walls.map(w => w.kind)).toEqual(['bars', 'bars']);
  run(g, 465);
  expect(g.relics.walls).toHaveLength(0);
});

test('通路を塞ぐ石杭の両端は壁で切れ、隣の部屋に出ない', () => {
  const g = heirloom('great', 'keystone'), { x, y } = g.hero;
  for (let i = -100; i < 355; i += 3) for (const d of [-27, 46]) g.zone.nav[g.zone.cellOf(x + i, y + d)] = SOLID;
  const behind = foe(g, 'skeleton', 206, 57, { still: true, hp: 1e5 });
  run(g, 52, i => ({ skills: +!i }));
  const w = g.relics.walls[0];
  expect(w.y - w.half).toBeGreaterThan(y - 27);
  expect(w.y + w.half).toBeLessThan(y + 46);
  expect(behind.hp).toBe(behind.max);
  expect(behind.root).toBe(0);
});
