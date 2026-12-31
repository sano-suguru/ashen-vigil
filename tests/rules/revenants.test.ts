import { expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import { setSkill } from '../../src/game/learn';
import { skillReady, useSkill } from '../../src/game/hero';
import { SOLID } from '../../src/world/zone';
import { act, arena, foe, learn, run, wear, poolAt } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';

function body(g: Game, dx: number, dy = 0, kind = 'zombie') {
  const b = { id: g.nextId(), x: g.hero.x + dx, y: g.hero.y + dy, t: 1, heading: 0, dir: 0, used: false, tint: 0, scale: 1, rank: 0, kind };
  g.bodies.push(b);
  return b;
}
const cast = (i: number) => ({ skills: +!i });
const still = { hp: 1e6, still: true };
function bar(g: Game, x: number) {
  for (let i = -180; i < 180; i += 4) g.zone.nav[g.zone.cellOf(x, g.hero.y + i)] = SOLID;
}
function arrow(g: Game) {
  const h = g.hero;
  g.shoot({ team: 'foe', x: h.x + 39, y: h.y, z: 12, vx: -254, vy: 0, r: 5, hit: { type: 'pierce', dmg: 10 }, life: 0.5, pierce: 0, chain: 0, ret: false, home: 0, look: 'foearrow' });
}

test('囮は長押しで入れ替わらない。他の囮が出ても残り、戻った所でなく元いた所で爆ぜる', () => {
  const g = heirloom('mace', 'twin'), h = g.hero, x = h.x;
  const f = foe(g, 'zombie', 118, 0, still);
  run(g, 38, { skills: 1 });
  expect(h.x).toBeGreaterThan(x + 90);
  expect(f.hp).toBe(f.max);
  for (const role of ['double', 'beacon', 'double'] as const) g.summon('decoy', h.x, h.y, 1, { dmg: 0, type: 'holy' }, 1, role);
  expect(g.allies.map(a => a.role)).toEqual(['twin', 'beacon', 'double']);
  poolAt(g, g.allies[0]);
  h.spirit = 0;
  run(g, 2);
  expect(skillReady(g, 0)).toBe('');
  run(g, 9, cast);
  expect(h.act?.pose).toBe('trade');
  expect(h.wet).toBeCloseTo(12 / 14);
  expect(h.x).toBeCloseTo(x);
  expect(skillReady(g, 0)).toBe('cd');
  expect(f.hp).toBe(f.max);
  run(g, 20);
  expect(f.hp).toBeLessThan(f.max);
  expect(g.allies.some(a => a.role === 'twin')).toBe(false);
});

test('影の死・扉・距離・時間切れで戻れなくなる', () => {
  for (const reason of ['dead', 'wall', 'far', 'late']) {
    const g = heirloom('mace', 'twin'), x = g.hero.x;
    run(g, 25, cast);
    expect(g.relics.dead.command(g, 'shadow')).toBe('替');
    if (reason === 'dead') g.allies[0].hp = 0;
    if (reason === 'wall') bar(g, x + 55);
    if (reason === 'far') g.hero.x += 290;
    if (reason === 'late') run(g, 162);
    expect(g.relics.dead.command(g, 'shadow'), reason).toBe('');
    run(g, 9, cast);
    expect(g.hero.x).toBeGreaterThan(x + 85);
  }
});

test('六本で二発を止め、残る四本を正面に放つ。撃った後には弾が通る', () => {
  const g = heirloom('mace', 'ribcage'), h = g.hero;
  run(g, 26, { skills: 1 });
  expect(g.relics.dead.ribs?.n).toBe(6);
  expect(g.shots).toHaveLength(6);
  arrow(g); arrow(g);
  run(g, 23);
  expect(h.hp).toBe(g.stats.hp);
  expect(g.relics.dead.command(g, 'bones')).toBe('放4');
  h.spirit = 0;
  run(g, 9, cast);
  expect(h.act?.pose).toBe('unlace');
  expect(g.relics.dead.ribs).toBeNull();
  expect(g.shots).toHaveLength(4);
  expect(g.shots.every(s => s.vx > 350)).toBe(true);
  arrow(g); run(g, 20);
  expect(h.hp).toBeLessThan(g.stats.hp);
});

test('最後の一本でも二発は消せない。鎧を脱いだ時も骨は残らない', () => {
  for (const off of [false, true]) {
    const g = heirloom('mace', 'ribcage');
    run(g, 16, cast);
    if (off) wear(g, 'robe', 'body');
    for (let i = 0; i < 7; i++) arrow(g);
    run(g, 26);
    expect(g.relics.dead.ribs).toBeNull();
    expect(g.hero.hp).toBeLessThan(g.stats.hp);
    expect(g.takeFx().filter(e => e.k === 'snaprib')).toHaveLength(off ? 0 : 6);
  }
});

test('王が討たれると最も遠い生存者へ冠を渡す。寿命と同時に倒れた骸は巻き込まない', () => {
  for (const fallen of [true, false]) {
    const g = heirloom('mace', 'crown');
    for (const dx of [100, 85, 240, 298]) body(g, dx);
    run(g, 11, cast);
    const [king, near, far, gone] = g.allies;
    expect(king.role).toBe('king');
    expect(g.allies).toHaveLength(4);
    expect(g.bodies).toHaveLength(0);
    const f = foe(g, 'zombie', 172, 0, still);
    const side = foe(g, 'zombie', 172, 51, still);
    if (fallen) king.hp = 0; else king.life = king.t;
    gone.hp = 0;
    run(g, 1);
    expect(far.role).toBe('king');
    expect(near.role).toBe('heir');
    expect(f.hp < f.max).toBe(fallen);
    expect(side.hp).toBe(side.max);
    expect(g.takeFx().filter(e => e.k === 'inherit')).toHaveLength(+fallen);
  }
});

test('九体の上限を越えて使っても体力も骸も失わない。冠を外せば継承は起こらない', () => {
  const g = heirloom('mace', 'crown');
  for (let i = 0; i < 13; i++) body(g, 100 + 7 * i);
  for (let i = 0; i < 3; i++) run(g, 45, cast);
  expect(g.allies).toHaveLength(9);
  const before = g.hero.hp;
  run(g, 15, cast);
  expect(g.hero.hp).toBeGreaterThanOrEqual(before - 0.1);
  expect(g.bodies).toHaveLength(4);
  wear(g, 'helm', 'head');
  g.allies[0].hp = 0;
  run(g, 2);
  expect(g.takeFx().some(e => e.k === 'inherit')).toBe(false);
});

test('長い骸の列を導火線にする。途中の壁で切れ、一度に十体まで', () => {
  for (const wall of [false, true]) {
    const g = heirloom('mace', 'charnel');
    for (let i = 0; i < 12; i++) body(g, 97 + 95 * i);
    if (wall) bar(g, g.hero.x + 333);
    const end = foe(g, 'zombie', 972, 0, still);
    run(g, 10, cast);
    expect(g.bodies).toHaveLength(wall ? 9 : 2);
    const fresh = body(g, 380);
    run(g, 73);
    expect(end.hp < end.max).toBe(!wall);
    expect(fresh.used).toBe(false);
    expect(g.takeFx().filter(e => e.art === 'corpseburst')).toHaveLength(wall ? 3 : 10);
  }
});

test('一体への骸爆ぜは二度まで。通常探索の巨体も並の骸より遠くへ届く', () => {
  const g = heirloom('mace', 'charnel');
  for (let i = 0; i < 9; i++) body(g, 102);
  const f = foe(g, 'zombie', 94, 0, still);
  run(g, 92, cast);
  expect(g.takeFx().filter(e => e.id === f.id && e.k === 'hit')).toHaveLength(2);
  for (const kind of ['zombie', 'harrow']) {
    const h = heirloom('bow', 'charnel');
    body(h, 100, 0, kind);
    const distant = foe(h, 'zombie', 210, 0, still);
    run(h, 17, cast);
    expect(distant.hp < distant.max).toBe(kind === 'harrow');
  }
});

test('両翼は印を付けた手前の兵を無視して両側の射手を挟む。四秒で追跡をやめる', () => {
  const g = heirloom('bow', 'roll');
  const middle = foe(g, 'zombie', 128, 0, still);
  const left = foe(g, 'archer', 168, -65, still);
  const right = foe(g, 'archer', 177, 70, still);
  g.focus = middle.id; g.focusT = 10;
  run(g, 23, cast);
  const [a, b] = g.allies.filter(a => a.role === 'wing');
  expect(a.x).toBeGreaterThan(left.x); expect(a.quarry).toBe(left);
  expect(b.x).toBeGreaterThan(right.x); expect(b.quarry).toBe(right);
  run(g, 70);
  for (const f of [middle, left, right]) expect(f.hp).toBeLessThan(f.max);
  run(g, 178);
  expect(a.quarry).toBeUndefined();
});

test('壁裏の骸をローブが取らず、死角の敵に腐りが及ばない', () => {
  const g = heirloom('bow', 'pall');
  const near = body(g, 30), far = body(g, 82);
  const f = foe(g, 'zombie', 100, 0, still);
  bar(g, g.hero.x + 55);
  run(g, 93, cast);
  expect(near.used).toBe(true); expect(far.used).toBe(false);
  expect(g.toggles.shroud).toBeTruthy();
  expect(g.relics.dead.paths[0]?.kind).toBe('pall');
  run(g, 128);
  expect(far.used).toBe(false);
  expect(f.hp).toBe(f.max);
  expect(g.toggles.shroud).toBeUndefined();
  expect(g.hero.hp).toBe(g.stats.hp);
});

test.each(['spirit', 'pawned', 'tally'])('骸がない時は、骸爆ぜに実際に使った分だけ、同じ種類で返す　%s', mode => {
  const g = arena(), h = g.hero;
  if (mode === 'pawned') wear(g, 'mail', 'body', { virtues: ['pawned'] });
  if (mode === 'tally') g.buff('tally', 12);
  learn(g, 'corpseburst');
  const hp = h.hp = g.stats.hp, spirit = h.spirit = mode === 'spirit' ? 18 : 2;
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  if (mode === 'pawned') expect(h.hp).toBeLessThan(hp);
  if (mode === 'tally') expect(h.spirit).toBe(spirit);
  else expect(h.spirit).toBeLessThan(spirit);
  // 発動直前にほかの傷を受けても、それまで癒やさない。
  h.hp -= 6;
  h.act!.fire!();
  expect(h.hp).toBeCloseTo(hp - 6);
  expect(h.spirit).toBeCloseTo(spirit);
  expect(h.cds.corpseburst).toBeCloseTo(0.3);
});

test('骸起こしの詠唱中に装備と技を外しても、初めに払った体力だけが戻る', () => {
  const g = arena(), h = g.hero;
  learn(g, 'raise');
  const hp = h.hp = g.stats.hp;
  useSkill(g, 0, act({}, g));
  expect(h.hp).toBeCloseTo(hp * 0.93);
  setSkill(g, 0, null);
  wear(g, 'mail', 'body', { affixes: [['hp', 180]] });
  expect(g.stats.hp).toBeGreaterThan(hp);
  h.hp -= 5;
  h.act!.fire!();
  expect(h.hp).toBeCloseTo(hp - 5);
});

test('空振りして気力が戻った骸爆ぜを、少し遅れて倒れた相手にもう一度放たない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'boots', 'feet', { virtues: ['sentry'] });
  learn(g, 'corpseburst');
  run(g, 80);
  run(g, 11, cast);
  expect(h.cds['v.sentry']).toBeGreaterThan(0);
  expect(g.takeFx().some(e => e.k === 'fizzle')).toBe(true);
  const b = body(g, 80);
  run(g, 32);
  expect(b.used).toBe(false);
});
