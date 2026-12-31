import { expect, test } from 'vitest';
import { circle } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { arena, foe, run } from '../helpers/game';

test.each([0, 3.99, 4.3, 4.7])('撤退までの間に刻まれた番人の影は予兆と同時に消す。部屋を離れて %s 秒からの一手', away => {
  const g = arena(), h = g.hero;
  const f = foe(g, 'nameless', -252, 0, { rank: 3, still: true });
  f.boss = 'nameless'; f.pack = 5; g.boss = f;
  f.hp = f.max * 0.4; f.phase = 1; f.homeX = h.x - 690; f.away = away;
  f.burnT = f.bleedT = f.rotT = 4; f.burn = f.bleed = f.rot = 18;
  FOES.nameless.moves.find(q => q.id === 'erase')!.run(g, f).next();
  const other = foe(g, 'zombie', -73, 0, { still: true }); other.pack = 12;
  const seen = g.tell(other, circle(other.x, h.y, 37), 4);
  run(g, 68);
  expect(g.tells).toContain(seen);
  expect(g.tells.some(q => q.by === 'nameless')).toBe(away === 0);
  run(g, 20);
  if (away) {
    expect(g.boss).toBeNull();
    expect(h.hp).toBe(g.stats.hp);
    expect(f.hp).toBe(f.max);
    expect(f.burnT + f.bleedT + f.rotT).toBe(0);
  } else {
    expect(g.boss).toBe(f);
    expect(h.hp).toBeLessThan(g.stats.hp);
    expect(f.hp).toBeLessThan(f.max * 0.4);
  }
});

test.each(['討伐', '撤退'])('%s で終わらせるのは主と従者の攻撃だけ。別の群れの矢と地形の火、主人公の追撃は残す', how => {
  const g = arena(), h = g.hero;
  const f = foe(g, 'nameless', -350, 0, { rank: 3 });
  f.boss = 'nameless'; f.pack = 1; g.boss = f;
  const aide = foe(g, 'archer', -285); aide.pack = f.pack;
  const outside = foe(g, 'archer', -180); outside.pack = 3;
  let shots = 0, hero = 0;
  for (const a of [f, aide, outside]) {
    g.foeShot(a, 0, 60, 10, 'pierce', 'arrow');
    g.foePatch('fire', a.x, a.y, 24, 2, 5, a.id);
    g.tell(a, circle(a.x, a.y, 20), 1, true);
    g.foeAfter(a, 0.4, () => { shots++; });
  }
  g.foePatch('fire', h.x + 120, h.y, 24, 3, 10);
  g.after(0.3, () => { hero++; });
  if (how === '撤退') {
    g.bossReset(f);
    // 同じ主をすぐに起こしても先ほどの攻撃は戻らない。
    g.wake(f);
  } else {
    f.hp = 0; f.state = 'dead'; g.onFoeDead(f);
  }
  expect(g.patches.map(p => p.from)).toEqual([outside.id, undefined]);
  expect(g.shots.map(p => p.from)).toEqual([outside.id]);
  expect(g.tells.map(p => p.from)).toEqual([outside.id]);
  expect(aide.state).toBe('dead');
  run(g, 32);
  expect(shots).toBe(1);
  expect(hero).toBe(1);
});

test.each(['quarry', 'nurse', 'firstkeeper'])('%s は部屋へ戻る途中の壁で足踏みせず、自分が通れる角を回る', id => {
  const g = arena({ seed: 13 }), z = g.zone, h = g.hero;
  h.x = h.y = 2052;
  const f = foe(g, id, 0, 0, { rank: 3 });
  f.boss = id; g.boss = f; f.hp = f.max * 0.7;
  for (let x = 136; x <= 160; x += 8) for (let y = -40; y <= 56; y += 8)
    z.nav[z.cellOf(f.homeX + x, f.homeY + y)] = SOLID;
  f.x += 278; f.out = 278; h.x += 541;
  for (let i = 0; i < 320; i++) {
    const x = f.x, y = f.y;
    run(g, 1);
    expect(z.fits(f.x, f.y, 7)).toBe(true);
    const d = Math.hypot(f.x - x, f.y - y);
    expect(d).toBeLessThan(4);
    if (f.moving) expect(d).toBeGreaterThan(0);
  }
  expect(Math.hypot(f.x - f.homeX, f.y - f.homeY)).toBeLessThan(31);
  expect(g.boss).toBe(f);
});

