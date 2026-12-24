// 冬の地面の雪。地面を焼く時（ground.ts）と、雪の上の足跡（renderer.ts）が同じ決まりで雪のある所を見る。
// 雪は一様に塗らず、原因のある所で深く・薄くする：地面の種類（踏み固めた道と広場・風の払う岩場・湿った沼・燠の残る灰の地は薄い）、
// 風の吹き溜まりのむら、人の住む家のまわりの暖かさ、建物の陰（日の当たらない側は溶けにくい）。冬の進みで、初めはうっすら・真冬は深く・終わりは溶けて地面が増える。
import {
  G_GRASS, G_ROAD, G_FOREST, G_GRAVE, G_RUIN, G_VILLAGE, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD, G_OLDROAD, G_TILLED,
  REGROW_DAYS as REGROW_DAYS__,
} from '../world/world';
import { valueNoise } from '../core/rng';
import { seasonOf, seasonDay, type WorldCalendar } from '../game/time';
// 焼く時の重いループから呼ぶので、world.ts の値はローカル変数にコピーする（AGENTS.md）。
const REGROW_DAYS = REGROW_DAYS__;

/** 雪の深さの段の数（地面のテクスチャと物の画像は段が変わった時だけ焼き直す）。 */
export const SNOW_STEPS = 4;

/** 冬のうち、積もっていく日と、溶けていく日の割合（長い冬の世界でも同じ割合で進む）。 */
const GROW_SHARE = 0.4;
const MELT_SHARE = 0.25;

/** その日の雪の深さの段（0 は雪がない。冬の外では 0）。 */
export function snowStep(cal: WorldCalendar, day: number): number {
  if (seasonOf(cal, day) !== 3) return 0;
  const n = cal.plan[3], i = seasonDay(cal, day);
  const grow = Math.max(1, Math.round(n * GROW_SHARE)), melt = Math.max(1, Math.round(n * MELT_SHARE));
  // 冬の入りと終わりを低くして、季節の境で地面が一度に白くなったり、消えたりしないようにする。
  const up = (i + 1) / (grow + 1), down = (n - i) / (melt + 1);
  return Math.max(1, Math.round(Math.min(1, up, down) * SNOW_STEPS));
}

/** 地面の種類ごとの雪の残りやすさ（0 は積もらない：水・浅瀬・橋の下）。 */
const HOLD: number[] = Array.from({ length: 256 }, () => 0);
HOLD[G_GRASS] = 1; HOLD[G_FIELD] = 1; HOLD[G_TILLED] = 1; HOLD[G_BATTLE] = 1; HOLD[G_GRAVE] = 0.95; HOLD[G_RUIN] = 0.85;
// 森の中は日陰で、野より遅くまで残る。
HOLD[G_FOREST] = 1.15;
// 踏み固めた道と広場は、ほかより薄い（道が雪の中でも読めるように。通った数では変えない）。
HOLD[G_VILLAGE] = 0.62; HOLD[G_ROAD] = 0.5;
// 古い街道は踏む者がいないので、草地より少し薄いだけ（雪の下でかすかに筋が読める）。
HOLD[G_OLDROAD] = 0.85;
// 岩場は風に払われ、沼は湿って溶けやすく、灰の地は燠の熱が残る。
HOLD[G_ROCK] = 0.45; HOLD[G_SWAMP] = 0.38; HOLD[G_WASTE] = 0.25;

/** 陰の中で、暖かさが雪を溶かさずに済む割合と、陰が足す雪の厚さ。 */
const SHADE_KEEP = 0.8, SHADE_GAIN = 0.3;

/** 薄い所で、ドットごとに雪か地面かを選ぶ乱数の種（焼く側と足跡が同じ乱数を引く）。 */
export const SNOW_DOT_SEED = 313;

