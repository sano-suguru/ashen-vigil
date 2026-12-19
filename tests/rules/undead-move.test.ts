// 屍者の歩み：足元のマスが塞がっても（水が上がる・物が建つ）、閉じ込められずに歩き出す。
import { describe, expect, test } from 'vitest';
import { separate, update } from '../../src/game/undead';
import type { Game } from '../../src/game/game';
import { newGame, run, noRaids, toDay, fencedOf, teleport, jumpToDusk, setNav } from '../helpers/game';
import { isWall, isGate } from '../../src/game/buildings';
import { cellCenter } from '../../src/world/nav';
import { N_BLOCK, N_FREE, N_WALL } from '../../src/world/world';
import { GRID_W, CELL } from '../../src/game/constants';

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
  test('屍者は近い住民を狙い、同じ距離なら先に見つけた相手を変えない', () => {
    const g = newGame();
    noRaids(g);
    jumpToDusk(g);
    const { x, y } = field(g);
    g.makeResident(g.home.id, 'm', 25, 'farmer', 'born', x - 80, y);
    const first = g.makeResident(g.home.id, 'm', 25, 'farmer', 'born', x - 32, y);
    g.makeResident(g.home.id, 'm', 25, 'farmer', 'born', x, y + 32);
    g.makeResident(g.home.id, 'm', 25, 'farmer', 'born', x - 25, y + 25);
    const z = g.spawnUndead('zombie', x, y, -1);
    z.sid = g.home.id;
    z.anim = 0.49; // 次の一歩で標的を選ぶ
    update(g, 1 / 60);
    expect(z.targetKind).toBe('resident');
    expect(z.targetId).toBe(first.id);
  });

  test.each(['zombie', 'sourcelord'] as const)('%s は持ち場の目印を回り込み、反対側に立つ主人公に打ちかかる', (kind) => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const c = g.world.cellOf(p.x - 48, p.y);
    const { x, y } = cellCenter(c);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
    teleport(g, x, y - (kind === 'sourcelord' ? 3 : 2) * CELL);
    const z = g.spawnUndead(kind, x, y + 2 * CELL, -1);
    z.anchor = { x, y, r: 100 };
    z.targetKind = 'body';
    let side = 0;
    const attacked = run(g, 8, {
      each: () => {
        side = Math.max(side, Math.abs(z.x - x));
        expect(g.world.nav[g.world.cellOf(z.x, z.y)]).toBe(N_FREE);
      },
      until: () => z.targetKind === 'body' && z.winding,
    });
    expect(side).toBeGreaterThanOrEqual(1.5 * CELL);
    expect(attacked).toBe(true);
  });

  test('足元とまわりのマスが塞がっても、屍者は閉じ込められず、集落へ向かって歩き出す', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.sid = g.home.id;
    const c = g.world.cellOf(z.x, z.y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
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
    for (let dy = -3; dy <= 3; dy++) for (let dx = -7; dx <= 1; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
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
      for (let dx = -1; dx <= 3; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
      setNav(g, c + dy * GRID_W - 2, N_WALL);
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
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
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
    for (let dy = -4; dy <= 4; dy++) { setNav(g, c + dy * GRID_W, N_WALL); setNav(g, c + dy * GRID_W + 1, N_WALL); }
    let out: { x: number } | null = null;
    run(g, 4, { each: () => { z.burnT = 0; if (!out && g.world.nav[g.world.cellOf(z.x, z.y)] === N_FREE) out = { x: z.x }; } });
    expect(out, '柵から降りた').toBeTruthy();
    expect(out!.x).toBeGreaterThan(p.x);
  });

  test('建った柵の上に立っていた屍者は、立っている柵をかじらずに、柵の外へ降りる', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    const wall = g.bOf(s).find((o) => isWall(o.type) && !isGate(o.type) && o.progress >= 1 && !o.broken)!;
    // 壁のマスのうち、いちばん内の物（外へ降りるのに、壁の上をいちばん長く歩く）。
    let k = -1;
    g.world.navOwner.forEach((o, i) => {
      if (o !== wall.id || g.world.nav[i] !== N_WALL) return;
      const p = cellCenter(i), q = k >= 0 ? cellCenter(k) : null;
      if (!q || Math.hypot(p.x - s.x, p.y - s.y) < Math.hypot(q.x - s.x, q.y - s.y)) k = i;
    });
    const c = cellCenter(k);
    const z = g.spawnUndead('zombie', c.x, c.y, -1);
    z.sid = s.id; // 集落の内を襲いに来た
    const d0 = Math.hypot(c.x - s.x, c.y - s.y);
    let out: { d: number } | null = null, inner = Infinity;
    run(g, 4, { each: () => {
      z.burnT = 0;
      inner = Math.min(inner, Math.hypot(z.x - s.x, z.y - s.y));
      if (!out && g.world.nav[g.world.cellOf(z.x, z.y)] === N_FREE) out = { d: Math.hypot(z.x - s.x, z.y - s.y) };
    } });
    expect(out, '柵から降りた').toBeTruthy();
    expect(out!.d).toBeGreaterThan(d0);
    expect(inner, '内へ降りていない').toBeGreaterThan(d0 - CELL);
    expect(wall.broken, '立っている柵をかじっていない').toBeFalsy();
  });

  test('柵の上の屍者は、外へ降りる先が塞がっていても（水・木・岩）、内へは降りない', () => {
    const g = newGame();
    noRaids(g);
    jumpToDusk(g);
    const p = field(g);
    const z = g.spawnUndead('zombie', p.x, p.y, -1);
    z.sid = g.home.id; // 集落（内）は西
    // 足元の縦一列を柵にし、その外（東）の 3 列を塞ぐ。
    const c = g.world.cellOf(z.x, z.y);
    for (let dy = -6; dy <= 6; dy++) {
      setNav(g, c + dy * GRID_W, N_WALL);
      for (let dx = 1; dx <= 3; dx++) setNav(g, c + dy * GRID_W + dx, N_BLOCK);
    }
    let west = Infinity;
    run(g, 4, { each: () => { z.burnT = 0; west = Math.min(west, z.x); } });
    expect(west, '内（西）へ降りていない').toBeGreaterThan(p.x - CELL / 2);
  });

  test('斜めに走る柵（マスは階段状）の上の屍者も、すぐ外が塞がっていても、内へは降りず外へ置き直される', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    // 集落の真ん中から斜め（45 度ほど）の向きにある柵のマス。
    let k = -1, ba = Infinity;
    g.world.navOwner.forEach((o, i) => {
      if (g.world.nav[i] !== N_WALL || !isWall(g.building(o)?.type ?? 'house') || g.building(o)?.sid !== s.id) return;
      const c = cellCenter(i), a = Math.abs(Math.abs(Math.atan2(c.y - s.y, c.x - s.x)) - Math.PI / 4);
      if (a < ba) { ba = a; k = i; }
    });
    const c = cellCenter(k), d0 = Math.hypot(c.x - s.x, c.y - s.y);
    // すぐ外（真ん中から遠い隣のマス）の空いたマスを塞ぐ（木や岩）。
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const n = k + dx + dy * GRID_W, q = cellCenter(n);
      if (g.world.nav[n] === N_FREE && Math.hypot(q.x - s.x, q.y - s.y) > d0) setNav(g, n, N_BLOCK);
    }
    const z = g.spawnUndead('zombie', c.x, c.y, -1);
    z.sid = s.id;
    let inner = Infinity;
    run(g, 3, { each: () => { z.burnT = 0; inner = Math.min(inner, Math.hypot(z.x - s.x, z.y - s.y)); } });
    expect(inner, '内へ降りていない').toBeGreaterThan(d0 - CELL);
    expect(g.world.nav[g.world.cellOf(z.x, z.y)], '柵から降りた').toBe(N_FREE);
  });

  test('柵のすぐ外が広く塞がっていても、柵に沿って横の内のマスへは置き直さない', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, s.x, s.y);
    jumpToDusk(g);
    // いちばん内に出た柵のマス。
    let k = -1, bd = Infinity;
    g.world.navOwner.forEach((o, i) => {
      if (g.world.nav[i] !== N_WALL || g.building(o)?.sid !== s.id || !isWall(g.building(o)!.type) || isGate(g.building(o)!.type)) return;
      const c = cellCenter(i), d = Math.hypot(c.x - s.x, c.y - s.y);
      if (d < bd) { bd = d; k = i; }
    });
    const c = cellCenter(k);
    // まわり 6 マスの、柵の外（真ん中から遠い）の空いたマスをすべて塞ぐ。内は空けたまま。
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const n = k + dx + dy * GRID_W, q = cellCenter(n);
      if (g.world.nav[n] === N_FREE && Math.hypot(q.x - s.x, q.y - s.y) > bd + CELL) setNav(g, n, N_BLOCK);
    }
    const z = g.spawnUndead('zombie', c.x, c.y, -1);
    z.sid = s.id;
    let inner = Infinity;
    run(g, 2, { each: () => { z.burnT = 0; inner = Math.min(inner, Math.hypot(z.x - s.x, z.y - s.y)); } });
    expect(inner, '内へ置き直されていない').toBeGreaterThan(bd - CELL);
  });
});

