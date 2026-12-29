import { test, expect } from 'vitest';
import { Bot, PLANS } from '../../tools/lib/bot';
import { arena, foe, run } from '../helpers/game';
import { addStruct, repairCost, repairAll } from '../../src/game/base';
import { kill } from '../../src/game/combat';
import { announced, HORDES, nextRoads, planHorde, startHorde, updateHorde } from '../../src/game/hordes';
import { advanceSiege, jammed, TAUT, CHANT, UNTIE } from '../../src/game/siege';
import { rewardHorde } from '../../src/game/spots';
import { familyOf } from '../../src/game/gear';
import { compatible, virtuesFor } from '../../src/game/properties';
import { spoilsOfRaid, TROPHY } from '../../src/game/rewards';
import { foothold } from '../../src/game/giants';
import type { Game } from '../../src/game/game';

const C = 2048;
function night(kind: string) {
  const g = arena({ seed: 42 });
  g.homeZone = g.zone;
  g.zone.marks.set('lamp', { x: C, y: C });
  g.plan = { day: 1, kind, roads: [0], lead: null, big: false };
  g.horde = startHorde(g, g.plan);
  g.horde.spawnT = 60;
  return { g, h: g.horde, q: g.horde.siege! };
}
function guest(g: Game, k: string, x = 110, y = 0) {
  const f = foe(g, k, x, y, { hp: 500 });
  f.horde = true; f.think = 0;
  return f;
}

test('道の開いていない地方の押し寄せは、段階だけでは来ない', () => {
  const g = arena();
  g.level = 36; g.depth = 2;
  const local = new Set(Array.from({ length: 128 }, () => planHorde(g, 4).kind));
  expect(local.has('harvest')).toBe(true);
  for (const id of ['shoal', 'vespers', 'bellows']) expect(local.has(id)).toBe(false);
  for (const d of ['marsh', 'high', 'city']) g.flags[`land:${d}`] = 1;
  const all = new Set(Array.from({ length: 160 }, () => planHorde(g, 4).kind));
  expect(HORDES.every(k => all.has(k.id))).toBe(true);
});

test('自動プレイは弓列へ踏み込み、横から射られたら灯の側へ抜ける', () => {
  const { g } = night('archers');
  const b = new Bot(g, PLANS.find(q => q.id === 'counter')!);
  g.hero.x = C + 197;
  foe(g, 'archer', 131, 0, { still: true }).horde = true;
  run(g, 2);
  expect(b.fight()!.mx).toBeGreaterThan(0.8);
  g.tick = 61;
  g.shoot({ x: g.hero.x, y: C + 40, vx: 0, vy: -520, z: 12, team: 'foe', hit: { type: 'pierce', dmg: 3 },
    look: 'arrow', life: 1, r: 4, pierce: 0, chain: 0, home: 0, ret: false });
  const i = b.fight()!;
  expect(i.dodge).toBe(true);
  expect(i.mx).toBeLessThan(-0.8);
  foe(g, 'skeleton', -164, 0, { still: true }).horde = true;
  run(g, 1);
  expect(b.fight()!.ax).toBeLessThan(C + 50);
});

test('石落としは灯から離れて飛んでいても投石を放つ。試走は間に合う所まで出て、灯に足が届いたら戻る', () => {
  const { g } = night('bellows');
  const b = new Bot(g, PLANS.find(q => q.id === 'breaker')!);
  // 近い骸骨からはまだ届かない。遠くても灯を狙える鳥を先に追う。
  const guard = guest(g, 'skeleton', -172), bird = guest(g, 'kite', 208);
  for (const f of [guard, bird]) { f.state = 'stagger'; f.stateT = 20; }
  run(g, 1);
  expect(b.fight()!.ax).toBeGreaterThan(C+202);
  g.hero.x = C + 192; bird.x = C + 271;
  run(g, 1);
  expect(b.fight()!.mx).toBeGreaterThan(0.8);
  guard.x = C + 27;
  run(g, 1);
  expect(b.fight()!.ax).toBeLessThan(C + 45);
});

test('次の敵と戦利品は前日の報せから決着まで。敵の異なる一団を同じ持ち物にしない', () => {
  const g = arena();
  const p = g.plan = { day: g.day + 2, kind: 'archers', roads: [0, 1], lead: null, big: false };
  expect(announced(g)).toBeNull();
  g.day++;
  expect(announced(g)).toBe(p);
  g.day++;
  expect(announced(g)).toBe(p);
  g.flags['horde:' + g.day] = 1;
  expect(announced(g)).toBeNull();
  const lists = HORDES.map(q => [...spoilsOfRaid(q)].sort());
  for (const list of lists) expect(new Set(list).size).toBeGreaterThanOrEqual(5);
  expect(new Set(lists.map(list => list.join())).size).toBe(HORDES.length);
});

