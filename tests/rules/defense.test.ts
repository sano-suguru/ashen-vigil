import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { addStruct, build, cannotBuild, moveStructure, ringShelter, scrap, upgrade } from '../../src/game/base';
import { startHorde } from '../../src/game/hordes';
import { FIRE_MAX, station } from '../../src/game/kindling';
import { blow, FOES } from '../../src/game/foes';
import { hitFoe } from '../../src/game/combat';
import { fixturePose, otherLamps } from '../../src/render/fixtures';
import { LAMP_RADIUS } from '../../src/game/builds';
import { buildModel } from '../../src/art/models';
import { bankPath, boltLane } from '../../src/game/shot-path';
import { buildingTip, counsel, fieldNote, fieldwork, firstDefense } from '../../src/ui/wardbook';
import { turnShot } from '../../src/game/shot-hit';
import { crossWall, fireWeapon, hitWall, rebound } from '../../src/game/ballistics';
import type { Game } from '../../src/game/game';
import type { BuildKind } from '../../src/game/types';
import { GIANTS, foothold } from '../../src/game/giants';
import { SOLID, WALLED } from '../../src/world/zone';

const C = 2048;
function yard(raid = true) {
  const g = arena();
  g.homeZone = g.zone;
  g.zone.marks.set('lamp', { x: C, y: C });
  if (raid) {
    g.plan = { day: 1, kind: 'herd', roads: [0, 1], lead: null, big: false };
    g.horde = startHorde(g, g.plan);
    g.horde.spawnT = 60;
  }
  return g;
}
function place(g: Game, k: BuildKind, x: number, y: number, rot = 0) {
  const b = addStruct(g, k, C + x, C + y, rot, 2);
  b.cd = 0;
  return b;
}
function dummy(g: Game, k: string, dx: number, dy: number) {
  const f = foe(g, k, dx, dy, { still: true, hp: 9999 });
  f.horde = true;
  return f;
}

test('移設中は足跡を残す。壁を回すと隣の壁と自分の新しい向きだけが残る', () => {
  const g = yard(false), b = place(g, 'wall', 180, 100), q = place(g, 'wall', 180, 165);
  g.store.stone = 0; b.hp = b.max * 0.6;
  const hp = b.hp, before = g.zone.nav.slice(), stamp = g.zone.navStamp;
  expect(cannotBuild(g, 'wall', b.x, b.y, Math.PI / 2, b)).toBe('');
  expect(g.zone.navStamp).toBe(stamp);
  expect(moveStructure(g, b, q.x, q.y, 0)).toBe(false);
  expect(g.zone.nav.every((v, i) => v === before[i])).toBe(true);
  expect(moveStructure(g, b, C + 250, C + 120, Math.PI / 2)).toBe(true);
  expect(g.zone.free(C + 180, C + 100)).toBe(true);
  for (const p of [b, q]) expect(g.zone.nav[g.zone.cellOf(p.x, p.y)]).toBe(WALLED);
  expect(b).toMatchObject({ level: 2, hp, rot: Math.PI / 2 });
  expect(g.store.stone).toBe(0);
  expect(g.structs.length).toBe(2);
});

test('上限の見張り台も無償で移せる。寄せの最中と、片付けた後には移せない', () => {
  const g = yard(), b = place(g, 'tower', 270, 150);
  place(g, 'tower', 158, 190); place(g, 'tower', 263, 42);
  g.store.wood = g.store.stone = 999;
  expect(upgrade(g, b)).toBe(false);
  expect(moveStructure(g, b, C + 330, C, 0)).toBe(false);
  g.horde!.lull = 10;
  expect(build(g, 'tower', C + 330, C, 0)).toBeNull();
  g.store.wood = g.store.stone = 0;
  expect(moveStructure(g, b, C + 330, C, 0)).toBe(true);
  scrap(g, b); const wood = g.store.wood; scrap(g, b);
  expect(g.store.wood).toBe(wood);
  expect(moveStructure(g, b, C + 240, C, 0)).toBe(false);
});

test('守り火は直接当てて補う。多段・残り火・施設は補給を繰り返せない', () => {
  const g = yard(), f = dummy(g, 'zombie', 75, 0), hd = g.horde!;
  const b = place(g, 'spikes', 75, 0);
  hd.fire = 0;
  run(g, 2);
  expect(f.hp).toBe(f.max);
  expect(hd.fire).toBe(0);
  for (let i = 0; i < 6; i++) hitFoe(g, f, { type: 'pierce', basic: true, dmg: 1 }, C, C);
  expect(hd.fire).toBe(10);
  b.cd = 0; run(g, 1);
  expect(hd.fire).toBe(9);
  expect(f.cds.puncture).toBeGreaterThan(0);
  run(g, 25);
  hitFoe(g, f, { type: 'fire', dmg: 5, quiet: true, skill: 'nova' }, C, C);
  hitFoe(g, f, { type: 'fire', dmg: 5, hazard: true, facility: 'firepot' }, C, C);
  expect(hd.fire).toBe(9);
  hitFoe(g, f, { type: 'holy', dmg: 5, skill: 'smite' }, C, C);
  expect(hd.fire).toBe(19);
  expect(hd.fire).toBeLessThan(FIRE_MAX);
});

test('見張り台は群れを越えて鴉を狙う。足場は回らず、射手の向きと矢の高さが変わる', () => {
  const g = yard(), b = place(g, 'tower', 74, 0, Math.PI / 3);
  const close = dummy(g, 'zombie', 150, 0), bird = dummy(g, 'crow', 278, 0);
  run(g, 2);
  expect(b.aim?.id).toBe(bird.id);
  expect(b.rot).toBe(Math.PI / 3); expect(b.heading).toBeCloseTo(0);
  run(g, 15);
  const s = g.shots.find(s => s.quarry === bird.id)!;
  expect(s.z).toBeGreaterThan(60);
  run(g, 12); expect(s.z).toBeLessThan(60);
  run(g, 12);
  expect(bird.hp).toBeLessThan(bird.max);
  expect(bird.mark).toBeGreaterThan(1);
  expect(g.horde!.record.posts[station(b)]).toMatchObject({ hits: 1, aided: 1 });
  expect(bird.slow).toBeGreaterThan(0);
  expect(close.hp).toBe(close.max);
});

test('弩は盾を含む列を選び、巻き上げてから四体まで射抜く。装備の分裂は移らない', () => {
  const g = yard(), b = place(g, 'ballista', 90, 0);
  wear(g, 'bow', 'weapon', { virtues: ['bank', 'fork'] });
  const bird = dummy(g, 'crow', 120, -52);
  const line = [166, 200, 239, 287, 318].map((x, i) => dummy(g, i === 2 ? 'deadknight' : 'zombie', x, 0));
  line[2].guard = 0.9; line[2].heading = Math.PI;
  run(g, 10);
  expect(b.aim?.id).toBe(line[2].id);
  expect(g.shots.length).toBe(0);
  run(g, 23);
  expect(g.shots[0].hit).toMatchObject({ facility: 'ballista', bypass: true });
  expect(g.shots[0].split).toBeFalsy();
  run(g, 34);
  expect(line.map(f => f.hp < f.max)).toEqual([true, true, true, true, false]);
  expect(bird.hp).toBe(bird.max);
  expect(g.horde!.fire).toBe(FIRE_MAX - 2);
});

