// 沼と森の主の絵の表。一体ずつ別のファイルに描き、ここに並べる。
import type { BossArt } from './body';
import { TOLLER } from './toller';

export const MARSH_BOSSES: Readonly<Record<string, BossArt>> = { toller: TOLLER };
