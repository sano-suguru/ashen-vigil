import { expect, test } from 'vitest';
import { SOLID } from '../../src/world/zone';
import { foe, run } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';

function place(range = 134, wall = false) {
  const g = heirloom('rite', 'winter');
  const h = g.hero;
  if (wall) for (let i = -72; i <= 72; i += 4) g.zone.nav[g.zone.cellOf(h.x + 96, h.y + i)] = SOLID;
  h.combo = 2;
  h.comboT = 2;
  run(g, 32, i => ({ attack: i === 0, ax: h.x + range }));
  return g;
}

test('冬越しの杖は巣だけでは撃たない。壁の手前で止め、一つしか据えない', () => {
  const g = place(176, true), k = g.relics.keeps;
  expect(k.skep!.x - g.hero.x).toBeLessThan(96);
  expect(k.skep!.x - g.hero.x).toBeGreaterThan(70);
  const f = foe(g, 'armor', 41, 0, { hp: 1e5, still: true });
  run(g, 180);
  expect(f.hp).toBe(1e5);
  expect(k.skep?.brood).toBe(2);
  run(g, 180);
  expect(k.skep).toBeNull();
});

test.each([38, 137])('灯と巣の間の敵を挟み撃ち。距離%s、どちらが先に当たっても一射で一回', distance => {
  const g = place(distance);
  expect(g.relics.keeps.skep!.x - g.hero.x).toBeGreaterThan(distance + 48);
  const f = foe(g, 'armor', distance, 0, { hp: 1e5, still: true });
  run(g, 31, i => ({ attack: !i, ax: g.hero.x + distance }));
  expect(f.slow).toBeGreaterThan(0);
  expect(g.takeFx().filter(e => e.k === 'honey')).toHaveLength(1);
  expect(g.relics.keeps.skep?.brood).toBe(1);
  run(g, 32, i => ({ attack: !i, ax: g.hero.x + distance }));
  expect(g.relics.keeps.skep).toBeNull();
  expect(g.takeFx().filter(e => e.k === 'honey')).toHaveLength(1);
});

test('敵が二体に分かれると蜜は付かない。マルチショットを付けても蜂は一群', () => {
  const g = place();
  g.gear.weapon!.virtues = ['fan'];
  g.refresh();
  const a = foe(g, 'armor', 35, 0, { hp: 1e6, still: true });
  const b = foe(g, 'armor', 142, 0, { hp: 1e6, still: true });
  run(g, 31, i => ({ attack: !i }));
  const fx = g.takeFx();
  expect(fx.filter(e => e.k === 'swarming')).toHaveLength(1);
  expect(a.hp).toBeLessThan(1e6);
  expect(b.hp).toBeLessThan(1e6);
  expect(fx.some(e => e.k === 'honey')).toBe(false);
  expect(a.slow + b.slow).toEqual(0);
});
