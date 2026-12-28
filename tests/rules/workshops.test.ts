import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { foeDied } from '../../src/game/death';
import { FOES } from '../../src/game/foes';
import { circle, strike } from '../../src/game/combat';
import { spotShown, useSpot } from '../../src/game/spots';
import { angle, dist, forward, mark, spot, flag } from '../../src/game/paths/wayside';
import { watch } from '../../src/game/paths/workshops';
import { run, foe } from '../helpers/game';

function enter(id: string, seed = 42) {
  const g = new Game({ seed }); g.enter(id);
  g.time = 150; g.hero.ward = 99999; g.hero.wardT = 900; g.hero.ghost = 0;
  return g;
}
function touch(g: Game) {
  const p = spot(g, 'tool');
  expect(spotShown(g, p)).toBe(true);
  Object.assign(g.hero, { x: p.x, y: p.y });
  useSpot(g, p);
}
function hit(g: Game) {
  const p = mark(g, 'tool');
  strike(g, circle(p.x, p.y, 14), { type: 'blunt', dmg: 1 });
}
function owner(g: Game) {
  return g.foes.find(q => g.zone.packs[q.pack - 1]?.guard === g.zone.id + '/wing')!;
}

test('研ぎ師の台から、叩いた方へ一度だけ刃が跳ぶ', () => {
  const g = enter('gallows'), p = mark(g, 'tool');
  g.foes = [];
  const d = angle(p, mark(g, 'wing'));
  Object.assign(g.hero, forward(p, d, -48));
  const f = foe(g, 'skeleton', 0, 0, { still: true, hp: 9999 });
  Object.assign(f, forward(p, d, 91));
  hit(g); run(g, 30);
  expect(f.hp).toBeLessThan(f.max);
  const loss = f.hp;
  hit(g); run(g, 42);
  expect(f.hp).toBe(loss);
});

test('脇の二枚の格子が飛び道具と人を区切り、時間で崩れる', () => {
  const g = enter('fort');
  g.foes = []; touch(g);
  expect(g.relics.walls).toHaveLength(2);
  for (const w of g.relics.walls) {
    const p = forward(w, w.dir, -2), q = forward(w, w.dir, 2);
    expect(g.relics.across(p.x, p.y, q.x, q.y)).toBe(w);
  }
  run(g, 665); expect(g.relics.walls).toHaveLength(0);
  expect(spotShown(g, spot(g, 'tool'))).toBe(false);
});

test('剣塚で剣に手を添えると味方が立ち、中央へ踏み込むと埋葬列が起きる', () => {
  const g = enter('swords'); g.foes = [];
  touch(g); run(g, 61);
  expect(g.allies.some(q => q.kind === 'shade')).toBe(true);
  Object.assign(g.hero, mark(g, 'wing')); run(g, 3);
  expect(flag(g, 'stirred:procession')).toBe(1);
});

test('金床の音で馬が走り、人を踏み、移動後も戦闘に復帰する', () => {
  const g = enter('bridge');
  const p = mark(g, 'tool'), horse = g.foes.find(f => f.kind === 'horse' && dist(p, f) < 410)!;
  const f = owner(g);
  g.foes = [horse, f];
  Object.assign(g.hero, forward(p, angle(p, horse), -42));
  // 厩の通路上で、実際の馬の真正面に立たせる。
  Object.assign(f, forward(horse, angle(horse, p), 39));
  f.state = 'stagger'; f.stateT = 4; f.traits = [];
  const x = horse.x, y = horse.y;
  hit(g); run(g, 39);
  expect(dist(horse, { x, y })).toBeGreaterThan(59);
  expect(f.hp).toBeLessThan(f.max);
  expect(horse.state === 'act' && !horse.script).toBe(false);
});

test('七本の綱は水路の番人を引いてから水門に叩きつける', () => {
  const g = enter('abbey'), f = owner(g), p = mark(g, 'anchor');
  g.foes = [f]; f.state = 'stagger'; f.stateT = 5; f.traits = [];
  const before = dist(f, p);
  touch(g); run(g, 25);
  expect(dist(f, p)).toBeLessThan(before - 84);
  run(g, 28);
  expect(f.hp).toBeLessThan(f.max);
});

