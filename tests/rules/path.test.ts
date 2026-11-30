// 道探し（重さ対策）：遠回りの道も上限の中で見つかる・畑へ向かう住民は毎コマ道を引き直さない・
// 動く的は少し動いただけでは道を引き直さない。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import { GRID_W, GRID_H, CELL } from '../../src/game/constants';
import { findPath, residentPassable, cellCenter, N_BUILDING } from '../../src/world/nav';
import * as Residents from '../../src/game/residents';
import { newGame, teleport, toDay, standSpot, adultOf, STEP } from '../helpers/game';

/** (gx, gy) の格子から右下へ探して、住民が通れる格子。 */
function freeCell(g: Game, gx: number, gy: number): number {
  for (let r = 0; r < 40; r++)
    for (let dy = 0; dy <= r; dy++)
      for (let dx = 0; dx <= r; dx++) {
        const k = gx + dx + (gy + dy) * GRID_W;
        if (residentPassable(g.world, k)) return k;
      }
  throw new Error('通れる格子が見つからない');
}

describe('道探し', () => {
  test('大きく遠回りする道も、通れる格子の数より少ない調べで見つかる（同じ格子を何度も調べ直さない）', () => {
    // 以前は道のりの丸めで同じ格子を何度も調べ直し、遠回りの道探しが上限に当たって失敗していた（旅の人が川を突っ切った）。
    const g = newGame();
    const w = g.world;
    // 地図の真ん中に、南の端の近くだけ開いた壁を一本立てる。北の端の近くで、壁の左から右へ道を探す。
    const wx = GRID_W >> 1, gap = GRID_H - 6;
    for (let y = 0; y < GRID_H; y++) for (let x = wx; x < wx + 2; x++) if (y < gap) w.nav[x + y * GRID_W] = N_BUILDING;
    let free = 0;
    for (let k = 0; k < GRID_W * GRID_H; k++) if (residentPassable(w, k)) free++;
    const a = cellCenter(freeCell(g, wx - 30, 8)), b = cellCenter(freeCell(g, wx + 10, 8));
    const p = findPath(w, a.x, a.y, b.x, b.y, -1, free);
    expect(p, '道が見つかる').not.toBeNull();
    // 道は壁を越えず、南の切れ目を回る。
    expect(p!.every((k) => residentPassable(w, k))).toBe(true);
    expect(Math.max(...p!.map((k) => (k / GRID_W) | 0))).toBeGreaterThanOrEqual(gap);
  });

  test('畑へ向かう住民は、畑のどこに立つかを仕事を決めた時に一度だけ決め、毎コマ道を引き直さない', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    toDay(g);
    const farm = g.bOf(g.home).find((b) => b.type === 'farm' && b.progress >= 1)!;
    expect(farm).toBeDefined();
    const r = adultOf(g, g.home) as Resident;
    const from = standSpot(g, farm.x, farm.y, 160)!;
    r.job = 'farmer';
    r.x = from.x;
    r.y = from.y;
    r.inside = null;
    Residents.setTask(r, 'farm', farm.x, farm.y, farm.id);
    const task = r.task!;
    const keys = new Set<string>();
    let ticks = 0;
    while (r.task === task && task.phase === 0 && ticks < 20 / STEP) {
      r.satiety = 100;
      g.update(STEP, null);
      if (r.pathFor) keys.add(r.pathFor);
      ticks++;
    }
    expect(task.phase, '畑に着いて働き始める').toBe(1);
    expect(ticks).toBeGreaterThan(20);
    // 行き先は一つ（角に引っかかって引き直す分を少しだけ許す）。
    expect(keys.size).toBeLessThanOrEqual(3);
  });

  test('動く的へ歩く時：的が少し動いただけなら道をそのまま使い、大きく動くか地面が変わったら引き直す', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    const r = adultOf(g, g.home) as Resident;
    const from = standSpot(g, g.home.x, g.home.y, 120)!;
    const to = standSpot(g, g.home.x, g.home.y, 360)!;
    r.x = from.x;
    r.y = from.y;
    r.inside = null;
    Residents.setTask(r, 'hunt', to.x, to.y);
    Residents.walkTo(g, r, to.x, to.y, STEP);
    const first = r.pathFor;
    expect(first).toBeTruthy();
    const d = Math.hypot(to.x - r.x, to.y - r.y);
    // 少し動いた（16 より小さい）：引き直さない。
    Residents.walkTo(g, r, to.x + 10, to.y, STEP);
    expect(r.pathFor).toBe(first);
    // 残りの道のりの 4 分の 1 より大きく動いた：引き直す。
    Residents.walkTo(g, r, to.x + d / 4 + CELL * 4, to.y, STEP);
    expect(r.pathFor).not.toBe(first);
    // 地面が変わった（建物が建った・壊れた）：同じ行き先でも引き直す。
    const second = r.pathFor;
    g.world.navVersion++;
    Residents.walkTo(g, r, to.x + d / 4 + CELL * 4, to.y, STEP);
    expect(r.pathFor).not.toBe(second);
  });
});
