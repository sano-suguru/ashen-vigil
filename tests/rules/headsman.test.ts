// 首切り役人（処刑場の丘の主。設計書 §51）：首の代わりに山羊の頭蓋を載せた首なしの役人。首切り台の前に跪いて待ち、台か目印に寄ると立つ・
// 首の高さを横に薙ぐ一撃は盾で受けると盾ごと弾かれ、振り下ろしが続く（回避でくぐる）・正面からの一撃は大斧で受けるが、背や横、振り終えた隙なら通る・
// 刑場の杭の晒し首に見られている者へはすぐ向き直り、首を下ろすとゆっくりとしか向き直れない・穢れが濃いほど速く振る。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site, Undead } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Miasma from '../../src/game/miasma';
import { HEADSMAN, damageUndead, headsWatch, poleHeads } from '../../src/game/undead';
import { angleDiff } from '../../src/core/math';
import { friendlyPassable } from '../../src/world/nav';
import { newGame, run, teleport, toDay, idle } from '../helpers/game';

/** 処刑場の丘のある世界（execution.test.ts と同じシード）。 */
function gallows(): { g: Game; s: Site } {
  const g = newGame(2);
  const s = g.world.sites.find((o) => o.special === 'gallows')!;
  return { g, s };
}

/** 番人を出さずに跪いた役人のそばへ行き、立ち上がった役人を返す（立ち上がりきるまで待つ）。 */
function wake(g: Game, s: Site): Undead {
  toDay(g);
  g.siteState[s.id].guardDay = g.clock.day; // 門と刑場の番人は出さない（一騎打ちだけを見る）
  const kn = Ex.headsmanKneel(g, s);
  teleport(g, kn.x - Math.cos(kn.a) * (HEADSMAN.wake - 20), kn.y - Math.sin(kn.a) * (HEADSMAN.wake - 20)); // 柵の内（台の奥）から寄る
  run(g, 0.1, { input: () => idle(g) });
  const u = Ex.lordOf(g, s.id)!;
  run(g, HEADSMAN.stand + 0.1, { input: () => idle(g), each: () => { u.cooldown = 99; } });
  return u;
}

/** 主人公を役人の正面 d の所に置き、役人をこちらへ向けて、すぐ技を出せる状態にする。 */
function front(g: Game, u: Undead, d: number): void {
  g.body.x = u.x + Math.cos(u.heading) * d; g.body.y = u.y + Math.sin(u.heading) * d;
  u.sweepT = 0; u.chopT = 0; u.openT = 0; u.cooldown = 0;
  u.targetKind = 'body';
}

