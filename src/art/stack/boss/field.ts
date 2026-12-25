// 農地と古戦場の主の絵の表。一体ずつ別のファイルに描き、ここに並べる。
// 「id:1」は、形態が一つ進んで得物や体が変わった後の姿（render/look.ts が選ぶ）。
import type { BossArt } from './body';
import { HEADSMAN } from './headsman';
import { RIDER } from './rider';
import { SWORDHEAP } from './swordheap';
import { ROPEWIFE } from './ropewife';
import { SWORDCHILD } from './swordchild';
import { PIERMAN } from './pierman';
import { TURNKEY } from './turnkey';
import { WARDEN, WARDEN_BARE } from './warden';

export const FIELD_BOSSES: Readonly<Record<string, BossArt>> = { headsman: HEADSMAN, warden: WARDEN, 'warden:1': WARDEN_BARE, swordheap: SWORDHEAP, rider: RIDER, turnkey: TURNKEY, ropewife: ROPEWIFE, swordchild: SWORDCHILD, pierman: PIERMAN };