test('ねじり紐は攻撃を受けた敵を優先して壁へ縫い止める。主人公の攻撃には数えない', () => {
  const g = yard(), f = dummy(g, 'zombie', 192, 0);
  g.flags['salvage:field'] = 1;
  const b = place(g, 'ballista', 94, 0);
  place(g, 'wall', 224, 0, Math.PI / 2);
  const other = dummy(g, 'zombie', 138, 43);
  hitFoe(g, f, { type: 'cut', basic: true, dmg: 2 }, C, C);
  const dealt = g.tally.dealt;
  run(g, 2);
  expect(b.aim?.id).toBe(f.id);
  run(g, 62);
  expect(f.root).toBeGreaterThan(0); expect(f.cds.impactLock).toBeGreaterThan(0);
  expect(g.horde!.record.posts[station(b)]).toEqual({ fired: 1, hits: 1, aided: 1 });
  expect(other.hp).toBe(other.max);
  expect(g.tally.dealt).toBe(dealt);
  expect(g.takeFx().some(e => e.k === 'slam')).toBe(true);
});

test('押し込めば深く刺さる。漁網は地上の敵だけを留め、連続では縛れない', () => {
  const trial = (push: number) => {
    const g = yard(), f = dummy(g, 'zombie', 116, 0), air = dummy(g, 'crow', 125, -19), ghost = dummy(g, 'wraith', 125, 17);
    g.flags['salvage:marsh'] = 1;
    place(g, 'spikes', 124, 0);
    hitFoe(g, f, { type: 'blunt', basic: true, dmg: 1, push }, C, C);
    const hp = f.hp;
    run(g, 2);
    expect(air.hp).toBe(air.max); expect(ghost.hp).toBe(ghost.max);
    const net = f.root, dmg = hp - f.hp;
    run(g, 135);
    expect(f.root).toBeLessThanOrEqual(0);
    expect(g.takeFx().filter(e => e.k === 'ensnare').length).toBe(1);
    return { net, dmg };
  };
  const walked = trial(0), driven = trial(135);
  expect(walked.net).toBeGreaterThan(1);
  expect(driven.net).toBeGreaterThan(2);
  expect(driven.dmg).toBeGreaterThan(walked.dmg * 3);
});

test('耐火煉瓦の油火は着火地点までの地上を焼く。飛行中の敵、霊、本人は無傷', () => {
  const g = yard(), f = dummy(g, 'zombie', 136, 0), near = dummy(g, 'zombie', 53, 0);
  const air = dummy(g, 'crow', 136, 13), ghost = dummy(g, 'wraith', 136, -15);
  const pot = place(g, 'firepot', 22, 0); g.flags['salvage:high'] = 1;
  hitFoe(g, f, { type: 'fire', skill: 'nova', dmg: 2 }, C, C);
  const hp = g.hero.hp;
  run(g, 90);
  expect(g.patches.filter(p => p.hit.facility === 'firepot').length).toBeGreaterThanOrEqual(4);
  expect(g.horde!.record.posts[station(pot)].aided).toBe(1);
  expect(near.hp).toBeLessThan(near.max);
  expect(air.hp).toBe(air.max); expect(ghost.hp).toBe(ghost.max);
  expect(g.hero.hp).toBe(hp);
});

test('聖灯の破線はほかの健在な一基だけ。移設中に元の位置を二度数えない', () => {
  const g = yard(false);
  place(g, 'brazier', 45, 0);
  const left = place(g, 'holylamp', -96, 0), right = place(g, 'holylamp', 110, 0);
  place(g, 'holylamp', 40, 80).hp = 0;
  expect(otherLamps(g)).toEqual([left, right]);
  expect(otherLamps(g, left)).toEqual([right]);
  expect(buildingTip(g, 'holylamp')).toContain('破線');
});

test('聖灯の範囲に体が触れると減速する。霊だけが焼けて、外には届かない', () => {
  const g = yard(), r = FOES.wraith.r, x = 85;
  place(g, 'holylamp', x, 0);
  const touch = dummy(g, 'wraith', x + LAMP_RADIUS + r, 0);
  const beyond = dummy(g, 'wraith', x, LAMP_RADIUS + r + 1);
  const soldier = dummy(g, 'zombie', x, -LAMP_RADIUS);
  run(g, 1);
  expect(touch.hp).toBeLessThan(touch.max);
  expect(touch.slow).toBeGreaterThan(0);
  expect(soldier.slow).toBeGreaterThan(0);
  expect(soldier.hp).toBe(soldier.max);
  expect(beyond.slow).toBe(0);
  expect(beyond.hp).toBe(beyond.max);
});

test('青銅の舌は聖灯の近くで回避すると鳴る。味方の矢と外の弾は残り、二灯でも連打できない', () => {
  const g = yard(), a = dummy(g, 'archer', 96, 18), b = dummy(g, 'archer', 245, 0);
  const left = place(g, 'holylamp', 80, 0), right = place(g, 'holylamp', 46, -70);
  g.flags['salvage:city'] = 1;
  g.foeShot(a, 0, 42, 1, 'pierce', 'arrow');
  g.foeShot(b, 0, 42, 1, 'pierce', 'arrow');
  const own = g.shoot({ x: C, y: C + 22, vx: 60, vy: 0, z: 12, team: 'hero', hit: { type: 'pierce', dmg: 3 }, look: 'arrow', life: 1, r: 4, pierce: 0, chain: 0, home: 0, ret: false });
  run(g, 3, { dodge: true, mx: 1 });
  expect(g.shots.length).toBe(2);
  expect(g.shots.some(s => s.from === b.id)).toBe(true); expect(g.shots).toContain(own);
  expect(a.mark).toBeGreaterThan(3.5);
  g.foeShot(a, 0, 42, 1, 'pierce', 'arrow'); ringShelter(g);
  expect(g.shots.length).toBe(3);
  expect(g.takeFx().filter(e => e.k === 'sanctuary').length).toBe(1);
  expect(g.horde!.record.posts[station(left)].aided).toBe(1);
  expect(g.horde!.record.posts[station(right)]?.aided ?? 0).toBe(0);
});

test.each([Math.PI / 2, Math.PI * 3 / 8, -Math.PI / 4])('バウンド弾は建築中に示した反射角で跳ね、分裂は一度に二つまで　%f', rot => {
  const g = yard();
  place(g, 'wall', 110, 0, rot);
  const s = g.shoot({ x: C + 135, y: C, vx: 400, vy: 0, z: 13, team: 'hero', hit: { type: 'pierce', dmg: 3 }, look: 'arrow',
    life: 1, r: 4, pierce: 0, chain: 0, home: 0, ret: false, split: true, banks: 2 });
  expect(crossWall(g, s, C + 70, C)).toBe(false);
  expect(s.banks).toBe(1);
  expect(s.vx).toBeCloseTo(400 * Math.cos(rebound(0, rot)));
  expect(s.vy).toBeCloseTo(400 * Math.sin(2 * rot));
  expect(s.hit.bypass).toBe(true);
  expect(g.shots.length).toBe(3);
  expect(g.shots.every(q => !q.split)).toBe(true);
});

