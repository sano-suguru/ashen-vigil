// 人の側の戦い方（設計書 §47）：狙う敵を選ぶ・予兆を見て弾くか跳び退くか盾で受ける・まわりを分け合い、技の高い人は構えの後ろへ回り込む・
// 技と傷で振りの間が変わる。住民の守り手と騎士が同じ決め方で戦う。乱数を振るのは予兆ごとの応じ方だけ（§44）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Brawl from '../../src/game/brawl';
import * as Watch from '../../src/game/watch';
import * as Downed from '../../src/game/downed';
import * as Residents from '../../src/game/residents';
import * as Npc from '../../src/game/npc';
import * as UndeadSys from '../../src/game/undead';
import { chapelOf } from '../../src/game/settlement';
import { GEAR } from '../../src/game/expedition';
import { residentPassable, wallBetween } from '../../src/world/nav';
import { GRID_W } from '../../src/game/constants';
import { N_BUILDING } from '../../src/world/world';
import { COMBO, GUARD_BITE, HIT, STAMINA, armsOf, bodyOf, chainGap, dodgeChance, fresh, nextStep, parryChance, recover, spend } from '../../src/game/arms';
import { addAdults, fencedOf, jumpToDawn, jumpToDusk, knightOf, newGame, noRaids, run, teleport } from '../helpers/game';

/** 主人公のそばの（住民を一人ずつ動かす）柵の村。夜の襲撃は止める。 */
function village(g: Game): Settlement {
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, 4);
  teleport(g, s.x, s.y);
  run(g, 1);
  return s;
}

/** p のまわりで、立てる所（柵の内の開けた地面）を探す。 */
function openSpot(g: Game, s: Settlement, room = 40): { x: number; y: number } {
  const ok = (x: number, y: number) => residentPassable(g.world, g.world.cellOf(x, y));
  for (let d = 20; d < 200; d += 8) {
    for (let a = 0; a < Math.PI * 2; a += 0.4) {
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      let all = true;
      for (let b = 0; b < Math.PI * 2 && all; b += Math.PI / 4) all = ok(x + Math.cos(b) * room, y + Math.sin(b) * room) && ok(x + Math.cos(b) * room / 2, y + Math.sin(b) * room / 2);
      if (all && ok(x, y)) return { x, y };
    }
  }
  throw new Error('開けた地面がない');
}

const me = (x: number, y: number, id = 1, kind: 'resident' | 'npc' = 'resident'): Brawl.Fighter => ({ kind, id, x, y });

describe('狙う敵を選ぶ（§47）', () => {
  test('倒れた者を襲っている敵を、自分のそばの敵より先に狙う', () => {
    const g = newGame();
    const s = village(g);
    const down = g.rOf(s).find((o) => o.age >= 15 && o.id !== g.heroRid)!;
    Downed.fall(g, down, 'zombie');
    expect(down.down).toBeTruthy();
    const near = UndeadSys.spawn(g, 'zombie', s.x + 20, s.y, -1);
    const far = UndeadSys.spawn(g, 'zombie', s.x + 90, s.y, -1);
    far.targetKind = 'resident'; far.targetId = down.id;
    near.targetKind = 'none';
    const m = me(s.x, s.y, -5);
    expect(Brawl.aimScore(g, far, m, 0, -1, 90)).toBeLessThan(Brawl.aimScore(g, near, m, 0, -1, 20));
  });

  test('盾をこちらに向けた骸骨兵は、回り込めない技の人には後回しで、技の高い人には後回しにしない', () => {
    const g = newGame();
    const sk = UndeadSys.spawn(g, 'skeleton', 100, 100, -1);
    sk.heading = Math.PI; // 左（こちら）を向く
    sk.targetKind = 'none';
    const m = me(60, 100);
    const low = Brawl.aimScore(g, sk, m, 0, -1, 40), high = Brawl.aimScore(g, sk, m, 90, -1, 40);
    expect(low - high).toBeCloseTo(Brawl.AIM.guarded);
    // 構えが崩れていれば、技が低くても先に狙う。
    sk.staggerT = 1; sk.guard = 0;
    expect(Brawl.aimScore(g, sk, m, 0, -1, 40)).toBeLessThan(40);
  });

  test('いま狙っている敵は、ほぼ同じ近さの敵が出たくらいでは変えない', () => {
    const g = newGame();
    const a = UndeadSys.spawn(g, 'zombie', 0, 0, -1), b = UndeadSys.spawn(g, 'zombie', 0, 0, -1);
    a.targetKind = b.targetKind = 'none';
    const m = me(0, 0);
    expect(Brawl.aimScore(g, a, m, 0, a.id, 32)).toBeLessThan(Brawl.aimScore(g, b, m, 0, a.id, 30));
  });
});

describe('予兆を見て応じる（§47）', () => {
  test('気づくまでの間は技が高いほど短く、気づく前と振り下ろした後は気づかない', () => {
    const g = newGame();
    expect(Brawl.reactOf(g, 90, 0, 0)).toBeLessThan(Brawl.reactOf(g, 0, 0, 0));
    const z = UndeadSys.spawn(g, 'zombie', 10, 0, -1);
    const m = me(0, 0, 7);
    z.targetKind = 'resident'; z.targetId = 7; z.winding = true;
    const react = Brawl.reactOf(g, 90, 0, 0);
    z.attackT = react - 0.01;
    expect(Brawl.threatOf(g, m, 90)).toBeNull();
    z.attackT = react + 0.01;
    expect(Brawl.threatOf(g, m, 90)).toBe(z);
    // 技 0 の人は、屍者の振りかぶりには振り下ろしまでに気づけない。
    expect(Brawl.reactOf(g, 0, 0, 0)).toBeGreaterThanOrEqual(UndeadSys.USTATS.zombie.wind);
    // ほかの者を狙う振りかぶりは、自分には数えない。
    z.targetId = 8;
    expect(Brawl.threatOf(g, m, 90)).toBeNull();
  });

  /**
   * 夜番の一人を持ち場で骸骨兵一体と向き合わせ、sec 秒の間に打たれた回数を返す（夜番は倒れないよう体力を保つ）。
   * 弾く・跳ぶは乱数で決まるので、trial ごとに乱数の並びをずらして何度か試す。
   */
  function blows(skill: number, sec: number, trial: number): number {
    const g = newGame();
    for (let i = 0; i < trial * 5; i++) g.rng.next();
    const s = village(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'watchman')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 3000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    run(g, 0.5);
    if (r.inside != null) Residents.leave(g, r);
    // 持ち場で、柵に沿う向き（内でも外でもない横）に置く（下がる先が柵に塞がれないように）。
    const at = Watch.postOf(g, s, r);
    const ox = at.x - s.x, oy = at.y - s.y, l = Math.hypot(ox, oy);
    r.x = at.x; r.y = at.y; r.hp = 1000; r.skills = { ...r.skills, fight: skill };
    const z = UndeadSys.spawn(g, 'skeleton', at.x - (oy / l) * 16, at.y + (ox / l) * 16, -1);
    z.hp = z.maxHp = 9999;
    let n = 0, h = r.hp;
    run(g, sec, { each: () => { z.targetKind = 'resident'; z.targetId = r.id; if (r.hp < h) n++; r.hp = h = 1000; } });
    return n;
  }

  test('骸骨兵と向き合うと、技の高い夜番は振りかぶりに気づいて弾くか跳ぶか盾で受け、技の低い夜番より打たれない', () => {
    let low = 0, high = 0;
    for (let t = 0; t < 6; t++) { low += blows(0, 10, t); high += blows(95, 10, t); }
    expect(low).toBeGreaterThan(0);
    expect(high).toBeLessThan(low);
  });
});

