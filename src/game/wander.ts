// 野の穢れとさまよう死者（設計書 §53）。
//   - 野の濃さは場所の穢れ（§20）から計算し、別の数としては持たない。場所から遠いほど薄く、生きている集落のまわりは清めで薄い。
//   - 濃い野では、夜に地の下の名もない死者が這い出し、持ち場のまわりをさまよって、入ってきた人を追う。集落は襲わない。
//   - 夜明けにはほとんど土に沈み、とりわけ濃い野では昼も鈍く残る。倒しても穢れは下がらない。
//   - 姿を出すのは主人公の近くだけ（目の前では湧かせない）。遠くの旅人が夜に死ぬくじも、この濃さに合わせる（travel.ts）。
import type { Game } from './game';
import type { Undead, Site } from './types';
import type { UndeadKind, UndeadVariant } from '../art/kinds';
import { dist as dist_ } from '../core/math';
import { N_FREE as N_FREE_ } from '../world/world';
import { B_BATTLE, B_SWAMP, B_FARM } from '../world/terrain';
import { RING_R as RING_R_, WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, HOLY_WALL, HOLY_LAND } from './constants';
import { miasma } from './miasma';
import { spawn, variantFor, applyVariant } from './undead';
import { sitePower } from './expedition';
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
export const CAP_NIGHT = 12;
export const CAP_DAY = 3;
/**
 * 野の区切りごとに、一晩（昼なら一日）に這い出せる数：BUDGET_MIN〜BUDGET_MIN+BUDGET_ADD（濃いほど多い）。
 * 倒し尽くせばその夜は静まり、次の夕暮れ（夜明け）に元に戻る。限りがないと、濃い野で一晩じゅう狩り続けられ、夜を越す軸の外の遊びになる（§22 の 5）。
 */
export const BUDGET_MIN = 6, BUDGET_ADD = 18;
/** 湧く所の遠さ（主人公から。画面の外）と、遠ざかったら消す遠さ。 */
export const SPAWN_MIN = 760, SPAWN_MAX = 1100, DROP_AT = 1500;
/** さまよう持ち場の半径。 */
export const HOME_R = 260;
/** 昼の歩みの倍率。 */
export const DAY_SPEED = 0.55;

// ---- 野の濃さ ----

/** 濃さの升を作り直す（場所の穢れと集落の生き死には昼夜の切り替わりでしか大きく変わらないので、その時だけ）。 */
function rebuild(g: Game): Float32Array {
  // 場所ごと・集落ごとに、届く範囲の升だけを見る（世界が広く場所が多いほど、升ごとにすべての場所をなめるのは重い）。
  // clear は「どの場所の穢れも届いていない」割合。いくつもの場所の穢れは重なると濃くなるが、1 を超えない。
  // 前の作り方（升ごとに倍精度で掛け合わせる）と同じ値になるよう、途中は Float64Array に持つ。
  const clear = new Float64Array(GW * GH).fill(1);
  const box = (x: number, y: number, r: number, each: (k: number, cx: number, cy: number) => void) => {
    const i0 = Math.max(0, Math.floor((x - r) / CELL)), i1 = Math.min(GW - 1, Math.floor((x + r) / CELL));
    const j0 = Math.max(0, Math.floor((y - r) / CELL)), j1 = Math.min(GH - 1, Math.floor((y + r) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) each(j * GW + i, (i + 0.5) * CELL, (j + 0.5) * CELL);
  };
  for (const s of g.world.sites) {
    const m = miasma(g, s) / 100;
    if (m <= 0) continue;
    box(s.x, s.y, s.r + REACH, (k, x, y) => {
      const d = dist(x, y, s.x, s.y) - s.r;
      if (d < REACH) clear[k] *= 1 - m * (d <= 0 ? 1 : (1 - d / REACH) ** 2);
    });
  }
  const v = new Float64Array(GW * GH);
  for (let k = 0; k < v.length; k++) v[k] = 1 - clear[k];
  for (const s of g.settlements) {
    if (s.fallen) continue;
    // 聖都のまわりの人の土地には、死者が出ない（聖都の清めがいちばん広く効く。§53）。
    const R = s.holy ? HOLY_WALL + HOLY_LAND : RING_R;
    box(s.x, s.y, R + CLEANSE, (k, x, y) => {
      const d = dist(x, y, s.x, s.y) - R;
      if (d < CLEANSE) v[k] *= Math.max(0, d) / CLEANSE;
    });
  }
  return Float32Array.from(v);
}

/** 場所の穢れが変わった時・集落が落ちた時は、その場で g.wild を捨てる（miasma.ts・settlement.ts）。ここでは昼夜と集落の数で作り直す。 */
function grid(g: Game): Float32Array {
  const key = g.clock.day * 2 + (g.night ? 1 : 0) + g.settlements.length * 1e5;
  if (!g.wild || g.wild.key !== key) g.wild = { key, grid: rebuild(g) };
  return g.wild.grid;
}

/** (x, y) の野の濃さ（0〜1）。升の間は線形につなぐ。 */
export function wildAt(g: Game, x: number, y: number): number {
  return sample(grid(g), x, y);
}

function sample(a: Float32Array, x: number, y: number): number {
  const fx = Math.min(GW - 1.001, Math.max(0, x / CELL - 0.5)), fy = Math.min(GH - 1.001, Math.max(0, y / CELL - 0.5));
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * GW + i;
  return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + GW] * (1 - u) + a[k + GW + 1] * u) * v;
}