test('聖堂へ渡る石橋は橋の中央に巨体の両足を置ける', () => {
  const g = arena({ seed: 42 });
  g.enter('home');
  const z = g.zone, b = z.bridges[0];
  for (const id in GIANTS) for (let d = -40; d <= 40; d += 4) {
    expect(foothold(z, id, b.x + Math.cos(b.ang) * d, b.y + Math.sin(b.ang) * d), id).toBe(true);
  }
});

test('視線を遮る鍛冶場も、触れる距離まで来た巨体は壊せる', () => {
  const g = yard(), b = place(g, 'smithy', 269, 0), f = foe(g, 'keel', 333, 0);
  f.horde = true;
  expect(g.zone.sees(f.x, f.y, b.x, b.y)).toBe(false);
  run(g, 210);
  expect(b.hp).toBeLessThan(b.max);
});

test('人が抜ける隙間を通れない巨体は、近くの角を回る', () => {
  const g = yard();
  // 灯の中心へ向かう直線に、人ひとり分の隙間だけ残す。
  for (const y of [-53, 53]) g.zone.disc(C + 295, C + y, 42, SOLID);
  expect(g.zone.fits(C + 295, C, 6)).toBe(true);
  expect(foothold(g.zone, 'kiln', C + 295, C)).toBe(false);
  g.hordeFlow.begin(g.zone, C, C); g.hordeFlow.step(g.zone, 1e9);
  const f = foe(g, 'kiln', 362, 0);
  f.horde = true; f.heading = f.moveDir = Math.PI;
  g.horde!.wave = 3; g.horde!.left = [];
  let side = 0;
  for (let i = 0; i < 900 && f.x > C + 245; i++) {
    run(g, 1);
    if (!foothold(g.zone, f.kind, f.x, f.y)) throw new Error('地形を踏み抜いた');
    side = Math.max(side, Math.abs(f.y - C));
  }
  expect(side).toBeGreaterThan(91); expect(f.x).toBeLessThan(C + 250);
});

test('弩の台を回せば背後も狙える。地上の太矢は上空と霊を通り抜ける', () => {
  const g = yard(), b = place(g, 'ballista', 94, 0, Math.PI);
  const bird = dummy(g, 'crow', 159, 0), ghost = dummy(g, 'wraith', 205, 0), pick = dummy(g, 'zombie', 305, 0);
  bird.z = 24;
  run(g, 41);
  expect(g.horde!.fire).toBe(FIRE_MAX);
  expect(b.aim).toBeUndefined();
  b.rot = 0; b.cd = 0;
  run(g, 1);
  expect(b.aim?.id).toBe(pick.id);
  run(g, 58);
  expect(bird.hp).toBe(bird.max);
  expect(ghost.hp).toBe(ghost.max);
  expect(pick.hp).toBeLessThan(pick.max);
});

test.each(['gate', 'palisade', 'wall'] as const)('弩の前に%sを置いた時、照準と実弾の両方が門だけを通る', k => {
  const g = yard(), b = place(g, 'ballista', 80, 0), target = dummy(g, 'zombie', 310, 0);
  const barrier = () => place(g, k, 200, 0, Math.PI / 2);
  const first = barrier();
  run(g, 2);
  expect(!!b.aim).toBe(k === 'gate');
  g.unpaint(first); first.hp = 0;
  b.cd = 0; run(g, 31);
  expect(g.shots.some(s => s.hit.facility === 'ballista')).toBe(true);
  barrier();
  run(g, 25);
  expect(target.hp < target.max).toBe(k === 'gate');
});

test('弓兵は灯を守る主人公と撃ち合う。森の向こうや街道の先までは追わない', () => {
  for (const where of ['near', 'blocked', 'away']) {
    const g = yard();
    if (where === 'away') g.hero.y += 391;
    const f = foe(g, 'archer', 286);
    f.horde = true; f.think = 0;
    if (where === 'blocked') g.zone.nav[g.zone.cellOf(C + 161, C)] = SOLID;
    run(g, 2);
    expect(f.tgt === g.hero, where).toBe(where === 'near');
    expect(f.tgt === g.horde, where).toBe(where !== 'near');
  }
});

test('同じ配置へ一射。石壁・バウンド・分裂の三つがそろえば、角から両脇の敵を拾える', () => {
  const shoot = (wall: boolean, virtues: string[]) => {
    const g = yard(false);
    wear(g, 'bow', 'weapon', { virtues, make: 0 });
    if (wall) place(g, 'wall', 196, 74, Math.PI / 2);
    const marks = [[140, 151], [121, 65], [152, 83]].map(([x, y]) => dummy(g, 'zombie', x, y));
    run(g, 85, i => ({ ax: C + 235 * Math.cos(0.395), ay: C + 235 * Math.sin(0.395), attack: i === 0 }));
    expect(g.shots.length).toBe(0);
    return marks.map(f => f.hp < f.max);
  };
  expect(shoot(false, ['bank', 'fork'])).toEqual([false, false, false]);
  expect(shoot(true, ['bank'])).toEqual([false, false, true]);
  expect(shoot(true, ['bank', 'fork'])).toEqual([true, true, true]);
});

test('一射が壁で跳ねた数と、その後に直撃した数を分ける。破片だけが当たっても直撃に数えない', () => {
  for (const target of [false, true]) {
    const g = yard();
    wear(g, 'bow', 'weapon', { virtues: ['bank', 'fork'], make: 0 });
    const screen = place(g, 'wall', 196, 74, Math.PI / 2);
    if (target) dummy(g, 'zombie', 152, 83);
    const splinter = dummy(g, 'zombie', 140, 151);
    run(g, 85, i => ({ ax: C + 235 * Math.cos(0.395), ay: C + 235 * Math.sin(0.395), attack: i === 0 }));
    expect(splinter.hp).toBeLessThan(splinter.max);
    const r = g.horde!.record;
    expect(r.player.banks).toBe(1);
    expect(r.player.turned ?? 0).toBe(target ? 1 : 0);
    const w = r.posts[station(screen)].bank!;
    expect(w).toMatchObject({ banks: 1, hits: target ? 1 : 0, shards: 1 });
    expect(w.marks.some(m => m.split)).toBe(true);
    expect(fieldNote(g, screen)).toContain('今夜の累計');
    expect(fieldNote(g, screen)).toContain('青は命中跡');
    expect(fieldwork(r).join()).toContain(`うち柵・石壁で反射　1回　直撃 ${target ? 1 : 0}　破片命中 1`);
    expect(fieldwork(r).join()).toContain(target ? '反射後の直撃　1回' : '反射後の直撃　0回');
  }
});

