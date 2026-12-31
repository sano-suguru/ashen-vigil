import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { bossPoise } from '../../src/game/matchup';
import { hitFoe, hurtHero, stagger, line, strike } from '../../src/game/combat';
import { GIANTS } from '../../src/game/giants';
import { BOSSES } from '../../src/game/deep-bosses';
import { SOLID, WATERY, WALLED, GATED, SHUT } from '../../src/world/zone';
import { makeItem } from '../../src/game/gear';
import type { Foe, Hit } from '../../src/game/types';

const first = { dmg: 18, crit: -2, type: 'cut', basic: true, step: 0, poise: 10 } as const;
const last = { ...first, step: 2 };
const wind = (f: Foe) => {
  f.state = 'act'; f.poseHit = 0.44; f.poseT = 0.14; f.poise = f.poiseMax = 300;
};

test('割り込みは雑兵の出ばなを止める。速い剣でも同じ敵から次の攻撃まで奪わない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'sword', 'weapon', { virtues: ['disarm'] });
  const f = foe(g, 'zombie', 30, 0, { hp: 9999 });
  wind(f); f.poseT = f.poseHit;
  hitFoe(g, f, first, h.x, h.y);
  expect(f.state).toBe('act');
  wind(f); hitFoe(g, f, first, h.x, h.y);
  expect(f.state).toBe('stagger');
  expect(f.cds.disarm).toBe(2.5);
  expect(g.takeFx().some(e => e.k === 'clang')).toBe(true);
  wind(f); hitFoe(g, f, first, h.x, h.y);
  expect(f.state).toBe('act');
  expect(f.poise).toBeGreaterThan(280);
  for (const kind of Object.keys(GIANTS)) {
    const q = foe(g, kind, 42, 0, { hp: 9999 });
    wind(q); hitFoe(g, q, first, h.x, h.y);
    expect(q.state).toBe('act');
    expect(q.poise).toBeLessThan(250);
    q.poise = 2; q.cds.steady = 1;
    hitFoe(g, q, first, h.x, h.y);
    expect(q.state).toBe('act');
    expect(q.poise).toBe(2);
    q.cds.steady = 0;
    hitFoe(g, q, first, h.x, h.y);
    expect(q.state).toBe('stagger');
  }
});

test('断頭も断ちも雑兵を仕留める。通常の群れに混じる巨体には出血を負わせて戦い続ける', () => {
  const g = arena(), h = g.hero;
  for (const cut of [true, false]) {
    wear(g, 'great', 'weapon', { virtues: cut ? ['cleave'] : [] });
    for (const kind of [...Object.keys(GIANTS), 'zombie']) {
      const f = foe(g, kind, 34, 0, { hp: 9999 });
      if (cut) f.state = 'stagger';
      else { g.statFlags.execute = 1; f.hp = 1900; }
      hitFoe(g, f, last, h.x, h.y);
      expect(f.hp > 0, kind).toBe(kind !== 'zombie');
      expect(f.bleed > 0, kind).toBe(cut && kind !== 'zombie');
    }
  }
});

test('巨人狩りは全地域の主と道中の巨体に正面からは効かず、横や背を取ると効く', () => {
  const g = arena(), h = g.hero;
  wear(g, 'spear', 'weapon', { virtues: ['giant'] });
  for (const kind of [...Object.keys(GIANTS), ...Object.keys(BOSSES), 'zombie']) {
    const f = foe(g, kind, 49, 0, { hp: 9999, rank: BOSSES[kind] ? 3 : 0 });
    for (const a of [Math.PI, Math.PI / 2, 0]) {
      f.poise = 200; f.heading = a; f.slow = 0;
      hitFoe(g, f, first, h.x, h.y);
      const flank = kind !== 'zombie' && a !== Math.PI;
      expect(f.slow > 0, kind).toBe(flank);
      expect(f.poise < 180, kind).toBe(flank);
    }
  }
});

