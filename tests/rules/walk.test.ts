// 人の歩き方（設計書 §31）：建物の中を行き先にしても、近くの立てる所に着けば着いたとみなす・
// 長く近づけなければ諦める・建物や柵をすり抜けない・戸口には入れる・うろつく行き先は立てる所から選ぶ。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Task } from '../../src/game/types';
import { GRID_W, CELL } from '../../src/game/constants';
import { residentPassable, standCell, N_BUILDING } from '../../src/world/nav';
import { isStanding } from '../../src/game/buildings';
import * as Residents from '../../src/game/residents';
import { newGame, teleport, toDay, standSpot, fieldSpot, STEP } from '../helpers/game';

/** 主人公でない、集落の大人を一人。外に出して、腹を満たしておく。 */
function someone(g: Game): Resident {
  const r = g.rOf(g.home).find((o) => o.age >= 15 && o.id !== g.heroRid && o.job !== 'priest' && o.job !== 'watchman')!;
  Residents.leave(g, r);
  r.satiety = 100;
  return r;
}

/** 野で、まわり（半径 rad 格子）がすべて人の通れる格子の、真ん中の格子。 */
function openCell(g: Game, rad = 14): { gx: number; gy: number } {
  const w = g.world;
  const f = fieldSpot(g, g.home, 700);
  const fx = Math.floor(f.x / CELL), fy = Math.floor(f.y / CELL);
  for (let r = 0; r < 60; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const gx = fx + dx, gy = fy + dy;
        let ok = true;
        for (let y = -rad; y <= rad && ok; y++) for (let x = -rad; x <= rad && ok; x++) ok = residentPassable(w, gx + x + (gy + y) * GRID_W);
        if (ok) return { gx, gy };
      }
  throw new Error('開けた野が見つからない');
}

function block(g: Game, gx: number, gy: number): void {
  g.world.nav[gx + gy * GRID_W] = N_BUILDING;
}

/** 格子の中心の座標。 */
const at = (gx: number, gy: number) => ({ x: gx * CELL + CELL / 2, y: gy * CELL + CELL / 2 });

/**
 * walkTo を直に呼んで歩かせる。着いたら 'arrived'、仕事を諦めたら 'gave-up'、時間内にどちらもなければ 'walking'。
 * 歩いている間、一度でも通れない格子に入ったら passedWall を立てる。
 */
function walkFor(g: Game, r: Resident, x: number, y: number, sec: number, near = 4) {
  const task = r.task;
  let passedWall = false, t = 0;
  for (; t < sec; t += STEP) {
    const arrived = Residents.walkTo(g, r, x, y, STEP, -1, near);
    if (!residentPassable(g.world, g.world.cellOf(r.x, r.y))) passedWall = true;
    if (arrived) return { end: 'arrived' as const, t, passedWall };
    if (r.task !== task) return { end: 'gave-up' as const, t, passedWall };
  }
  return { end: 'walking' as const, t, passedWall };
}