describe('まわりを分け合い、回り込む（§47）', () => {
  test('同じ敵に寄る味方のいる向きを避けて寄る', () => {
    const g = newGame();
    const z = UndeadSys.spawn(g, 'zombie', 0, 0, -1);
    z.targetKind = 'none';
    const ap = Brawl.approach(z, me(-30, 1), 0, [{ x: -26, y: 0 }], 26);
    const a = Math.atan2(ap.y, ap.x), ao = Math.PI;
    expect(Math.abs(Math.atan2(Math.sin(a - ao), Math.cos(a - ao)))).toBeGreaterThan(0.5);
    expect(ap.flank).toBe(false);
  });

  test('盾をこちらに向けた骸骨兵に狙われていなければ、技の高い人は背の側へ回り込み、技の低い人と狙われている人は回らない', () => {
    const g = newGame();
    const sk = UndeadSys.spawn(g, 'skeleton', 0, 0, -1);
    sk.heading = Math.PI; // こちら（左）を向く
    sk.targetKind = 'resident'; sk.targetId = 99;
    const high = Brawl.approach(sk, me(-26, 0), 90, [], 26);
    expect(high.flank).toBe(true);
    // 一度に回る角は限られ、敵の体を抜けずに横を回る。
    expect(Math.abs(high.y)).toBeGreaterThan(10);
    expect(Brawl.approach(sk, me(-26, 0), 10, [], 26).flank).toBe(false);
    sk.targetId = 1;
    expect(Brawl.approach(sk, me(-26, 0, 1), 90, [], 26).flank).toBe(false);
  });
});

describe('振りの間（§47）', () => {
  test('技が高いほど短く、深手で長い', () => {
    expect(Brawl.swingGap(1.25, 90, false)).toBeLessThan(Brawl.swingGap(1.25, 0, false));
    expect(Brawl.swingGap(1.25, 50, true)).toBeGreaterThan(Brawl.swingGap(1.25, 50, false));
  });
});

describe('騎士（§47）', () => {
  test('騎士は、近くの敵より倒れた住民を襲う敵へ向かう', () => {
    const g = newGame();
    const s = village(g);
    const n = knightOf(g, s)!;
    expect(n).toBeTruthy();
    jumpToDusk(g);
    g.undead.length = 0;
    const at = openSpot(g, s, 30);
    n.x = at.x; n.y = at.y; n.hp = n.maxHp;
    const down = g.rOf(s).find((o: Resident) => o.age >= 15 && o.id !== g.heroRid && o.id !== n.rid)!;
    if (down.inside != null) down.inside = null;
    down.x = at.x - 70; down.y = at.y;
    Downed.fall(g, down, 'zombie');
    const near = UndeadSys.spawn(g, 'zombie', at.x + 45, at.y, -1);
    const far = UndeadSys.spawn(g, 'zombie', at.x - 70, at.y + 12, -1);
    for (const z of [near, far]) { z.hp = z.maxHp = 9999; z.cooldown = 99; }
    const hold = { each: () => { near.x = at.x + 45; near.y = at.y; far.x = at.x - 70; far.y = at.y + 12; far.targetKind = 'resident'; far.targetId = down.id; near.targetKind = 'none'; near.cooldown = 99; far.cooldown = 99; } };
    run(g, 2, hold);
    expect(Math.hypot(n.x - far.x, n.y - far.y)).toBeLessThan(Math.hypot(n.x - near.x, n.y - near.y));
  });
  /** 柵の内の開けた所に騎士を立たせ、夜にする（ほかの敵は消し、主人公は聖堂に入れる）。 */
  function knightAlone(): { g: Game; s: Settlement; n: NonNullable<ReturnType<typeof knightOf>>; at: { x: number; y: number } } {
    const g = newGame();
    const s = village(g);
    const n = knightOf(g, s)!;
    jumpToDusk(g);
    g.undead.length = 0;
    g.body.inside = chapelOf(g, s)!.id;
    const at = openSpot(g, s, 30);
    n.x = at.x; n.y = at.y; n.hp = n.maxHp;
    return { g, s, n, at };
  }

  test('技の高い騎士は、自分を狙う屍者の振りかぶりに気づいて跳び退き、空振りさせる（主人公と同じスタミナを使う）', () => {
    const { g, n, at } = knightAlone();
    const r = Npc.residentOf(g, n)!;
    r.skills = { ...r.skills, fight: 95 };
    const z = UndeadSys.spawn(g, 'zombie', at.x + 16, at.y, -1);
    z.hp = z.maxHp = 9999;
    z.targetKind = 'npc'; z.targetId = n.id; z.winding = true; z.attackT = 0; z.cooldown = 0;
    // この振りかぶりは弾かずに跳ぶと決めておく（どう応じるかは乱数で決まる。弾く方は「パリィ」のテストで見る）。
    g.parryPlan.set(`n${n.id}`, { last: -1e9, plans: [{ foe: z.id, start: Residents.nowOf(g), parry: false, dodge: true, end: Residents.nowOf(g) + 9 }] });
    const hp = n.hp;
    // 斬らせず（斬れば屍者が怯んで振りかぶりが止む）、下がるかだけを見る。
    run(g, UndeadSys.USTATS.zombie.wind + 0.1, { each: () => { n.cooldown = 99; z.x = at.x + 16; z.y = at.y; if (!z.winding) z.cooldown = 99; } });
    expect(n.hp).toBe(hp);
    expect(Math.hypot(n.x - z.x, n.y - z.y)).toBeGreaterThan(UndeadSys.USTATS.zombie.range + 6);
    expect(n.stamina).toBeLessThan(bodyOf('knight', 30).stamina);
  });

  test('騎士は、ほかの者を狙って盾をこちらに向けた骸骨兵の、背の側へ回り込む', () => {
    const { g, n, at } = knightAlone();
    const sk = UndeadSys.spawn(g, 'skeleton', at.x + 24, at.y, -1);
    sk.hp = sk.maxHp = 9999;
    const hold = { each: () => { sk.x = at.x + 24; sk.y = at.y; sk.heading = Math.PI; sk.targetKind = 'resident'; sk.targetId = 99999; sk.cooldown = 99; sk.winding = false; } };
    run(g, 2, hold);
    // 盾の向き（左）から離れ、横か背の側にいる。
    const a = Math.atan2(n.y - sk.y, n.x - sk.x);
    expect(Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)))).toBeGreaterThan(1.2);
  });
});