test('突き破りは照準の前へ進んだ時だけ。後ろや横に下がりながら敵を散らさない', () => {
  for (const base of ['great', 'mace']) for (const make of [0, 1, 2, 3]) {
    for (const [mx, my] of [[1, 0], [1, 1], [-1, 0], [0, 1], [0, 0]]) {
      const g = arena();
      wear(g, base, 'weapon', { virtues: ['batter'], make });
      foe(g, 'zombie', 34, 9, { hp: 9999, still: true });
      let v = -1;
      g.probe = f => { v = Math.abs(f.vy); };
      run(g, 27, i => ({ attack: !i, mx, my }));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v > 290).toBe(mx > 0);
    }
  }
});

function launch(kind: number | 'stone', pin: boolean, change: boolean) {
  const g = arena(), { x, y } = g.hero;
  wear(g, pin ? 'bow' : 'sword', 'weapon', { level: 2, virtues: pin ? ['stake'] : [] });
  if (!pin) wear(g, 'gauntlets', 'hands', { virtues: ['wallop'] });
  if (kind === 'stone') g.relics.walls.push({ x: x+83, y, dir: 0, half: 70, time: 0, life: 4, kind });
  else for (let dy = -80; dy <= 80; dy += 8) g.zone.nav[g.zone.cellOf(x+83, y+dy)] = kind;
  const f = foe(g, 'zombie', 42, 0, { hp: 9999, still: true });
  const other = makeItem(g.rng, { base: 'great', level: 24, rank: 0, source: 'starter' });
  g.addItem(other);
  hitFoe(g, f, { ...first, type: pin ? 'pierce' : 'cut', pin, push: pin ? 440 : 274 }, x, y-10);
  if (change) g.equip(other);
  run(g, 35);
  return { x: f.x - x, hp: f.hp, root: f.root, wall: f.cds.impactLock > 0,
    art: g.takeFx().filter(e => e.k === 'slam').map(e => e.art) };
}

test.each([true, false])('壁激突と矢の縫い止めは実際に当てた壁で働き、水際では働かない。大矢 %s', pin => {
  for (const wall of [SOLID, WALLED, GATED, SHUT, 'stone', WATERY] as const) {
    const result = launch(wall, pin, false);
    expect(launch(wall, pin, true)).toEqual(result);
    expect(result.x).toBeGreaterThan(54);
    expect(result.x).toBeLessThan(80);
    expect(result.wall).toBe(wall !== WATERY);
    expect(result.root > 0).toBe(pin && wall !== WATERY);
    expect(result.art).toEqual(wall === WATERY ? [] : [pin ? 'wallPin' : 'wallCrash']);
  }
});

test('斜めの大矢も壁際まで押し切れば刺さる。届かなかった重装兵は縫い止めない', () => {
  const g = arena(), { x, y } = g.hero;
  wear(g, 'bow', 'weapon', { virtues: ['stake'] });
  for (let dy = -180; dy <= 180; dy += 8) g.zone.nav[g.zone.cellOf(x+89, y+dy)] = SOLID;
  for (const kind of ['zombie', 'armor']) {
    const f = foe(g, kind, 42, kind === 'armor' ? 80 : 0, { hp: 9999, still: true });
    hitFoe(g, f, { ...last, type: 'pierce', pin: true, push: 440 }, x, f.y+40);
    run(g, 31);
    expect(f.root > 0).toBe(kind === 'zombie');
    expect(f.x - x).toBeGreaterThan(61);
  }
});

test('投げ返しは前の一人にぶつかる。背後・頭上・仮設の壁の向こうには届かない', () => {
  for (const mode of ['front', 'high', 'wall', 'behind', 'fence']) {
    const g = arena(), { x, y } = g.hero;
    wear(g, 'mace', 'weapon', { virtues: ['toss'] });
    const target = (d: number) => foe(g, 'zombie', d, 0, { still: true, hp: 9999 });
    const f = target(34), q = target(mode === 'behind' ? 26 : mode === 'wall' ? 51 : 76);
    if (mode === 'high') q.z = 58;
    if (mode === 'wall') g.relics.walls.push({ kind: 'stone', x: x+44, y, dir: 0, half: 50, time: 0, life: 4 });
    if (mode === 'fence') for (let v = -40; v <= 40; v += 8) g.zone.nav[g.zone.cellOf(x+64, y+v)] = WALLED;
    hitFoe(g, f, last, x, y);
    run(g, 25);
    expect(q.hp < q.max).toBe(mode === 'front');
    expect(g.takeFx().some(e => e.art === 'bodyCheck')).toBe(mode === 'front');
  }
});

