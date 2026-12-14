// 野の穢れとさまよう死者（設計書 §53）。
//   - 野の濃さは場所の穢れ（§20）から計算し、別の数としては持たない。場所から遠いほど薄く、生きている集落のまわりは清めで薄い。
//   - 濃い野では、夜に地の下の名もない死者が這い出し、持ち場のまわりをさまよって、入ってきた人を追う。集落は襲わない。
//   - 夜明けにはほとんど土に沈み、とりわけ濃い野では昼も鈍く残る。倒しても穢れは下がらない。
//   - 姿を出すのは主人公の近くだけ（目の前では湧かせない）。遠くの旅人が夜に死ぬくじも、この濃さに合わせる（travel.ts）。
import type { Game } from './game';
import type { Undead } from './types';
import { dist as dist_ } from '../core/math';
import { N_FREE as N_FREE_ } from '../world/world';
import { RING_R as RING_R_, WORLD_W as WORLD_W_, WORLD_H as WORLD_H_ } from './constants';
import { miasma } from './miasma';
import { spawn } from './undead';
// 毎フレーム回る所で使うので手元に写す（CLAUDE.md）。
const dist = dist_, N_FREE = N_FREE_, RING_R = RING_R_, WORLD_W = WORLD_W_, WORLD_H = WORLD_H_;

/** 場所の穢れが野へ染み出す遠さ（場所の縁から）。 */
export const REACH = 1500;
/** 集落の清めが届く幅（柵の輪の外へ）。 */
export const CLEANSE = 600;
/** 濃さを持つ升の大きさ。 */
const CELL = 128;
const GW = Math.ceil(WORLD_W / CELL), GH = Math.ceil(WORLD_H / CELL);

/** 夜に這い出す濃さ・昼も残る濃さ。 */
export const NIGHT_AT = 0.4;
export const DAY_AT = 0.85;
/** 主人公のまわりに同時にいる数の上限（夜・昼）。濃いほど上限に近づく。 */
export const CAP_NIGHT = 7;
export const CAP_DAY = 3;
/** 湧く所の遠さ（主人公から。画面の外）と、遠ざかったら消す遠さ。 */
export const SPAWN_MIN = 760, SPAWN_MAX = 1100, DROP_AT = 1500;
/** さまよう持ち場の半径。 */
export const HOME_R = 260;
/** 昼の歩みの倍率。 */
export const DAY_SPEED = 0.55;

// ---- 野の濃さ ----

/** 濃さの升を作り直す（場所の穢れと集落の生き死には昼夜の切り替わりでしか大きく変わらないので、その時だけ）。 */
function rebuild(g: Game): Float32Array {
  const grid = new Float32Array(GW * GH);
  const sites = g.world.sites.map((s) => ({ x: s.x, y: s.y, r: s.r, m: miasma(g, s) / 100 })).filter((s) => s.m > 0);
  const living = g.settlements.filter((s) => !s.fallen);
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL;
      // いくつもの場所の穢れは重なると濃くなるが、1 を超えない。
      let clear = 1;
      for (const s of sites) {
        const d = dist(x, y, s.x, s.y) - s.r;
        const f = d <= 0 ? 1 : d >= REACH ? 0 : (1 - d / REACH) ** 2;
        clear *= 1 - s.m * f;
      }
      let v = 1 - clear;
      for (const s of living) {
        const d = dist(x, y, s.x, s.y) - RING_R;
        if (d < CLEANSE) v *= Math.max(0, d) / CLEANSE;
      }
      grid[j * GW + i] = v;
    }
  return grid;
}

function grid(g: Game): Float32Array {
  const key = g.clock.day * 2 + (g.night ? 1 : 0) + g.settlements.length * 1e5;
  if (!g.wild || g.wild.key !== key) g.wild = { key, grid: rebuild(g) };
  return g.wild.grid;
}

