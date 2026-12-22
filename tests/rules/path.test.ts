// 経路探索（負荷対策）：遠回りの道も上限の中で見つかる・遠い道は何フレームかに分けて引ける・畑へ向かう住民は毎フレーム道を引き直さない・
// 動く的は少し動いただけでは道を引き直さない。
// アンデッドの進路（フローフィールド）：柵と建物を考えた近さが正しく、1 回の計算が軽い。
import { describe, expect, test, vi } from 'vitest';
import { CLIFF_CELL_REACH, CLIFF_SHADE_REACH } from '../../src/world/cliffs';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';
import { GRID_W, GRID_H, CELL, RAID_RANGE } from '../../src/game/constants';
import { findPath, PathJob, residentPassable, cellCenter, standCell, FlowField, N_BUILDING, N_BLOCK, N_WALL, N_GATE, N_FREE, sameLand, landParts } from '../../src/world/nav';
import * as Residents from '../../src/game/residents';
import * as Village from '../../src/game/village';
import { G_GRASS, G_WATER } from '../../src/world/world';
import { Rng } from '../../src/core/rng';
import { newGame, teleport, toDay, standSpot, adultOf, STEP } from '../helpers/game';
import { cpuMs } from '../helpers/cpu';

/** (gx, gy) のマスから右下へ探して、住民が通れるマス。 */
function freeCell(g: Game, gx: number, gy: number): number {
  for (let r = 0; r < 40; r++)
    for (let dy = 0; dy <= r; dy++)
      for (let dx = 0; dx <= r; dx++) {
        const k = gx + dx + (gy + dy) * GRID_W;
        if (residentPassable(g.world, k)) return k;
      }
  throw new Error('通れる格子が見つからない');
}

/** a から b まで、住民が通れるマスだけを縦横斜めにたどって着けるか。 */
function walkable(w: Game['world'], a: number, b: number): boolean {
  // 重いループなので、import した値をローカル変数にコピーする（AGENTS.md）。
  const W = GRID_W, passable = residentPassable;
  const seen = new Uint8Array(W * GRID_H), todo = [a], D8 = [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1];
  seen[a] = 1;
  while (todo.length) {
    const k = todo.pop()!;
    if (k === b) return true;
    const x = k % W;
    for (const d of D8) {
      const j = k + d;
      if (j < 0 || j >= seen.length || seen[j] || Math.abs((j % W) - x) > 1 || !passable(w, j)) continue;
      seen[j] = 1;
      todo.push(j);
    }
  }
  return false;
}

