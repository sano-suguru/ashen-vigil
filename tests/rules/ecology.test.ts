import { expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Foe } from '../../src/game/types';
import { FOES } from '../../src/game/foes';
import { circle, hitFoe, inShape, kill, stagger, strike } from '../../src/game/combat';
import { prize } from '../../src/game/death';
import { GIANTS, foothold, joint, standingRoom, tread } from '../../src/game/giants';
import { otherPassages, returned } from '../../src/game/roam';
import { regionOf, spoils, TROPHY } from '../../src/game/rewards';
import { compatible, VIRTUES, virtuesFor } from '../../src/game/properties';
import { B_FOREST, B_SWAMP } from '../../src/world/terrain';
import { GATED, SOLID, WALLED, WATERY } from '../../src/world/zone';
import { loadGame, saveGame } from '../../src/game/save';
import { arena, foe, run } from '../helpers/game';

test('群れは敵の種類ごとに同じ体格と行動を読み、足止めや技の待ち時間だけは一体ずつ持つ', () => {
  const g = arena();
  for (const [kind, def] of Object.entries(FOES)) {
    const a = foe(g, kind, 45), b = foe(g, kind, -45);
    expect(a.def, kind).toBe(def);
    expect(a.giant, kind).toBe(GIANTS[kind]);
    expect(b.def, kind).toBe(a.def);
    a.delays.set('blow', 1);
    a.cds.toss = 0.2; a.root = 1;
    expect(b.delays.get('blow')).toBeUndefined();
    expect(b.cds.toss).toBeUndefined();
    expect(b.root).toBe(0);
  }
});

test('沼から森へ渡った屍者は再起して倒れても沼で着ていた姿を保つ', () => {
  const g = arena(), z = g.zone;
  z.terrain.biome.fill(B_FOREST);
  z.terrain.biome[z.cellOf(g.hero.x + 68, g.hero.y)] = B_SWAMP;
  const f = foe(g, 'zombie', 68); f.traits.push('unquiet');
  expect(f.burial).toBe(B_SWAMP);
  f.x += 36;
  expect(z.terrain.biomeAt(f.x, f.y)).toBe(B_FOREST);
  kill(g, f, { dmg: 100, type: 'cut' }, 0);
  run(g, 102);
  const q = g.foes.find(t => t.cds.risen)!;
  expect(q.burial).toBe(B_SWAMP);
  expect(q.tint).toBe(f.tint);
  kill(g, q, { dmg: 100, type: 'cut' }, 0);
  expect(g.bodies.find(b => b.id === q.id)?.burial).toBe(B_SWAMP);
});

function begin(g: Game, f: Foe, move: string): void {
  f.state = 'act'; f.tgt = g.hero; f.wait = 0;
  f.script = FOES[f.kind].moves.find(q => q.id === move)!.run(g, f);
}

test('刈り手の柄の下では無傷、刃の通る所でだけ斬られる。予兆にも同じ穴がある', () => {
  const g = arena(), f = foe(g, 'harrow', 21);
  for (const d of [21, 73, 132]) {
    f.x = g.hero.x + d;
    begin(g, f, 'harvest'); run(g, 3);
    const t = g.tells.find(q => q.foe === f.id)!;
    expect([t.shape, t.r, t.w]).toEqual(['ring', 106, 41]);
    const hp = g.hero.hp;
    run(g, 66);
    expect(g.hero.hp < hp).toBe(d === 73);
    expect(f.cds.expose).toBeGreaterThan(0);
    g.hero.vx = g.hero.vy = 0;
  }
});