describe('パリィ（§44・§47）', () => {
  test('弾きにいく確率は、技が高いほど・気づいてからの余裕があるほど高く、深手では低い。乱数で選ぶ重みは原因から決まり、いつも弾くことはない', () => {
    expect(parryChance(90, 0.3, false)).toBeGreaterThan(parryChance(20, 0.3, false));
    expect(parryChance(60, 0.4, false)).toBeGreaterThan(parryChance(60, 0.05, false));
    expect(parryChance(60, 0.3, true)).toBeLessThan(parryChance(60, 0.3, false));
    expect(parryChance(100, 9, false)).toBeLessThan(1);
    expect(parryChance(0, 0, true)).toBeGreaterThan(0);
  });

  test('弾くかどうかは、一つの振りかぶりに一度だけ決め、振りかぶりが変われば決め直す。弾けない敵には弾きにいかない', () => {
    const g = newGame();
    const z = UndeadSys.spawn(g, 'zombie', 10, 0, -1);
    z.winding = true; z.attackT = 0.3;
    const m = me(0, 0, 7);
    const first = Brawl.willParry(g, m, z, 90, false);
    for (let i = 0; i < 50; i++) expect(Brawl.willParry(g, m, z, 90, false)).toBe(first);
    // 振りかぶりを何度もやり直せば、弾く時も下がる時もある。
    const seen = new Set<boolean>();
    for (let i = 0; i < 60; i++) {
      g.clock.t += 2; // 前に弾いてからの間が明けた、新しい振りかぶり
      seen.add(Brawl.willParry(g, m, z, 90, false));
    }
    expect(seen.size).toBe(2);
    const horse = UndeadSys.spawn(g, 'horse', 10, 0, -1);
    horse.winding = true; horse.attackT = 0.3;
    for (let i = 0; i < 30; i++) { g.clock.t += 2; expect(Brawl.willParry(g, me(0, 0, 8), horse, 100, false)).toBe(false); }
  });

  test('二体に続けて振りかぶられても、振りかぶりごとに一度だけ決め、弾こうと構えている間は構えを解かない', () => {
    const g = newGame();
    const a = UndeadSys.spawn(g, 'zombie', 10, 0, -1), b = UndeadSys.spawn(g, 'zombie', -10, 0, -1);
    const m = me(0, 0, 7);
    let rolls = 0;
    const chance = g.rng.chance.bind(g.rng);
    g.rng.chance = (p: number) => { rolls++; return chance(p); };
    try {
      for (let i = 0; i < 40; i++) {
        g.clock.t += 2; // 前の振りかぶりは終わり、a と b が少しずれて振りかぶり直す
        a.winding = true; a.attackT = 0.3; b.winding = true; b.attackT = 0.1;
        const before = rolls;
        const pa = Brawl.willParry(g, m, a, 90, false);
        const pb = Brawl.willParry(g, m, b, 90, false);
        // 交互に何度聞かれても、決めは変わらず、乱数は増えない。
        for (let k = 0; k < 10; k++) { expect(Brawl.willParry(g, m, a, 90, false)).toBe(pa || pb); expect(Brawl.willParry(g, m, b, 90, false)).toBe(pa || pb); }
        expect(rolls - before).toBeLessThanOrEqual(4); // 振りかぶりごとに、弾くかと跳ぶかの二つまで
        // a を弾こうと構えていれば、b の振りかぶりにも構えたまま（乱数は振らない）。
        if (pa) expect(rolls - before).toBe(1);
      }
    } finally { delete (g.rng as { chance?: unknown }).chance; }
  });

  /** 柵の内の開けた所の騎士と、騎士を狙って振りかぶる屍者（斬り返させない）。 */
  function knightFacing(parry: boolean) {
    const g = newGame();
    const s = village(g);
    const n = knightOf(g, s)!;
    jumpToDusk(g);
    g.undead.length = 0;
    g.body.inside = chapelOf(g, s)!.id;
    const at = openSpot(g, s, 30);
    n.x = at.x; n.y = at.y; n.hp = n.maxHp;
    const z = UndeadSys.spawn(g, 'zombie', at.x + 16, at.y, -1);
    z.hp = z.maxHp = 9999;
    z.targetKind = 'npc'; z.targetId = n.id; z.winding = true; z.attackT = 0; z.cooldown = 0;
    g.parryPlan.set(`n${n.id}`, { last: -1e9, plans: [{ foe: z.id, start: Residents.nowOf(g), parry, dodge: false, end: Residents.nowOf(g) + 9 }] });
    return { g, n, z, at };
  }

  test('弾くと決めた騎士は、跳ばずに構えて待ち、正面から受けた一撃を弾く：傷を受けず、屍者はよろめき、騎士はすぐ斬り返せる', () => {
    const { g, n, z, at } = knightFacing(true);
    const hp = n.hp;
    let stance = false;
    run(g, UndeadSys.USTATS.zombie.wind + 0.1, { each: () => { if (n.action === 'none') n.cooldown = 99; z.x = at.x + 16; z.y = at.y; if (Brawl.parrying(g, { kind: 'npc', id: n.id, x: n.x, y: n.y })) stance = true; }, until: () => !z.winding });
    expect(stance).toBe(true);
    expect(n.hp).toBe(hp);
    expect(Math.hypot(n.x - at.x, n.y - at.y)).toBeLessThan(4); // 下がらない
    expect(z.staggerT).toBeGreaterThan(0);
    expect(n.cooldown).toBe(0);
  });

  test('弾くと決めても、背を向けていれば弾けない。前の振りかぶりで決めた構えでは弾けない', () => {
    const { g, n, z } = knightFacing(true);
    const m = { kind: 'npc' as const, id: n.id, x: n.x, y: n.y };
    const toward = Math.atan2(z.y - n.y, z.x - n.x);
    expect(Brawl.parryBlow(g, z, m, toward + Math.PI)).toBe(false);
    expect(z.staggerT).toBe(0);
    z.attackT = 3; // 振りかぶり直した（決めた時の振りかぶりではない）
    expect(Brawl.parryBlow(g, z, m, toward)).toBe(false);
    z.attackT = 0;
    expect(Brawl.parryBlow(g, z, m, toward)).toBe(true);
    expect(z.staggerT).toBeGreaterThan(0);
  });

  test('弾くと決めた守り手は、正面から受けた一撃を盾で弾く', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'watchman')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 3000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    run(g, 0.5);
    if (r.inside != null) Residents.leave(g, r);
    const at = Watch.postOf(g, s, r);
    r.x = at.x; r.y = at.y; r.hp = 100; r.skills = { ...r.skills, fight: 80 };
    const z = UndeadSys.spawn(g, 'zombie', at.x + 16, at.y, -1);
    z.hp = z.maxHp = 9999;
    // 気づく所まで振りかぶりを進め、その振りかぶりは弾くと決めておく。
    z.targetKind = 'resident'; z.targetId = r.id; z.winding = true; z.cooldown = 0;
    z.attackT = Brawl.reactOf(g, 80, r.x, r.y) + 0.01;
    g.parryPlan.set(`r${r.id}`, { last: -1e9, plans: [{ foe: z.id, start: Residents.nowOf(g) - z.attackT, parry: true, dodge: false, end: Residents.nowOf(g) + 9 }] });
    run(g, UndeadSys.USTATS.zombie.wind, { each: () => { z.x = at.x + 16; z.y = at.y; z.targetKind = 'resident'; z.targetId = r.id; }, until: () => !z.winding });
    expect(r.hp).toBe(100);
    expect(z.staggerT).toBeGreaterThan(0);
  });
});