/**
 * 描画から読む (x, y) の野の濃さ。升を作らない（描画は Game を読むだけ。CLAUDE.md）。升は毎フレーム update が作っておく。
 * 升がまだない時（作る前の一枚）は 0。
 */
export function wildSeen(g: Game, x: number, y: number): number {
  return g.wild ? sample(g.wild.grid, x, y) : 0;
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
  grid(g); // 描画が読む升を、ここで新しくしておく（wildSeen）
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
  const cap = Math.round((night ? CAP_NIGHT : CAP_DAY) * Math.min(1, Math.max(0, (here - at) / (1 - at)) * 1.2 + 0.15));
  if (here < at * 0.6 || countNear(g) >= cap) return;
  // 向きは出どころの場所の側に寄せる（死者がどこから来たかが向きで読めるように）。
  const near = sourceAt(g, k.x, k.y);
  const a = near && g.rng.chance(TOWARD) ? Math.atan2(near.y - k.y, near.x - k.x) + g.rng.range(-1, 1) : g.rng.range(0, Math.PI * 2);
  const r = g.rng.range(SPAWN_MIN, SPAWN_MAX);
  const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r * 0.8;
  if (x < 60 || y < 60 || x > WORLD_W - 60 || y > WORLD_H - 60) return;
  const w = wildAt(g, x, y);
  if (w < at || !g.rng.chance((w - at) / (1 - at) + 0.25)) return;
  if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE || inSite(g, x, y)) return;
  const src = sourceAt(g, x, y);
  if (!src) return;
  // この区切りが今夜（今日）這い出させた数。限りに達していれば湧かない。
  // 限りは区切りの真ん中の濃さで決める（湧く点ごとの濃さで決めると、同じ区切りの限りが点ごとに揺れる）。
  const kk = (w - at) / (1 - at), spent = spentOf(g), region = regionOf(x, y);
  const mid = Math.max(0, (wildAt(g, (Math.floor(x / REGION) + 0.5) * REGION, (Math.floor(y / REGION) + 0.5) * REGION) - at) / (1 - at));
  const left = Math.round(BUDGET_MIN + BUDGET_ADD * Math.min(1, mid)) - (spent.used.get(region) ?? 0);
  if (left <= 0) return;
  const roster = rosterAt(g, src, x, y);
  // 強さは出どころの場所の手強さ（遠さと穢れの濃さ。§51）。
  const power = sitePower(g, src) * (0.85 + 0.3 * miasma(g, src) / 100);
  // ごくまれに、その野の強敵が一体だけさまよう（濃い野の夜だけ）。
  if (night && roster.elite && w >= ELITE_AT && g.rng.chance(ELITE_CHANCE)) {
    rise(g, roster.elite, x, y, power);
    spent.used.set(region, (spent.used.get(region) ?? 0) + 1);
    return;
  }
  // 濃いほど群れが大きい（濃い野の奥では、夜襲と同じくまとまって来る。§44）。
  const n = Math.min(left, night ? 1 + Math.floor(kk * 4.5 + g.rng.next() * 1.5) : 1);
  const spread = 30 + n * 6;
  for (let i = 0; i < n; i++) {
    const px = x + g.rng.range(-spread, spread), py = y + g.rng.range(-spread * 0.8, spread * 0.8);
    if (g.world.nav[g.world.cellOf(px, py)] !== N_FREE) continue;
    const kind = pick(g, roster.w);
    const u = rise(g, kind, px, py, power, x, y);
    spent.used.set(region, (spent.used.get(region) ?? 0) + 1); // 置けた者だけ数える
    // 土地の変わり種（夜襲と同じ決め方）。枝絡みは木の間に潜む者なので、野に這い出す者には使わない。
    const v = kind === 'zombie' ? variantFor(g, g.world.biomeAt(px, py), px, py) : undefined;
    applyVariant(g, u, v === 'thorn' ? undefined : v ?? roster.variant);
  }
}

