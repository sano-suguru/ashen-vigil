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

test.each([1, 2, 3, 42])('同時に油を浴びた群れ。敵%s体の火は一体ずつ燃え、爆風は最大五割増しの一度だけ', n => {
  const g = arena(), { x, y } = g.hero;
  const carriers = Array.from({ length: n }, (_, i) => foe(g, 'zombie', 103 + i % 3, (i % 7) * 2, { still: true, hp: 1e6 }));
  const victim = foe(g, 'zombie', 126, 5, { still: true, hp: 1e6 });
  for (const f of carriers) f.oil = 4;
  const hits: number[] = [], power = g.power('fire', 'fire', ['area']);
  g.probe = (f, q) => { if (q?.far && q.type === 'fire' && f === victim) hits.push(q.dmg); };
  g.takeFx();
  // 炎は押し合う前の一点で見え、爆風はそれぞれが一歩動いた先に届く。
  g.after(0.01, () => g.igniteAt(x + 103, y, 36));
  run(g, 1);
  expect(carriers.every(f => f.oil === 0 && f.burnT > 0)).toBe(true);
  expect(g.takeFx().filter(e => e.k === 'blast')).toHaveLength(1);
  run(g, 15);
  expect(hits).toHaveLength(1);
  expect(hits[0]).toBeCloseTo(power * 1.3 * (1 + Math.min(2, n - 1) * 0.25));
});

test('隣り合う敵へ順に燃え移る。同じ爆風で何度も削らず、通路を仕切る壁は越えない', () => {
  const g = arena(), { x, y } = g.hero;
  const line = Array.from({ length: 9 }, (_, i) => foe(g, 'zombie', 72 + i * 39, 0, { still: true, hp: 1e6 }));
  for (let i = -5; i <= 5; i++) g.zone.nav[g.zone.cellOf(x + 328, y + i * 8)] = SOLID;
  run(g, 1);
  for (const f of line) f.oil = 7;
  const hits: number[] = [];
  g.probe = (f, q) => { if (q?.far && q.type === 'fire') hits.push(f.id); };
  g.igniteAt(x + 72, y, 4);
  run(g, 80);
  expect(hits).toEqual(line.slice(0, 7).map(f => f.id));
  expect(line.slice(0, 7).every(f => f.oil === 0)).toBe(true);
  expect(line.slice(7).every(f => f.oil > 0 && f.hp === f.max)).toBe(true);
  // 離して投げた次の壺でまた遊べる。
  line[0].oil = 7;
  g.igniteAt(line[0].x, line[0].y, 3);
  run(g, 12);
  expect(hits.filter(id => id === line[0].id)).toHaveLength(2);
});

test.each([true, false])('三体分の爆風と単発が重なる所は、登録順にかかわらず強い方を受ける（逆順 %s）', reverse => {
  const g = arena();
  const target = (dx: number, dy = 0) => foe(g, 'zombie', dx, dy, { still: true, hp: 1e5 });
  const victim = target(126), group = [target(92), target(160), target(163, 12), target(162, -13)];
  run(g, 1);
  const power = g.power('fire', 'fire', ['area']), hits: number[] = [];
  g.probe = (f, q) => { if (q?.far && f === victim) hits.push(q.dmg); };
  for (const f of reverse ? group.reverse() : group) g.ignite(f);
  run(g, 18);
  expect(hits).toHaveLength(1);
  expect(hits[0]).toBeCloseTo(power * 1.3 * 1.5);
});

test.each([true, false])('足元の火と矢の火が同時に移る。射手の爆風が届く時だけ、その一撃とする（届く %s）', close => {
  const g = light('bow'), kit = g.kit;
  const target = (dx: number) => foe(g, 'zombie', dx, 0, { still: true, hp: 1e5 });
  const a = target(close ? 96 : 80), b = target(110), c = target(133);
  run(g, 1);
  const power = g.power('fire', 'fire', ['area']), hits: number[] = [];
  g.probe = (f, q) => {
    if (q?.far && f === c) { hits.push(q.dmg); expect(q.kit).toBe(kit); }
  };
  g.ignite(b, null);
  g.ignite(a, kit);
  wear(g, 'mace');
  run(g, 15);
  expect(c.hp).toBeLessThan(c.max);
  if (close) {
    expect(hits).toHaveLength(1);
    expect(hits[0]).toBeCloseTo(power * 1.3);
  } else expect(hits).toHaveLength(0);
});

test('同じ点に押し込んだ群れも、着火が遅く二手に分かれれば二か所で光る', () => {
  const g = arena(), { x, y } = g.hero;
  const foes = Array.from({ length: 42 }, (_, i) => foe(g, 'zombie', 103 + i % 3, (i % 7) * 2, { still: true, hp: 1e6 }));
  run(g, 1);
  for (const f of foes) f.oil = 4;
  g.takeFx();
  g.igniteAt(x + 103, y, 36);
  const flashes = g.takeFx().filter(e => e.k === 'blast');
  expect(foes.every(f => f.oil === 0 && f.burnT > 0)).toBe(true);
  expect(flashes).toHaveLength(2);
  expect(Math.hypot(flashes[0].x - flashes[1].x, flashes[0].y - flashes[1].y)).toBeGreaterThanOrEqual(30);
});