describe('連撃（§44）', () => {
  test('人の側の連撃は、中の段を詰め、最後の段の後は一振りずつの間に戻る', () => {
    for (const wk of ['sword', 'spear', 'stick', 'tool'] as const) {
      const steps = COMBO[wk];
      expect(chainGap(steps, steps.length - 1, 1)).toBe(1);
      for (let i = 0; i < steps.length - 1; i++) expect(chainGap(steps, i, 1)).toBeLessThan(1);
    }
  });

  test('スタミナは主人公と同じ決まり：振るたびに使い、尽きれば振れず、少し待つと戻る。満ちれば持たない', () => {
    const o: { stamina?: number; staminaDelay?: number } = {};
    const max = bodyOf('watchman', 30).stamina;
    expect(fresh(o)).toBe(true);
    let n = 0;
    while (fresh(o) && n < 20) { spend(o, max, STAMINA.attack * COMBO.sword[n % 3].cost); n++; }
    expect(n).toBeGreaterThanOrEqual(3); // 剣の三連撃は通せる
    expect(n).toBeLessThan(20);
    recover(o, max, STAMINA.delay / 2);
    expect(fresh(o)).toBe(false); // 使ってすぐは戻らない
    for (let t = 0; t < 10; t += 0.1) recover(o, max, 0.1);
    expect(o.stamina).toBeUndefined();
    expect(fresh(o)).toBe(true);
  });

  test('住民も主人公と同じ体の大きさで傷を受ける（同じ一撃が、体の大きさに対して同じだけ効く）', () => {
    const g = newGame();
    const s = village(g);
    const r = g.rOf(s).find((o) => o.age >= 15 && o.job !== 'watchman' && o.id !== g.heroRid)!;
    r.hp = 100;
    Residents.hurtResident(g, r, 6, 'skeleton');
    expect(100 - r.hp).toBeCloseTo(6 * 100 / bodyOf(r.job, r.age).hp);
  });

  test('間が明けてすぐなら次の段、最後の段の後と間が空いたら初めから', () => {
    const steps = COMBO.sword;
    expect(nextStep(steps, undefined, undefined, 0)).toBe(0);
    expect(nextStep(steps, 0, 5, 4)).toBe(1);
    expect(nextStep(steps, 1, 5, 4)).toBe(2);
    expect(nextStep(steps, 2, 5, 4)).toBe(0);
    expect(nextStep(steps, 0, 5, 6)).toBe(0);
  });

  test('住民の手にする物は主人公と同じ決まり：見張りは槍の二連、務めの道具のない者は棒の二連、ほかは連撃のない仕事道具', () => {
    expect(armsOf('watchman', 30).kind).toBe('spear');
    expect(armsOf('none', 30).kind).toBe('stick');
    expect(armsOf('farmer', 30).kind).toBe('tool');
    expect(armsOf('watchman', 12).kind).toBe('stick');
  });

  test('見張りは槍の二連で突き、二段目は深く強く突く', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'watchman')!;
    r.job = 'watchman';
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 3000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    run(g, 0.5);
    if (r.inside != null) Residents.leave(g, r);
    g.watchPerch.delete(r.id);
    const at = Watch.postOf(g, s, r);
    r.x = at.x; r.y = at.y; r.hp = 100;
    const z = UndeadSys.spawn(g, 'zombie', at.x + 20, at.y, -1);
    z.hp = z.maxHp = 99999;
    const steps: number[] = [], dealt: number[] = [];
    let was = 0, hp = z.hp;
    run(g, 8, { each: () => {
      z.x = at.x + 20; z.y = at.y; z.cooldown = 99; z.winding = false; z.staggerT = 0; z.kbX = 0; z.kbY = 0;
      if (r.attackT > 0 && was <= 0) steps.push(r.combo ?? 0);
      was = r.attackT;
      if (z.hp < hp) { dealt.push(hp - z.hp); hp = z.hp; }
      r.hp = 100;
    } });
    expect(steps.length).toBeGreaterThanOrEqual(4);
    expect(steps.slice(0, 4)).toEqual([0, 1, 0, 1]);
    expect(dealt[1]).toBeGreaterThan(dealt[0]);
  });

  test('騎士は剣の三連撃を振り、三段目の薙ぎは正面の敵をまとめて斬る', () => {
    const g = newGame();
    const s = village(g);
    const n = knightOf(g, s)!;
    jumpToDusk(g);
    g.undead.length = 0;
    g.body.inside = chapelOf(g, s)!.id;
    const at = openSpot(g, s, 30);
    n.x = at.x; n.y = at.y; n.hp = n.maxHp; n.facing = 0;
    const a = UndeadSys.spawn(g, 'zombie', at.x + 22, at.y - 10, -1), b = UndeadSys.spawn(g, 'zombie', at.x + 22, at.y + 10, -1);
    for (const z of [a, b]) { z.hp = z.maxHp = 9999; }
    const steps: number[] = [];
    let was = n.action;
    run(g, 6, { each: () => {
      a.x = at.x + 22; a.y = at.y - 10; b.x = at.x + 22; b.y = at.y + 10;
      for (const z of [a, b]) { z.cooldown = 99; z.winding = false; z.targetKind = 'npc'; z.targetId = n.id; }
      n.stamina = undefined; // 段の並びだけを見る（スタミナ切れで切れるのは別のテスト）
      if (n.action === 'attack' && was !== 'attack') steps.push(n.combo ?? 0);
      was = n.action;
    } });
    expect(steps.slice(0, 6)).toEqual([0, 1, 2, 0, 1, 2]);
    // スタミナが尽きれば振れない。
    n.action = 'none'; n.cooldown = 0; n.stamina = STAMINA.min - 1; n.staminaDelay = 99;
    run(g, 0.5, { each: () => { a.x = at.x + 22; a.y = at.y - 10; b.x = at.x + 22; b.y = at.y + 10; for (const z of [a, b]) { z.cooldown = 99; z.winding = false; } } });
    expect(n.action).toBe('none');
    // 三段目の薙ぎ：一振りで二体とも斬る。
    const ha = a.hp, hb = b.hp;
    n.combo = 2; n.action = 'attack'; n.actionT = 0.27; n.hitDone = false; n.facing = 0;
    run(g, 0.05, { each: () => { a.x = at.x + 22; a.y = at.y - 10; b.x = at.x + 22; b.y = at.y + 10; } });
    expect(a.hp).toBeLessThan(ha);
    expect(b.hp).toBeLessThan(hb);
  });
});