describe('経路探索', () => {
  test('建物を動かして向きと型を変えた後も、新しい建物から組み直した時と同じマスを塞ぐ', () => {
    const g = newGame();
    const house = g.buildings.find((b) => b.type === 'house' && b.progress >= 1)!;
    const cells = () => {
      Village.rebuildNav(g);
      const keys: number[] = [];
      g.world.navOwner.forEach((id, k) => { if (id === house.id) keys.push(k); });
      return keys;
    };
    const before = cells();
    house.x += CELL * 12;
    house.rot += Math.PI / 2;
    house.variant = house.variant === 1 ? 0 : 1;
    const after = cells();
    expect(after.length).toBeGreaterThan(0);
    expect(after).not.toEqual(before);
    g.buildings[g.buildings.indexOf(house)] = { ...house };
    expect(cells()).toEqual(after);
  });

  test('上下が同じ長さの迂回路で、選ぶマスとフレームの予算から引く探索数が変わらない', () => {
    const g = newGame(), w = g.world, W = GRID_W;
    const center = w.cellOf(g.home.x, g.home.y);
    // 中央の壁の上下に同じだけ空けて、左から右に進む。
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) w.nav[center + x + W * y] = x === 0 && Math.abs(y) < 3 ? N_BLOCK : N_FREE;
    const a = cellCenter(center - 4), b = cellCenter(center + 4);
    const stats = { nodes: 0 };
    const route = findPath(w, a.x, a.y, b.x, b.y, -1, 1000, stats);
    expect(route?.map((k) => k - center)).toEqual([W - 3, 2 * W - 2, 3 * W - 1, 3 * W, 3 * W + 1, 2 * W + 2, W + 3, 4]);
    expect(stats.nodes).toBe(24);
  });

  test('上限に達した道をもう一度探しても予算を同じだけ使い、上限や通れる所が変われば道が見つかる', () => {
    const w = newGame().world, W = GRID_W;
    w.baseNav.fill(N_FREE);
    w.baseVersion++;
    w.nav.fill(N_FREE);
    w.navOwner.fill(-1);
    // 長い壁を挟んで向かい合う。真ん中の一枚だけは、建物への立ち入りを許せば通れる。
    const mid = 300 * W + 300;
    for (let y = -160; y <= 160; y++) w.nav[mid + y * W] = N_BUILDING;
    w.navOwner[mid] = 7;
    const a = cellCenter(mid - 1), b = cellCenter(mid + 1);
    const stats = { nodes: 0 };
    const route = (limit = 10000, owner = -1) => findPath(w, a.x, a.y, b.x, b.y, owner, limit, stats);
    expect(route()).toBeNull();
    expect(stats.nodes).toBe(10001);
    stats.nodes = 0;
    expect(route()).toBeNull();
    expect(stats.nodes).toBe(10001);
    expect(route(400000)).not.toBeNull();
    expect(route(10000, 7)).toEqual([mid, mid + 1]);
    w.nav[mid] = N_FREE;
    w.navVersion++;
    expect(route()).toEqual([mid, mid + 1]);

    // 壁を戻した後、祭壇の追加のように地形側だけが変わり、出発点から出られなくなった。
    w.nav[mid] = N_BUILDING;
    w.navVersion++;
    expect(route()).toBeNull();
    expect(stats.nodes).toBe(10001);
    for (const k of [mid - 2, mid - 1 - W, mid - 1 + W]) w.baseNav[k] = w.nav[k] = N_BLOCK;
    w.baseVersion++;
    expect(route()).toBeNull();
    expect(stats.nodes).toBe(1);
  });

  test('探索した範囲の外だけ変われば上限まで同じだけ探し、端の隣の壁が開けば通る', () => {
    const w = newGame().world, W = GRID_W;
    w.baseNav.fill(N_FREE);
    w.baseVersion++;
    w.nav.fill(N_FREE);
    w.navOwner.fill(-1);
    // 地図の上端から下端まで続く壁。左側から探すと、壁は候補に入らないが通行を調べている。
    const gap = 300;
    for (let k = gap; k < w.nav.length; k += W) w.nav[k] = N_BUILDING;
    const a = cellCenter(gap - 1), b = cellCenter(gap + 1);
    const stats = { nodes: 0 };
    const route = () => findPath(w, a.x, a.y, b.x, b.y, -1, 10000, stats);
    expect(route()).toBeNull();
    expect(stats.nodes).toBe(10001);
    w.nav[w.nav.length - 1] = N_BUILDING;
    w.navVersion++;
    stats.nodes = 0;
    expect(route()).toBeNull();
    expect(stats.nodes).toBe(10001);
    w.nav[gap] = N_FREE;
    w.navVersion++;
    expect(route()).toEqual([gap, gap + 1]);
    expect(stats.nodes).toBe(2);
  });

  test('地図の両端は行をまたいでつながらず、四隅から斜めに進む時も角を切らない', () => {
    const w = newGame().world, W = GRID_W, H = GRID_H;
    w.baseNav.fill(N_FREE);
    w.baseVersion++;
    w.nav.fill(N_BLOCK);
    const path = (a: number, b: number) => {
      const start = cellCenter(a), end = cellCenter(b);
      return findPath(w, start.x, start.y, end.x, end.y);
    };
    w.nav[W - 1] = w.nav[W] = N_FREE;
    expect(path(W - 1, W)).toBeNull();
    expect(path(W, W - 1)).toBeNull();
    for (const x of [0, W - 1]) for (const y of [0, H - 1]) {
      const start = x + y * W, dx = x ? -1 : 1, dy = y ? -W : W;
      const end = start + dx + dy;
      w.nav.fill(N_BLOCK);
      w.nav[start] = w.nav[end] = w.nav[start + dx] = N_FREE;
      expect(path(start, end)).toEqual([start + dx, end]);
      w.nav[start + dy] = N_FREE;
      expect(path(start, end)).toEqual([end]);
    }
  });

  test('大きく遠回りする道も、通れるマスの数より少ない調べで見つかる（同じグリッドを何度も調べ直さない）', () => {
    // 以前は道のりの丸めで同じグリッドを何度も調べ直し、遠回りの経路探索が上限に当たって失敗していた（旅の人が川を突っ切った）。
    const g = newGame();
    const w = g.world;
    // 地図の真ん中あたりに、南の端の近くだけ開いた壁を一本立てる。北の端の近くで、壁の左から右へ道を探す。
    // 壁で切ると、川の渡れる所が壁の片側にしかなくて向こうへ着けなくなる世界もあるので、南の切れ目を回って着ける列に立てる。
    const gap = GRID_H - 6;
    let wx = -1, ka = -1, kb = -1;
    for (let i = 0; i < 20 && wx < 0; i++) {
      const c = (GRID_W >> 1) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 24;
      const keep: number[] = [];
      for (let y = 0; y < gap; y++) for (let x = c; x < c + 2; x++) keep.push(w.nav[x + y * GRID_W]);
      for (let y = 0; y < gap; y++) for (let x = c; x < c + 2; x++) w.nav[x + y * GRID_W] = N_BUILDING;
      const a = freeCell(g, c - 30, 8), b = freeCell(g, c + 10, 8);
      if (walkable(w, a, b)) { wx = c; ka = a; kb = b; break; }
      let j = 0;
      for (let y = 0; y < gap; y++) for (let x = c; x < c + 2; x++) w.nav[x + y * GRID_W] = keep[j++];
    }
    expect(wx, '南の切れ目を回って着ける壁の列がある').toBeGreaterThan(0);
    let free = 0;
    for (let k = 0; k < GRID_W * GRID_H; k++) if (residentPassable(w, k)) free++;
    const a = cellCenter(ka), b = cellCenter(kb);
    const p = findPath(w, a.x, a.y, b.x, b.y, -1, free);
    expect(p, '道が見つかる').not.toBeNull();
    // 道は壁を越えず、南の切れ目を回る。
    expect(p!.every((k) => residentPassable(w, k))).toBe(true);
    expect(Math.max(...p!.map((k) => (k / GRID_W) | 0))).toBeGreaterThanOrEqual(gap);
  });

  test('畑へ向かう住民は、畑のどこに立つかを仕事を決めた時に一度だけ決め、毎フレーム道を引き直さない', () => {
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
    Residents.setTask(g, r, 'farm', farm.x, farm.y, farm.id);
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
    Residents.setTask(g, r, 'hunt', to.x, to.y);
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

  test(' 1 フレームの経路探索の量を使い切ったら、道のまだない住民はその場で待ち、何フレームか待っても量がなければ、そのまま道を引く', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    const r = adultOf(g, g.home) as Resident;
    const from = standSpot(g, g.home.x, g.home.y, 120)!;
    const to = standSpot(g, g.home.x, g.home.y, 360)!;
    r.x = from.x;
    r.y = from.y;
    r.inside = null;
    r.pathFor = '';
    g.pathBudget = 0;
    // 1 フレームに何度呼ばれても、待ったのは 1 フレームと数える。
    for (let i = 0; i < Residents.PATH_WAIT_MAX; i++) {
      g.frame++;
      expect(Residents.walkTo(g, r, to.x, to.y, STEP)).toBe(false);
      expect(Residents.walkTo(g, r, to.x, to.y, STEP)).toBe(false);
    }
    expect([r.x, r.y]).toEqual([from.x, from.y]);
    expect(r.pathFor).toBe('');
    // 待ちすぎた人は、量がなくても道を引いて歩き出す（毎フレーム先に量を使う人がいても、いつまでも待たない）。
    g.frame++;
    Residents.walkTo(g, r, to.x, to.y, STEP);
    expect(r.path.length).toBeGreaterThan(0);
    expect(Math.hypot(r.x - from.x, r.y - from.y)).toBeGreaterThan(0);
  });

  test('量を使い切ったフレームに地面が変わっても、前の道のある住民はその続きを歩いて待つ（皆がそろって立ち止まらない）', () => {
    const g = newGame();
    teleport(g, g.home.x, g.home.y + 30);
    const r = adultOf(g, g.home) as Resident;
    const from = standSpot(g, g.home.x, g.home.y, 120)!;
    const to = standSpot(g, g.home.x, g.home.y, 360)!;
    r.x = from.x;
    r.y = from.y;
    r.inside = null;
    r.pathFor = '';
    Residents.walkTo(g, r, to.x, to.y, STEP);
    const key = r.pathFor;
    expect(r.path.length).toBeGreaterThan(0);
    g.world.navVersion++;
    g.pathBudget = 0;
    g.frame++;
    const x0 = r.x, y0 = r.y;
    Residents.walkTo(g, r, to.x, to.y, STEP);
    expect(r.pathFor, '道は引き直していない').toBe(key);
    expect(Math.hypot(r.x - x0, r.y - y0)).toBeGreaterThan(0);
 
    // 行き先が変わった時は、前の道（別の所へ向かう）を歩かず、その場で待つ。
    const other = standSpot(g, g.home.x, g.home.y - 300, 120)!;
    g.frame++;
    const x1 = r.x, y1 = r.y;
    expect(Residents.walkTo(g, r, other.x, other.y, STEP)).toBe(false);
    expect([r.x, r.y]).toEqual([x1, y1]);
  });

  test('経路探索の量はフレームごとに満たし、フレームの外（確かめなど）では限らない', () => {
    const g = newGame();
    g.pathBudget = 0;
    g.update(STEP, null);
    expect(g.pathBudget).toBe(Infinity);
  });
});