describe('人の歩き方（§31）', () => {
  test('建物の中を行き先にしても、近くの立てる格子（道探しが代わりに目指す所）に入れば着いたとみなす', () => {
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    const from = at(gx - 6, gy);
    r.x = from.x; r.y = from.y;
    const goal = at(gx, gy);
    Residents.setTask(r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, 10);
    expect(res.end).toBe('arrived');
    expect(res.passedWall, '建物に入り込まない').toBe(false);
    expect(g.world.cellOf(r.x, r.y)).toBe(standCell(g.world, goal.x, goal.y));
  });

  test('代わりの格子に立っている時に建物の中を行き先にされたら、その場で着いたとみなす（足踏みしない）', () => {
    // 以前は長さ 0 の道が返り、本当の行き先へまっすぐ歩いて壁にぶつかり続けた。
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    const goal = at(gx, gy);
    const k = standCell(g.world, goal.x, goal.y);
    const c = at(k % GRID_W, (k / GRID_W) | 0);
    r.x = c.x; r.y = c.y;
    Residents.setTask(r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, 1);
    expect(res.end).toBe('arrived');
  });

  test('長く近づけなければ、仕事を諦めて次を選べるようにする（決まった時間のうちに）', () => {
    // 囲いの中の行き先。囲いの外のすぐそばからは、道がなく、まっすぐ歩いても壁にぶつかるだけ。
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) === 2 || Math.abs(y) === 2) block(g, gx + x, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    const from = at(gx - 3, gy);
    r.x = from.x; r.y = from.y;
    const goal = at(gx, gy);
    Residents.setTask(r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, Residents.GIVE_UP_SEC + 3);
    expect(res.end).toBe('gave-up');
    expect(r.task).toBeNull();
    expect(res.passedWall, '囲いをすり抜けない').toBe(false);
  });

  test('行き先が壁の中なら、手前で止まり、壁に入り込まない', () => {
    // 以前は行き先まで 14 より近く、動けない時は当たり判定なしで進み、建物の角や柵をすり抜けた。
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -8; y <= 8; y++) block(g, gx, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    const from = at(gx - 1, gy);
    r.x = from.x; r.y = from.y;
    const goal = { x: gx * CELL + CELL - 1, y: from.y };
    Residents.setTask(r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, 5);
    expect(res.passedWall, '壁に入り込まない').toBe(false);
    expect(res.end).toBe('arrived');
    expect(r.x).toBeLessThan(gx * CELL);
  });

  test('行き先が壁のすぐ向こうでも、壁をすり抜けずに回り込んで着く（回り道の間は諦めない）', () => {
    const g = newGame();
    const { gx, gy } = openCell(g);
    for (let y = -8; y <= 8; y++) block(g, gx, gy + y);
    g.world.navVersion++;
    const r = someone(g);
    r.x = gx * CELL - 2; r.y = gy * CELL + CELL / 2;
    const goal = { x: (gx + 1) * CELL + 2, y: r.y };
    expect(Math.hypot(goal.x - r.x, goal.y - r.y)).toBeLessThan(14);
    Residents.setTask(r, 'wander', goal.x, goal.y);
    const res = walkFor(g, r, goal.x, goal.y, 30);
    expect(res.passedWall, '壁をすり抜けない').toBe(false);
    expect(res.end).toBe('arrived');
  });

  test('家の戸口へ歩けば着き、中に入れる（戸口は建物の格子の上でも）', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    const r = someone(g);
    const house = g.bOf(g.home).find((b) => b.type === 'house' && isStanding(b))!;
    expect(house).toBeDefined();
    const from = standSpot(g, house.doorX, house.doorY + 10, 50)!;
    r.x = from.x; r.y = from.y;
    Residents.setTask(r, 'home', house.doorX, house.doorY, house.id);
    const res = walkFor(g, r, house.doorX, house.doorY, 15, 5);
    expect(res.end).toBe('arrived');
    expect(res.passedWall).toBe(false);
    Residents.enter(g, r, house);
    expect(r.inside).toBe(house.id);
  });

  test('建物の中を行き先にしたうろつきは、決まった時間のうちに終わる（着くか諦める）', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const r = someone(g);
    const house = g.bOf(g.home).find((b) => b.type === 'house' && isStanding(b))!;
    expect(Residents.canStand(g, house.x, house.y), '家の真ん中には立てない').toBe(false);
    const from = standSpot(g, house.x, house.y, 60)!;
    r.x = from.x; r.y = from.y;
    const task = Residents.setTask(r, 'wander', house.x, house.y);
    let t = 0;
    for (; t < Residents.GIVE_UP_SEC + 10 && r.task === task && r.inside == null; t += STEP) {
      r.satiety = 100;
      g.update(STEP, null);
    }
    expect(r.task, 'うろつきが終わっている').not.toBe(task);
  });

  test('手の空いた人がうろつく行き先は、立てる所から選ぶ', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const r = someone(g);
    r.job = 'none';
    r.task = null;
    let n = 0, bad = 0;
    for (let i = 0; i < 4000 && n < 150; i++) {
      r.satiety = 100;
      r.inside = null;
      g.update(STEP, null);
      const t = r.task as Task | null;
      if (t?.kind === 'wander') {
        n++;
        if (!Residents.canStand(g, t.x, t.y)) bad++;
        r.task = null;
      }
    }
    expect(n).toBeGreaterThan(100);
    expect(bad).toBe(0);
  });
});
