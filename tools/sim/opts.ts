// 道具に共通の引数。--birth=farmer のように主人公の生まれを選ぶ（省略時は騎士）。
// 読み込んだ時に process.argv から取り除くので、ほかの引数の位置は変わらない。
import type { GameOpts } from '../../src/game/game';

const i = process.argv.findIndex((a) => a.startsWith('--birth='));
/** new Game(seed, undefined, gameOpts) に渡す。 */
export const gameOpts: GameOpts = i < 0 ? {} : { birth: process.argv.splice(i, 1)[0].slice('--birth='.length) as GameOpts['birth'] };