describe('何フレームかに分ける経路探索（遠い旅の道）', () => {
  /** 遠く離れた二つの集落（世界の端から端なので、旅の上限より多く探してよい）。 */
  const far = (g: Game) => {
    const ss = g.settlements.filter((s) => !s.fallen && !s.holy); // 聖都へは旅をしない（§34）
    let best = [ss[0], ss[1]], bd = 0;
    for (const a of ss) for (const b of ss) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > bd && sameLand(g.world, a.x, a.y, b.x, b.y)) { bd = d; best = [a, b]; } }
    return best;
  };

  test('縦横と斜めの歩数が同じ道で候補を増やさず、上限内で壁を回り込める', () => {
    const w = newGame().world;
    w.baseNav.fill(N_FREE);
    w.baseVersion++;
    w.nav.fill(N_BLOCK);
    // 100×60 の広場で、上端から 50 マスの壁の下を回る。広場には同じ長さの道が多い。
    const W = GRID_W;
    for (let y = 0; y < 60; y++) w.nav.fill(N_FREE, y * W, y * W + 100);
    for (let y = 0; y < 50; y++) w.nav[80 + y * W] = N_BLOCK;
    const a = cellCenter(0), b = cellCenter(90 + 40 * W);
    const job = PathJob.forTrip(w, a.x, a.y, b.x, b.y, 4000);
    while (!job.step(100)) expect(job.spent).toBe(100);
    expect(job.result).toHaveLength(91);
    expect(job.result).toContain(80 + 50 * W);
    const whole = PathJob.forTrip(w, a.x, a.y, b.x, b.y, 4000);
    whole.step(Infinity);
    expect(job.result).toEqual(whole.result);
    expect(job.nodes).toBe(whole.nodes);
  });

  test('少しずつ進めても、答えは一度に引いた道と同じ', () => {
    const g = newGame();
    const [a, b] = far(g);
    const whole = findPath(g.world, a.x, a.y, b.x, b.y, -1, 1600000);
    expect(whole && whole.length).toBeGreaterThan(50);
    const job = new PathJob(g.world, a.x, a.y, b.x, b.y, -1, 1600000);
    let steps = 0;
    while (!job.step(200)) steps++;
    expect(steps).toBeGreaterThan(1);
    expect(job.result).toEqual(whole);
  });

  test('間にほかの経路探索や、ほかの分ける経路探索が走っても、答えは変わらない', () => {
    const g = newGame();
    const [a, b] = far(g);
    const whole = findPath(g.world, a.x, a.y, b.x, b.y, -1, 1600000);
    const job = new PathJob(g.world, a.x, a.y, b.x, b.y, -1, 1600000);
    const other = new PathJob(g.world, b.x, b.y, a.x, a.y, -1, 1600000);
    for (let i = 0; !job.done; i++) {
      expect(i, '引き終える').toBeLessThan(10000);
      job.step(300);
      findPath(g.world, a.x, a.y, a.x + 200, a.y + 100);
      if (i % 3 === 0 && i < 30) other.step(300); // 途中の値を取られたら、次は初めから引き直す（取られ続ければ長い道は引き終えないので、初めの間だけ）
    }
    expect(job.result).toEqual(whole);
  });

  test('引く間に地面が変わったら（建物が建つ・川の様子が変わる）、初めから引き直す', () => {
    const g = newGame();
    const [a, b] = far(g);
    const job = new PathJob(g.world, a.x, a.y, b.x, b.y, -1, 1600000);
    for (let i = 0; i < 3; i++) job.step(50);
    expect(job.done).toBe(false);
    expect(job.nodes).toBe(150);
    g.world.navVersion++;
    job.step(50);
    expect(job.nodes).toBe(50);
    while (!job.step(5000));
    expect(job.result).toEqual(findPath(g.world, a.x, a.y, b.x, b.y, -1, 1600000));
  });

  test('地面が何度も変わっても（木が切られるたびなど）、引き直すのは数回までで、いつかは引き終える', () => {
    const g = newGame();
    const [a, b] = far(g);
    const job = new PathJob(g.world, a.x, a.y, b.x, b.y, -1, 1600000);
    job.step(50);
    let redone = 0;
    for (let i = 0; i < 10 && !job.done; i++) {
      const before = job.nodes;
      g.world.navVersion++;
      job.step(50);
      if (job.nodes <= before) redone++;
    }
    expect(redone).toBeGreaterThan(0);
    expect(redone).toBeLessThan(10);
    while (!job.step(5000));
    expect(job.done).toBe(true);
  });

  test('道のない所（別の陸・上限を越える）は、空でなく null を返す', () => {
    const g = newGame();
    const [a, b] = far(g);
    const job = new PathJob(g.world, a.x, a.y, b.x, b.y, -1, 50);
    while (!job.step(1000));
    expect(job.result).toBeNull();
  });
});

