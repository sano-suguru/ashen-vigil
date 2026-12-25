// 土地ごとの飾り付け。その土地にしかない小物を、暮らしや出来事の跡として組で置く。
import type { Build, SiteDef } from '../site';
import { field } from './field';
import { marsh } from './marsh';
import { high } from './high';
import { city } from './city';

const LANDS: Readonly<Record<string, (b: Build, def: SiteDef) => void>> = { field, marsh, high, city };
/** 土地の区画そのものは id、中の場所は land が土地の名。 */
export function dressLand(b: Build, def: SiteDef): void { (LANDS[def.id] ?? LANDS[def.land ?? ''])?.(b, def); }