test.each(HORDES)('「$name」を退けると今の武器と告知した逸品。灯が6割を超えれば一点増す', k => {
  const g = arena({ seed: 941 });
  g.enter('home'); g.level = 16;
  const plan = { day: 4, kind: k.id, roads: [k.front?.road ?? 0, 1], lead: null, big: false };
  const h = g.horde = startHorde(g, plan);
  const find = spoilsOfRaid(k);
  h.max = 100;
  const drawn = new Set<string>();
  for (let n = 0; n < 36; n++) {
    const extra = n % 3 === 2;
    plan.big = n % 2 === 1;
    h.hp = [59.99, 60, 60.01][n % 3]; g.drops = [];
    rewardHorde(g, h, plan);
    const goods = g.drops.flatMap(d => d.item?.rank === 2 ? [d.item] : []);
    expect(goods.length).toBe(2 + Number(extra) + Number(plan.big));
    expect(goods[0].kind).toBe('weapon');
    expect(familyOf(goods[0])).toBe(g.family());
    const it = goods[1], allowed = virtuesFor(it.kind, undefined, it.kind === 'weapon' ? familyOf(it) : undefined);
    const ids = it.virtues.filter(v => find.includes(v));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) drawn.add(id);
    for (const [i, id] of it.virtues.entries()) {
      expect(allowed.some(v => v.id === id)).toBe(true);
      expect(compatible(id, it.virtues.slice(0, i))).toBe(true);
    }
  }
  expect(drawn.size).toBeGreaterThanOrEqual(4);
});

test.each(HORDES.filter(k => k.front))('「$name」の巨体は一晩一体。主が率いる時は一寄せ早く来る', k => {
  const g = arena({ seed: 42 });
  g.enter('home'); g.level = 16;
  for (const lead of ['rider', null]) {
    const plan = { day: 4, kind: k.id, roads: [k.front!.road], lead, big: true };
    const h = g.horde = startHorde(g, plan), giant = k.front!.giant;
    expect(h.bouts.flat().filter(id => id === giant)).toEqual([giant]);
    expect(h.bouts[lead ? 1 : 2]).toContain(giant);
    g.foes = [];
    h.left = [giant]; h.spawnT = 0;
    updateHorde(g, 1 / 60); run(g, 2);
    const f = g.foes.find(f => f.kind === giant)!;
    expect(foothold(g.zone, giant, f.x, f.y)).toBe(true);
    expect(f.horde).toBe(true);
    expect(f.rank).toBe(0);
    g.drops = [];
    rewardHorde(g, h, plan);
    expect(g.drops.some(d => d.item?.virtues.some(v => TROPHY[giant].includes(v)))).toBe(true);
  }
});

test('鼠の袋は遠くでは開かず、射抜けば止まる。零れた鼠は物も経験も増やさない', () => {
  const { g, h, q } = night('harvest');
  const a = guest(g, 'gleaner', 415), b = guest(g, 'gleaner', 100);
  q.sacks.push({ bearer: a, left: UNTIE }, { bearer: b, left: UNTIE });
  advanceSiege(g, h, q, UNTIE - 0.1);
  expect(q.sacks[0].left).toBe(UNTIE);
  kill(g, b, { dmg: 800, type: 'pierce' }, 0);
  advanceSiege(g, h, q, 1);
  expect(g.foes.some(f => f.kind === 'rat')).toBe(false);
  expect(q.sacks.length).toBe(1);
  a.x = C + 215;
  advanceSiege(g, h, q, UNTIE + 0.01); advanceSiege(g, h, q, 4);
  const rats = g.foes.filter(f => f.kind === 'rat');
  expect(rats.length).toBe(5);
  expect(rats.every(f => f.horde && f.noLoot)).toBe(true);
});

test('葦鷺の通った後は油火が消え、主人公の火傷も消える。水が残ると蛭が走る', () => {
  const { g, h, q } = night('shoal');
  const f = guest(g, 'stilt', 24), l = guest(g, 'leech', 46);
  f.moving = true;
  g.hero.statuses.burn = 2; l.slow = 5;
  run(g, 1); f.moving = true; f.cds.spill = 0;
  advanceSiege(g, h, q, 0.1);
  expect(q.pools.length).toBe(1);
  expect(g.hero.statuses.burn).toBe(0);
  expect(l.slow).toBe(0); expect(l.k).toBeGreaterThan(0.3);
  g.patch('fire', C + 30, C, 15, 3, { dmg: 2, type: 'fire', facility: 'firepot' }, 0.5);
  advanceSiege(g, h, q, 0.1);
  expect(q.pools.length).toBe(0);
  expect(g.patches.every(p => p.life <= p.t)).toBe(true);
});