test('四体の巨体は狙った関節にだけ継ぎ目の打撃が通る。体勢が崩れた直後には続けて崩せない', () => {
  const g = arena(), strikeHit = { dmg: 10, poise: 5, type: 'blunt' as const, crit: -2 };
  for (const id in GIANTS) {
    const f = foe(g, id, 32); f.heading = Math.PI;
    run(g, 1);
    const p = joint(f);
    const before = f.hp;
    const at = circle(p.x, p.y, 4);
    expect(strike(g, at, strikeHit)).toContain(f);
    const regular = before - f.hp;
    const effects = g.takeFx();
    expect(effects.some(e => e.k === 'joint')).toBe(true);
    expect(effects.find(e => e.k === 'hit' && e.id === f.id)).toMatchObject({ x: p.x, y: p.y, z: p.z });
    f.cds.expose = 1; const middle = f.hp;
    strike(g, at, strikeHit);
    expect(middle - f.hp).toBeGreaterThan(regular);
    expect(g.takeFx().find(e => e.k === 'hit' && e.id === f.id)?.z).toBeCloseTo(joint(f).z);
    f.cds.clink = 0;
    strike(g, circle(f.x * 2 - p.x, f.y * 2 - p.y, 5), strikeHit);
    expect(g.takeFx().some(e => e.k === 'joint')).toBe(false);
    stagger(g, f);
    const hold = f.poise;
    hitFoe(g, f, { ...strikeHit, poise: 999 }, g.hero.x, g.hero.y);
    expect(f.poise).toBe(hold);
    g.foes = [];
  }
});

test('二つの群れが狭い場所で重なった時も、壁を越さずに各自の立ち位置を取る', () => {
  const g = arena(), z = g.zone;
  const x = g.hero.x + 200, y = g.hero.y;
  for (let i = -72; i <= 72; i += 8) {
    z.nav[z.cellOf(x+8, y+i)] = SOLID;
    z.nav[z.cellOf(x-40, y+i)] = WATERY;
  }
  z.packs.push({ x:x+2, y, r:44, foes:['armor'] }, { x:x+2, y, r:44, foes:['beetle'] });
  const a = g.spawnPack(0)[0], b = g.spawnPack(1)[0];
  expect(Math.hypot(a.x-b.x, a.y-b.y)).toBeGreaterThan(a.r+b.r);
  for (const f of [a,b]) {
    expect(z.fits(f.x,f.y,7)).toBe(true);
    expect(f.x).toBeLessThan(x+8);
    expect(f.x).toBeGreaterThan(x-32);
    expect([f.homeX,f.homeY]).toEqual([f.x,f.y]);
  }
});

test('巨体は足を斜めにかすめる柱も、両足の間の杭や閉じた門も踏まない', () => {
  const {zone:z, hero:h} = arena();
  const k = z.cellOf(h.x, h.y);
  for (const [id, spec] of Object.entries(GIANTS)) {
    for (const solid of [SOLID,GATED,WATERY]) {
      z.nav[k] = solid;
      const crosses = id === 'keel' && solid === WATERY;
      for (const sx of [-1,1]) for (const sy of [-1,1]) {
        const x = h.x + (sx>0 ? 8 : 0), y = h.y + (sy>0 ? 8 : 0);
        const at = (r:number) => foothold(z,id,x+sx*r*Math.SQRT1_2,y+sy*r*Math.SQRT1_2);
        expect(at(0.5),id).toBe(crosses);
        expect(at(spec.width-0.1),id).toBe(crosses);
        expect(at(spec.width+0.1),id).toBe(true);
      }
    }
  }
});

test('巨体は一人幅の路地と壁をすり抜けない。難破船の脚は水を渡れる', () => {
  const g = arena(), z = g.zone, h = g.hero;
  for (let i = -220; i < 220; i += 4) z.nav[z.cellOf(h.x + 48, h.y + i)] = SOLID;
  for (const id in GIANTS) {
    const f = foe(g, id, 0);
    expect(standingRoom(z, id, f.x, f.y)).toBeTruthy();
    expect(foothold(z, id, f.x + 38, f.y)).toBe(false);
    for (let i = 0; i < 130; i++) tread(g, f, 1, 0);
    expect(f.x).toBeLessThan(h.x + 39);
    expect(foothold(z, id, f.x, f.y)).toBe(true);
  }
  z.nav.fill(WATERY);
  expect(foothold(z, 'keel', h.x, h.y)).toBe(true);
  expect(foothold(z, 'kiln', h.x, h.y)).toBe(false);
  z.nav[z.cellOf(h.x, h.y)] = SOLID;
  expect(foothold(z, 'keel', h.x, h.y)).toBe(false);
});

