import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { hurtHero } from '../../src/game/combat';
import type { Game } from '../../src/game/game';
import { SOLID, WALLED } from '../../src/world/zone';

function light(base: string, skill?: string) {
  const g = arena();
  wear(g, base, 'weapon', { virtues: ['flame'] });
  if (skill) learn(g, skill);
  return g;
}
const pool = (g: Game, x: number, y = 0) => g.patch('oil', g.hero.x+x, g.hero.y+y, 18, 6,
  { type: 'fire', dmg: 0, oil: 5, far: true }, 0.5);

test.each(['sword','great','spear','mace','bow','rite'])('%s の火炎は、敵が来る前に前方の油に火を移す', base => {
  const g = light(base);
  const before = pool(g, 39), back = pool(g, -65), far = pool(g, 180);
  run(g, 58, i => ({ attack: i === 0 }));
  expect(before.kind).toBe('fire');
  expect(back.kind).toBe('oil');
  expect(far.kind).toBe(['bow', 'rite'].includes(base) ? 'fire' : 'oil');
});

test('狙って放った火矢にだけ火が残る。持ち替えても変わらず、壁や射線を外れた所へは飛び火しない', () => {
  for (const lit of [true, false]) {
    const g = arena(), { x, y } = g.hero;
    wear(g, 'bow', 'weapon', { virtues: lit ? ['flame'] : [] });
    const front = pool(g, 143), back = pool(g, 203), miss = pool(g, 118, 45);
    for (let j=-95; j<95; j+=3) g.zone.nav[g.zone.cellOf(x+176,y+j)] = SOLID;
    run(g, 10, i => ({ attack: !i }));
    expect(g.shots).toHaveLength(1);
    expect(front.kind).toBe('oil');
    wear(g, 'bow', 'weapon', { virtues: lit ? [] : ['flame'] });
    run(g, 75);
    expect(front.kind).toBe(lit ? 'fire' : 'oil');
    expect(back.kind).toBe('oil');
    expect(miss.kind).toBe('oil');
  }
});

test('返し刃は弾いた瞬間に、虎挟みは踏み込まれた瞬間に着火する', () => {
  const g = light('sword','riposte'), p = pool(g, 48);
  const f = foe(g, 'zombie', 34, 0, { still: true, hp: 1000 });
  run(g, 10, i => ({ skills: +!i }));
  expect(p.kind).toBe('oil');
  expect(g.parry).toBeTruthy();
  hurtHero(g, 10, 'cut', f.x, f.y, { foe: f });
  expect(p.kind).toBe('fire');
  expect(f.hp).toBeLessThan(f.max);

  const q = light('bow','snare'), oil = pool(q, 144);
  run(q, 63, i => ({ skills: +!i, ax: q.hero.x+144, ay: q.hero.y }));
  expect(oil.kind).toBe('oil');
  wear(q, 'bow');
  const prey = foe(q,'zombie',144,0,{still:true,hp:1e5});
  run(q, 26);
  expect(oil.kind).toBe('fire');
  expect(prey.hp).toBeLessThan(prey.max);
});

test('地走りは幅と柵、振りは向きに従う。円がわずかに触れても柵の向こうは燃えない', () => {
  for (const stop of [true, false]) {
    const g = light('great','wave'), { x, y } = g.hero, p = pool(g, 78);
    if (stop) for (let j=-80; j<=80; j+=3) g.zone.nav[g.zone.cellOf(x+62,y+j)] = WALLED;
    const off = pool(g, 126, 58);
    run(g, 53, i => ({ skills: +!i, ax: x+198, ay: y }));
    expect(p.kind).toBe(stop ? 'oil' : 'fire');
    expect(off.kind).toBe('oil');
  }
});

test('油の付いた敵も火薬樽も、壁の反対側からは着火しない', () => {
  const g = arena(), { x, y } = g.hero;
  const f = foe(g,'zombie',67,0,{still:true,hp:1e4});
  f.oil = 3;
  for (let j=-80; j<=80; j+=3) g.zone.nav[g.zone.cellOf(x+54,y+j)] = SOLID;
  run(g, 1);
  const bursts: number[] = [];
  for (const d of [-64, 70]) g.keg(x+d, y-32, 2, () => bursts.push(d));
  g.igniteAt(x, y, 100);
  run(g, 18);
  expect(bursts).toEqual([-64]);
  expect(f.hp).toBe(f.max);
  expect(f.burnT).toBe(0);
  expect(f.oil).toBeGreaterThan(0);
});
