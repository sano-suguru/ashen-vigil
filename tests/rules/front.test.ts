// 夜の戦いを群れと決戦にする（設計書 §44）：屍者は柔らかく多く、波は一つの場所からまとまって来る。
// 見張りが群れの方角を叫び、夜番はその方角の柵の内側に並ぶ。波を倒し切れば声を上げて持ち場へ戻る。主人公がそばで戦えば踏みとどまる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import { ringR } from '../../src/game/ring';
import { chapelOf } from '../../src/game/settlement';
import * as Watch from '../../src/game/watch';
import * as UndeadSys from '../../src/game/undead';
import * as Residents from '../../src/game/residents';
import * as Funeral from '../../src/game/funeral';
import * as Npc from '../../src/game/npc';
import * as Downed from '../../src/game/downed';
import { STAND } from '../../src/game/constants';
import { addAdults, fencedOf, jumpToDusk, newGame, noRaids, place, run, teleport } from '../helpers/game';

/** 主人公のそばの（住民を一人ずつ動かす）柵の村。夜の襲撃は止める。騎士は置かない（騎士が柵の外の敵へ打って出ると、前線の夜番がついて行くため。§45）。 */
function village(g: Game): Settlement {
  noRaids(g);
  const s = fencedOf(g);
  g.npcs = g.npcs.filter((n) => n.sid !== s.id);
  addAdults(g, s, 4);
  teleport(g, s.x, s.y);
  run(g, 1);
  return s;
}

/** 今夜の夜番を、夜番に立てる大人みなにし、見張り台の持ち場でない（地面に立つ）最後の一人を返す。 */
function groundWatch(g: Game, s: Settlement) {
  const all = g.rOf(s).filter((o) => Watch.canWatch(g, o));
  g.watchDuty.set(s.id, { day: g.clock.day, rids: all.map((o) => o.id) });
  return all[all.length - 1];
}

/** 集落から向き a・輪の外 d に、波 0 の屍者を一体置く。 */
function comer(g: Game, s: Settlement, a: number, d: number) {
  const R = ringR(s) + d;
  const u = UndeadSys.spawn(g, 'zombie', s.x + Math.cos(a) * R, s.y + Math.sin(a) * R, -1);
  u.sid = s.id;
  u.wave = 0;
  return u;
}

