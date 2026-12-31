import { expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Foe } from '../../src/game/types';
import { FOES } from '../../src/game/foes';
import { hitFoe, inShape, stagger } from '../../src/game/combat';
import { GIANTS, braced, standingRoom, foothold, giantPose, joint, openJoint } from '../../src/game/giants';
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

test.each(Object.keys(GIANTS))('%s は狭い堤を渡れなくても引き返して丘の裏へ回れる', kind => {
  const g = arena(), z = g.zone, h = g.hero;
  const f = foe(g, kind, 245);
  f.moveDir = f.heading = Math.PI; f.delays.recover = 60;
  // 岸辺に向かって入るだけでは挟まる。背後の角まで一度離れ、土手の外側に回る。
  for (let i = -22; i <= 22; i++) {
    if (Math.abs(i) > 1)
      z.nav[z.cellOf(h.x + 126, h.y + 8*i)] = SOLID;
    for (let j = 0; j < 27; j++)
      z.nav[z.cellOf(h.x + 126 + j*8, h.y + Math.sign(i || 1) * 176)] = SOLID;
  }
  expect(z.sees(f.x, f.y, h.x, h.y)).toBe(true);
  expect(z.fits(h.x+126, h.y, 7)).toBe(true);
  expect(foothold(z, f.kind, h.x+126, h.y)).toBe(false);
  z.navStamp++;
  let far = 0, t = 0;
  for (; t < 60 * 26 && !(Math.hypot(f.x-h.x, f.y-h.y) < 66 && z.sees(f.x, f.y, h.x, h.y)); t++) {
    run(g, 1);
    far = Math.max(far, f.x - h.x);
    if (!foothold(z, f.kind, f.x, f.y)) throw new Error('肩を抜いた ' + t);
  }
  expect(t).toBeLessThan(60 * 26);
  expect(far).toBeGreaterThan(330);
});

test('難破船は水路を渡り、塞がれたら綱の合図が出る前に岸を選び直す', () => {
  const g = arena(), z = g.zone, h = g.hero;
  const f = foe(g, 'keel', 248);
  f.moveDir = f.heading = Math.PI; f.delays.recover = 60;
  for (let i = -18; i <= 18; i++) {
    z.nav[z.cellOf(h.x+130, h.y+i*8)] = WATERY;
    z.nav[z.cellOf(h.x+82, h.y+i*8)] = SOLID;
  }
  z.navStamp++;
  run(g, 35);
  expect(f.crossing?.target.x).toBe(h.x);
  // 道が開く前に立てた杭に、前の道を覚えたまま突っ込まない。
  const y = Math.sign(f.y - h.y || 1);
  for (let i = -18; i <= 18; i++) {
    z.nav[z.cellOf(h.x+82, h.y+i*8)] = WATERY;
    if (i*y >= 5) z.nav[z.cellOf(h.x+130, h.y+i*8)] = WALLED;
  }
  z.navStamp++;
  run(g, 2);
  expect(f.crossing?.stamp === z.navStamp || !f.crossing).toBe(true);
  let feet = false;
  for (let i = 0; i < 350 && f.x - h.x > 62; i++) {
    run(g, 1);
    if (!foothold(z, f.kind, f.x, f.y)) throw new Error('岸を抜けた ' + i);
    if (z.nav[z.cellOf(f.x, f.y)] === WATERY) feet = true;
  }
  expect(feet).toBe(true);
  expect(f.x - h.x).toBeLessThan(64);
});

