import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { hurtHero } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';

test('棘は鎧の正面と両脇、背へ飛ぶ。重なった巨体を一度で抜け、後列を狙える', () => {
  for (const aim of [0, Math.PI / 4, 2.4]) {
    const g = arena(), h = g.hero;
    wear(g, 'mail', 'body', { virtues: ['spines'] });
    const big = foe(g, 'kiln', 24, 0, { still: true, hp: 1e6 });
    const targets = [0, 1, 2, 3, 0.5].map(i => {
      const a = aim + i * Math.PI / 2;
      return foe(g, 'zombie', 128 * Math.cos(a), 128 * Math.sin(a), { still: true, hp: 1e6 });
    });
    h.aim = aim;
    for (let i = 0; i < 3; i++) hurtHero(g, 1, 'cut', h.x, h.y + 80);
    expect(g.shots).toHaveLength(0);
    expect(g.works.spines).toBe(3);
    hurtHero(g, 1, 'cut', h.x, h.y + 80);
    expect(g.shots).toHaveLength(12);
    expect(g.works.spines).toBe(0);
    run(g, 36);
    expect(g.takeFx().filter(e => e.k === 'hit')).toHaveLength(5);
    expect(big.hp).toBeLessThan(big.max);
    expect(targets.map(f => f.hp < f.max)).toEqual([true, true, true, true, false]);
    expect(g.shots).toHaveLength(0);
  }
});

test('逆火で裏地の油と近くの油壺が燃える。傷を受けた位置から見えない油には火がつかない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'mail', 'body', { virtues: ['furnace', 'lining'] });
  const oil = (x: number) => g.patch('oil', h.x+x, h.y, 26, 6, { type: 'fire', dmg: 0, oil: 5 }, 0.5);
  const right = oil(104), left = oil(-78);
  for (let i = -64; i <= 64; i += 3) g.zone.nav[g.zone.cellOf(h.x-56,h.y+i)] = SOLID;
  hurtHero(g, g.stats.hp*0.4, 'blunt', h.x, h.y-60);
  h.y += 140;
  run(g, 45);
  expect(right.kind).toBe('fire');
  expect(left.kind).toBe('oil');
  expect(g.patches.filter(p => p.kind === 'fire')).toHaveLength(2);
});

test('背水は補正込みの回復を三倍にする。壁向こうは数えず、囲みが解けたらすぐ消える', () => {
  const g = arena(), h = g.hero;
  g.level = 15;
  wear(g, 'charm', 'amulet', { virtues: ['rearguard'] });
  g.stats.spiritRegen = 50;
  const foes = [[80,0],[0,80],[0,-80],[-80,0]].map(([x,y]) => foe(g, 'zombie', x,y,{still:true}));
  h.spirit = 0;
  run(g, 60);
  expect(h.spirit).toBeCloseTo(7.75 * 1.5 * 3, 5);
  expect(g.takeFx().filter(e => e.art === 'lamps')).toHaveLength(1);
  expect(g.works.lamp).toBeCloseTo(1);
  for (let i = -48; i <= 48; i += 3) g.zone.nav[g.zone.cellOf(h.x-56,h.y+i)] = SOLID;
  h.spirit = 0;
  run(g, 1);
  expect(h.spirit).toBeCloseTo(7.75 * 1.5 / 60, 5);
  expect(g.works.lamp).toBe(0);
  foes[3].x = h.x - 40;
  run(g, 1);
  expect(g.works.lamp).toBeGreaterThan(0);
});

test('瓶の煙で敵の矢だけが鈍り、煙を抜けると速さが戻る。味方の矢と射程は変わらない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'charm', 'amulet', { virtues: ['quack'] });
  h.hp = 1;
  run(g, 29, i => ({ flask: i === 0 }));
  const f = foe(g, 'archer', -8, 36, { still: true });
  g.foeShot(f, 0, 360, 3, 'pierce', 'arrow');
  const s = g.shots[0];
  const a = g.shoot({ team: 'hero', x: h.x, y: h.y-36, z: 13, vx: 360, vy: 0, r: 5, hit: { type: 'pierce', dmg: 3 },
    life: 420/360, pierce: 0, chain: 0, ret: false, look: 'arrow', home: 0 });
  run(g, 30);
  expect(s.x-h.x).toBeCloseTo(60);
  expect(a.x-h.x).toBeCloseTo(180);
  expect(s.t).toBeCloseTo(1/6);
  run(g, 5);
  const x = s.x;
  run(g, 1);
  expect(s.x-x).toBeCloseTo(6);
  run(g, 44);
  // 80コマ目。煙の中の32コマは2ずつ、外の48コマは6ずつ進む。
  expect(s.x-h.x).toBeCloseTo(352);
  expect(g.shots).not.toContain(a);
  expect(g.shots).toContain(s);
  run(g, 60);
  expect(g.shots).toHaveLength(0);
  expect(Math.abs(a.x - s.x)).toBeLessThanOrEqual(6);
});

test('煙幕を二重の薬にせず、同じ位置で薬煙と両立し、先に晴れる', () => {
  function dose(cover: boolean, smoke: boolean) {
    const g = arena(), h = g.hero;
    wear(g, 'charm', 'amulet', { virtues: cover ? ['quack'] : [] });
    learn(g, 'smoke');
    h.hp = 1;
    run(g, 166, i => ({ flask: i === 0, skills: smoke && i === 48 ? 1 : 0 }));
    const hp = h.hp, count = g.patches.filter(p => p.kind === 'smoke').length;
    run(g, 172);
    return { hp, count, left: g.patches.filter(p => p.kind === 'smoke').length };
  }
  const both = dose(true, true), smoke = dose(false, true), cover = dose(true, false);
  expect(both.count).toBe(2);
  expect(both.left).toBe(1);
  expect(cover.left).toBe(0);
  expect(both.hp).toBeCloseTo(smoke.hp);
  expect(cover.hp).toBeCloseTo(dose(false, false).hp);
  expect(smoke.hp).toBeGreaterThan(cover.hp);
});
