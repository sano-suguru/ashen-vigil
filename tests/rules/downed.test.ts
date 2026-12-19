// 倒れ伏す・助け起こす（設計書 §45）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import * as Residents from '../../src/game/residents';
import * as Body from '../../src/game/body';
import * as Downed from '../../src/game/downed';
import * as Height from '../../src/game/height';
import * as Funeral from '../../src/game/funeral';
import * as Npc from '../../src/game/npc';
import { newGame, reload, run, teleport, toDay, noRaids, addAdults, walk, idle, standSpot, fieldSpot, fencedOf } from '../helpers/game';
import { wallBetween } from '../../src/world/nav';

/** 主人公の集落を一人ずつ動かし、昼にする。 */
function setup(): Game {
  const g = newGame();
  noRaids(g);
  addAdults(g, g.home, 4);
  teleport(g, g.home.x, g.home.y + 40);
  toDay(g);
  g.undead = [];
  return g;
}

/** 集落の、主人公でない大人を一人、ほかの者から離れた所に立たせる。 */
function lone(g: Game, at = fieldSpot(g, g.home, 260)): Resident {
  const r = g.rOf(g.home).find((o) => o.age >= 15 && o.id !== g.heroRid && o.job !== 'knight' && o.job !== 'priest')!;
  r.x = at.x; r.y = at.y; r.task = null;
  return r;
}

/** 倒れ伏すまで打つ。 */
function fell(g: Game, r: Resident): void {
  Residents.hurtResident(g, r, r.hp + 5, 'zombie');
}

describe('倒れ伏す（§45）', () => {
  test('一人ずつ動かす集落の大人は、体力が尽きると死なずに倒れ伏し、最大体力が減る', () => {
    const g = setup();
    const r = lone(g);
    fell(g, r);
    expect(r.alive).toBe(true);
    expect(r.down).toBeTruthy();
    expect(r.hp).toBe(0);
    expect(Downed.capOf(r)).toBeLessThan(100);
  });

  test('倒れている間にまた打たれると死ぬ', () => {
    const g = setup();
    const r = lone(g);
    fell(g, r);
    Residents.hurtResident(g, r, 1, 'zombie');
    expect(r.alive).toBe(false);
    expect(r.deathCause).toBe('屍者に襲われた');
  });

  test('誰にも起こされなければ、血を流し尽くして死ぬ', () => {
    const g = setup();
    const r = lone(g);
    fell(g, r);
    r.down!.t = 0.2;
    run(g, 0.5);
    expect(r.alive).toBe(false);
    expect(r.deathCause).toContain('血を流し尽くした');
  });

  test('数字で進める集落の住民は倒れ伏さない（今どおり死ぬ）', () => {
    const g = setup();
    const r = lone(g);
    g.detailed.delete(r.sid);
    expect(Downed.canFall(g, r, 'zombie')).toBe(false);
  });

  test('屍者は、そばに味方が立っている倒れた者を狙わず、誰もいなければ狙う', () => {
    const g = setup();
    const r = lone(g);
    // ほかの住民は遠ざける（起こしに来ないように）。
    for (const o of g.rOf(g.home)) if (o !== r && o.id !== g.heroRid) { o.x = g.home.x; o.y = g.home.y; }
    fell(g, r);
    g.body.x = r.x + 2000; g.body.y = r.y;
    Downed.update(g, 0.01);
    expect(Height.preyResident(g, Height.R_GROUND, r)).toBe(true);
    const o = g.rOf(g.home).find((p) => p !== r && p.id !== g.heroRid && p.age >= 15)!;
    o.x = r.x + 20; o.y = r.y;
    Downed.update(g, 0.01);
    expect(Height.preyResident(g, Height.R_GROUND, r)).toBe(false);
  });

  test('NPC の騎士は、住民の記録の所ではなく体の所で、倒れた者のそばに立つ', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    addAdults(g, s, 2);
    teleport(g, s.x, s.y + 40);
    toDay(g);
    g.undead = [];
    const r = g.rOf(s).find((o) => o.age >= 15 && o.job !== 'knight' && o.job !== 'priest')!;
    const at = fieldSpot(g, s, 260);
    r.x = at.x; r.y = at.y; r.task = null;
    for (const o of g.rOf(s)) if (o !== r && o.job !== 'knight') { o.x = s.x; o.y = s.y; }
    fell(g, r);
    g.body.x = r.x + 2000; g.body.y = r.y;
    const n = Npc.npcOf(g, g.rOf(s).find((o) => o.job === 'knight')!)!;
    const kr = g.resident(n.rid!)!;
    // 記録は倒れた者のそば、体は遠く：守っていない。
    kr.x = r.x + 10; kr.y = r.y; n.x = r.x + 600; n.y = r.y;
    Downed.update(g, 0.01);
    expect(Height.preyResident(g, Height.R_GROUND, r)).toBe(true);
    // 体がそば：守っている。
    n.x = r.x + 10;
    Downed.update(g, 0.01);
    expect(Height.preyResident(g, Height.R_GROUND, r)).toBe(false);
  });
});

