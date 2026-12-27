import { test, expect } from 'vitest';
import { foe, run, wear } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { hitFoe } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';

const dummy = { still: true, hp: 1e6 };
const east = (i: number) => ({ ax: 2168, ay: 2048, skills: +!i });

test('雨雲の行き先は通常射撃で選ぶ。降る矢で隣へは移らず、獲物が倒れると手元へ戻る', () => {
  const g = heirloom('bow', 'weather'), q = g.relics.archery;
  const target = foe(g, 'armor', 214, 0, dummy);
  const beside = foe(g, 'zombie', 210, 65, dummy);
  const near = foe(g, 'skeleton', -49, 0, dummy);
  run(g, 37, east);
  expect(near.hp).toBeLessThan(near.max);
  expect(target.hp).toBe(target.max);
  expect(q.cloud?.f).toBeNull();
  run(g, 40, i => ({ attack: !i }));
  expect(q.cloud?.f).toBe(target);
  // 主人公の上で降り始めた矢が敵へ飛び移ることはなく、次の斉射から降る。
  expect(beside.hp).toBe(beside.max);
  run(g, 19);
  expect(q.cloud?.f).toBe(target);
  expect(beside.hp).toBeLessThan(beside.max);
  const hp = near.hp;
  run(g, 34);
  expect(near.hp).toBe(hp);
  hitFoe(g, target, { type: 'holy', dmg: 2e8 }, g.hero.x, g.hero.y);
  run(g, 25);
  expect(q.cloud?.f).toBeNull();
  expect(near.hp).toBeLessThan(hp);
  run(g, 88);
  expect(q.cloud).toBeNull();
  expect(g.takeFx().filter(e => e.k === 'rain')).toHaveLength(13);
});

test('手袋の鋸歯は射抜いた先に再び開く。二度目の罠から三度目は出ない', () => {
  const g = heirloom('bow', 'poacher');
  const f = foe(g, 'skeleton', 120, 0, dummy), behind = foe(g, 'armor', 226, 0, dummy);
  run(g, 38, east);
  const q = g.relics.archery;
  expect(q.teeth.map(t => t.f)).toEqual([f]);
  expect(behind.hp).toBe(behind.max);
  run(g, 48, i => ({ attack: i === 0 }));
  expect(q.teeth).toHaveLength(0);
  expect(g.traps).toHaveLength(1);
  expect(g.traps[0].look).toBe('bloodyJaw');
  expect(g.traps[0].x).toBeGreaterThan(f.x + 80);
  run(g, 64, { attack: true });
  expect(q.teeth).toHaveLength(0);
  expect(behind.hp).toBeLessThan(behind.max);
  expect(g.takeFx().filter(e => e.k === 'looseTooth')).toHaveLength(1);
});

test('縄で引いて中央の鋸歯を踏ませる。左右が先に開いても鋸歯の印は一つ', () => {
  const g = heirloom('bow', 'poacher', 'noknot');
  const p = foe(g, 'zombie', 121, 72, dummy);
  run(g, 17, east);
  expect(g.traps).toHaveLength(3);
  expect(g.traps.filter(t => t.hub === g.traps[0])).toHaveLength(2);
  run(g, 35);
  expect(p.y - 2048).toBeLessThan(16);
  expect(g.relics.archery.teeth.map(t => t.f.id)).toEqual([p.id]);
  expect(g.traps).toHaveLength(1);
  const events = g.takeFx();
  expect(events.filter(e => e.art === 'reef')).toHaveLength(1);
  expect(events.filter(e => e.art === 'teeth')).toHaveLength(1);
});

test('血まみれの罠を壁の向こうに送れない。着弾までに持ち替えても、飛んでいる矢で外せる', () => {
  const g = heirloom('bow', 'poacher');
  const f = foe(g, 'skeleton', 120, 0, dummy);
  const beyond = foe(g, 'zombie', 199, 0, dummy);
  g.zone.nav[g.zone.cellOf(2220, 2048)] = SOLID;
  run(g, 39, east);
  run(g, 12, i => ({ attack: i === 0 }));
  expect(g.shots.length).toBeGreaterThan(0);
  wear(g, 'sword');
  run(g, 34);
  expect(g.relics.archery.teeth).toHaveLength(0);
  const jaw = g.traps[0];
  expect(jaw.x).toBeGreaterThan(f.x);
  expect(jaw.x).toBeLessThan(2220);
  run(g, 44);
  expect(beyond.hp).toBe(beyond.max);
});

test('星見の大弓の一矢が星を落とすのは行きだけで、矢自体は帰りも当たる', () => {
  const g = heirloom('bow', 'starfall');
  const p = foe(g, 'skeleton', 151, 0, dummy);
  let n = 0;
  g.probe = (f, h) => { if (f.id === p.id && h?.skill === 'longshot') n++; };
  run(g, 135, east);
  expect(n).toBe(2);
  const fx = g.takeFx();
  const stars = fx.filter(e => e.art === 'starFletch');
  expect(stars).toHaveLength(6);
  for (const [i, e] of stars.entries()) {
    expect(e.x - 2048).toBeCloseTo(10 + 950 / 60 * Math.ceil(7.5 * (i + 1)));
    expect(e.y).toBeCloseTo(2048);
  }
  expect(stars.length).toBe(fx.filter(e => e.k === 'shootingStar').length);
  expect(p.hp).toBeLessThan(p.max);
});
