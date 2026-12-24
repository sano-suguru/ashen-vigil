// 天気・光・空気の色。見た目だけに使い、規則は読まない。
import type { Weather } from './clouds';
import { ANGLE_STEPS, SQ, angleIndex } from './stack';
import { SUN_DIR, SUN_ELEV, SUN_TUNE } from './sun';

export const FOG: Record<Weather, number> = { clear: 0.8, cloudy: 1.0, rain: 1.25, storm: 1.3, snow: 1.15, fog: 2.0 };
export const MOON: Partial<Record<Weather, number>> = { clear: 1, cloudy: 0.5, fog: 0.35, rain: 0.15, snow: 0.3 };
export const SUN: Record<Weather, number> = { clear: 1, cloudy: 0.5, fog: 0.3, snow: 0.4, rain: 0.2, storm: 0.2 };
export const SHEEN: Record<Weather, number> = { clear: 1, cloudy: 0.4, fog: 0.3, snow: 0.5, rain: 0.2, storm: 0.1 };
const DIM: Partial<Record<Weather, number>> = { cloudy: 0.12, rain: 0.2, storm: 0.3 };

/** その日の天気（シードと日と土地で決まる）。 */
export function weatherOf(seed: number, day: number, snow: boolean, horde: boolean): Weather {
  let h = Math.imul(seed ^ (day * 7919), 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2d); h ^= h >>> 13;
  const r = (h >>> 0) / 4294967296;
  if (day === 1) return 'clear';
  if (snow) return r < 0.45 ? 'snow' : r < 0.75 ? 'cloudy' : 'clear';
  if (horde) return r < 0.6 ? 'clear' : 'cloudy';
  return r < 0.42 ? 'clear' : r < 0.66 ? 'cloudy' : r < 0.84 ? 'rain' : r < 0.96 ? 'fog' : 'storm';
}

export type RGB = [number, number, number];
export const mixRgb = (a: readonly number[], b: readonly number[], t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** 灯りのない所の明るさ。夜は深く暗く、青い（設計書「見た目と音」）。 */
export function ambient(dk: number, w: Weather, forest: number, snow: boolean): RGB {
  const day: RGB = snow ? [1.12, 1.15, 1.2] : [1.3, 1.27, 1.2], dusk: RGB = [1.02, 0.7, 0.52], night: RGB = [0.17, 0.2, 0.33];
  let c = dk < 0.45 ? mixRgb(day, dusk, dk / 0.45) : mixRgb(dusk, night, Math.min(1, (dk - 0.45) / 0.55));
  if (forest > 0) c = mixRgb(c, [c[0] * 0.62, c[1] * 0.65, c[2] * 0.69], forest * (1 - dk));
  if (w === 'cloudy') c = mixRgb(c, [0, 0, 0], 0.1); else if (w === 'rain') c = mixRgb(c, [0.62, 0.66, 0.72], 0.3 * (1 - dk)); else if (w === 'storm') c = mixRgb(c, [0.5, 0.54, 0.62], 0.4 * (1 - dk)); else if (w === 'fog') c = mixRgb(c, [0.78, 0.8, 0.8], 0.3 * (1 - dk));
  const dim = 1 - (DIM[w] ?? 0) * 0.3;
  return [c[0] * dim, c[1] * dim, c[2] * dim];
}

export interface SunState { k: number; screen: RGB; idx: number; unit: [number, number]; nearA: number; farA: number }
export function sunState(angle: number, dk: number, w: Weather, forest: number): SunState {
  const wk = SUN[w], k = Math.max(0, 1 - dk * 1.6) * wk * (1 - forest * 0.6), c = Math.cos(angle), s = Math.sin(angle), ce = Math.cos(SUN_ELEV), se = Math.sin(SUN_ELEV);
  const sx = SUN_DIR[0] * c - SUN_DIR[1] * s, sy = SUN_DIR[0] * s + SUN_DIR[1] * c, idx = angleIndex(angle), ws = SUN_TUNE.cloudSoft * Math.min(1, (1 - wk) / 0.8);
  const qa = (idx / ANGLE_STEPS) * Math.PI * 2, qc = Math.cos(qa), qs = Math.sin(qa), qx = SUN_DIR[0] * qc - SUN_DIR[1] * qs, qy = SUN_DIR[0] * qs + SUN_DIR[1] * qc, len = SUN_TUNE.len / Math.tan(SUN_ELEV);
  return { k, screen: [sx * ce, sy * ce, se], idx, unit: [-qx * len, -qy * len * SQ], nearA: 1 - ws, farA: 1 - Math.max(ws, SUN_TUNE.farSoft) };
}