describe('助け起こす（§45）', () => {
  test('倒れた住民を、そばの住民が傷を縛って起こす。起きた体力は少なく、最大体力は減ったまま', () => {
    const g = setup();
    const spot = standSpot(g, g.home.x, g.home.y, 60)!;
    const r = lone(g, spot);
    fell(g, r);
    const o = g.rOf(g.home).find((p) => p !== r && p.id !== g.heroRid && p.age >= 15 && p.job !== 'knight')!;
    o.x = r.x + 30; o.y = r.y; o.task = null; o.hp = 100;
    expect(run(g, 20, { until: () => !r.down })).toBe(true);
    expect(r.alive).toBe(true);
    expect(r.hp).toBeGreaterThan(0);
    expect(r.hp).toBeLessThan(50);
    expect(Downed.capOf(r)).toBeLessThan(100);
  });

  test('主人公が倒れた住民をつかんで立ち止まれば、傷を縛って起こす', () => {
    const g = setup();
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.x = g.home.x - 200; o.y = g.home.y; }
    const r = lone(g, standSpot(g, g.body.x, g.body.y, 14)!);
    fell(g, r);
    expect(Downed.grip(g, r)).toBeNull();
    expect(run(g, 10, { input: () => idle(g), until: () => !r.down })).toBe(true);
    expect(g.body.grip).toBeNull();
    expect(r.alive).toBe(true);
    expect(g.residents.find((o) => o.id === g.heroRid)!.record.some((n) => n.text.includes(r.name))).toBe(true);
  });

  test('つかんだまま歩けば、倒れた者を引きずり、血の跡が残る。打つと放す', () => {
    const g = setup();
    const r = lone(g, standSpot(g, g.body.x, g.body.y, 12)!);
    fell(g, r);
    Downed.grip(g, r);
    const from = { x: r.x, y: r.y };
    const a = Math.atan2(g.body.y - r.y, g.body.x - r.x);
    run(g, 1.5, { input: () => walk(g, Math.cos(a), Math.sin(a)) });
    expect(Math.hypot(r.x - from.x, r.y - from.y)).toBeGreaterThan(10);
    expect(g.trails.some((t) => t.kind === 'drag')).toBe(true);
    expect(r.down!.raise).toBe(0);
    run(g, 0.1, { input: () => ({ ...idle(g), attack: true }) });
    expect(g.body.grip).toBeNull();
  });

  test('主人公も倒れ伏し、そばの住民に助け起こされる。最大体力は夜明けに戻る', () => {
    const g = setup();
    const o = g.rOf(g.home).find((p) => p.id !== g.heroRid && p.age >= 15 && p.job !== 'knight')!;
    o.x = g.body.x + 30; o.y = g.body.y; o.task = null; o.hp = 100;
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
    expect(g.body.down).toBeTruthy();
    expect(g.body.dead).toBe(false);
    expect(run(g, 20, { keepKnight: false, until: () => !g.body.down })).toBe(true);
    expect(g.body.dead).toBe(false);
    expect(g.body.hp).toBeGreaterThan(0);
    expect(Downed.bodyCap(g)).toBeLessThan(g.body.maxHp);
    expect(g.log.some((e) => e.text.includes(`${o.name}に助け起こされた`))).toBe(true);
    Downed.onDawn(g);
    expect(Downed.bodyCap(g)).toBe(g.body.maxHp);
  });

  test('倒れ伏した主人公は這うことができ、這った跡が残る', () => {
    const g = setup();
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.x = g.home.x - 300; o.y = g.home.y; }
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
    const from = { x: g.body.x, y: g.body.y };
    run(g, 2, { keepKnight: false, input: () => walk(g, 1, 0) });
    expect(g.body.down).toBeTruthy();
    expect(Math.hypot(g.body.x - from.x, g.body.y - from.y)).toBeGreaterThan(5);
    expect(Math.hypot(g.body.x - from.x, g.body.y - from.y)).toBeLessThan(30);
    expect(g.trails.some((t) => t.kind === 'crawl')).toBe(true);
  });

  test('倒れた所に留まってから這い出すと、血だまりは倒れた所に残り、足元では溜まり直す', () => {
    const g = setup();
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.x = g.home.x - 300; o.y = g.home.y; }
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
    const from = { x: g.body.x, y: g.body.y };
    run(g, Downed.DOWN.stain + 2, { keepKnight: false });
    expect(g.trails.some((t) => t.kind === 'pool')).toBe(false);
    run(g, 3, { keepKnight: false, input: () => walk(g, 1, 0) });
    const d = g.body.down!;
    expect(Math.hypot(g.body.x - from.x, g.body.y - from.y)).toBeGreaterThan(Downed.DOWN.gap * 2);
    // 倒れた所に一つだけ残り、這い続けた道には並べない。
    const pools = g.trails.filter((t) => t.kind === 'pool');
    expect(pools).toHaveLength(1);
    expect(Math.hypot(pools[0].x - from.x, pools[0].y - from.y)).toBeLessThan(Downed.DOWN.gap);
    expect(pools[0].size).toBeGreaterThan(Downed.poolSize(0));
    // 這い出した向き（東）へ尾を引く。
    expect(Math.cos(pools[0].flow!)).toBeGreaterThan(0.8);
    expect(Math.hypot(d.pool.x - g.body.x, d.pool.y - g.body.y)).toBeLessThan(Downed.DOWN.gap);
    expect(d.pool.t).toBeLessThan(Downed.DOWN.stain);
  });

  test('二度目に倒れて這い出した最初の筋は、前に倒れた所ではなく這った向きを向く', () => {
    const g = setup();
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.x = g.home.x - 300; o.y = g.home.y; }
    const down = () => { g.body.invulnT = 0; g.body.hp = 1; Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie'); };
    down();
    run(g, 2, { keepKnight: false, input: () => walk(g, 1, 0) });
    Downed.bodyRaise(g, g.rOf(g.home).find((o) => o.id !== g.heroRid)!);
    teleport(g, g.body.x - 60, g.body.y);
    down();
    const before = g.trails.length;
    run(g, 2, { keepKnight: false, input: () => walk(g, 0, 1) });
    const first = g.trails.slice(before).find((t) => t.kind === 'crawl')!;
    expect(Math.abs(Math.sin(first.a) - 1)).toBeLessThan(0.3);
  });

  test('倒れた主人公は、誰にも起こされなければ血を流し尽くして死ぬ', () => {
    const g = setup();
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.x = g.home.x - 300; o.y = g.home.y; }
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
    g.body.down!.t = 0.2;
    run(g, 0.5, { keepKnight: false });
    expect(g.body.dead).toBe(true);
  });
});

