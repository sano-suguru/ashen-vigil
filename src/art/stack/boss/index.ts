// 主の絵の表。名前は規則（game/bosses.ts・deep-bosses.ts）の主の id。
import type { BossArt } from './body';
import { HEADSMAN } from './headsman';

export { bossModel, type BossArt, type BossPose } from './body';
export const BOSS_ART: Readonly<Record<string, BossArt>> = { headsman: HEADSMAN };
