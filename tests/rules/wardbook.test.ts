import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { FOES } from '../../src/game/foes';
import { Game } from '../../src/game/game';
import { addStruct, paintStruct } from '../../src/game/base';
import { circle, foeStrike, hitFoe, kill } from '../../src/game/combat';
import { startHorde, updateHorde } from '../../src/game/hordes';
import { shieldPoint } from '../../src/game/shot-path';
import { fieldNote } from '../../src/ui/wardbook';
import { afterBank, banked, placement, station } from '../../src/game/kindling';
import { canSave, loadGame, saveGame } from '../../src/game/save';

const plan = { day: 1, kind: 'herd', roads: [0, 1], lead: null, big: false };

test('向きの悪い弩も記録する。一本の矢が抜いた数と、作動した回数を分ける', () => {
  const g = arena();
  const C = 2048;
  g.homeZone = g.zone;
  g.zone.marks.set('lamp', { x: C, y: C });
  const front = addStruct(g, 'ballista', C + 90, C, 0, 2);
  const back = addStruct(g, 'ballista', C - 60, C, Math.PI, 2);
  front.cd = back.cd = 0;
  g.plan = plan; g.horde = startHorde(g, plan);
  g.horde.spawnT = 60;
  for (const x of [166, 200, 239, 287, 318]) foe(g, 'zombie', x, 0, { still: true, hp: 9999 }).horde = true;
  run(g, 67);
  const r = g.horde.record;
  expect(r.fired).toEqual({ ballista: 1 });
  expect(r.hits).toEqual({ ballista: 4 });
  expect(r.posts[station(front)]).toEqual({ fired: 1, hits: 4 });
  expect(r.posts[station(back)]).toEqual({ fired: 0, hits: 0 });
  back.rot = 0;
  expect(r.posts[station(back)]).toBeUndefined();
});

test('守り火が尽きた時間に、寄せの合間を入れない。補給した一撃も施設の働きに入れない', () => {
  const g = arena(), f = foe(g, 'skeleton', 20);
  g.zone.marks.set('lamp', { x: 2048, y: 2048 }); f.horde = true;
  g.horde = startHorde(g, plan);
  g.horde.fire = 0; g.horde.lull = 3;
  updateHorde(g, 2);
  expect(g.horde.record.dry).toBe(0);
  g.horde.lull = 0;
  updateHorde(g, 0.25);
  hitFoe(g, f, { basic: true, type: 'cut', dmg: 1 }, g.hero.x, g.hero.y);
  updateHorde(g, 0.25);
  expect(g.horde.record.dry).toBe(0.25);
  expect(g.horde.record.player.filled).toBe(1);
  expect(g.horde.record.hits).toEqual({});
});

test('灯に当たった分だけ記録する。倒れた回数と敗因は残り、次の夜とは混ざらない', () => {
  const g = new Game({ seed: 5 }); g.enter('home'); g.plan = plan; g.beginHorde();
  const h = g.horde!, f = foe(g, 'crow', 120), a = foe(g, 'archer', -180);
  expect(canSave(g)).toBe(false); expect(g.lastDefense).toBeNull();
  h.record.player.through = 5;
  f.horde = a.horde = true; f.dmgK = a.dmgK = 1;
  g.hero.dead = 1; g.revive();
  const target = circle(h.x, h.y, 4);
  foeStrike(g, f, circle(h.x - 128, h.y, 4), 80, 'cut', { spare: true });
  foeStrike(g, f, target, 90, 'cut', { spare: true });
  foeStrike(g, f, target, 30, 'cut', { spare: true });
  const left = h.hp;
  foeStrike(g, a, target, 9999, 'pierce', { spare: true });
  expect(h.hp).toBe(0);
  g.hurtLamp(40, f);
  expect(h.hp).toBe(0);
  updateHorde(g, 1 / 60);
  expect(g.lastDefense).toMatchObject({ hp: 0, won: false, deaths: 1, damage: { crow: 120, archer: left } });
  expect(canSave(g)).toBe(true);
  const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(q.lastDefense).toEqual(g.lastDefense);
  q.day++; q.plan = { ...plan, day: q.day, kind: 'dogs' }; q.beginHorde();
  expect(q.horde!.record.damage).toEqual({});
  expect(q.lastDefense!.player.through).toBe(5);
  expect(q.horde!.record.player.through).toBeUndefined();
  q.endHorde(true);
  expect(q.lastDefense).toMatchObject({ day: q.day, won: true, deaths: 0, damage: {} });
});