describe('アンデッドの進路（フローフィールド）', () => {
  /** 集落の周りに柵の輪（門つき）と建物を一つ置いた世界。目標は集落の真ん中。 */
  function walled() {
    const g = newGame();
    const w = g.world, s = g.home;
    const cx = Math.floor(s.x / CELL), cy = Math.floor(s.y / CELL);
    // 輪の内とすぐ外は、もとの家や物を除いて開けた地面にする（門の内へ寄る道が、集落の家の並びで塞がらないように）。
    for (let y = -15; y <= 15; y++) for (let x = -15; x <= 15; x++) w.nav[cx + x + (cy + y) * GRID_W] = N_FREE;
    for (let a = 0; a < 360; a += 1) {
      const t = (a * Math.PI) / 180;
      const k = Math.round(cx + Math.cos(t) * 12) + Math.round(cy + Math.sin(t) * 12) * GRID_W;
      w.nav[k] = a < 10 ? N_GATE : N_WALL;
      w.navOwner[k] = a < 10 ? 2 : 1;
    }
    for (let y = -3; y <= 3; y++) for (let x = 4; x <= 7; x++) w.nav[cx + x + (cy + y) * GRID_W] = N_BUILDING;
    w.nav[cx + cy * GRID_W] = 0;
    return { g, w, s, wallCost: (owner: number) => (owner === 1 ? 30 : 5) };
  }

  test('柵や門は越えるのに手間がかかり、建物と塞がった所は通らない（素直に一つずつ調べた答えと同じ）', () => {
    const { w, s, wallCost } = walled();
    const half = 400;
    const f = new FlowField();
    f.compute(w, s.x, s.y, half, [{ x: s.x, y: s.y }], wallCost);
    // 比べる相手：同じウィンドウを、ヒープを使わずに、変わらなくなるまで何度もなめる。
    const { gx0, gy0, w: fw, h: fh } = f;
    const ref = new Float64Array(fw * fh).fill(1e9);
    ref[Math.floor(s.x / CELL) - gx0 + (Math.floor(s.y / CELL) - gy0) * fw] = 0;
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    for (let changed = true; changed; ) {
      changed = false;
      for (let ly = 0; ly < fh; ly++)
        for (let lx = 0; lx < fw; lx++) {
          const c0 = ref[lx + ly * fw];
          if (c0 >= 1e9) continue;
          for (const [dx, dy, dc] of D) {
            const nx = lx + dx, ny = ly + dy;
            if (nx < 0 || ny < 0 || nx >= fw || ny >= fh) continue;
            const wk = nx + gx0 + (ny + gy0) * GRID_W, v = w.nav[wk];
            if (v === N_BLOCK || v === N_BUILDING) continue;
            const nc = c0 + dc + (v === N_WALL || v === N_GATE ? wallCost(w.navOwner[wk]) : 0);
            if (nc < ref[nx + ny * fw] - 1e-6) { ref[nx + ny * fw] = nc; changed = true; }
          }
        }
    }
    let bad = 0, reached = 0;
    for (let i = 0; i < ref.length; i++) {
      if (ref[i] < 1e9) reached++;
      if (ref[i] >= 1e9 ? f.cost[i] < 1e9 : Math.abs(f.cost[i] - ref[i]) > 1e-3 * Math.max(1, ref[i])) bad++;
    }
    expect(reached).toBeGreaterThan(1000);
    expect(bad).toBe(0);
    // 門（越える手間 5）は柵（30）よりコストが低いので、門の外から真ん中への道のりは、柵の外からより短い。
    const sx = Math.floor(s.x / CELL), sy = Math.floor(s.y / CELL);
    const at = (gx: number, gy: number) => f.cost[gx - gx0 + (gy - gy0) * fw];
    expect(at(sx + 14, sy + 1)).toBeLessThan(at(sx - 14, sy));
  });

  test('柵・門が削られて手間が下がった時は、そこから先だけを直し、一から計算した答えと同じになる。上がった時は直さない', () => {
    const { w, s } = walled();
    const half = 400, targets = [{ x: s.x, y: s.y }];
    const costs = new Map<number, number>([[1, 30], [2, 5]]);
    const wallCost = (o: number) => costs.get(o) ?? 5;
    const f = new FlowField();
    f.compute(w, s.x, s.y, half, targets, wallCost);
    const before = f.cost.slice();
    // 柵（持ち主 1）を少しずつ削る。
    for (const c of [22, 15, 6.5]) {
      costs.set(1, c);
      expect(f.lower(w, wallCost)).toBe(true);
      expect(f.pending).toBe(true);
      f.step(w, Infinity);
      const ref = new FlowField();
      ref.compute(w, s.x, s.y, half, targets, wallCost);
      let bad = 0;
      for (let i = 0; i < ref.cost.length; i++) if (Math.abs(f.cost[i] - ref.cost[i]) > 1e-3 * Math.max(1, ref.cost[i])) bad++;
      expect(bad).toBe(0);
    }
    expect([...f.cost].some((v, i) => v < before[i] - 1)).toBe(true); // 削った柵の外は近くなった
    // 直して手間が上がった時は、直さずに知らせる（呼ぶ側が一から計算する）。
    costs.set(1, 30);
    expect(f.lower(w, wallCost)).toBe(false);
  });

  test('一から計算し直す時は何歩かに分けて進め、出来上がるまで前の答えを使う。出来上がった答えは一度に計算したものと同じ', () => {
    const { w, s, wallCost } = walled();
    const half = 400;
    const f = new FlowField();
    f.compute(w, s.x, s.y, half, [{ x: s.x, y: s.y }], wallCost);
    const old = f.cost.slice();
    // 目標を集落の外れへ移して、計算し直す。
    const t2 = [{ x: s.x + 200, y: s.y }];
    f.begin(w, s.x, s.y, half, t2, wallCost);
    let steps = 0;
    while (f.pending) {
      f.step(w, 500);
      if (f.pending) expect(f.cost).toEqual(old); // 途中は前の答えのまま
      steps++;
    }
    expect(steps).toBeGreaterThan(3);
    const ref = new FlowField();
    ref.compute(w, s.x, s.y, half, t2, wallCost);
    expect(f.cost).toEqual(ref.cost);
  });

  test('計算し直している間に下りの隣に建物が建ったら、ほかの下りの隣へ向かう。どれも塞がれていれば、上りへは向かわない', () => {
    const { w, s, wallCost } = walled();
    const f = new FlowField();
    f.compute(w, s.x, s.y, 400, [{ x: s.x, y: s.y }], wallCost);
    // 柵の外の一点（真ん中から西へ 20 マス）。
    const gx = Math.floor(s.x / CELL) - 20, gy = Math.floor(s.y / CELL);
    const at = { x: gx * CELL + CELL / 2, y: gy * CELL + CELL / 2 };
    const here = f.costAt(w, at.x, at.y);
    const costOf = (k: number) => { const c = cellCenter(k); return f.costAt(w, c.x, c.y); };
    const down: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const k = gx + dx + (gy + dy) * GRID_W;
        if ((dx || dy) && costOf(k) < here) down.push(k);
      }
    expect(down.length).toBeGreaterThan(1);
    const first = f.next(w, at.x, at.y);
    const saved = down.map((k) => w.nav[k]);
    const nav0 = w.navVersion;
    try {
      // いちばんの下りに建物が建った（通行のグリッドが変わった）。
      w.nav[first] = N_BUILDING;
      w.navVersion++;
      const nk = f.next(w, at.x, at.y);
      expect(nk).not.toBe(first);
      expect(w.nav[nk]).not.toBe(N_BUILDING);
      expect(costOf(nk)).toBeLessThan(here);
      // 下りがどれも塞がれた：上りにも行き止まりにもせず、下りのまま（行き来しない）。
      for (const k of down) w.nav[k] = N_BUILDING;
      expect(f.next(w, at.x, at.y)).toBe(first);
    } finally {
      down.forEach((k, i) => (w.nav[k] = saved[i]));
      w.navVersion = nav0;
    }
  });

  test('計算の途中で門が閉じても、その門を越える手間を求めて越える（通れない所にしない）', () => {
    const { w, s, wallCost } = walled();
    const half = 400;
    // 門（持ち主 2）を開けておいて計算を始め、途中で閉じる。
    const gate: number[] = [];
    for (let k = 0; k < w.nav.length; k++) if (w.nav[k] === N_GATE && w.navOwner[k] === 2) { gate.push(k); w.nav[k] = 0; }
    expect(gate.length).toBeGreaterThan(0);
    const f = new FlowField();
    f.begin(w, s.x, s.y, half, [{ x: s.x, y: s.y }], wallCost);
    f.step(w, 50);
    for (const k of gate) w.nav[k] = N_GATE;
    while (f.pending) f.step(w, 500);
    const ref = new FlowField();
    ref.compute(w, s.x, s.y, half, [{ x: s.x, y: s.y }], wallCost);
    // 閉じた門の外も届く所になる（門の手間が抜けて NaN になり、越えられなくなっていた）。
    let lost = 0;
    for (let i = 0; i < ref.cost.length; i++) if (ref.cost[i] < 1e9 && !(f.cost[i] < 1e9)) lost++;
    expect(lost).toBe(0);
    for (const k of gate) expect(f.costAt(w, (k % GRID_W) * CELL + CELL / 2, Math.floor(k / GRID_W) * CELL + CELL / 2)).toBeLessThan(1e9);
  });

  test('負荷：集落一つ分のウィンドウの計算 1 回は 50 ms 以内（以前はテストの中でだけ 100〜170 ms かかっていた）', () => {
    // ほかのファイルの値をループの中で読むと、テストの中でだけ 10 倍ほど遅くなっていた（ゲームでは 10〜16 ms）。
    const { w, s, wallCost } = walled();
    const f = new FlowField();
    let best = Infinity;
    for (let i = 0; i < 4; i++) {
      const t = cpuMs();
      f.compute(w, s.x, s.y, RAID_RANGE + 60, [{ x: s.x, y: s.y }], wallCost);
      best = Math.min(best, cpuMs() - t);
    }
    expect(best).toBeLessThan(50);
  });
});