test('石壁から柵へ二回跳ねた後の一撃は、最後に向きを変えた柵に記す', () => {
  const g = yard(), p = g.horde!.record;
  wear(g, 'bow', 'weapon', { virtues: ['bank'], make: 0 });
  const a = place(g, 'wall', 182, 0, -Math.PI/4), b = place(g, 'palisade', 172, -86, Math.PI/4);
  const foe = dummy(g, 'zombie', 80, -76);
  run(g, 90, i => ({ ax: C + 250, ay: C, attack: i === 0 }));
  expect(foe.hp).toBeLessThan(foe.max);
  expect(p.player).toMatchObject({ banks: 2, turned: 1 });
  expect(p.posts[station(a)].bank).toEqual({ banks: 1, hits: 0, shards: 0, marks: [] });
  expect(p.posts[station(b)].bank).toMatchObject({ banks: 1, hits: 1, shards: 0 });
  expect(p.posts[station(b)].bank!.marks[0]).toMatchObject({ split: false });
});

test('反射後のチェインで仕留めた相手に直撃の記録を付けない', () => {
  const g = yard(), r = g.horde!.record;
  wear(g, 'bow', 'weapon', { virtues: ['bank', 'relay'], make: 0 });
  const b = place(g, 'wall', 196, 74, Math.PI / 2);
  const a = dummy(g, 'zombie', 152, 83), c = dummy(g, 'zombie', 141, 160);
  run(g, 85, i => ({ ax: C + 235 * Math.cos(0.395), ay: C + 235 * Math.sin(0.395), attack: i === 0 }));
  expect(a.hp).toBeLessThan(a.max);
  expect(c.hp).toBeLessThan(c.max);
  expect(r.posts[station(b)].bank!.hits).toBe(1);
  expect(r.player.turned).toBe(1);
});

test.each(['地形', '帰り'])('最後に向きを変えたのが%sなら、自作の石壁での命中記録を増やさない', kind => {
  const g = yard(), r = g.horde!.record;
  const wall = place(g, 'wall', 180, 0, Math.PI/2);
  const s = g.shoot({ team: 'hero', x: C+163, y: C, vx: 480, vy: 0, r: 4, z: 10,
    hit: { dmg: 10, type: 'pierce', basic: true, far: true }, pierce: 0, ret: kind === '帰り', banks: 2,
    look: 'arrow', home: 0, life: 0.48, chain: 0 });
  hitWall(g, s, { x: C+172, y: C, plane: Math.PI/2, wall });
  if (kind === '地形') hitWall(g, s, { x: C-25, y: C, plane: null });
  else turnShot(g, s);
  const f = dummy(g, 'zombie', 72, 0);
  run(g, 30);
  expect(f.hp).toBeLessThan(f.max);
  expect(r.player.banks).toBe(kind === '地形' ? 2 : 1);
  expect(r.player.turned ?? 0).toBe(kind === '地形' ? 1 : 0);
  expect(r.posts[station(wall)].bank!.hits).toBe(0);
});

test('一列を貫いた時にだけ、二体目からを記録する。連鎖や帰りの矢は別', () => {
  for (const change of ['line', 'chain', 'back']) {
    const g = yard(), raid = g.horde!;
    raid.fire = 1;
    const a = dummy(g, 'zombie', 48, 0), b = dummy(g, 'zombie', 119, 0);
    const back = change === 'back';
    const s = g.shoot({ team: 'hero', x: C + (back ? 172 : 0), y: C, vx: back ? -480 : 480, vy: 0, r: 4, z: 10,
      hit: { dmg: 10, type: 'pierce', basic: true, far: true, supply: { spent: false } },
      drill: true, pierce: 2, ret: false, look: 'arrow', home: 0, life: 0.48, chain: change === 'chain' ? 1 : 0 });
    if (back) turnShot(g, s);
    run(g, 45);
    expect(a.hp).toBeLessThan(a.max); expect(b.hp).toBeLessThan(b.max);
    expect(raid.record.player.filled).toBe(1);
    expect(raid.record.player.through ?? 0).toBe(change === 'line' ? 1 : 0);
  }
});

test.each(['pinned', 'crashes'] as const)('壁へ打ち付けた結果を武器側の記録に残す　%s', key => {
  const g = yard(), pin = key === 'pinned';
  wear(g, pin ? 'bow' : 'sword', 'weapon', { level: 2, virtues: pin ? ['stake'] : [] });
  if (!pin) wear(g, 'gauntlets', 'hands', { virtues: ['wallop'] });
  const f = dummy(g, 'zombie', 42, 0);
  place(g, 'wall', 96, 0, Math.PI / 2);
  hitFoe(g, f, { step: 0, basic: true, dmg: 2, type: pin ? 'pierce' : 'cut', pin, push: pin ? 440 : 274 }, C, C - 10);
  run(g, 35);
  expect(g.horde!.record.player[key]).toBe(1);
  expect(g.horde!.record.hits.ballista).toBeUndefined();
});

test('石壁を動かす前に二面の反射と破片を見通せる。元の壁の撤去は実行まで待つ', () => {
  const g = yard(false);
  wear(g, 'bow', 'weapon', { virtues: ['bank', 'fork'], make: 0 });
  const from = place(g, 'wall', 75, 0, Math.PI/2);
  const post = { kind: 'wall', x: C+182, y: C, rot: -Math.PI/4 } as const;
  place(g, 'palisade', 172, -86, Math.PI/4);
  const stamp = g.zone.navStamp;
  expect(bankPath(g, post)[0].to.x).toBeLessThan(from.x);
  const path = bankPath(g, post, from);
  expect(path.map(s => s.end)).toEqual(['bounce', 'split', 'split', 'bounce', 'tip']);
  const [east, left, right, north, west] = path;
  expect(east.to.x).toBeCloseTo(C + 182 - 7.5 * Math.SQRT2, 2);
  expect(left.to.x).toBeLessThan(east.to.x);
  expect(right.to.x).toBeGreaterThan(east.to.x);
  expect(north.to.y).toBeLessThan(C - 70);
  expect(west.to.x).toBeLessThan(C);
  expect(g.zone.navStamp).toBe(stamp);
  expect(g.zone.nav[g.zone.cellOf(from.x, from.y)]).toBe(WALLED);
  expect(moveStructure(g, from, post.x, post.y, post.rot)).toBe(true);
  expect(bankPath(g, from)).toEqual(path);
  run(g, 90, i => ({ ax: post.x, ay: post.y, attack: i === 0 }));
  const hits = g.takeFx().filter(e => e.k === 'shothit' && e.n);
  expect(hits.map(e => e.n)).toEqual([2, 1]);
  for (const [i, q] of [east,north].entries()) {
    expect(hits[i].x).toBeCloseTo(q.to.x);
    expect(hits[i].y).toBeCloseTo(q.to.y);
  }
});

