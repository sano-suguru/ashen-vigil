import { expect, test } from 'vitest';
import { available, drainLevel, hasDrain } from '../../src/game/draining';
import { hitFoe, hurtHero } from '../../src/game/combat';
import { arena, foe, learn, run, wear } from '../helpers/game';

const slash = { type:'cut' as const, dmg:137, crit:-2, stop:0, basic:true };
function fight(level = 27) {
  const g = arena();
  g.level = level;
  wear(g, 'sword', 'weapon', { level, affixes:[['leech', 1.1]] });
  const h = g.hero;
  h.hp = 12;
  const f = foe(g, 'zombie', 84, 0, { still:true, hp:1e5 });
  const hit = (extra = {}) => hitFoe(g, f, { ...slash, ...extra }, h.x, h.y);
  return { g, h, f, hit };
}

test.each([1, 8, 27, 44])('装備の体力吸収は段階%sでも表示どおり。とどめの余りを吸わない', lvl => {
  const { h, f, hit } = fight(lvl);
  const n = hit();
  expect(h.hp).toBeCloseTo(12 + n * 0.011, 5);
  hit({ far:true });
  hit({ basic:false, hazard:true });
  expect(h.hp).toBeCloseTo(12 + n * 0.011, 5);
  f.hp = 1;
  hit();
  expect(h.hp).toBeCloseTo(12 + (n + 1) * 0.011, 5);
});

test('大群の中の一撃は最大体力の16%まで。持ち替えでは戻らず、経過時間で戻る', () => {
  const { g, h, hit } = fight();
  const health = g.stats.hp;
  for (let i = 0; i < 90; i++) hit();
  expect(h.hp).toBeCloseTo(12 + health * 0.16);
  wear(g, 'great', 'weapon', { level:27, affixes:[['leech', 2]] });
  hit();
  expect(h.hp).toBeCloseTo(12 + health * 0.16);
  const from = g.tick;
  run(g, 60);
  const old = h.hp;
  for (let i = 0; i < 50; i++) hit();
  expect(h.hp).toBeCloseTo(old + g.stats.hp * 0.08 * (g.tick - from) / 60);
});

test('傷を受けても今吸える分は失わない。直撃の後は四秒避けてから吸える量が戻る', () => {
  const { g, h, hit } = fight();
  h.lastHitT = 0;
  const hp = g.stats.hp;
  hit({ dmg: hp * 5 });
  const a = available(g);
  expect(a).toBeGreaterThan(0);
  expect(a).toBeLessThan(0.16);
  expect(hurtHero(g, 4, 'cut', h.x - 30, h.y, {})).toBe(true);
  expect(available(g)).toBeCloseTo(a, 7);
  run(g, 120);
  const now = h.hp;
  for (let n = 0; n < 40; n++) hit();
  expect(h.hp - now).toBeCloseTo(a * hp, 5);
  expect(drainLevel(g)).toBe(0);
  run(g, 120);
  expect(available(g)).toBe(0);
  run(g, 30);
  expect(drainLevel(g)).toBe(4);
  expect(hurtHero(g, 3, 'cut', h.x - 25, h.y, {})).toBe(true);
  run(g, 240);
  expect(available(g)).toBeCloseTo(0.04, 5);
  run(g, 90);
  expect(drainLevel(g)).toBe(16);
});

test('護りに阻まれた一撃、火の残り、技の支払いは吸収の戻りを妨げない', () => {
  const { g, h, hit } = fight();
  for (let i = 0; i < 70; i++) hit();
  expect(available(g)).toBe(0);
  g.ward(32, 4);
  hurtHero(g, 22, 'blunt', h.x - 30, h.y, {});
  expect(h.ward).toBeGreaterThan(0);
  h.ward = 0;
  hurtHero(g, 1, 'fire', h.x, h.y, { dot: true });
  learn(g, 'lance');
  // 槍の命中で体力を吸うと、支払いと区別できない。
  run(g, 60, { skills: 1, ax: h.x - 150, ay: h.y });
  expect(g.takeFx().some(e => e.k === 'bloodpay')).toBe(true);
  expect(available(g)).toBeCloseTo(0.08, 5);
});

test('通常の吸収、ライフスティール、骨の輪を重ねても一振りの上限は共通。薬は使える', () => {
  const { g, h, hit } = fight();
  wear(g, 'ring', 'ring1', { virtues: ['bite'] });
  const hp = g.stats.hp;
  hit({ basic: false, skill: 'lunge' });
  hit();
  expect(g.takeFx().some(e => e.k === 'heal' && e.text === 'leech')).toBe(true);
  for (let i = 0; i < 80; i++) hit({ skill:'bones', basic:false, leech:0.02 });
  expect(h.hp).toBeCloseTo(12 + hp * 0.16);
  hit({ basic: false, skill: 'lunge' });
  h.cds['v.bite'] = 0; hit();
  expect(g.takeFx().some(e => e.k === 'heal')).toBe(false);
  expect(h.hp).toBeCloseTo(12 + hp * 0.16);
  const before = h.hp; h.flasks = 1; g.drink(); run(g, 45);
  expect(h.hp - before).toBeGreaterThan(hp * 0.2);
});

test('体力の玉に石を出すのは、いま吸収できる手段がある時だけ', () => {
  const g = arena();
  expect(drainLevel(g)).toBe(-1);
  wear(g, 'ring', 'ring1', { virtues: ['bite'] });
  expect(drainLevel(g)).toBe(16);
  delete g.gear.ring1; g.refresh();
  expect(hasDrain(g)).toBe(false);
  learn(g, 'bones');
  expect(hasDrain(g)).toBe(true);
});
