// 働く拍子（振り上げる途中 → 振り上げ切る → 打つ → 跳ね返り）と、道具が当たる瞬間。
// 何も読み込まない：住民の仕事（residents.ts）が読み込んだ時に、motion.ts → brawl.ts → undead.ts → residents.ts の輪の途中で
// まだ値がない、ということが起きないように（motion.ts は姿を決めるために戦いの側を読み込む）。

/** 働く拍子ひとつの長さ（r.anim の単位。木を切る・石を割る時は r.anim が 1 秒に 3 進むので、0.8 秒に一振り）。 */
export const BEAT = 2.4;
/** 木を切る・石を割る間に r.anim が 1 秒に進む量（住民と、木を伐る主人公で同じ）。 */
export const WORK_RATE = 3;
/** 主人公の手作業ごとの拍子の速さ（作業の秒数に掛けて、働く姿の拍子 BEAT の単位にする。住民の同じ仕事の r.anim と同じ速さ）。 */
export const CHANNEL_RATE: Record<string, number> = {
  chop: WORK_RATE, mine: WORK_RATE, salvage: WORK_RATE, build: WORK_RATE, forge: WORK_RATE, herb: WORK_RATE, altar: WORK_RATE,
  tend: 2.5, harvest: 2.5, butcher: 2, tendwound: 2,
};
/** 拍子の中で打つ所（0〜1）。ここで「打つ」のフレームに入り、音と木屑が出る。 */
const HIT_AT = 0.55;

/** 働く姿のフレーム（0 振り上げる途中・1 振り上げ切る・2 打つ・3 跳ね返り）。溜めを長く、打つのは一瞬。 */
export function workFrame(anim: number): number {
  const p = (((anim / BEAT) % 1) + 1) % 1;
  return p < 0.25 ? 0 : p < HIT_AT ? 1 : p < 0.68 ? 2 : 3;
}

/** prev から now へ進む間に、打つ瞬間を越えたか。 */
export function beatHit(prev: number, now: number): boolean {
  return Math.floor(prev / BEAT - HIT_AT) !== Math.floor(now / BEAT - HIT_AT);
}