test('熔鉱炉は左右の拳の間を空け、砕けた地面が二か所だけ燃える', () => {
  const g = arena(), f = foe(g, 'kiln', 86);
  begin(g, f, 'hammer'); const hp = g.hero.hp; run(g, 111);
  expect(g.hero.hp).toBe(hp);
  expect(g.patches.filter(p => p.kind === 'fire')).toHaveLength(2);
  expect(f.cds.expose).toBeGreaterThan(0);
});

test('聖遺物を負う囚人は香炉を二つの異なる位置に通す。復路を崩しても予兆が残らない', () => {
  const g = arena(), f = foe(g, 'shrinebearer', 79);
  begin(g, f, 'swinging'); run(g, 5);
  const a = g.tells[0]; run(g, 65);
  const b = g.tells.find(q => q.omen === 'ember')!;
  expect(Math.abs(b.x - a.x)).toBeCloseTo(75, 0);
  expect(Math.cos(a.dir - b.dir)).toBeCloseTo(-1);
  stagger(g, f);
  expect(g.tells.some(q => q.foe === f.id)).toBe(false);
  run(g, 60);
  expect(g.takeFx().filter(e => e.k === 'censer')).toHaveLength(1);
});

test('難破船は二本の綱に続けて船首で噛む。網の外へ出れば罠を避けられる', () => {
  const g = arena(), f = foe(g, 'keel', 138);
  begin(g, f, 'net'); const hp = g.hero.hp; run(g, 9);
  expect(g.tells.filter(t => t.omen === 'rope')).toHaveLength(2);
  run(g, 62);
  expect(g.tells.some(t => t.omen === 'water')).toBe(true);
  run(g, 44);
  expect(g.hero.hp).toBe(hp);
  expect(f.cds.expose).toBeGreaterThan(0);
});

test('墓鼠は骸を消費して同じ群れを養い、違う群れは養わない', () => {
  const g = arena(), f = foe(g, 'rat', 60), mate = foe(g, 'rat', 86), other = foe(g, 'rat', 73, 25);
  f.pack = mate.pack = 11; other.pack = 12;
  mate.state = other.state = 'stagger'; mate.stateT = other.stateT = 2;
  g.bodies.push({ id: 101, x: f.x, y: f.y + 11, t: 2, heading: 0, dir: 0, used: false, tint: 0, scale: 1, rank: 0, kind: 'zombie' });
  begin(g, f, 'scavenge'); run(g, 42);
  expect(g.bodies).toHaveLength(0);
  expect(mate.cds.fed).toBeGreaterThan(0);
  expect(other.cds.fed).toBeUndefined();
});

test('吸い付いた蛭は回避で剥がれ、放っておくと血を吸う', () => {
  for (const dodge of [true, false]) {
    const g = arena(), f = foe(g, 'leech', 19);
    begin(g, f, 'latch'); run(g, 33);
    const hp = g.hero.hp;
    expect(f.cds.hold).toBeGreaterThan(0);
    run(g, 9, (i) => ({ dodge: i === 0 && dodge, my: 1 }));
    expect(f.cds.hold > 0).toBe(!dodge);
    // 盾で止まる二コマを含め、次の吸血が来る前と後を比べる。
    run(g, 22, { my: 1 });
    expect(g.hero.hp).toBe(hp);
    run(g, 9, { my: 1 });
    const once = g.hero.hp;
    expect(once === hp).toBe(dodge);
    run(g, 44, { my: 1 });
    expect(g.hero.hp === once).toBe(dodge);
  }
});