/** 吹き溜まりのむらのノイズの種と大きさ（焼く側は同じ値の RowNoise で引く）。 */
export const DRIFT_SEED = 311, DRIFT_FINE_SEED = 312;
export const DRIFT_X = 46, DRIFT_Y = 30, DRIFT_FINE = 9;

/** 吹き溜まりのむら（0..1）。 */
export function driftAt(x: number, y: number, seed: number): number {
  return valueNoise(x / DRIFT_X, y / DRIFT_Y, seed + DRIFT_SEED) * 0.75 + valueNoise(x / DRIFT_FINE, y / DRIFT_FINE, seed + DRIFT_FINE_SEED) * 0.25;
}

/**
 * 焦げ跡が雪を溶かす強さ（0..1）：焦げの残るうちは雪がなく、草が戻るにつれて雪がかぶる（焼く側と足跡が同じ値を使う）。
 * 浄めた集落の跡に草が戻るのを待つ所（regrow）は、焦げを描かないので雪も溶かさない（理由の見えない丸い穴にしない）。
 */
export function scorchMelt(sc: { age: number; regrow?: boolean }): number {
  return sc.regrow ? 0 : 1 - Math.min(1, sc.age / REGROW_DAYS);
}

/** 暖かい所（人の住む家・炉）：そのまわりは雪が溶けて地面が見える。 */
export type Warm = { x: number; y: number; r: number };

/** 暖かい所からの溶け方（0..1）。 */
export function warmthAt(warm: readonly Warm[], x: number, y: number): number {
  let k = 0;
  for (const w of warm) {
    const dx = x - w.x, dy = y - w.y;
    if (Math.abs(dx) > w.r || Math.abs(dy) > w.r) continue;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < w.r) k = Math.max(k, 1 - d / w.r);
  }
  return k;
}

/**
 * 建物が地面に落とす陰の形（建物の中心からの、1 単位ごとのマス。値は 0..255 で、255 がすっかり陰。縁はぼかしてある）。
 * 日の向きは世界に決まっているので、建物の形と向きごとに一度作れば変わらない（stack.ts の shadeMask）。
 */
export type ShadeMask = { key: string; x0: number; y0: number; w: number; h: number; k: Uint8Array };
/** 建物の陰：その建物の中心と、陰の形。向きと長さは昼の影に合わせ、雪の白い所と影を食い違わせない。 */
export type Shade = { x: number; y: number; m: ShadeMask };

/** 建物の陰の濃さ（0..1）。 */
export function shadeAt(shade: readonly Shade[], x: number, y: number): number {
  let k = 0;
  for (const s of shade) {
    const ix = Math.floor(x - s.x) - s.m.x0, iy = Math.floor(y - s.y) - s.m.y0;
    if (ix < 0 || iy < 0 || ix >= s.m.w || iy >= s.m.h) continue;
    k = Math.max(k, s.m.k[ix + iy * s.m.w] / 255);
  }
  return k;
}

/**
 * 雪の厚さ（0..1。0 は地面が見える）。level は雪の深さの段を 0..1 にした値、drift は吹き溜まりのむら、warm は暖かさ、shade は建物の陰。
 * 陰の中は日に溶かされないので厚く残り、暖かい家の陰の側でも雪が残る（日なたの側だけ地面が出る）。
 * 薄い所は、雪の点と地面の点がまだらに混ざって描かれる（焼く側が、この値とドットごとの乱数で選ぶ。ぼかした灰色の膜にすると、ドットの地面から浮く）。
 */
export function snowDepth(g: number, level: number, drift: number, warm: number, shade = 0): number {
  const hold = HOLD[g];
  if (!(hold > 0) || level <= 0) return 0;
  const d = level * (0.35 + 0.75 * hold) + (drift - 0.5) * 1.1 - (1 - hold) * 0.45 * (1 - shade) - warm * 1.1 * (1 - shade * SHADE_KEEP) + shade * SHADE_GAIN;
  return Math.max(0, Math.min(1, (d - 0.3) * 2.2));
}
