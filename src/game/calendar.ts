// 暦（設計書 §27）。一年はひとつの季節で、芽吹き・灼け・実り・凍ての四つの年が巡る。紀年は「大崩れから◯年」。
//   - 年の名前：その年に起きたいちばん大きな出来事で、年に名前を付ける（「灰原村が落ちた年」）。終わった年だけ。
//   - 集落の数え方：画面上部の紀年とは別に、集落ごとに「開かれて◯年」を文の中で言う。
// 日と季節の計算そのものは time.ts。ここは Game（出来事・歴史・集落）を見て言葉を作る。
import type { Game } from './game';
import type { Resident, Settlement } from './types';
import { eraOf, eraText, eraYearName } from './time';
import { kanjiNum } from '../world/history';

/** その年の出来事の名前（「灰原村が落ちた」）。まだ終わっていない年と、何も起きなかった年は undefined。 */
export function yearTitle(g: Game, era: number): string | undefined {
  if (era >= eraOf(g.clock.day)) return undefined;
  let best: { rank: number; day: number; text: string } | undefined;
  for (const m of g.yearMarks) {
    if (eraOf(m.day) !== era) continue;
    if (!best || m.rank < best.rank || (m.rank === best.rank && m.day < best.day)) best = m;
  }
  if (best) return best.text;
  // 始まる前の歴史の年：その年に落ちた町（落ちた順の早い物）。歴史の「大崩れの◯年目」は満の紀年の一つ後。
  if (era < eraOf(1)) {
    const t = g.world.history.towns.filter((o) => o.year - 1 === era).sort((a, b) => a.order - b.order)[0];
    if (t) return `${t.name}が落ちた`;
  }
  return undefined;
}

/** 紀年・年の名前・出来事の名前（「大崩れから二年、凍ての年――灰原村が落ちた年」）。num は数字の書き方。 */
export function yearLabel(g: Game, era: number, num: (n: number) => string = String, sep = '・'): string {
  const title = yearTitle(g, era);
  return `${eraText(era, num)}${sep}${eraYearName(era)}${title ? `――${title}年` : ''}`;
}

/** その人の生まれた年の紀年。年を取るのは年が変わる時だけなので、いまの年齢から逆に数える（縛られた騎士は年を取らないので、生まれた日から）。 */
export function bornEra(g: Game, r: Resident): number {
  if (r.sworn || r.bornDay == null) return eraOf(r.bornDay ?? g.clock.day);
  return eraOf(g.clock.day) - Math.floor(r.age);
}

/** 落ちた集落の跡に住み直した集落か（同じ名と場所の、前に落ちた集落がある）。 */
function resettled(g: Game, s: Settlement): boolean {
  return g.settlements.some((o) => o.id < s.id && o.fallen && o.name === s.name && o.x === s.x && o.y === s.y);
}

/** 集落の数え方（「開かれて五年」「住み直されて二年」「今年開かれた」）。落ちた集落は「開かれて五年で落ちた」。
 *  asAlive：落ちたことをまだ知らない時（手帳の「最後に見た時の様子」）は、生きている集落として数える。 */
export function settlementAge(g: Game, s: Settlement, asAlive = false): string {
  const verb = resettled(g, s) ? '住み直され' : '開かれ';
  const from = eraOf(s.foundedDay);
  if (s.fallen && !asAlive) {
    const n = eraOf(s.fallenDay ?? g.clock.day) - from;
    return n > 0 ? `${verb}て${kanjiNum(n)}年で落ちた` : `${verb}たその年に落ちた`;
  }
  const n = eraOf(g.clock.day) - from;
  return n > 0 ? `${verb}て${kanjiNum(n)}年` : `今年${verb}た`;
}
