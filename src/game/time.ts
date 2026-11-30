import { DAY_LEN, NIGHT_LEN, DAYS_PER_SEASON, SEASON_NAMES, YEAR_NAMES } from './constants';
import { clamp } from '../core/math';

/** 一年のふつうの日数。一年はひとつの季節（§27）。日数で決める待ち時間（申し出の間隔など）は、長い冬の世界でもこれで数える。 */
export const AGE_DAYS = DAYS_PER_SEASON;

export { YEAR_NAMES };

export interface Clock {
  /** 1 から始まる日数。 */
  day: number;
  /** 夜明けからの経過秒。 */
  t: number;
}

/** 季節ごとの日数（春・夏・秋・冬）。世界の性格「長い冬」では冬が 3 日（設計書 §17）。 */
let plan = [DAYS_PER_SEASON, DAYS_PER_SEASON, DAYS_PER_SEASON, DAYS_PER_SEASON];
let yearLen = DAYS_PER_SEASON * 4;

export function setSeasonPlan(days: number[]): void {
  plan = days.slice(0, 4);
  yearLen = plan.reduce((a, b) => a + b, 0);
}

/** 世界の一日目の紀年（大崩れから何年か。始まる前の歴史の「◯年前」）。§27。 */
let eraBase = 0;

export function setEraBase(yearsAgo: number): void {
  eraBase = yearsAgo;
}

/** 日（1 始まり）が、年の中の何日目か（0 始まり）と季節。 */
function locate(day: number): { season: number; inSeason: number } {
  let d = (((day - 1) % yearLen) + yearLen) % yearLen;
  for (let s = 0; s < 4; s++) {
    if (d < plan[s]) return { season: s, inSeason: d };
    d -= plan[s];
  }
  return { season: 3, inSeason: 0 };
}

export function seasonOf(day: number): number {
  return locate(day).season;
}

/** その日が季節の始まりか。 */
export function seasonStart(day: number): boolean {
  return locate(day).inSeason === 0;
}
export function seasonName(day: number): string {
  return SEASON_NAMES[seasonOf(day)];
}
/** 世界の一日目から、年が何度変わったか（一年＝一季節。§27）。一日目より前は負。 */
export function yearsSinceStart(day: number): number {
  return Math.floor((day - 1) / yearLen) * 4 + locate(day).season;
}

/** その日の紀年（大崩れから何年か。満で数え、疫病が始まった年が 0）。§27。 */
export function eraOf(day: number): number {
  return eraBase + yearsSinceStart(day);
}

/** 紀年の年の名前（「灼けの年」）。世界の一日目が芽吹きの年になるよう巡る。 */
export function eraYearName(era: number): string {
  return `${YEAR_NAMES[(((era - eraBase) % 4) + 4) % 4]}の年`;
}

/** その日の年の名前（「灼けの年」）。 */
export function yearName(day: number): string {
  return `${YEAR_NAMES[seasonOf(day)]}の年`;
}

/** 紀年を言葉に（「大崩れから14年」「大崩れの年」「大崩れの5年前」）。num で数字の書き方を変える（文の中は漢数字）。 */
export function eraText(era: number, num: (n: number) => string = String): string {
  if (era > 0) return `大崩れから${num(era)}年`;
  if (era === 0) return '大崩れの年';
  return `大崩れの${num(-era)}年前`;
}

/** 紀年と年の名前（「大崩れから14年・灼けの年」）。 */
export function calendarText(day: number): string {
  return `${eraText(eraOf(day))}・${yearName(day)}`;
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
  return locate(day).inSeason + 1;
}