describe('屍者と波（§44）', () => {
  test('屍者は一晩の強さの目安では半分と数え、柔らかい', () => {
    expect(UndeadSys.USTATS.zombie.cost).toBe(0.5);
    expect(UndeadSys.USTATS.zombie.hp).toBeLessThan(UndeadSys.USTATS.skeleton.hp);
  });

  test('一つの波の本隊は一つの場所から湧き、別働隊は向きの離れた別の一つの場所から少しだけ湧く', () => {
    const g = newGame();
    const s = g.home;
    jumpToDusk(g);
    // 夜襲の乱数に任せず、十分な強さの夜襲をこちらで置く（シードの乱数で小さな夜や、湧く場所のない夜にならないように）。
    g.undead.length = 0;
    s.raid = { budget: 24, spawned: 0, size: 'normal' };
    run(g, 12); // 一つ目の波は夕暮れから少し後
    const first = g.undead.filter((u) => u.sid === s.id && u.wave === 0);
    const main = first.filter((u) => !u.flank), flank = first.filter((u) => u.flank);
    expect(main.length).toBeGreaterThan(0);
    expect(new Set(main.map((u) => u.siteId)).size).toBe(1);
    expect(s.raid?.waves?.[0]).toBe(main[0].siteId);
    // このシードの家のまわりには、本隊と向きの離れた眠る場所がある（別働隊の場所が選ばれていなければ、テストの前提が崩れている）。
    const fid = s.raid!.flanks![0];
    expect(fid).toBeGreaterThanOrEqual(0);
    // 別働隊の場所は、集落から見て本隊の場所と向きが離れている。数は本隊より少ない。
    const at = (id: number) => { const o = g.world.sites.find((x) => x.id === id)!; return Math.atan2(o.y - s.y, o.x - s.x); };
    const d = at(fid) - at(main[0].siteId);
    expect(Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))).toBeGreaterThanOrEqual(UndeadSys.WAVE.apart - 1e-9);
    expect(flank.every((u) => u.siteId === fid)).toBe(true);
    expect(flank.length).toBeLessThan(main.length);
  });

  test('屍者は数を倍にしても二体ずつ連れ立たず、一体ずつ別の拍子に湧く', () => {
    const g = newGame();
    const s = g.home;
    jumpToDusk(g);
    g.undead.length = 0;
    s.raid = { budget: 24, spawned: 0, size: 'normal' };
    const seen = new Set<number>();
    let zombies = 0;
    run(g, 14, { each: () => {
      const fresh = g.undead.filter((u) => u.sid === s.id && !seen.has(u.id));
      for (const u of fresh) seen.add(u.id);
      if (fresh.some((u) => u.kind === 'cart')) return; // 荷車を引く屍者二体は、荷車と一緒に出る
      const z = fresh.filter((u) => u.kind === 'zombie' && !u.hang);
      zombies += z.length;
      expect(z.length).toBeLessThanOrEqual(1);
    } });
    expect(zombies).toBeGreaterThan(4);
  });

  test('本隊の場所が夜のうちに選び直されたら、別働隊の場所も本隊と離れた所に見直す', () => {
    const g = newGame();
    const s = g.home;
    jumpToDusk(g);
    g.undead.length = 0;
    const all = UndeadSys.raidSites(g, s);
    const ang = (o: { x: number; y: number }) => Math.atan2(o.y - s.y, o.x - s.x);
    const apart = (a: (typeof all)[number], b: (typeof all)[number]) => Math.abs(Math.atan2(Math.sin(ang(a) - ang(b)), Math.cos(ang(a) - ang(b)))) >= UndeadSys.WAVE.apart;
    // 本隊 A と別働隊 B を記録した夜に、A が浄化されて本隊が B に選び直された形を作る。
    const B = all.find((b) => all.some((a) => a !== b && apart(a, b)))!;
    const A = all.find((a) => a !== B && apart(a, B))!;
    try {
      A.purified = true;
      s.raid = { budget: 24, spawned: 0, size: 'normal', waves: [B.id, B.id, B.id], flanks: [B.id, B.id, B.id], flankOf: [A.id, A.id, A.id] };
      run(g, 12);
      const f = s.raid!.flanks![0];
      expect(f).not.toBe(B.id);
      if (f >= 0) expect(apart(all.find((o) => o.id === f)!, B)).toBe(true);
      expect(g.undead.filter((u) => u.sid === s.id && u.flank).every((u) => u.siteId !== B.id)).toBe(true);
    } finally { A.purified = false; }
  });

  test('まわりに本隊と向きの離れた眠る場所がなければ、別働隊は来ない', () => {
    const g = newGame();
    const s = g.home;
    jumpToDusk(g);
    g.undead.length = 0;
    const all = UndeadSys.raidSites(g, s);
    const main = all[0];
    // 本隊の場所のほかは、浄化したことにする（眠る場所が一つだけの集落）。世界はテストの間で使い回すので、終わりに戻す。
    const others = all.filter((o) => o !== main && !o.purified);
    try {
      for (const o of others) o.purified = true;
      s.raid = { budget: 24, spawned: 0, size: 'normal', waves: [main.id, main.id, main.id] };
      run(g, 12);
      expect(s.raid?.flanks?.[0]).toBe(-1);
      expect(g.undead.some((u) => u.sid === s.id && u.flank)).toBe(false);
    } finally { for (const o of others) o.purified = false; }
  });
});

describe('数字の夜襲に畳む時（§44）', () => {
  test('払った分だけ返し、払っていない者（鐘が呼んだ屍者・荷車から降ろされた亡骸など）の分は返さない', () => {
    const g = newGame();
    const s = g.home;
    g.undead.length = 0;
    s.raid = { budget: 10, spawned: 4, size: 'normal' };
    const paid = UndeadSys.spawn(g, 'zombie', s.x + 300, s.y, -1);
    paid.sid = s.id; paid.paid = 0.5;
    const free = UndeadSys.spawn(g, 'zombie', s.x + 310, s.y, -1);
    free.sid = s.id;
    UndeadSys.foldRaid(g, s);
    expect(s.raid.spawned).toBeCloseTo(3.5, 5);
  });

  test('そばで弔われずに起き上がった屍者は、畳む時に、遠くで起き上がった時と同じだけ襲撃を強める', () => {
    const g = newGame();
    const s = g.home;
    teleport(g, s.x, s.y);
    g.undead.length = 0;
    s.raid = { budget: 10, spawned: 10, size: 'normal' };
    const v = addAdults(g, s, 1)[0];
    Residents.die(g, v, '屍者に襲われた');
    Funeral.rise(g, g.corpses.find((o) => o.rid === v.id)!);
    expect(g.undead.some((o) => o.rid === v.id)).toBe(true);
    expect(s.raid.budget).toBe(10); // 一人ずつ動かす間は、襲撃の枠（波の割り振り）を変えない
    UndeadSys.foldRaid(g, s);
    expect(s.raid.budget - s.raid.spawned).toBeCloseTo(2, 5);
  });
});

