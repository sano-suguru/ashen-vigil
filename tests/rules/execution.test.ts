// 処刑場の丘（設計書 §60）：柵と堀が丘を囲み、入れるのは正面の門と裏手の崩れた切れ目だけ。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site } from '../../src/game/types';
import { N_FREE } from '../../src/world/world';
import { CELL, GRID_W, GRID_H } from '../../src/game/constants';
import { gateOut, onRing, guardPosts, patrolSpot, DITCH_OUT, POST_R, EX_STAKE, EX_PILLORY } from '../../src/world/execution';
import { findPath } from '../../src/world/nav';
import { REACH_R } from '../../src/game/miasma';
import { spawnSpot, spawnTree } from '../../src/game/undead';
import { roomFor } from '../../src/game/settlement';
import { newGame, standSpot, teleport, run } from '../helpers/game';

/** 処刑場の丘のある世界（シード 2・3。門と切れ目の向きが違う）。 */
const SEEDS = [2, 3];
function gallowsWorld(seed: number): { g: Game; s: Site } {
  const g = newGame(seed);
  const s = g.world.sites.find((o) => o.special === 'gallows');
  if (!s?.enclosure) throw new Error(`シード ${seed} に処刑場の丘がない`);
  return { g, s };
}

/** 歩けるマスを、from から広げる（shut の近くのマスは塞いだとみなす）。たどり着いたマスの集まりを返す。 */
function reach(g: Game, from: { x: number; y: number }, shut: { x: number; y: number }[] = [], within = Infinity, c?: { x: number; y: number }): Set<number> {
  const w = g.world, seen = new Set<number>(), q: number[] = [];
  const start = w.cellOf(from.x, from.y);
  const open = (k: number) => {
    if (w.nav[k] !== N_FREE) return false;
    const x = (k % GRID_W) * CELL + CELL / 2, y = Math.floor(k / GRID_W) * CELL + CELL / 2;
    if (c && Math.hypot(x - c.x, y - c.y) > within) return false;
    return !shut.some((p) => Math.hypot(x - p.x, y - p.y) < 40);
  };
  if (!open(start)) throw new Error('始めのマスが歩けない');
  seen.add(start); q.push(start);
  while (q.length) {
    const k = q.pop()!, gx = k % GRID_W, gy = Math.floor(k / GRID_W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = gx + dx, ny = gy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const j = nx + ny * GRID_W;
      if (!seen.has(j) && open(j)) { seen.add(j); q.push(j); }
    }
  }
  return seen;
}

/** 丘の内の、門と切れ目から離れた歩けるマス（柵の輪の少し内）。 */
function innerSpot(g: Game, s: Site): { x: number; y: number } {
  const e = s.enclosure!;
  for (let a = 0; a < Math.PI * 2; a += 0.1) {
    const p = onRing(s, a, e.r - 50);
    if (g.world.nav[g.world.cellOf(p.x, p.y)] !== N_FREE) continue;
    if (Math.hypot(p.x - onRing(s, e.gate, e.r).x, p.y - onRing(s, e.gate, e.r).y) < 90) continue;
    if (Math.hypot(p.x - onRing(s, e.breach, e.r).x, p.y - onRing(s, e.breach, e.r).y) < 90) continue;
    return p;
  }
  throw new Error('丘の内に歩けるマスがない');
}

/** マスの集まりに、真ん中から r より遠いマスがあるか。 */
function reachesOut(set: Set<number>, s: Site, r: number): boolean {
  for (const k of set) {
    const x = (k % GRID_W) * CELL + CELL / 2, y = Math.floor(k / GRID_W) * CELL + CELL / 2;
    if (Math.hypot(x - s.x, y - s.y) > r) return true;
  }
  return false;
}

describe('処刑場の丘の柵と堀', () => {
  test.each(SEEDS)('門と切れ目を塞ぐと、丘の内から外へ歩いて出られない（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const e = s.enclosure!;
    const gate = onRing(s, e.gate, e.r), breach = onRing(s, e.breach, e.r);
    const inside = reach(g, innerSpot(g, s), [gate, breach], e.r + DITCH_OUT + 40, s);
    expect(reachesOut(inside, s, e.r + DITCH_OUT)).toBe(false);
  });

  test.each(SEEDS)('門からも、切れ目からも、ほかの入口を塞いだまま丘の内へ入れる（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const e = s.enclosure!;
    const gate = onRing(s, e.gate, e.r), breach = onRing(s, e.breach, e.r);
    const p = innerSpot(g, s), inner = g.world.cellOf(p.x, p.y);
    // 門だけ開ける：門の外から。
    expect(reach(g, gateOut(s), [breach]).has(inner)).toBe(true);
    // 切れ目だけ開ける：切れ目の外から。
    const out = onRing(s, e.breach, e.r + DITCH_OUT + 20);
    expect(reach(g, out, [gate]).has(inner)).toBe(true);
  });
});

