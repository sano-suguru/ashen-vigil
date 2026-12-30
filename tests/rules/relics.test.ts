// 装備の説明どおりに、立ち位置や使う順番によって結果が変わるか。
import { describe, expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { hurtHero, kill } from '../../src/game/combat';
import { addStruct } from '../../src/game/base';
import { crossWall, armShot } from '../../src/game/ballistics';
import { UNIQUES } from '../../src/game/uniques';
import { SLOTS, makeItem } from '../../src/game/gear';
import type { Game } from '../../src/game/game';
import type { Shot } from '../../src/game/types';

function unique(id: string, weapon = 'sword'): Game {
  const g = arena(), u = UNIQUES[id];
  g.level = 23; wear(g, weapon);
  g.gear[SLOTS.find(s => s.kind === u.kind)!.slot] = makeItem(g.rng, { level: 1, unique: id, source: 'smith' });
  learn(g, u.skill!); g.refresh(); g.hero.hp = g.stats.hp; g.hero.spirit = g.stats.spirit;
  return g;
}
function arrow(g: Game, dx: number, vx: number, team: Shot['team'] = 'hero'): Shot {
  return g.shoot({ x: g.hero.x + dx, y: g.hero.y, z: 12, team, look: 'arrow', r: 6, vx, vy: 0, life: 2,
    hit: { type: 'pierce', dmg: 40 }, pierce: 0, chain: 0, home: 0, ret: false });
}

describe('盾の向きと被弾', () => {
  test.each([0, -1])('右を向いて移動 %i、盾で受けられるのは見える正面だけ', mx => {
    function loss(a: number): number {
      const g = arena(), h = g.hero;
      run(g, 12, { mx });
      expect(h.heading).toBeCloseTo(h.aim); expect(h.aim).toBeCloseTo(0);
      const before = h.hp, r = a * Math.PI / 180;
      hurtHero(g, 40, 'cut', h.x + 40 * Math.cos(r), h.y + 40 * Math.sin(r));
      expect(g.takeFx().some(e => e.k === 'shield')).toBe(a <= 62);
      return before - h.hp;
    }
    const back = loss(180); expect(loss(64)).toBeCloseTo(back);
    expect(loss(0)).toBeCloseTo(back * 0.75); expect(loss(62)).toBeCloseTo(back * 0.75);
  });
  test.each(['背後へ回る', '消える'])('射手が発射後に%s。盾の衝撃は矢の来た方だけを押し返す', move => {
    const g = arena();
    wear(g, 'mail', 'body', { virtues: ['gatewall'] });
    const source = foe(g, 'skeleton', 140, 0, { still: true });
    const shot = arrow(g, 56, -370, 'foe');
    shot.from = source.id;
    if (move === '消える') g.foes = [];
    else source.x = g.hero.x - 140;
    const front = foe(g, 'zombie', 35, 0, { still: true, hp: 1e4 });
    const back = foe(g, 'zombie', -35, 0, { still: true, hp: 1e4 });
    run(g, 16);
    const effects = g.takeFx();
    expect(effects.some(e => e.k === 'shield')).toBe(true);
    expect(effects.find(e => e.art === 'portcullis')?.a).toBeCloseTo(0);
    expect(front.x).toBeGreaterThan(g.hero.x + 40);
    expect(back.hp).toBe(back.max);
  });

  test.each([62, 64, 180])('盾の衝撃は盾の守る角度と同じ（%i度）', degrees => {
    const g = arena(), h = g.hero;
    const f = foe(g, 'zombie', 33, 0);
    wear(g, 'mail', 'body', { virtues: ['gatewall'] });
    h.heading = h.aim = 0;
    hurtHero(g, 5, 'cut', f.x, f.y, { foe: f, incoming: degrees * Math.PI / 180 });
    const fx = g.takeFx();
    expect(fx.some(e => e.art === 'portcullis')).toBe(degrees === 62);
    expect(fx.some(e => e.k === 'shield')).toBe(degrees === 62);
  });

  test('護りが吸った分で炉や硝子を使い切らない。次の矢は直後でも新しい護りで受ける', () => {
    const g = arena(), h = g.hero, f = foe(g, 'skeleton', 90, 0, { still: true });
    wear(g, 'mail', 'body', { virtues: ['window', 'furnace'] });
    h.hp = g.stats.hp * 0.55; h.heading = 0;
    const harm = () => hurtHero(g, g.stats.hp * 0.35, 'pierce', f.x, f.y, { foe: f });
    g.ward(g.stats.hp * 0.6, 2);
    harm();
    expect(h.hp).toBeCloseTo(g.stats.hp * 0.55);
    expect(h.cds['v.window']).toBeFalsy();
    expect(h.cds['v.furnace']).toBeFalsy();
    h.ward = 0;
    harm();
    expect(h.cds['v.furnace']).toBe(5);
    expect(h.ward).toBeCloseTo(g.stats.hp * 0.3);
    const before = h.hp;
    harm();
    expect(h.hp).toBeCloseTo(before);
  });

  test('反射は正面の一発だけを跳ね返し、着弾時の敵の能力は返さない', () => {
    const g = arena(); wear(g, 'sword', 'weapon', { virtues: ['reflect'] });
    const target = foe(g, 'skeleton', 115, 0, { still: true, hp: 900 });
    let boom = false;
    const head = arrow(g, 52, -420, 'foe'); head.onEnd = () => { boom = true; };
    const tail = arrow(g, 68, -420, 'foe');
    run(g, 27);
    expect(head.team).toBe('hero'); expect(tail.team).toBe('foe');
    expect(target.hp).toBeLessThan(target.max); expect(g.hero.hp).toBeLessThan(g.stats.hp);
    expect(boom).toBe(false); expect(head.hit.far).toBe(true);
    const rear = arrow(g, -52, 420, 'foe'); run(g, 57); expect(rear.team).toBe('foe');
  });
});

test('柵を傾けると矢を曲げられる。二度反射した後は同じ柵を抜けない', () => {
  for (const angle of [Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    const g = arena(); g.homeZone = g.zone; wear(g, 'bow', 'weapon', { virtues: ['bank', 'fork'] });
    addStruct(g, 'palisade', 2128, 2048, angle, 1);
    const s = armShot(g, arrow(g, 0, 620), true);
    s.x += 108;
    expect(crossWall(g, s, 2048, 2048)).toBe(false);
    expect(s.x).toBeLessThan(2128); expect(s.banks).toBe(1);
    expect(s.vx).toBeCloseTo(620 * Math.cos(angle * 2)); expect(s.vy).toBeCloseTo(620 * Math.sin(angle * 2));
    expect(g.shots).toHaveLength(3);
    for (const b of g.shots.slice(1)) { expect(b.split).toBeFalsy(); expect(b.hit.far).toBe(true); }
    s.vx = 620; s.vy = 0; s.x = 2160;
    expect(crossWall(g, s, 2048, 2048)).toBe(false); expect(s.banks).toBe(0);
    s.x = 2160; expect(crossWall(g, s, 2048, 2048)).toBe(true);
    expect(g.shots).toHaveLength(3);
  }
});

test('落城のガントレットの石壁は敵弾を止め、味方の矢は通し、その後消える', () => {
  const g = unique('gatekeeper');
  run(g, 30, i => ({ skills: i === 0 ? 1 : 0 }));
  const w = g.relics.walls[0]; expect(w.kind).toBe('stone');
  const h = g.hero, start = h.hp;
  const theirs = arrow(g, 102, -540, 'foe'), ours = arrow(g, 4, 480);
  run(g, 21);
  expect(theirs.life).toBeLessThan(0); expect(theirs.x).toBeGreaterThan(w.x);
  expect(ours.x).toBeGreaterThan(w.x); expect(h.hp).toBe(start);
  run(g, 174); expect(g.relics.walls).toHaveLength(0);
  arrow(g, 102, -540, 'foe'); run(g, 21); expect(h.hp).toBeLessThan(start);
});

test('群鴉の弓は死体がないと発動せず、一体の骸で二羽まで。飛び立った鴉からは増えない', () => {
  const g = unique('murder');
  const prey = [foe(g, 'zombie', 240, 75, { still: true }), foe(g, 'zombie', 240, -75, { still: true })];
  for (const f of prey) f.hp = 1;
  const f = foe(g, 'zombie', 80);
  kill(g, f, { dmg: 100, type: 'pierce' }, 0);
  run(g, 18);
  expect(g.shots.filter(s => s.look === 'raven')).toHaveLength(2);
  expect(g.corpses(f.x, f.y, 40)).toHaveLength(0);
  run(g, 72);
  expect(prey.map(f => f.state)).toEqual(['dead', 'dead']);
  expect(g.takeFx().filter(e => e.k === 'crows')).toHaveLength(1);
  expect(g.shots).toHaveLength(0);
});

test('千刃の剣は七本までの足跡を一度だけ使って、旋回斬りの外から後ろを刺す', () => {
  const g = unique('thousand');
  for (let i = 0; i < 10; i++) kill(g, foe(g, 'zombie', -270, -10 + i * 2), { dmg: 100, type: 'cut' }, 0);
  const target = foe(g, 'zombie', -154, 0, { still: true, hp: 9999 });
  run(g, 4); expect(g.relics.swords).toHaveLength(7);
  run(g, 75, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.relics.swords).toHaveLength(0); expect(target.hp).toBeLessThan(target.max);
});

test('渡し守の銅貨は自分が投げた槍を狙い直して渡る。行き先までの敵も貫く', () => {
  const g = unique('farecoin', 'spear'), h = g.hero;
  run(g, 60, i => ({ skills: i === 0 ? 1 : 0 }));
  const p = g.stuck[0]; expect(p.x - h.x).toBeGreaterThan(300);
  const target = foe(g, 'zombie', 146, 0, { still: true, hp: 9999 });
  run(g, 40, i => ({ ax: p.x, ay: p.y, skills: i === 0 ? 1 : 0 }));
  expect(g.stuck).toHaveLength(0);
  expect(Math.hypot(h.x - p.x, h.y - p.y)).toBeLessThan(12);
  expect(target.hp).toBeLessThan(target.max);
});

test('石壁の端を斜めにかすめる鎖。手前の壁を選び、壁に重なっても外へ戻れる', () => {
  const g = arena(), { x, y } = g.hero, { relics } = g;
  const near = { kind: 'stone' as const, x, y, dir: 0, half: 28, time: 0, life: 3 };
  const far = { ...near, x: x + 71 };
  relics.walls.push(far, near);
  expect(relics.across(x - 190, y, x + 110, y)).toBe(near);
  expect(relics.across(x + 110, y, x - 190, y)).toBe(far);
  expect(relics.across(x + 1, y, x + 8, y)).toBeUndefined();
  expect(relics.across(x + 1, y, x + 1, y + 10)).toBeUndefined();
  expect(relics.across(x + 1, y, x - 8, y)).toBe(near);
  relics.walls = [near];
  for (let i = 0; i < 16; i++) for (const pad of [0, 5]) for (const slope of [-1.2, 0, 0.86]) {
    near.dir = i * Math.PI / 8;
    const c = Math.cos(near.dir), s = Math.sin(near.dir);
    const edge = near.half + pad + (4 + pad) * Math.abs(slope);
    for (const gap of [-0.1, 0.1]) {
      const point = (u: number) => {
        const v = edge + gap + slope * u;
        return [x + u*c - v*s, y + u*s + v*c] as const;
      };
      expect(relics.across(...point(-158), ...point(18), pad)).toBe(gap < 0 ? near : undefined);
    }
  }
});

test('群鴉は先に傷を付けた二体に一羽ずつ降りる。手前の大盾を越え、足下の壺は割らない', () => {
  const g = unique('murder');
  const body = foe(g, 'zombie', 40);
  const guard = foe(g, 'pavise', 70, 0, { still: true, hp: 2000 });
  const pot = { x: body.x, y: body.y, kind: 'pot', r: 5, rot: 0, variant: 0 };
  g.zone.pots.push(pot);
  const quarry = [foe(g, 'archer', 156, -8, { still: true, hp: 2000 }), foe(g, 'skeleton', 210, 9, { still: true, hp: 2000 })];
  const hidden = foe(g, 'dog', 80, 0, { still: true }); hidden.hidden = true;
  for (const f of [...quarry, hidden]) f.bleedT = 3;
  const seen: number[] = [];
  g.probe = (f, hit) => { if (hit?.far) seen.push(f.id); };
  kill(g, body, { dmg: 100, type: 'pierce' }, 0);
  run(g, 83);
  expect(g.zone.pots).toContain(pot);
  expect(guard.hp).toBe(guard.max);
  expect(seen.sort()).toEqual(quarry.map(f => f.id).sort());
  expect(g.takeFx().filter(e => e.k === 'talons')).toHaveLength(2);
});

test('一矢先に倒された時は一度だけ向き直る。後から矢で作った傷を盾の上からえぐる', () => {
  const g = unique('murder');
  const body = foe(g, 'zombie', 50);
  const first = foe(g, 'archer', 91, 8, { still: true, hp: 400 });
  const plain = foe(g, 'zombie', 191, -19, { still: true, hp: 800 });
  const hurt = foe(g, 'zombie', 218, 9, { still: true, hp: 800 });
  const far = foe(g, 'zombie', 349, -40, { still: true, hp: 800 });
  const hits = new Map<number, number>();
  g.probe = (f, hit) => {
    if (hit?.far) {
      hits.set(f.id, hit.dmg);
      expect(hit.bypass).toBe(f === hurt);
    }
  };
  kill(g, body, { dmg: 100, type: 'pierce' }, 0);
  run(g, 18);
  expect(g.shots.filter(s => s.look === 'raven')).toHaveLength(2);
  kill(g, first, { dmg: 400, type: 'cut', hazard: true }, 0);
  run(g, 6); hurt.bleedT = 3;
  run(g, 75);
  expect(hits.size).toBe(2);
  expect(hits.get(hurt.id)).toBeGreaterThan(hits.get(plain.id)! * 1.9);
  expect(far.hp).toBe(far.max);
  expect(g.takeFx().filter(e => e.k === 'talons')).toHaveLength(1);
});

test('先に骸を使った場合、眠ったままの別の群れしかいない場合は鴉を出さない', () => {
  for (const take of [false, true]) {
    const g = unique('murder'), f = foe(g, 'zombie', 40);
    const prey = foe(g, 'skeleton', 200, 0, { still: true });
    if (!take) prey.state = 'sleep';
    kill(g, f, { dmg: 100, type: 'pierce' }, 0);
    if (take) g.takeCorpse(g.bodies[0]);
    run(g, 18);
    expect(g.shots).toHaveLength(0);
    expect(g.takeFx().some(e => e.k === 'crows')).toBe(false);
    expect(g.bodies.length).toBe(take ? 0 : 1);
  }
});
