// 農地と古戦場の主の絵の表。一体ずつ別のファイルに描き、ここに並べる。
import type { BossArt } from './body';
import { HEADSMAN } from './headsman';

export const FIELD_BOSSES: Readonly<Record<string, BossArt>> = { headsman: HEADSMAN };
