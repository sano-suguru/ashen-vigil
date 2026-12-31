import { expect, test } from 'vitest';
import { hitFoe } from '../../src/game/combat';
import { heirloom } from '../helpers/heirloom';
import { foe, run, wear } from '../helpers/game';
import { SOLID } from '../../src/world/zone';
import { BOONS } from '../../src/render/boons';

const still = { still: true, hp: 1e6 };
const cast = (h: number) => (i: number) => ({ skills: i ? 0 : 1, ax: 2048 + h });

test('油の筋は空振りでも燃える。先に近く、遅れて遠く。同じ油からもう一度は出ない', () => {
  const g = heirloom('sword', 'slick'), q = g.relics.alchemy;
  run(g, 38, cast(284));
  expect(q.fuses).toHaveLength(1);
  expect(g.patches.map(p => p.kind)).toEqual(['oil']);
  run(g, 14, { attack: true });
  expect(q.fuses).toHaveLength(0);
  expect(q.burning).toHaveLength(1);
  const near = g.patches.filter(p => p.kind === 'fire');
  expect(near.length).toBeGreaterThan(0);
  expect(Math.max(...near.map(p => p.x)) - g.hero.x).toBeLessThan(160);
  run(g, 52, { attack: true });
  expect(g.patches.some(p => p.kind === 'fire' && p.x > 2320)).toBe(true);
  expect(g.patches.length).toBeLessThan(17);
  expect(q.burning).toHaveLength(0);
  expect(g.takeFx().filter(e => e.k === 'kindle')).toHaveLength(1);
  run(g, 360);
  expect(g.patches).toHaveLength(0);
});

test('途中にある火からも両端へ燃える。壁は越さない', () => {
  const g = heirloom('bow', 'slick'), a = g.relics.alchemy;
  g.zone.nav[g.zone.cellOf(2220, 2048)] = SOLID;
  g.patch('fire', 2150, 2048, 18, 3, { dmg: 3, type: 'fire' }, 0.5);
  a.pour(g, 2048, 2048, 2380, 2048, 25);
  expect(a.fuses).toHaveLength(0);
  run(g, 30);
  expect(g.patches.some(p => p.x <= 2050)).toBe(true);
  expect(g.patches.some(p => p.x >= 2183)).toBe(true);
  expect(g.patches.every(p => p.x < 2220)).toBe(true);
});

test('火薬樽は矢で一つだけ転がせる。敵にぶつかって爆発し、両脇の二つは元の位置に残る', () => {
  const g = heirloom('bow', 'magazine');
  const f = foe(g, 'zombie', 310, 39, still);
  foe(g, 'zombie', 291, 0, still);
  run(g, 26, cast(90));
  expect(g.kegs).toHaveLength(3);
  run(g, 34, i => ({ attack: i === 0 }));
  const b = g.kegs.find(k => k.roll)!;
  expect(b.x).toBeGreaterThan(2145);
  expect(g.kegs.filter(k => k.roll)).toHaveLength(1);
  run(g, 46);
  expect(f.hp).toBeLessThan(f.max);
  expect(g.kegs).toHaveLength(2);
  expect(g.kegs.every(k => Math.abs(k.x - 2138) < 1)).toBe(true);
  run(g, 105);
  expect(g.kegs).toHaveLength(0);
  expect(g.takeFx().filter(e => e.art === 'keg')).toHaveLength(3);
});

test('火薬に点火すれば三つともその場で爆発する', () => {
  const g = heirloom('sword', 'magazine');
  run(g, 18, cast(97));
  g.igniteAt(2145, 2048, 5);
  run(g, 13);
  expect(g.takeFx().filter(e => e.art === 'keg')).toHaveLength(3);
  expect(g.kegs).toHaveLength(0);
});

test('仮面は敵弾だけを三発まで留め、煙を出た側へ一度だけ吹き返す', () => {
  const g = heirloom('sword', 'censer'), a = g.relics.alchemy;
  run(g, 20, cast(125));
  const near = foe(g, 'zombie', 167, 15, still), rear = foe(g, 'zombie', -145, -25, still);
  for (let i = 0; i < 5; i++) g.shoot({ team: i ? 'foe' : 'hero', x: 2118, y: 2032, z: 11, r: 4,
    vx: 85, vy: 0, life: 3, look: 'arrow', hit: { type: 'pierce', dmg: 3 }, pierce: 0, chain: 0, home: 0, ret: false });
  run(g, 3);
  expect(a.mask?.taken).toBe(3);
  expect(g.shots.map(s => s.team)).toEqual(['hero', 'foe']);
  g.shots.length = 0;
  const kit = g.kit;
  wear(g, 'sword', 'weapon', { level: 34, affixes: [['rot', 85]] });
  g.probe = (f, hit) => { if (f === near && hit) expect(hit.kit === kit).toBe(true); };
  run(g, 53, { mx: 1 });
  expect(a.mask).toBeNull();
  expect(near.hp).toBeLessThan(near.max);
  expect(rear.hp).toBe(rear.max);
  run(g, 62, { mx: -1 });
  expect(g.takeFx().filter(e => e.art === 'plagueWind')).toHaveLength(1);
  expect(BOONS.plagueWind).toBeDefined();
});