/** 野の区切りの番号。 */
function regionOf(x: number, y: number): number {
  return Math.floor(y / REGION) * 1000 + Math.floor(x / REGION);
}

/** 今夜（今日）の、区切りごとに這い出させた数。昼と夜が替われば数え直す。 */
export function spentOf(g: Game): { key: number; used: Map<number, number> } {
  const key = g.clock.day * 2 + (g.night ? 1 : 0);
  if (!g.wanderSpent || g.wanderSpent.key !== key) g.wanderSpent = { key, used: new Map() };
  return g.wanderSpent;
}

/** 地面から這い出させる（うごめいてから起き上がる）。持ち場は (hx, hy) のまわり。 */
function rise(g: Game, kind: UndeadKind, x: number, y: number, power: number, hx = x, hy = y): Undead {
  const u = spawn(g, kind, x, y, -1);
  u.wander = true;
  u.anchor = { x: hx, y: hy, r: HOME_R };
  if (power !== 1) { u.maxHp = u.hp = Math.round(u.maxHp * power); u.power = power; }
  u.rising = true;
  u.staggerT = 1.2;
  g.addFx({ kind: 'dust', x, y, z: 2, life: 0.8 });
  return u;
}

// ---- 顔ぶれ（§53：出どころの場所の死に方と土地から） ----

/** 向きを出どころの側に寄せる割合、強敵が出る濃さとくじ。 */
const TOWARD = 0.7, ELITE_AT = 0.7, ELITE_CHANCE = 0.04;
/** 野の一区切りの大きさ（区切りごとに多く出る種類を一つ決める）。 */
const REGION = 640;

/** (x, y) の野へ、いちばん強く穢れを染み出させている場所。 */
export function sourceAt(g: Game, x: number, y: number): Site | null {
  let best: Site | null = null, bv = 0;
  for (const s of g.world.sites) {
    const d = dist(x, y, s.x, s.y) - s.r;
    if (d >= REACH) continue;
    const v = (miasma(g, s) / 100) * (d <= 0 ? 1 : (1 - d / REACH) ** 2);
    if (v > bv) { bv = v; best = s; }
  }
  return best;
}

export interface Roster {
  /** 種類ごとの重み（屍者が土台）。 */
  w: Partial<Record<UndeadKind, number>>;
  /** その野でまれにさまよう強敵。 */
  elite?: UndeadKind;
  /** 土地に変わり種がない時の、出どころの死に方の変わり種（焼け落ちた町の灰被りなど）。 */
  variant?: UndeadVariant;
}

