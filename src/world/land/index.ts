// 土地ごとの専用の物の一覧。物の種類（Prop.kind）は、土地の小物（〜set）と主の間の物（〜hold）で分ける。
import { REMNANT_N } from './remnantset';
import { FIELDSET_N } from './fieldset';
import { MARSHSET_N } from './marshset';
import { HIGHSET_N } from './highset';
import { CITYSET_N } from './cityset';
import { FIELDHOLD_N } from './fieldhold';
import { MARSHHOLD_N } from './marshhold';
import { HIGHHOLD_N } from './highhold';
import { CITYHOLD_N } from './cityhold';

/** 種類ごとの型の数。 */
export const LAND_N = { remnantset: REMNANT_N, fieldset: FIELDSET_N, marshset: MARSHSET_N, highset: HIGHSET_N, cityset: CITYSET_N, fieldhold: FIELDHOLD_N, marshhold: MARSHHOLD_N, highhold: HIGHHOLD_N, cityhold: CITYHOLD_N } as const;
export type LandKind = keyof typeof LAND_N;
export const LAND_KINDS = Object.keys(LAND_N) as LandKind[];
