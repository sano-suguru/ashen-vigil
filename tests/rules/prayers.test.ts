import { expect, test } from 'vitest';
import { foe, run } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { SOLID } from '../../src/world/zone';
import { BOONS } from '../../src/render/boons';

test('聖者の指は、落とした光と通常攻撃の敵を結ぶ。線外にいた敵や次の一撃には付かない', () => {
  const g = heirloom('sword', 'finger'), p = g.relics.prayers;
  run(g, 30, i => ({ skills: i ? 0 : 1, ax: 2228 }));
  expect(p.seal?.x).toBeCloseTo(2228);
  const t = { hp: 1e6, still: true };
  const middle = foe(g, 'zombie', 100, 0, t), side = foe(g, 'zombie', 100, 53, t);
  foe(g, 'zombie', 26, 0, t);
  run(g, 16, { attack: true });
  expect(p.seal).toBeNull();
  expect(p.beam).not.toBeNull();
  expect(middle.hp).toBeLessThan(middle.max);
  expect(side.hp).toBe(side.max);
  const hp = middle.hp; run(g, 30, { attack: true });
  expect(middle.hp).toBe(hp);
  expect(p.beam).toBeNull();
});

test('凶星は手元の照準を追う。聖者の指を重ねても、その間に指の位置は動かない', () => {
  const g = heirloom('bow', 'blackstar', 'finger');
  run(g, 19, i => ({ skills: i ? 0 : 1, ax: 2174 }));
  run(g, 63, { ax: 1998, ay: 1860 });
  const stars = g.takeFx().filter(e => e.art === 'zenith');
  expect(stars).toHaveLength(5);
  expect(stars[0].x).toBeGreaterThan(2160);
  expect(stars.slice(1).every(e => e.y < 1900)).toBe(true);
  expect(g.relics.prayers.seal!.x).toBeGreaterThan(2160);
});

test('聖灯は踏んだ灯だけが燃える。火の届く範囲で敵を引き、傷を癒やす', () => {
  const g = heirloom('sword', 'lampoil'), p = g.relics.prayers, h = g.hero;
  run(g, 34, i => ({ skills: i ? 0 : 1 }));
  expect(p.lamps).toHaveLength(3);
  const lamp = p.lamps.find(q => q.x > h.x)!;
  const t = foe(g, 'zombie', lamp.x - h.x + 84, 0, { hp: 1e6, still: true });
  h.x = lamp.x; h.hp *= 0.5; const hp = h.hp;
  run(g, 2);
  expect(h.hp).toBeGreaterThan(hp + 1);
  expect(t.hp).toBeLessThan(t.max);
  expect(t.vx).toBeLessThan(0);
  expect(p.lamps).toHaveLength(2);
  run(g, 424);
  expect(p.lamps).toHaveLength(0);
});

test('壁際の聖灯は壁を越えず、手前の床に互いを踏み分けられる間隔で並ぶ', () => {
  const g = heirloom('sword', 'lampoil'), h = g.hero, z = g.zone;
  for (let y = h.y - 180; y <= h.y + 180; y += 4) z.nav[z.cellOf(h.x - 18, y)] = SOLID;
  run(g, 23, i => ({ skills: i ? 0 : 1 }));
  const lamps = g.relics.prayers.lamps;
  expect(lamps).toHaveLength(3);
  for (const a of lamps) {
    expect(a.x).toBeGreaterThan(h.x - 18);
    expect(z.fits(a.x, a.y, 6)).toBe(true);
    for (const b of lamps) if (a !== b) expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(44);
  }
});

test('鐘は近くの振りかぶりに応じ、離れた敵は無視し、残りは最初に狙った場所へ', () => {
  const g = heirloom('sword', 'ringer'), p = g.relics.prayers;
  run(g, 28, i => ({ skills: i ? 0 : 1 }));
  expect(p.peal?.count).toBe(5);
  const distant = foe(g, 'zombie', 320, 110);
  p.attack(g, distant);
  expect(p.peal?.count).toBe(5);
  const f = foe(g, 'zombie', 25, 0, { hp: 1e5 });
  run(g, 42);
  expect(p.peal!.count).toBeLessThan(5);
  expect(f.hp).toBeLessThan(f.max);
  run(g, 220);
  expect(p.peal).toBeNull();
  expect(g.takeFx().filter(e => e.art === 'bellfall')).toHaveLength(5);
});

test.each([false, true])('銀匙は薬の後の一撃に毒を仕込み、敵が攻撃する時だけ撒く。解毒あり %s', ill => {
  const g = heirloom('sword', 'lastmeal'), p = g.relics.prayers;
  if (ill) g.hero.statuses.rot = 4;
  g.hero.hp /= 2;
  run(g, 32, i => ({ flask: i === 0 }));
  expect(p.cup?.left).toBe(ill ? 3 : 2);
  const t = { hp: 1e5, still: true };
  const f = foe(g, 'zombie', 30, 0, t), q = foe(g, 'zombie', 90, 0, t);
  run(g, 22, { attack: true });
  expect(p.cup?.carrier).toBe(f);
  expect(q.hp).toBe(q.max);
  for (let i = 0; i < 5; i++) { p.attack(g, f); run(g, 15); }
  expect(q.hp).toBeLessThan(q.max);
  expect(p.cup).toBeNull();
  expect(g.takeFx().filter(e => e.art === 'poisonCup')).toHaveLength(ill ? 3 : 2);
});

test('遺品の指先、落星、灯と毒の絵がある', () => {
  for (const id of ['sentence', 'zenith', 'lampDraw', 'poisonCup']) expect(BOONS[id]?.air).toBeDefined();
});
