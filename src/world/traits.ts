// 世界の性格（設計書 §16・§17）。世界ごとに一つ（3 割の確率で二つ）引く。
import { DAYS_PER_SEASON, LONG_WINTER_DAYS } from '../game/constants';
// 性格は地形づくりの最初に効かせ、土地の広さと数字の両方を変える（§15 の 1・5：原因から結果を作る）。
import type { Rng } from '../core/rng';

export type TraitId = 'longwinter' | 'fog' | 'wraiths' | 'rich' | 'ashfall' | 'legion' | 'water' | 'quiet';

export interface TraitDef {
  id: TraitId;
  /** 「この世界は◯◯」の◯◯。 */
  name: string;
  /** 一言の説明（始まりの画面と手帳に出す）。 */
  desc: string;
  /** 一緒に引かない性格。 */
  conflicts: TraitId[];
}

export const TRAITS: Record<TraitId, TraitDef> = {
  longwinter: { id: 'longwinter', name: '長い冬の世界', desc: '冬が長く居座り、高地が広い。蓄えなしには春を迎えられない。', conflicts: ['ashfall'] },
  fog: { id: 'fog', name: '霧の世界', desc: '霧が晴れることはない。沼が広く、死霊がよく彷徨う。', conflicts: ['ashfall'] },
  wraiths: { id: 'wraiths', name: '死霊の多い世界', desc: '弔われぬ魂が多すぎた。夜ごと、死霊が早くから多く現れる。', conflicts: ['quiet'] },
  rich: { id: 'rich', name: '豊かだが穢れの濃い世界', desc: '土は肥えて獣も多い。だが墓所が多く、死者の群れは強い。', conflicts: ['quiet', 'ashfall'] },
  ashfall: { id: 'ashfall', name: '灰の降り続く世界', desc: '大火の灰がいまも降る。荒野が広く鉄は拾えるが、実りは乏しい。', conflicts: ['water', 'fog', 'rich', 'longwinter'] },
  legion: { id: 'legion', name: '骸の兵団の世界', desc: '大きな戦いの死者が眠らない。古戦場が広く、骸骨兵が多い。', conflicts: [] },
  water: { id: 'water', name: '水の世界', desc: '幾筋もの流れが集まり、湖が多い。浅瀬と橋が多く、湿った土地が広がる。', conflicts: ['ashfall'] },
  quiet: { id: 'quiet', name: '静かな世界', desc: '死者の襲撃は穏やかだ。だが人の火は遠く、流れ者も少ない。', conflicts: ['wraiths', 'rich'] },
};

export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];

/** 性格から決まる数字。地形づくりとシミュレーションが読む。 */
export interface WorldMods {
  /** 土地の種類の割合の上乗せ（0 = ふつう）。 */
  highShare: number;
  swampShare: number;
  ashShare: number;
  forestShare: number;
  /** 支流・湖・浅瀬の多さの倍率（1 = ふつう。設計書 §48）。 */
  wet: number;
  /** 古戦場の半径。 */
  battleR: number;
  graves: number;
  raidMul: number;
  largeMul: number;
  wraithMul: number;
  skeletonMul: number;
  /** 死霊・骸骨兵が出はじめる日の早まり。 */
  earlyWraith: number;
  earlySkeleton: number;
  farmMul: number;
  animalMul: number;
  fogMul: number;
  wandererMul: number;
  /** 最初の集落どうしの遠さの倍率。 */
  startSpread: number;
  scrapMul: number;
  /** 冬の日数（ふつう 2）。 */
  winterDays: number;
  /** 雨でも灰が降る。 */
  ashAlways: boolean;
}

export function modsOf(traits: TraitId[]): WorldMods {
  const m: WorldMods = {
    highShare: 0, swampShare: 0, ashShare: 0, forestShare: 0, wet: 1, battleR: 430, graves: 4,
    raidMul: 1, largeMul: 1, wraithMul: 1, skeletonMul: 1, earlyWraith: 0, earlySkeleton: 0,
    farmMul: 1, animalMul: 1, fogMul: 1, wandererMul: 1, startSpread: 1, scrapMul: 1, winterDays: DAYS_PER_SEASON, ashAlways: false,
  };
  for (const t of traits) {
    switch (t) {
      case 'longwinter': m.highShare += 0.08; m.winterDays = LONG_WINTER_DAYS; break;
      case 'fog': m.swampShare += 0.07; m.fogMul *= 1.6; m.wraithMul *= 1.3; break;
      case 'wraiths': m.wraithMul *= 2; m.earlyWraith = 3; break;
      case 'rich': m.farmMul *= 1.3; m.animalMul *= 1.5; m.raidMul *= 1.2; m.graves = 6; break;
      case 'ashfall': m.ashShare += 0.1; m.scrapMul *= 1.2; m.farmMul *= 0.85; m.ashAlways = true; m.swampShare -= 0.03; break;
      case 'legion': m.battleR = 640; m.skeletonMul *= 1.6; m.earlySkeleton = 2; break;
      case 'water': m.wet = 1.6; m.swampShare += 0.04; m.ashShare -= 0.04; break;
      case 'quiet': m.raidMul *= 0.8; m.largeMul *= 0.5; m.wandererMul *= 0.5; m.startSpread = 1.25; break;
    }
  }
  return m;
}

/** 性格を引く：一つ、3 割の確率で二つ目（ぶつかる物は引かない）。 */
export function rollTraits(rng: Rng): TraitId[] {
  const first = rng.pick(TRAIT_IDS);
  const out: TraitId[] = [first];
  if (rng.chance(0.3)) {
    const ok = TRAIT_IDS.filter((t) => t !== first && !TRAITS[first].conflicts.includes(t) && !TRAITS[t].conflicts.includes(first));
    if (ok.length) out.push(rng.pick(ok));
  }
  return out;
}

/** 季節（春・夏・秋・冬）ごとの、世界が始まる季節の重み。ふつうの世界は冬からの始まりを少し控える。 */
const START_SEASON_W = [3, 3, 3, 2];

/**
 * 世界が始まる季節（0＝春〜3＝冬）。性格で傾ける（§15。一様に引かない）：長い冬の世界は冬から、
 * 霧の世界は霧の多い春か秋から始まりやすい。初めて遊ぶプレイヤーの最初の世界は春から（Game が決める）。
 */
export function rollStartSeason(rng: Rng, traits: TraitId[]): number {
  const w = START_SEASON_W.slice();
  if (traits.includes('longwinter')) w[3] += 5;
  if (traits.includes('fog')) { w[0] += 2; w[2] += 2; }
  let r = rng.next() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 4; i++) if ((r -= w[i]) < 0) return i;
  return 3;
}

export function traitsText(traits: TraitId[]): string {
  return traits.map((t) => TRAITS[t].name).join('、そして');
}