describe('道の見つからない敵（§46）', () => {
  /** 柵の村の夜番を一人、持ち場の近くの開けた所に立たせる。f1・f2 は持ち場をはさんで夜番から遠い所と、持ち場の横の所（どちらも開けている）。 */
  function scene() {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'watchman' && o.job !== 'carpenter')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 3000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    run(g, 0.5);
    if (r.inside != null) Residents.leave(g, r);
    r.hp = 1000; r.skills = { ...r.skills, fight: 0 };
    // 持ち場の近くの開けた所に、届かない敵・届く敵・夜番を置く（届かない敵は、回り込む所へ寄るのでなく、敵へまっすぐ道を引く遠さ）。
    const at = Watch.postOf(g, s, r);
    const w = g.world;
    const open = (x: number, y: number) => {
      for (let dy = -8; dy <= 8; dy += 4) for (let dx = -8; dx <= 8; dx += 4) if (!residentPassable(w, w.cellOf(x + dx, y + dy))) return false;
      return true;
    };
    // 夜番から敵への道筋の上も、ひとマスずつ立てる所（寄る先が家にかからないように）。
    const clear = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      for (let t = 0; t <= 1; t += 0.05) if (!residentPassable(w, w.cellOf(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t))) return false;
      return !wallBetween(w, a.x, a.y, b.x, b.y);
    };
    let f1 = null as { x: number; y: number } | null, f2 = f1, f0 = f1;
    for (let a = 0; a < Math.PI * 2 && !f1; a += 0.1) for (const sg of [1, -1]) {
      if (f1) break;
      const cx = Math.cos(a), cy = Math.sin(a);
      const q1 = { x: at.x + cx * 60, y: at.y + cy * 60 }, q2 = { x: at.x - sg * cy * 60, y: at.y + sg * cx * 60 }, q0 = { x: at.x - cx * 40, y: at.y - cy * 40 };
      if (open(q1.x, q1.y) && open(q2.x, q2.y) && open(q0.x, q0.y) && clear(q0, q1) && clear(q0, q2)) { f1 = q1; f2 = q2; f0 = q0; }
    }
    expect(f1, '持ち場のそばの開けた所').toBeTruthy();
    r.x = f0!.x; r.y = f0!.y;
    return { g, s, r, f0: f0!, f1: f1!, f2: f2! };
  }

  /**
   * (x, y) のマスのまわり（2 マス離れた一回り）を建物のマスで囲む（柵と家に挟まれた袋と同じ）。陸の連結成分は建物と柵を見ずに数える（baseNav）ので、
   * 本物の袋と同じく陸の連結成分では袋と分からず、経路探索は上限まで探す。戻す関数を返す。
   */
  function boxIn(g: Game, x: number, y: number): () => void {
    const w = g.world, c = w.cellOf(x, y), cx = c % GRID_W, cy = (c / GRID_W) | 0;
    const ring: { k: number; v: number }[] = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) continue;
      const k = cx + dx + (cy + dy) * GRID_W;
      ring.push({ k, v: w.nav[k] });
      w.nav[k] = N_BUILDING;
    }
    w.navVersion++;
    return () => { for (const { k, v } of ring) w.nav[k] = v; w.navVersion++; };
  }

  test('寄る道が見つからない敵は、経路探索を上限で打ち切って少しの間狙わず、届く別の敵へ向かう。間が過ぎればまた狙い、夜明けに忘れる', () => {
    const { g, s, r, f1, f2 } = scene();
    const q1 = f1, q2 = f2;
    const unbox = boxIn(g, q1.x, q1.y);
    const z1 = UndeadSys.spawn(g, 'zombie', q1.x, q1.y, -1), z2 = UndeadSys.spawn(g, 'zombie', q2.x, q2.y, -1);
    z1.hp = z1.maxHp = z2.hp = z2.maxHp = 9999;
    // 届く敵は、はじめは持ち場から遠くに置いておく（まず届かない敵へ寄ろうとさせる）。
    let p2 = { x: s.x + 3000, y: s.y };
    const pin = () => { for (const [z, p] of [[z1, q1], [z2, p2]] as const) { z.x = p.x; z.y = p.y; z.targetKind = 'none'; } r.hp = 1000; };
    try {
      // 最初のフレームで寄る道を探し、上限で打ち切って、その敵を狙わなくなる。
      // （柵の内に入った敵には警鐘が鳴り、ほかの夜番は警鐘の所へ歩くので、経路探索のマスの数はこの人のものだけを見られない。）
      pin();
      g.update(1 / 60, null);
      expect(g.watchFoeSkip.get(r.id)?.has(z1.id)).toBe(true);
      expect(g.watchFoe.has(r.id)).toBe(false);
      run(g, 0.5, { each: pin });
      expect(g.watchFoe.has(r.id)).toBe(false);
      // 狙わない間は、届く敵へ向かう。
      p2 = q2;
      run(g, 2, { each: pin });
      expect(g.watchFoe.get(r.id)).toBe(z2.id);
      expect(Math.hypot(r.x - q2.x, r.y - q2.y)).toBeLessThan(40);
    } finally {
      // 囲みを解く（死霊が袋から出てきたのと同じ。テストが途中で落ちても、世界の歩行グリッドを戻す）。
      unbox();
    }
    // 囲みが解け、届く敵がいなくなっても、間が過ぎるまでは狙わず、過ぎた後にまた狙って向かう。
    const until = g.watchFoeSkip.get(r.id)!.get(z1.id)!;
    g.undead.splice(g.undead.indexOf(z2), 1);
    // 間の内でも、槍の間合いまで来た敵は狙う（§46）。持ち場へ戻る道筋がたまたま敵のそばを通ると、そこで狙うことがある。
    let early = false, aimedNear = false;
    run(g, 8, {
      each: () => {
        z1.x = q1.x; z1.y = q1.y; z1.targetKind = 'none'; r.hp = 1000;
        if (Residents.nowOf(g) < until && g.watchFoe.get(r.id) === z1.id && !aimedNear) {
          if (Math.hypot(r.x - q1.x, r.y - q1.y) < 34) aimedNear = true;
          else early = true;
        }
      },
      until: () => {
        const near = g.watchFoe.get(r.id) === z1.id && Math.hypot(r.x - q1.x, r.y - q1.y) < 40;
        if (near && Residents.nowOf(g) < until && !early) aimedNear = true;
        return near;
      },
    });
    expect(early).toBe(false);
    if (!aimedNear) expect(Residents.nowOf(g)).toBeGreaterThan(until);
    expect(g.watchFoe.get(r.id)).toBe(z1.id);
    expect(Math.hypot(r.x - q1.x, r.y - q1.y)).toBeLessThan(40);
    jumpToDawn(g);
    expect(g.watchFoeSkip.size).toBe(0);
    expect(g.watchApSkip.size).toBe(0);
  });

  test('敵のそばの寄る先へ道がないだけなら、敵はあきらめず、寄る先を使わずに敵へまっすぐ寄る', () => {
    const { g, s, r, f0, f1 } = scene();
    const dx = (f1.x - f0.x) / 100, dy = (f1.y - f0.y) / 100;
    const zp = { x: f0.x + dx * 60, y: f0.y + dy * 60 };
    expect(residentPassable(g.world, g.world.cellOf(zp.x, zp.y))).toBe(true);
    const z = UndeadSys.spawn(g, 'zombie', zp.x, zp.y, -1);
    z.hp = z.maxHp = 9999; z.targetKind = 'none';
    // 夜番が寄ろうとする先（技の低い人は、敵の手前の、味方のいない向き）だけを囲む。
    const me: Brawl.Fighter = { kind: 'resident', id: r.id, x: r.x, y: r.y };
    const ap = Brawl.approach(z, me, 0, Brawl.matesNear(g, s, z, me), 26);
    expect(ap.flank).toBe(false);
    const unbox = boxIn(g, ap.x, ap.y);
    try {
      const pin = () => { z.x = zp.x; z.y = zp.y; z.targetKind = 'none'; r.hp = 1000; };
      pin();
      g.update(1 / 60, null);
      expect(g.watchApSkip.get(r.id)?.has(z.id)).toBe(true);
      expect(g.watchFoeSkip.get(r.id)?.has(z.id) ?? false).toBe(false);
      run(g, 3, { each: pin, until: () => Math.hypot(r.x - zp.x, r.y - zp.y) < 32 });
      expect(g.watchFoe.get(r.id)).toBe(z.id);
      expect(Math.hypot(r.x - zp.x, r.y - zp.y)).toBeLessThan(32);
    } finally {
      unbox();
    }
    jumpToDawn(g);
    expect(g.watchApSkip.size).toBe(0);
  });

  test('狙わない間でも、槍の間合いまで来た敵には応じる（袋から出てきてすぐ襲ってくる敵）', () => {
    const { g, r, f1 } = scene();
    const unbox = boxIn(g, f1.x, f1.y);
    const z = UndeadSys.spawn(g, 'zombie', f1.x, f1.y, -1);
    z.hp = z.maxHp = 9999;
    let at = { x: f1.x, y: f1.y };
    const pin = () => { z.x = at.x; z.y = at.y; z.targetKind = 'none'; r.hp = 1000; };
    try {
      pin();
      g.update(1 / 60, null);
      expect(g.watchFoeSkip.get(r.id)?.has(z.id)).toBe(true);
    } finally {
      unbox();
    }
    // 間が過ぎる前に、敵が夜番のすぐそばへ出てくる。
    for (const [dx, dy] of [[16, 0], [-16, 0], [0, 16], [0, -16]]) {
      if (residentPassable(g.world, g.world.cellOf(r.x + dx, r.y + dy)) && !wallBetween(g.world, r.x, r.y, r.x + dx, r.y + dy)) { at = { x: r.x + dx, y: r.y + dy }; break; }
    }
    expect(at.x !== f1.x || at.y !== f1.y).toBe(true);
    run(g, 0.1, { each: pin });
    expect(g.watchFoeSkip.get(r.id)!.get(z.id)!).toBeGreaterThan(Residents.nowOf(g));
    expect(g.watchFoe.get(r.id)).toBe(z.id);
  });
});