describe('起こしに来る印と、倒れた時の手の物（§45）', () => {
  test('倒れた主人公のもとへ向かっていた住民が向かうのをやめたら、印が外れ、主人公はまた這える', () => {
    const g = setup();
    for (const o of g.rOf(g.home)) if (o.id !== g.heroRid) { o.x = g.home.x - 300; o.y = g.home.y; }
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
    const o = g.rOf(g.home).find((p) => p.id !== g.heroRid && p.age >= 15)!;
    Downed.claim(g.body.down!, o.id);
    run(g, 1, { keepKnight: false });
    expect(g.body.down!.who).toBeUndefined();
    const from = g.body.x;
    run(g, 1, { keepKnight: false, input: () => walk(g, 1, 0) });
    expect(Math.abs(g.body.x - from)).toBeGreaterThan(3);
  });

  test('住民が向かっているだけなら主人公がつかめ、そばで縛っている最中は断られる', () => {
    const g = setup();
    const r = lone(g, standSpot(g, g.body.x, g.body.y, 14)!);
    fell(g, r);
    const o = g.rOf(g.home).find((p) => p !== r && p.id !== g.heroRid && p.age >= 15)!;
    Downed.claim(r.down!, o.id);
    expect(Downed.grip(g, r)).toBeNull();
    Downed.release(g);
    Downed.tend(g, o, r, 0.01);
    expect(Downed.grip(g, r)).toContain('手当てしている');
  });

  test('亡骸を担いだまま倒れたら、亡骸は倒れた所に落ちる', () => {
    const g = setup();
    const d = lone(g, standSpot(g, g.body.x, g.body.y, 10)!);
    Residents.die(g, d, '確かめのため');
    const c = g.corpses.find((o) => o.rid === d.id)!;
    expect(Funeral.shoulder(g, c)).toBeNull();
    g.body.invulnT = 0;
    g.body.hp = 1;
    Body.hurtBody(g, 50, g.body.x + 5, g.body.y, 1, 'zombie');
    expect(g.body.down).toBeTruthy();
    expect(g.body.corpse ?? null).toBeNull();
    expect(c.carrier).toBeUndefined();
  });

  test('倒れている間にとどめを刺されたら、死因はとどめを刺した者で言う', () => {
    const g = setup();
    const r = lone(g);
    fell(g, r);
    Residents.hurtResident(g, r, 1, 'crow');
    expect(r.deathCause).toBe('屍喰い鴉につつかれた');
  });
});

