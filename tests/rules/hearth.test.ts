import { expect, test } from 'vitest';
import { foe, run } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { SOLID } from '../../src/world/zone';
import type { Game } from '../../src/game/game';

const still = { hp: 1e6, still: true }, cast = (i: number) => ({ skills: +!i });
function divide(g: Game, dx: number) {
  for (let i = -280; i < 280; i += 4) g.zone.nav[g.zone.cellOf(g.hero.x + dx, g.hero.y + i)] = SOLID;
}

test('窯番の手甲と焼け札。三つの壺も跳ねた破片も同じ段で重複せず、火の輪は真ん中に一つ', () => {
  const g = heirloom('bow', 'kiln', 'dutytag');
  const overlap = foe(g, 'zombie', 136, 29, still);
  const side = foe(g, 'zombie', 10, 2, still);
  run(g, 25, cast);
  const first = g.takeFx();
  expect(first.filter(e => e.k === 'clayskip')).toHaveLength(3);
  expect(first.filter(e => e.k === 'hit' && e.id === overlap.id)).toHaveLength(1);
  expect(g.relics.hearth.rings).toHaveLength(1);
  expect(side.hp).toBe(side.max);
  run(g, 46);
  const next = g.takeFx();
  expect(next.filter(e => e.k === 'hit' && e.id === overlap.id)).toHaveLength(2);
  expect(next.filter(e => e.k === 'hit' && e.id === side.id)).toHaveLength(1);
  expect([...first, ...next].filter(e => e.art === 'torch')).toHaveLength(6);
  expect(g.relics.hearth.rings).toHaveLength(0);
});

test('火壺、跳ねる破片、輪、残った火、手燭は壁の向こうへ漏れない', () => {
  for (const gloves of ['kiln', 'nightlight']) {
    const g = heirloom('bow', gloves, 'dutytag');
    divide(g, 115);
    const back = foe(g, 'zombie', 132, 0, still);
    const front = foe(g, 'skeleton', 97, 17, still);
    run(g, 150, cast);
    expect(front.hp).toBeLessThan(front.max);
    expect(back.hp).toBe(back.max);
    expect(g.patches.every(p => p.x < g.hero.x + 115)).toBe(true);
    expect(g.takeFx().some(e => e.k === 'clayskip' || e.k === 'wispstep')).toBe(false);
  }
});

test('手燭は敵がいない間だけ待つ。二番目に焼く敵を照準で選んで飛ばせる', () => {
  for (const side of [-1, 1]) {
    const g = heirloom('bow', 'nightlight', 'dutytag');
    run(g, 40, cast);
    expect(g.relics.hearth.wicks).toHaveLength(1);
    foe(g, 'archer', 199, -121, still); foe(g, 'archer', 199, 121, still);
    run(g, 9, { ax: g.hero.x + 199, ay: g.hero.y + side * 121 });
    const shot = g.lobs.find(l => l.look === 'nightlight')!;
    expect(shot.y1).toBeCloseTo(g.hero.y + side * 121);
    run(g, 110);
    const effects = g.takeFx();
    expect(effects.filter(e => e.k === 'hearthring')).toHaveLength(1);
    expect(effects.filter(e => e.k === 'wispstep')).toHaveLength(1);
    expect(g.relics.hearth.wicks).toHaveLength(0);
  }
});

test('手燭は何体並べても四度まで。最初の壺を合わせて五体', () => {
  const g = heirloom('bow', 'nightlight');
  for (let i = 0; i < 8; i++) foe(g, 'zombie', 99 + 107 * i, 0, still);
  run(g, 210, cast);
  expect(g.foes.filter(f => f.hp < f.max)).toHaveLength(5);
  expect(g.takeFx().filter(e => e.k === 'wispstep')).toHaveLength(4);
});

test('燃え道を壁で止める。反転する火は通った場所だけを一度なぞり、追手を後ろへ運ぶ', () => {
  const g = heirloom('bow', 'pyrewalk'), x = g.hero.x;
  divide(g, 116);
  run(g, 23, cast);
  expect(g.hero.x - x).toBeGreaterThan(85);
  expect(g.hero.x - x).toBeLessThan(116);
  const back = foe(g, 'zombie', 38, 0, still);
  const near = foe(g, 'zombie', -43, -20, still);
  const steps = g.patches.length;
  run(g, 11, { my: 1 });
  expect(g.relics.hearth.tracks.length).toBeGreaterThan(1);
  expect(near.x).toBeLessThan(x + 60);
  run(g, 66);
  expect(g.takeFx().filter(e => e.id === near.id && e.k === 'hit')).toHaveLength(1);
  expect(g.patches.length).toBe(steps);
  expect(g.patches.every(p => p.y === 2048)).toBe(true);
  expect(back.hp).toBe(back.max);
});
