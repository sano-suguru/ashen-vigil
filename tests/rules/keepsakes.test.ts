import { expect, test } from 'vitest';
import { hurtHero } from '../../src/game/combat';
import { DAY_LEN } from '../../src/game/clock';
import { loadGame, saveGame } from '../../src/game/save';
import type { Game } from '../../src/game/game';
import { SOLID } from '../../src/world/zone';
import { foe, run } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';

const still = { hp: 1e6, still: true };
const attack = (i: number) => ({ attack: !i });
function third(g: Game) {
  g.hero.combo = 2;
  g.hero.comboT = 2;
}

test('時が止まるのは近くの敵と弾。外の敵、自分の矢、過ぎる夜は止まらない', () => {
  const g = heirloom('spear', 'firstwatch'), h = g.hero;
  const close = foe(g, 'zombie', -108), far = foe(g, 'skeleton', 375);
  const arrow = (team: 'hero' | 'foe', x: number) => g.shoot({ team, x: h.x + x, y: h.y - 27, z: 12, vx: -231, vy: 0, life: 3, r: 6, look: 'arrow', hit: { type: 'pierce', dmg: 10 }, ret: false, home: 0, chain: 0, pierce: 0 });
  const ours = arrow('hero', 112), theirs = arrow('foe', 112), distant = arrow('foe', 408);
  g.time = 155; h.hp = 1;
  hurtHero(g, 10000, 'cut', h.x + 40, h.y);
  run(g, 18);
  expect(h.hp).toBeGreaterThanOrEqual(g.stats.hp * 0.25);
  expect(g.time).toBeGreaterThan(155.2);
  expect(close.pace).toBe(0);
  expect(far.pace).toBeGreaterThan(0);
  expect(ours.t).toBeGreaterThan(0);
  expect(theirs.t).toBe(0);
  expect(distant.t).toBeGreaterThan(0);
  run(g, 80);
  expect(close.pace).toBeGreaterThan(0);
  expect(theirs.t).toBeGreaterThan(0);
  expect(g.relics.keeps.still).toBeNull();
});

test('最初の番人の兜は記録から戻っても、次の夜が明けるまで使えない', () => {
  const g = heirloom('bow', 'firstwatch');
  g.enter('home'); g.hero.ghost = 0; g.hero.hp = 1;
  hurtHero(g, 1e5, 'cut', 0, 0);
  expect(g.hero.dead).toBe(0);
  const saved = saveGame(g), same = loadGame(saved)!, next = loadGame(saved)!;
  expect(same.flags.lastStandDay).toBe(same.day);
  same.hero.ghost = 0;
  hurtHero(same, 1e5, 'cut', 0, 0);
  expect(same.hero.dead).toBeGreaterThan(0);
  next.time = DAY_LEN - 0.01;
  run(next, 2);
  expect(next.day).toBeGreaterThan(same.day);
  next.hero.ghost = 0;
  hurtHero(next, 1e5, 'cut', 0, 0);
  expect(next.hero.dead).toBe(0);
  expect(next.relics.keeps.still).toBeTruthy();
});

test('猟犬は三打目で離れ、血の匂いを追う。壁には止まり、振った後で主人公が曲がってもついてこない', () => {
  for (const scenario of ['straight', 'scent', 'blocked']) {
    const g = heirloom('sword', 'hound');
    const a = foe(g, 'archer', 143, 0, still), b = foe(g, 'zombie', 45, 100, still);
    if (scenario === 'scent') b.bleedT = 4;
    if (scenario === 'blocked') for (let i = -100; i <= 100; i += 4) g.zone.nav[g.zone.cellOf(g.hero.x + 95, g.hero.y + i)] = SOLID;
    third(g);
    run(g, 61, i => ({ ...attack(i), my: i > 21 ? -1 : 0 }));
    expect(a.hp < a.max, scenario).toBe(scenario === 'straight');
    expect(b.slow > 0, scenario).toBe(scenario === 'scent');
    expect(g.takeFx().filter(e => e.k === 'hound')).toHaveLength(1);
  }
});

test('錨を地面に下ろす。立っている敵を巻き込むが、飛んでいる間や壁の向こうには届かない', () => {
  const g = heirloom('mace', 'ballast'), h = g.hero;
  for (let i = -100; i <= 100; i += 4) g.zone.nav[g.zone.cellOf(h.x + 76, h.y + i)] = SOLID;
  const side = foe(g, 'zombie', 34, -74, still), behind = foe(g, 'zombie', 101, 0, still);
  const above = foe(g, 'skeleton', 39, 75, still);
  above.z = 29;
  third(g);
  run(g, 93, attack);
  expect(side.hp).toBeLessThan(side.max);
  expect(side.y).toBeGreaterThan(h.y - 69);
  expect(behind.hp).toBe(behind.max);
  expect(above.hp).toBe(above.max);
  expect(g.takeFx().filter(e => e.k === 'anchorcast')).toHaveLength(1);
  expect(g.relics.keeps.pool).toBeNull();
});

test('拍車で長く踏み込み、駆け抜けた兵を一度ずつ焼く。格子は走り切った区間を覆う', () => {
  const g = heirloom('mace', 'riderboot', 'lychkey'), x = g.hero.x;
  const foes = [30, 115].map(dx => foe(g, 'zombie', dx, -3, still));
  run(g, 19, i => ({ dodge: !i, mx: !i ? 1 : 0 }));
  expect(g.hero.act?.pose).toBe('charge');
  expect(g.relics.keeps.hooves.length).toBeGreaterThan(3);
  run(g, 17);
  const log = g.takeFx();
  expect(g.hero.x - x).toBeGreaterThan(112);
  expect(g.relics.walls.find(w => w.kind === 'bolt')!.half * 2).toBeCloseTo(g.hero.x - x, -1);
  for (const f of foes) {
    expect(f.burnT).toBeGreaterThan(0);
    expect(log.filter(e => e.k === 'hit' && e.id === f.id)).toHaveLength(1);
  }
});
