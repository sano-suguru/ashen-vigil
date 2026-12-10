// 道具に共通の引数。--birth=farmer のように主人公の生まれを選ぶ（省略時は騎士）。--season=3 で始まる季節（0 春〜3 冬。省略時は世界のくじ）。
// 読み込んだ時に process.argv から取り除くので、ほかの引数の位置は変わらない。
import type { GameOpts } from '../../src/game/game';
import { START_BIRTHS, isStartBirth } from '../../src/game/birth';

const i = process.argv.findIndex((a) => a.startsWith('--birth='));
const birth = i < 0 ? undefined : process.argv.splice(i, 1)[0].slice('--birth='.length);
if (birth != null && !isStartBirth(birth)) {
  console.error(`--birth=${birth} は知らない生まれ。使えるのは ${START_BIRTHS.join('・')}`);
  process.exit(1);
}
const j = process.argv.findIndex((a) => a.startsWith('--season='));
const season = j < 0 ? undefined : process.argv.splice(j, 1)[0].slice('--season='.length);
if (season != null && !/^[0-3]$/.test(season)) {
  console.error(`--season=${season} は使えない。0（春）〜3（冬）`);
  process.exit(1);
}
/** new Game(seed, undefined, gameOpts) に渡す。 */
export const gameOpts: GameOpts = { ...(birth == null ? {} : { birth }), ...(season == null ? {} : { season: Number(season) }) };