describe('前線（§44）', () => {
  test('群れが近づくと、鐘つきか見張りが方角を叫び、夜番はその方角の柵の内側へ寄る', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = groundWatch(g, s);
    const a = Math.atan2(r.y - s.y, r.x - s.x) + Math.PI; // 夜番から遠い側
    const u = comer(g, s, a, 150);
    const hold = { each: () => { u.x = s.x + Math.cos(a) * (ringR(s) + 150); u.y = s.y + Math.sin(a) * (ringR(s) + 150); } }; // 群れは遠くに留める（柵を叩かせない）
    run(g, 1, hold);
    const f = g.watchFront.get(s.id);
    expect(f).toBeDefined();
    expect(Math.abs(Math.atan2(Math.sin(f!.a - a), Math.cos(f!.a - a)))).toBeLessThan(0.05);
    const post = Watch.frontPost(g, s, r)!;
    expect(post).not.toBeNull();
    expect(run(g, 40, { ...hold, until: () => Math.hypot(r.x - post.x, r.y - post.y) < 30 })).toBe(true);
  });

  test('集落が数字で進むようになったら前線を解く（戻った時、誰も押し返していないのに声を上げないように）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    run(g, 1);
    expect(g.watchFront.get(s.id)).toBeDefined();
    u.x = s.x + ringR(s) + 150; u.y = s.y;
    teleport(g, s.x + 20000, s.y);
    expect(run(g, 10, { until: () => !g.detailed.has(s.id) })).toBe(true);
    run(g, 1);
    expect(g.watchFront.get(s.id)).toBeUndefined();
  });

  test('前線の真ん中で石段から上がった夜番は、前線が解けたら降りて持ち場へ戻る', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    for (const t of g.bOf(s).filter((o) => o.type === 'watchtower')) t.broken = true;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'watchman')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    const home = Watch.postOf(g, s, r);
    // テストのため、持ち場から遠い柵の一枚を石壁に建て替え、その石段の方角から群れを来させる。
    const b = g.bOf(s).find((o) => o.type === 'palisade' && o.ring != null && o.ring % 2 === 0 && o.progress >= 1 && Math.hypot(o.x - home.x, o.y - home.y) > 300)!;
    b.type = 'stonewall';
    g.navDirty = true;
    const foot = Watch.stairOf(b).foot;
    const a = Math.atan2(foot.y - s.y, foot.x - s.x);
    // 屍者は輪の外の、立てる所に留める（木や岩の上では歩けず、詰まって来ない者とみなされ、前線が解ける）。
    const d = [150, 130, 170, 110, 190].find((o) => Residents.canStand(g, s.x + Math.cos(a) * (ringR(s) + o), s.y + Math.sin(a) * (ringR(s) + o)))!;
    const u = comer(g, s, a, d);
    const R = ringR(s) + d;
    const hold = { each: () => { u.x = s.x + Math.cos(a) * R; u.y = s.y + Math.sin(a) * R; u.hp = 999; } }; // 射倒されないように
    expect(run(g, 40, { ...hold, until: () => (Watch.perchOf(g, r)?.z ?? 0) > 0 })).toBe(true);
    u.hp = 0;
    u.deadT = 0.1;
    expect(run(g, 20, { until: () => g.watchFront.get(s.id)?.done === true && Watch.perchOf(g, r) == null })).toBe(true);
  });

  test('前線で石段に上がるのは真ん中の一人だけで、ほかはそばに石段があっても地面に並ぶ', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    for (const t of g.bOf(s).filter((o) => o.type === 'watchtower')) t.broken = true;
    const [r1, r2] = g.rOf(s).filter((o) => Watch.canWatch(g, o) && o.job !== 'watchman');
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r1.id, r2.id] });
    const b = g.bOf(s).find((o) => o.type === 'palisade' && o.ring != null && o.ring % 2 === 0 && o.progress >= 1)!;
    b.type = 'stonewall';
    g.navDirty = true;
    const foot = Watch.stairOf(b).foot;
    const a = Math.atan2(foot.y - s.y, foot.x - s.x);
    const u = comer(g, s, a, 150);
    const R = ringR(s) + 150;
    run(g, 1, { each: () => { u.x = s.x + Math.cos(a) * R; u.y = s.y + Math.sin(a) * R; u.hp = 999; } });
    expect(Watch.frontPost(g, s, r2)).not.toBeNull();
    expect(Watch.climbsAtFront(g, s, r1)).toBe(true);
    expect(Watch.climbsAtFront(g, s, r2)).toBe(false);
  });

  test('鐘つきが家にいれば、外にいる見張りが方角を叫ぶ', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const adults = g.rOf(s).filter((o) => o.age >= 15 && o.alive && o.id !== g.heroRid);
    for (const o of adults) if (o.job === 'bellringer' || o.job === 'watchman') o.job = 'farmer';
    const [ringer, watchman] = adults;
    ringer.job = 'bellringer';
    ringer.inside = g.bOf(s).find((b) => b.type === 'house')!.id;
    watchman.job = 'watchman';
    watchman.inside = null;
    watchman.sayT = 0;
    const u = comer(g, s, 0, 150);
    run(g, 1, { each: () => { u.x = s.x + ringR(s) + 150; u.y = s.y; ringer.inside = ringer.inside ?? g.bOf(s).find((b) => b.type === 'house')!.id; } });
    expect(g.watchFront.get(s.id)).toBeDefined();
    expect(watchman.sayText ?? '').toMatch(/来|群れ/);
  });

  test('前線はその波の湧く場所へ向く（先に見えたのが、鐘が近くに呼んだ屍者でも）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const site = g.world.sites.find((o) => Math.hypot(o.x - s.x, o.y - s.y) < 1500)!;
    const toSite = Math.atan2(site.y - s.y, site.x - s.x);
    s.raid = { budget: 0, spawned: 0, size: 'normal', waves: [site.id], now: 0 };
    const u = comer(g, s, toSite + Math.PI, 150); // 波の場所と反対側に、鐘が呼んだ屍者
    run(g, 1, { each: () => { u.x = s.x + Math.cos(toSite + Math.PI) * (ringR(s) + 150); u.y = s.y + Math.sin(toSite + Math.PI) * (ringR(s) + 150); } });
    const f = g.watchFront.get(s.id)!;
    expect(Math.abs(Math.atan2(Math.sin(f.a - toSite), Math.cos(f.a - toSite)))).toBeLessThan(0.05);
  });

  test('前線の真ん中の夜番が聖堂へ退いたら、ほかの者が詰めて真ん中に立つ', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    for (const t of g.bOf(s).filter((o) => o.type === 'watchtower')) t.broken = true;
    const [r1, r2] = g.rOf(s).filter((o) => Watch.canWatch(g, o) && o.job !== 'watchman');
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r1.id, r2.id] });
    const u = comer(g, s, 0, 150);
    const hold = { each: () => { u.x = s.x + ringR(s) + 150; u.y = s.y; u.hp = 999; } };
    run(g, 1, hold);
    const mid = Watch.frontPost(g, s, r1)!;
    expect(Watch.frontPost(g, s, r2)).not.toEqual(mid);
    r1.hp = 10; // 深手を負って聖堂へ退き始める
    run(g, 0.2, hold);
    expect(r1.inside).toBeNull();
    expect(Watch.frontPost(g, s, r2)).toEqual(mid);
  });

  test('波を押し返すと、前線のそばの騎士は体の頭の上で声を上げ、倒れ伏した見張りは声を上げない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    run(g, 1);
    const f = g.watchFront.get(s.id)!;
    // 騎士の体は前線のそば、住民の記録は遠くの家の中（古いまま）。
    const kr = g.rOf(s).find((o) => o.age >= 15 && o.id !== g.heroRid && o !== r)!;
    const n = Npc.create(g, s, kr);
    kr.x = s.x - 2000; kr.inside = -1;
    // 前線のそばで倒れ伏した夜番。
    r.x = f.x; r.y = f.y; r.inside = null;
    Downed.fall(g, r, 'zombie');
    r.sayText = null; r.sayT = 0;
    const hold = { each: () => { n.x = f.x; n.y = f.y; } };
    u.hp = 0;
    u.deadT = 0.1;
    run(g, 0.5, hold);
    expect(f.done).toBe(true);
    const cheers = ['押し返したぞ！', 'やったぞ！', 'よし、退いた！', 'まだ立っているぞ！', '次も来い！', 'おおお！'];
    expect(cheers).toContain(n.sayText);
    expect(cheers).not.toContain(kr.sayText);
    expect(cheers).not.toContain(r.sayText);
  });

  test('体のない騎士の住民は描かれないので、勝ち鬨を上げない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    run(g, 1);
    const f = g.watchFront.get(s.id)!;
    const kr = g.rOf(s).find((o) => o.age >= 15 && o.id !== g.heroRid && o.job !== 'knight')!;
    kr.job = 'knight';
    g.npcs = g.npcs.filter((n) => n.rid !== kr.id);
    const hold = { each: () => { kr.x = f.x; kr.y = f.y; kr.inside = null; } };
    u.hp = 0;
    u.deadT = 0.1;
    run(g, 0.5, hold);
    expect(f.done).toBe(true);
    expect(['押し返したぞ！', 'やったぞ！', 'よし、退いた！', 'まだ立っているぞ！', '次も来い！', 'おおお！']).not.toContain(kr.sayText);
  });

  test('その波を倒し切ったら前線を解き、夜番は持ち場へ戻る。同じ波の遅れてきた者が近づけば、また前線を作る', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    run(g, 1);
    expect(Watch.frontPost(g, s, r)).not.toBeNull();
    u.hp = 0;
    u.deadT = 0.1;
    run(g, 1);
    expect(g.watchFront.get(s.id)?.done).toBe(true);
    expect(Watch.frontPost(g, s, r)).toBeNull();
    // 同じ波の遅れてきた一体（鐘が呼んだ屍者など）が近づけば、波の湧く場所でなく、その者の来る方角にまた前線を作る。
    const site = g.world.sites.find((o) => Math.abs(Math.atan2(Math.sin(Math.atan2(o.y - s.y, o.x - s.x) - Math.PI), Math.cos(Math.atan2(o.y - s.y, o.x - s.x) - Math.PI))) > 1)!;
    s.raid = { budget: 0, spawned: 0, size: 'normal', waves: [site.id], now: 0 };
    comer(g, s, Math.PI, 150);
    run(g, 1);
    const f = g.watchFront.get(s.id)!;
    expect(f.done).toBeFalsy();
    expect(Math.abs(Math.atan2(Math.sin(f.a - Math.PI), Math.cos(f.a - Math.PI)))).toBeLessThan(0.05);
    expect(Watch.frontPost(g, s, r)).not.toBeNull();
  });
});

