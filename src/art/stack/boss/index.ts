// 主の絵の表。名前は規則（game/bosses.ts・deep-bosses.ts）の主の id。
import type { BossArt } from './body';
import { COLOSSI } from '../colossi';
import { STRAYS } from '../strays';
import { VERMIN } from '../vermin';
import { STANDARDS } from '../standards';
import { RAMMER } from '../rammer';
import { FIELD_BOSSES } from './field';
import { MARSH_BOSSES } from './marsh';
import { HIGH_BOSSES } from './high';
import { CITY_BOSSES } from './city';

export { bossModel, type BossArt, type BossPose } from './body';
export const BOSS_ART: Readonly<Record<string, BossArt>> = { /** 主ではないが、同じ骨組みで組む大きな雑兵。 */ ...COLOSSI, ...STRAYS, ...VERMIN, ...STANDARDS, rammer: RAMMER, ...FIELD_BOSSES, ...MARSH_BOSSES, ...HIGH_BOSSES, ...CITY_BOSSES };
