// 沼と森の主の絵の表。一体ずつ別のファイルに描き、ここに並べる。
import type { BossArt } from './body';
import { TOLLER } from './toller';
import { PLAGUE } from './plague';
import { ROOT } from './root';
import { LAMPKEEPER } from './lampkeeper';
import { UNDERSONG } from './undersong';
import { FERRYMAN } from './ferryman';
import { BROODMOTHER } from './broodmother';
import { WICKMAN } from './wickman';

export const MARSH_BOSSES: Readonly<Record<string, BossArt>> = { toller: TOLLER, plague: PLAGUE, root: ROOT, lampkeeper: LAMPKEEPER, undersong: UNDERSONG, ferryman: FERRYMAN, broodmother: BROODMOTHER, wickman: WICKMAN };