describe('別働隊（§44）', () => {
  test('別働隊には前線を作らず、見張りが方角を「も」で叫ぶ。本隊を倒し切れば、別働隊が残っていても声を上げる', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = groundWatch(g, s);
    const others = () => g.rOf(s).filter((o) => o.id !== g.heroRid);
    const mainU = comer(g, s, 0, 150);
    run(g, 1, { each: () => { mainU.x = s.x + ringR(s) + 150; mainU.y = s.y; } });
    const f = g.watchFront.get(s.id)!;
    expect(f).toBeDefined();
    const fl = comer(g, s, Math.PI, 150);
    fl.flank = true;
    const R = ringR(s) + 150;
    const hold = { each: () => { mainU.x = s.x + R; mainU.y = s.y; fl.x = s.x - R; fl.y = s.y; fl.hp = 999; } };
    for (const o of others()) { o.sayT = 0; o.sayText = null; }
    run(g, 1, hold);
    // 前線は本隊の方角のまま。
    expect(Math.abs(g.watchFront.get(s.id)!.a)).toBeLessThan(0.05);
    expect(g.watchFlankCried.get(s.id)?.has(0)).toBe(true);
    // 叫ぶのは鐘つきか見張り（どちらかは村の顔ぶれで決まる）。本隊が見えているので「も」で言う。
    expect(others().some((o) => (o.job === 'watchman' || o.job === 'bellringer') && /も/.test(o.sayText ?? ''))).toBe(true);
    // 本隊を倒し切る：別働隊が残っていても前線を解く。
    mainU.hp = 0;
    mainU.deadT = 0.1;
    run(g, 1, { each: () => { fl.x = s.x - R; fl.y = s.y; fl.hp = 999; } });
    expect(g.watchFront.get(s.id)?.done).toBe(true);
    expect(Watch.frontPost(g, s, r)).toBeNull();
  });

  test('別働隊が本隊より先に近づいても、前線は作らない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const fl = comer(g, s, Math.PI, 150);
    fl.flank = true;
    run(g, 1, { each: () => { fl.x = s.x - ringR(s) - 150; fl.y = s.y; } });
    expect(g.watchFront.get(s.id)).toBeUndefined();
    expect(g.watchFlankCried.get(s.id)?.has(0)).toBe(true);
  });
});