describe('予兆を読んで跳び退く（§44・§47）', () => {
  test('跳ぶ確率は、技が高いほど・余裕があるほど高く、深手では低い。いつも跳べることはない', () => {
    expect(dodgeChance(90, 0.3, false)).toBeGreaterThan(dodgeChance(20, 0.3, false));
    expect(dodgeChance(60, 0.4, false)).toBeGreaterThan(dodgeChance(60, 0.05, false));
    expect(dodgeChance(60, 0.3, true)).toBeLessThan(dodgeChance(60, 0.3, false));
    expect(dodgeChance(100, 9, false)).toBeLessThan(1);
    expect(dodgeChance(0, 0, true)).toBeGreaterThan(0);
  });

  test('振りかぶりのほか、身を沈める屍犬、嘶く屍馬、縄のきしむ吊られ屍にも気づく。気づく前と一撃の後は気づかない', () => {
    const g = newGame();
    const react = Brawl.reactOf(g, 90, 0, 0);
    const m = me(0, 0, 7);
    const aim = (u: ReturnType<typeof UndeadSys.spawn>) => { u.targetKind = 'resident'; u.targetId = 7; };
    // 屍犬：身を沈めてから飛びかかる。
    const dog = UndeadSys.spawn(g, 'dog', 30, 0, -1);
    aim(dog);
    const P = UndeadSys.PACK;
    // 予兆が始まって e 秒の所に置く（身を沈め終えたら跳んでいる間）。
    const dogAt = (e: number) => { if (e < P.crouch) { dog.crouchT = P.crouch - e; dog.leapT = 0; } else { dog.crouchT = 0; dog.leapT = P.crouch + P.leap - e; } };
    dogAt(react + 0.01);
    expect(Brawl.threatOf(g, m, 90)).toBe(dog);
    dogAt(react - 0.01);
    expect(Brawl.threatOf(g, m, 90)).toBeNull();
    dog.crouchT = 0; dog.leapT = 0; // 跳び終えた後
    expect(Brawl.threatOf(g, m, 90)).toBeNull();
    g.undead.length = 0;
    // 屍馬：前脚を上げて嘶いてから突っ込む。横へ跳ばないとよけられない。
    const horse = UndeadSys.spawn(g, 'horse', 100, 0, -1);
    aim(horse);
    horse.rearT = UndeadSys.CHARGE.rear - Math.min(react + 0.01, UndeadSys.CHARGE.rear - 0.01);
    expect(Brawl.threatOf(g, m, 90)).toBe(horse);
    expect(Brawl.tellOf(horse)!.side).toBe(true);
    expect(Brawl.tellOf(horse)!.parry).toBe(false);
    g.undead.length = 0;
    // 吊られ屍：狙いを持たず、真下の近くにいる者みなに落ちる。
    const hang = UndeadSys.spawn(g, 'hanged', 10, 0, -1);
    hang.hang = true;
    hang.dropT = UndeadSys.HANG.warn - react - 0.01;
    expect(hang.dropT).toBeGreaterThan(0);
    expect(Brawl.threatOf(g, m, 90)).toBe(hang);
    expect(Brawl.threatOf(g, me(UndeadSys.HANG.r + 20, 0, 8), 90)).toBeNull();
    // 技の低い者は、短い予兆には一撃までに気づけない。
    expect(Brawl.reactOf(g, 0, 0, 0)).toBeGreaterThanOrEqual(UndeadSys.PACK.crouch + UndeadSys.PACK.leap);
  });

  test('盾で受けられない時（松明の手・下から来る根）は、跳ぶ方へ寄せる。それでもいつも跳べることはない', () => {
    expect(dodgeChance(50, 0.2, false, true)).toBeGreaterThan(dodgeChance(50, 0.2, false));
    expect(dodgeChance(100, 9, false, true)).toBeLessThan(1);
  });

  test('狙われていなくても、屍馬の突進の通り道に立っていれば気づく。通り道の外と、突進の後ろにいる者は気づかない', () => {
    const g = newGame();
    const horse = UndeadSys.spawn(g, 'horse', 0, 0, -1);
    horse.targetKind = 'resident'; horse.targetId = 99999;
    horse.dashX = 1; horse.dashY = 0;
    horse.rearT = 0.01; // 嘶き終える所（技の高い者なら気づいている）
    expect(Brawl.threatOf(g, me(80, 4, 7, 'npc'), 100)).toBe(horse);
    expect(Brawl.threatOf(g, me(80, 40, 7, 'npc'), 100)).toBeNull();
    expect(Brawl.threatOf(g, me(-60, 0, 7, 'npc'), 100)).toBeNull();
  });

  test('首切り役人の首の高さの横薙ぎには気づいて、盾で受けずに跳ぶ。振り下ろしは盾で受けられる', () => {
    const g = newGame();
    const u = UndeadSys.spawn(g, 'sourcelord', 0, 0, -1);
    u.form = 'headsman'; u.heading = 0;
    u.targetKind = 'npc'; u.targetId = 7;
    u.sweepT = 0.05; // 振りかぶりの終わり（技の高い者なら気づいている）
    expect(Brawl.threatOf(g, me(35, 0, 7, 'npc'), 100)).toBe(u);
    expect(Brawl.blockable(u)).toBe(false);
    // 狙われていない者も、薙ぐ扇の内にいれば気づく。背の側にいる者は応じない。
    expect(Brawl.threatOf(g, me(Math.cos(1.2) * 35, Math.sin(1.2) * 35, 8, 'npc'), 100)).toBe(u);
    expect(Brawl.threatOf(g, me(-35, 0, 8, 'npc'), 100)).toBeNull();
    u.sweepT = 0; u.chopT = 0.05;
    expect(Brawl.threatOf(g, me(30, 0, 7, 'npc'), 100)).toBe(u);
    expect(Brawl.blockable(u)).toBe(true);
  });

  test('穢れの樹の根は、盛り上がった土の上にいる者が気づき、盾では受けず、根の出る所から離れて跳ぶ', () => {
    const g = newGame();
    const tree = UndeadSys.spawn(g, 'tree', 0, 0, -1);
    tree.rootWarn = 0.01; tree.rootX = 40; tree.rootY = 0;
    const on = me(43, 0, 7);
    expect(Brawl.threatOf(g, on, 100)).toBe(tree);
    expect(Brawl.threatOf(g, me(90, 0, 8), 100)).toBeNull();
    expect(Brawl.blockable(tree)).toBe(false);
    expect(Brawl.dodgeDir(g, on, tree, () => true)!.x).toBeGreaterThan(0.9);
    // 根の真上に立っていれば、樹から離れる向きへ。
    expect(Brawl.dodgeDir(g, me(40, 0, 7), tree, () => true)!.x).toBeGreaterThan(0.9);
  });

  test('まっすぐ来る突進には横へ跳び、ほかの一撃には敵から離れる向きへ跳ぶ。跳ぶ所がなければ跳べない', () => {
    const g = newGame();
    const open = () => true;
    const horse = UndeadSys.spawn(g, 'horse', 100, 0, -1);
    horse.rearT = 0.3; horse.dashX = -1; horse.dashY = 0;
    const side = Brawl.dodgeDir(g, me(0, 0), horse, open)!;
    expect(Math.abs(side.x)).toBeLessThan(0.01);
    const z = UndeadSys.spawn(g, 'zombie', 10, 0, -1);
    z.winding = true; z.attackT = 0.3;
    const back = Brawl.dodgeDir(g, me(0, 0), z, open)!;
    expect(back.x).toBeLessThan(-0.9);
    // 真後ろが塞がれば斜めへ、どこも塞がれば跳べない。
    const slant = Brawl.dodgeDir(g, me(0, 0), z, (x, y) => !(x < -5 && Math.abs(y) < 8))!;
    expect(Math.abs(slant.y)).toBeGreaterThan(0.3);
    expect(Brawl.dodgeDir(g, me(0, 0), z, () => false)).toBeNull();
  });

  test('予兆ごとの応じ方は、弾く・跳ぶ・盾で受けるのどれにもなる（いつも跳べるわけではない）', () => {
    const g = newGame();
    const z = UndeadSys.spawn(g, 'zombie', 10, 0, -1);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      g.clock.t += 2;
      z.winding = true; z.attackT = 0.3;
      seen.add(Brawl.decide(g, me(0, 0, 7), z, 60, false));
    }
    expect([...seen].sort()).toEqual(['dodge', 'guard', 'parry']);
  });

  /** 柵の内の開けた所の守り手と、守り手を狙って振りかぶる屍者。その振りかぶりには跳ぶと決めておく。 */
  function guardFacing(): { g: Game; r: Resident; z: ReturnType<typeof UndeadSys.spawn>; zAt: { x: number; y: number } } {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'watchman')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 3000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    run(g, 0.5);
    if (r.inside != null) Residents.leave(g, r);
    // 持ち場で、柵に沿う向き（内でも外でもない横）から振りかぶらせる（跳ぶ先が柵に塞がれないように）。
    const at = Watch.postOf(g, s, r);
    const ox = at.x - s.x, oy = at.y - s.y, l = Math.hypot(ox, oy);
    r.x = at.x; r.y = at.y; r.hp = 100; r.skills = { ...r.skills, fight: 80 };
    const z = UndeadSys.spawn(g, 'zombie', at.x - (oy / l) * 16, at.y + (ox / l) * 16, -1);
    const zx = z.x, zy = z.y;
    z.hp = z.maxHp = 9999;
    z.targetKind = 'resident'; z.targetId = r.id; z.winding = true; z.cooldown = 0;
    z.attackT = Brawl.reactOf(g, 80, r.x, r.y) + 0.01;
    const start = Residents.nowOf(g) - z.attackT;
    g.parryPlan.set(`r${r.id}`, { last: -1e9, plans: [{ foe: z.id, start, parry: false, dodge: true, end: start + 9 }] });
    return { g, r, z, zAt: { x: zx, y: zy } };
  }

  test('跳ぶと決めた守り手は、主人公と同じスタミナを使って跳び退き、跳んでいる間は打たれない', () => {
    const { g, r, z, zAt } = guardFacing();
    const before = r.stamina ?? bodyOf(r.job, r.age).stamina;
    let jumped = false;
    run(g, UndeadSys.USTATS.zombie.wind, { each: () => { z.x = zAt.x; z.y = zAt.y; z.targetKind = 'resident'; z.targetId = r.id; if (r.dodge) jumped = true; }, until: () => !z.winding });
    expect(jumped).toBe(true);
    expect(r.hp).toBe(100);
    expect(r.stamina!).toBeLessThan(before);
    expect(Math.hypot(r.x - z.x, r.y - z.y)).toBeGreaterThan(UndeadSys.USTATS.zombie.range);
    // 跳び始めの間は、届いた一撃も受けない。
    r.dodge = { vx: 0, vy: 0, t: 0 };
    Residents.hurtResident(g, r, 30, 'zombie');
    expect(r.hp).toBe(100);
  });

  test('跳び終えた守り手は、その予兆の間も盾を構えた者と数えない（構えの姿にならず、スタミナの戻りも遅くならない）', () => {
    const { g, r, z, zAt } = guardFacing();
    const m = (): Brawl.Fighter => ({ kind: 'resident', id: r.id, x: r.x, y: r.y });
    let landed = false, jumped = false;
    run(g, 2, { each: () => { z.x = zAt.x; z.y = zAt.y; if (r.dodge) jumped = true; else if (jumped) landed = true; }, until: () => landed });
    expect(landed).toBe(true);
    expect(Brawl.busy(g, m())).toBe(true); // 予兆の決めは、まだ続いている
    expect(Brawl.guarding(g, m())).toBe(false);
    expect(Brawl.braced(g, m())).toBe(false);
  });

  test('弾こうと構えている間でも、弾けない一撃（下から来る根）には構えのまま待たず、跳ぶか受けるかを決める', () => {
    const g = newGame();
    const on = me(43, 0, 7);
    const z = UndeadSys.spawn(g, 'zombie', 60, 0, -1);
    z.winding = true; z.attackT = 0.1; z.targetKind = 'resident'; z.targetId = 7;
    const start = Residents.nowOf(g) - z.attackT;
    g.parryPlan.set('r7', { last: -1e9, plans: [{ foe: z.id, start, parry: true, dodge: false, end: start + 9 }] });
    const tree = UndeadSys.spawn(g, 'tree', 0, 0, -1);
    tree.rootWarn = 0.3; tree.rootX = 40; tree.rootY = 0;
    (g.rng as { chance?: unknown }).chance = () => true;
    try { expect(Brawl.decide(g, on, tree, 100, false)).toBe('dodge'); } finally { delete (g.rng as { chance?: unknown }).chance; }
  });

  test('いくつもの予兆に気づいていれば、盾で受けられない一撃（根）を先に応じる相手に選ぶ', () => {
    const g = newGame();
    const on = me(43, 0, 7);
    const z = UndeadSys.spawn(g, 'zombie', 60, 0, -1);
    z.targetKind = 'resident'; z.targetId = 7; z.winding = true;
    z.attackT = Brawl.reactOf(g, 100, on.x, on.y) + 0.01;
    expect(z.attackT).toBeLessThan(UndeadSys.USTATS.zombie.wind);
    const tree = UndeadSys.spawn(g, 'tree', 0, 0, -1);
    tree.rootWarn = 0.01; tree.rootX = 40; tree.rootY = 0;
    expect(Brawl.threatOf(g, on, 100)).toBe(tree);
  });

  test('跳ぶと決めた屍馬の突進は、走り出して向きが決まってから横へ跳んでよけ、一つの突進に一度だけ跳ぶ', () => {
    // 柵の村の持ち場から柵の内へ、開けた突進の通り道がある世界（見つからない世界もある）。
    const g = newGame(7);
    const s = village(g);
    jumpToDusk(g);
    g.undead.length = 0;
    for (const n of g.npcs) if (n.sid === s.id) { n.x = s.x + 3000; n.y = s.y; }
    g.body.inside = chapelOf(g, s)!.id;
    // 夜番を地面に立たせる（屍馬は登った者には届かない）：見張り台は崩れているとする。突進は柵の内の側から来させる。
    for (const b of g.bOf(s)) if (b.type === 'watchtower') b.broken = true;
    let r: Resident | undefined, hx = 0, hy = 0;
    for (const o of g.rOf(s).filter((c) => Watch.canWatch(g, c) && c.job !== 'watchman')) {
      g.watchDuty.set(s.id, { day: g.clock.day, rids: [o.id] });
      const at = Watch.postOf(g, s, o);
      if (Watch.perchAt(g, s, at.x, at.y)) continue;
      // 通り道とその両脇が開けている所（物に当たって逸れた突進でなく、まっすぐの突進をよけるかを見る）。柵の内へ向かう向きから少しずつ振り、突進の長さも少し縮めて探す。
      const a0 = Math.atan2(s.y - at.y, s.x - at.x);
      let x = 0, y = 0, open = false;
      for (const len of [100, 90, 80]) for (const da of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6]) {
        if (open) break;
        const ix = Math.cos(a0 + da), iy = Math.sin(a0 + da);
        x = at.x + ix * len; y = at.y + iy * len;
        open = !wallBetween(g.world, at.x, at.y, x, y);
        for (let t = 0; t <= 1 && open; t += 0.1) for (let w = -50; w <= 50 && open; w += 10) open = residentPassable(g.world, g.world.cellOf(at.x + (x - at.x) * t - iy * w, at.y + (y - at.y) * t + ix * w));
      }
      if (!open) continue;
      r = o; hx = x; hy = y;
      o.x = at.x; o.y = at.y;
      break;
    }
    if (!r) throw new Error('登る所のない持ち場がない');
    run(g, 0.5);
    if (r.inside != null) Residents.leave(g, r);
    const post = Watch.postOf(g, s, r);
    r.x = post.x; r.y = post.y; r.hp = 100; r.skills = { ...r.skills, fight: 100 };
    // ほかの者は聖堂へ入れる（突進の通り道に立って、先に当たらないように）。
    for (const o of g.rOf(s)) if (o !== r && o.inside == null) Residents.enter(g, o, chapelOf(g, s)!);
    const horse = UndeadSys.spawn(g, 'horse', hx, hy, -1);
    horse.hp = horse.maxHp = 9999;
    horse.targetKind = 'resident'; horse.targetId = r.id;
    horse.rearT = UndeadSys.CHARGE.rear;
    const K = UndeadSys.CHARGE, start = Residents.nowOf(g);
    g.parryPlan.set(`r${r.id}`, { last: -1e9, plans: [{ foe: horse.id, start, parry: false, dodge: true, end: start + K.rear + K.time + 0.2 }] });
    let jumps = 0, was = false, early = false, noticed = false;
    run(g, K.rear + K.time, { each: () => {
      // ほかの守り手の矢で押されて逸れた突進でなく、まっすぐの突進をよけるかを見る。
      delete horse.kbX; delete horse.kbY;
      // 嘶く間に気づいている（跳ぶのを待っている）ことも確かめる。
      if ((horse.rearT ?? 0) > 0 && r!.state === 'fight' && !g.watchPerch.has(r!.id)) noticed = true;
      if (r!.dodge && !was) { jumps++; if ((horse.rearT ?? 0) > 0) early = true; }
      was = !!r!.dodge;
    }, until: () => (horse.restT ?? 0) > 0 || (horse.staggerT ?? 0) > 0 });
    expect(noticed).toBe(true);
    expect(jumps).toBe(1);
    expect(early).toBe(false);
    expect(r.hp).toBe(100);
  });

  test('跳ぶと決めても、スタミナが尽きていれば跳べず、盾で受ける', () => {
    const { g, r, z, zAt } = guardFacing();
    r.stamina = 0; r.staminaDelay = 99;
    let jumped = false;
    run(g, 0.2, { each: () => { z.x = zAt.x; z.y = zAt.y; r.staminaDelay = 99; if (r.dodge) jumped = true; } });
    expect(jumped).toBe(false);
    expect(Brawl.guarding(g, { kind: 'resident', id: r.id, x: r.x, y: r.y })).toBe(true);
  });

  test('気づいて盾で受けると決めた屍馬の突進は、盾で受けて傷が減る。気づいていなければまともに受ける', () => {
    const { g, r } = guardFacing();
    g.undead.length = 0;
    g.parryPlan.clear();
    const horse = UndeadSys.spawn(g, 'horse', r.x + 40, r.y, -1);
    horse.targetKind = 'resident'; horse.targetId = r.id;
    horse.rearT = 0.01; horse.dashX = -1; horse.dashY = 0;
    g.hands.set(`r${r.id}`, { torch: false, t: 0 });
    const max = bodyOf(r.job, r.age).stamina;
    const hit = (): number => {
      r.hp = 100; r.heading = 0; r.stamina = max; r.down = undefined;
      g.rng.chance = () => false; // 噛まれた時の感染で結果が揺れないように
      try { UndeadSys.strikeResident(g, horse, r, 12 * UndeadSys.CHARGE.dmgMul, UndeadSys.CHARGE.blockMul); } finally { delete (g.rng as { chance?: unknown }).chance; }
      return 100 - r.hp;
    };
    const raw = hit();
    const start = Residents.nowOf(g) - (UndeadSys.CHARGE.rear - horse.rearT);
    g.parryPlan.set(`r${r.id}`, { last: -1e9, plans: [{ foe: horse.id, start, parry: false, dodge: false, end: start + 9 }] });
    const blocked = hit();
    expect(raw).toBeGreaterThan(0);
    expect(blocked).toBeLessThan(raw * 0.6);
    expect(r.stamina!).toBeLessThan(max);
  });
});