test('血の槍で一列の四体に蛭を付け、血が溜まった骸に近づいて回収する。遠くの蛭からは戻らない', () => {
  const g = heirloom('sword', 'leechring'), h = g.hero, a = g.relics.alchemy;
  for (const x of [66, 141, 208, 289, 348]) foe(g, 'zombie', x, 0, { hp: 1, still: true });
  run(g, 52, cast(200));
  expect(a.leeches).toHaveLength(4);
  expect(a.leeches[0].host.state).toBe('dead');
  h.lastHitT = 0;
  h.x += 66;
  run(g, 6);
  const hp = h.hp;
  expect(g.takeFx().some(e => e.k === 'drawblood')).toBe(false);
  run(g, 32);
  expect(h.hp - hp).toBeCloseTo(g.stats.hp * 0.018);
  expect(a.leeches).toHaveLength(3);
  run(g, 398);
  expect(g.takeFx().filter(e => e.k === 'drawblood')).toHaveLength(1);
  expect(a.leeches).toHaveLength(0);
});

test('甲殻鎧と沼の心臓で両脇にも沼をまとう。回避で流し、残しておける', () => {
  const g = heirloom('sword', 'bogheart', 'broodshell');
  run(g, 26, cast(206));
  run(g, 14, { mx: 1 });
  const pools = g.patches.filter(q => q.tide), x = g.hero.x;
  expect(pools).toHaveLength(3);
  expect(pools.every(q => Math.abs(q.x - x) < 1)).toBe(true);
  expect(Math.max(...pools.map(q => q.y)) - Math.min(...pools.map(q => q.y))).toBeGreaterThan(126);
  run(g, 43, i => ({ dodge: i === 0, mx: 1 }));
  run(g, 25, { mx: -1 });
  expect(pools.every(q => q.tide?.a === 0 && Math.abs(q.x - x - 173) < 3)).toBe(true);
  expect(g.takeFx().filter(e => e.k === 'tide')).toHaveLength(1);
});

test('設置の手甲を着けると、罠が起点になる。回避するまで沼が勝手に手元に戻らない', () => {
  const g = heirloom('sword', 'bogheart');
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  g.refresh();
  foe(g, 'zombie', 201, 0, still);
  run(g, 48, cast(200));
  const p = g.patches.find(p => p.tide)!;
  expect(p.x).toBeGreaterThan(2238);
  run(g, 23, { mx: -1 });
  expect(p.x).toBeGreaterThan(2238);
  run(g, 15, { my: -1, dodge: true });
  expect(p.y).toBeLessThan(1990);
});

test('穢れ沼の両端は、踏んだ側から一度だけかき寄せる。踏まずに待っても敵が乗っても開かない', () => {
  const g = heirloom('sword', 'broodshell'), a = g.relics.alchemy;
  const lower = foe(g, 'zombie', 106, 56, still), upper = foe(g, 'zombie', 106, -62, still);
  run(g, 71, cast(106));
  expect(a.mandibles.length).toBe(2);
  expect(a.mandibles.every(q => q.ready && q.phase < 0)).toBe(true);
  const jaw = a.mandibles.find(q => q.y > 2048)!;
  g.hero.x = 2154; g.hero.y = 2118;
  run(g, 29);
  expect(lower.y).toBeLessThan(2075);
  expect(upper.y).toBe(1986);
  expect(jaw.seen).toEqual(new Set([lower.id]));
  expect(a.mandibles.length).toBe(1);
  run(g, 76, { my: -1 });
  run(g, 26);
  expect(upper.y).toBeGreaterThan(2022);
  expect(a.mandibles.length).toBe(0);
  run(g, 88, { my: 1 });
  expect(g.takeFx().filter(e => e.k === 'jawsnap')).toHaveLength(2);
});

test('殻の向きは罠を踏んだ相手で決まる。回避で流れる途中では作動しない', () => {
  const g = heirloom('sword', 'broodshell', 'bogheart'), a = g.relics.alchemy;
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  g.refresh();
  foe(g, 'zombie', 180, -5, still);
  run(g, 43, cast(180));
  expect(a.mandibles.every(q => q.ready)).toBe(true);
  expect(a.mandibles.map(q => q.x).sort()).toEqual([2158, 2298]);
  run(g, 19, i => ({ dodge: i === 0, mx: -1 }));
  expect(a.mandibles.every(q => !q.ready)).toBe(true);
  run(g, 25);
  expect(a.mandibles.every(q => q.ready && q.phase < 0)).toBe(true);
  g.hero.x = a.mandibles[0].x; g.hero.y = a.mandibles[0].y;
  run(g, 36);
  expect(g.takeFx().filter(e => e.k === 'jawsnap')).toHaveLength(1);
});

