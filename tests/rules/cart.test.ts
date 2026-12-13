// 死者の荷車（設計書 §28）：屍者二体が引く荷車。柵の外で止まり、積んだ亡骸を一体ずつ降ろし、それが屍者として起き上がる。
// 引き手が倒れるとその場で止まる。荷車を壊せば、積まれていた亡骸は起き上がらない。自分では攻撃しない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Undead } from '../../src/game/types';
import type { BodyInput } from '../../src/game/body';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, CART } from '../../src/game/undead';
import { ringR } from '../../src/game/ring';
import { newGame, run, noRaids, toDay } from '../helpers/game';

const keepNight = (g: Game) => () => { for (const u of g.undead) u.burnT = 0; };

/**
 * 集落の外の、柵から d 離れた空き地に荷車を出す（主人公は反対側の遠くに）。水の通らない向きを選び、
 * そこまでの地面は自分で平らにする（木・岩をどける）。
 */
function cartAt(g: Game, d = 200): Undead {
  noRaids(g);
  toDay(g);
  const w = g.world, h = g.home, R = ringR(h);
  const dry = (ux: number, uy: number) => {
    for (let s = R + 20; s <= R + d + 60; s += 8) for (let o = -40; o <= 40; o += 20) {
      if (w.waterEdge(h.x + ux * s - uy * o, h.y + uy * s + ux * o) < 20) return false;
    }
    return true;
  };
  let ux = 1, uy = 0;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    if (dry(Math.cos(a), Math.sin(a))) { ux = Math.cos(a); uy = Math.sin(a); break; }
  }
  // 荷車から集落の柵の外までの通り道を平らにする。
  for (let s = R + 20; s <= R + d + 60; s += 4) for (let o = -60; o <= 60; o += 4) {
    const k = w.cellOf(h.x + ux * s - uy * o, h.y + uy * s + ux * o);
    w.baseNav[k] = 0; w.nav[k] = 0; w.navOwner[k] = -1; w.propCell[k] = -1;
  }
  w.baseVersion++;
  g.navDirty = true;
  g.body.x = h.x - ux * 900; g.body.y = h.y - uy * 900;
  return UndeadSys.spawnCart(g, h, { x: h.x + ux * (R + d), y: h.y + uy * (R + d) });
}

/** 荷車から集落の方への向き。 */
function toHome(g: Game, c: Undead): { x: number; y: number } {
  const dx = g.home.x - c.x, dy = g.home.y - c.y, l = Math.hypot(dx, dy);
  return { x: dx / l, y: dy / l };
}

const pullersOf = (g: Game, c: Undead) => g.undead.filter((u) => u.hitch === c.id && u.deadT <= 0);
const risenNear = (g: Game, c: Undead) => g.undead.filter((u) => u.kind === 'zombie' && u.hitch == null && u.deadT <= 0 && Math.hypot(u.x - c.x, u.y - c.y) < 60);