test('倒れて2.5秒たった者だけを取り除き、残った者の順を保つ', () => {
  const g = newGame();
  const { x, y } = field(g);
  g.undead = [];
  const first = g.spawnUndead('zombie', x, y, -1);
  const middle = g.spawnUndead('zombie', x, y, -1);
  const last = g.spawnUndead('zombie', x, y, -1);
  first.deadT = 1; middle.deadT = 2; last.deadT = 1.75;
  update(g, 0.25);
  expect(g.undead).toEqual([first, middle, last]);
  update(g, 0.25);
  expect(g.undead).toEqual([first, last]);
});

test('斜めに押される時、行き先が空いていても、横のマスの壁を抜けない', () => {
  const g = newGame();
  const p = field(g);
  const k = g.world.cellOf(p.x, p.y) - 4;
  const c = cellCenter(k);
  setNav(g, k + 1, N_WALL);
  const x = c.x + CELL / 2 - 0.1, y = c.y + CELL / 2 - 0.1;
  g.undead = [];
  const u = g.spawnUndead('zombie', x, y, -1);
  g.spawnUndead('zombie', x - 1, y - 1, -1);
  separate(g);
  expect(u.x).toBe(x);
  expect(u.y).toBeGreaterThan(y);
  expect(g.world.cellOf(u.x, u.y)).toBe(k + GRID_W);
});