test('一振りで二人を飛ばしても同じ敵を二度巻き込まず、途中の持ち替えで威力が跳ねない', () => {
  const damage: number[] = [];
  for (const change of [false, true]) for (const reverse of [false, true]) {
    const g = arena(), { x, y } = g.hero;
    wear(g, 'mace', 'weapon', { virtues: ['toss'] });
    const add = (d: number, w: number) => foe(g, 'zombie', d, w, { still: true, hp: 9999 });
    const a = add(34, -9), b = add(34, 9), q = add(71, 0);
    const other = makeItem(g.rng, { base: 'great', level: 30, rank: 0, source: 'starter' });
    g.addItem(other);
    const hit: Hit = { ...last, drive: 0 };
    run(g, 1);
    expect(strike(g, line(x, y, 0, 42, 15), hit)).toEqual([a, b]);
    if (reverse) g.foes.reverse();
    if (change) g.equip(other);
    run(g, 25);
    expect(g.takeFx().filter(e => e.art === 'bodyCheck')).toHaveLength(1);
    expect(q.hp).toBeLessThan(q.max);
    damage.push(q.max - q.hp);
  }
  expect(new Set(damage).size).toBe(1);
});

test.each(['wallop', 'stake'])('落城のガントレットで盾打ち。壁の手前で受けた敵だけを %s で打ち付ける', id => {
  for (const d of [21, 32, 42, 54]) {
    const g = arena(), { x } = g.hero, bow = id === 'stake';
    wear(g, 'sword');
    wear(g, 'gauntlets', 'hands', { unique: 'gatekeeper', virtues: bow ? [] : [id] });
    learn(g, 'bash');
    const near = bow ? null : foe(g, 'zombie', d, 0, { still: true, hp: 9999 });
    run(g, 25, i => ({ skills: i ? 0 : 1 }));
    const wall = g.relics.walls[0];
    expect(wall.kind).toBe('stone');
    if (bow) {
      g.hero.x -= 92;
      const it = makeItem(g.rng, { base: 'bow', level: 2, source: 'starter', rank: 0 });
      it.virtues = [id]; g.addItem(it); g.equip(it);
    }
    const f = near ?? foe(g, 'zombie', d + 92, 0, { still: true, hp: 9999 });
    run(g, 38, i => ({ attack: bow && i === 0 }));
    const inside = x + d < wall.x;
    expect(f.hp).toBeLessThan(f.max);
    expect(f.root > 0).toBe(inside && bow);
    expect(g.takeFx().some(e => e.art === (bow ? 'wallPin' : 'wallCrash'))).toBe(inside);
  }
});

test('壁激突から弓に持ち替える。大矢は同じ壁でも縫い止めるが、壁の傷を重ねず拘束を延長しない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'sword');
  wear(g, 'gauntlets', 'hands', { unique: 'gatekeeper', virtues: ['wallop'] });
  learn(g, 'bash');
  const it = makeItem(g.rng, { base: 'bow', source: 'starter', rank: 0, level: 12 });
  it.virtues = ['stake']; g.addItem(it);
  const f = foe(g, 'zombie', 22, 3, { hp: 9999, still: true });
  const ax = h.x+49, ay = h.y+2, shots: number[] = [];
  g.probe = (_f, hit, dmg) => { if (hit?.far) shots.push(dmg); };
  run(g, 63, i => {
    if (i === 25) g.equip(it);
    return { ax, ay, skills: i === 2 ? 1 : 0, mx: i >= 22 && i <= 61 ? -1 : 0 };
  });
  expect(f.cds.impactLock).toBeGreaterThan(0);
  expect(f.root).toBe(0);
  expect(shots).toHaveLength(1);
  run(g, 38, i => ({ ax, ay, attack: !i }));
  const left = f.root;
  expect(left).toBeGreaterThan(1);
  run(g, 32, i => ({ ax, ay, attack: !i }));
  expect(f.root).toBeLessThan(left - 0.32);
  expect(shots).toHaveLength(1);
  expect(g.takeFx().filter(e => e.art === 'wallPin')).toHaveLength(1);
});

