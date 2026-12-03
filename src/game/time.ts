import { DAY_LEN, NIGHT_LEN, DAYS_PER_SEASON, SEASON_NAMES } from './constants';
import { clamp } from '../core/math';

/** 一年のふつうの日数。一年は春夏秋冬の四季（設計書 §33 の 3）。日数で決める待ち時間（申し出の間隔など）は、長い冬の世界でもこれで数える。 */
export const AGE_DAYS = DAYS_PER_SEASON * 4;

export interface Clock {
  /** 1 から始まる日数。 */
  day: number;
  /** 夜明けからの経過秒。 */
  t: number;
}

/** 季節ごとの日数（春・夏・秋・冬）。世界の性格「長い冬」では冬が長い（設計書 §17・§33 の 35）。 */
let plan = [DAYS_PER_SEASON, DAYS_PER_SEASON, DAYS_PER_SEASON, DAYS_PER_SEASON];
let yearLen = DAYS_PER_SEASON * 4;

export function setSeasonPlan(days: number[]): void {
  plan = days.slice(0, 4);
  yearLen = plan.reduce((a, b) => a + b, 0);
}

/** 世界の一日目の紀年（大崩れから何年か。始まる前の歴史の「◯年前」）。§27。世界の一日目は春の一日目。 */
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
/** その日の季節の日数（長い冬の世界では冬だけ長い）。 */
export function seasonDays(day: number): number {
  return plan[seasonOf(day)];
}

/** その日が季節の最後の日か（その夜が、季節の終わりの夜）。 */
export function seasonEnd(day: number): boolean {
  const l = locate(day);
  return l.inSeason === plan[l.season] - 1;
}

/** その日が年の始まり（春の一日目）か。年はここで変わり、人は一つ年を取る。 */
export function yearStart(day: number): boolean {
  const l = locate(day);
  return l.season === 0 && l.inSeason === 0;
}

/** 世界の一日目から、年が何度変わったか（一年＝四季）。一日目より前は負。 */
export function yearsSinceStart(day: number): number {
  return Math.floor((day - 1) / yearLen);
}

/** その日の紀年（大崩れから何年か。満で数え、疫病が始まった年が 0）。§27。 */
export function eraOf(day: number): number {
  return eraBase + yearsSinceStart(day);
}

/** 紀年を言葉に（「大崩れから14年」「大崩れの年」「大崩れの5年前」）。num で数字の書き方を変える（文の中は漢数字）。 */
export function eraText(era: number, num: (n: number) => string = String): string {
  if (era > 0) return `大崩れから${num(era)}年`;
  if (era === 0) return '大崩れの年';
  return `大崩れの${num(-era)}年前`;
}

/** 紀年と季節（「大崩れから14年・春」）。 */
export function calendarText(day: number): string {
  return `${eraText(eraOf(day))}・${seasonName(day)}`;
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

/**
 * 季節の終わりの大群の日の午後の沈み（0..1。§33 の 29）。昼の 6 割から夕暮れの始まりにかけて強まる。
 * 篝火を早く灯し、空の色を沈ませるのに使う（描画が読む）。
 */
export function hordeGloom(c: Clock): number {
  if (!seasonEnd(c.day)) return 0;
  const dl = dayLen(c.day), from = dl * 0.6, to = dl - 40;
  if (c.t >= dl + nightLen(c.day) || c.t < from) return 0;
  return clamp((c.t - from) / (to - from), 0, 1);
}

/** 夕方（休んで進める先）。 */
export function duskTime(day: number): number {
  return dayLen(day) - 40;
}

/** 昼と夜の中のどこにいるか（0..1。昼は夜明けから日没まで、夜は日没から夜明けまで）。画面上部の日の弧に使う（§33 の 28。数字の時刻は出さない）。 */
export function dayArc(c: Clock): { night: boolean; at: number } {
  const dl = dayLen(c.day), nl = nightLen(c.day);
  if (c.t < dl) return { night: false, at: clamp(c.t / dl, 0, 1) };
  return { night: true, at: clamp((c.t - dl) / nl, 0, 1) };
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
