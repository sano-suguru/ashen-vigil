// 季節の終わりの大群を、画面の文字ではなく世界の中から伝える（設計書 §33 の 29）。
// 前の日と当日は住民が話し、当日の午後は世界の様子（門の篝火・早鐘・子どもを家に入れる・沈む夕空）で伝える。
import type { Game } from './game';
import { dayLen, seasonEnd } from './time';

/** 当日の午後、日暮れの何秒前から支度が始まるか。 */
export const HORDE_WARN = 150;

/** 今日が季節の終わりの日か（今夜、大群が来る）。 */
export function hordeDay(g: Game): boolean {
  return seasonEnd(g.cal, g.clock.day);
}

/** 大群の日の午後から夜明けまで（支度と篝火の時間）。 */
export function hordeEvening(g: Game): boolean {
  return hordeDay(g) && (g.night || g.clock.t >= dayLen(g.cal, g.clock.day) - HORDE_WARN);
}

/** 住民の言葉：前の日と当日（ふつうの言葉で。決まった呼び名は作らない）。 */
export const HORDE_LINES = {
  eve: ['明日の晩は、また奴らが群れて来る。', '季節の変わり目が近い。薪を割っておかないと。', '明日の夜に備えて、柵の破れを見ておいてくれ。', '変わり目の晩は、死者がざわめくんだ。'],
  day: ['今夜は来るぞ。火を絶やすな。', '日が沈む前に、子どもを家に入れろ。', '季節の終わりの晩だ。墓所の方がざわめいている。', '柵の破れはないか。今夜は群れで来る。'],
};

/** 今言うべき大群の言葉（なければ空）。 */
export function hordeLines(g: Game): string[] {
  if (g.night) return [];
  if (hordeDay(g)) return HORDE_LINES.day;
  if (seasonEnd(g.cal, g.clock.day + 1)) return HORDE_LINES.eve;
  return [];
}

/** 大群の夜に足す篝火の場所：住民のいる集落の、門の内側（門を塞がないよう少し脇に）。 */
export function hordeFires(g: Game): { x: number; y: number; sid: number }[] {
  const out: { x: number; y: number; sid: number }[] = [];
  for (const s of g.settlements) {
    if (s.fallen || !g.rOf(s).length) continue;
    for (const gt of s.gates) {
      const ix = -Math.cos(gt.angle), iy = -Math.sin(gt.angle);
      // 門から内へ 44、横へ 26 ずらす。
      out.push({ x: gt.x + ix * 44 - iy * 26, y: gt.y + iy * 44 + ix * 26, sid: s.id });
    }
  }
  return out;
}