test('射程の最後の一歩で石壁に触れた時も、実際に続く反射を予告する', () => {
  const g = yard(false);
  wear(g,'bow','weapon',{virtues:['bank'],make:0});
  const tip = bankPath(g,{kind:'wall',x:C+880,y:C,rot:Math.PI/2})[0];
  expect(tip.end).toBe('tip');
  const b = place(g,'wall',tip.to.x + 7.5 - 1 - C,0,Math.PI/2);
  const path = bankPath(g,b);
  expect(path.map(p => p.end)).toEqual(['bounce','tip']);
  run(g, 100, i => ({ ax: b.x, ay: b.y, attack: i === 0 }));
  const hits = g.takeFx().filter(e => e.k === 'shothit' && e.n);
  expect(hits.length).toBe(1);
  expect(hits[0].x).toBeCloseTo(tip.to.x - 1);
  expect(hits[0].x).toBeCloseTo(path[0].to.x);
});

test('門越しの初射は実際の貫通・大矢・バウンドの届いた先と揃う。門で跳ね返らない', () => {
  for (const [weapon, virtues] of [
    ['bow',['stake']], ['bow',['drill']], ['rite',['drill','hound']], ['bow',['bank']], ['rite',['bank']],
  ] as const) {
    const g = yard(false);
    wear(g,weapon,'weapon',{virtues:[...virtues],make:0});
    const gate = { kind:'gate', x:C+83, y:C, rot:Math.PI/2 } as const;
    const path = bankPath(g,gate);
    expect(path.map(p => p.end)).toEqual(['tip']);
    expect(buildingTip(g,gate.kind)).toContain('金の点線');
    place(g,'gate',83,0,gate.rot);
    expect(bankPath(g,gate)).toEqual(path);
    run(g,12,i=>({ax:gate.x,ay:gate.y,attack:i===0}));
    const shot = g.shots[0];
    expect(shot).toBeDefined();
    run(g,72);
    expect(g.shots).toHaveLength(0);
    expect(shot.x).toBeCloseTo(path[0].to.x);
    expect(shot.y).toBeCloseTo(path[0].to.y);
  }
});

test('手持ちの武器を替えれば、杭を置くのに適した場所も変わる', () => {
  const g=yard(false);
  for (const [weapon,trait,word] of [
    ['spear','spit','三突き目'], ['great','batter','両脇'], ['mace','quake','余震'],
    ['sword','reflect','盾反射'], ['bow','tripwire','弦の罠'], ['rite','flame','火炎'],
  ] as const) {
    wear(g,weapon,'weapon',{virtues:[trait]});
    expect(buildingTip(g,trait==='reflect'?'palisade':trait==='flame'?'firepot':'spikes')).toContain(word);
  }
});

test('柵の木口、浅い角度、門、石造りの建物を区別する', () => {
  const g = yard(false);
  const post = { kind: 'palisade', x: C+236, y: C, rot: 0 } as const;
  wear(g, 'rite', 'weapon', { virtues: ['hound'], make: 1 });
  expect(bankPath(g,post)).toEqual([]);
  wear(g, 'rite', 'weapon', { virtues: ['bank','hound'], make: 1 });
  place(g, 'gate', 95, 0, Math.PI/2);
  const edge = bankPath(g,post);
  expect(edge.map(s => s.end)).toEqual(['bounce','tip']);
  expect(edge[0].to.x).toBeCloseTo(C+196, 2);
  expect(edge[1].to.x).toBeLessThan(edge[0].to.x);
  expect(edge[1].to.y).toBeCloseTo(C);
  const shallow = bankPath(g, {...post, rot:Math.PI/24});
  expect(shallow.map(s => s.end)).toEqual(['bounce','tip']);
  expect(shallow[1].to.x).toBeGreaterThan(post.x);
  expect(shallow[1].to.y).toBeGreaterThan(post.y);
  g.zone.nav[g.zone.cellOf(C+60, C)] = SOLID;
  expect(bankPath(g,post)[0].to.x).toBeLessThan(C+60);
});

test.each([
  [-28, Math.PI / 4, false],
  [40, Math.PI * 3 / 8, true],
] as const)('弩の太矢が斜めの壁の端をかすめる時も射程と実弾が一致する　%f', (y, rot, clear) => {
  const g = yard(), b = place(g, 'ballista', 80, 0);
  const target = dummy(g, 'zombie', 322, 0);
  const wall = place(g, 'wall', 176, y, rot);
  const reach = boltLane(g,b,0);
  expect(reach >= target.x-b.x).toBe(clear);
  run(g, 2);
  expect(b.aim?.id).toBe(clear ? target.id : undefined);
  if (!clear) {
    // 巻き上げを終えた直後に壁を戻す。
    g.unpaint(wall); wall.hp = 0;
    b.cd = 0; run(g,31);
    place(g, 'wall', 176, y, rot);
  }
  run(g, 63);
  expect(target.hp < target.max).toBe(clear);
  if (!clear) {
    const splinter = g.takeFx().find(e => e.k === 'shothit' && e.text === 'greatarrow');
    expect(splinter?.x).toBeCloseTo(b.x+reach);
  }
});

test('狙った敵と同じ欄を使う新手が来ても、古い予兆や矢で新手を狙わない',()=>{
  const g=arena();
  const a=foe(g,'skeleton',36),b=foe(g,'crow',90);
  for(let i=0;i<1023;i++) g.nextId();
  const c=foe(g,'wraith',168);
  expect(c.id-b.id).toBe(1024);
  run(g,1);
  expect(g.foeById(b.id)).toBe(b);
  expect(g.foeById(c.id)).toBe(c);
  g.foes=[c,a];
  expect(g.foeById(b.id)).toBeUndefined();
  expect(g.foeById(c.id)).toBe(c);
  expect(g.foeById(a.id)).toBe(a);
  const d=foe(g,'archer',47);
  expect(g.foeById(d.id)).toBe(d);
  expect(g.foeById(undefined)).toBeUndefined();
});

test.each([
  ['ballista', 'field'], ['spikes', 'marsh'], ['firepot', 'high'], ['holylamp', 'city'],
] as const)('%s の部材は設置済みの物と建築前の見本の両方に付き、形も変わる', (k, land) => {
  const g = yard(false), b = place(g, k, 40, 80);
  const old = fixturePose(g, k, b);
  expect(fixturePose(g, k)).toBe(old);
  g.flags['salvage:' + land] = 1;
  const next = fixturePose(g, k, b);
  expect(fixturePose(g, k)).toBe(next);
  const outline = (v: number) => buildModel(k, v).vox.map(n => n ? 1 : 0);
  const before = outline(old), after = outline(next);
  expect(after.some((n, i) => n !== before[i])).toBe(true);
});

test('弩の弦が引き絞られ、巻き上げの完了と同時に太矢が離れる', () => {
  const g = yard();
  dummy(g, 'zombie', 240, 0);
  const b = place(g, 'ballista', 70, 0);
  g.flags['salvage:field'] = 1;
  const look = () => fixturePose(g, 'ballista', b);
  expect(look()).toBe(1);
  run(g, 12);
  expect(look()).toBe(3);
  run(g, 15);
  expect(look()).toBe(5); expect(g.shots.length).toBe(0);
  run(g, 5);
  expect(look()).toBe(7); expect(g.shots.filter(s => s.look === 'greatarrow')).toHaveLength(1);
  run(g, 25);
  expect(look()).toBe(1);
});

