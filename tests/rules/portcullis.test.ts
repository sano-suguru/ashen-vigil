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

test('墓門の閂は縦に振ればそのまま。横から押せば起点を残して払う。奥の敵も一度だけ', () => {
  for (const side of [0, 1, -1]) {
    const g = heirloom('sword', 'lychkey'), h = g.hero, { x, y } = h;
    const target = (dy: number) => foe(g, 'zombie', 28, dy, { hp: 1e4, still: true });
    const south = target(59), north = target(-59);
    run(g, 26, i => ({ dodge: !i, mx: i < 19 ? 1 : 0 }));
    const w = g.relics.walls[0], tip = w.half * 2;
    expect(w.kind).toBe('bolt'); expect(tip).toBeGreaterThan(84);
    expect(g.relics.across(x + 20, y - 6, x + 20, y + 6)).toBe(w);
    run(g, 39, i => ({ attack: !i, ax: h.x + (side ? 0 : 100), ay: y + side * 120 }));
    const fx = g.takeFx();
    expect(fx.filter(e => e.k === 'latch').length).toBe(Math.abs(side));
    expect(fx.filter(e => e.k === 'hit').map(e => e.id)).toEqual(!side ? [] : [side === 1 ? south.id : north.id]);
    expect(w.x).toBeCloseTo(x + (side ? 0 : tip / 2));
    expect(w.y).toBeCloseTo(y + side * tip / 2);
    if (side) {
      expect(g.relics.across(x + 20, y - 6, x + 20, y + 6)).toBeUndefined();
      expect(g.relics.across(x - 8, y + side * 47, x + 8, y + side * 47)).toBe(w);
      expect((side === 1 ? south : north).x).toBeLessThan(x + 22);
      run(g, 24, { attack: true, ax: x - 120, ay: y });
      expect(g.takeFx().some(e => e.k === 'hinge')).toBe(false);
    }
    run(g, 40); expect(g.relics.walls).toHaveLength(0);
  }
});

test('敵を挟んだ壁を、回す格子が貫通しない', () => {
  const g = heirloom('bow', 'lychkey'), h = g.hero, { x, y } = h;
  const target = foe(g, 'skeleton', 19, 69, { still: true, hp: 1e4 });
  // 遠い端にぶつかる障害物。弓は格子を押せるが、敵がいる側まで開かない。
  for (let i = 35; i <= 63; i++) g.zone.nav[g.zone.cellOf(x + i, y + 44)] = SOLID;
  run(g, 30, i => ({ dodge: !i, mx: i < 18 ? 1 : 0 }));
  run(g, 43, i => ({ attack: !i, ax: h.x, ay: y + 129 }));
  const w = g.relics.walls[0];
  expect(w.dir).toBeGreaterThan(Math.PI / 2);
  expect(w.dir).toBeLessThan(Math.PI * 0.75);
  expect(target.hp).toBe(target.max);
});

test('千茨のパイクは初めと終わりの穂先で張る。斜めの柵に触れた一体を一度だけ刺す', () => {
  for (const sign of [1, -1]) {
    const g = heirloom('spear', 'hedge'), { x, y } = g.hero;
    const pattern = (i: number) => ({ skills: i === 0 ? 1 : 0, ax: i < 11 ? x + 173 : x, ay: i < 11 ? y : y + sign * 173 });
    run(g, 18, pattern);
    expect(g.relics.walls).toHaveLength(0);
    expect(g.relics.sprout?.anchor.x).toBeCloseTo(x + 78);
    const preview = g.relics.sprout!.row!;
    run(g, 14, i => pattern(i + 18));
    expect(g.relics.sprout).toBeUndefined();
    expect(g.relics.walls).toHaveLength(1);
    const w = g.relics.walls[0];
    expect(w.kind).toBe('thorns');
    expect([w.x, w.y, w.half]).toEqual([preview.x, preview.y, preview.half]);
    expect(w.x - x).toBeCloseTo(39); expect(w.y - y).toBeCloseTo(39 * sign);
    expect(w.half).toBeGreaterThan(62);
    const caught = foe(g, 'zombie', 24, sign * 54, { still: true, hp: 1e5 });
    const other = foe(g, 'zombie', 12, -sign * 42, { still: true, hp: 1e5 });
    run(g, 31);
    expect(caught.bleed).toBeGreaterThan(0);
    expect(other.hp).toBe(other.max);
    expect(g.takeFx().filter(e => e.k === 'hit' && e.id === caught.id)).toHaveLength(1);
    run(g, 108);
    expect(g.relics.walls).toHaveLength(0);
  }
});

test('千茨のパイクを振らずに使うと短い柵。茨は壁で切れ、回避でやめれば芽も消える', () => {
  for (const mode of ['short', 'wall', 'dodge']) {
    const g = heirloom('spear', 'hedge'), { x, y } = g.hero;
    if (mode === 'wall') for (let i = 8; i < 84; i += 3) g.zone.nav[g.zone.cellOf(x + i, y + 2)] = SOLID;
    run(g, 37, i => ({ skills: i === 0 ? 1 : 0, dodge: mode === 'dodge' && i === 13,
      ax: x + 120, ay: mode === 'short' ? y : y + 156 * (i < 11 ? -1 : 1) }));
    expect(g.relics.sprout).toBeUndefined();
    if (mode === 'dodge') { expect(g.relics.walls).toHaveLength(0); continue; }
    const w = g.relics.walls[0];
    if (mode === 'short') {
      expect(w.half).toBe(37); expect(w.x - x).toBeCloseTo(78);
    } else {
      expect(w.half).toBeGreaterThan(25);
      expect(w.y + w.half).toBeLessThan(y);
    }
  }
});