describe('陸のつながり', () => {
  test('水に囲まれて歩いて行けない所への経路探索は、地図全体をなめずにすぐ「道なし」と分かる', () => {
    const g = newGame();
    const w = g.world;
    // 集落から離れた空き地のまわりを、水の輪で囲む（輪の中は陸の島になる）。
    const cx = g.home.x + 900, cy = g.home.y;
    for (let y = cy - 120; y <= cy + 120; y += CELL / 2)
      for (let x = cx - 120; x <= cx + 120; x += CELL / 2) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 100 && d < 120) { const k = w.cellOf(x, y); w.baseNav[k] = N_BLOCK; w.propCell[k] = -1; w.nav[k] = N_BLOCK; }
        else if (d <= 100) { const k = w.cellOf(x, y); w.baseNav[k] = 0; w.propCell[k] = -1; w.nav[k] = 0; w.navOwner[k] = -1; }
      }
    w.baseVersion++;
    const sx = g.home.gates[0].x + 60, sy = g.home.gates[0].y;
    expect(sameLand(w, sx, sy, cx, cy)).toBe(false);
    expect(sameLand(w, sx, sy, cx + 200, cy)).toBe(true);
    const t = cpuMs();
    expect(findPath(w, sx, sy, cx, cy, -1, 400000)).toBeNull();
    expect(cpuMs() - t).toBeLessThan(50);
  });

  /** 集落から離れた所に、物も水もない平らな所を作り、そのまわりに木の輪を立てる（輪の中は木で囲まれた空き地）。 */
  function grove(g: Game, rr: number): { cx: number; cy: number; ring: number[] } {
    const w = g.world;
    const cx = g.home.x + 900, cy = g.home.y;
    for (const p of w.props) if (Math.hypot(p.x - cx, p.y - cy) < rr + 140) p.hidden = true;
    for (let y = cy - rr - 60; y <= cy + rr + 60; y += CELL / 2)
      for (let x = cx - rr - 60; x <= cx + rr + 60; x += CELL / 2) w.ground[w.cellOf(x, y)] = 0;
    const ring: number[] = [];
    for (let a = 0; a < Math.PI * 2; a += 5 / rr) {
      w.props.push({ kind: 'tree', variant: 0, x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr, r: 4, amount: 3 });
      ring.push(w.props.length - 1);
    }
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    return { cx, cy, ring };
  }

  test('木の輪に囲まれた空き地へは、歩いて行けない（物も陸を切る）。木を切り開けば行ける', () => {
    // 以前は、陸のつながりで木や岩を通れる物と数え、住民の道も木をすり抜けていた。
    const g = newGame();
    const w = g.world;
    const { cx, cy, ring } = grove(g, 60);
    const sx = g.home.gates[0].x + 60, sy = g.home.gates[0].y;
    expect(sameLand(w, sx, sy, cx, cy)).toBe(false);
    expect(findPath(w, sx, sy, cx, cy, -1, 400000)).toBeNull();
    // 輪の外は同じ陸。
    expect(sameLand(w, sx, sy, cx + 120, cy)).toBe(true);
    // 西の木を何本か切る（取り除く）と、道ができる。
    for (const i of ring.filter((i) => w.props[i].x < cx - 50)) { w.props[i].amount = 0; w.clearProp(i); }
    expect(sameLand(w, sx, sy, cx, cy)).toBe(true);
    expect(findPath(w, sx, sy, cx, cy, -1, 400000)).not.toBeNull();
  });

  test('切った木がまた育ちきると、囲まれた空き地へはまた行けない（地図全体を作り直さず、その木のマスだけ塞ぐ）', () => {
    const g = newGame();
    const w = g.world;
    const { cx, cy, ring } = grove(g, 60);
    const sx = g.home.gates[0].x + 60, sy = g.home.gates[0].y;
    const west = ring.filter((i) => w.props[i].x < cx - 50);
    for (const i of west) { w.props[i].amount = 0; w.clearProp(i); }
    expect(sameLand(w, sx, sy, cx, cy)).toBe(true);
    for (const i of west) { w.props[i].amount = 3; w.propSolidified(i); }
    expect(w.landNoted, '塞いだマスはすべて書いてある（地図全体は数え直さない）').toBe(w.baseVersion);
    expect(sameLand(w, sx, sy, cx, cy)).toBe(false);
    expect(findPath(w, sx, sy, cx, cy, -1, 400000)).toBeNull();
    // 建物を含めた通行（nav）も、育ちきった木のマスは塞がる。
    for (const i of west) expect(w.nav[w.cellOf(w.props[i].x, w.props[i].y)]).toBe(N_BLOCK);
  });

  test('木を切る・育ちきるたびに陸の連結成分のラベル付けをまわりだけ直しても、初めから数え直した時と同じ答えになる', () => {
    const g = newGame();
    const w = g.world;
    const { cx, cy, ring } = grove(g, 60);
    // 輪の内外に点を並べ、どの二点が同じ陸かを問う。
    const pts: [number, number][] = [];
    for (let y = cy - 100; y <= cy + 100; y += 25) for (let x = cx - 100; x <= cx + 100; x += 25) pts.push([x, y]);
    const answers = () => pts.map(([x, y]) => pts.map(([x1, y1]) => sameLand(w, x, y, x1, y1)));
    answers(); // 一度数えておく（ここからの変わりをマス単位で記録する）。
    // 決まった順で、輪の木を切ったり、また育ちきらせたりする。クエリの間に、いくつかの変わりを溜める
    // （同じ木を切ってすぐ育てる・育ててすぐ切ることも含めて）。
    const flip = (i: number) => {
      const p = w.props[i];
      if (p.amount > 0) { p.amount = 0; w.clearProp(i); } else { p.amount = 3; w.propSolidified(i); }
    };
    for (let step = 0; step < 15; step++) {
      for (let m = 0; m < 1 + (step % 4); m++) flip(ring[(step * 7 + m * 3) % ring.length]);
      if (step % 3 === 1) { const i = ring[(step * 5) % ring.length]; flip(i); flip(i); }
      expect(w.landNoted, '変わったマスはすべて書いてある').toBe(w.baseVersion);
      const patched = answers();
      // マスを書かずにバージョンだけ上げると、初めから数え直す。
      w.baseVersion++;
      expect(answers(), `${step} 回目`).toEqual(patched);
    }
  });

  test('木の幹の間の小さな隙間は、立つ所にも陸の代わりにも選ばない', () => {
    const g = newGame();
    const w = g.world;
    // 小さな木の輪（中の空き地は数マス）。
    const { cx, cy } = grove(g, 14);
    const inner = w.cellOf(cx, cy);
    expect(w.baseNav[inner]).toBe(0);
    expect(residentPassable(w, inner)).toBe(true);
    // 隙間を指しても、立つ所は輪の外になる。
    const k = standCell(w, cx, cy);
    expect(k).toBeGreaterThanOrEqual(0);
    const c = cellCenter(k);
    expect(Math.hypot(c.x - cx, c.y - cy), '輪の外').toBeGreaterThan(14);
    // 木の上の点の陸は、隙間ではなく外の陸で見る。
    const sx = g.home.gates[0].x + 60, sy = g.home.gates[0].y;
    expect(sameLand(w, sx, sy, cx + 14, cy)).toBe(true);
  });
});