describe('処刑場の丘へ人が出入りできる', () => {
  test.each(SEEDS)('騎士の挑める遠さのどの向きからも、騎士の道の引き方で、穢れの元の前まで道が引ける（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const front = g.world.sourceFront(s);
    // 集落は騎士の挑める遠さ（REACH_R）の内にある。門の側も、門から遠い裏手の側（柵を回り込む）も試す。
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
      const from = standSpot(g, s.x + Math.cos(a) * REACH_R * 0.8, s.y + Math.sin(a) * REACH_R * 0.8, 80);
      if (!from) continue;
      // 騎士が挑みに歩く時と同じ、調べるマスの上限（npc.ts の walk）。
      expect(findPath(g.world, from.x, from.y, front.x, front.y, -1, 20000), `向き ${a.toFixed(2)}`).not.toBeNull();
    }
  });

  test.each(SEEDS)('騎士が番人を減らしに行く所は、門の外の番人の持ち場に届く、歩けるマス（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const p = patrolSpot(s);
    expect(g.world.nav[g.world.cellOf(p.x, p.y)]).toBe(N_FREE);
    // 門の外の番人は、持ち場から追う遠さの内に来た者を追う。
    expect(Math.hypot(p.x - guardPosts(s)[0].x, p.y - guardPosts(s)[0].y)).toBeLessThan(POST_R);
  });

  // 首切り役人がいる間は柵の内に番人を置かず（役人が刑場の番を兼ねる。設計書 §51）、浄めた後に再び穢れると門の内・刑場にも置く。
  test.each(SEEDS.flatMap((seed) => [[seed, false], [seed, true]] as const))('番人は門の外の持ち場に出て、首切り役人のいない時は門の内・刑場にも出る（シード %i・浄めた後 %s）', (seed, after) => {
    const { g, s } = gallowsWorld(seed);
    g.undead.length = 0;
    if (after) g.siteState[s.id].everPurified = true;
    const o = gateOut(s);
    teleport(g, o.x, o.y + 0);
    run(g, 1);
    const guards = g.undead.filter((u) => u.leash === s.id && u.kind !== 'sourcelord');
    expect(guards.length).toBeGreaterThan(0);
    const posts = guardPosts(s, !after);
    expect(posts.length).toBe(after ? 6 : 3);
    for (const u of guards) expect(Math.min(...posts.map((p) => Math.hypot(p.x - u.x, p.y - u.y))), u.kind).toBeLessThan(50);
    // 番人の少ない始めの日にも、門の外・門の内・刑場に一人ずつ立つ。
    for (const p of posts.slice(0, 3)) expect(guards.some((u) => Math.hypot(p.x - u.x, p.y - u.y) < 50)).toBe(true);
  });

  test.each(SEEDS)('裏手の切れ目から入る者を、門の番人は追ってこない（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const e = s.enclosure!;
    g.undead.length = 0;
    const o = gateOut(s);
    teleport(g, o.x, o.y);
    run(g, 1);
    const gateGuards = g.undead.filter((u) => u.leash === s.id && u.anchor && Math.hypot(u.anchor.x - o.x, u.anchor.y - o.y) < 60);
    expect(gateGuards.length).toBeGreaterThan(0);
    // 切れ目の外へ移り、しばらく待つ。
    const b = onRing(s, e.breach, e.r + DITCH_OUT + 20);
    teleport(g, b.x, b.y);
    run(g, 6, { each: () => { g.body.hp = g.body.maxHp; } });
    for (const u of gateGuards) expect(Math.hypot(u.x - u.anchor!.x, u.y - u.anchor!.y), u.kind).toBeLessThan(POST_R);
  });
});

describe('夜の群れ', () => {
  test.each(SEEDS)('処刑場の丘から出る群れは、柵の外で湧く（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const e = s.enclosure!;
    for (const st of g.settlements) {
      for (let i = 0; i < 40; i++) {
        const p = spawnSpot(g, st, s, false);
        expect(Math.hypot(p.x - s.x, p.y - s.y)).toBeGreaterThan(e.r + DITCH_OUT);
      }
    }
  });
});

describe('柵の外に立てる物', () => {
  test.each(SEEDS)('晒しの道の首の杭と晒し台は、水の上に立たない（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const out = g.world.props.filter((p) => p.kind === 'execution' && (p.variant === EX_STAKE || p.variant === EX_PILLORY) && Math.hypot(p.x - s.x, p.y - s.y) < s.r + 200);
    expect(out.length).toBeGreaterThan(0);
    for (const p of out) expect(g.world.waterEdge(p.x, p.y)).toBeGreaterThan(14);
  });
});

describe('浄めた後', () => {
  test.each(SEEDS)('浄めた処刑場の丘の上には、新しい集落を開かない（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    s.purified = true;
    expect(roomFor(g, s.x + 100, s.y)).toBe(false);
  });
});

describe('穢れの樹', () => {
  test.each(SEEDS)('処刑場の丘の穢れの樹は、柵の内に根を張り、門と切れ目を塞がない（シード %i）', (seed) => {
    const { g, s } = gallowsWorld(seed);
    const e = s.enclosure!;
    const u = spawnTree(g, s)!;
    expect(u).toBeTruthy();
    expect(Math.hypot(u.x - s.x, u.y - s.y)).toBeLessThan(e.r - 20);
    for (const a of [e.gate, e.breach]) {
      const p = onRing(s, a, e.r);
      expect(Math.hypot(u.x - p.x, u.y - p.y)).toBeGreaterThan(50);
    }
  });
});