test('石壁の命中跡は近所を一つにまとめて四つ。向きと日を区別して記録を引き継ぐ', () => {
  const g = new Game({ seed: 5 });
  g.enter('home');
  const h = g.zone.mark('lamp'), b = addStruct(g, 'wall', h.x - 85, h.y, -Math.PI/8, 2);
  g.plan = plan; g.beginHorde();
  const key = banked(g, b)!;
  for (let i = 0; i < 6; i++) afterBank(g, key, h.x + 26*i, h.y, false);
  afterBank(g, key, h.x + 82.2, h.y + 0.6, true);
  expect(placement(g, b)!.bank).toEqual({ banks: 1, hits: 6, shards: 1, marks: [
    ...[2, 4, 5].map(i => ({x: h.x + 26*i, y: h.y, split: false})),
    {x: h.x+82, y: h.y+1, split: true},
  ] });
  g.endHorde(true);
  const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  const wall = q.structs.find(p => p.id === b.id)!;
  expect(fieldNote(q, wall)).toContain('1日目');
  expect(placement(q, wall)).toEqual(placement(g, b));
  wall.rot += Math.PI;
  expect(station(wall)).toBe(key);
  wall.rot += Math.PI/8;
  expect(fieldNote(q, wall)).toBe('');
  wall.rot -= Math.PI/8;
  q.day++; q.plan = { ...plan, day: q.day }; q.beginHorde();
  q.horde!.lull = 3;
  expect(banked(q, wall)).toBeUndefined();
  afterBank(q, key, 2000, 2000, false);
  expect(fieldNote(q, wall)).toContain('今夜の累計');
  expect(placement(q, wall)!.bank).toBeUndefined();
  expect(q.lastDefense!.posts[key].bank!.hits).toBe(6);
});

test('壁のない射線で太矢を当てても縫い止めには数えない。未改修の記録と区別して残す', () => {
  const g = new Game({ seed: 5 });
  g.enter('home');
  const h = g.zone.mark('lamp'), b = addStruct(g, 'ballista', h.x - 65, h.y, Math.PI, 2);
  const lamp = addStruct(g, 'holylamp', h.x + 180, h.y - 120, 0, 1);
  g.flags['salvage:field'] = 1;
  g.plan = plan; g.beginHorde();
  const f = foe(g, 'zombie', -167, 0, { still: true, hp: 1e6 });
  f.horde = true; f.x = h.x - 167; f.y = h.y;
  for (let d = 167; d <= 215; d++) expect(g.zone.blocksShot(h.x - d, h.y)).toBe(false);
  hitFoe(g, f, { dmg: 2, type: 'pierce', facility: 'ballista', station: station(b), pin: true, hazard: true, push: 300 }, b.x, b.y);
  b.cd = 3;
  run(g, 44);
  expect(f.x).toBeLessThan(h.x - 191);
  expect(f.root).toBe(0);
  g.endHorde(true);
  const q = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  const posts = q.lastDefense!.posts;
  expect(posts[station(b)]).toEqual({ fired: 0, hits: 1, aided: 0 });
  expect(posts[station(lamp)].aided).toBeUndefined();
});

