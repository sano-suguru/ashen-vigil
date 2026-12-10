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

/**
 * 世界の暦。季節ごとの日数（春・夏・秋・冬。世界の性格「長い冬」では冬が長い。設計書 §17・§33 の 35）と、
 * 世界の一日目の紀年（大崩れから何年か。始まる前の歴史の「◯年前」。§27）と、一日目がどの季節の一日目か。
 * 世界ごとに違うので Game が持つ（g.cal）。モジュールに置くと、同時にある別のシードのゲームと食い違う。
 */
export interface WorldCalendar {
  readonly plan: readonly number[];
  readonly yearLen: number;
  readonly eraBase: number;
  /** 一日目が、年の初め（春の一日目）から何日目か（0 始まり）。一日目の季節の一日目に当たる。 */
  readonly offset: number;
}

/** `startSeason` は一日目の季節（0＝春〜3＝冬）。一日目はその季節の一日目。 */
export function makeCalendar(plan: readonly number[], eraBase: number, startSeason = 0): WorldCalendar {
  const p = plan.slice(0, 4);
  let offset = 0;
  for (let s = 0; s < startSeason; s++) offset += p[s];
  return { plan: p, yearLen: p.reduce((x, y) => x + y, 0), eraBase, offset };
}

/** 日（1 始まり）が、年の中の何日目か（0 始まり）と季節。 */
function locate(cal: WorldCalendar, day: number): { season: number; inSeason: number } {
  let d = (((day - 1 + cal.offset) % cal.yearLen) + cal.yearLen) % cal.yearLen;
  for (let s = 0; s < 4; s++) {
    if (d < cal.plan[s]) return { season: s, inSeason: d };
    d -= cal.plan[s];
  }
  return { season: 3, inSeason: 0 };
}

export function seasonOf(cal: WorldCalendar, day: number): number {
  return locate(cal, day).season;
}

/** その日が季節の始まりか。 */
export function seasonStart(cal: WorldCalendar, day: number): boolean {
  return locate(cal, day).inSeason === 0;
}
export function seasonName(cal: WorldCalendar, day: number): string {
  return SEASON_NAMES[seasonOf(cal, day)];
}
/** その日が、季節の何日目か（0 始まり）。 */
export function seasonDay(cal: WorldCalendar, day: number): number {
  return locate(cal, day).inSeason;
}
/** その日の季節の日数（長い冬の世界では冬だけ長い）。 */
export function seasonDays(cal: WorldCalendar, day: number): number {
  return cal.plan[seasonOf(cal, day)];
}

/** その日が季節の最後の日か（その夜が、季節の終わりの夜）。 */
export function seasonEnd(cal: WorldCalendar, day: number): boolean {
  const l = locate(cal, day);
  return l.inSeason === cal.plan[l.season] - 1;
}

/** その日が年の始まり（春の一日目）か。年はここで変わり、人は一つ年を取る。 */
export function yearStart(cal: WorldCalendar, day: number): boolean {
  const l = locate(cal, day);
  return l.season === 0 && l.inSeason === 0;
}

/** 世界の一日目から、年が何度変わったか（年は春に変わる）。一日目の年より前は負。 */
export function yearsSinceStart(cal: WorldCalendar, day: number): number {
  return Math.floor((day - 1 + cal.offset) / cal.yearLen);
}

/** その日の紀年（大崩れから何年か。満で数え、疫病が始まった年が 0）。§27。 */
export function eraOf(cal: WorldCalendar, day: number): number {
  return cal.eraBase + yearsSinceStart(cal, day);
}

/** 紀年を言葉に（「大崩れから14年」「大崩れの年」「大崩れの5年前」）。num で数字の書き方を変える（文の中は漢数字）。 */
export function eraText(era: number, num: (n: number) => string = String): string {
  if (era > 0) return `大崩れから${num(era)}年`;
  if (era === 0) return '大崩れの年';
  return `大崩れの${num(-era)}年前`;
}

/** 紀年と季節（「大崩れから14年・春」）。 */
export function calendarText(cal: WorldCalendar, day: number): string {
  return `${eraText(eraOf(cal, day))}・${seasonName(cal, day)}`;
}
export function dayLen(cal: WorldCalendar, day: number): number {
  return DAY_LEN[seasonOf(cal, day)];
}
export function nightLen(cal: WorldCalendar, day: number): number {
  return NIGHT_LEN[seasonOf(cal, day)];
}
/**
 * 傷の癒える速さ（腹が満ちている時。最大体力に対する割合／秒。設計書 §39）。
 * 外は遅く、家の中の昼は外の倍ほど、家で籠もる夜は一晩（季節で長さが違う）でおよそ 3 割。
 */
export const MEND = { out: 0.00012, inDay: 0.00025, night: 0.3 };
export function mendRate(cal: WorldCalendar, day: number, night: boolean, inside: boolean): number {
  if (!inside) return MEND.out;
  return night ? MEND.night / nightLen(cal, day) : MEND.inDay;
}
export function isNight(cal: WorldCalendar, c: Clock): boolean {
  return c.t >= dayLen(cal, c.day);
}
/** 夜の残り秒（昼なら 0）。 */
export function nightLeft(cal: WorldCalendar, c: Clock): number {
  return isNight(cal, c) ? dayLen(cal, c.day) + nightLen(cal, c.day) - c.t : 0;
}

/** 闇の濃さ 0..1。夕暮れ 40 秒と夜明け前 30 秒で移り変わる。 */
export function darkness(cal: WorldCalendar, c: Clock): number {
  const dl = dayLen(cal, c.day), nl = nightLen(cal, c.day);
  if (c.t < 25) return clamp(1 - c.t / 25, 0, 1) * 0.6;
  if (c.t < dl - 40) return 0;
  if (c.t < dl) return ((c.t - (dl - 40)) / 40) * 0.75;
  const nt = c.t - dl;
  if (nt < 20) return 0.75 + 0.25 * (nt / 20);
  if (nt > nl - 30) return 0.6 + 0.4 * clamp((nl - nt) / 30, 0, 1);
  return 1;
}

/** 夕方（休んで進める先）。 */
export function duskTime(cal: WorldCalendar, day: number): number {
  return dayLen(cal, day) - 40;
}

/** 昼と夜の中のどこにいるか（0..1。昼は夜明けから日没まで、夜は日没から夜明けまで）。画面上部の日の弧に使う（§33 の 28。数字の時刻は出さない）。 */
export function dayArc(cal: WorldCalendar, c: Clock): { night: boolean; at: number } {
  const dl = dayLen(cal, c.day), nl = nightLen(cal, c.day);
  if (c.t < dl) return { night: false, at: clamp(c.t / dl, 0, 1) };
  return { night: true, at: clamp((c.t - dl) / nl, 0, 1) };
}

export function phaseName(cal: WorldCalendar, c: Clock): string {
  const dl = dayLen(cal, c.day);
  if (c.t < 30) return '夜明け';
  if (c.t < dl * 0.45) return '朝';
  if (c.t < dl - 60) return '昼';
  if (c.t < dl) return '夕暮れ';
  return '夜';
}

/** 季節の中で何日目か（1 始まり）。 */
export function dayOf(cal: WorldCalendar, day: number): number {
  return locate(cal, day).inSeason + 1;
}