test.each([95, 96, 97])('押し合う相手を絞っても、途中の鴉や倒れた者は押さず、末尾の相手を押す（%i体）', (n) => {
  const g = newGame();
  g.undead = [];
  const first = g.spawnUndead('wraith', 519, 512, -1);
  for (let i = 1; i < n - 1; i++) {
    const u = g.spawnUndead(i % 2 ? 'crow' : 'zombie', 520, 512, -1);
    if (u.kind === 'zombie') u.deadT = 1;
  }
  const last = g.spawnUndead('wraith', 521, 512, -1);
  separate(g);
  expect(first.x).toBe(517);
  expect(last.x).toBe(523);
  expect(g.undead.slice(1, -1).every((u) => u.x === 520)).toBe(true);
});

test('大群がマスをまたいで押し合っても、総当たりと一歩ごとの位置が一致する', () => {
  const g = newGame();
  g.undead = [];
  // 先頭の一体が右へ押され、最初のマスから二つ先の相手にも届く。31・32番の境をまたぐ。
  for (let i = 0; i < 161; i++) {
    const chain = i >= 28 && i <= 31;
    const x = i === 0 ? 15.9 : chain ? 14 + (i - 28) * 2 : i === 32 ? 32 : (i * 37) % 61;
    const y = i === 0 || chain || i === 32 ? 0 : 40 + (i * 11) % 50;
    const u = g.spawnUndead('wraith', 512 + x, 512 + y, -1);
    if (i > 32 && i % 13 === 0) u.emerge = 1;
    if (i > 32 && i % 7 === 0) u.deadT = 1;
    if (i > 32 && i % 17 === 0) u.kind = 'crow';
  }
  const expected = g.undead.map(u => ({ ...u }));
  const pair = { world: g.world, undead: expected.slice(0, 2) } as Game;
  for (let step = 0; step < 4; step++) {
    for (let i = 0; i < expected.length; i++) for (let j = i + 1; j < expected.length; j++) {
      pair.undead[0] = expected[i]; pair.undead[1] = expected[j];
      separate(pair);
    }
    separate(g);
    expect(g.undead[32].x).toBeGreaterThan(544);
    expect(g.undead).toEqual(expected);
  }
});
