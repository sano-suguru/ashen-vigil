// 水と岸の地面の色。地面のチャンクを焼く時（ground.ts）に、水と岸の近くの点だけで呼ぶ。
// 形は原因から決める：深い所ほど暗く、川の曲がりの内側は流れが緩んで砂や礫が溜まり（流れが速ければ礫）、外側は削れて暗い土の崖になる。
// 速さは傾きと川幅の狭まりと、曲がりの間の瀬（曲がりの頂は淵）から。速い所は流れの向きに伸びた波立ちと白波、
// 遅い所は曲がりの内と合流の角に澱み（泡と落ち葉が溜まる）。水の色は流れてきた土地の色を帯び（沼の水は茶色い）、
// 支流の水は合流の後しばらく本流の片側に色を残す。岸は場所で姿を変える（泥・草が水際まで張り出す・石の岸・崩れ）。
// 流れの動きそのものは第3段階で見せるので、ここでは焼かない。
import { SHOAL_DRY as SHOAL_DRY_ } from '../world/surface';
import type { Zone } from '../world/zone';
import type { River } from '../world/water';
import { B_SWAMP as B_SWAMP_, B_FOREST as B_FOREST_, B_HIGH as B_HIGH_, B_ASH as B_ASH_, B_BATTLE as B_BATTLE_ } from '../world/terrain';
import { hash2 as hash2_, valueNoise as valueNoise_ } from '../core/rng';
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_ } from '../game/constants';
// 地面のチャンクを焼く重いループで使うので、import した値をローカル変数にコピーする。
const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_, hash2 = hash2_, valueNoise = valueNoise_;
const B_SWAMP = B_SWAMP_, B_FOREST = B_FOREST_, B_HIGH = B_HIGH_, B_ASH = B_ASH_, B_BATTLE = B_BATTLE_;
const SHOAL_DRY = SHOAL_DRY_;

/** 岸の色を付ける、水の縁からの幅（これより外の地面は元のまま）。 */
export const SHORE = 18;

export interface Shore {
  /** 水の縁からの距離（水の中は負）。 */
  e: number;
  /** 曲がりの内側ほど 1、外側ほど -1。 */
  inner: number;
  /** 流れの速さ（0 淀み..1 早瀬）。riverLooks の speed。 */
  v: number;
  /** 流れの向き（湖では 0）。 */
  fx: number;
  fy: number;
  /** 曲がりの強さ（0..1、横の位置によらない）。曲がりの頂は淵で深く、曲がりの間は瀬で浅い。 */
  pool: number;
  /** 合流の角の澱み（0..1）。曲がりの内の澱みは waterColor で inner と v から出す。 */
  eddy: number;
  /** 水の色の寄り（流れてきた土地の色）。 */
  tr: number;
  tg: number;
  tb: number;
  /** この深さで底が見えなくなる（川の幅から）。 */
  deep: number;
  lake: boolean;
  /** 歩いて入れる浅さ（water.shoal。0..1、0.5 を超えると入れる）。増水の時は 0。 */
  walk: number;
  /** 増水しているか（水が濁り、流れが速まり、州が水をかぶる）。 */
  flood: boolean;
  /** 土の運ばれてくる量（湖の口ほど多い。water.shoal。増水の濁りの濃さに使う。増水でも 0 にしない）。 */
  silt: number;
  /** 湖の中（と湖に触れる川の水）で、川の出入り口から続く川の水の濃さ（0..1。口で 1、湖の奥へ離れるほど 0）。増水の濁りを川から湖へ続ける。 */
  mouth: number;
  /** 川の水の続きの中の横の位置（0 真ん中..1 縁）。 */
  mAcross: number;
  /** 湖の水らしさ（0 川..1 湖）。湖と川の水が触れる所で、境の線をまたいでなめらかに移る（lake は境で切り替わる）。 */
  lk: number;
}

/** ループの中で使い回す Shore を作る。 */
export function newShore(): Shore {
  return { e: 0, inner: 0, v: 0, fx: 0, fy: 0, pool: 0, eddy: 0, tr: 0, tg: 0, tb: 0, deep: 1, lake: false, walk: 0, flood: false, silt: 0, mouth: 0, mAcross: 0, lk: 0 };
}

/** 色の受け渡し（チャンクを焼くループの中で物を作らないように）。 */
export const OUT: [number, number, number] = [0, 0, 0];

const bends = new WeakMap<River, Float32Array>();

/** 川の点ごとの曲がり：前後いくつかの点の向きの変わりの和（右回りが正。外積の向きで、点の側と比べる）。 */
export function bendOf(r: River): Float32Array {
  let k = bends.get(r);
  if (k) return k;
  const p = r.pts, n = p.length, turn = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) {
    const ax = p[i].x - p[i - 1].x, ay = p[i].y - p[i - 1].y, bx = p[i + 1].x - p[i].x, by = p[i + 1].y - p[i].y;
    const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
    turn[i] = (ax * by - ay * bx) / (la * lb);
  }
  k = new Float32Array(n);
  const R = 4;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j++) s += turn[j];
    k[i] = s;
  }
  bends.set(r, k);
  return k;
}

/** 土地ごとに水が帯びる色（足す量）。沼は泥炭で茶色く、森は落ち葉で少し茶色く、高地は澄んで青い。 */
function biomeTint(b: number): [number, number, number] {
  if (b === B_SWAMP) return [12, 4, -10];
  if (b === B_FOREST) return [2, 1, -3];
  if (b === B_HIGH) return [-5, 2, 6];
  if (b === B_ASH || b === B_BATTLE) return [4, 2, 0];
  return [3, 1, -2]; // 畑の土の濁り
}

/** 川ごとの、点ごとの見た目の値。 */
export interface RiverLook {
  /** 流れの速さ（0..1）。 */
  speed: Float32Array;
  /** 水の色の寄り（点ごとに 3 つ）。 */
  tint: Float32Array;
  /** 支流の色が残る強さと、その色（点ごとに 4 つ：強さ・r・g・b）。side は支流の来た側（外積の符号）。 */
  plume: Float32Array;
  side: Int8Array;
  /** 合流の角の澱みの強さ（支流の来た側の、合流の少し下流）。 */
  ceddy: Float32Array;
  /** 前後の点の間の長さ（流れの向きを測る。地面のドットごとに測り直さないよう、点ごとに一度だけ）。 */
  span: Float64Array;
}

/** 川が湖に入る口と出る口（x, y は口の点、fx, fy は湖の奥へ向かう向き、w は川の半分の幅）。 */
interface Mouth { x: number; y: number; fx: number; fy: number; w: number; reach: number }
interface Looks {
  rivers: RiverLook[]; lakes: Float32Array; /** 川ごとの曲がり（bendOf）。 */ bends: Float32Array[]; mouths: Mouth[];
  /** マスごとの、川の水からの距離と湖の水からの距離の差（水の中を通って測る。湖の側で正）。seamField。 */
  seam: Float32Array;
  /** マスごとの、陸までの距離（湖と川の水が触れる所の深さを測る）。seamField。 */
  dry: Float32Array;
}
const looks = new WeakMap<readonly River[], Looks>();

function biomeAt(world: Zone, x: number, y: number): number {
  const gx = Math.max(0, Math.min(GRID_W - 1, Math.floor(x / CELL))), gy = Math.max(0, Math.min(GRID_H - 1, Math.floor(y / CELL)));
  return world.terrain.biome[gx + gy * GRID_W];
}