test('迷い火の危険な足跡は、留まれば一か所、走れば三か所まで増える', () => {
  for (const mx of [0, 1]) {
    const g = arena(), f = foe(g, 'boglight', 82, 62);
    begin(g, f, 'backwash'); run(g, 88, { mx });
    expect(g.patches.filter(p => p.kind === 'rot')).toHaveLength(mx ? 3 : 1);
  }
});

test('苦行僧は輪の中の味方だけを守り、本人を崩せば味方にもすぐ傷が通る', () => {
  const g = arena(), f = foe(g, 'penitent', 144), a = foe(g, 'armor', 132, 40, { still: true }), b = foe(g, 'armor', 273, 0, { still: true });
  begin(g, f, 'penance'); run(g, 54);
  expect(a.cds.shelter).toBeGreaterThan(0); expect(b.cds.shelter).toBeUndefined();
  const beat = () => hitFoe(g, a, { dmg: 9, type: 'blunt', crit: -2 }, g.hero.x, g.hero.y);
  const first = beat();
  stagger(g, f); run(g, 13);
  expect(beat()).toBeGreaterThan(first * 1.35);
});

test('火掻きを狙って倒すとその近くの炎は消える。遠くの火と自分の火は残る', () => {
  const g = arena(), f = foe(g, 'coal', 58);
  begin(g, f, 'stokefire'); run(g, 63);
  expect(g.patches.length).toBeGreaterThan(1);
  g.foePatch('fire', f.x + 230, f.y, 28, 4, 17);
  g.patches.push({ ...g.patches[0], id: g.nextId(), team: 'hero' });
  kill(g, f, { dmg: 0, type: 'blunt' }, 0);
  run(g, 4);
  expect(g.patches.map(p => p.team).sort()).toEqual(['foe', 'hero']);
});

test('一団と巨体の逸品に必ず目当ての細工が付き、部位・武器の不一致や競合はない', () => {
  const g = arena();
  for (const [kind, ids] of Object.entries(spoils)) {
    expect(FOES[kind]).toBeTruthy();
    for (const id of ids) expect(VIRTUES[id], id).toBeTruthy();
  }
  const clues = [...Object.values(TROPHY), ...['field', 'marsh', 'high', 'city'].flatMap(z => otherPassages(z).map(q => q.find))];
  for (const ids of clues) {
    for (const id of ids) expect(VIRTUES[id], id).toBeTruthy();
    for (let i = 0; i < 32; i++) {
      const it = prize(g, 1, ids);
      expect(it.rank).toBe(2);
      expect(it.virtues.some(id => ids.includes(id))).toBe(true);
      expect(it.virtues.length).toBeGreaterThanOrEqual(2);
      const options = virtuesFor(it.kind, undefined, it.base as never).map(v => v.id);
      for (const id of it.virtues) {
        expect(options, id).toContain(id);
        expect(compatible(id, it.virtues.filter(q => q !== id))).toBe(true);
      }
    }
  }
});

test('農地の足跡は再読込で変わらず、日が変わると一団が替わる。退けた当日には同じ所へ戻らない', () => {
  const g = arena({ seed: 42 }); g.enter('field');
  const first = g.sighting!;
  expect(first).toBeTruthy();
  expect(g.foes.some(q => q.kind === 'harrow')).toBe(true);
  expect(g.foes.some(q => q.kind === first.group.lead && q.rank && q.pack === first.index + 1)).toBe(true);
  const saved = loadGame(saveGame(g))!;
  expect(saved.sighting).toEqual(first);
  expect(g.zone.packs[first.index].guard).toBeUndefined();
  for (const f of [...g.foes].filter(q => q.pack === first.index + 1)) {
    f.traits = [];
    kill(g, f, { dmg: 1, type: 'blunt' }, 0);
  }
  expect(g.sighting).toBeNull();
  expect(g.drops.some(d => d.item?.rank === 2 && d.item.virtues.some(x => first.group.find.includes(x)))).toBe(true);
  g.enter('field'); expect(g.foes.some(f => f.pack === first.index + 1)).toBe(false);
  g.day++; g.enter('field');
  if (g.sighting) expect(g.sighting.group).not.toEqual(first.group);
  g.day += 5;
  const id = first.index, p = g.zone.packs[id];
  expect(returned(g, id, p).every(k => !!FOES[k])).toBe(true);
  expect(regionOf(g.zone.id)).toBe('field');
});