test('主人公が塀の裏を走り続けても炉は角へ向かい、体を回して出会い頭を狙える', () => {
  const g = arena(), z = g.zone, h = g.hero, x = h.x, y = h.y;
  const f = foe(g, 'kiln', 268);
  f.moveDir = f.heading = Math.PI; f.delays.recover = 60;
  for (let i = -34; i <= 34; i++) z.nav[z.cellOf(x + 120, y + i*8)] = SOLID;
  z.navStamp++;
  let edge = 0, t = 0, back = 0;
  for (; t < 60 * 30; t++) {
    const a = t * 196 / (60 * 58);
    h.x = x + Math.sin(a)*58; h.y = y + Math.cos(a)*58;
    const ox = f.x, oy = f.y;
    run(g, 1);
    if (!foothold(z, f.kind, f.x, f.y)) throw new Error('塀を抜けた ' + t);
    const forward = Math.cos(f.heading) * (f.x-ox) + Math.sin(f.heading) * (f.y-oy);
    back = Math.min(back, forward);
    edge = Math.max(edge, Math.abs(f.y - y));
    if (Math.hypot(f.x-h.x, f.y-h.y) < 68 && z.sees(f.x, f.y, h.x, h.y)) break;
  }
  expect(edge).toBeGreaterThan(280);
  expect(back).toBeGreaterThan(-0.01);
  expect(t).toBeLessThan(60 * 30);
});

test('同じ広場に道があるなら、炉の両足が収まるだけの岩の穴へ置かない', () => {
  const g = arena(), z = g.zone, { x, y } = g.hero;
  for (let i = -3; i <= 3; i++) {
    // 人の肩だけが抜ける口を残す。手前で灯を囲う大群の出発点にはこの条件を使わない。
    if (Math.abs(i) > 1) z.nav[z.cellOf(x + i*8, y + 24)] = SOLID;
    z.nav[z.cellOf(x + i*8, y - 32)] = SOLID;
    z.nav[z.cellOf(x - 32, y + i*8)] = SOLID;
    z.nav[z.cellOf(x + 24, y + i*8)] = SOLID;
  }
  expect(standingRoom(z, 'kiln', x, y)).toEqual({ x, y });
  const q = standingRoom(z, 'kiln', x, y, true)!;
  expect(q.y).toBeGreaterThan(y + 45);
  expect(z.sees(x, y, q.x, q.y)).toBe(true);
  for (let j = 0; j < 108; j++) {
    if (!foothold(z, 'kiln', q.x, q.y+j)) throw new Error('出口のない岩の隙間');
  }
});

test.each(['杭', '深み', '綱を初めて見せる', '岸の顎', '横に誘う'])('難破船が回り込む時、綱を張り直す位置　%s', mode => {
  const g = arena(), z = g.zone, h = g.hero;
  const offset = mode === '岸の顎' ? 91 : 190;
  const f = foe(g, 'keel', offset);
  f.moveDir = f.heading = Math.PI;
  // 細い二本の杭。中央から主人公は見えるが船の幅では抜けられない。
  for (const side of [-1, 1]) z.nav[z.cellOf(h.x + 134, h.y + side * 12)] = mode === '深み' ? WATERY : SOLID;
  z.navStamp++;
  expect(z.sees(f.x, f.y, h.x, h.y)).toBe(true);
  f.crossing = { target: { x: h.x, y: h.y }, origin: { x: f.x, y: f.y }, stamp: z.navStamp,
    route: [{ x: f.x, y: f.y + 80 }] };
  if (mode !== '綱を初めて見せる') f.delays.set('net', 0);
  f.tgt = h;
  run(g, 3);
  if (mode === '杭') {
    expect(f.state).toBe('chase');
    expect(f.y).toBeGreaterThan(h.y);
    expect(f.delays.get('net')).toBe(0);
    expect(g.tells.some(q => q.omen === 'rope')).toBe(false);
    return;
  }
  if (mode === '横に誘う') {
    expect(f.state).toBe('chase');
    // 主人公が横へ出て船底の通れる筋が開いたら、次の角に着く前にも綱を張る。
    h.x += 50; h.y -= 144;
    run(g, 2);
  }
  expect(f.pose).toBe('chain');
  expect(g.tells.filter(q => q.omen === 'rope')).toHaveLength(2);
});