/** (x, y) の野の濃さ（0〜1）。升の間は線形につなぐ。 */
export function wildAt(g: Game, x: number, y: number): number {
  const a = grid(g);
  const fx = Math.min(GW - 1.001, Math.max(0, x / CELL - 0.5)), fy = Math.min(GH - 1.001, Math.max(0, y / CELL - 0.5));
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * GW + i;
  return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + GW] * (1 - u) + a[k + GW + 1] * u) * v;
}

/** 濃さの升を捨てる（場所の穢れや集落が変わった時。次に読む時に作り直す）。 */
export function invalidate(g: Game): void {
  g.wild = null;
}

// ---- さまよう死者 ----

function inSite(g: Game, x: number, y: number): boolean {
  for (const s of g.world.sites) if (Math.abs(s.x - x) < s.r + 80 && dist(s.x, s.y, x, y) < s.r + 80) return true;
  return false;
}

/** 主人公のまわりにいる、さまよう死者の数。 */
function countNear(g: Game): number {
  let n = 0;
  for (const u of g.undead) if (u.wander && u.deadT <= 0) n++;
  return n;
}

/** 一秒ごとに、主人公のまわりの濃い野へ這い出させる。遠くのさまよう死者は消す。 */
export function update(g: Game, dt: number): void {
  const k = g.body;
  // 遠ざかった者は消す（主人公の近くにだけ姿を出す）。
  if (g.undead.some((u) => u.wander && (Math.abs(u.x - k.x) > DROP_AT || Math.abs(u.y - k.y) > DROP_AT)))
    g.undead = g.undead.filter((u) => !u.wander || (Math.abs(u.x - k.x) <= DROP_AT && Math.abs(u.y - k.y) <= DROP_AT));
  g.wanderT -= dt;
  if (g.wanderT > 0) return;
  g.wanderT = 1;
  if (k.dead) return;
  const night = g.night, at = night ? NIGHT_AT : DAY_AT;
  const here = wildAt(g, k.x, k.y);
  // 上限は、主人公のいる野の濃さで決める（薄い野の縁では少なく、濃い野の奥では多い）。
  const cap = Math.round((night ? CAP_NIGHT : CAP_DAY) * Math.min(1, Math.max(0, (here - at) / (1 - at)) * 1.5 + 0.2));
  if (here < at * 0.6 || countNear(g) >= cap) return;
  const a = g.rng.range(0, Math.PI * 2), r = g.rng.range(SPAWN_MIN, SPAWN_MAX);
  const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r * 0.8;
  if (x < 60 || y < 60 || x > WORLD_W - 60 || y > WORLD_H - 60) return;
  const w = wildAt(g, x, y);
  if (w < at || !g.rng.chance((w - at) / (1 - at) + 0.25)) return;
  if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE || inSite(g, x, y)) return;
  // 濃いほど群れが大きく、骸骨兵が混じる。
  const n = night ? 1 + (g.rng.chance(w) ? 1 : 0) + (g.rng.chance(w * 0.5) ? 1 : 0) : 1;
  for (let i = 0; i < n; i++) {
    const px = x + g.rng.range(-30, 30), py = y + g.rng.range(-24, 24);
    if (g.world.nav[g.world.cellOf(px, py)] !== N_FREE) continue;
    const u = spawn(g, g.rng.chance(0.15 + w * 0.3) ? 'skeleton' : 'zombie', px, py, -1);
    u.wander = true;
    u.anchor = { x, y, r: HOME_R };
    // 地面から這い出す（うごめいてから起き上がる）。
    u.rising = true;
    u.staggerT = 1.2;
    g.addFx({ kind: 'dust', x: px, y: py, z: 2, life: 0.8 });
  }
}

/** 夜明け：昼も残るほど濃い野にいない者は土に沈む。残ると決めた者は true を返さない。 */
export function sinksAtDawn(g: Game, u: Undead): boolean {
  return wildAt(g, u.x, u.y) < DAY_AT;
}

/** 遠くの旅人が夜に襲われるくじの倍率（§53。野の濃さから。旅人がふだん歩く野でおよそ 1）。 */
export function nightRisk(w: number): number {
  return 0.3 + 2 * w;
}
