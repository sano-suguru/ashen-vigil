import { expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Foe } from '../../src/game/types';
import { FOES } from '../../src/game/foes';
import { hitFoe, inShape, stagger } from '../../src/game/combat';
import { GIANTS, braced, foothold, giantPose, joint, openJoint } from '../../src/game/giants';
import { SOLID, WALLED, WATERY } from '../../src/world/zone';
import { arena, foe, run, wear } from '../helpers/game';

function begin(g: Game, kind: string, move: string, d: number): Foe {
  const f = foe(g, kind, d);
  f.state = 'act'; f.wait = 0; f.tgt = g.hero;
  f.script = FOES[kind].moves.find(m => m.id === move)!.run(g, f);
  return f;
}

const strike = { type: 'cut' as const, dmg: 30, poise: 50, crit: -2 };
test.each(Object.keys(GIANTS))('%s を正面で受ける。踏ん張り、継ぎ目、攻撃後、鎧砕きでは同じ一撃の通りが異なる', kind => {
  const g = arena(), h = g.hero;
  const f = foe(g, kind, 79, 0, { hp: 9000 });
  f.heading = Math.PI;
  const hit = (seam: boolean) => {
    const before = f.poise;
    const damage = hitFoe(g, f, seam ? openJoint(g, f, strike) : strike, h.x, h.y);
    return { damage, force: before - f.poise };
  };
  f.poiseMax = f.poise = 9999;
  expect(braced(f)).toBe(true);
  const stop = hit(false), aim = hit(true);
  f.cds.expose = 0.8;
  expect(braced(f)).toBe(false);
  const gap = hit(false), direct = hit(true);
  for (const key of ['damage', 'force'] as const) {
    expect(aim[key]).toBeGreaterThan(stop[key]);
    expect(gap[key]).toBeGreaterThan(stop[key]);
    expect(direct[key]).toBeGreaterThan(aim[key]);
  }
  f.cds.expose = 0;
  wear(g, 'mace', 'weapon', { virtues: ['quarry'] });
  hitFoe(g, f, { ...strike, basic: true }, h.x, h.y);
  expect(f.cds.shatter).toBe(3);
  expect(braced(f)).toBe(false);
  expect(hit(false).force).toBeGreaterThan(stop.force);
});

test.each([156, 186, 210, 220])('綱の間で待つと、遠くからも顎が届く　距離 %i', d => {
  const g = arena(), h = g.hero, f = begin(g, 'keel', 'net', d), hp = h.hp, fx = f.x;
  run(g, 69);
  expect(h.hp).toBe(hp);
  const mark = g.tells.find(t => t.omen === 'water')!;
  expect(inShape(mark, h.x, h.y, h.r)).toBe(true);
  expect(giantPose(f).name).toBe('run');
  const p = joint(f);
  const frames = new Set<number>();
  for (let i = 0; i < 40; i++) {
    const was = f.x; run(g, 1);
    expect(Math.abs(f.x - was)).toBeLessThan(10);
    if (f.poseT > 0.25 && f.poseT < 0.64) frames.add(giantPose(f).frame);
  }
  expect(frames.size).toBe(4);
  expect(f.x).toBeLessThan(fx - 80);
  expect(joint(f).x).toBeLessThan(p.x - 80);
  expect(h.hp).toBeLessThan(hp);
  const hit = g.takeFx().find(e => e.k === 'splash' && e.text === 'keel');
  expect(hit).toMatchObject({ x: mark.x, y: mark.y, r: mark.r });
  expect(f.cds.expose).toBeGreaterThan(0);
});

test.each(['脇へ避ける', '船を崩す', '深み', '石壁', '杭', '足止め'])('船の滑り出しと噛み跡に介入　%s', mode => {
  const g = arena(), h = g.hero, f = begin(g, 'keel', 'net', 190), hp = h.hp, fx = f.x;
  run(g, 71);
  const mark = g.tells.find(t => t.omen === 'water')!;
  expect(inShape(mark, h.x, h.y, h.r)).toBe(true);
  const cell = g.zone.cellOf(f.x - 67, f.y);
  if (mode === '脇へ避ける') h.y += 60;
  if (mode === '船を崩す') stagger(g, f);
  if (mode === '石壁') g.zone.nav[cell] = SOLID;
  if (mode === '杭') g.zone.nav[cell] = WALLED;
  if (mode === '深み') g.zone.nav[cell] = WATERY;
  if (mode === '足止め') f.root = 1;
  run(g, 45);
  expect(foothold(g.zone, f.kind, f.x, f.y)).toBe(true);
  expect(g.tells).not.toContain(mark);
  expect(h.hp < hp).toBe(mode === '深み');
  const hit = g.takeFx().find(e => e.k === 'splash' && e.text === 'keel');
  if (mode === '深み' || mode === '脇へ避ける') expect(hit?.x).toBe(mark.x);
  else {
    expect(hit).toBeUndefined();
    expect(f.x).toBeGreaterThan(fx - 65);
  }
});

test('船尾を持ち上げる間に船首の方へ潜ると、叩きつけを背に顎の輪を狙える', () => {
  for (const behind of [false, true]) {
    const g = arena(), h = g.hero, f = begin(g, 'keel', 'hull', 52), hp = h.hp;
    run(g, 3);
    const mark = g.tells[0];
    expect(inShape(mark, h.x, h.y, h.r)).toBe(true);
    const first = f.heading;
    run(g, 18);
    expect(Math.cos(f.heading - first)).toBeLessThan(0.85);
    if (behind) h.x = f.x + 59;
    run(g, 38);
    expect(h.hp < hp).toBe(!behind);
    expect(joint(f).x).toBeGreaterThan(f.x);
    expect(braced(f)).toBe(false);
  }
});

test.each(['一歩横へ', 'そこに残る', '体勢を崩す'])('二つの拳の跡の間を走る炉の息　%s', mode => {
  const g = arena(), h = g.hero, f = begin(g, 'kiln', 'hammer', 172), hp = h.hp;
  run(g, 105);
  const fists = g.takeFx().filter(e => e.k === 'kilnstrike');
  expect(fists.length).toBe(2); expect(fists[0].y).not.toBe(fists[1].y);
  expect(h.hp).toBe(hp); expect(braced(f)).toBe(false);
  const mark = g.tells.find(t => t.omen === 'ember')!;
  expect(inShape(mark, h.x, h.y, h.r)).toBe(true);
  if (mode === '一歩横へ') h.y += 48;
  if (mode === '体勢を崩す') hitFoe(g, f, { ...strike, poise: 140 }, h.x, h.y);
  run(g, 64);
  expect(g.tells).not.toContain(mark);
  expect(h.hp < hp).toBe(mode === 'そこに残る');
  const breath = g.takeFx().find(e => e.k === 'bellows');
  if (mode === '体勢を崩す') expect(breath).toBeUndefined();
  else expect(breath).toMatchObject({ x: mark.x, y: mark.y, a: mark.dir, r: mark.r });
});