describe('死者の荷車', () => {
  test('体力 160、自分では攻撃せず、屍者より遅い', () => {
    expect(USTATS.cart.hp).toBe(160);
    expect(USTATS.cart.dmg).toBe(0);
    expect(USTATS.cart.speed).toBeLessThan(USTATS.zombie.speed);
  });

  test('屍者二体が、荷車の前で轅に繋がれて出る。亡骸を四体積んでいる', () => {
    const g = newGame();
    const c = cartAt(g);
    const ps = pullersOf(g, c);
    expect(ps.length).toBe(2);
    expect(ps.every((p) => p.kind === 'zombie')).toBe(true);
    // 荷車の進む向き（集落の方）の前にいる
    const u = toHome(g, c);
    expect(ps.every((p) => (p.x - c.x) * u.x + (p.y - c.y) * u.y > CART.reach - 4)).toBe(true);
    expect(c.load).toBe(CART.load);
  });

  test('集落へ進み、柵の外で止まって、亡骸を 4 秒に一体ずつ降ろす。降ろされた亡骸は 2 秒うごめいてから起き上がる', () => {
    const g = newGame();
    const c = cartAt(g);
    const h = g.home;
    const d0 = Math.hypot(c.x - h.x, c.y - h.y);
    run(g, 90, { each: keepNight(g), until: () => (c.load ?? 0) < CART.load });
    expect(Math.hypot(c.x - h.x, c.y - h.y)).toBeLessThan(d0 - 50);
    expect(Math.hypot(c.x - h.x, c.y - h.y)).toBeGreaterThan(ringR(h));
    const [z] = risenNear(g, c);
    expect(z.rising).toBe(true);
    expect(z.staggerT).toBeGreaterThan(CART.rise - 0.2);
    run(g, CART.rise + 0.2, { each: keepNight(g) });
    expect(z.rising).toBeUndefined();
    run(g, CART.drop * 3 + 0.5, { each: keepNight(g) });
    expect(c.load).toBe(0);
  });

  test('引き手が二体とも倒れると、荷車はその場で止まり、そこで亡骸を降ろす', () => {
    const g = newGame();
    const c = cartAt(g);
    run(g, 1, { each: keepNight(g) });
    for (const p of pullersOf(g, c)) UndeadSys.damageUndead(g, p, 999, 0, 0);
    const x0 = c.x, y0 = c.y;
    run(g, CART.drop + 0.3, { each: keepNight(g) });
    expect(c.halted).toBe(true);
    expect(Math.hypot(c.x - x0, c.y - y0)).toBeLessThan(1);
    expect(c.load).toBe(CART.load - 1);
  });

  test('荷車を壊すと、積まれていた亡骸は起き上がらず、引き手は轅から外れてふつうの屍者になる', () => {
    const g = newGame();
    const c = cartAt(g);
    const ps = pullersOf(g, c);
    UndeadSys.damageUndead(g, c, 999, 0, 0);
    expect(c.deadT).toBeGreaterThan(0);
    expect(c.load).toBe(0);
    run(g, CART.drop * 2, { each: keepNight(g) });
    expect(g.undead.filter((u) => u.rising).length).toBe(0);
    expect(ps.every((p) => p.hitch == null)).toBe(true);
  });

  test('荷車は主人公がそばにいても攻撃しない', () => {
    const g = newGame();
    const c = cartAt(g);
    for (const p of pullersOf(g, c)) UndeadSys.damageUndead(g, p, 999, 0, 0);
    g.body.x = c.x + 10; g.body.y = c.y;
    const hp = g.body.hp;
    run(g, 3, { keepKnight: false, each: keepNight(g) });
    expect(g.body.hp).toBe(hp);
  });

  test('松明を持った主人公の一撃は、盾の時の倍効く', () => {
    const hit = (offhand: 'shield' | 'torch') => {
      const g = newGame();
      const c = cartAt(g);
      for (const p of pullersOf(g, c)) UndeadSys.damageUndead(g, p, 999, 0, 0);
      g.body.offhand = offhand;
      const u = toHome(g, c);
      g.body.x = c.x + u.x * 14; g.body.y = c.y + u.y * 14;
      const input = (): BodyInput => ({ mx: 0, my: 0, aimX: c.x, aimY: c.y, attack: g.body.action !== 'attack', block: false, dodge: false, swap: false });
      const run1 = () => { while (g.body.action === 'attack') g.update(1 / 20, null); };
      run(g, 0.05, { input, each: keepNight(g) });
      run(g, 1.5, { each: keepNight(g), until: () => g.body.action !== 'attack' });
      run1();
      return USTATS.cart.hp - c.hp;
    };
    const shield = hit('shield'), torch = hit('torch');
    expect(shield).toBeGreaterThan(0);
    expect(torch / shield).toBeCloseTo(CART.torch, 1);
  });

  test('夜明けには、荷車も引き手も崩れて消える', () => {
    const g = newGame();
    const c = cartAt(g);
    const ps = pullersOf(g, c);
    UndeadSys.endNight(g);
    run(g, 7);
    expect(g.undead.includes(c)).toBe(false);
    expect(ps.every((p) => !g.undead.includes(p))).toBe(true);
  });

  test('墓所と廃村から来る群れの、屍者の枠の 4% ほどが荷車になる。6 日目から、一つの襲撃に一台まで', () => {
    const g = newGame();
    const N = 6000;
    let grave = 0, ruin = 0, other = 0, early = 0;
    for (let i = 0; i < N; i++) {
      if (UndeadSys.cartRoll(g, {}, { kind: 'graveyard' }, 7)) grave++;
      if (UndeadSys.cartRoll(g, {}, { kind: 'ruin' }, 7)) ruin++;
      if (UndeadSys.cartRoll(g, {}, { kind: 'special' }, 7)) other++;
      if (UndeadSys.cartRoll(g, {}, { kind: 'graveyard' }, 5)) early++;
    }
    expect(grave / N).toBeGreaterThan(0.025); expect(grave / N).toBeLessThan(0.055);
    expect(ruin / N).toBeGreaterThan(0.025); expect(ruin / N).toBeLessThan(0.055);
    expect(other).toBe(0);
    expect(early).toBe(0);
    const raid = {};
    let n = 0;
    for (let i = 0; i < 1000; i++) if (UndeadSys.cartRoll(g, raid, { kind: 'ruin' }, 7)) n++;
    expect(n).toBe(1);
  });
});