test('十号室の薬を先に取れる。再入場しても一本のみ', () => {
  const g = enter('inn'); g.hero.flasks = 0;
  touch(g); expect(g.hero.flasks).toBe(1);
  g.enter('inn'); expect(spotShown(g, spot(g, 'tool'))).toBe(false);
});

test('畝から突き出た根に近い者だけが縛られる', () => {
  const g = enter('tree'); g.foes = []; touch(g);
  // 土地と同段階の普通の屍者が、一撃で消えずに拘束されること。
  const f = foe(g, 'zombie', 0, 0, { still: true, level: g.zoneLevel() });
  Object.assign(f, mark(g, 'furrow1'));
  run(g, 102);
  expect(f.hp).toBeLessThan(f.max); expect(f.hp).toBeGreaterThan(0); expect(f.root).toBeGreaterThan(1);
  expect(g.hero.statuses.root).toBe(0);
});

test('火皿の所だけで点火しても伝わる。逆から火を点ければ待たずに燃える', () => {
  for (const manual of [true, false]) {
    const g = enter('chapel'); g.foes = []; touch(g);
    const a = g.patches.filter(p => p.kind === 'oil');
    expect(a.length).toBeGreaterThan(4);
    for (const [i, p] of a.entries()) {
      expect(g.zone.blocksShot(p.x, p.y)).toBe(false);
      if (i) expect(g.zone.sees(a[i - 1].x, a[i - 1].y, p.x, p.y)).toBe(true);
    }
    if (manual) g.igniteAt(a[0].x, a[0].y, 4);
    run(g, 100);
    expect(a.every(p => p.kind === (manual ? 'fire' : 'oil'))).toBe(true);
    if (!manual) run(g, 179);
    expect(a.every(p => p.kind === 'fire')).toBe(true);
  }
});

test('弁当箱は途中で離すと落ちる。上げきれば櫃が出て、二人が鉤をかける', () => {
  const g = enter('quarry'); g.foes = [];
  const chest = spot(g, 'stores');
  touch(g); run(g, 41); Object.assign(g.hero, mark(g, 'wing')); run(g, 60);
  expect(spotShown(g, chest)).toBe(false); touch(g); run(g, 209);
  expect(spotShown(g, chest)).toBe(true);
  expect(g.foes.filter(f => f.kind === 'climber')).toHaveLength(2);
});

test('白い名札があると谷の兵が書記の方を向いて剣を降らす', () => {
  const g = enter('valley');
  touch(g); Object.assign(g.hero, mark(g, 'wing')); run(g, 88);
  expect(g.tells.some(t => t.omen === 'shadow' && t.r === 43)).toBe(true);
});

test('暦の両側へ交互に光が落ちる。範囲と予告の時間が重ならない', () => {
  const g = enter('tower'); g.foes = [];
  Object.assign(g.hero, mark(g, 'noon1'));
  run(g, 104); const first = g.tells.find(t => t.omen === 'star')!;
  expect(dist(g.hero, first)).toBeLessThan(65);
  run(g, 195);
  const next = g.tells.filter(t => t.omen === 'star');
  expect(next).toHaveLength(1);
  expect(dist(first, next[0])).toBeGreaterThan(174);
});

test('犬番の近くで鎖を鳴らすと、犬が鞭を噛む', () => {
  const g = enter('manor'), f = owner(g);
  const dog = g.foes.find(q => q.kind === 'dog' && dist(q, mark(g, 'tool')) < 452)!;
  g.foes = [dog, f];
  f.state = 'stagger'; f.stateT = 8; f.traits = [];
  dog.x = f.x - 20; dog.y = f.y;
  touch(g); run(g, 3);
  expect(f.root).toBeGreaterThan(0.8); expect(f.hp).toBeLessThan(f.max);
});

test('骨を先に砕けば手は出ない。後なら周りで生き残った手の分だけ身を守る', () => {
  for (const first of [true, false]) {
    const g = enter('crypt');
    g.foes = []; g.hero.ward = 0;
    if (first) touch(g);
    Object.assign(g.hero, mark(g, 'handpile')); run(g, 56);
    expect(g.foes.some(f => f.kind === 'hand')).toBe(!first);
    if (!first) { touch(g); expect(g.hero.ward).toBeGreaterThan(0); }
  }
});

