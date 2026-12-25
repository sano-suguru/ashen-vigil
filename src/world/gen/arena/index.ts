// 主の間の作り：柱・足場・折れる物など、その主との戦いに使う地形。主の id ごとに一つ。
// 奥の階（sites/byway.ts）は主の間（z）で自動に呼び、地上の場所（sites/*.ts）は自分の build から呼ぶ。
import type { Build } from '../site';
import { FIELD_ARENAS } from './field';
import { MARSH_ARENAS } from './marsh';
import { HIGH_ARENAS } from './high';
import { CITY_ARENAS } from './city';

/** a は入口から奥へ向かう向き。広さは b.stage(id).r。 */
export type Arena = (b: Build, id: string, a: number) => void;
const ARENAS: Readonly<Record<string, Arena>> = { ...FIELD_ARENAS, ...MARSH_ARENAS, ...HIGH_ARENAS, ...CITY_ARENAS };
/** 専用の主の間があるか（あれば、部屋を飾る汎用の物は置かない）。 */
export const hasArena = (boss: string): boolean => boss in ARENAS;
/** 主の間を作る。専用の作りがなければ false。 */
export function arena(b: Build, id: string, boss: string, a: number): boolean { const f = ARENAS[boss]; f?.(b, id, a); return !!f; }
/** 専用の作りがあるか。 */
export const hasArena = (boss: string): boolean => boss in ARENAS;