test('眠らぬ敵二体を先に倒しても、二体目の復活を待たずに一団の逸品や通行権を得ることはない', () => {
  const g = arena();
  g.zone.packs.push({ x: g.hero.x + 100, y: g.hero.y, r: 25, guard: 'test/ridge', foes: ['armor', 'zombie', 'rat'] });
  g.sighting = { index: 0, group: otherPassages('field')[0], x: 0, y: 0 };
  const remove = (f: Foe) => kill(g, f, { dmg: 10, type: 'cut' }, 0);
  for (const k of g.zone.packs[0].foes) {
    const f = foe(g, k, 100);
    f.pack = 1;
    if (k !== 'rat') f.traits.push('unquiet');
    remove(f);
    run(g, 14);
  }
  expect(g.flags['won:test/ridge']).toBeUndefined();
  expect(g.cleared.test).toBeUndefined();
  expect(g.sighting).toBeTruthy();
  run(g, 60);
  remove(g.foes.find(q => q.state === 'rise')!);
  expect(g.flags['won:test/ridge']).toBeUndefined();
  expect(g.sighting).toBeTruthy();
  run(g, 24);
  remove(g.foes.find(q => q.state === 'rise')!);
  expect(g.flags['won:test/ridge']).toBe(1);
  expect(g.sighting).toBeNull();
  expect(g.drops.some(q => q.item?.rank === 2)).toBe(true);
});

test.each([SOLID, WALLED].flatMap(wall =>
  ['胴', '継ぎ目', '両方'].flatMap(hidden => [6, 13].map(radius => ({ wall, hidden, radius }))),
))('難破船の見えた所だけを叩ける　壁 $wall が隠すのは $hidden ・半径 $radius', ({ wall, hidden, radius }) => {
  const g = arena(), h = g.hero, z = g.zone;
  const f = foe(g, 'keel', 88, -29, { hp: 3000 });
  f.heading = Math.PI / 2;
  f.state = 'act'; f.wait = 2;
  run(g, 1);
  const p = joint(f);
  const body = z.cellOf(h.x + 44, h.y - 15), seam = z.cellOf(h.x + 44, h.y);
  if (hidden !== '胴') z.nav[seam] = wall;
  if (hidden !== '継ぎ目') z.nav[body] = wall;
  expect(z.fits(h.x, h.y, h.r)).toBe(true);
  expect(z.fits(f.x, f.y, 18)).toBe(true);
  expect(z.sees(h.x, h.y, p.x, p.y)).toBe(wall === WALLED || hidden === '胴');
  expect(z.sees(h.x, h.y, f.x, f.y)).toBe(wall === WALLED || hidden === '継ぎ目');
  const hit = { dmg: 5, crit: -2, type: 'blunt' as const };
  // 舳先に当てた小さな一打は船腹に届かず、大きく振れば両方を巻き込む。
  const s = circle(p.x, p.y, radius), wide = radius === 13;
  expect(inShape(s, f.x, f.y, f.r)).toBe(wide);
  const shouldHit = hidden === '胴' || hidden === '継ぎ目' && wide;
  const out = strike(g, s, hit, { from: h, alongGround: wall === WALLED });
  const fx = g.takeFx(), hits = fx.filter(e => e.k === 'hit' && e.id === f.id);
  expect(out.includes(f), hidden).toBe(shouldHit);
  expect(hits.length, hidden).toBe(shouldHit ? 1 : 0);
  expect(fx.some(e => e.k === 'joint'), hidden).toBe(hidden === '胴');
  if (hidden === '継ぎ目' && wide) expect(hits[0]).toMatchObject({ x: f.x, y: f.y });
  if (hidden === '胴') expect(hits[0]).toMatchObject({ x: p.x, y: p.y, z: p.z });
});