test('坑夫の鎖は張り切った時だけ迎撃を止める。鎖を回避で切れば相手に印を付ける', () => {
  const { g, h, q } = night('bellows');
  const f = guest(g, 'climber', 70), b = addStruct(g, 'tower', C - 70, C, 0, 1);
  f.state = 'chase';
  advanceSiege(g, h, q, 0.01);
  expect(q.chains[0]?.target).toBe(b);
  advanceSiege(g, h, q, TAUT - 0.01);
  expect(jammed(g, b)).toBe(false);
  advanceSiege(g, h, q, 0.02);
  expect(jammed(g, b)).toBe(true);
  run(g, 2, { dodge: true, my: 1 });
  expect(g.hero.act?.kind).toBe('dodge');
  expect(q.chains).toHaveLength(0);
  expect(jammed(g, b)).toBe(false);
  expect(f.mark).toBeGreaterThan(3);
  expect(f.cds.cable).toBeGreaterThan(7);
});

test('坑夫を崩せば狙われた施設が復帰する。罠は初めから鉤が掛からない', () => {
  const { g, h, q } = night('bellows');
  const f = guest(g, 'climber', 56);
  f.state = 'chase';
  addStruct(g, 'spikes', C + 38, C, 0, 2);
  advanceSiege(g, h, q, 0.01);
  expect(q.chains).toHaveLength(0);
  f.cds.cable = 0;
  const b = addStruct(g, 'ballista', C - 64, C, 0, 2);
  advanceSiege(g, h, q, 0.01);
  advanceSiege(g, h, q, TAUT);
  expect(jammed(g, b)).toBe(true);
  f.state = 'stagger';
  advanceSiege(g, h, q, 0.01);
  expect(q.chains).toHaveLength(0);
  expect(jammed(g, b)).toBe(false);
});

test('晩課で死体を取り合う。一度使った死体と、そこから起きた手は呼べない', () => {
  const { g, h, q } = night('vespers');
  const f = guest(g, 'organ', 71);
  function lay(k: string, x: number) {
    const z = guest(g, k, x);
    kill(g, z, { dmg: 800, type: 'cut' }, 0);
    const b = g.bodies[g.bodies.length - 1];
    b.t = 1;
    return b;
  }
  const near = lay('zombie', 41), next = lay('skeleton', 154);
  advanceSiege(g, h, q, 0.01);
  expect(q.dirges[0]?.corpse).toBe(near);
  near.used = true;
  advanceSiege(g, h, q, CHANT);
  expect(g.foes.some(v => v.kind === 'hand')).toBe(false);
  f.cds.dirge = 0;
  advanceSiege(g, h, q, 0.01);
  expect(q.dirges[0]?.corpse).toBe(next);
  advanceSiege(g, h, q, CHANT);
  const hand = g.foes.find(v => v.kind === 'hand')!;
  expect(hand.horde && hand.noLoot && next.used).toBe(true);
  kill(g, hand, { dmg: 800, type: 'cut' }, 0);
  for (const b of g.bodies) b.t = 1;
  f.cds.dirge = 0;
  advanceSiege(g, h, q, 0.01);
  expect(q.dirges).toHaveLength(0);
});

test.each(HORDES.filter(k => k.front))('「$name」の小休止で予告した道から次の寄せが来る', k => {
  const { g, h } = night(k.id);
  h.bouts = [['skeleton'], ['skeleton'], ['skeleton']];
  h.roads = [k.front!.road];
  for (let i = 0; i < 2; i++) {
    h.lull = 0.005;
    const roads = nextRoads(h);
    updateHorde(g, 1 / 60);
    expect(h.bout).toBe(i + 1);
    expect(h.roads).toEqual(roads);
  }
});

test('一括修理の表示額だけで全基直る。端数は各基で切り上げ、2％未満の傷には請求しない', () => {
  const { g, h } = night('harvest');
  h.lull = 8;
  const set = [60, 120, 180, 240].map(x => addStruct(g, 'gate', C + x, C, 0, 1));
  for (const b of set) b.hp = b.max * 0.97;
  set[0].hp = set[0].max * 0.99;
  const bill = repairCost(g);
  expect(bill).toEqual({ wood: 3, iron: 3 });
  g.store = { wood: 0, iron: 0, dust: 0, stone: 0, ...bill };
  expect(repairAll(g)).toBe(3);
  expect(g.store).toEqual({ wood: 0, iron: 0, dust: 0, stone: 0 });
  expect(repairCost(g)).toEqual({});
  expect(set[0].hp).toBeLessThan(set[0].max);
});