/**
 * 川と湖の見た目の値（世界ごとに一度だけ作る）。
 * 速さ：傾き（world の v）を世界の中で比べた値に、川幅の狭まりと瀬と淵（曲がりの間は浅く速い瀬、曲がりの頂は深く遅い淵）を足す。
 * 色：源の土地の色から始め、流れる土地の色へ少しずつ寄り、合流では支流の色を幅の割合で混ぜる。
 */
export function riverLooks(world: Zone): Looks {
  const rivers = world.rivers;
  let L = looks.get(rivers);
  if (L) return L;
  const out: RiverLook[] = [];
  const smooth: Float32Array[] = [];
  const all: number[] = [];
  const mouths: Mouth[] = [];
  for (const r of rivers) {
    const p = r.pts, n = p.length, sm = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let a = 0, c = 0;
      for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) { a += p[j].v; c++; }
      sm[i] = a / c;
      all.push(sm[i]);
    }
    smooth.push(sm);
  }
  all.sort((a, b) => a - b);
  const p90 = Math.max(1e-4, all[Math.floor(all.length * 0.9)] ?? 0);
  for (let ri = 0; ri < rivers.length; ri++) {
    const r = rivers[ri], p = r.pts, n = p.length, bend = bendOf(r), sm = smooth[ri];
    const speed = new Float32Array(n);
    // 湖の中を抜ける所は流れがなく、湖の出入り口の前後で緩む。
    const inLake = p.map((q) => world.water.lake[Math.min(GRID_W - 1, Math.max(0, Math.floor(q.x / CELL))) + Math.min(GRID_H - 1, Math.max(0, Math.floor(q.y / CELL))) * GRID_W] >= 0);
    for (let i = 0; i < n; i++) {
      let mw = 0, c = 0;
      for (let j = Math.max(0, i - 12); j <= Math.min(n - 1, i + 12); j++) { mw += p[j].w; c++; }
      mw /= c;
      const narrow = Math.max(0, Math.min(0.4, ((mw - p[i].w) / mw) * 4));
      const riffle = 0.3 * (1 - Math.min(1, Math.abs(bend[i]) / 0.35)) - 0.1;
      let still = 6;
      for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) if (inLake[j]) still = Math.min(still, Math.abs(j - i));
      speed[i] = Math.max(0, Math.min(1, 0.55 * (sm[i] / p90) + narrow + riffle)) * (still / 6);
    }
    const span = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
      span[i] = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    }
    out.push({ speed, tint: new Float32Array(n * 3), plume: new Float32Array(n * 4), side: new Int8Array(n), ceddy: new Float32Array(n), span });
    // 湖の出入り口：向きは前後いくつかの点で測る（口の一点の折れで、続きの向きが振れないように）。
    for (let i = 1; i < n; i++) {
      if (inLake[i - 1] === inLake[i]) continue;
      const a = p[Math.max(0, i - 4)], b = p[Math.min(n - 1, i + 3)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, into = inLake[i] ? 1 : -1;
      const w = (p[i - 1].w + p[i].w) / 2;
      mouths.push({ x: (p[i - 1].x + p[i].x) / 2, y: (p[i - 1].y + p[i].y) / 2, fx: ((b.x - a.x) / l) * into, fy: ((b.y - a.y) / l) * into, w, reach: w * 6 + 60 });
    }
  }
  // 色は支流から先に（支流の番号は本流より大きい）。
  for (let ri = rivers.length - 1; ri >= 0; ri--) {
    const r = rivers[ri], p = r.pts, n = p.length, lk = out[ri];
    // 合流する支流：本流のどの点に、どちらの側から入るか。
    const joins: { j: number; side: number; t: [number, number, number]; share: number }[] = [];
    for (let ci = ri + 1; ci < rivers.length; ci++) {
      const ch = rivers[ci];
      if (ch.parent !== ri || ch.pts.length < 2) continue;
      const end = ch.pts[ch.pts.length - 1], pre = ch.pts[Math.max(0, ch.pts.length - 4)];
      let j = 0, best = Infinity;
      for (let i = 0; i < n; i++) { const d = (p[i].x - end.x) ** 2 + (p[i].y - end.y) ** 2; if (d < best) { best = d; j = i; } }
      const a = p[Math.max(0, j - 1)], b = p[Math.min(n - 1, j + 1)];
      const side = (b.x - a.x) * (pre.y - p[j].y) - (b.y - a.y) * (pre.x - p[j].x) > 0 ? 1 : -1;
      const ct = out[ci].tint, k = (ch.pts.length - 1) * 3;
      joins.push({ j, side, t: [ct[k], ct[k + 1], ct[k + 2]], share: end.w / (end.w + p[j].w) });
    }
    let t = biomeTint(biomeAt(world, p[0].x, p[0].y));
    let tr = t[0], tg = t[1], tb = t[2];
    for (let i = 0; i < n; i++) {
      t = biomeTint(biomeAt(world, p[i].x, p[i].y));
      tr += (t[0] - tr) * 0.03; tg += (t[1] - tg) * 0.03; tb += (t[2] - tb) * 0.03;
      for (const jn of joins) {
        if (jn.j !== i) continue;
        tr += (jn.t[0] - tr) * jn.share; tg += (jn.t[1] - tg) * jn.share; tb += (jn.t[2] - tb) * jn.share;
      }
      lk.tint[i * 3] = tr; lk.tint[i * 3 + 1] = tg; lk.tint[i * 3 + 2] = tb;
    }
    // 支流の色の残り（合流から下流へ PLUME 点）と、合流の角の澱み。
    const PLUME = 16;
    for (const jn of joins) {
      for (let i = jn.j; i < Math.min(n, jn.j + PLUME); i++) {
        const k = 1 - (i - jn.j) / PLUME;
        if (k <= lk.plume[i * 4]) continue;
        lk.plume[i * 4] = k; lk.plume[i * 4 + 1] = jn.t[0]; lk.plume[i * 4 + 2] = jn.t[1]; lk.plume[i * 4 + 3] = jn.t[2];
        lk.side[i] = jn.side;
        if (i - jn.j < 4) lk.ceddy[i] = Math.max(lk.ceddy[i], 1 - (i - jn.j) / 4);
      }
    }
  }
  const lakes = new Float32Array(world.lakes.length * 3);
  world.lakes.forEach((lk, i) => { const t = biomeTint(biomeAt(world, lk.x, lk.y)); lakes[i * 3] = t[0]; lakes[i * 3 + 1] = t[1]; lakes[i * 3 + 2] = t[2]; });
  L = { rivers: out, lakes, bends: rivers.map((r) => bendOf(r)), mouths, ...seamField(world) };
  looks.set(rivers, L);
  return L;
}

const SEAM_CAP = 64;
/**
 * 湖と川の水の境をまたぐ物差し：マスごとに、川の水（湖の外の水）までの距離から湖の水までの距離を引いた値。
 * 湖の水と川の水が触れる所（口だけでなく、川が湖の縁に沿って流れる所も）で 0 を通り、湖の側で正、川の側で負になる。
 * 距離は水の中だけを通って測る（細い陸を挟んで並ぶだけの川と湖は、混ぜない）。陸のマスは隣の水から値を受け取るだけ（岸で直線でつなぐため）。
 */