test('返し刃の受けと斬りで主の体勢を削り切る。崩れた後と踏ん張りの間は二度削らない', () => {
  for (const [left, steady] of [[440, 0], [120, 0], [50, 0], [10, 2]]) {
    const g = arena(), h = g.hero;
    wear(g, 'sword'); learn(g, 'riposte');
    const f = foe(g, 'foreman', 37, 0, { rank: 3, hp: 1e4 });
    f.stop = 14; f.immune = 0; f.poise = left; f.cds.steady = steady;
    run(g, 3, { skills: 1 });
    const hp = h.hp;
    hurtHero(g, 50, 'blunt', f.x, f.y, { foe: f });
    expect(h.hp).toBe(hp);
    expect(f.hp).toBeLessThan(f.max);
    if (steady) {
      expect(f.poise).toBe(left);
      expect(bossPoise(f)?.state).toBe('steady');
    } else if (left > 125) {
      expect(f.poise).toBe(left - 125);
      expect(bossPoise(f)?.fraction).toBeCloseTo((left - 125) / f.poiseMax);
    } else {
      expect(f.state).toBe('stagger');
      expect(f.poise).toBe(f.poiseMax);
      expect(bossPoise(f)).toMatchObject({ state: 'open', fraction: 1 });
    }
  }
});

test('骨割りで追撃の隙を使っても、主がまた崩れるまでの待ちは短くならない', () => {
  const g = arena();
  wear(g, 'mace'); learn(g, 'break');
  const f = foe(g, 'foreman', 34, 0, { rank: 3, hp: 1e5 });
  f.immune = 0;
  expect(bossPoise(f)).toBeNull();
  stagger(g, f);
  run(g, 12, { skills: 1 });
  expect(bossPoise(f)?.state).toBe('open');
  expect(bossPoise(f)!.fraction).toBeGreaterThan(0);
  expect(bossPoise(f)!.fraction).toBeLessThan(0.3);
  run(g, 45);
  expect(bossPoise(f)).toMatchObject({ state: 'steady', left: 5 });
  f.hidden = true;
  expect(bossPoise(f)).toBeNull();
  f.hidden = false;
  f.cds.steady = 0.05;
  run(g, 4);
  expect(bossPoise(f)).toMatchObject({ state: 'ready', fraction: 1 });
});

test('油を浴びた主が崩れ、火の一撃がクリティカルになっても通常攻撃は三桁の中で強い順を保つ', () => {
  const g = arena();
  const f = foe(g, 'foreman', 42, 0, { rank: 3, hp: 1e7, still: true });
  f.immune = 0; f.oil = 4;
  const seed = g.rng.state;
  const hurt = (base: number, basic = true) => {
    g.rng.state = seed;
    const hp = f.hp;
    const n = hitFoe(g, f, { dmg: base, type: 'fire', basic, crit: 1 }, g.hero.x, g.hero.y);
    expect(hp - f.hp).toBeCloseTo(n);
    return n;
  };
  const scale = hurt(100, false) / 100;
  for (const n of [500, 700, 730, 1200]) {
    expect(hurt(n / scale)).toBeCloseTo(n <= 700 ? n : 700 + 0.35 * (n - 700));
  }
  const values = [1280, 1300, 1500, 2300, 4000, 7000].map(n => hurt(n / scale));
  for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  expect(Math.round(values.at(-1)!)).toBeLessThanOrEqual(999);
  expect(hurt(4000 / scale, false)).toBeCloseTo(4000);
});