describe('一撃の当たり方は打つ者で変えない（§28）', () => {
  test('手の武器の同じ段は、騎士が振っても住民が振っても同じだけ押し戻し、構えを崩せば同じだけよろめかせる', () => {
    const g = newGame();
    const s = village(g);
    const n = knightOf(g, s)!;
    const step = COMBO.sword[0];
    const hitBy = (knight: boolean): { kb: number; stagger: number } => {
      const z = UndeadSys.spawn(g, 'zombie', n.x + 20, n.y, -1);
      z.hp = z.maxHp = 9999;
      if (knight) Npc.swing(g, n, z, step); else Residents.strikeFoe(g, z, 1, 0, 'cut', { st: step, hit: HIT.melee, guardMul: GUARD_BITE.sword });
      const sk = UndeadSys.spawn(g, 'skeleton', n.x + 20, n.y, -1);
      sk.heading = Math.PI; sk.guard = 0.01;
      if (knight) Npc.swing(g, n, sk, step); else Residents.strikeFoe(g, sk, 1, 0, 'cut', { st: step, hit: HIT.melee, guardMul: GUARD_BITE.sword });
      return { kb: z.kbX ?? 0, stagger: sk.staggerT };
    };
    n.facing = 0;
    expect(hitBy(true)).toEqual(hitBy(false));
    expect(hitBy(true).stagger).toBe(HIT.melee.broke);
  });
});