function seamField(world: Zone): { seam: Float32Array; dry: Float32Array } {
  const wf = world.water, edge = wf.edge, lake = wf.lake, N = GRID_W * GRID_H;
  const dL = new Float32Array(N).fill(SEAM_CAP), dR = new Float32Array(N).fill(SEAM_CAP), dry = new Float32Array(N).fill(SEAM_CAP), wet = new Uint8Array(N);
  // 測るのは湖のまわりだけ（湖から SEAM_CAP より遠い所は、川なら -SEAM_CAP のまま。湖のまわりの四角から出る道は SEAM_CAP より長い）。
  const M = Math.ceil(SEAM_CAP / CELL) + 2, n = world.lakes.length;
  const box = new Int32Array(n * 4);
  for (let i = 0; i < n; i++) { box[i * 4] = GRID_W; box[i * 4 + 1] = GRID_H; box[i * 4 + 2] = -1; box[i * 4 + 3] = -1; }
  for (let k = 0; k < N; k++) {
    const li = lake[k];
    if (li >= 0) {
      wet[k] = 1; dL[k] = 0;
      const gx = k % GRID_W, gy = (k - gx) / GRID_W, b = li * 4;
      if (gx < box[b]) box[b] = gx; if (gy < box[b + 1]) box[b + 1] = gy; if (gx > box[b + 2]) box[b + 2] = gx; if (gy > box[b + 3]) box[b + 3] = gy;
    } else if (edge[k] < 0) { wet[k] = 1; dR[k] = 0; } else dry[k] = 0;
  }
  const D = CELL * Math.SQRT2;
  // 前から後ろ、後ろから前へ伝える。all でなければ水の中だけを通す（陸までの距離は陸からどこへでも伝える）。
  const pass = (d: Float32Array, all: boolean, x0: number, y0: number, x1: number, y1: number): void => {
    for (let gy = y0; gy <= y1; gy++)
      for (let gx = x0; gx <= x1; gx++) {
        const k = gx + gy * GRID_W;
        let v = d[k];
        if (gx > x0 && (all || wet[k - 1])) v = Math.min(v, d[k - 1] + CELL);
        if (gy > y0) {
          const u = k - GRID_W;
          if (all || wet[u]) v = Math.min(v, d[u] + CELL);
          if (gx > x0 && (all || wet[u - 1])) v = Math.min(v, d[u - 1] + D);
          if (gx < x1 && (all || wet[u + 1])) v = Math.min(v, d[u + 1] + D);
        }
        d[k] = v;
      }
    for (let gy = y1; gy >= y0; gy--)
      for (let gx = x1; gx >= x0; gx--) {
        const k = gx + gy * GRID_W;
        let v = d[k];
        if (gx < x1 && (all || wet[k + 1])) v = Math.min(v, d[k + 1] + CELL);
        if (gy < y1) {
          const u = k + GRID_W;
          if (all || wet[u]) v = Math.min(v, d[u] + CELL);
          if (gx < x1 && (all || wet[u + 1])) v = Math.min(v, d[u + 1] + D);
          if (gx > x0 && (all || wet[u - 1])) v = Math.min(v, d[u - 1] + D);
        }
        d[k] = v;
      }
  };
  const seam = new Float32Array(N);
  for (let k = 0; k < N; k++) seam[k] = lake[k] >= 0 ? SEAM_CAP : -SEAM_CAP;
  for (let i = 0; i < n; i++) {
    if (box[i * 4 + 2] < 0) continue;
    // 測るのは一回り広い四角で、書くのは内の四角だけ（四角の縁のマスには外の水から距離が届かず、境の値が 0 に見える）。
    const x0 = Math.max(0, box[i * 4] - 2 * M), y0 = Math.max(0, box[i * 4 + 1] - 2 * M), x1 = Math.min(GRID_W - 1, box[i * 4 + 2] + 2 * M), y1 = Math.min(GRID_H - 1, box[i * 4 + 3] + 2 * M);
    // 二回り伝える（くぼんだ水の形でも、測る長さが SEAM_CAP までなので、たいていは二回りで行き渡る）。
    for (let rep = 0; rep < 2; rep++) { pass(dL, false, x0, y0, x1, y1); pass(dR, false, x0, y0, x1, y1); pass(dry, true, x0, y0, x1, y1); }
    for (let gy = Math.max(0, box[i * 4 + 1] - M); gy <= Math.min(GRID_H - 1, box[i * 4 + 3] + M); gy++)
      for (let gx = Math.max(0, box[i * 4] - M); gx <= Math.min(GRID_W - 1, box[i * 4 + 2] + M); gx++) { const k = gx + gy * GRID_W; seam[k] = Math.min(SEAM_CAP, dR[k]) - Math.min(SEAM_CAP, dL[k]); }
  }
  for (let k = 0; k < N; k++) dry[k] = Math.max(0, dry[k] - CELL / 2);
  return { seam, dry };
}

/** 湖と川の水が混ざる幅の半分（境から湖の側へも川の側へも、この距離で移りきる）。 */
const SEAM_HALF = 28;

/**
 * 湖の中の、川の出入り口から続く川の水（増水の濁りを、川の口で切らずに湖へ続けるため）。
 * 口から湖の奥へ、離れるほど広がって薄れる帯。帯の中の横の位置で、川と同じく縁ほど濁り、真ん中は暗い水が続く。
 * 帯の縁はむらで崩す（まっすぐな縁は、水の中に引いた線に見える）。
 */
function mouthAt(mouths: readonly Mouth[], x: number, y: number, o: Shore, seed: number): void {
  // 帯が重なる所（口が近くに並ぶ所）は、濃い方だけを選ぶと境で片方の縁から片方の芯へ切り替わり、線が出る。
  // 濃さは重ねて足し（1 を超えない形で）、横の位置は濃さで重みをつけて混ぜる。
  let keep = 1, wsum = 0, asum = 0;
  for (let i = 0; i < mouths.length; i++) {
    const m = mouths[i], dx = x - m.x, dy = y - m.y;
    if (dx * dx + dy * dy > (m.reach + m.w * 3) ** 2) continue;
    const along = dx * m.fx + dy * m.fy;
    if (along <= -m.w * 2) continue;
    const ahead = Math.max(0, along) / m.reach;
    if (ahead >= 1) continue;
    const half = m.w * (1 + ahead * 2.5);
    const across = Math.max(0, Math.abs(-dx * m.fy + dy * m.fx) / half + (valueNoise(x / 19, y / 19, seed + 229) - 0.5) * (0.5 + ahead * 1.5));
    // 帯の縁の外へなめらかに薄れ、奥へも薄れる（奥ほど早く湖の水に溶ける）。口より手前（川の側）でも切らずに薄れる。
    const back = Math.min(1, (along + m.w * 2) / m.w);
    const k = Math.max(0, Math.min(1, (1.6 - across) / 0.6)) * (1 - ahead) * (1 - ahead) * back;
    if (k <= 0) continue;
    keep *= 1 - k; wsum += k; asum += k * Math.min(1, across);
  }
  o.mouth = 1 - keep;
  o.mAcross = wsum > 0 ? asum / wsum : 0;
}

/** 点ごとに呼ぶ所で、直前の世界の見た目の値を引き直さずに使う（地面のチャンクを焼く間は同じ世界が続く）。 */
let lastRivers: readonly River[] | null = null, lastLooks: Looks | null = null;
function looksOf(world: Zone): Looks {
  if (world.rivers !== lastRivers) { lastLooks = riverLooks(world); lastRivers = world.rivers; }
  return lastLooks!;
}

