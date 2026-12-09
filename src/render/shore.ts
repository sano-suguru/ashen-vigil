// 水と岸の地面の色（設計書 §48）。地面の塊を焼く時（ground.ts）に、水と岸の近くの点だけで呼ぶ。
// 形は原因から決める（§15）：深い所ほど暗く、川の曲がりの内側は流れが緩んで砂や礫が溜まり（流れが速ければ礫）、外側は削れて暗い土の崖になる。
// 速い所（早瀬）には泡、浅瀬には川底の石。流れの向きの筋は動きで見せる（第3段階）ので、ここでは焼かない。
import type { World } from '../world/world';
import type { River } from '../world/water';
import { hash2, valueNoise } from '../core/rng';

/** 岸の色を付ける、水の縁からの幅（これより外の地面は元のまま）。 */
export const SHORE = 18;

export interface Shore {
  /** 水の縁からの距離（水の中は負）。 */
  e: number;
  /** 曲がりの内側ほど 1、外側ほど -1。 */
  inner: number;
  /** 流れの速さ（0 淀み..1 早瀬）。 */
  v: number;
  /** この深さで底が見えなくなる（川の幅から）。 */
  deep: number;
  lake: boolean;
}

/** 色の受け渡し（塊を焼く繰り返しの中で物を作らないように）。 */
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

export function shoreAt(world: World, x: number, y: number, wk: number, o: Shore): Shore {
  o.e = world.water.at(x, y);
  const nv = world.water.near[wk];
  o.inner = 0; o.v = 0.3; o.deep = 16; o.lake = false;
  if (nv < 0) { o.lake = true; o.v = 0; o.deep = 46; o.inner = 0.35; return o; }
  if (nv === 0x7fffffff) return o;
  const r = world.rivers[nv >>> 16];
  if (!r) return o;
  const i = nv & 0xffff, p = r.pts[i], a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)];
  // 川の真ん中からの横の距離。内と外は真ん中で入れ替わるので、真ん中へ寄るほど曲がりの効きを弱め、色が線で切れないようにする。
  const across = ((b.x - a.x) * (y - p.y) - (b.y - a.y) * (x - p.x)) / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
  const k = bendOf(r)[i] * Math.min(1, Math.abs(across) / (p.w * 0.7 + 1));
  o.inner = Math.max(-1, Math.min(1, (across > 0 ? k : -k) / 0.55));
  o.v = p.v; o.deep = p.w * 0.85 + 3;
  return o;
}

const SHALLOW = [74, 80, 66], MID = [42, 57, 62], DEEP = [22, 34, 44];

