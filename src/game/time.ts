import { DAY_LEN, NIGHT_LEN, DAYS_PER_SEASON, SEASON_NAMES } from './constants';
import { clamp } from '../core/math';

export interface Clock {
  /** 1 から始まる日数。 */
  day: number;
  /** 夜明けからの経過秒。 */
  t: number;
}

export function seasonOf(day: number): number {
  return Math.floor((day - 1) / DAYS_PER_SEASON) % 4;
}
export function seasonName(day: number): string {
  return SEASON_NAMES[seasonOf(day)];
}
export function yearOf(day: number): number {
  return Math.floor((day - 1) / (DAYS_PER_SEASON * 4)) + 1;
}
export function dayLen(day: number): number {
  return DAY_LEN[seasonOf(day)];
}
export function nightLen(day: number): number {
  return NIGHT_LEN[seasonOf(day)];
}
export function isNight(c: Clock): boolean {
  return c.t >= dayLen(c.day);
}
/** 夜の残り秒（昼なら 0）。 */
export function nightLeft(c: Clock): number {
  return isNight(c) ? dayLen(c.day) + nightLen(c.day) - c.t : 0;
}

/** 闇の濃さ 0..1。夕暮れ 40 秒と夜明け前 30 秒で移り変わる。 */
export function darkness(c: Clock): number {
  const dl = dayLen(c.day), nl = nightLen(c.day);
  if (c.t < 25) return clamp(1 - c.t / 25, 0, 1) * 0.6;
  if (c.t < dl - 40) return 0;
  if (c.t < dl) return ((c.t - (dl - 40)) / 40) * 0.75;
  const nt = c.t - dl;
  if (nt < 20) return 0.75 + 0.25 * (nt / 20);
  if (nt > nl - 30) return 0.6 + 0.4 * clamp((nl - nt) / 30, 0, 1);
  return 1;
}

/** 夕方（休んで進める先）。 */
export function duskTime(day: number): number {
  return dayLen(day) - 40;
}

/** 表示用の時刻。夜明け=6:00、日没=18:00 として昼と夜をそれぞれ伸縮する。 */
export function clockText(c: Clock): string {
  const dl = dayLen(c.day), nl = nightLen(c.day);
  let hours: number;
  if (c.t < dl) hours = 6 + (c.t / dl) * 12;
  else hours = 18 + ((c.t - dl) / nl) * 12;
  hours %= 24;
  const h = Math.floor(hours), m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function phaseName(c: Clock): string {
  const dl = dayLen(c.day);
  if (c.t < 30) return '夜明け';
  if (c.t < dl * 0.45) return '朝';
  if (c.t < dl - 60) return '昼';
  if (c.t < dl) return '夕暮れ';
  return '夜';
}

/** 季節の中で何日目か（1 始まり）。 */
export function dayOf(day: number): number {
  return ((day - 1) % DAYS_PER_SEASON) + 1;
}