test('灯に通った矢の足取りは射手が押されても射った位置で止まる。足を運ばない時間で古い跡を消さない', () => {
  const g = arena(), x = g.hero.x, y = g.hero.y;
  g.zone.marks.set('lamp', { x, y });
  g.plan = plan; const h = g.horde = startHorde(g, plan);
  const f = foe(g, 'archer', 352);
  f.horde = true; f.dmgK = 1; f.state = 'chase'; f.delays.recover = 60;
  h.approaches.watch([f]);
  f.x -= 32;
  for (let i = 0; i < 65; i++) h.approaches.watch([f]);
  f.x -= 14;
  g.foeShot(f, Math.PI, 600, 22, 'pierce', 'foearrow');
  const release = f.x;
  f.x -= 18; f.y += 87;
  h.approaches.watch([f]);
  g.hero.y -= 110;
  h.spawnT = 10;
  run(g, 32);
  expect(h.approaches.traces()).toMatchObject([{ kind: 'archer', damage: 22, bout: 0, shot: true,
    path: [{ x: x + 352, y }, { x: x + 320, y }, { x: release, y }] }]);
  g.hurtLamp(15, f);
  const q = h.approaches.traces()[0];
  expect(q.path[q.path.length - 1]).toEqual({ x: release, y });
  expect(q.damage).toBe(37);
  expect(q.arrow?.from).toEqual({x:release,y});
  expect(q.arrow!.to.x - x).toBeGreaterThan(20);
  expect(q.arrow!.to.x - x).toBeLessThanOrEqual(31);
  expect(q.arrow!.to.y).toBeCloseTo(y);
});

test('前夜の矢は実際の着弾点まで。施設の移設予告では元の位置を除き、取り消せば元通り', () => {
  const g = arena(), {x,y} = g.hero;
  g.homeZone = g.zone;
  const line = {from:{x:x+223,y:y-18}, to:{x:x+28,y:y-18}};
  const shape = {kind:'gate' as const, x:x+101, y:y+20, rot:Math.PI/2, ok:true};
  expect(shieldPoint(g,line,shape)?.x).toBeCloseTo(x+108.5,2);
  expect(shieldPoint(g,line,{...shape,ok:false})).toBeUndefined();
  expect(shieldPoint(g,line,{...shape,rot:0})).toBeUndefined();
  expect(shieldPoint(g,line,{...shape,x:x+14})).toBeUndefined();
  expect(shieldPoint(g,line,{...shape,kind:'spikes',y:y-18})).toBeUndefined();
  expect(shieldPoint(g,line,{...shape,kind:'tower',y:y-18})).toBeDefined();
  for (const kind of ['gate','tower'] as const) {
    const moving = addStruct(g,kind,x+80,y-18,Math.PI/2,2);
    const stamp = g.zone.navStamp, at = shieldPoint(g,line);
    expect(at).toBeDefined();
    expect(shieldPoint(g,line,{...shape,kind,moving,y:y+84})).toBeUndefined();
    expect(shieldPoint(g,line)).toEqual(at); expect(g.zone.navStamp).toBe(stamp);
    paintStruct(g,moving,false); g.structs.pop();
  }
});

test('灯をかすめた一射はセーブ後も射手の座標と着弾点を残す', () => {
  const g = new Game({ seed: 5 }); g.enter('home'); g.plan = plan; g.beginHorde();
  const raid = g.horde!, {x,y} = raid;
  raid.spawnT=60;
  const f = foe(g,'archer',190,0,{still:true});
  f.horde = true; f.dmgK = 1; f.x = x+140; f.y = y+18;
  g.hero.y = y+135;
  g.foeShot(f,Math.PI,340,22,'pierce','foearrow');
  run(g,30);
  g.endHorde(false);
  const arrow = g.lastDefense!.traces![0].arrow!;
  expect(arrow.from).toEqual({x:x+140,y:y+18});
  expect(arrow.to.y).toBeCloseTo(y+18);
  const re = loadGame(saveGame(g))!;
  expect(re.lastDefense!.traces![0].arrow).toEqual(arrow);
});

test.each([['kite', 'scree'], ['bloated', 'spew']])('%s が放った後、灯に届く前に押されても、放った場所と高度で道が終わる', (kind, move) => {
  const g = arena(), x = g.hero.x, y = g.hero.y;
  g.zone.marks.set('lamp', { x, y });
  g.plan = plan; const h = g.horde = startHorde(g, plan);
  const f = foe(g, kind, 134);
  g.hero.y += 310;
  f.state = 'act'; f.tgt = h; f.horde = true; f.dmgK = 1;
  f.z = kind === 'kite' ? 24 : 0;
  h.approaches.watch([f]);
  f.x -= 18;
  const script = FOES[kind].moves.find(q => q.id === move)!.run(g, f);
  script.next(); script.next();
  expect(g.lobs).toHaveLength(1);
  f.x += 65; f.y -= 44; f.z = 0;
  h.approaches.watch([f]);
  run(g, 31);
  const q = h.approaches.traces()[0];
  expect(q.path.map(p => [p.x, p.y, !!p.air])).toEqual([134,116].map(dx => [x + dx, y, kind === 'kite']));
  expect(q.shot).toBe(true);
});

