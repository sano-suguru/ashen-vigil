// 高地と灰の荒野の主の絵の表。一体ずつ別のファイルに描き、ここに並べる。
import type { BossArt } from './body';
import { VALLEY_KING } from './bones';
import { FALLEN_STAR } from './fallenstar';
import { FOREMAN } from './foreman';
import { HEARTWARD } from './heartward';
import { MANOR_LORD } from './manor';
import { NURSE } from './nurse';
import { QUARRY_WORM } from './quarry';
import { STARGAZER } from './stargazer';

export const HIGH_BOSSES: Readonly<Record<string, BossArt>> = { quarry: QUARRY_WORM, bones: VALLEY_KING, stargazer: STARGAZER, manor: MANOR_LORD, foreman: FOREMAN, fallenstar: FALLEN_STAR, nurse: NURSE, heartward: HEARTWARD };