test('巡る明かりを避ければ賄いの櫃を開けられる。閂を打つと番人が出る', () => {
  const g = enter('cathedral'), p = spot(g, 'stores');
  g.tick = 0;
  Object.assign(g.hero, { x: p.x, y: p.y }); run(g, 1);
  useSpot(g, p); expect(flag(g, 'stores')).toBe(1); expect(owner(g)).toBeUndefined();
  hit(g); expect(owner(g)).toBeDefined();
  const t = enter('cathedral'); Object.assign(t.hero, watch(t)); run(t, 1);
  expect(owner(t)).toBeDefined();
});

test.each([7, 42, 321, 9377, 123456])('大聖堂 %i では、灯がどちらの端を照らしている時も閂を避けて箱に手が届く', seed => {
  const g = enter('cathedral', seed), p = spot(g, 'stores');
  const z = g.zone, q = z.near(p.x, p.y, 7, p.r);
  expect(z.fits(q.x, q.y, 7)).toBe(true);
  expect(dist(q, p)).toBeLessThan(p.r);
  Object.assign(g.hero, { x: q.x, y: q.y });
  for (const tick of [0, Math.round(Math.PI * 89)]) {
    g.tick = tick; run(g, 1);
    expect(owner(g)).toBeUndefined();
  }
  useSpot(g, p); expect(flag(g, 'stores')).toBe(1);
});

test('番人がいない時だけ聖者の兵と館の主の食事が消える。大群には影響しない', () => {
  for (const [zone, id] of [['crypt', 'spill'], ['manor', 'feed']]) {
    const g = enter(zone), f = g.foes.find(q => q.boss)!;
    f.hp *= 0.63;
    if (zone === 'manor') {
      const q = foe(g, 'dog', 0); q.x = f.x + 50; q.y = f.y;
      q.hp = 0; q.state = 'dead'; foeDied(g, q);
      run(g, 21); // 食べられるのは、倒れ切った後の死体。
    }
    const move = FOES[f.kind].moves.find(q => q.id === id)!;
    expect(move.when?.(g, f)).toBe(true);
    g.flags['won:' + zone + '/wing'] = 1;
    expect(move.when?.(g, f)).toBe(false);
    f.horde = true;
    expect(move.when?.(g, f)).toBe(true);
  }
});

test('実際に弓から飛んだ矢も砥石の刃を弾き飛ばす。砥石より向こうの敵を狙える', () => {
  const g = enter('gallows');
  g.foes = [];
  const tool = mark(g, 'tool'), dir = angle(tool, mark(g, 'wing'));
  const p = forward(tool, dir, -84);
  Object.assign(g.hero, p);
  const enemy = foe(g, 'skeleton', 0, 0, { hp: 9999, still: true });
  Object.assign(enemy, forward(tool, dir, 71));
  const s = g.shoot({ team: 'hero', ...p, z: 12, r: 4, vx: 650 * Math.cos(dir), vy: 650 * Math.sin(dir),
    hit: { type: 'pierce', dmg: 1, far: true }, look: 'arrow', pierce: 0, home: 0, ret: false, life: 1, chain: 0 });
  run(g, 42);
  expect(flag(g, 'tool')).toBe(1);
  expect(s.seen.has(enemy.id)).toBe(false);
  expect(enemy.hp).toBeLessThan(enemy.max);
});

test('採石場では取っ手に手が届くぎりぎりの位置でも最後まで巻ける', () => {
  const g = enter('quarry'), h = g.hero, handle = spot(g, 'tool'), tool = mark(g, 'tool');
  const p = forward(handle, angle(tool, handle), handle.r + 4);
  Object.assign(h, p);
  expect(dist(h, tool)).toBeGreaterThan(58);
  run(g, 1);
  expect(g.near?.spot).toBe(handle);
  run(g, 1, { use: true }); run(g, 214);
  expect(spotShown(g, spot(g, 'stores'))).toBe(true);
});