describe('仲間が主人公を見ている（§45）', () => {
  test('主人公の後ろから屍者が来ると、そばの住民が「後ろだ」と叫ぶ', () => {
    const g = setup();
    const o = g.rOf(g.home).find((p) => p.id !== g.heroRid && p.age >= 15 && p.inside == null)!;
    o.x = g.body.x + 40; o.y = g.body.y;
    g.body.facing = 0;
    const z = g.spawnUndead('zombie', g.body.x - 30, g.body.y, -1);
    z.targetKind = 'body';
    g.warnT = 0;
    Downed.update(g, 0.01);
    expect(g.residents.some((p) => (p.sayText ?? '').includes('後ろ'))).toBe(true);
  });

  test('柵の向こうの屍者には「後ろだ」と叫ばず、囲まれたとも見ない（柵越しには打って来られない。§31）', () => {
    const g = setup();
    const s = fencedOf(g);
    // 柵の一枚の内と外に、主人公と屍者を置く。主人公は柵に背を向ける。
    const b = g.bOf(s).find((o) => o.type === 'palisade' && o.ring != null && !o.broken && o.progress >= 1)!;
    const a = Math.atan2(b.y - s.y, b.x - s.x);
    teleport(g, b.x - Math.cos(a) * 18, b.y - Math.sin(a) * 18);
    g.body.facing = a + Math.PI;
    const o = g.rOf(s).find((p) => p.id !== g.heroRid && p.age >= 15)!;
    o.inside = null; o.x = g.body.x - Math.cos(a) * 40; o.y = g.body.y - Math.sin(a) * 40;
    const at = (d: number) => ({ x: b.x + Math.cos(a + d * 0.1) * 22, y: b.y + Math.sin(a + d * 0.1) * 22 });
    g.undead = [];
    const zs = [0, 0.4, -0.4].map((d) => g.spawnUndead('zombie', at(d).x, at(d).y, -1));
    for (const z of zs) z.targetKind = 'body';
    expect(zs.every((z) => wallBetween(g.world, g.body.x, g.body.y, z.x, z.y))).toBe(true);
    g.warnT = 0;
    Downed.update(g, 0.01);
    // 叫べば、その屍者を記録して次の叫びまで間を置く。どちらも起きていない（叫ぶのが住民でも騎士の体でも同じ）。
    expect(zs.some((z) => g.warned.has(z.id))).toBe(false);
    expect(g.warnT).toBe(0);
    expect(g.heroBeset).toBeNull();
    // 柵を跳び越える人狼は、柵の向こうにいても囲む数に入り、向きも叫ぶ。
    g.body.hp = 1;
    const w = g.spawnUndead('werewolf', at(0).x, at(0).y, -1);
    w.targetKind = 'body';
    Downed.update(g, 0.01);
    expect(g.warned.has(w.id)).toBe(true);
    expect(g.heroBeset).not.toBeNull();
  });

  test('そばに騎士しかいなければ、NPC の騎士の体が「後ろだ」と叫ぶ', () => {
    const g = setup();
    for (const p of g.residents) if (p.id !== g.heroRid) { p.x = g.body.x + 2000; p.y = g.body.y; }
    const n = Npc.create(g, g.home);
    n.x = g.body.x + 40; n.y = g.body.y;
    g.body.facing = 0;
    const z = g.spawnUndead('zombie', g.body.x - 30, g.body.y, -1);
    z.targetKind = 'body';
    g.warnT = 0;
    Downed.update(g, 0.01);
    expect(n.sayText ?? '').toContain('後ろ');
  });

  test('体のない騎士の住民は描かれないので、「後ろだ」と叫ばない', () => {
    const g = setup();
    const o = g.rOf(g.home).find((p) => p.id !== g.heroRid && p.age >= 15 && p.inside == null)!;
    for (const p of g.residents) if (p.id !== g.heroRid && p !== o) { p.x = g.body.x + 2000; p.y = g.body.y; }
    o.job = 'knight';
    g.npcs = g.npcs.filter((n) => n.rid !== o.id);
    o.x = g.body.x + 40; o.y = g.body.y;
    g.body.facing = 0;
    const z = g.spawnUndead('zombie', g.body.x - 30, g.body.y, -1);
    z.targetKind = 'body';
    g.warnT = 0;
    Downed.update(g, 0.01);
    expect(o.sayText ?? '').not.toContain('後ろ');
  });

  test('屍者に囲まれた主人公のそばには、守り手が助けに入る所ができる', () => {
    const g = setup();
    for (let i = 0; i < 3; i++) g.spawnUndead('zombie', g.body.x + Math.cos(i * 2) * 20, g.body.y + Math.sin(i * 2) * 20, -1);
    Downed.update(g, 0.01);
    expect(g.heroBeset).not.toBeNull();
    g.undead = [];
    Downed.update(g, 0.01);
    expect(g.heroBeset).toBeNull();
  });
});