describe('前の波の残り（§44）', () => {
  test('前の波の残りがいる間は、次の波が見えても前線を向け直さない。前の波を倒し切ったら、声を上げずに次の波へ向ける', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const r = groundWatch(g, s);
    const old = comer(g, s, 0, 150);
    const at = (o: typeof old, a: number) => { o.x = s.x + Math.cos(a) * (ringR(s) + 150); o.y = s.y + Math.sin(a) * (ringR(s) + 150); };
    run(g, 1, { each: () => at(old, 0) });
    const u = comer(g, s, Math.PI, 150); // 前線ができてから次の波が見える
    u.wave = 1;
    const pin = { each: () => { at(old, 0); at(u, Math.PI); } };
    run(g, 1, pin);
    let f = g.watchFront.get(s.id)!;
    expect(f.wave).toBe(0);
    expect(Math.abs(Math.atan2(Math.sin(f.a), Math.cos(f.a)))).toBeLessThan(0.05);
    expect(Watch.frontPost(g, s, r)).not.toBeNull();
    old.hp = 0; old.deadT = 0.1;
    run(g, 1, pin);
    f = g.watchFront.get(s.id)!;
    expect(f.wave).toBe(1);
    expect(f.done).toBeFalsy();
    expect(Math.abs(Math.atan2(Math.sin(f.a - Math.PI), Math.cos(f.a - Math.PI)))).toBeLessThan(0.05);
  });
});

