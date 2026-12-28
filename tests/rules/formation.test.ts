import { expect, test } from 'vitest';
import { arena, run } from '../helpers/game';
import { Game } from '../../src/game/game';
import { makeFoe } from '../../src/game/foe-ai';
import { CELL, GRID_W } from '../../src/game/constants';
import { FREE, SHUT, SOLID } from '../../src/world/zone';

test('壁際に呼ばれた兵は、出現の印と同じ側で足を収め、こちらへ一歩目を踏み出す', () => {
  const g = arena(), z = g.zone, { x, y } = g.hero;
  const edge = x + CELL * 10;
  for (let i = -20; i <= 20; i++) z.nav[z.cellOf(edge, y + i * CELL)] = SHUT;
  expect(z.fits(edge - 6, y, 5)).toBe(true);
  expect(z.fits(edge - 6, y, 7)).toBe(false);
  const f = g.rise('armor', edge - 6, y, 8);
  const p = g.takeFx().find(e => e.k === 'rise')!;
  expect([p.x, p.y, f.homeX, f.homeY, f.tx, f.ty]).toEqual([f.x, f.y, f.x, f.y, f.x, f.y]);
  expect(f.x).toBeLessThan(edge - 6);
  expect(Math.hypot(f.x - edge + 6, f.y - y)).toBeLessThanOrEqual(2);
  expect(z.fits(f.x, f.y, 7)).toBe(true);
  run(g, 135);
  expect(f.x).toBeLessThan(p.x - 6);
});

test('手前の崖から全く動けない補充の敵は、出現時に一度だけ周囲を広く探す', () => {
  const g = arena(), z = g.zone;
  // 崖の外まで候補がはみ出しても足場があればそこに立つ。
  z.nav.fill(SOLID);
  for (let i = 220; i <= 292; i++) z.nav.fill(FREE, i * GRID_W + 202, i * GRID_W + 300);
  for (const kind of ['skeleton', 'armor', 'dog']) {
    const p = z.near(1340, g.hero.y, 6);
    expect(z.free(p.x, p.y)).toBe(false);
    const f = makeFoe(g, kind, p.x, p.y, 8);
    expect(z.fits(f.x, f.y, Math.min(f.r, 7))).toBe(true);
    expect([f.homeX, f.homeY]).toEqual([f.x, f.y]);
  }
});

test('待ち伏せのために地面から立たせる時も、通常の群れと同じ足幅で立てる', () => {
  const g = new Game({ seed: 42 });
  let count = 0;
  for (const id of ['fort', 'swords', 'bridge', 'valley', 'oldmine']) {
    g.enter(id);
    for (const [i, p] of g.zone.packs.entries()) {
      if (!p.wake) continue;
      const group = g.spawnPack(i, true);
      expect(group).not.toHaveLength(0);
      for (const f of group) {
        expect(g.zone.fits(f.x, f.y, Math.min(f.r, 7)), id + '/' + f.kind).toBe(true);
        count++;
      }
    }
  }
  expect(count).toBeGreaterThan(30);
});

test('崖から足場に寄せても、遠くで眠る手を目の前には呼ばない', () => {
  const g = arena(), z = g.zone, { x, y } = g.hero;
  for (let i = -32; i <= 32; i++) for (let j = 27; j <= 60; j++) z.nav[z.cellOf(x + j * CELL, y + i * CELL)] = SOLID;
  const closest = z.near(x + 328, y, 7);
  expect(Math.hypot(closest.x - x, closest.y - y)).toBeLessThan(215);
  const f = makeFoe(g, 'hand', x + 328, y, 1);
  expect(z.fits(f.x, f.y, Math.min(f.r, 7))).toBe(true);
  expect(z.sees(x, y, f.x, f.y)).toBe(true);
  expect(Math.hypot(f.x - x, f.y - y)).toBeGreaterThanOrEqual(215);
  f.state = 'sleep';
  g.foes.push(f);
  run(g, 60);
  expect(f.state).toBe('sleep');
  g.hero.x += 100;
  run(g, 60);
  expect(f.state).not.toBe('sleep');
});