test('個々の傷は浅くても、一晩でいちばん灯を削った群れの道から辿れる', () => {
  const g = new Game({ seed: 501 }); g.enter('home'); g.plan = plan; g.beginHorde();
  const h = g.horde!;
  for (const [i, kind] of ['dog', 'dog', 'crow', 'archer', 'rat', 'skeleton', 'skeleton', 'skeleton'].entries()) {
    const f = foe(g, kind, 206);
    f.horde = true; f.state = 'chase'; f.x = h.x + (i === 1 ? -128 : 128); f.y = h.y;
    h.bout = i < 3 ? 0 : 1;
    h.approaches.watch([f]);
    g.hurtLamp([16, 15, 26, 21, 20, 12, 11, 13][i], f);
  }
  expect(h.approaches.traces(0).map(q => q.damage)).toEqual([16, 26, 15]);
  expect(h.approaches.traces(1).map(q => q.kind)).toEqual(['skeleton', 'archer', 'rat']);
  g.endHorde(false);
  const r = loadGame(saveGame(g))!.lastDefense!;
  expect(r.damage.skeleton).toBe(36);
  expect(r.traces.map(q => q.kind)).toEqual(['skeleton', 'dog', 'crow', 'archer']);
  expect(r.traces[0]).toMatchObject({ bout: 1, damage: 13 });
});

test('静まった寄せだけを辿る。夜明けには同じ方角の同種を代表一体に絞り、上位四体までの道を残す', () => {
  const g = new Game({ seed: 505 }); g.enter('home'); g.plan = plan; g.beginHorde();
  const h = g.horde!;
  for (const [i, kind] of ['dog','dog','rat','archer','pavise','crow','leech'].entries()) {
    const f = foe(g,kind,208);
    f.horde = true; f.state = 'chase'; f.x = h.x+214; f.y = h.y+12;
    h.bout = i < 2 ? 0 : 1;
    for (let j = 0; j < 70; j++) {
      f.x = h.x + 310 - j % 11 * 17; f.z = j === 68 ? 7 : 0;
      h.approaches.watch([f]);
    }
    g.hurtLamp(21-i,f);
  }
  expect(h.approaches.traces(1).map(p=>p.kind)).toEqual(['rat','archer','pavise','crow']);
  g.endHorde(false);
  const traces = loadGame(saveGame(g))!.lastDefense!.traces;
  expect(traces.map(p=>p.kind)).toEqual(['dog','rat','archer','pavise']);
  expect(traces[0].damage).toBe(21);
  expect(traces[0].path.length).toBeLessThanOrEqual(49);
  expect(traces[0].path.some(p => p.air)).toBe(true);
});

function lastAttack(kind: 'archer' | 'kite' | 'bloated', stage: 'lull' | 'end', spew = false) {
  const g = arena(), {x, y} = g.hero;
  g.homeZone = g.zone;
  g.zone.marks.set('lamp', { x, y });
  g.plan = plan;
  const h = g.horde = startHorde(g, plan);
  h.hp = 200; h.spawnT = 60; h.left = [];
  if (stage === 'end') h.bout = h.bouts.length - 1;
  const f = foe(g, kind, kind === 'bloated' && !spew ? 37 : 133);
  g.hero.y += 420;
  f.state = 'act'; f.horde = true; f.dmgK = 1; f.tgt = h;
  if (kind === 'archer') g.foeShot(f, Math.PI, 344, 18, 'pierce', 'foearrow');
  else if (kind === 'kite' || spew) {
    const s = FOES[kind].moves.find(q => q.id === (spew ? 'spew' : 'scree'))!.run(g,f);
    s.next(); s.next();
  }
  kill(g, f, { type: 'blunt', dmg: 1, hazard: true }, 0);
  return { g, h, x, y };
}