/** 一つのマスの近くの川の点（か湖）から見た、(x, y) の曲がり・速さ・深さ。cell に入れて返す。 */
function cellShore(world: Zone, L: Looks, nv: number, x: number, y: number, c: Cell): void {
  c.inner = 0; c.v = 0.3; c.deep = 16; c.lake = 0; c.pool = 0; c.fx = 0; c.fy = 0; c.eddy = 0; c.tr = 0; c.tg = 0; c.tb = 0;
  if (nv === 0x7fffffff) return;
  if (nv < 0) {
    const li = -nv - 1;
    c.lake = 1; c.v = 0; c.deep = 46; c.inner = 0.35;
    c.tr = L.lakes[li * 3] ?? 0; c.tg = L.lakes[li * 3 + 1] ?? 0; c.tb = L.lakes[li * 3 + 2] ?? 0;
    return;
  }
  const ri = nv >>> 16, r = world.rivers[ri];
  if (!r) return;
  const lk = L.rivers[ri];
  const i = nv & 0xffff, p = r.pts[i], a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)];
  const dl = lk.span[i];
  // 川の真ん中からの横の距離。内と外は真ん中で入れ替わるので、真ん中へ寄るほど曲がりの効きを弱め、色が線で切れないようにする。
  const across = ((b.x - a.x) * (y - p.y) - (b.y - a.y) * (x - p.x)) / dl;
  const bk = L.bends[ri][i], k = bk * Math.min(1, Math.abs(across) / (p.w * 0.7 + 1));
  c.pool = Math.min(1, Math.abs(bk) / 0.55);
  c.inner = Math.max(-1, Math.min(1, (across > 0 ? k : -k) / 0.55));
  c.v = lk.speed[i]; c.deep = p.w * 0.85 + 3;
  c.fx = (b.x - a.x) / dl; c.fy = (b.y - a.y) / dl;
  c.tr = lk.tint[i * 3]; c.tg = lk.tint[i * 3 + 1]; c.tb = lk.tint[i * 3 + 2];
  const pk = lk.plume[i * 4];
  if (pk > 0) {
    // 支流の来た側だけ、支流の色が残る（真ん中あたりで混ざり始める）。
    const sa = (across * lk.side[i]) / (p.w + 1);
    const m = pk * Math.max(0, Math.min(1, 0.4 + sa * 1.2));
    c.tr += (lk.plume[i * 4 + 1] - c.tr) * m; c.tg += (lk.plume[i * 4 + 2] - c.tg) * m; c.tb += (lk.plume[i * 4 + 3] - c.tb) * m;
    const ce = lk.ceddy[i];
    if (ce > 0) c.eddy = ce * Math.max(0, Math.min(1, (sa - 0.25) * 3));
  }
}

interface Cell { inner: number; v: number; deep: number; lake: number; pool: number; fx: number; fy: number; eddy: number; tr: number; tg: number; tb: number }
const CELLS: Cell[] = [0, 1, 2, 3].map(() => ({ inner: 0, v: 0, deep: 0, lake: 0, pool: 0, fx: 0, fy: 0, eddy: 0, tr: 0, tg: 0, tb: 0 }));

/**
 * (x, y) の岸の様子。近くの川の点はマス（CELL）ごとに一つなので、まわりの四つのマスから見た値を、
 * 水の縁の距離（water.at）と同じく直線でつなぐ（マスの境で色が段になって切れないように）。
 */
