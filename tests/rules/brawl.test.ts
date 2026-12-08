// 人の側の戦い方（設計書 §47）：狙う敵を選ぶ・振りかぶりを見て下がる・まわりを分け合い、技の高い人は構えの後ろへ回り込む・
// 技と傷で振りの間が変わる。住民の守り手と騎士が同じ決め方で戦う。くじは振らない。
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
import { residentPassable, wallBetween } from '../../src/world/nav';
import { GRID_W } from '../../src/game/constants';
import { N_BUILDING } from '../../src/world/world';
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

describe('振りかぶりを見て下がる（§47）', () => {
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

  /** 夜番の一人を持ち場で骸骨兵一体と向き合わせ、sec 秒の間に打たれた回数を返す（夜番は倒れないよう体力を保つ）。 */
  function blows(skill: number, sec: number): number {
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

  test('骸骨兵と向き合うと、技の高い夜番は振りかぶりに気づいて下がり、技の低い夜番より打たれない', () => {
    const low = blows(0, 10), high = blows(95, 10);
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

describe('騎士（§47 の試し）', () => {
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

  test('技の高い騎士は、自分を狙う屍者の振りかぶりに気づいて下がり、空振りさせる', () => {
    const { g, n, at } = knightAlone();
    const r = Npc.residentOf(g, n)!;
    r.skills = { ...r.skills, fight: 95 };
    const z = UndeadSys.spawn(g, 'zombie', at.x + 16, at.y, -1);
    z.hp = z.maxHp = 9999;
    z.targetKind = 'npc'; z.targetId = n.id; z.winding = true; z.attackT = 0; z.cooldown = 0;
    const hp = n.hp;
    // 斬らせず（斬れば屍者が怯んで振りかぶりが止む）、下がるかだけを見る。
    run(g, UndeadSys.USTATS.zombie.wind + 0.1, { each: () => { n.cooldown = 99; z.x = at.x + 16; z.y = at.y; if (!z.winding) z.cooldown = 99; } });
    expect(n.hp).toBe(hp);
    expect(Math.hypot(n.x - z.x, n.y - z.y)).toBeGreaterThan(UndeadSys.USTATS.zombie.range + 6);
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
    let f1 = null as { x: number; y: number } | null, f2 = f1, f0 = f1;
    for (let a = 0; a < Math.PI * 2 && !f1; a += 0.1) for (const sg of [1, -1]) {
      if (f1) break;
      const cx = Math.cos(a), cy = Math.sin(a);
      const q1 = { x: at.x + cx * 60, y: at.y + cy * 60 }, q2 = { x: at.x - sg * cy * 60, y: at.y + sg * cx * 60 }, q0 = { x: at.x - cx * 40, y: at.y - cy * 40 };
      if (open(q1.x, q1.y) && open(q2.x, q2.y) && open(q0.x, q0.y) && !wallBetween(w, q0.x, q0.y, q1.x, q1.y) && !wallBetween(w, q0.x, q0.y, q2.x, q2.y)) { f1 = q1; f2 = q2; f0 = q0; }
    }
    expect(f1, '持ち場のそばの開けた所').toBeTruthy();
    r.x = f0!.x; r.y = f0!.y;
    return { g, s, r, f0: f0!, f1: f1!, f2: f2! };
  }

  /**
   * (x, y) の升のまわり（2 升離れた一回り）を建物の升で囲む（柵と家に挟まれた袋と同じ）。陸の塊は建物と柵を見ずに数える（baseNav）ので、
   * 本物の袋と同じく陸の塊では袋と分からず、道探しは上限まで探す。戻す関数を返す。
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

  test('寄る道が見つからない敵は、道探しを上限で打ち切って少しの間狙わず、届く別の敵へ向かう。間が過ぎればまた狙い、夜明けに忘れる', () => {
    const { g, s, r, f1, f2 } = scene();
    const q1 = f1, q2 = f2;
    const unbox = boxIn(g, q1.x, q1.y);
    const z1 = UndeadSys.spawn(g, 'zombie', q1.x, q1.y, -1), z2 = UndeadSys.spawn(g, 'zombie', q2.x, q2.y, -1);
    z1.hp = z1.maxHp = z2.hp = z2.maxHp = 9999;
    // 届く敵は、はじめは持ち場から遠くに置いておく（まず届かない敵へ寄ろうとさせる）。
    let p2 = { x: s.x + 3000, y: s.y };
    const pin = () => { for (const [z, p] of [[z1, q1], [z2, p2]] as const) { z.x = p.x; z.y = p.y; z.targetKind = 'none'; } r.hp = 1000; };
    try {
      // 最初のコマで寄る道を探し、上限で打ち切って、その敵を狙わなくなる。
      // （柵の内に入った敵には警鐘が鳴り、ほかの夜番は警鐘の所へ歩くので、道探しの升目の数はこの人のものだけを見られない。）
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
      // 囲みを解く（死霊が袋から出てきたのと同じ。確かめが途中で落ちても、世界の歩行格子を戻す）。
      unbox();
    }
    // 囲みが解け、届く敵がいなくなっても、間が過ぎるまでは狙わず、過ぎた後にまた狙って向かう。
    const until = g.watchFoeSkip.get(r.id)!.get(z1.id)!;
    g.undead.splice(g.undead.indexOf(z2), 1);
    let early = false;
    run(g, 8, {
      each: () => {
        z1.x = q1.x; z1.y = q1.y; z1.targetKind = 'none'; r.hp = 1000;
        if (Residents.nowOf(g) < until && g.watchFoe.get(r.id) === z1.id) early = true;
      },
      until: () => Math.hypot(r.x - q1.x, r.y - q1.y) < 40,
    });
    expect(early).toBe(false);
    expect(Residents.nowOf(g)).toBeGreaterThan(until);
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