for (const [kind, damage, spew] of [
  ['archer', 18, false], ['kite', 16, false], ['bloated', 21, false], ['bloated', 12, true],
] as const) {
  test(`最後の ${kind} が倒れても ${damage} の一撃は合間の修理と最後の報酬より前に数える`, () => {
    for (const stage of ['end','lull'] as const) {
      const { g, h } = lastAttack(kind, stage, spew);
      run(g, 9);
      expect(g.horde).toBe(h);
      expect(h.lull).toBe(0);
      expect(h.hp).toBe(200);
      run(g, 49);
      expect(h.record.damage[kind]).toBe(damage);
      if (stage === 'end') {
        expect(g.lastDefense).toMatchObject({ won: true, hp: 200 - damage });
        expect(g.lastDefense!.traces?.[0].kind).toBe(kind);
      } else {
        expect(h.lull).toBeGreaterThan(29);
        expect(h.hp).toBeCloseTo(200 - damage + h.max * 0.15);
        expect(h.record.traces?.[0].kind).toBe(kind);
      }
    }
    const { g, h } = lastAttack(kind, 'end', spew);
    h.hp = 7;
    run(g, 65);
    expect(g.lastDefense).toMatchObject({ won: false, hp: 0, damage: { [kind]: 7 } });
    expect(g.tally.hordes).toBe(0);
  });
}

test('最後の矢を体で止められる。外れた矢は飛び去ると決着する', () => {
  for (const stepIn of [true, false]) {
    const { g, h, x, y } = lastAttack('archer', 'end');
    // 退けた直後のレベル上昇で、受けた傷が同じコマに治らない段階を使う。
    g.level = 28;
    g.refresh();
    if (stepIn) Object.assign(g.hero, { x: x + 68, y, hp: g.stats.hp, ghost: 0 });
    else g.shots[0].vx *= -1;
    const hp = g.hero.hp;
    run(g, 22);
    if (stepIn) {
      expect(g.hero.hp).toBeLessThan(hp);
      expect(g.tally.hurt).toBeCloseTo(hp - g.hero.hp);
      expect(g.takeFx().filter(q => q.k === 'hurt')).toHaveLength(1);
      expect(g.lastDefense).toMatchObject({ won: true, hp: 200 });
    } else {
      expect(g.horde).toBe(h);
      run(g, 60);
      expect(g.lastDefense).toMatchObject({ won: true, hp: 200 });
    }
    expect(h.record.damage.archer).toBeUndefined();
    expect(g.shots.some(s => s.team === 'foe')).toBe(false);
  }
});

test('最後の矢は正面から盾で反射できる。反射した時点で灯には届かず、矢を残したまま勝てる', () => {
  const { g, h, x, y } = lastAttack('archer', 'end');
  wear(g, 'sword', 'weapon', { rank: 1, virtues: ['reflect'] });
  Object.assign(g.hero, { x: x + 68, y, ghost: 0, aim: 0, heading: 0 });
  run(g, 10);
  expect(g.lastDefense).toMatchObject({ won: true, hp: 200 });
  expect(g.tally.hurt).toBe(0);
  expect(h.record.damage.archer).toBeUndefined();
  expect(g.lastDefense!.player.reflected).toBe(1);
  expect(g.lastDefense!.player.fronts ?? 0).toBe(0);
  expect(g.shots[0]).toMatchObject({ team: 'hero', look: 'foearrow' });
  expect(g.shots[0].vx).toBeGreaterThan(0);
});

function remnants(n: number, last: number) {
  const g = new Game({ seed: 42 });
  g.enter('home');
  g.plan = { ...plan };
  g.beginHorde();
  const q = g.horde!;
  q.left = []; q.last = last; q.wave = 3; q.led = true;
  g.foes = [];
  for (let i = 0; i < n; i++) {
    const f = foe(g, 'zombie', 175 + (i % 6) * 21, 10 + 22 * Math.floor(i / 6), { still: true });
    f.horde = true;
  }
  g.takeFx();
  return { g, q };
}

test('灯は最後の三体を焼き、取り残された一体を探させない。次の寄せは改めて鐘を待つ', () => {
  const { g, q } = remnants(3, 99.99);
  const outside = foe(g, 'zombie', -156, 21, { still: true });
  run(g, 1);
  expect(g.foes.filter(f => f.burnT > 0)).toHaveLength(3);
  expect(outside.burnT).toBe(0);
  expect(g.takeFx().some(f => f.k === 'lastcall')).toBe(false);
  run(g, 1110);
  expect(q.hp).toBe(q.max);
  expect(q.record.vigil).toBeUndefined();
  expect(q.lull).toBeGreaterThan(0);
  q.lull = 0.01;
  run(g, 1);
  expect(q.bout).toBe(1);
  expect(q.last).toBe(0);
  expect(q.flareAt).toBeUndefined();
  expect(q.tollAt).toBeUndefined();
});

