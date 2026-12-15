// 屍者の歩み：足元のマスが塞がっても（水が上がる・物が建つ）、閉じ込められずに歩き出す。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import { newGame, run, noRaids, toDay } from '../helpers/game';
import { N_BLOCK, N_FREE, N_WALL } from '../../src/world/world';
import { GRID_W } from '../../src/game/constants';

/** 集落の東の、まわりが開けた所（集落へ向かう道筋に木や岩がない）。 */
function field(g: Game): { x: number; y: number } {
  g.body.x = g.home.x - 900; g.body.y = g.home.y;
  for (let d = 500; d < 800; d += 8)
    for (const oy of [0, -40, 40, -80, 80]) {
      const x = g.home.x + d, y = g.home.y + oy;
      let open = true;
      for (let dy = -24; dy <= 24 && open; dy += 8) for (let dx = -120; dx <= 24 && open; dx += 8) open = g.world.nav[g.world.cellOf(x + dx, y + dy)] === N_FREE;
      if (open) return { x, y };
    }
  throw new Error('東に開けた所がない');
}

describe('屍者の歩み', () => {
  test('足元とまわりのマスが塞がっても、屍者は閉じ込められず、集落へ向かって歩き出す', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.sid = g.home.id;
    const c = g.world.cellOf(z.x, z.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) g.world.nav[c + dy * GRID_W + dx] = N_BLOCK;
    const d0 = Math.hypot(z.x - g.home.x, z.y - g.home.y);
    run(g, 4, { each: () => { z.burnT = 0; } });
    expect(g.world.nav[g.world.cellOf(z.x, z.y)]).toBe(N_FREE);
    expect(d0 - Math.hypot(z.x - g.home.x, z.y - g.home.y)).toBeGreaterThan(5);
  });

  test('塞がった所（増水した川など）に閉じ込められた屍者は、行き先の側へ突き抜けず、いちばん近い歩けるマスへ出る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.sid = g.home.id; // 集落は西
    // 屍者の足元から西へ 7 マス、上下 3 マスを塞ぐ（屍者は東の縁から 2 マス内）。いちばん近い歩けるマスは東。
    const c = g.world.cellOf(z.x, z.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -7; dx <= 1; dx++) g.world.nav[c + dy * GRID_W + dx] = N_BLOCK;
    let out: { x: number } | null = null;
    run(g, 4, { each: () => { z.burnT = 0; if (!out && g.world.nav[g.world.cellOf(z.x, z.y)] === N_FREE) out = { x: z.x }; } });
    expect(out, '歩けるマスへ出た').toBeTruthy();
    expect(out!.x).toBeGreaterThan(p.x);
  });

  test('いちばん近い歩けるマスが柵の向こうなら、柵のこちら側の歩けるマスへ出る（柵に突き当たって止まらない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.sid = g.home.id;
    // 屍者のまわり（西へ 1・東へ 3 マス、上下 3 マス）を塞ぎ、西の 2 マス目に柵を立てる。歩けるマスは柵の向こう（西 3 マス目）が近く、こちら側は東 4 マス目。
    const c = g.world.cellOf(z.x, z.y);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -1; dx <= 3; dx++) g.world.nav[c + dy * GRID_W + dx] = N_BLOCK;
      g.world.nav[c + dy * GRID_W - 2] = N_WALL;
    }
    let out: { x: number } | null = null;
    run(g, 4, { each: () => { z.burnT = 0; if (!out && g.world.nav[g.world.cellOf(z.x, z.y)] === N_FREE) out = { x: z.x }; } });
    expect(out, '歩けるマスへ出た').toBeTruthy();
    expect(out!.x).toBeGreaterThan(p.x);
  });

  test('近くに歩けるマスがないほど広く塞がった所では、屍者は行き先へ渡り切らずに止まる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.sid = g.home.id;
    // 屍者のまわり 8 マスを塞ぐ（いちばん近い立てるマスを探す輪より広い）。
    const c = g.world.cellOf(z.x, z.y);
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) g.world.nav[c + dy * GRID_W + dx] = N_BLOCK;
    run(g, 4, { each: () => { z.burnT = 0; } });
    expect(Math.hypot(z.x - p.x, z.y - p.y)).toBeLessThan(1);
  });

  test('直した柵の上に立っていた屍者は、行き先（集落の内）ではなく、柵の外へ降りる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.sid = g.home.id; // 集落は西
    // 足元の縦一列を柵にする（直した柵の上に立っている）。厚い壁でも降りられるよう、東の隣の列も柵にする。
    const c = g.world.cellOf(z.x, z.y);
    for (let dy = -4; dy <= 4; dy++) { g.world.nav[c + dy * GRID_W] = N_WALL; g.world.nav[c + dy * GRID_W + 1] = N_WALL; }
    let out: { x: number } | null = null;
    run(g, 4, { each: () => { z.burnT = 0; if (!out && g.world.nav[g.world.cellOf(z.x, z.y)] === N_FREE) out = { x: z.x }; } });
    expect(out, '柵から降りた').toBeTruthy();
    expect(out!.x).toBeGreaterThan(p.x);
  });
});