/**
 * 出どころの場所 s から (x, y) の野に這い出す者の顔ぶれ。
 * 死に方：疫病の町は膨れ屍、群れに呑まれた町と砦は骸骨兵、焼けた町は灰被り、見捨てられた町と修道院は死霊。
 * 場所：古戦場と千の剣の野は骸骨兵・旗持ち・空の鎧、宿場と畑の跡は屍馬。
 * 吊られ屍は入れない：木に吊られて真下に来た者へ落ちる者（§28）で、地面から這い出す者ではない。
 * 土地：沼は死霊と膨れ屍。世界の性格（死霊・骸骨兵の多い世界）も掛ける。区切りごとに一つの種類を多くする。
 */
export function rosterAt(g: Game, s: Site, x: number, y: number): Roster {
  const w: Partial<Record<UndeadKind, number>> = { zombie: 1, skeleton: 0.15 };
  const add = (k: UndeadKind, v: number) => { w[k] = (w[k] ?? 0) + v; };
  let elite: UndeadKind | undefined, variant: UndeadVariant | undefined;
  const town = s.town != null ? g.world.history.towns.find((t) => t.id === s.town) : undefined;
  if (s.kind === 'graveyard') add('skeleton', 0.25);
  if (town && s.kind === 'ruin') {
    if (town.cause === 'plague') add('bloated', 0.35);
    if (town.cause === 'horde') add('skeleton', 0.3);
    if (town.cause === 'fire') variant = 'ashen';
    if (town.cause === 'abandoned') add('wraith', 0.2);
    if (town.kind === 'fort') { add('skeleton', 0.3); elite = 'armor'; }
    if (town.kind === 'abbey') add('wraith', 0.2);
    if (town.kind === 'inn' || town.kind === 'mill') elite ??= 'horse';
  }
  if (s.special === 'swords') { add('skeleton', 0.6); add('banner', 0.06); elite = 'armor'; }
  if (s.special === 'inn') elite = 'horse';
  if (s.special === 'manor') add('wraith', 0.25);
  const b = g.world.biomeAt(x, y);
  if (b === B_BATTLE || s.biome === B_BATTLE) { add('skeleton', 0.5); add('banner', 0.04); elite ??= 'armor'; }
  if (b === B_SWAMP) { add('wraith', 0.2); add('bloated', 0.12); }
  if (b === B_FARM) elite ??= 'horse';
  const m = g.world.mods;
  if (w.skeleton) w.skeleton *= m.skeletonMul;
  if (w.wraith) w.wraith *= m.wraithMul;
  // その区切りの顔：屍者のほかの種類から一つ、区切りとシードで決めて多くする（同じ野は同じ顔ぶれ）。
  const others = (Object.keys(w) as UndeadKind[]).filter((k) => k !== 'zombie' && (w[k] ?? 0) > 0).sort();
  if (others.length) {
    const h = hash(Math.floor(x / REGION), Math.floor(y / REGION), g.world.seed);
    const sig = others[Math.floor(h * others.length) % others.length];
    w[sig] = (w[sig] ?? 0) * 2.5;
  }
  return { w, elite, variant };
}

function pick(g: Game, w: Partial<Record<UndeadKind, number>>): UndeadKind {
  let sum = 0;
  for (const k in w) sum += w[k as UndeadKind] ?? 0;
  let r = g.rng.next() * sum;
  for (const k in w) { r -= w[k as UndeadKind] ?? 0; if (r < 0) return k as UndeadKind; }
  return 'zombie';
}

function hash(a: number, b: number, c: number): number {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 夜明け：昼も残るほど濃い野にいない者は土に沈む。沈む者なら true。 */
export function sinksAtDawn(g: Game, u: Undead): boolean {
  return wildAt(g, u.x, u.y) < DAY_AT;
}

/** 遠くの旅人が夜に襲われるくじの倍率（§53。野の濃さから。旅人がふだん歩く野でおよそ 1）。 */
export function nightRisk(w: number): number {
  return 0.3 + 2 * w;
}