describe('来ない者は数えない（§44）', () => {
  test('木に潜む枝絡みは、倒し切るまでの数に入れない（前線が朝まで解けなくならない）', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    const lurker = comer(g, s, 0.4, 120);
    lurker.lurk = true;
    run(g, 1, { each: () => { lurker.x = s.x + Math.cos(0.4) * (ringR(s) + 120); lurker.y = s.y + Math.sin(0.4) * (ringR(s) + 120); } });
    expect(g.watchFront.get(s.id)).toBeDefined();
    u.hp = 0; u.deadT = 0.1;
    run(g, 1, { each: () => { lurker.x = s.x + Math.cos(0.4) * (ringR(s) + 120); lurker.y = s.y + Math.sin(0.4) * (ringR(s) + 120); } });
    expect(g.watchFront.get(s.id)?.done).toBe(true);
  });
});

describe('前線でも動かない持ち場（§44）', () => {
  test('前の夜に破られた所の持ち場の夜番は、前線へ行かない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    g.watchBreach.set(s.id, { x: s.x, y: s.y + ringR(s) });
    const all = g.rOf(s).filter((o) => Watch.canWatch(g, o));
    g.watchDuty.set(s.id, { day: g.clock.day, rids: all.map((o) => o.id) });
    comer(g, s, 0, 150);
    run(g, 1);
    expect(g.watchFront.get(s.id)).toBeDefined();
    // 破れ目の持ち場の者（postOf が破れ目の内側を返す者）は、前線の持ち場を持たない。
    const breach = all.find((o) => { const p = Watch.postOf(g, s, o); return Math.hypot(p.x - s.x, p.y - (s.y + ringR(s))) < 30; });
    expect(breach).toBeDefined();
    expect(Watch.frontPost(g, s, breach!)).toBeNull();
  });

  test('集落から遠く離れた前の波の者は、倒し切るまでの数に入れない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    const far = comer(g, s, 2, 1500);
    const pin = { each: () => { far.x = s.x + Math.cos(2) * (ringR(s) + 1500); far.y = s.y + Math.sin(2) * (ringR(s) + 1500); } };
    run(g, 1, pin);
    u.hp = 0; u.deadT = 0.1;
    run(g, 1, pin);
    expect(g.watchFront.get(s.id)?.done).toBe(true);
  });
});

