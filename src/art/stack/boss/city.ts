// 聖都の主の絵の表。一体ずつ別のファイルに描き、ここに並べる。
import type { BossArt } from './body';
import { BISHOP } from './bishop';
import { FIRSTKEEPER } from './firstkeeper';
import { NAMELESS } from './nameless';
import { RELIQUARY } from './reliquary';

export const CITY_BOSSES: Readonly<Record<string, BossArt>> = { reliquary: RELIQUARY, bishop: BISHOP, firstkeeper: FIRSTKEEPER, nameless: NAMELESS };
