// 働く拍子（振り上げる途中 → 振り上げ切る → 打つ → 跳ね返り）と、道具が当たる瞬間。祈りの一巡りと、癒しの音が鳴る瞬間。住民の攻撃の溜めの秒。
// 何も import しない：住民の仕事（residents.ts）が import した時に、motion.ts → brawl.ts → undead.ts → residents.ts の循環 import の途中で
// まだ値がない状態にならないように（motion.ts は姿を決めるために戦いの側を import する）。

/** 働く拍子ひとつの長さ（r.anim の単位。木を切る・石を割る時は r.anim が 1 秒に 3 進むので、0.8 秒に一振り）。 */
export const BEAT = 2.4;
/** 木を切る・石を割る間に r.anim が 1 秒に進む量（住民と、木を伐る主人公で同じ）。 */
export const WORK_RATE = 3;
/** 主人公の手作業ごとの拍子の速さ（作業の秒数に掛けて、働く姿の拍子 BEAT の単位にする。住民の同じ仕事の r.anim と同じ速さ）。 */
export const CHANNEL_RATE: Record<string, number> = {
  chop: WORK_RATE, mine: WORK_RATE, salvage: WORK_RATE, clear: WORK_RATE, build: WORK_RATE, forge: WORK_RATE, herb: WORK_RATE, pyre: WORK_RATE,
  tend: 2.5, harvest: 2.5, butcher: 2, tendwound: 2,
};
/** 拍子の中で打つ所（0〜1）。ここで「打つ」のフレームに入り、音と木屑が出る。 */
const HIT_AT = 0.55;

/** 働く姿のフレーム（0 振り上げる途中・1 振り上げ切る・2 打つ・3 跳ね返り）。溜めを長く、打つのは一瞬。 */
export function workFrame(anim: number): number {
  const p = (((anim / BEAT) % 1) + 1) % 1;
  return p < 0.25 ? 0 : p < HIT_AT ? 1 : p < 0.68 ? 2 : 3;
}

/**
 * prev から now へ進む間に道具が当たったら、前に当たってから（一振り目は振り始めてから）の拍子の長さを、当たらなければ 0 を返す。
 * 一振りごとに進む仕事は、この分だけ進める（短く手を止めても、当たっていない振りの分は進まず、一振り目の分も多く数えない）。
 */
export function struckSpan(prev: number, now: number): number {
  if (!beatHit(prev, now)) return 0;
  // 越えた打つ瞬間が幾つあっても（大きく時を進めた時）、前に当たった所から最後に当たった所までの長さを数える。
  const last = (Math.floor(now / BEAT - HIT_AT) + HIT_AT) * BEAT, before = (Math.floor(prev / BEAT - HIT_AT) + HIT_AT) * BEAT;
  return last - Math.max(0, before);
}

/** prev から now へ進む間に、打つ瞬間を越えたか。 */
export function beatHit(prev: number, now: number): boolean {
  return Math.floor(prev / BEAT - HIT_AT) !== Math.floor(now / BEAT - HIT_AT);
}

/** 祈る姿の一巡りの秒数（motion.ts の prayFrame・priestFrame）。 */
export const PRAY_CYCLE = 4;

/** 司祭の祈りの一巡りのうち、癒しの音が鳴る所（両手を天へ掲げている間。priestFrame）。 */
const PRIEST_CHIME = 0.3;

/**
 * 祈りの間に、prev から now の秒へ進む間に癒しの音を鳴らすか。司祭は祈りの一巡りごとに、両手を天へ掲げた時に鳴らす（手を合わせた姿で鳴らさない）。
 * ほかの者は、手を合わせたまま 2 秒ごとに静かに鳴らす。
 */
export function prayChime(prev: number, now: number, priest: boolean): boolean {
  if (priest) return Math.floor((prev - PRIEST_CHIME) / PRAY_CYCLE) !== Math.floor((now - PRIEST_CHIME) / PRAY_CYCLE);
  return Math.floor(prev / 2) !== Math.floor(now / 2);
}

/** 地面での一突き・一振り：溜めの秒数と、当たるまでの秒数（residents.ts の夜番・見張りの攻撃。振りの長さに対する割合）。 */
export const MELEE_WIND = 0.3, MELEE_HIT = 0.45;
/** 弓を引き絞る秒数・石を持ち上げる秒数（residents.ts の shoot と、主人公の射る・落とす。body.ts）。 */
export const BOW_DRAW = 0.6, DROP_WIND = 0.5;
