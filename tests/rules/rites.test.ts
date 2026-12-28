import { test, expect } from 'vitest';
import { foe, run, learn, wear } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { hitFoe } from '../../src/game/combat';
import { lampAt } from '../../src/game/rites';
import { SOLID } from '../../src/world/zone';

const invoke = (i: number) => ({ ax: 2222, ay: 2048, skills: +!i });
const dummy = { hp: 1e6, still: true };

test('同じ場所に鐘を三つ置かない。左・中・右の順番が決まっていて、三つとも遠くへ届く', () => {
  const g = heirloom('rite', 'lastbreath');
  const fs = [-116, 0, 116].map(dy => foe(g, 'zombie', 174, dy, dummy));
  run(g, 17, invoke);
  expect(g.patches).toHaveLength(3);
  const [a, b, c] = g.patches;
  expect(a.y).toBeLessThan(b.y - 90);
  expect(c.y).toBeGreaterThan(b.y + 90);
  expect(a.x).toBeCloseTo(c.x);
  expect(b.x).toBeCloseTo(2222);
  expect(b.life).toBeGreaterThan(9);
  expect(fs.map(f => f.hp < f.max)).toEqual([true, false, false]);
  run(g, 14);
  expect(fs.map(f => f.hp < f.max)).toEqual([true, true, false]);
  run(g, 16);
  expect(fs.map(f => f.hp < f.max)).toEqual([true, true, true]);
});

test('両側を壁で挟まれた道では鐘を縦に並べる。隔壁の奥の敵には鳴っても届かない', () => {
  const g = heirloom('rite', 'lastbreath');
  for (let x = 1980; x < 2430; x += 3) for (const y of [2024, 2072]) g.zone.nav[g.zone.cellOf(x, y)] = SOLID;
  const behind = foe(g, 'zombie', 174, 48, dummy);
  run(g, 120, invoke);
  expect(g.patches).toHaveLength(3);
  const [a, b, c] = g.patches;
  expect(Math.abs(a.x - c.x)).toBeGreaterThan(180);
  expect(b.x).toBeCloseTo(2222);
  for (const p of g.patches) { expect(p.y).toBeCloseTo(2048); expect(p.chime?.folded).toBe(false); }
  expect(behind.hp).toBe(behind.max);
});

test('ハンドベルは実際に進んだときだけ拍が詰まる。通常の鐘の二倍を超えない', () => {
  const ring = (walk: boolean, wall: boolean) => {
    const g = heirloom('rite', 'handbell');
    if (wall) for (let y = 2000; y < 2100; y += 4) g.zone.nav[g.zone.cellOf(2062, y)] = SOLID;
    run(g, 260, i => ({ ...invoke(i), mx: walk ? 1 : 0 }));
    expect(g.patches[0].x).toBeCloseTo(g.hero.x);
    return g.takeFx().filter(e => e.k === 'bell').length;
  };
  const still = ring(false, false);
  const moving = ring(true, false);
  expect(moving).toBeGreaterThan(still);
  expect(moving).toBeLessThanOrEqual(still * 2);
  expect(ring(true, true)).toBe(still);
});

test('フードとハンドベルを一緒に着ける。鐘の列は向き直っても主人公が中心で、三つとも鳴る', () => {
  const g = heirloom('rite', 'lastbreath', 'handbell');
  run(g, 33, invoke);
  expect(g.patches).toHaveLength(3);
  const [a, h, b] = g.patches;
  expect(a.y).toBeLessThan(h.y - 90);
  run(g, 64, { ax: 2048, ay: 2600, my: 1 });
  expect(h.y).toBeCloseTo(g.hero.y);
  expect(a.x).toBeGreaterThan(h.x + 90);
  expect(b.x).toBeLessThan(h.x - 90);
  expect(new Set(g.takeFx().filter(e => e.k === 'bell').map(e => e.text))).toEqual(new Set(['low', 'step', 'high']));
});

test('絞首の縄は中心に四度当たらない。通常攻撃が結び目を二度だけ引く', () => {
  const g = heirloom('rite', 'hangrope');
  const near = foe(g, 'skeleton', 18, 1, dummy), far = foe(g, 'zombie', -127, 0, dummy);
  const north = foe(g, 'skeleton', 0, -158, dummy);
  run(g, 33, invoke);
  expect(g.takeFx().filter(e => e.k === 'hit' && e.id === near.id)).toHaveLength(1);
  expect(g.relics.rites.rope?.victims).toHaveLength(3);
  const tap = () => hitFoe(g, near, { dmg: 11, type: 'cut', basic: true }, 2048, 2048);
  const hp = far.hp, n = north.hp;
  tap();
  expect(far.hp).toBeLessThan(hp);
  expect(north.hp).toBeLessThan(n);
  const once = far.hp;
  tap(); expect(far.hp).toBe(once);
  run(g, 29); tap(); expect(far.hp).toBeLessThan(once);
  const twice = far.hp;
  run(g, 29); tap(); expect(far.hp).toBe(twice);
  expect(g.relics.rites.rope).toBeNull();
});