describe('遅い者（§44）', () => {
  test('波の湧く場所の遠さまでにいる同じ波の者は、まだ道の途中として数える', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    const slow = comer(g, s, 2, 1000);
    const pin = { each: () => { slow.x = s.x + Math.cos(2) * (ringR(s) + 1000); slow.y = s.y + Math.sin(2) * (ringR(s) + 1000); } };
    run(g, 1, pin);
    u.hp = 0; u.deadT = 0.1;
    run(g, 1, pin);
    expect(g.watchFront.get(s.id)?.done).toBeFalsy();
  });

  test('輪から離れた所で詰まった者（水の向こうなど）は、倒し切るまでの数に入れない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    const stuck = comer(g, s, 2, 120); // 輪の外のすぐ見える所で詰まった
    const pin = { each: () => { stuck.x = s.x + Math.cos(2) * (ringR(s) + 120); stuck.y = s.y + Math.sin(2) * (ringR(s) + 120); stuck.stuckT = 5; } };
    run(g, 1, pin);
    u.hp = 0; u.deadT = 0.1;
    run(g, 1, pin);
    expect(g.watchFront.get(s.id)?.done).toBe(true);
    run(g, 3, pin); // 詰まった者で、前線を作り直さない
    expect(g.watchFront.get(s.id)?.done).toBe(true);
  });

  test('輪の外で詰まった荷車の引き手は、倒し切るまでの数に入れない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    const R = ringR(s) + 300, a = 2;
    const cart = UndeadSys.spawnCart(g, s, { x: s.x + Math.cos(a) * R, y: s.y + Math.sin(a) * R });
    cart.load = 0;
    const pullers = g.undead.filter((o) => o.hitch === cart.id);
    for (const p of pullers) p.wave = 0;
    const pin = { each: () => { cart.x = s.x + Math.cos(a) * R; cart.y = s.y + Math.sin(a) * R; cart.stuckT = 5; for (const p of pullers) p.hp = 999; } };
    run(g, 1, pin);
    u.hp = 0; u.deadT = 0.1;
    run(g, 1, pin);
    expect(g.watchFront.get(s.id)?.done).toBe(true);
  });

  test('詰まっては少し動く者で、前線を解いては作り直さない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    groundWatch(g, s);
    const u = comer(g, s, 0, 150);
    const stuck = comer(g, s, 2, 120);
    let t = 0;
    // 詰まって（stuckT が上がり）、少し動いて（下がり）、を繰り返す。
    const pin = { each: () => { t += 1 / 30; stuck.x = s.x + Math.cos(2) * (ringR(s) + 120); stuck.y = s.y + Math.sin(2) * (ringR(s) + 120); stuck.stuckT = Math.floor(t) % 2 ? 5 : 0; } };
    run(g, 1, pin);
    u.hp = 0; u.deadT = 0.1;
    expect(run(g, 3, { ...pin, until: () => g.watchFront.get(s.id)?.done === true })).toBe(true);
    run(g, 4, { ...pin, until: () => !g.watchFront.get(s.id)?.done });
    expect(g.watchFront.get(s.id)?.done).toBe(true);
  });
});

describe('主人公がそばで戦うと踏みとどまる（§44）', () => {
  test('退く体力を少し切った夜番も、主人公がそばで斬っている間は聖堂へ退かない', () => {
    const g = newGame();
    const s = village(g);
    const ch = chapelOf(g, s)!;
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    r.hp = 55;
    const post = Watch.postOf(g, s, r); // 踏みとどまるかは、守り手の立つ所のそばで測る
    const stay = run(g, 20, { each: () => { place(g, post.x + 20, post.y); g.heroFightT = STAND.hold; g.heroFightX = post.x + 20; g.heroFightY = post.y; }, until: () => r.inside === ch.id });
    expect(stay).toBe(false);
    // 主人公が斬るのをやめれば、もとの退き方に戻る。
    expect(run(g, 40, { until: () => r.inside === ch.id })).toBe(true);
  });
});
