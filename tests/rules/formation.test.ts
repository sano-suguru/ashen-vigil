import { expect, test } from 'vitest';
import { arena, run } from '../helpers/game';
import { Game } from '../../src/game/game';
import { makeFoe } from '../../src/game/foe-ai';
import { CELL, GRID_W } from '../../src/game/constants';
import { FREE, SHUT, SOLID, WATERY } from '../../src/world/zone';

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

test('農地で水を挟んで見える相手と、生垣の向こうの相手を体幅に合わせて回り込んで襲う', () => {
  reach('field', [
    ['skeleton', 408.01, 1977.02, 408, 1873],
    ['zombie', 782.52, 2097.67, 648, 2020],
    ['bloated', 648.01, 2171.96, 648, 2020],
    ['deadknight', 841.35, 2128.30, 847, 1880],
  ]);
});

test('地下墓所で二マス幅の通路の真ん中に体を合わせる。隣の石棺の角は抜けない', () => {
  reach('cryptdeep', [
    ['skeleton', 3285, 1796, 3400, 1930],
    ['zombie', 3421, 1799, 3400, 1930],
    ['deadknight', 3421, 1799, 3400, 1930],
    ['bloated', 3421, 1799, 3400, 1930],
    ['skeleton', 2797.99, 2880.19, 2650.71, 2857.01],
  ]);
});

test('谷の奥で崩れた壁の隅を抜ける。手前に一歩ずれてから屍者が追いかけてくる', () => {
  reach('valleydeep', [['zombie', 2583.22, 1491.11, 2670.62, 1514.51]]);
});

function reach(site: string, pairs: [string, number, number, number, number][]) {
  const g = new Game({ seed: 42 }); g.enter(site);
  const z = g.zone, h = g.hero;
  for (const [kind, x, y, goalX, goalY] of pairs) {
    h.x = goalX; h.y = goalY;
    g.heroFlow.begin(z, h.x, h.y); g.heroFlow.step(z, 1e9);
    const f = makeFoe(g, kind, x, y, 12);
    g.foes = [f]; f.state = 'chase'; f.think = 0;
    let bad = 0, step = 0;
    for (let i = 0; i < 610 && f.state === 'chase'; i++) {
      const ox = f.x, oy = f.y;
      run(g, 1);
      step = Math.max(step, Math.hypot(f.x - ox, f.y - oy));
      if (!z.fits(f.x, f.y, Math.min(f.r, 7))) bad++;
    }
    expect(f.state, kind).toBe('act');
    expect(bad, kind).toBe(0);
    expect(step, kind).toBeLessThanOrEqual(f.speed / 60 + 1e-6);
  }
}

test('水場の向こうで同時に立ち止まる七人。順番に角を探り、最後尾も岸を回る', () => {
  const g = arena(), h = g.hero, z = g.zone;
  for (let x = 72; x < 88; x += CELL) for (let y = -88; y < 88; y += CELL) z.nav[z.cellOf(h.x + x, h.y + y)] = WATERY;
  g.heroFlow.begin(z, h.x, h.y); g.heroFlow.step(z, 1e9);
  for (let i = -3; i <= 3; i++) {
    const f = makeFoe(g, 'zombie', h.x + 96, h.y + i * 22, 5);
    f.state = 'chase'; f.tgt = h; f.think = 0; f.moveDir = Math.PI;
    g.foes.push(f);
  }
  const bank = h.x + 64, group = [...g.foes], seen = new Set<number>(), reached = new Set<number>();
  let peak = 0, water = 0;
  for (let i = 0; i < 510 && reached.size < group.length; i++) {
    const waiting = group.filter(f => !(f.reroute > 0));
    h.hp = g.stats.hp;
    run(g, 1);
    const replanned = waiting.filter(f => f.reroute > 0);
    peak = Math.max(peak, replanned.length);
    for (const f of replanned) seen.add(f.id);
    for (const f of group) {
      if (f.x < bank) reached.add(f.id);
      if (z.nav[z.cellOf(f.x, f.y)] === WATERY) water++;
    }
  }
  expect(peak).toBe(1);
  expect(seen.size).toBe(7);
  expect(reached.size).toBe(7);
  expect(water).toBe(0);
});

test('足場は中心・両肩・前後が全部収まる時だけ。地図の端と一マスの隙間を含む', () => {
  const z = arena().zone, size = GRID_W * CELL;
  for (const x of [24, 40, size - 24]) for (const y of [24, 40, size - 24]) z.nav[z.cellOf(x, y)] = SOLID;
  const centers = [0, 8, 12, 24, 32, 36, 44, size - 24, size - 16, size - 8];
  const mismatch: number[][] = [];
  for (const x of centers) for (const y of centers) {
    for (const d of [-0.02, -0.01, 0, 0.01, 0.02, 0.03]) for (const r of [0, 0.01, 0.02, 2.8, 4, 6.5, 7, 8, 19]) {
      const u = x + d, v = y - d;
      const all = z.free(u, v) && z.free(u - r, v) && z.free(u + r - 0.02, v)
        && z.free(u, v - r) && z.free(u, v + r - 0.02);
      if (z.fits(u, v, r) !== all) mismatch.push([u, v, r]);
    }
  }
  expect(mismatch).toEqual([]);
});