describe('地図の部分的な直し', () => {
  /** 今のマスが、地図全体を作り直した時と同じか（塞がり・物の番号とも）。 */
  function sameAsRebuild(g: Game, what: string): void {
    const w = g.world;
    const base = w.baseNav.slice(), cell = w.propCell.slice();
    w.rebuildBaseNav();
    let diff = 0;
    for (let k = 0; k < base.length; k++) if (base[k] !== w.baseNav[k] || cell[k] !== w.propCell[k]) diff++;
    expect(diff, what).toBe(0);
  }

  test('集落を開いて物を片付けても、川の様子が変わっても、まわりだけ直したマスは作り直した時と同じになる', () => {
    const g = newGame();
    const w = g.world;
    sameAsRebuild(g, '始まり');
    // 木や岩の多い所を選んで、集落を開く（物が重なって立つ所も片付ける）。
    let best = { x: 0, y: 0, n: -1 };
    for (const p of w.props) {
      if (p.kind !== 'tree' || p.hidden || p.x < 400 || p.y < 400 || p.x > GRID_W * CELL - 400 || p.y > GRID_H * CELL - 400) continue;
      const n = w.props.filter((q) => !q.hidden && Math.abs(q.x - p.x) < 150 && Math.abs(q.y - p.y) < 150).length;
      if (n > best.n) best = { x: p.x, y: p.y, n };
      if (best.n > 60) break;
    }
    expect(best.n).toBeGreaterThan(10);
    w.openSettlement(best.x, best.y);
    sameAsRebuild(g, '集落を開いた後');
    for (const m of ['frozen', 'flood', 'normal', 'flood', 'frozen', 'normal'] as const) {
      expect(w.setRiverMode(m)).toBe(true);
      sameAsRebuild(g, `川を ${m} にした後`);
    }
  });

  test('崖のそばに集落を開くと、片付けた崖のマスも開く（読み込み直して作り直した地図と同じ）', () => {
    // 崖はマスに物の番号を付けないので、番号を頼りに開けると、見えない壁が残っていた。
    const g = newGame();
    const w = g.world;
    const c = w.props.find((p) => p.kind === 'cliff' && !p.hidden && p.x > 400 && p.y > 400 && p.x < GRID_W * CELL - 400 && p.y < GRID_H * CELL - 400);
    expect(c, '崖がある').toBeDefined();
    w.groundDirty.length = 0;
    // 村の土を塗る輪（描き直しを伴う）の外、片付ける輪の内に崖が来るよう、少し離して開く。
    w.openSettlement(c!.x + 300, c!.y);
    expect(c!.hidden).toBe(true);
    // 崖は地面のテクスチャなので、片付けた崖の所を、低い側へ落ちる日の影の先まで描き直す（描いた岩肌や影が残ると、通れるのに崖に見える）。
    const R = CLIFF_CELL_REACH + CLIFF_SHADE_REACH;
    expect(w.groundDirty.some((d) => d.x0 <= c!.x - R && d.x1 >= c!.x + R && d.y0 <= c!.y - R && d.y1 >= c!.y + R)).toBe(true);
    sameAsRebuild(g, '崖を片付けた後');
  });

  test('伐採で複数の区画が開いても、境をまたぐ幹を物の番号順に戻す', () => {
    const g = newGame(), w = g.world;
    w.props.length = w.sites.length = w.sceneItems.length = 0;
    w.ground.fill(G_GRASS);
    // 128 は開けたマスの区画と物の索引の両方の境。番号の若い木を右下に置く。
    for (const x of [130, 126, 128]) w.props.push({ kind: 'tree', x, y: x, r: 12, amount: 3, variant: 0 });
    w.rebuildBaseNav();
    const k = w.cellOf(128, 128);
    expect(w.propCell[k]).toBe(2);
    w.props[2].amount = 0;
    w.clearProp(2);
    expect(w.propCell[k]).toBe(1);
    sameAsRebuild(g, '切った木の両側の幹が残る');
  });

  test('区画をまたいで片付けても、円の縁までの物だけを番号順に開ける', () => {
    const w = newGame().world;
    w.props.length = w.sites.length = w.sceneItems.length = 0;
    w.ground.fill(G_GRASS);
    // 右の木を先に置く。索引は左の区画から渡し、最後の木は同じ区画でも円の外。
    const x = 132, y = 132, r = 64;
    for (const dx of [r, -r, r + 16]) w.props.push({ kind: 'tree', x: x + dx, y, r: 4, amount: 1, variant: 0 });
    w.rebuildBaseNav();
    landParts(w);
    w.clearAround(x, y, r);
    expect(w.props.map((p) => !!p.hidden)).toEqual([true, true, false]);
    const first = w.landOpened.indexOf(w.cellOf(x + r, y));
    expect(first).toBeGreaterThanOrEqual(0);
    expect(w.landOpened.indexOf(w.cellOf(x - r, y))).toBeGreaterThan(first);
    expect(w.propCell[w.cellOf(x + r + 16, y)]).toBe(2);
  });

  test('重なった崖の形は、片付けるたびに開けたマスだけを一度ずつ測る', () => {
    const g = newGame(), w = g.world;
    const c = w.props.find((p) => p.kind === 'cliff' && !p.hidden && p.x > 400 && p.y > 400)!;
    // 同じ崖の並びを少しずつ片付ける。1 回目に測った形を 2 回目に持ち越すと、低くなった崖のマスが開かない。
    for (const radius of [32, 80]) {
      landParts(w); // ここからの変更だけが landOpened に残るよう、先に陸のつながりを数える。
      const at = vi.spyOn(w.cliffs, 'at');
      try {
        w.clearAround(c.x, c.y, radius);
        // 壁の角の検査は別にあるので、真ん中で測った回数だけを数える。
        const measured = at.mock.calls.filter(([x, y]) => x % CELL === CELL / 2 && y % CELL === CELL / 2)
          .map(([x, y]) => w.cellOf(x, y));
        expect(measured.length).toBeGreaterThan(0);
        expect(new Set(measured).size).toBe(measured.length);
        const opened = new Set(w.landOpened);
        expect(measured.every((k) => opened.has(k))).toBe(true);
      } finally {
        at.mockRestore();
      }
      sameAsRebuild(g, `崖を半径 ${radius} まで片付けた後`);
    }
  });

  /** 比べる相手：左上から順にマスを見て、まだ番号のない空いたマスから上下左右にたどって数えた陸の連結成分。 */
  function countByWalking(w: Game['world']): { lab: Int32Array; sizes: number[] } {
    const width = GRID_W, free = N_FREE;
    const n = width * GRID_H, lab = new Int32Array(n).fill(-1), sizes: number[] = [];
    const stack: number[] = [];
    for (let k0 = 0; k0 < n; k0++) {
      if (lab[k0] >= 0 || w.baseNav[k0] !== free) continue;
      const id = sizes.length;
      let size = 0;
      lab[k0] = id;
      stack.push(k0);
      while (stack.length) {
        const k = stack.pop()!, x = k % width;
        size++;
        for (const j of [x > 0 ? k - 1 : -1, x < width - 1 ? k + 1 : -1, k - width, k + width]) {
          if (j < 0 || j >= n || lab[j] >= 0 || w.baseNav[j] !== free) continue;
          lab[j] = id;
          stack.push(j);
        }
      }
      sizes.push(size);
    }
    return { lab, sizes };
  }

  test('陸の連結成分を初めから数えると、マスを一つずつたどった時と同じ連結成分・同じ番号・同じ大きさになる（川の様子を変えても）', () => {
    const g = newGame();
    const w = g.world;
    for (const mode of ['normal', 'frozen', 'flood', 'normal'] as const) {
      w.riverMode = mode;
      w.rebuildBaseNav(); // マスを書かずにバージョンだけ上がるので、初めから数え直す
      const got = landParts(w), want = countByWalking(w);
      expect([...got.sizes], mode).toEqual(want.sizes);
      expect(got.lab, mode).toEqual(want.lab);
    }
  });

  test('4マスのどこで陸が途切れても、行末の陸と次の行頭の陸をつながない', () => {
    const w = newGame().world;
    const base = w.baseNav;
    base.fill(N_BLOCK);
    // 先頭の1マスと4マスを過ぎた後、0〜3マス先で塞がる。右端でも残りの長さを変える。
    for (let i = 0; i < 4; i++) {
      const row = 3 * i * GRID_W;
      base.fill(N_FREE, row, row + 5 + i);
      base.fill(N_FREE, row + GRID_W - 5 - i, row + GRID_W + 1);
    }
    base.fill(N_FREE, base.length - 3);
    w.baseVersion++;
    const got = landParts(w), want = countByWalking(w);
    expect(got.sizes).toEqual(want.sizes);
    expect(got.lab).toEqual(want.lab);
  });

  test('上の長い陸に下の複数の陸がつながり、斜めに接するだけの陸は分かれる', () => {
    const w = newGame().world;
    w.baseNav.fill(N_BLOCK);
    // 上の一本から下の三本へ。右端は斜めだけ、空行の下も別の陸。
    const rows = ['.......#', '.##.#.#.', '########', '........'];
    for (const [y, row] of rows.entries()) {
      for (let x = 0; x < row.length; x++) if (row[x] === '.') w.baseNav[x + y * GRID_W] = N_FREE;
    }
    w.baseVersion++;
    const got = landParts(w);
    expect(got.sizes).toEqual([10, 1, 8]);
    expect(got.lab).toEqual(countByWalking(w).lab);
  });

  test('何段にもつながる陸の番号が根と一致し、次に塞がったマスには前の番号が残らない', () => {
    const w = newGame().world;
    // 右から順に隣の帯とつなぎ、親の先にさらに親がある形を作る。端の小島は独立させる。
    w.baseNav.fill(N_BLOCK);
    for (const [y, row] of ['.#.#.#.', '.#.#...', '.#.....', '.......'].entries()) {
      for (let x = 0; x < row.length; x++) if (row[x] === '.') w.baseNav[x + y * GRID_W] = N_FREE;
    }
    w.baseNav[GRID_W - 1] = N_FREE;
    w.baseVersion++;
    const got = landParts(w), want = countByWalking(w);
    expect(got.sizes).toEqual(want.sizes);
    expect(got.lab).toEqual(want.lab);
    w.baseNav.fill(N_BLOCK);
    w.baseVersion++;
    const empty = landParts(w);
    expect(empty.sizes).toEqual([]);
    expect(empty.lab.every((id) => id === -1)).toBe(true);
  });

  test('後から場所（落ちた集落の跡）を足しても、陸の連結成分のラベル付けは祭壇のまわりだけを直し、初めから数えた時と同じ連結成分になる', () => {
    const g = newGame();
    const w = g.world;
    landParts(w);
    const s = g.settlements.find((o) => o.id !== g.homeSid) ?? g.home;
    w.addSite('ruin', '跡', s.x, s.y, 150, new Rng(1));
    expect(w.landNoted).toBe(w.baseVersion); // 塞いだマスは記録してある（数え直さずに直せる）
    const got = landParts(w), want = countByWalking(w);
    // 番号は違ってよい。同じマスどうしが同じ連結成分か、連結成分の大きさが同じかを比べる。
    const map = new Map<number, number>();
    let diff = 0;
    for (let k = 0; k < got.lab.length; k++) {
      const a = got.lab[k], b = want.lab[k];
      if ((a < 0) !== (b < 0)) { diff++; continue; }
      if (a < 0) continue;
      if (!map.has(a)) map.set(a, b);
      if (map.get(a) !== b || got.sizes[a] !== want.sizes[b]) diff++;
    }
    expect(diff).toBe(0);
    expect(new Set(map.values()).size).toBe(map.size);
  });

  test('川が凍ると、凍った水の上を歩いて渡れる（陸の連結成分のラベル付けもやり直される）', () => {
    const g = newGame();
    const w = g.world;
    // 凍らせた地図を作り直して、凍れば通れる水のマス（物のかからない所）を選ぶ。
    w.setRiverMode('normal');
    w.riverMode = 'frozen';
    w.rebuildBaseNav();
    // ふだんは塞ぐ（浅くて歩いて入れる所ではない）マスを選ぶ。
    const k = w.ground.findIndex((v, i) => v === G_WATER && w.ground[i + 1] === G_WATER && w.baseNav[i] !== N_BLOCK && w.baseNav[i + 1] !== N_BLOCK && w.cellBlocks(i, 'normal') && w.cellBlocks(i + 1, 'normal'));
    w.riverMode = 'normal';
    w.rebuildBaseNav();
    expect(k).toBeGreaterThan(0);
    const x = (k % GRID_W) * CELL + CELL / 2, y = Math.floor(k / GRID_W) * CELL + CELL / 2;
    expect(w.baseNav[k]).toBe(N_BLOCK);
    w.setRiverMode('frozen');
    expect(w.baseNav[k]).not.toBe(N_BLOCK);
    Village.rebuildNav(g);
    expect(sameLand(w, x, y, x + CELL, y)).toBe(true);
    w.setRiverMode('normal');
    expect(w.baseNav[k]).toBe(N_BLOCK);
  });
});