test('片側が壁なら反対だけ。置き直しても重複せず、途中に壁ができたら止まる', () => {
  const g = heirloom('sword', 'broodshell'), a = g.relics.alchemy;
  g.zone.nav[g.zone.cellOf(2148, 2027)] = SOLID;
  run(g, 211, cast(100));
  expect(g.patches).toHaveLength(2);
  expect(a.mandibles).toHaveLength(1);
  const old = a.mandibles[0];
  run(g, 26, cast(100));
  expect(g.patches).toHaveLength(2);
  expect(a.mandibles).toHaveLength(1);
  expect(a.mandibles[0]).not.toBe(old);
  g.hero.x = 2148; g.hero.y = 2118;
  run(g, 3);
  g.zone.nav[g.zone.cellOf(2148, 2074)] = SOLID;
  run(g, 41);
  expect(a.mandibles).toHaveLength(0);
  const events = g.takeFx();
  expect(events.filter(e => e.k === 'jawopen')).toHaveLength(1);
  expect(events.filter(e => e.k === 'jawsnap')).toHaveLength(0);
});

test.each(['crow', 'wraith', 'harrow'])('殻は空中や霊に触れず、巨体は運ばない（%s）', kind => {
  const g = heirloom('sword', 'broodshell'), a = g.relics.alchemy;
  const f = foe(g, kind, 172, 43, still);
  run(g, 28, cast(172));
  const jaw = a.mandibles.find(q => q.y > 2048)!;
  g.hero.x = jaw.x; g.hero.y = jaw.y;
  const y = f.y;
  for (let i = 0; i < 35; i++) { if (kind === 'crow') f.z = 21; run(g, 1); }
  expect(jaw.seen.has(f.id)).toBe(kind === 'harrow');
  expect(f.y).toBe(y);
});


test('エコーと、倒した敵から広がる沼は踏める殻を追加しない', () => {
  const g = heirloom('sword', 'broodshell'), a = g.relics.alchemy;
  wear(g, 'ring', 'ring1', { virtues: ['echo'] });
  g.refresh(); g.buff('echo', 1); g.works.echoIndex = -1;
  const f = foe(g, 'zombie', 160, 63, { hp: 1, still: true });
  run(g, 17, cast(110));
  const first = a.mandibles.slice();
  expect(first.length).toBe(2);
  run(g, 39, cast(110));
  expect(g.takeFx().filter(e => e.k === 'mire')).toHaveLength(2);
  expect(f.state).toBe('dead');
  expect(g.patches.length).toBeGreaterThan(3);
  expect(a.mandibles).toHaveLength(2);
  expect(a.mandibles.every((q, i) => q === first[i])).toBe(true);
  run(g, 380);
  expect(a.mandibles).toHaveLength(0);
});

test('油壺の飛行中に剣を替え、敷いた油の上から着火しても、油と筋は投げた時の装備で燃える', () => {
  const g = heirloom('sword', 'slick'), a = g.relics.alchemy, kit = g.kit;
  const damage = g.power('fire','fire',['patch','area']) * 0.8;
  run(g, 12, cast(250));
  expect(g.lobs).toHaveLength(1);
  wear(g,'sword','weapon',{ level:32, affixes:[['fire',85],['burn',95]] });
  expect(g.power('fire','fire',['patch','area'])).toBeGreaterThan(2*damage);
  run(g, 25);
  const oil = g.patches[0];
  expect(oil.kind).toBe('oil');
  expect(a.fuses).toHaveLength(1);
  g.igniteAt(oil.x, oil.y, 5);
  run(g, 48);
  expect(oil.kind).toBe('fire');
  expect(oil.hit.dmg).toBeCloseTo(damage, 8);
  expect(g.patches.length).toBeGreaterThan(8);
  for (const p of g.patches) expect(p.hit.kit === kit).toBe(true);
});

test('油を浴びた敵に火を当てた一撃は、爆発前の持ち替えでも隣の敵に同じ火を移す', () => {
  const g = heirloom('bow', 'slick');
  const f = foe(g, 'zombie', 115, 0, still), other = foe(g, 'zombie', 132, 5, still);
  run(g, 2);
  f.oil = 5;
  wear(g,'bow','weapon',{level:23, affixes:[['fire',85],['burn',70]]});
  const kit = g.kit, power = g.power('fire','fire',['area']);
  wear(g,'sword');
  let landed = 0;
  g.probe = (target, hit) => {
    if (other !== target || !hit) return;
    landed++;
    expect(hit.kit === kit).toBe(true);
    expect(hit.dmg).toBeCloseTo(power * 1.3);
  };
  hitFoe(g, f, { kit, dmg: 0.1, burn: 0.1, type: 'fire' }, g.hero.x, g.hero.y);
  expect(f.burn).toBeCloseTo(power * 0.7 * (1 + kit.stats.burn / 100));
  expect(f.oil).toBe(0);
  run(g, 18);
  expect(landed).toBe(1);
});