test('焼け残った子供部屋の廊下。ドロテを縁に押し戻す時も歩く時と同じ足幅を取る', () => {
  const g = new Game({ seed: 123456, origin: 'sexton' }); g.enter('manordeep');
  const f = g.foes.find(q => q.boss === 'nurse')!, h = g.hero;
  g.foes = [f]; g.boss = f; f.state = 'chase'; f.tgt = h; f.think = 2;
  // 通しプレイで動けなくなった、廊下と主の間の境。半径6なら立てるが、7だと壁に掛かる。
  const x = f.homeX + 491.902, y = f.homeY + 30.375;
  expect(g.zone.fits(x, y, 6)).toBe(true);
  expect(g.zone.fits(x, y, 7)).toBe(false);
  f.out = Math.hypot(x - f.homeX, y - f.homeY);
  f.x = x + 3; f.y = y;
  h.x = f.homeX + 666.136; h.y = f.homeY + 52.112;
  run(g, 1);
  expect(g.zone.fits(f.x, f.y, 7)).toBe(true);
  run(g, 96);
  expect(g.boss).toBe(f);
  expect(Math.hypot(f.x - f.homeX, f.y - f.homeY)).toBeLessThan(445);
});

test('焼けた館の裏の長い壁。いったん部屋から遠ざかっても、袋小路を抜けるまで足を止めない', () => {
  const g = new Game({ seed: 42, origin: 'cleanser' }); g.level = 22; g.enter('manor');
  const z = g.zone, h = g.hero, f = g.foes.find(q => q.boss === 'manor')!;
  g.foes = [f]; g.boss = f; f.state = 'chase'; f.tgt = h; f.think = 2;
  // 大広間から鎖と四度の突進で廊下の隣へ飛び出した位置。主と主人公は別々の腕にいる。
  f.x = 1000; f.y = 2112; h.x = 944; h.y = 2416; f.hp = 16519;
  f.out = Math.hypot(f.x - f.homeX, f.y - f.homeY);
  expect(z.fits(f.x, f.y, 7)).toBe(true);
  expect(z.passes(h.x, h.y, 5)).toBe(true);
  expect(z.sees(f.x, f.y, h.x, h.y)).toBe(false);
  let close = false, walked = 0;
  for (let i = 0; i < 240 && !f.script; i++) {
    const x = f.x, y = f.y;
    run(g, 1);
    const d = Math.hypot(f.x - x, f.y - y);
    expect(d).toBeLessThan(3);
    expect(z.fits(f.x, f.y, 7)).toBe(true);
    if (f.moving && d > 0.1) walked++;
    if (Math.hypot(f.x - h.x, f.y - h.y) < 90 && !z.sees(f.x, f.y, h.x, h.y)) {
      close = true;
      expect(f.away).toBeGreaterThan(1);
    }
  }
  expect(close).toBe(true);
  expect(walked).toBeGreaterThan(120);
  expect(z.sees(f.x, f.y, h.x, h.y)).toBe(true);
  expect(f.away).toBe(0);
  expect(f.state).toBe('act');
  expect(f.hp).toBe(16519);
});

test('主が迂回中に扉を閉じたら、古い道を捨てて反対の端を回り直す', () => {
  const g = arena(), z = g.zone, h = g.hero;
  const f = foe(g, 'manor', 0, 0, { rank: 3 });
  f.boss = 'manor'; g.boss = f; f.hp *= 0.9;
  f.x += 278; f.out = 278; h.x += 541;
  const block = (y0: number, y1: number) => {
    for (let x = 136; x < 168; x += 8) for (let y = y0; y < y1; y += 8)
      z.nav[z.cellOf(f.homeX + x, f.homeY + y)] = SOLID;
    z.navStamp++;
  };
  block(-180, 136);
  run(g, 32);
  expect(f.y).toBeGreaterThan(f.homeY);
  block(136, 480);
  let top = f.y;
  for (let i = 0; i < 520; i++) {
    const x = f.x, y = f.y;
    run(g, 1);
    top = Math.min(top, f.y);
    expect(z.fits(f.x, f.y, 7)).toBe(true);
    expect(Math.hypot(f.x - x, f.y - y)).toBeLessThan(3);
  }
  expect(top).toBeLessThan(f.homeY - 180);
  expect(Math.hypot(f.x - f.homeX, f.y - f.homeY)).toBeLessThan(31);
  expect(g.boss).toBe(f);
});

function blowAtEdge(id: string, d: number) {
  const g = arena(), h = g.hero, f = foe(g, 'warden', 0, 0, { rank: 3 });
  f.boss = 'warden'; g.boss = f;
  f.x += 250; f.out = 250; f.state = 'act'; f.tgt = h; f.think = 2;
  h.x += d; h.ghost = 3;
  f.script = FOES.warden.moves.find(m => m.id === id)!.run(g, f);
  return { g, f, h };
}

test.each([498, 555, 620])('主人公が主の間を出ても、守備長が跳んで落ちる先は影の中心に残る。距離 %i', d => {
  const { g, f, h } = blowAtEdge('cross', d);
  run(g, 1);
  const shadow = g.tells.find(t => t.cast === 'man')!;
  const x = shadow.x, y = shadow.y;
  expect(x - f.homeX).toBe(Math.min(560, d));
  h.x = f.homeX + 644;
  run(g, 58);
  const slam = g.takeFx().find(q => q.k === 'slam')!;
  expect(slam.x).toBeCloseTo(x);
  expect(slam.y).toBeCloseTo(y);
  expect(f.x).toBeCloseTo(x);
  expect(f.y).toBeCloseTo(y);
  const wave = g.tells.find(q => q.shape === 'ring')!;
  expect(wave.x).toBeCloseTo(x);
  expect(wave.y).toBeCloseTo(y);
});