describe('騎士の一撃は持っている剣で決まる（主人公と同じ）', () => {
  test('鍛えた長剣の騎士は、古い剣の騎士より深く斬り、構えを大きく削る', () => {
    const g = newGame();
    const s = village(g);
    const n = knightOf(g, s)!;
    const step = COMBO.sword[0];
    n.facing = 0;
    const hitWith = (sword: number): { hurt: number; guard: number } => {
      n.gear.sword = sword;
      const z = UndeadSys.spawn(g, 'zombie', n.x + 20, n.y, -1);
      z.hp = z.maxHp = 9999;
      Npc.swing(g, n, z, step);
      const sk = UndeadSys.spawn(g, 'skeleton', n.x + 20, n.y, -1);
      sk.heading = Math.PI; sk.guard = 9999;
      Npc.swing(g, n, sk, step);
      return { hurt: 9999 - z.hp, guard: 9999 - sk.guard };
    };
    const old = hitWith(0), long = hitWith(2);
    expect(GEAR.sword[2].name).toBe('鍛えた長剣');
    expect(long.hurt / old.hurt).toBeCloseTo(GEAR.sword[2].dmg!);
    expect(long.guard / old.guard).toBeCloseTo(GEAR.sword[2].dmg! * GEAR.sword[2].guardDmg!);
  });
});

describe('どの一撃にも予兆か打った後の隙（§28）', () => {
  test('今いる敵の一撃は、どれも予兆か打った後の隙を持つ', () => {
    for (const [kind, st] of Object.entries(UndeadSys.USTATS)) {
      expect(st.wind + st.cd, kind).toBeGreaterThan(0);
    }
    // 屍犬・人狼の飛びかかり：身を沈める予兆。人狼は噛んだ後に跳び退く。
    expect(UndeadSys.PACK.crouch).toBeGreaterThan(0);
    expect(UndeadSys.BEAST.crouch).toBeGreaterThan(0);
    expect(UndeadSys.BEAST.hopWarn).toBeGreaterThan(0);
    expect(UndeadSys.BEAST.back).toBeGreaterThan(0);
    // 屍馬の突進：嘶く予兆と、走り終えた後の立ち止まり。
    expect(UndeadSys.CHARGE.rear).toBeGreaterThan(0);
    expect(UndeadSys.CHARGE.rest).toBeGreaterThan(0);
    // 吊られ屍：縄がきしむ予兆と、外れた後に起き上がれない間。
    expect(UndeadSys.HANG.warn).toBeGreaterThan(0);
    expect(UndeadSys.HANG.missDown).toBeGreaterThan(0);
    // 鴉の急降下・穢れの樹の根：舞い上がる・幹が震える予兆。
    expect(UndeadSys.CROW.warn).toBeGreaterThan(0);
    expect(UndeadSys.TREE.warn).toBeGreaterThan(0);
  });
});
