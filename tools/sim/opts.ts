// 道具に共通の引数。--birth=farmer のように主人公の生まれを選ぶ（省略時は騎士）。
// 読み込んだ時に process.argv から取り除くので、ほかの引数の位置は変わらない。
import type { GameOpts } from '../../src/game/game';
import { BIRTHS } from '../../src/game/birth';

const i = process.argv.findIndex((a) => a.startsWith('--birth='));
const birth = i < 0 ? undefined : process.argv.splice(i, 1)[0].slice('--birth='.length);
const known = [...Object.keys(BIRTHS), 'knight', 'lottery'];
if (birth != null && !known.includes(birth)) {
  console.error(`--birth=${birth} は知らない生まれ。使えるのは ${known.join('・')}`);
  process.exit(1);
}
/** new Game(seed, undefined, gameOpts) に渡す。 */
export const gameOpts: GameOpts = birth == null ? {} : { birth: birth as GameOpts['birth'] };
