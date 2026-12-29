import { expect, test } from 'vitest';
import { arena, foe, run } from '../helpers/game';
import { addStruct } from '../../src/game/base';
import { startHorde } from '../../src/game/hordes';
import { advanceSiege, siege } from '../../src/game/siege';

const C = 2048;
function coast() {
  const g = arena();
  g.homeZone = g.zone;
  g.zone.marks.set('lamp', { x: C, y: C });
  const h = g.horde = startHorde(g, { day: 1, kind: 'shoal', roads: [0], lead: null, big: false });
  const q = h.siege = siege();
  const f = foe(g, 'stilt', 454, 0);
  f.horde = f.moving = true;
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) advanceSiege(g, h, q, 1 / 60);
  };
  return { g, q, f, tick };
}

test.each(['gate', 'wall', 'palisade'] as const)('担い手が死んでも波は残り、%sで止められるかどうかは弩の太矢と同じ', k => {
  const { g, q, f, tick } = coast();
  addStruct(g, k, C + 224, C, Math.PI / 2, 1);
  const h = g.hero;
  h.x = C + 173;
  h.statuses.burn = 2; h.statuses.burnDps = 12;
  tick(1);
  expect(q.pools.length).toBe(1);
  expect(q.pools[0].current).toBeDefined();
  f.hp = 0;
  tick(10);
  expect(q.pools[0].x).toBeCloseTo(C + 454);
  tick(144);
  const p = q.pools[0];
  expect(p.current).toBeUndefined();
  expect(h.statuses.burn).toBe(k === 'gate' ? 0 : 2);
  expect(h.statuses.burnDps).toBe(k === 'gate' ? 0 : 12);
  if (k === 'gate') expect(p.x).toBeCloseTo(C + 122);
  else expect(p.x).toBeGreaterThan(C + 224);
  tick(180);
  expect(q.pools).toHaveLength(0);
});

test('蛭を運ぶ方向にしか力を加えない。押し返せばそのまま波から出せる', () => {
  const { g, q, f, tick } = coast();
  const a = foe(g, 'leech', 338, 0), b = foe(g, 'leech', 339, 6);
  a.state = b.state = 'chase'; a.horde = b.horde = true;
  f.moving = false;
  run(g, 1);
  f.moving = true;
  a.vx = b.vy = 0; b.vx = 170; a.vy = 14;
  tick(1); f.moving = false;
  tick(54);
  expect(q.pools[0].current).toBeDefined();
  expect(a.vx).toBeCloseTo(-76); expect(a.vy).toBeCloseTo(14);
  expect(b.vx).toBeCloseTo(170);
});

test('同じ場所で水を落とした担い手の数だけ波が重ならない', () => {
  const { g, q, tick } = coast();
  for (let i = 1; i <= 19; i++) {
    const b = foe(g, 'stilt', 454, i * 2);
    b.moving = b.horde = true;
  }
  tick(20);
  expect(q.pools.filter(p => p.current)).toHaveLength(1);
  expect(q.pools.length).toBeLessThanOrEqual(2);
});

test('波の先端が柵に触れても、土台の向こうの油火と蛭には届かない', () => {
  const { g, q, f, tick } = coast();
  f.moving = false;
  const other = foe(g, 'leech', 237, 0, { still: true });
  run(g, 1);
  addStruct(g, 'palisade', C + 224, C, Math.PI / 2, 1);
  const fire = g.patch('fire', C + 206, C, 22, 3, { dmg: 2, type: 'fire', facility: 'firepot' }, 0.5);
  f.moving = true;
  other.slow = 1;
  tick(1);
  f.moving = false;
  tick(110);
  expect(q.pools[0].x).toBeGreaterThan(C + 224);
  expect(other.slow).toBe(0);
  expect(fire.life).toBe(3);
  const beyond = foe(g, 'leech', 206, 0, { still: true });
  beyond.slow = 1;
  run(g, 2);
  expect(beyond.slow).toBeGreaterThan(0.9);
  expect(fire.life).toBe(3);
});
