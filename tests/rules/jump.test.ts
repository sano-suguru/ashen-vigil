import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { makeItem } from '../../src/game/gear';
import { SOLID } from '../../src/world/zone';

const target = { ax: 2250, ay: 2048 };
const still = { still: true, hp: 9999 };

function start(id: 'leap' | 'vault', speed = 60) {
  const g = arena();
  wear(g, id === 'leap' ? 'great' : 'spear');
  learn(g, id);
  g.stats.speed = speed;
  return g;
}

test.each([-25, 0, 15, 60])('大割りは空中で空振りしない。狙った地点の手前で足を着き、その瞬間に振り下ろす　速度 %i', speed => {
  const g = start('leap', speed), h = g.hero;
  const f = foe(g, 'skeleton', 202, 0, still);
  let done = false, top = 0;
  g.probe = (q, hit) => {
    if (q !== f || hit?.skill !== 'leap') return;
    expect(done).toBe(false);
    expect(h.z).toBe(0);
    expect(h.x).toBeCloseTo(g.zone.mark('in').x + 182);
    done = true;
  };
  for (let i = 0; i < 34 && !done; i++) {
    run(g, 1, { ...target, ax: i ? 1760 : target.ax, skills: +!i, mx: -1, attack: i > 5 });
    expect(h.act?.dir).toBeCloseTo(0);
    top = Math.max(h.z, top);
    if (!done) {
      expect(h.ghost).toBeGreaterThan(0);
      expect(h.act?.skill).toBe('leap');
    }
  }
  expect(top).toBeGreaterThan(38);
  expect(done).toBe(true);
});

test.each([-25, 0, 15, 60])('跳び退き突きの一突きは元の位置から。足を着くまで前への一歩や次の突きが出ない　速度 %i', speed => {
  const g = start('vault', speed), h = g.hero;
  const f = foe(g, 'skeleton', 81, 0, still);
  let rise = 0, ready = false;
  for (let i = 0; i < 36; i++) {
    run(g, 1, { ...target, skills: +!i, attack: i > 1, mx: 1 });
    if (h.z > 0) {
      expect(h.ghost).toBeGreaterThan(0);
      expect(h.act?.skill).toBe('vault');
      rise++;
    } else if (!ready) {
      expect(h.x).toBeCloseTo(2048 - 103);
      expect(f.hp).toBeLessThan(f.max);
      ready = true;
    }
  }
  expect(rise).toBeGreaterThan(6);
  expect(ready).toBe(true);
  expect(g.takeFx().some(e => e.k === 'swing')).toBe(true);
});

test.each(['leap', 'vault'] as const)('%s の途中で死ぬか武器を手放す。移動と打撃が残らず、元に戻しても再開しない', id => {
  for (const next of ['death', 'same', 'other']) {
    const g = start(id), h = g.hero, first = g.gear.weapon!;
    const spare = makeItem(g.rng, { base: next === 'same' ? first.base : 'mace', rank: 0, level: 5 });
    g.addItem(spare);
    run(g, 1, { ...target, skills: 1 });
    expect(h.z).toBeGreaterThan(0);
    const x = h.x, cd = h.cds[id];
    if (next === 'death') g.heroDown(null);
    else { g.equip(spare); g.equip(first); }
    expect(h.cds[id]).toBe(cd);
    expect(h.z).toBe(0);
    run(g, 37, target);
    expect(h.x).toBe(x);
    expect(h.z).toBe(0);
    expect(g.takeFx().some(e => e.art === id)).toBe(false);
  }
});

test('跳躍で石壁の裏に着地しない。空中で足元の壁が崩れても、既に滑った距離を後から飛ばない', () => {
  const g = start('leap', 0), h = g.hero;
  const f = foe(g, 'skeleton', 202, 0, still);
  run(g, 3, i => ({ ...target, skills: +!i }));
  for (let y = -90; y < 94; y += 4) g.zone.nav[g.zone.cellOf(2104, h.y + y)] = SOLID;
  run(g, 10, target);
  expect(h.x).toBeLessThan(2104);
  g.zone.nav.fill(0);
  run(g, 7, target);
  expect(h.z).toBe(0);
  expect(h.x).toBeLessThan(2170);
  expect(f.hp).toBe(f.max);
});

test.each([-20, 60])('鳥影の靴の羽根は速さが違っても着地の一瞬の狙いで向きを決める　速度 %i', speed => {
  const g = heirloom('spear', 'heel'), h = g.hero;
  const enemy = foe(g, 'skeleton', 139, 95, still);
  g.stats.speed = speed;
  const landing = Math.ceil(0.24 * 60 / (1 + speed / 100) - 1e-6) - 1;
  run(g, 56, i => ({
    skills: +!i, ax: enemy.x, ay: i === landing ? enemy.y : i === 0 ? h.y : h.y - 105,
  }));
  expect(g.takeFx().filter(e => e.k === 'hit' && e.id === enemy.id)).toHaveLength(2);
  expect(h.cds.vault).toBeLessThanOrEqual(0);
});