test('標的の確認だけで網や投げ腕は動かない。実際に踏ませると網だけが上がる', () => {
  const g = yard();
  const b = place(g, 'spikes', 50, 0), pot = place(g, 'firepot', -110, 0);
  g.flags['salvage:high'] = g.flags['salvage:marsh'] = 1;
  dummy(g, 'zombie', 270, 0);
  run(g, 4);
  const poses = () => [fixturePose(g, 'spikes', b), fixturePose(g, 'firepot', pot)];
  expect(poses()).toEqual([1,1]);
  const cooldown = b.cd;
  b.cd = 0.43; // 建てた直後の待ちと巻き上がった網を混同しない。
  expect(poses()).toEqual([1,1]);
  b.cd = cooldown;
  const f = dummy(g, 'rat', 48, 0);
  run(g, 14);
  expect(poses()).toEqual([2,1]); expect(f.root).toBeGreaterThan(0);
  run(g, 17);
  expect(poses()).toEqual([1,1]);
});

test.each([
  ['sword', 'warden'], ['rite', 'orbit'], ['sword', 'raise'], ['rite', 'knell'], ['bow', 'rain'],
])('一度の指示で守り火が戻るのは一度。%s で使う %s の連撃には補給を続けさせない', (weapon, skill) => {
  const g = yard(), hd = g.horde!;
  g.level = 22;
  wear(g, weapon);
  learn(g, skill);
  const f = dummy(g, 'zombie', skill === 'orbit' ? 54 : 86, 0);
  for (const y of [-8, 8]) g.bodies.push({ id: g.nextId(), x: f.x, y: C + y, kind: 'zombie', t: 1, rank: 0, heading: 0, dir: 0, tint: 0, scale: 1, used: false });
  let hits = 0;
  g.probe = (_, h) => { if (h && !h.quiet) hits++; };
  hd.fire = 0;
  run(g, 335, i => ({ ax: f.x, ay: f.y, skills: i === 0 ? 1 : 0 }));
  expect(hits).toBeGreaterThan(1);
  expect(hd.fire).toBe(10);
  hitFoe(g, f, { basic: true, dmg: 1, type: 'cut' }, C, C);
  expect(hd.fire).toBe(20);
});

test('飛ぶ斬撃を遠くへ当てて弩に狙わせられる。手前と奥の両方を斬っても一振り分', () => {
  for (const close of [true, false]) {
    const g = yard(), hd = g.horde!;
    wear(g, 'sword', 'weapon', { virtues: ['gale'], make: 0 });
    const f = dummy(g, 'zombie', 221, 0);
    const s = close && dummy(g, 'zombie', 39, 0);
    hd.fire = 0;
    g.hero.comboT = 1; g.hero.combo = 2;
    run(g, 85, i => ({ attack: i === 0 }));
    if (s) expect(s.hp).toBeLessThan(s.max);
    expect(f.hp).toBeLessThan(f.max);
    expect(f.spotted).toBeGreaterThan(0);
    expect(hd.fire).toBe(10);
  }
});

test.each(['harpoon', 'hook', 'snatch'])('細工 %s で手前の漁網に引きずり込むと、押し込みと同じ深さまで刺さる', id => {
  const g = yard(), cast = id === 'snatch', hook = id === 'hook';
  wear(g, cast ? 'sword' : hook ? 'great' : 'spear', 'weapon', { virtues: cast ? [] : [id], make: 0 });
  if (cast) { learn(g, 'smite'); wear(g, 'gauntlets', 'hands', { virtues: [id] }); }
  if (hook) { g.hero.combo = 1; g.hero.comboT = 1; }
  const f = dummy(g, 'zombie', cast ? 110 : hook ? 45 : 62, hook ? 51 : 0);
  g.flags['salvage:marsh'] = 1;
  const b = place(g, 'spikes', cast ? 49 : hook ? 45 : 0, hook ? 4 : 0);
  expect(Math.hypot(f.x - b.x, f.y - b.y)).toBeGreaterThan(f.r + 24);
  run(g, 42, i => ({ attack: !cast && !i, ax: C + 110, skills: cast && !i ? 1 : 0 }));
  expect(f.root).toBeGreaterThan(1.7);
  expect(g.horde!.record.posts[station(b)].aided).toBe(1);
  expect(g.takeFx().filter(e => e.k === 'ensnare')).toHaveLength(1);
});

test.each(['rat', 'zombie'])('打ち飛ばした %s が杭の床を通過する瞬間を、攻撃開始の時刻で取りこぼさない', kind => {
  for (let timing = 0; timing < 15; timing++) {
    const g = yard(), f = dummy(g, kind, 100, 0);
    wear(g, 'gauntlets', 'hands', { virtues: ['wallop'] });
    g.flags['salvage:marsh'] = 1;
    const b = place(g, 'spikes', 136, 24);
    run(g, timing + 1);
    hitFoe(g, f, { type: 'blunt', push: 345, basic: true, dmg: 1 }, C, C);
    let contact = false;
    for (let i = 0; i < 19; i++) {
      run(g, 1);
      if (Math.hypot(f.x - b.x, f.y - b.y) <= f.r + 24) {
        expect(f.root, String(timing)).toBeGreaterThan(2);
        contact = true;
        break;
      }
    }
    expect(contact).toBe(true);
  }
});

test('甲殻鎧で沼へ引き込むと、中央の杭が深く刺さり、漁網が絡む', () => {
  const g = yard(), f = dummy(g, 'zombie', 140, 58);
  g.flags['salvage:marsh'] = 1;
  const b = place(g, 'spikes', 140, 0);
  wear(g, 'mail', 'body', { unique: 'broodshell', rank: 3, virtues: [] });
  learn(g, 'mire');
  run(g, 37, i => ({ skills: i === 0 ? 1 : 0, ax: C + 140, ay: C }));
  expect(f.root).toBeLessThanOrEqual(0);
  g.hero.x = C + 140; g.hero.y = C + 70;
  run(g, 26);
  expect(f.root).toBeGreaterThan(1.9);
  expect(g.horde!.record.posts[station(b)]).toMatchObject({ aided: 1, hits: 1 });
});

test('骸の犬は柵や石壁を跳び越えた先で噛む。着地際には沼から持ち帰った網が間に合う', () => {
  for (const kind of ['palisade', 'wall', 'gate'] as const) for (const gear of ['bare', 'net', 'stone']) {
    const g = yard(false), h = g.hero;
    g.store = { wood: 200, iron: 200, stone: 200, dust: 10 };
    const b = build(g, kind, C + 261, C, Math.PI / 2)!;
    expect(b).toBeTruthy();
    if (gear === 'stone') {
      g.relics.walls.push({ kind: 'stone', x: b.x, y: b.y, dir: 0, half: 66, time: 0, life: 3 });
    } else {
      const trap = build(g, 'spikes', C + 218, C, 0);
      expect(trap).toBeTruthy();
      trap!.cd = 0;
      if (gear === 'net') g.flags['salvage:marsh'] = 1;
    }
    h.x = C + 206; h.y = C;
    const f = foe(g, 'dog', 90, 0, { hp: 100 });
    f.horde = true; f.state = 'act'; f.wait = 0; f.tgt = h;
    f.script = FOES.dog.moves[0].run(g, f);
    const hp = h.hp;
    run(g, 48);
    expect(b.hp).toBe(b.max);
    expect(h.hp < hp).toBe(gear === 'bare');
    expect(f.root > 0).toBe(gear === 'net');
    expect(f.x > b.x).toBe(gear === 'stone');
    expect(f.hp < 100).toBe(gear !== 'stone');
  }
});