test('最後の波から75秒で一度知らせる。壁の外の大勢を一人も減らさず待てば灯が尽きる', () => {
  const { g, q } = remnants(36, 74.99);
  run(g, 1480);
  expect(g.takeFx().filter(e => e.k === 'lastcall')).toHaveLength(1);
  expect(q.hp).toBe(q.max);
  expect(q.last).toBeLessThan(100);
  expect(g.foes.some(f => f.burnT > 0)).toBe(false);
  run(g, 24);
  expect(g.takeFx().filter(e => e.k === 'lastfire')).toHaveLength(1);
  expect(q.hp / q.max).toBeCloseTo(0.88);
  expect(g.foes.filter(f => f.burnT > 0)).toHaveLength(36);
  run(g, 800);
  expect(g.horde).toBeNull();
  expect(g.tally.hordes).toBe(0);
  expect(g.lastDefense).toMatchObject({ won: false, hp: 0, damage: {}, deaths: 0 });
  expect(g.lastDefense!.vigil).toBeCloseTo(q.max);
  expect(loadGame(saveGame(g))!.lastDefense).toEqual(g.lastDefense);
});

test('残りが減ると支払う分も減り、三体にすれば以後の負担はない。空の守り火にも独立', () => {
  const { g, q } = remnants(18, 75);
  run(g, 1);
  expect(q.tollAt).toBe(100);
  q.last = 99.99;
  q.fire = 0;
  run(g, 1);
  const first = q.record.vigil!;
  expect(first).toBeGreaterThan(0);
  expect(q.fire).toBe(0);
  g.foes.length = 7;
  run(g, 96);
  const second = q.record.vigil! - first;
  expect(second).toBeGreaterThan(0);
  expect(second).toBeLessThan(first / 2);
  const spent = q.record.vigil;
  g.foes.length = 3;
  run(g, 200);
  expect(q.record.vigil).toBe(spent);
  expect(q.hp).toBeCloseTo(q.max - spent!);
  expect(q.record.damage).toEqual({});
});

test('鐘が鳴ってから残兵を減らせば無傷で済む。持続中の強い炎を消さない', () => {
  const { g, q } = remnants(10, 75);
  run(g, 1);
  expect(g.takeFx().find(e => e.k === 'lastcall')).toBeDefined();
  g.foes.length = 3;
  const first = g.foes[0];
  first.burn = first.max * 0.15; first.burnT = 5;
  q.last = 99.99;
  run(g, 12);
  expect(first.burn).toBeCloseTo(first.max * 0.15);
  expect(q.hp).toBe(q.max);
  expect(q.record.vigil).toBeUndefined();
});

test.each([99.9, 101])('最後の波から %s 秒、死者が三体から増えるときも鐘から五秒は灯を使わない', last => {
  const { g, q } = remnants(3, last);
  run(g, 1);
  expect(q.tollAt).toBeUndefined();
  const fourth = g.rise('hand', g.hero.x + 145, g.hero.y, 10, g.foes[0], true);
  fourth.speed = 0;
  run(g, 1);
  const due = q.tollAt!;
  expect(due).toBeCloseTo(q.last + 5);
  expect(g.takeFx().filter(e => e.k === 'lastcall')).toHaveLength(1);
  fourth.horde = false;
  run(g, 8);
  fourth.horde = true;
  run(g, 291);
  expect(q.last).toBeLessThan(due);
  expect(q.tollAt).toBe(due);
  expect(g.takeFx().some(e => e.k === 'lastcall')).toBe(false);
  expect(q.hp).toBe(q.max);
  expect(q.record.vigil).toBeUndefined();
  run(g, 2);
  expect(q.hp).toBeLessThan(q.max);
  expect(g.takeFx().filter(e => e.k === 'lastfire')).toHaveLength(1);
});