describe('首切り役人', () => {
  test('処刑場の丘の刑場の杭に、首が三つか四つ晒されている。主の名は、倒すまで「山羊の頭をした者」、倒すと「首切り役人」', () => {
    const { g, s } = gallows();
    const heads = poleHeads(g, s.id);
    expect(heads.length).toBeGreaterThanOrEqual(3);
    expect(heads.length).toBeLessThanOrEqual(4);
    for (const h of heads) expect(Math.hypot(h.x - s.x, h.y - s.y)).toBeLessThan(120);
    // 首は刑場の内（首切り台と広場）を向く。モデルの +y（顔）は、ワールドでは rot + π/2 の向き（柵の切れと同じ決め）。
    for (const h of heads) expect(Math.abs(angleDiff(h.head!.rot + Math.PI / 2, Math.atan2(s.y - h.y, s.x - h.x)))).toBeLessThan(0.3);
    expect(Ex.lordName(g, s)).toBe('山羊の頭をした者');
    g.siteState[s.id].lordKnown = true;
    expect(Ex.lordName(g, s)).toBe('首切り役人');
  });

  test('首切り台の前に跪いていて、寄るまでは立たない。寄ると立ち上がり、立ち上がる間は動かない', () => {
    const { g, s } = gallows();
    toDay(g);
    g.siteState[s.id].guardDay = g.clock.day;
    const kn = Ex.headsmanKneel(g, s);
    teleport(g, kn.x + Math.cos(kn.a) * (HEADSMAN.wake + 40), kn.y + Math.sin(kn.a) * (HEADSMAN.wake + 40));
    run(g, 1, { input: () => idle(g) });
    expect(Ex.lordOf(g, s.id)).toBeUndefined();
    teleport(g, kn.x - Math.cos(kn.a) * (HEADSMAN.wake - 20), kn.y - Math.sin(kn.a) * (HEADSMAN.wake - 20)); // 柵の内（台の奥）から寄る
    run(g, 0.1, { input: () => idle(g) });
    const u = Ex.lordOf(g, s.id)!;
    expect(u.form).toBe('headsman');
    expect(u.rising).toBe(true);
    const x = u.x, y = u.y;
    run(g, HEADSMAN.stand * 0.8, { input: () => idle(g) });
    expect(Math.hypot(u.x - x, u.y - y)).toBeLessThan(0.5);
  });

  test('穢れの元（目印）を調べに前へ来た者にも立ち上がる', () => {
    const { g, s } = gallows();
    toDay(g);
    g.siteState[s.id].guardDay = g.clock.day;
    const f = g.world.sourceFront(s);
    teleport(g, f.x, f.y);
    run(g, 0.3, { input: () => idle(g) });
    expect(Ex.lordOf(g, s.id)?.form).toBe('headsman');
  });

  test('目印の裏の縁に寄っても立ち上がる（台から遠い側からでも、目印を調べに来た者を見逃さない）', () => {
    const { g, s } = gallows();
    toDay(g);
    g.siteState[s.id].guardDay = g.clock.day;
    const w = g.world, mi = w.markIndex(s), R = w.markReach(s), kn = Ex.headsmanKneel(g, s), f = w.sourceFront(s);
    let at: { x: number; y: number } | null = null;
    for (let a = 0; a < 6.3 && !at; a += 0.1)
      for (let d = R * 0.5; d < R + 40 && !at; d += 2) {
        const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
        if (friendlyPassable(w.nav[w.cellOf(x, y)]) && w.nearProp(mi, x, y, 20) && Math.hypot(x - kn.x, y - kn.y) > HEADSMAN.wake + 10 && Math.hypot(x - f.x, y - f.y) > HEADSMAN.wake) at = { x, y };
      }
    expect(at, '台から遠い目印の縁').not.toBeNull();
    teleport(g, at!.x, at!.y);
    run(g, 0.3, { input: () => idle(g) });
    expect(Ex.lordOf(g, s.id)?.form).toBe('headsman');
  });

  test('浄めた後にまた穢れても、跪いた役人は戻らない（骸はもう火に送られている）', () => {
    const { g, s } = gallows();
    toDay(g);
    g.siteState[s.id].guardDay = g.clock.day;
    g.siteState[s.id].everPurified = true;
    const kn = Ex.headsmanKneel(g, s);
    teleport(g, kn.x - Math.cos(kn.a) * (HEADSMAN.wake - 20), kn.y - Math.sin(kn.a) * (HEADSMAN.wake - 20)); // 柵の内（台の奥）から寄る
    run(g, 0.3, { input: () => idle(g) });
    expect(Ex.lordOf(g, s.id)?.form).not.toBe('headsman');
  });

  test('柵の内に番人を置かない（門の外の番人だけ。門を抜けた先は役人との一騎打ち）', () => {
    const { g, s } = gallows();
    toDay(g);
    const e = s.enclosure!;
    teleport(g, s.x + Math.cos(e.gate) * (e.r + 150), s.y + Math.sin(e.gate) * (e.r + 150));
    run(g, 0.3, { input: () => idle(g) });
    const guards = g.undead.filter((u) => u.leash === s.id && u.kind !== 'sourcelord' && u.kind !== 'tree' && u.deadT <= 0);
    expect(guards.length).toBeGreaterThan(0);
    for (const u of guards) expect(Math.hypot(u.anchor!.x - s.x, u.anchor!.y - s.y)).toBeGreaterThan(e.r);
  });

  test('門の外で番人と戦っても役人は立たず、門の外の番人は柵の内まで追ってこない', () => {
    const { g, s } = gallows();
    toDay(g);
    const e = s.enclosure!;
    // 門の前（柵と堀の外）に立つ。番人が出て、ここで戦いになる。
    teleport(g, s.x + Math.cos(e.gate) * (e.r + 25), s.y + Math.sin(e.gate) * (e.r + 25));
    run(g, 0.5, { input: () => idle(g) });
    expect(Ex.lordOf(g, s.id)).toBeUndefined();
    // 跪く所の脇へ入ると役人が立つ。番人は柵の内へ入ってこない。
    const kn = Ex.headsmanKneel(g, s);
    teleport(g, kn.x - Math.cos(kn.a) * 20, kn.y - Math.sin(kn.a) * 20);
    let inside = 0;
    run(g, 6, { input: () => idle(g), each: () => {
      g.body.hp = g.body.maxHp;
      for (const u of g.undead) if (u.leash === s.id && u.kind !== 'sourcelord' && u.deadT <= 0 && Math.hypot(u.x - s.x, u.y - s.y) < e.r - 4) inside++;
    } });
    expect(inside, '柵の内へ入った番人').toBe(0);
    expect(Ex.lordOf(g, s.id)?.form).toBe('headsman');
    const guards = g.undead.filter((u) => u.leash === s.id && u.kind !== 'sourcelord' && u.deadT <= 0);
    expect(guards.length).toBeGreaterThan(0);
    for (const u of guards) expect(Math.hypot(u.x - s.x, u.y - s.y)).toBeGreaterThan(e.r - 4);
  });

  test('正面からの一撃は大斧で受けてほとんど通らない。背からと、振り終えた隙なら通る', () => {
    const { g, s } = gallows();
    const u = wake(g, s);
    const hit = (fromAngle: number) => {
      const hp = u.hp;
      // 打った者は fromAngle の向きにいて、押す向き（kx, ky）は打った者から役人へ。
      damageUndead(g, u, 20, -Math.cos(fromAngle) * 4, -Math.sin(fromAngle) * 4);
      return hp - u.hp;
    };
    const kb = [u.kbX ?? 0, u.kbY ?? 0], blood = g.fx.filter((f) => f.kind === 'blood').length;
    expect(hit(u.heading)).toBeCloseTo(20 * HEADSMAN.front, 3);
    // 受けた一撃は通ったように見せない：押し戻されず、血も出ない。
    expect([u.kbX ?? 0, u.kbY ?? 0]).toEqual(kb);
    expect(g.fx.filter((f) => f.kind === 'blood').length).toBe(blood);
    expect(hit(u.heading + Math.PI)).toBeCloseTo(20, 3);
    u.openT = 0.5;
    expect(hit(u.heading)).toBeCloseTo(20, 3);
  });

  test('首の高さを薙ぐ一撃を盾で受けると、盾ごと弾かれてよろめき、すぐに振り下ろしが来る', () => {
    const { g, s } = gallows();
    const u = wake(g, s);
    front(g, u, 30);
    g.body.offhand = 'shield';
    const face = Math.atan2(u.y - g.body.y, u.x - g.body.x);
    u.sweepT = 0.05;
    run(g, 0.2, {
      input: () => ({ ...idle(g), aimX: g.body.x + Math.cos(face) * 50, aimY: g.body.y + Math.sin(face) * 50, block: true }),
      each: () => { u.cooldown = 99; },
      until: () => !u.sweepT,
    });
    expect(g.body.action).toBe('stagger');
    expect(u.chopT).toBeGreaterThan(0);
  });

  test('首の高さを薙ぐ一撃を盾で受けずに受けると深手を負い、役人は振り終えた隙を見せる', () => {
    const { g, s } = gallows();
    const u = wake(g, s);
    front(g, u, 30);
    const hp = g.body.hp;
    u.sweepT = 0.05;
    run(g, 0.2, { keepKnight: false, input: () => idle(g), each: () => { u.cooldown = 99; }, until: () => !u.sweepT });
    expect(hp - g.body.hp).toBeGreaterThan(0);
    expect(u.chopT ?? 0).toBe(0);
    expect(u.openT).toBeGreaterThan(0);
  });

  test('晒し首に見られている者へはすぐ向き直る。首を全部下ろすと、背に回った者へゆっくりとしか向き直れない', () => {
    const turned = (lower: boolean) => {
      const { g, s } = gallows();
      const u = wake(g, s);
      if (lower) for (const h of poleHeads(g, s.id)) Miasma.lowerHead(g, h);
      // 広場の真ん中（どの首にも見える所）に背を向けさせ、背に回る。
      u.heading = Math.atan2(u.y - s.y, u.x - s.x);
      const back = u.heading + Math.PI;
      g.body.x = u.x + Math.cos(back) * 30; g.body.y = u.y + Math.sin(back) * 30;
      expect(headsWatch(g, u, g.body.x, g.body.y)).toBe(!lower);
      u.targetKind = 'body'; u.cooldown = 99;
      const h0 = u.heading;
      run(g, 0.3, { input: () => idle(g), each: () => { u.cooldown = 99; g.body.x = u.x + Math.cos(back) * 30; g.body.y = u.y + Math.sin(back) * 30; } });
      return Math.abs(angleDiff(h0, u.heading));
    };
    expect(turned(false)).toBeGreaterThan(2);
    expect(turned(true)).toBeLessThan(0.5);
  });

  test('首を一つ下ろすと、その杭の手前の脇が見えない所になる（広場の真ん中はほかの首が見ている）', () => {
    const { g, s } = gallows();
    const u = wake(g, s);
    const heads = poleHeads(g, s.id), h = heads[0];
    // 杭から刑場の内へ 25、少し脇へ寄った所。
    const f = h.head!.rot + Math.PI / 2, x = h.x + Math.cos(f) * 25 - Math.sin(f) * 8, y = h.y + Math.sin(f) * 25 + Math.cos(f) * 8;
    expect(headsWatch(g, u, x, y)).toBe(true);
    Miasma.lowerHead(g, h);
    expect(headsWatch(g, u, x, y)).toBe(false);
    expect(headsWatch(g, u, s.x, s.y)).toBe(true);
  });

  test('下ろした首は、杭の根もとのふつうの骨になり、担いで弔える', () => {
    const { g, s } = gallows();
    const h = poleHeads(g, s.id)[0], d0 = Math.hypot(h.x - s.x, h.y - s.y);
    expect(Miasma.boneName(g, h)).toBe('杭に晒された首');
    Miasma.lowerHead(g, h);
    expect(Math.hypot(h.x - s.x, h.y - s.y)).toBeLessThan(d0 - 5); // 杭の根もとの、刑場の内の側に置く
    expect(h.head).toBeUndefined();
    expect(poleHeads(g, s.id)).not.toContain(h);
    expect(Miasma.bonesOf(g, s)).toContain(h);
  });

  test('場所の穢れが濃いほど、振りかぶりが短い', () => {
    const windup = (m: number) => {
      const { g, s } = gallows();
      const u = wake(g, s);
      g.siteState[s.id].miasma = m;
      front(g, u, 34);
      run(g, 0.02, { input: () => idle(g), until: () => (u.sweepT ?? 0) > 0 });
      return u.sweepT ?? 0;
    };
    const thin = windup(40), thick = windup(100);
    expect(thin).toBeGreaterThan(0);
    expect(thick).toBeLessThan(thin * 0.8);
  });
});