test.each([false, true])('設置した燭台を一回動かしてから放つ（途中の壁 %s）', wall => {
  const g = heirloom('rite', 'vigil'), x = g.hero.x;
  run(g, 42, invoke);
  const o = g.orbs[0];
  expect(o.fuel).toHaveLength(6);
  expect(o.still?.x).toBeCloseTo(2222);
  if (wall) for (let y = 1920; y < 2190; y += 5) g.zone.nav[g.zone.cellOf(2283, y)] = SOLID;
  g.throwLamps(x + 320, 2048);
  expect(o.watch?.ready).toBe(false);
  run(g, 33);
  expect(g.orbs).toHaveLength(1);
  expect(o.watch?.target).toBeUndefined();
  if (wall) expect(o.still!.x).toBeLessThan(2283);
  else expect(o.still!.x).toBeCloseTo(x + 320);
  g.throwLamps(x + 80, 2048);
  expect(g.orbs).toHaveLength(0);
  run(g, 14);
  expect(g.shots).toHaveLength(6);
});

test('灯の絵と判定と射出点が障害物の同じ側にある。通常の灯は二回目の入力で放つ', () => {
  const g = heirloom('rite');
  learn(g, 'orbit');
  const f = foe(g, 'zombie', 49, 0, dummy);
  for (let y = 1940; y < 2180; y += 4) g.zone.nav[g.zone.cellOf(2072, y)] = SOLID;
  run(g, 96, invoke);
  const o = g.orbs[0];
  expect(f.hp).toBe(f.max);
  expect(o.fuel).toEqual([5, 5, 5]);
  for (let i = 0; i < 3; i++) expect(lampAt(g, o, i).x).toBeLessThan(2072);
  run(g, 6, invoke);
  expect(g.hero.act?.pose).toBe('castlamp');
  run(g, 22, i => invoke(i + 6));
  expect(g.lit()).toBe(false);
  expect(f.hp).toBe(f.max);
});

test('蛾は外から内へ飛んだ後で向きを変える。壁の向こうでは羽化しない', () => {
  const g = heirloom('rite', 'moths');
  for (let y = 1900; y < 2190; y += 4) g.zone.nav[g.zone.cellOf(2283, y)] = SOLID;
  run(g, 11, invoke);
  expect(g.shots).toHaveLength(5);
  for (const s of g.shots) {
    expect(s.x).toBeLessThan(2283);
    expect(s.look).toBe('moth'); expect(s.home).toBe(0);
    expect((2222 - s.x) * s.vx + (2048 - s.y) * s.vy).toBeGreaterThan(0);
  }
  run(g, 16);
  expect(g.shots.some(s => s.home > 0)).toBe(true);
});

test('蛾と十字撃ちを重ねても、同じ獲物のすぐ横に四群が湧かない', () => {
  const g = heirloom('rite', 'moths');
  wear(g, 'hood', 'head', { virtues: ['cross'] });
  for (let i = 0; i < 4; i++) foe(g, 'zombie', Math.cos(i * 1.57) * 60, Math.sin(i * 1.57) * 60, dummy);
  run(g, 8, invoke);
  expect(g.shots).toHaveLength(12);
  for (const [x, y] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) {
    const shots = g.shots.filter(s => (s.x - 2048) * x + (s.y - 2048) * y > 90);
    expect(shots).toHaveLength(3);
  }
});

test('両脇の灯は同じ方向を保ち、別々の敵を正面へ。技の灯を投げても消えない', () => {
  const g = heirloom('rite'), h = g.hero;
  wear(g,'rite','weapon',{virtues:['satellites']});
  learn(g,'orbit');
  h.combo = 2; h.comboT = 1;
  run(g,27,i => ({attack:!i}));
  const o = g.orbs[0], left = lampAt(g,o,0);
  expect(o.satellite).toBe(true);
  expect(g.lit()).toBe(false);
  run(g,50,invoke);
  expect(g.orbs).toHaveLength(2);
  expect(g.lit()).toBe(true);
  expect(lampAt(g,o,0)).toEqual(left);
  g.throwLamps(h.x+260,h.y);
  expect(g.orbs).toEqual([o]);
  run(g,43);
  const pair = [-40,40].map(d => foe(g,'zombie',25,d,dummy));
  const hits: number[] = [];
  g.probe = (f,atk) => { if (atk?.far) hits.push(f.id); };
  run(g,50);
  expect(hits).toEqual(pair.map(q => q.id));
  expect(g.orbs).toHaveLength(0);
  for (const f of pair) {
    expect(Math.abs(f.y-h.y)).toBeLessThan(12);
    expect(f.x-h.x).toBeGreaterThan(46);
  }
});

test('両脇の灯は照準に遅れて向き直る。背後へ何もしなくても回って来ることはない', () => {
  for (const wall of [true,false]) {
    const g = heirloom('rite'), h = g.hero;
    wear(g,'rite','weapon',{virtues:['satellites']});
    h.combo = 2; h.comboT = 1;
    run(g,31,i => ({attack:!i}));
    const f = foe(g,'rat',-26,-42,dummy), o = g.orbs[0];
    run(g,39);
    expect(f.hp).toBe(f.max);
    if (wall) for (let y=-88;y<=88;y+=8) g.zone.nav[g.zone.cellOf(h.x-14,h.y+y)] = SOLID;
    const turn = {ax:h.x-160,ay:h.y};
    run(g,2,turn);
    expect(o.heading).toBeGreaterThan(0);
    expect(o.heading).toBeLessThan(0.4);
    run(g,32,turn);
    expect(o.heading).toBeCloseTo(Math.PI);
    expect(f.hp < f.max).toBe(!wall);
    expect(o.fuel.filter(n => !n)).toHaveLength(wall ? 0 : 1);
    run(g,210);
    expect(g.orbs).toHaveLength(0);
  }
});