/** 水の色。ford は川底の石が見える浅瀬。 */
export function waterColor(s: Shore, ford: boolean, x: number, y: number, h: number, seed: number): void {
  const d = Math.max(0, -s.e);
  // 曲がりの内は浅く（砂州が水の下に続く）、外は深く掘れている。
  const shoal = s.inner > 0 ? s.inner * (1 - s.v * 0.6) : 0;
  let t = Math.min(1, d / s.deep) * (1 - 0.6 * shoal);
  if (s.inner < 0) t = Math.min(1, t * (1 - s.inner * 0.5));
  if (ford) t = Math.min(t, 0.35);
  const m = 0.96 + valueNoise(x / 31, y / 31, seed + 66) * 0.08;
  let r: number, g: number, b: number;
  if (t < 0.4) { const u = t / 0.4; r = SHALLOW[0] + (MID[0] - SHALLOW[0]) * u; g = SHALLOW[1] + (MID[1] - SHALLOW[1]) * u; b = SHALLOW[2] + (MID[2] - SHALLOW[2]) * u; }
  else { const u = (t - 0.4) / 0.6; r = MID[0] + (DEEP[0] - MID[0]) * u; g = MID[1] + (DEEP[1] - MID[1]) * u; b = MID[2] + (DEEP[2] - MID[2]) * u; }
  // 砂州の続きは砂の色が透ける。
  if (shoal > 0.3 && t < 0.3) { const k = (shoal - 0.3) * (0.3 - t) * 2.2; r += 30 * k; g += 22 * k; b += 8 * k; }
  r *= m; g *= m; b *= m;
  // 水際のきらめき（途切れ途切れ）。
  if (d < 1.6 && h > 0.35) { r += 16; g += 18; b += 18; }
  if (ford) {
    // 浅瀬の石：5 ドットのマスごとに丸い石を一つ置くかを決め、置き方はむらで固まりにする（一様に散らさない）。
    // 石は上の縁が明るく、下に影。石の間には泡が少し。
    const cx = Math.floor(x / 5), cy = Math.floor(y / 5);
    const ox = cx * 5 + 2 + Math.floor((hash2(cx, cy, seed + 77) - 0.5) * 2), oy = cy * 5 + 2 + Math.floor((hash2(cx, cy, seed + 78) - 0.5) * 2);
    const big = hash2(cx, cy, seed + 79) > 0.6 ? 1 : 0;
    const lx = x - ox, ly = y - oy;
    const clump = valueNoise(x / 14, y / 14, seed + 80);
    if (hash2(cx, cy, seed + 72) < 0.25 + clump * 0.45 && Math.abs(lx) <= 1 + big && ly >= -1 && ly <= 1 && !(Math.abs(lx) === 1 + big && ly !== 0)) {
      const tone = 0.85 + hash2(cx, cy, seed + 73) * 0.3;
      r = 98 * tone; g = 95 * tone; b = 86 * tone;
      if (ly === -1) { r += 24; g += 24; b += 22; } else if (ly === 1) { r *= 0.62; g *= 0.64; b *= 0.68; }
    } else if (h > 0.88 && clump > 0.5) { r = 140 + h * 14; g = 150 + h * 14; b = 148 + h * 12; }
  } else if (s.v > 0.62 && !s.lake) {
    // 早瀬の泡：固まって白く、速いほど多い。
    const foam = valueNoise(x / 7, y / 7, seed + 75);
    if (foam > 0.62 && h > 1 - (s.v - 0.62) * 1.6) { r = 146 + h * 20; g = 156 + h * 20; b = 154 + h * 18; }
  }
  OUT[0] = r; OUT[1] = g; OUT[2] = b;
}

/** 岸の地面の色。色を変えたら true（OUT に入る）。 */
export function bankColor(s: Shore, x: number, y: number, h: number, seed: number, r: number, g: number, b: number): boolean {
  const e = s.e;
  const wob = 0.7 + valueNoise(x / 9, y / 9, seed + 76) * 0.6;
  if (s.inner > 0.25) {
    // 曲がりの内：砂州（緩い流れ）か礫州（速い流れ）。曲がりが強いほど広い。
    const w = (3 + 13 * (s.inner - 0.25) * (1.2 - s.v)) * wob;
    if (e < w) {
      const gravel = s.v > 0.55;
      const fade = Math.min(1, (w - e) / 3);
      let cr = gravel ? 98 : 124, cg = gravel ? 96 : 110, cb = gravel ? 88 : 84;
      if (h > (gravel ? 0.7 : 0.93)) { const k = 0.75 + h * 0.4; cr = 92 * k; cg = 90 * k; cb = 84 * k; } // 小石
      else if (h < 0.06) { cr *= 0.8; cg *= 0.8; cb *= 0.8; }
      if (e < 1.5) { cr *= 0.82; cg *= 0.84; cb *= 0.86; } // 濡れた縁
      OUT[0] = r + (cr - r) * fade; OUT[1] = g + (cg - g) * fade; OUT[2] = b + (cb - b) * fade;
      return true;
    }
  } else if (s.inner < -0.2 && !s.lake) {
    // 曲がりの外：流れが削った土の崖。水際は崖の影で暗い。
    const w = (2 + 4 * -s.inner) * wob;
    if (e < w) {
      const lip = e < 1.2;
      OUT[0] = lip ? 30 : 50 + h * 6; OUT[1] = lip ? 27 : 42 + h * 5; OUT[2] = lip ? 24 : 34 + h * 4;
      return true;
    }
    if (e < w + 3) { OUT[0] = r * 0.86; OUT[1] = g * 0.86; OUT[2] = b * 0.84; return true; } // 崖の上に張り出した草の影
  }
  // ほかの岸：濡れた泥の細い帯。湖の岸は少し広い。
  const w = (s.lake ? 3.5 : 2) * wob;
  if (e < w) {
    const k = 0.6 * Math.min(1, (w - e) / 1.5);
    OUT[0] = r + (58 - r) * k; OUT[1] = g + (52 - g) * k; OUT[2] = b + (40 - b) * k;
    return true;
  }
  return false;
}