export function shoreAt(world: Zone, x: number, y: number, o: Shore): Shore {
  const wf = world.water;
  o.e = wf.at(x, y);
  o.walk = o.silt = wf.shoalAt(x, y);
  o.flood = false;
  const fx = Math.max(0, Math.min(GRID_W - 1.001, x / CELL - 0.5)), fy = Math.max(0, Math.min(GRID_H - 1.001, y / CELL - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, k0 = x0 + y0 * GRID_W;
  const near = wf.near, lake = wf.lake, L = looksOf(world);
  // 湖の中のマスは、川が抜けていても湖として描く（湖の中に川の筋が見えないように）。
  const k1 = k0 + 1, k2 = k0 + GRID_W, k3 = k0 + GRID_W + 1;
  cellShore(world, L, lake[k0] >= 0 ? -lake[k0] - 1 : near[k0], x, y, CELLS[0]);
  cellShore(world, L, lake[k1] >= 0 ? -lake[k1] - 1 : near[k1], x, y, CELLS[1]);
  cellShore(world, L, lake[k2] >= 0 ? -lake[k2] - 1 : near[k2], x, y, CELLS[2]);
  cellShore(world, L, lake[k3] >= 0 ? -lake[k3] - 1 : near[k3], x, y, CELLS[3]);
  const w0 = (1 - tx) * (1 - ty), w1 = tx * (1 - ty), w2 = (1 - tx) * ty, w3 = tx * ty;
  const [a, b, c, d] = CELLS;
  o.inner = a.inner * w0 + b.inner * w1 + c.inner * w2 + d.inner * w3;
  o.v = a.v * w0 + b.v * w1 + c.v * w2 + d.v * w3;
  o.deep = a.deep * w0 + b.deep * w1 + c.deep * w2 + d.deep * w3;
  const lw = a.lake * w0 + b.lake * w1 + c.lake * w2 + d.lake * w3;
  o.lake = lw > 0.5;
  // 湖の中では、深さも湖だけから測る（川の深い筋が湖の中に続いて見えないように）。
  if (lw > 0 && (lake[k0] >= 0 || lake[k1] >= 0 || lake[k2] >= 0 || lake[k3] >= 0)) {
    const le = wf.lakeAt(x, y);
    // 湖の縁の線のそば（川が湖へ広がって入る所）は、川から測った深さのまま（湖の縁の線に沿って浅く測ると、水の中に岸のきらめきの筋が出る）。
    if (le < 0) o.e = o.e + (le - o.e) * Math.min(1, lw * 1.5) * Math.min(1, -le / 6);
  }
  // 湖の水らしさ：境（seam が 0）の線はマスの並びのまま直線になりがちなので、むらでずらして混ぜる。
  const sm = L.seam, u = sm[k0] * w0 + sm[k1] * w1 + sm[k2] * w2 + sm[k3] * w3;
  // 湖と川の水が触れる所の深さは、陸までの距離で測る（川は川の岸から、湖は湖の岸から測るので、触れる所が両方の浅瀬になり、水の中に濁った筋が出る）。
  // 水の縁（e が 0）は動かさない。
  if (o.e < 0 && Math.abs(u) < SEAM_CAP - 8) {
    const dr = L.dry, deep = -(dr[k0] * w0 + dr[k1] * w1 + dr[k2] * w2 + dr[k3] * w3);
    if (deep < o.e) o.e += (deep - o.e) * Math.min(1, (SEAM_CAP - 8 - Math.abs(u)) / 16);
  }
  if (u >= SEAM_HALF + 14) o.lk = 1;
  else if (u <= -SEAM_HALF - 14) o.lk = 0;
  else {
    const q = Math.max(0, Math.min(1, 0.5 + (u + (valueNoise(x / 17, y / 17, world.seed + 241) - 0.5) * 28) / (2 * SEAM_HALF)));
    o.lk = q * q * (3 - 2 * q);
  }
  o.mouth = 0;
  if (lw > 0 || o.lk > 0) mouthAt(L.mouths, x, y, o, world.seed);
  o.pool = a.pool * w0 + b.pool * w1 + c.pool * w2 + d.pool * w3;
  o.eddy = a.eddy * w0 + b.eddy * w1 + c.eddy * w2 + d.eddy * w3;
  o.tr = a.tr * w0 + b.tr * w1 + c.tr * w2 + d.tr * w3;
  o.tg = a.tg * w0 + b.tg * w1 + c.tg * w2 + d.tg * w3;
  o.tb = a.tb * w0 + b.tb * w1 + c.tb * w2 + d.tb * w3;
  const dx = a.fx * w0 + b.fx * w1 + c.fx * w2 + d.fx * w3, dy = a.fy * w0 + b.fy * w1 + c.fy * w2 + d.fy * w3, dl = Math.hypot(dx, dy);
  o.fx = dl > 1e-3 ? dx / dl : 0; o.fy = dl > 1e-3 ? dy / dl : 0;
  return o;
}

// 水は地面（暗い緑）と明るさが近いので、青みを強くして色で分ける。深い所も黒くしない。
const SHALLOW = [76, 88, 80], MID = [44, 64, 76], DEEP = [26, 42, 60], WALK = [54, 82, 88];
/** 増水の濁った水（土を運ぶ茶色）。道や土と見分けられるよう、それより明るく黄みの強い、乳を混ぜたような色。 */
const FLOOD = [118, 98, 64];

/** 水の色。ford は川底の石が見える浅瀬。 */
export function waterColor(s: Shore, ford: boolean, x: number, y: number, h: number, seed: number): void {
  // 増水した川は速く波立つ（湖は流れが変わらない）。
  const d = Math.max(0, -s.e), v = s.flood ? Math.min(1, s.v + 0.12 * (1 - s.lk)) : s.v;
  // 曲がりの内は浅く（砂州が水の下に続く）、外は深く掘れている（淵）。
  const shoal = s.inner > 0 ? s.inner * (1 - v * 0.6) : 0;
  let t = Math.min(1, d / s.deep) * (1 - 0.6 * shoal);
  if (s.inner < 0) t = Math.min(1, t * (1 - s.inner * 0.7));
  // 川と湖の深さの見え方を、湖の水らしさ（lk）で混ぜる（湖と川の水が触れる所で、暗さが境の線で切れないように）。
  // 増水の時、湖の口の浅い水は濁りに沈んで見えず、川の深い芯がそのまま湖へ続いて見える（口で暗さが切れないように）。
  let tL = t;
  if (s.flood && s.mouth > 0) tL += (Math.min(1, (1 - s.mAcross) * 1.1) - tL) * s.mouth;
  // 瀬と淵：曲がりの間で流れの速い所は川幅いっぱい浅く明るく、曲がりの頂は深く暗い。川に沿って明るさが入れ替わる。
  const riffle = Math.max(0, 1 - s.pool * 2) * Math.min(1, v * 1.6);
  const tR = Math.min(1, t * (1 - 0.35 * riffle) * (1 + 0.45 * s.pool));
  t = tR + (tL - tR) * s.lk;
  if (ford) t = Math.min(t, 0.35);
  // 歩いて入れる浅い所は、明るい浅い水の色で底が透ける（暗い水には入れない、と色で分かるように）。
  // 浅い所の縁は底が急に落ちるので、そこで色がはっきり変わる。
  const wk = Math.max(0, Math.min(1, (s.walk - 0.38) / 0.2));
  if (wk > 0) t = t + (Math.min(t, 0.3) - t) * wk;
  // 澱み：曲がりの内の岸寄りで流れの遅い所と、合流の角。
  const bendEddy = s.inner > 0.4 ? Math.min(1, (s.inner - 0.4) / 0.35) * Math.max(0, 1 - v * 1.6) * Math.max(0, Math.min(1, (s.deep * 0.8 - d) / (s.deep * 0.3))) : 0;
  const eddy = s.lake ? 0 : Math.max(s.eddy, bendEddy);
  const m = 0.96 + valueNoise(x / 31, y / 31, seed + 66) * 0.08;
  let r: number, g: number, b: number;
  if (t < 0.4) { const u = t / 0.4; r = SHALLOW[0] + (MID[0] - SHALLOW[0]) * u; g = SHALLOW[1] + (MID[1] - SHALLOW[1]) * u; b = SHALLOW[2] + (MID[2] - SHALLOW[2]) * u; }
  else { const u = (t - 0.4) / 0.6; r = MID[0] + (DEEP[0] - MID[0]) * u; g = MID[1] + (DEEP[1] - MID[1]) * u; b = MID[2] + (DEEP[2] - MID[2]) * u; }
  // 流れてきた土地の色（浅いほどよく見える）。
  const tk = 0.3 + 0.7 * (1 - t);
  r += s.tr * tk; g += s.tg * tk; b += s.tb * tk;
  // 増水の濁り：川は土を運んで茶色く濁る。湖は流れ込む口から濁りが広がり、岸寄りほど濃く、沖は澄んだまま残る。
  // 川は岸寄りの浅い所ほど濃く濁り、深い芯は暗い水のまま残す（川じゅうを茶にすると、青と混ざった灰色で道や石に見える）。
  if (s.flood) {
    const plume = valueNoise(x / 46, y / 46, seed + 211);
    const rough = 0.75 + (plume - 0.5) * 0.3;
    let turbL = Math.min(0.85, 0.1 + 0.5 * Math.max(0, 1 - d / 70) * (0.5 + plume) + 0.6 * s.silt);
    // 川の口から湖へ続く水は、川と同じ濁り方（縁ほど濁り、真ん中は暗い）から、奥へ離れるほど湖の濁り方へ移る。
    if (s.mouth > 0) turbL += (rough * Math.max(0, Math.min(1, 1.6 * s.mAcross - 0.6)) - turbL) * s.mouth;
    const turbR = rough * Math.max(0, 1 - t * 1.6);
    const k = Math.max(0, Math.min(1, turbR + (turbL - turbR) * s.lk));
    r += (FLOOD[0] - r) * k; g += (FLOOD[1] - g) * k; b += (FLOOD[2] - b) * k;
    // 川は流れに沿った筋で、水だと分かるようにする：泡と流れてきた枯れ草の明るい筋と、波の谷の暗い筋。速いほど多い。
    // 湖へ移る所では筋も薄れる（湖の中に筋を引くと、水を横切る光の筋に見える）。
    const sk = 1 - s.lk;
    if (sk > 0) {
      const st = valueNoise((x * s.fx + y * s.fy) / 15, (-x * s.fy + y * s.fx) / 1.7, seed + 213);
      if (st > 0.82 - 0.06 * v) { const q = Math.min(0.45, (st - 0.82 + 0.06 * v) * 5) * sk; r += (150 + h * 12 - r) * q; g += (140 + h * 12 - g) * q; b += (116 + h * 8 - b) * q; }
      else if (st < 0.2) { const q = 1 - 0.1 * sk; r *= q; g *= q; b *= 1 - 0.08 * sk; }
    }
    // 岸を越えかけた水は、岸際で暗く沈んで見える（土の上の明るい帯にならないように）。
    if (d < 3) { const e = 0.78 + 0.22 * (d / 3); r *= e; g *= e; b *= e; }
  }
  // 砂州の続きは砂の色が透ける。
  if (shoal > 0.3 && t < 0.3) { const k = (shoal - 0.3) * (0.3 - t) * 2.2; r += 30 * k; g += 22 * k; b += 8 * k; }
  // 浅い所は草の緑と見分けられるよう青緑に寄せ、底の小石のむらを薄く透かす。
  if (wk > 0) {
    const bed = valueNoise(x / 5, y / 5, seed + 91) * 0.6 + valueNoise(x / 1.8, y / 1.8, seed + 92) * 0.4;
    const k = wk * 0.7;
    r += (WALK[0] - r + (bed - 0.5) * 16) * k; g += (WALK[1] - g + (bed - 0.5) * 16) * k; b += (WALK[2] - b + (bed - 0.5) * 12) * k;
  }
  // 澱みは波が立たず、暗く沈んだ色。
  if (eddy > 0) { const k = 1 - 0.14 * eddy; r *= k; g *= k * 1.01; b *= k; }
  r *= m; g *= m; b *= m;
  // 水際のきらめき（途切れ途切れで、ある所とない所がある）。
  if (d < 1.6 && h > 0.35 && eddy < 0.5 && valueNoise(x / 11, y / 11, seed + 83) > 0.5) { r += 16; g += 18; b += 18; }
  // 流れに沿った向きの座標（流れの向きに長く伸びた模様にする）。
  const fu = x * s.fx + y * s.fy, fw = -x * s.fy + y * s.fx;
  if (ford) {
    // 浅瀬の石：5 ドットのマスごとに丸い石を一つ置くかを決め、置き方はむらで固まりにする（一様に散らさない）。
    // 石は上の縁が明るく、下に影。石の間には流れに沿って伸びた泡。
    const cx = Math.floor(x / 5), cy = Math.floor(y / 5);
    const ox = cx * 5 + 2 + Math.floor((hash2(cx, cy, seed + 77) - 0.5) * 2), oy = cy * 5 + 2 + Math.floor((hash2(cx, cy, seed + 78) - 0.5) * 2);
    const big = hash2(cx, cy, seed + 79) > 0.6 ? 1 : 0;
    const lx = x - ox, ly = y - oy;
    const clump = valueNoise(x / 14, y / 14, seed + 80);
    if (hash2(cx, cy, seed + 72) < 0.25 + clump * 0.45 && Math.abs(lx) <= 1 + big && ly >= -1 && ly <= 1 && !(Math.abs(lx) === 1 + big && ly !== 0)) {
      const tone = 0.85 + hash2(cx, cy, seed + 73) * 0.3;
      r = 98 * tone; g = 95 * tone; b = 86 * tone;
      if (ly === -1) { r += 24; g += 24; b += 22; } else if (ly === 1) { r *= 0.62; g *= 0.64; b *= 0.68; }
    } else if (clump > 0.45 && h > 0.3 && valueNoise(fu / 6, fw / 1.6, seed + 84) > 0.74) { r = 140 + h * 14; g = 150 + h * 14; b = 148 + h * 12; }
  } else if (lily(s, eddy, d, x, y, seed)) {
    // 睡蓮の葉：丸い葉の上の縁が明るく、ときどき白い花。
    const ly = LILY[1], tone = LILY[2];
    r = 46 * tone; g = 70 * tone; b = 38 * tone;
    if (ly < -0.5) { r += 18; g += 22; b += 10; } else if (ly > 0.6) { r *= 0.7; g *= 0.72; b *= 0.75; }
    if (LILY[3] > 0) { r = 196 + h * 20; g = 188 + h * 20; b = 180 + h * 14; }
  } else if (eddy > 0.3) {
    // 澱みに溜まる泡と落ち葉（固まって浮かぶ）。
    // 形はノイズの塊で決める（粒で散らすと塩を撒いたように見える）。落ち葉だけは一枚ずつ。
    const n = valueNoise(x / 7, y / 7, seed + 81) * 0.7 + valueNoise(x / 2.5, y / 2.5, seed + 86) * 0.3;
    const th = 0.8 - eddy * 0.08;
    if (n > th) { const k = Math.min(0.75, (n - th) * 10); r += (92 + h * 10 - r) * k; g += (92 + h * 10 - g) * k; b += (76 + h * 6 - b) * k; }
    else if (h < 0.012 * eddy) { r = 86; g = 62; b = 38; }
  } else if (v > 0.45 && !s.lake) {
    // 速い所の波立ち：流れの向きに伸びた明るい筋と暗い筋。速いほど強い。
    const k = Math.min(1, (v - 0.45) * 2.5);
    const chop = valueNoise(fu / 9, fw / 2.2, seed + 82);
    if (chop > 0.72) { r += 16 * k; g += 18 * k; b += 17 * k; } else if (chop < 0.22) { r *= 1 - 0.14 * k; g *= 1 - 0.13 * k; b *= 1 - 0.11 * k; }
    if (v > 0.6) {
      // 早瀬の白波：流れの向きに伸び、固まって出る。
      // 粒で散らすと塩を撒いたように見えるので、形はノイズの塊だけで決め、粒は明るさの揺れにだけ使う。
      const foam = valueNoise(fu / 16, fw / 2.4, seed + 75) * 0.75 + valueNoise(fu / 5, fw / 3, seed + 85) * 0.25;
      // 白は少し抑えた灰白にし、塊の芯だけを明るくする（真っ白に塗ると、暗い水の上で白い板のように浮く）。
      const th = 0.83 - (v - 0.6) * 0.45;
      if (foam > th) { const k = Math.min(0.75, (foam - th) * 8); r += (124 + h * 12 - r) * k; g += (134 + h * 12 - g) * k; b += (134 + h * 10 - b) * k; }
    }
  }
  OUT[0] = r; OUT[1] = g; OUT[2] = b;
}

/** 睡蓮の葉の内側か（LILY に葉の中の上下の位置・色の揺れ・花かを入れる）。
 * 流れのない所（湖の岸寄りの浅い所と川の澱み）にだけ、大きなむらで群れて浮かぶ。沼や森の水（黄みの強い水）ほど多い。 */
const LILY = [0, 0, 1, 0];
function lily(s: Shore, eddy: number, d: number, x: number, y: number, seed: number): boolean {
  const still = s.lake ? 1 - Math.min(1, s.v * 4) : eddy;
  if (still < 0.4 || d < 1.5 || d > s.deep * 0.7) return false;
  const warm = Math.max(0, Math.min(1, (s.tr - s.tb) / 12));
  const clump = valueNoise(x / 45, y / 45, seed + 87) * 0.7 + valueNoise(x / 12, y / 12, seed + 88) * 0.3;
  const th = 0.7 - warm * 0.18 - (still - 0.4) * 0.05;
  if (clump < th) return false;
  // 10 ドットのマスに葉を一枚置くか。むらの濃い所ほど詰まる。葉は引いて見ても葉の形が分かる大きさにする（小さいと粒に見える）。
  const cx = Math.floor(x / 10), cy = Math.floor(y / 10);
  if (hash2(cx, cy, seed + 89) > (clump - th) * 4) return false;
  const rad = 2.6 + hash2(cx, cy, seed + 92) * 1.4;
  const ox = cx * 10 + 5 + (hash2(cx, cy, seed + 93) - 0.5) * 3, oy = cy * 10 + 5 + (hash2(cx, cy, seed + 94) - 0.5) * 3;
  const lx = x + 0.5 - ox, ly = y + 0.5 - oy;
  if (lx * lx + ly * ly > rad * rad) return false;
  // 葉の切れ込み：中心から一つの向きへ細い隙間。
  const a = hash2(cx, cy, seed + 95) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  if (lx * ca + ly * sa > 0 && Math.abs(-lx * sa + ly * ca) < 0.7) return false;
  LILY[1] = ly / rad;
  LILY[2] = 0.85 + hash2(cx, cy, seed + 96) * 0.3;
  LILY[3] = hash2(cx, cy, seed + 97) < 0.15 && lx * lx + ly * ly < 1.1 ? 1 : 0;
  return true;
}

/** 岸の地面の色。色を変えたら true（OUT に入る）。 */
export function bankColor(s: Shore, x: number, y: number, h: number, seed: number, r: number, g: number, b: number): boolean {
  const e = s.e;
  const wob = 0.45 + valueNoise(x / 9, y / 9, seed + 76) * 0.5 + valueNoise(x / 37, y / 37, seed + 91) * 0.6;
  if (s.flood && !(s.inner > 0.25)) {
    // 増水：水が岸を越えて、低い所から草地へ泥水が広がる。広がり方は土地の起伏のむらで決まり、入り江のように入り込む所と、すぐ切れる所がある。
    const over = (2 + 9 * valueNoise(x / 26, y / 26, seed + 214)) * wob * (s.lake ? 0.6 : 1);
    if (e < over) {
      const k = Math.min(1, (over - e) / 2.5) * 0.8;
      OUT[0] = r * 0.7 + (FLOOD[0] * 0.85 - r * 0.7) * k; OUT[1] = g * 0.7 + (FLOOD[1] * 0.85 - g * 0.7) * k; OUT[2] = b * 0.7 + (FLOOD[2] * 0.88 - b * 0.7) * k;
      return true;
    }
  }
  if (s.inner > 0.25) {
    // 曲がりの内：砂州（緩い流れ）か礫州（速い流れ）。曲がりが強いほど広い。
    const w = (3 + 13 * (s.inner - 0.25) * (1.2 - s.v)) * wob;
    if (e < w && s.flood) {
      // 増水：州は低いので水をかぶる。水際に近いほど濁った水の膜が厚く、奥は泥の中に水たまりが残る。
      const sheet = Math.min(1, (w - e) / (w * 0.7)) * (0.55 + valueNoise(x / 8, y / 8, seed + 212) * 0.6);
      const k = sheet > 0.6 ? 0.85 : sheet * 0.9;
      const fr = FLOOD[0] * 0.92, fg = FLOOD[1] * 0.92, fb = FLOOD[2] * 0.95;
      OUT[0] = r * 0.7 + (fr - r * 0.7) * k; OUT[1] = g * 0.7 + (fg - g * 0.7) * k; OUT[2] = b * 0.7 + (fb - b * 0.7) * k;
      return true;
    }
    if (e < w) {
      const gravel = s.v > 0.5;
      const fade = Math.min(1, (w - e) / 3);
      let cr = gravel ? 98 : 124, cg = gravel ? 96 : 110, cb = gravel ? 88 : 84;
      if (h > (gravel ? 0.7 : 0.93)) { const k = 0.75 + h * 0.4; cr = 92 * k; cg = 90 * k; cb = 84 * k; } // 小石
      else if (h < 0.06) { cr *= 0.8; cg *= 0.8; cb *= 0.8; }
      // 増水の跡：水際に沿って、流れ着いた枯れ草と小枝の細い筋が何本か残る。
      else if (!gravel && e > 2 && (e + valueNoise(x / 20, y / 20, seed + 92) * 5) % 3.4 < 0.5 && h > 0.3) { cr *= 0.78; cg *= 0.76; cb *= 0.72; }
      if (e < 1.5) { cr *= 0.82; cg *= 0.84; cb *= 0.86; } // 濡れた縁
      OUT[0] = r + (cr - r) * fade; OUT[1] = g + (cg - g) * fade; OUT[2] = b + (cb - b) * fade;
      return true;
    }
  } else if (s.inner < -0.2 && !s.lake) {
    // 曲がりの外：流れが削った土の崖。ところどころ崩れて、土が奥まで覗く。水際は崖の影で暗い。
    const slump = valueNoise(x / 13, y / 13, seed + 93);
    const w = (2 + 4 * -s.inner + (slump > 0.64 ? (slump - 0.64) * 22 : 0)) * wob;
    if (e < w) {
      // 崖の面は上（陸の側）ほど明るい土。水際の縁だけ細く濡れて暗い。外の縁は草へなじませる（くっきりした黒い線にしない）。
      const u = Math.min(1, e / w), lip = e < 0.8;
      let cr = 58 + 24 * u + h * 6, cg = 49 + 19 * u + h * 5, cb = 39 + 14 * u + h * 4;
      if (lip) { cr *= 0.72; cg *= 0.74; cb *= 0.78; }
      const k = Math.min(1, (w - e) / 1.6);
      OUT[0] = r + (cr - r) * k; OUT[1] = g + (cg - g) * k; OUT[2] = b + (cb - b) * k;
      return true;
    }
    if (e < w + 3) { OUT[0] = r * 0.92; OUT[1] = g * 0.92; OUT[2] = b * 0.9; return true; } // 崖の上に張り出した草の影
  }
  // ほかの岸は場所で姿が変わる（大きなむらで分ける）：草が水際まで張り出す所・石の岸・泥の岸。
  // 引いて見ても違いが分かるよう、帯の幅と色の差をはっきりさせる（細い帯だと遠目には同じ線に見える）。
  const kind = valueNoise(x / 70, y / 70, seed + 90);
  if (kind > 0.6 && !s.lake) {
    // 草が水の上に張り出し、その下は暗くえぐれている。水を吸った草は濃く青い。
    if (e < 1.1 * wob) { OUT[0] = r * 0.62; OUT[1] = g * 0.68; OUT[2] = b * 0.64; return true; }
    const w = 7 * wob;
    if (e < w) { const k = 1 - (e / w); OUT[0] = r * (1 - 0.18 * k); OUT[1] = g * (1 + 0.06 * k); OUT[2] = b * (1 - 0.22 * k); return true; }
    return false;
  }
  if (kind < 0.32) {
    // 石の岸：灰色の礫の帯に、丸い石が固まる。
    const w = 7.5 * wob;
    if (e < w) {
      const cx = Math.floor(x / 5), cy = Math.floor(y / 5), lx = x - cx * 5 - 2, ly = y - cy * 5 - 2;
      const dense = 0.35 + 0.4 * (1 - e / w);
      if (hash2(cx, cy, seed + 94) < dense && lx * lx + ly * ly < 4.5) {
        const tone = 0.85 + hash2(cx, cy, seed + 95) * 0.4;
        OUT[0] = 108 * tone; OUT[1] = 104 * tone; OUT[2] = 94 * tone;
        if (ly < 0) { OUT[0] += 18; OUT[1] += 18; OUT[2] += 16; } else if (ly > 0) { OUT[0] *= 0.68; OUT[1] *= 0.68; OUT[2] *= 0.7; }
        return true;
      }
      const k = 0.75 * Math.min(1, (w - e) / 2.5), wet = e < 1.5 ? 0.8 : 1;
      OUT[0] = (r + (84 - r) * k) * wet; OUT[1] = (g + (81 - g) * k) * wet; OUT[2] = (b + (72 - b) * k) * wet;
      return true;
    }
    return false;
  }
  // 濡れた泥の帯。湖の岸は少し広い。
  const w = (s.lake ? 4.5 : 3.5) * wob;
  if (e < w) {
    const k = 0.7 * Math.min(1, (w - e) / 1.5);
    OUT[0] = r + (60 - r) * k; OUT[1] = g + (50 - g) * k; OUT[2] = b + (36 - b) * k;
    return true;
  }
  return false;
}

/** 氷の上の雪（明るい青白）。 */
const SNOW_ON_ICE = [196, 204, 212];

/**
 * 凍った水の色（OUT に入る）。雪の積もった地面と見分けられるよう、氷は暗い青灰色にする。
 * 深い所ほど透き通って暗く（底の暗さが透ける）、岸寄りは白く濁る。風に運ばれた雪は岸の近くに吹き寄せられ、沖には筋で残る。
 * ひびは深い所ほど多く、川では流れの向きに伸びる。深い所には閉じこめられた泡が固まって白く見える。
 */
export function iceColor(s: Shore, x: number, y: number, h: number, seed: number): void {
  const d = Math.max(0, -s.e), t = Math.min(1, d / Math.max(4, s.deep * 0.8));
  let r = 120 - 52 * t, g = 136 - 48 * t, b = 150 - 38 * t;
  const m = 0.94 + valueNoise(x / 25, y / 25, seed + 221) * 0.12;
  r *= m; g *= m; b *= m;
  // 縁：岸に凍りついた白い縁。
  if (d < 1.4) { OUT[0] = 168 + h * 10; OUT[1] = 178 + h * 10; OUT[2] = 184 + h * 8; return; }
  // 吹き寄せられた雪：岸に近いほど多く、沖は風の筋に沿って細く残る。
  const drift = valueNoise(x / 38, y / 22, seed + 222) * 0.65 + valueNoise(x / 9, y / 9, seed + 223) * 0.35;
  const snowK = Math.max(0, Math.min(1, (drift - 0.42 - t * 0.3) * 4));
  if (snowK > 0) { r += (SNOW_ON_ICE[0] - r) * snowK; g += (SNOW_ON_ICE[1] - g) * snowK; b += (SNOW_ON_ICE[2] - b) * snowK; }
  if (snowK < 0.5) {
    // ひび：流れの向きの座標で伸ばす（湖は流れがないので、どの向きにも伸びる網の目）。
    const fu = x * s.fx + y * s.fy, fw = -x * s.fy + y * s.fx;
    const c = s.lake || (s.fx === 0 && s.fy === 0) ? valueNoise(x / 30, y / 30, seed + 224) : valueNoise(fu / 40, fw / 7, seed + 224);
    const near = Math.abs(c - 0.5);
    if (near < 0.006 + 0.012 * t) { r *= 0.7; g *= 0.74; b *= 0.8; }
    else if (near < 0.012 + 0.014 * t && valueNoise(x / 3, y / 3, seed + 225) > 0.5) { r += 26; g += 28; b += 28; }
    // 閉じこめられた泡：深い所の固まりに、白い点。
    else if (t > 0.5 && valueNoise(x / 16, y / 16, seed + 226) > 0.66 && h > 0.86) { r += 46; g += 48; b += 46; }
  }
  OUT[0] = r; OUT[1] = g; OUT[2] = b;
}

/**
 * 夏に干上がった州の色（OUT に書く。shoal は水の浅さ water.shoal）。流れの速い所は礫、緩い所は砂で、水際に近いほど濡れて暗い。
 * 色を書いたら true。
 */
export function dryBarColor(s: Shore, shoal: number, x: number, y: number, h: number, seed: number): boolean {
  const dry = (shoal - SHOAL_DRY) / 0.12 + (valueNoise(x / 11, y / 11, seed + 228) - 0.5) * 0.9;
  if (dry <= 0) return false;
  const gravel = s.v > 0.5;
  let cr = gravel ? 98 : 124, cg = gravel ? 96 : 110, cb = gravel ? 88 : 84;
  if (h > (gravel ? 0.7 : 0.93)) { const k = 0.75 + h * 0.4; cr = 92 * k; cg = 90 * k; cb = 84 * k; } // 小石
  const wet = Math.max(0, 1 - dry) * 0.28;
  OUT[0] = cr * (1 - wet); OUT[1] = cg * (1 - wet); OUT[2] = cb * (1 - wet * 0.8);
  return true;
}

/**
 * 水の模様の流れる速さ（0..1。ポストプロセスで模様を下流へ動かす速さ）。湖と澱みはほとんど動かず、早瀬ほど速く、増水の間は速まる。
 */
export function flowSpeed(o: Shore): number {
  if (o.lake) return 0;
  return Math.min(1, (0.08 + 0.92 * o.v) * (o.flood ? 1.3 : 1));
}

/**
 * 流れのテクスチャの一ピクセル（ground.ts の FLOW_STEP 分の 1 のテクスチャ）を d[j..j+3] に書く。
 * R・G は流れの向きに速さを掛けたもの（128 が止まった水）、B は水か（255 が水、0 は水でない所）。ポストプロセス（post.ts の final）が読む。
 * B を水のフラグだけにするのは、テクスチャを引き伸ばしてぼけた水際を、ポストプロセスが一つの値で切り落とせるように（湖の弱さを B に入れると、ぼけた川の縁と見分けられない）。
 */
export function flowTexel(o: Shore, d: Uint8ClampedArray, j: number): void {
  const sp = flowSpeed(o);
  d[j] = 128 + 127 * o.fx * sp; d[j + 1] = 128 + 127 * o.fy * sp;
  d[j + 2] = 255; d[j + 3] = 255;
}

/**
 * 夜、水面が月の光を照り返す強さ（0..1）。水面全体を明るくすると、暗い陸の中で光る板に見えるので、
 * 全体はごく弱く、さざ波の所々が月を拾う小さな光の粒で水と分かるようにする。湖のさざ波は短く横に、川は流れの向きに伸びる。
 * 粒は開けた静かな水ほど多く、多い所と少ない所が大きなむらで分かれる（一様に散らさない）。速い流れは砕けて点々と光り、
 * 岸のすぐ際は岸の影で暗い。凍った水はさざ波がなく、くすんで鈍く光るだけ。
 */
export function moonSheen(s: Shore, x: number, y: number, frozen: boolean, seed: number): number {
  const d = Math.max(0, -s.e);
  const shade = Math.min(1, d / 6);
  if (frozen) return 0.12 * shade;
  const calm = s.lake ? 1 : Math.max(0.35, 1 - s.v * 0.9);
  // 全体のごく弱い明るさ（水面が空を映す）。
  const base = 0.16 * calm * shade;
  // さざ波の向きの座標：湖は横、川は流れの向き。
  const lake = s.lake || (s.fx === 0 && s.fy === 0);
  const u = lake ? x : x * s.fx + y * s.fy, w = lake ? y : -x * s.fy + y * s.fx;
  const ripple = valueNoise(u / 5, w / 1.6, seed + 232);
  // 粒の多い所と少ない所（大きなむら）。静かな水ほど多い。速い流れは筋に沿って砕けた光が出る。
  const patch = valueNoise(x / 70, y / 70, seed + 231);
  const fast = !s.lake && s.v > 0.45 ? Math.min(1, (s.v - 0.45) * 2.5) : 0;
  const th = 0.86 - 0.1 * patch * calm - 0.06 * fast;
  const glint = ripple > th ? Math.min(1, (ripple - th) * 14) : 0;
  return Math.min(1, Math.max(base, glint * shade * (0.55 + 0.45 * patch)));
}
