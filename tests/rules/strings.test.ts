import { expect, test } from 'vitest';
import { fireWeapon } from '../../src/game/ballistics';
import { arena, foe, run, wear } from '../helpers/game';

function archery(...virtues: string[]) {
  const g = arena(), { x, y } = g.hero;
  wear(g, 'bow', 'weapon', { virtues });
  function shoot(step: number, angle: number, reach: number) {
    g.lastIntent = { ...g.lastIntent, ax: x + reach * Math.cos(angle), ay: y + reach * Math.sin(angle) };
    fireWeapon(g, step, angle, { type: 'pierce', dmg: 14, basic: true, step }, reach, 1, 0);
  }
  return { g, x, y, shoot };
}

test('二射目より三射目が先に着いても同じ連撃で弦を結び、敵が踏めば切れる', () => {
  const { g, shoot } = archery('tripwire');
  shoot(1, 0, 360); run(g, 12);
  shoot(2, Math.PI / 2, 75); run(g, 10);
  expect(g.wires).toHaveLength(0);
  expect(g.hitches[0].pin!.y - g.hero.y).toBeGreaterThan(70);
  run(g, 20);
  expect(g.wires).toHaveLength(1);
  const q = g.wires[0];
  const f = foe(g, 'zombie', (q.x + q.bx) / 2 - g.hero.x, (q.y + q.by) / 2 - g.hero.y, { hp: 1000 });
  run(g, 2);
  expect(f.root).toBeGreaterThan(0);
  expect(g.wires).toHaveLength(0);
});

test('曲射の着地点と、矢が手元へ折り返した場所で弦を結ぶ', () => {
  const { g, x, y, shoot } = archery('tripwire', 'return', 'plunge');
  shoot(1, 0, 150); run(g, 19);
  expect(g.shots[0].back).toBe(true);
  shoot(2, Math.PI / 2, 120); run(g, 2);
  expect(g.lobs[0].look).toBe('plunge');
  run(g, 28);
  expect(g.wires).toHaveLength(1);
  const q = g.wires[0];
  expect(q.bx - x).toBeGreaterThan(145);
  expect(q.by).toBeCloseTo(y);
  expect(q.x).toBeCloseTo(x);
  expect(q.y - y).toBeCloseTo(120);
  run(g, 60);
  expect(g.hitches).toHaveLength(0);
  expect(g.shots).toHaveLength(0);
  expect(g.wires).toHaveLength(1);
});

test('連射した曲射も二本がそれぞれ着弾し、破片に分裂を繰り返さない', () => {
  const { g, shoot } = archery('plunge', 'salvo', 'fork');
  const f = foe(g, 'zombie', 100, 0, { still: true, hp: 2000 });
  shoot(2, 0, 100);
  run(g, 11);
  expect(g.lobs).toHaveLength(2);
  run(g, 17);
  expect(f.hp).toBeLessThan(f.max);
  expect(g.shots.filter(s => s.look === 'shard')).toHaveLength(4);
  run(g, 47);
  expect(g.shots).toHaveLength(0);
});

test('武器を替えた時は異なる弓の弦をつながない', () => {
  const { g, shoot } = archery('tripwire');
  shoot(1, 0, 100); run(g, 20);
  wear(g, 'bow', 'weapon', { virtues: ['tripwire'] });
  shoot(2, Math.PI / 2, 150); run(g, 160);
  expect(g.wires).toHaveLength(0);
  expect(g.hitches).toHaveLength(0);
});

test('飛び移る二体と貫く二体は別に数える。一射が届くのは五体まで', () => {
  const { g, shoot } = archery('drill', 'relay');
  const row = [46, 86, 126, 166, 206, 246].map(x => foe(g, 'zombie', x, 0, { still: true, hp: 2000 }));
  shoot(0, 0, 410);
  run(g, 60);
  expect(g.takeFx().filter(e => e.k === 'hit').map(e => e.id)).toEqual(row.slice(0, 5).map(f => f.id));
  expect(g.shots).toHaveLength(0);
});

test('マルチショットと連射。扇の中央に遅れて一本、射手が動いても横には増えない', () => {
  const { g, y, shoot } = archery('fan', 'salvo');
  shoot(0, 0, 360);
  const first = [...g.shots];
  expect(first.map(s => Math.sign(s.vy))).toEqual([-1, 0, 1]);
  run(g, 7, { my: 1 });
  expect(g.shots).toHaveLength(3);
  run(g, 9, { my: 1 });
  const extra = g.shots.filter(s => !first.includes(s));
  expect(extra).toHaveLength(1);
  expect(extra[0]).toMatchObject({ y, vy: 0 });
  expect(g.hero.y).toBeGreaterThan(y);
});