test('施設は自分をかばわない。角を向けた施設を打っても、真後ろの主人公には抜けない', () => {
  const g = yard(false), h = g.hero;
  const f = foe(g, 'armor', 100);
  f.horde = true; f.state = 'act';
  for (const kind of ['wall', 'palisade', 'gate', 'tower', 'smithy', 'ballista'] as const) {
    let samples = 0;
    for (let i = 0; i < 16; i++) {
      const b = addStruct(g, kind, C - 2.2, C - 2.6, i * Math.PI / 8, 2);
      f.tgt = b;
      for (const distance of [36, 52]) for (const a of [0, 0.5, 1, 1.75, 2, 3.5, 5.25, 6.75]) {
        const dx = Math.cos(a * Math.PI / 4), dy = Math.sin(a * Math.PI / 4);
        f.x = b.x + dx * distance; f.y = b.y + dy * distance;
        h.x = b.x - dx * (distance - 2); h.y = b.y - dy * (distance - 2);
        if (!g.zone.fits(f.x, f.y, 7) || !g.zone.fits(h.x, h.y, 5)) continue;
        const hp = h.hp;
        b.hp = b.max;
        for (const _ of blow(g, f, { wind: 0.45, rec: 0.3, w: 1.6, reach: distance * 2 + 10, type: 'cut' })) { /* 一振り */ }
        expect(b.hp, kind + '/' + i).toBeLessThan(b.max);
        expect(h.hp, kind + '/' + i).toBe(hp);
        samples++;
        g.tells.length = 0;
        g.takeFx();
      }
      scrap(g, b);
    }
    expect(samples, kind).toBeGreaterThan(60);
  }
});

function siegeRush(kind: 'rammer' | 'cart', to: 'hero' | 'lamp') {
  const g = yard(to === 'lamp'), f = foe(g, kind, -151);
  if (g.horde) g.hero.y += 480;
  const target = g.horde ?? g.hero;
  f.state = 'act'; f.horde = !!g.horde; f.tgt = target;
  f.script = FOES[kind].moves.find(m => m.id === (kind === 'cart' ? 'ram' : 'charge'))!.run(g, f);
  return { g, f, target, hp: target.hp };
}

for (const k of ['cart', 'rammer'] as const) {
  test(`${k} の突進は踏み抜いた床を一度ずつ傷め、その奥の人・灯・壁に届く`, () => {
    for (const to of ['hero', 'lamp'] as const) for (const back of ['firepot', 'wall'] as const) {
      const { g, f, target, hp } = siegeRush(k, to);
      const a = place(g, 'spikes', -101, 0), b = place(g, back, -50, 0, Math.PI / 2);
      a.cd = b.cd = 9;
      run(g, 119);
      expect(f.pose).toBe('brake');
      expect(g.tells.some(t => t.foe === f.id)).toBe(false);
      const dmg = 1.3 * FOES[k].dmg * f.dmgK * (k === 'cart' ? 3 : 5);
      for (const floor of [a, b]) expect(floor.max - floor.hp).toBeCloseTo(dmg);
      if (back === 'wall') {
        expect(target.hp).toBe(hp);
        expect(f.x).toBeLessThan(b.x);
      } else {
        expect(target.hp).toBeLessThan(hp);
        if (k === 'rammer') expect(f.x).toBeLessThan(C);
        else expect(f.x).toBeCloseTo(C + 29);
      }
    }
  });

  test(`${k} は漁網で急停止する。守り火の尽きた杭は突進を遮らない`, () => {
    for (const state of ['plain', 'net', 'dry']) {
      const { g, f, hp } = siegeRush(k, 'lamp'), h = g.horde!;
      place(g, 'spikes', -74, 0);
      if (state !== 'plain') g.flags['salvage:marsh'] = 1;
      if (state === 'dry') h.fire = 0;
      run(g, 107);
      expect(g.tells.some(t => t.foe === f.id)).toBe(false);
      expect(f.pose).toBe('brake');
      if (state === 'net') {
        expect(h.hp).toBe(hp);
        expect(f.x).toBeLessThan(C-74);
        expect(f.root).toBeGreaterThan(0);
        expect(f.cds.untied).toBeGreaterThan(3);
      } else {
        expect(h.hp).toBeLessThan(hp);
        expect(f.root).toBeLessThanOrEqual(0);
      }
    }
  });
}

test('荷車は走るほど速くなる。車輪は踏んだ距離だけ回り、予兆の終点は動かない', () => {
  const { g, f } = siegeRush('cart', 'hero'), x = f.x, wheel = f.walk;
  let step = 0, last = x;
  for (let i = 0; i < 36; i++) {
    run(g, i ? 1 : 54);
    expect(f.pose).toBe('run');
    expect(f.x - last).toBeGreaterThan(step);
    expect((f.walk - wheel) * 26).toBeCloseTo(f.x - x);
    const t = g.tells.find(q => q.foe === f.id)!;
    expect(t.x + t.r).toBeCloseTo(x + 180);
    step = f.x - last; last = f.x;
  }
  expect(step).toBeGreaterThan(5);
});

test('盾だけ当てて剣を外しても、両方当てても、反撃は一手', () => {
  for (const turn of [false, true]) {
    const g = yard(), q = g.horde!, h = g.hero;
    wear(g, 'sword', 'weapon', { virtues: ['retort'], make: 0 });
    dummy(g, 'zombie', 33, 0);
    const hits: string[] = [];
    g.probe = (_, hit) => { if (hit) hits.push(hit.type); };
    q.fire = 0; g.buff('retort', 2);
    run(g, 5, i => ({ attack: i === 0 }));
    expect(hits).toEqual(['blunt']);
    expect(q.fire).toBe(10);
    run(g, 16, { ax: h.x + (turn ? -90 : 90) });
    expect(hits).toEqual(turn ? ['blunt'] : ['blunt', 'cut']);
    expect(q.fire).toBe(10);
  }
});

