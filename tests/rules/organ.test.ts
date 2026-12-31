import { expect, test } from 'vitest';
import { arena, foe } from '../helpers/game';
import { startHorde } from '../../src/game/hordes';
import { FOES } from '../../src/game/foes';
import { addStruct } from '../../src/game/base';

const C = 2048;
function choir() {
  const g = arena();
  g.homeZone = g.zone;
  g.zone.marks.set('lamp', { x: C, y: C });
  const q = g.horde = startHorde(g, { day: 1, kind: 'vespers', roads: [0], lead: null, big: false });
  const f = foe(g, 'organ', -211);
  f.tgt = q; f.horde = true; f.dmgK = 1;
  g.hero.y += 143;
  const walk = FOES.organ.moves.find(m => m.id === 'fugue')!.run(g, f);
  return { g, q, walk };
}

test.each(['open', 'gate', 'wall', 'palisade'] as const)('真ん中の一管だけが灯に掛かる。%sを挟むと予兆も実弾も同じ所まで届く', kind => {
  const { g, q, walk } = choir();
  const wall = kind === 'open' ? null : addStruct(g, kind, C - 142, C, Math.PI / 2, 1);
  walk.next();
  expect(g.tells).toHaveLength(3);
  const clear = kind === 'open' || kind === 'gate';
  expect(g.tells[1].r > 210).toBe(clear);
  expect(g.tells[0].r).toBeGreaterThan(210);
  walk.next();
  expect(q.hp).toBe(q.max);
  walk.next();
  expect(q.hp).toBe(q.max - (clear ? 17 : 0));
  walk.next();
  expect(q.hp).toBe(q.max - (clear ? 17 : 0));
  if (wall) expect(wall.hp).toBeLessThan(wall.max);
  const lengths = g.takeFx().filter(e => e.k === 'pipes').map(e => e.r);
  expect(lengths).toEqual(g.tells.map(t => t.r));
});

test('予兆の後から盾打ちで石壁を出しても間に合う。元の予兆には届かない場所へ音は伸びない', () => {
  const { g, q, walk } = choir();
  walk.next();
  expect(g.tells[1].r).toBeGreaterThan(210);
  g.relics.walls.push({ x: C - 84, y: C, dir: 0, time: 0, half: 54, life: 2.8, kind: 'stone' });
  walk.next(); walk.next();
  expect(q.hp).toBe(q.max);
  g.relics.walls.length = 0;
  walk.next();
  expect(q.hp).toBe(q.max);
  const hit = g.takeFx().filter(e => e.k === 'pipes');
  expect(hit[1].r).toBeLessThan(130);
  expect(hit[2].r).toBeGreaterThan(210);
});

test('予兆を出した後で木の柵を失っても、最初の予兆の先には当たらない', () => {
  const { g, q, walk } = choir();
  const wall = addStruct(g, 'palisade', C - 142, C, Math.PI / 2, 1);
  walk.next();
  const reach = g.tells[1].r;
  expect(reach).toBeLessThan(80);
  g.unpaint(wall); wall.hp = 0;
  for (const _ of walk) { /* 残りの音 */ }
  expect(q.hp).toBe(q.max);
  expect(g.takeFx().filter(e => e.k === 'pipes')[1].r).toBe(reach);
});
