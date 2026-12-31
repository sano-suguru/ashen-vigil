import { expect, test } from 'vitest';
import { hurtHero } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';
import { foe, run, wear } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';

function guard() {
  const g = heirloom('sword', 'wellchain');
  const h = g.hero;
  h.heading = h.aim = 0;
  h.ghost = 0;
  const block = () => hurtHero(g, 7, 'pierce', h.x + 21, h.y);
  const tick = () => g.relics.keeps.tick(g, 1 / 60);
  return { g, h, k: g.relics.keeps, block, tick };
}

test('井戸蓋は正面で受けた場所に留まり、そこから歩いて初めて足を払える', () => {
  const { g, h, k, block, tick } = guard();
  const a = foe(g, 'skeleton', 30, 0, { hp: 1e5 }), b = foe(g, 'armor', 42, -42, { hp: 1e5 });
  const air = foe(g, 'crow', 47, 0);
  run(g, 1);
  air.z = 23;
  hurtHero(g, 6, 'cut', h.x - 12, h.y);
  expect(k.hook).toBeNull();
  block(); tick();
  const peg = k.hook!;
  expect(peg.hit.size).toBe(0);
  h.x += 75;
  block(); tick();
  expect(peg.hit).toEqual(new Set([a.id]));
  expect(a.hp).toBeLessThan(1e5);
  expect(a.state).toBe('stagger');
  const hp = a.hp;
  h.y -= 75;
  tick();
  expect(peg.hit).toEqual(new Set([a.id, b.id]));
  h.y += 75;
  tick();
  expect(a.hp).toBe(hp);
  expect(k.hook).toBe(peg);
});

test.each(['壁', '距離', '時間', '持ち替え', '死亡'])('井戸蓋の鎖を外す原因は%s。再び受けても続けて置けない', why => {
  const { g, h, k, block, tick } = guard();
  const f = foe(g, 'armor', 66, 0, { hp: 1e5 });
  run(g, 1);
  block();
  expect(k.hook).toBeTruthy();
  if (why === '壁') {
    for (let i = -80; i <= 80; i += 4) g.zone.nav[g.zone.cellOf(h.x + 47, h.y + i)] = SOLID;
  } else if (why === '距離') h.x += 114;
  else if (why === '時間') for (let i = 0; i < 181; i++) tick();
  else if (why === '持ち替え') wear(g, 'spear');
  else h.dead = 2;
  h.x += 96;
  tick();
  block();
  expect(k.hook).toBeNull();
  expect(f.hp).toBe(1e5);
});

test('盾で受けて横へ回避。すぐ武器を替えると、元の盾に戻しても鎖は残らない', () => {
  const { g, h, k, block } = guard();
  const f = foe(g, 'armor', 0, 52, { hp: 1e5, still: true });
  const shield = g.gear.weapon!, spare = { ...shield, id: 77, unique: undefined };
  g.items.push(spare);
  run(g, 1);
  block();
  run(g, 17, i => ({ my: 1, dodge: !i }));
  expect(h.y).toBeGreaterThan(2103);
  expect(k.hook?.hit.has(f.id)).toBe(true);
  g.equip(spare);
  g.equip(shield);
  expect(k.hook).toBeNull();
});