test('柵の端では着地できる側に影を出す。着地までに塞がると、衝撃は動かさず主の足だけを脇へ下ろす', () => {
  const { g, f, h } = blowAtEdge('cross', 498);
  const z = g.zone;
  z.nav[z.cellOf(h.x + 6, h.y)] = SOLID;
  expect(z.passes(h.x, h.y, h.r)).toBe(true);
  expect(z.fits(h.x, h.y, 8)).toBe(false);
  run(g, 1);
  const { x, y } = g.tells.find(t => t.cast === 'man')!;
  expect(z.fits(x, y, 8)).toBe(true);
  run(g, 38);
  z.nav[z.cellOf(x, y)] = SOLID;
  z.navStamp++;
  h.x = f.homeX + 640;
  run(g, 20);
  expect(z.fits(f.x, f.y, 7)).toBe(true);
  expect(g.takeFx().find(q => q.k === 'slam')).toMatchObject({ x, y });
  expect(g.tells.find(q => q.shape === 'ring')).toMatchObject({ x, y });
});

test('守備長の突進は、主人公が途中で部屋を出ても予告した道を走り切る', () => {
  const { g, f, h } = blowAtEdge('ram', 430);
  run(g, 1);
  const lane = g.tells.find(q => q.omen === 'track')!;
  const end = lane.x + lane.r;
  expect(end).toBe(f.homeX + 560);
  h.x = f.homeX + 648;
  let steps = 0;
  for (let i = 0; i < 125 && g.tells.includes(lane); i++) {
    const x = f.x;
    run(g, 1);
    if (f.pose !== 'run') continue;
    expect(f.x).toBeGreaterThan(x);
    expect(f.x).toBeLessThanOrEqual(end + 0.01);
    expect(lane.x).toBeCloseTo(f.x);
    expect(lane.y).toBeCloseTo(f.y);
    steps++;
  }
  expect(steps).toBe(48);
  expect(f.x).toBeCloseTo(end);
  expect(g.tells).not.toContain(lane);
});

function nearDoor(id: string, move: string) {
  const g = arena({ seed: 4 }), h = g.hero, f = foe(g, id, 0, 0, { rank: 3 });
  f.boss = id; g.boss = f; f.x += 420; f.out = 420;
  f.phase = 2; f.state = 'act'; f.tgt = h; f.think = 2;
  h.x += 497; h.ghost = 16;
  f.script = FOES[id].moves.find(m => m.id === move)!.run(g, f);
  run(g, 12);
  h.x += 122;
  return { g, f, h };
}

test('根を食う母が飛び出す所から体だけが戻らない。続く二つの輪も同じ足元から出る', () => {
  const { g, f } = nearDoor('broodmother', 'dig');
  run(g, 50);
  const { x, y } = g.tells.find(t => t.r === 72)!;
  expect(x).toBe(f.homeX + 560);
  run(g, 44);
  expect(g.takeFx().find(q => q.k === 'slam')).toMatchObject({ x, y });
  expect(f).toMatchObject({ x, y });
  const rings = g.tells.filter(t => t.shape === 'ring');
  expect(rings).toHaveLength(2);
  for (const wave of rings) expect(wave).toMatchObject({ x, y });
});

test('ヒルデは縄の予告を辿り、端まで来たら部屋の方へ振り戻す', () => {
  const { g, f } = nearDoor('ropewife', 'last');
  const lane = g.tells.find(t => t.omen === 'rope')!;
  expect(lane.x + lane.r).toBe(f.homeX + 560);
  for (let i = 0; i < 100 && g.tells.includes(lane); i++) run(g, 1);
  expect(f.x).toBeCloseTo(lane.x + lane.r);
  expect(f.y).toBeCloseTo(lane.y);
  run(g, 12);
  const back = g.tells.find(t => t.omen === 'rope')!;
  expect(back.x).toBeCloseTo(f.x);
  expect(Math.cos(back.dir)).toBeCloseTo(-1);
  expect(back.r).toBeGreaterThan(400);
});

test('館の主が暗がりから現れた所に姿と突進の印が残る', () => {
  const { g, f } = nearDoor('manor', 'last');
  let signs = 0;
  for (let i = 0; i < 180; i++) {
    for (const q of g.takeFx()) if (q.k === 'howl') {
      expect(f.x).toBeCloseTo(q.x);
      expect(f.y).toBeCloseTo(q.y);
      expect(Math.hypot(f.x - f.homeX, f.y - f.homeY)).toBeLessThanOrEqual(560.01);
      const lane = g.tells.find(t => t.omen === 'track')!;
      expect(lane.x).toBeCloseTo(f.x);
      expect(lane.y).toBeCloseTo(f.y);
      signs++;
    }
    run(g, 1);
  }
  expect(signs).toBeGreaterThan(2);
});