test.each([
  ['sword', 'scissor', 1, -31, 0], ['spear', 'butt', 1, -23, 0], ['spear', 'brace', 0, 62, 0],
  ['spear', 'javelin', 2, 182, 0], ['great', 'rift', 2, 143, 0], ['mace', 'quake', 2, 41, 61],
  ['mace', 'rubble', 2, 144, 38], ['mace', 'gong', 2, -36, 0], ['sword', 'second', 2, 53, 0],
] as const)('%s。%s だけ当てても、直接当ててから返しても守り火は一手分', (weapon, virtue, step, x, y) => {
  for (const close of [false, true]) {
    const g = yard(), q = g.horde!;
    wear(g, weapon, 'weapon', { virtues: [virtue], make: 0 });
    const wait = virtue === 'second' ? 20 : virtue === 'brace' ? 10 : 0;
    const f = dummy(g, 'zombie', x, y + (wait ? 120 : 0));
    if (virtue === 'gong') f.cds.gong = 2;
    const c = close && dummy(g, 'zombie', 34, 0);
    run(g, 1);
    q.fire = 0; g.hero.comboT = 1; g.hero.combo = step;
    const tickets = new Set();
    g.probe = (_, hit) => { if (hit && !hit.quiet) {
      expect(hit.supply?.spent).toBe(true); tickets.add(hit.supply);
    } };
    run(g, 104, t => {
      if (t === wait) f.y = C + y;
      return { attack: !t, ax: C + 155, ay: C };
    });
    if (c) expect(c.hp).toBeLessThan(c.max);
    expect(f.hp).toBeLessThan(f.max);
    expect(tickets.size).toBe(1);
    expect(q.fire).toBe(10);
  }
});

test.each(['bow', 'rite'])('壁で割った %s の破片だけで守り火を戻せる。左右に分かれても一度', weapon => {
  const g = yard(), q = g.horde!;
  wear(g, weapon, 'weapon', { virtues: ['fork'], make: 0 });
  for (let t = -5; t < 6; t++) g.zone.nav[g.zone.cellOf(C + 96, C + 16*t)] = SOLID;
  q.fire = 0;
  // 灯の弱い追尾が働かないよう、壁に当たってから左右の敵がやってくる。
  run(g, 20, t => ({ attack: !t }));
  expect(g.shots).toHaveLength(2);
  expect(g.shots.every(s => s.hit.far)).toBe(true);
  const a = dummy(g, 'zombie', 22, 51), b = dummy(g, 'zombie', 22, -51);
  run(g, 45);
  expect(a.hp).toBeLessThan(a.max); expect(b.hp).toBeLessThan(b.max);
  expect(q.fire).toBe(10);
});

test('二射目が遅れて結ばれた弦も、罠を完成させた三射目の守り火を使う', () => {
  for (const spent of [true, false]) {
    const g = yard(), q = g.horde!;
    wear(g, 'bow', 'weapon', { virtues: ['tripwire'], make: 0 });
    q.fire = 0;
    const first = { spent: !spent }, last = { spent };
    fireWeapon(g, 1, 0, { type: 'pierce', basic: true, dmg: 5, supply: first }, 360, 1, 0);
    run(g, 12);
    fireWeapon(g, 2, Math.PI / 2, { type: 'pierce', basic: true, dmg: 5, supply: last }, 75, 1, 0);
    run(g, 32);
    const wire = g.wires[0];
    expect(wire.supply).toBe(last);
    const f = dummy(g, 'zombie', (wire.x + wire.bx)/2 - C, (wire.y + wire.by)/2 - C);
    run(g, 5);
    expect(f.root).toBeGreaterThan(0);
    expect(q.fire).toBe(spent ? 0 : 10);
    expect(last.spent).toBe(true);
    expect(first.spent).toBe(!spent);
  }
});

test('振る方向を問わず敵を探す投げナイフは、空振りを補給に変えない', () => {
  const g = yard(), q = g.horde!;
  wear(g, 'great', 'weapon', { make: 0 });
  wear(g, 'gauntlets', 'hands', { virtues: ['knives'] });
  const f = dummy(g, 'zombie', -145, 0);
  q.fire = 0; g.hero.comboT = 1; g.hero.combo = 2;
  run(g, 60, t => ({ attack: !t }));
  expect(f.hp).toBeLessThan(f.max);
  expect(q.fire).toBe(0);
});

test('吊られ屍は鍛冶場まで詰めすぎたら下がって縄を振る。背後が塞がっていれば柱に掛ける', () => {
  for (const pin of [false, true]) {
    const g = yard(), b = place(g, 'smithy', 216, 0);
    const f = foe(g, 'hanged', 216, 46);
    f.think = 0; f.horde = true;
    const y = f.y;
    if (pin) {
      // 一歩も退けない壁際を足止めで再現する。手前の建物の裏側にいる生者を巻き込まない。
      f.root = 12;
      g.hero.x = b.x; g.hero.y = b.y - 41;
    }
    const hp = g.hero.hp;
    run(g, 8);
    if (pin) expect(f.y).toBe(y);
    else expect(f.y).toBeGreaterThan(y);
    run(g, 160);
    expect(b.hp).toBeLessThan(b.max);
    expect(g.hero.hp).toBe(hp);
  }
});

test('足元の墓石が縄を遮る位置は、届く側へ回るまで門を標的にしない', () => {
  const g = yard(), b = place(g, 'gate', 216, 0);
  const f = foe(g, 'hanged', 216, 32);
  f.think = 0; f.horde = true;
  const cell = g.zone.cellOf(f.x, f.y - 13);
  expect(g.zone.nav[cell]).not.toBe(WALLED);
  g.zone.nav[cell] = SOLID;
  run(g, 1);
  expect(f.tgt === b).toBe(false);
  expect(f.tgt === g.horde).toBe(true);
  g.zone.nav[cell] = 0;
  f.think = 0;
  run(g, 1);
  expect(f.tgt === b).toBe(true);
});

test('防衛の記録は大群の名前によらず、灯を傷つけた相手への備えを伝える', () => {
  expect(counsel('skeleton')).toContain('杭の床');
  expect(counsel('wraith')).toContain('裁きの光');
  expect(counsel('shrinebearer')).toContain('香炉');
  expect(counsel('headsman')).toContain('弱点');
});

test('死霊に削られた夜。いま使える祈りだけを勧め、聖灯の置き方も残す', () => {
  const g = yard(false);
  g.level = 1;
  expect(counsel('wraith', g)).toContain('裁きの光');
  expect(counsel('wraith', g)).not.toContain('巡りの祈り');
  g.level = 4;
  expect(counsel('wraith', g)).toContain('巡りの祈り');
  expect(counsel('wraith', g)).not.toContain('守り人の影');
  g.level = 17;
  for (const tip of ['聖灯を離して', '守り人の影', '巡りの祈り']) expect(counsel('wraith', g)).toContain(tip);
  expect(counsel('skeleton', g)).toContain('杭の床');
});

test('記録から建築へ入ると最初に選ぶ仕掛けが、辿る相手の通り方に合う', () => {
  const visit = (kind: string) => firstDefense({ kind, damage: 2, path: [], bout: 0 });
  expect(visit('wraith')).toBe('holylamp');
  expect(visit('skeleton')).toBe('spikes');
  expect(visit('crow')).toBe('tower');
  expect(visit('archer')).toBe('gate');
  expect(visit('leech')).toBe('palisade');
});