describe('倒れ伏した姿の向き', () => {
  // 立った姿は前（鼻の側）が +y で、倒れ伏した姿も立った姿と同じ向きで描く（renderer.ts）。頭が +y なら、頭から這い進む。
  test('頭を立った姿の前（+y）の側に置く', async () => {
    const { resident } = await import('../../src/art/stack/resident');
    const { Part } = await import('../../src/art/stack/kit');
    const l = { sex: 'm', age: 'adult', job: 'farmer', hair: 0, skin: 0, cloth: 0 } as never;
    // 部位ごとの y の平均。
    const meanY = (m: ReturnType<typeof resident>, parts: number[]) => {
      let s = 0, n = 0;
      for (let i = 0; i < m.part.length; i++) if (m.mat[i] && parts.includes(m.part[i])) { s += Math.floor(i / m.w) % m.d; n++; }
      return s / n;
    };
    for (const f of [0, 1]) {
      const m = resident(l, 'fallen', f);
      expect(meanY(m, [Part.Head])).toBeGreaterThan(meanY(m, [Part.LegR, Part.LegL]) + 10);
    }
  });
});

test('倒れた順によらず住民の順に救助し、読み込み・蘇生・死亡を一覧に反映する', () => {
  const g = setup();
  const [a, b] = addAdults(g, g.home, 2);
  expect(g.downedResidents).toHaveLength(0);
  Downed.fall(g, b, 'zombie');
  Downed.fall(g, a, 'zombie');
  expect(g.downedResidents).toEqual([a, b]);
  const h = reload(g);
  expect(h.downedResidents.map(r => r.id)).toEqual([a.id, b.id]);
  Downed.raise(h, h.resident(a.id)!, b.id);
  expect(h.downedResidents.map(r => r.id)).toEqual([b.id]);
  Residents.hurtResident(h, h.resident(b.id)!, 1, 'zombie');
  expect(h.downedResidents).toHaveLength(0);
});
