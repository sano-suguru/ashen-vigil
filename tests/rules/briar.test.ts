import { test, expect } from 'vitest';
import { foe, run } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { hurtHero } from '../../src/game/combat';

const cast = (i: number) => ({ skills: +!i });

test('祈祷衣で防いだ傷を最初の矢で飛ばす。当てた敵が死んでも棘は開き、二度は使えない', () => {
  const g = heirloom('bow', 'thorncoat'), h = g.hero;
  const first = foe(g, 'skeleton', 164, 0, { hp: 1, still: true });
  const next = foe(g, 'zombie', 163, 46, { hp: 1e5, still: true });
  run(g, 22, cast);
  const ward = h.ward;
  hurtHero(g, 16, 'cut', h.x + 18, h.y);
  const power = g.relics.prayers.thorns?.store ?? 0;
  expect(power).toBeGreaterThan(0);
  expect(power).toBeCloseTo(2 * (ward - h.ward));
  expect(h.hp).toBe(g.stats.hp);
  expect(next.hp).toBe(next.max);
  run(g, 68, { attack: true });
  expect(first.hp).toBeLessThanOrEqual(0);
  expect(g.tally.kills).toBe(1);
  expect(g.bodies.filter(b => b.id === first.id)).toHaveLength(1);
  expect(next.hp).toBeLessThan(next.max);
  expect(g.relics.prayers.thorns!.store).toBe(0);
  const effects = g.takeFx().filter(e => e.art === 'bloomThorn');
  expect(effects).toHaveLength(1);
  expect(effects[0].x).toBeGreaterThan(h.x + 132);
});

test('祈りを唱えていなければ、別の護りがあっても反撃しない', () => {
  const g = heirloom('sword', 'thorncoat');
  const a = foe(g, 'zombie', 42, 0, { hp: 1e5, still: true });
  g.ward(200, 5);
  hurtHero(g, 18, 'cut', a.x, a.y, { foe: a });
  run(g, 22);
  expect(a.hp).toBe(a.max);
  expect(g.relics.prayers.thorns).toBeNull();
});

test('護りを後から大きくしても、祈りの残量を超える傷は棘にしない', () => {
  const g = heirloom('spear', 'thorncoat'), h = g.hero;
  const p = foe(g, 'armor', 35, 0, { hp: 1e5, still: true });
  run(g, 22, cast);
  const prayer = h.ward;
  g.ward(20 * prayer, 15);
  hurtHero(g, prayer * 5, 'blunt', p.x, p.y, { foe: p });
  expect(g.relics.prayers.thorns?.store).toBeCloseTo(2 * prayer);
  expect(g.hero.hp).toBe(g.stats.hp);
  run(g, 10);
  expect(h.ward).toBeGreaterThan(0);
  expect(p.hp).toBeLessThan(p.max);
  expect(g.relics.prayers.thorns).toBeNull();
  expect(g.takeFx().filter(e => e.art === 'bloomThorn')).toHaveLength(1);
});

test('使わずに破れたら足元で一度だけ開く。通常の破れる時の一撃も残す', () => {
  const g = heirloom('bow', 'thorncoat'), h = g.hero;
  run(g, 22, cast);
  hurtHero(g, h.ward * 1.74, 'pierce', h.x - 12, h.y);
  run(g, 13);
  expect(h.ward).toBe(0);
  const fx = g.takeFx();
  expect(fx.filter(e => e.art === 'aegisBreak')).toHaveLength(1);
  const thorns = fx.filter(e => e.art === 'bloomThorn');
  expect(thorns).toHaveLength(1);
  expect(thorns[0].x).toBeCloseTo(h.x);
  expect(thorns[0].y).toBeCloseTo(h.y);
});
