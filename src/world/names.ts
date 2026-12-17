// 名前の材料（設計書 §17）。どれもシャッフルバッグとして使い、同じ物が続かないようにする（§15 の 4）。
import type { Rng } from '../core/rng';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, type Biome } from './terrain';

/** 滅んだ町の名前。 */
export const TOWN_NAMES = [
  'ハルデ', 'オスト', 'ブラン', 'ローデ', 'エルム', 'ミルデン', 'ヴェスト', 'カレ', 'ゼーン', 'リンデ', 'アルム', 'グラウ',
  'ノルト', 'ヴァイデ', 'ケスラ', 'ドルン', 'フェルス', 'ベルク', 'タール', 'ヘルム', 'ザール', 'モーア', 'ブルク', 'ヴィル',
  'アイヒ', 'ゾルム', 'クライン', 'ラウエン', 'ヴェルダ', 'オーベル', 'ミュール', 'ハーゲン', 'シュタイン', 'ローテン', 'ゲルダ', 'イルム',
];

/** 名のある騎士の名前（一つの世界の中では重ねない。§18）。二つ名は history.ts で町と最期から選ぶ。 */
export const KNIGHT_NAMES = [
  'ガラン', 'ウルリク', 'エドラ', 'セルヴァン', 'オーデン', 'リーゼロッテ', 'ベルトラム', 'イゾルデ', 'ヴォルフラム', 'アーデルハイト', 'ローラント', 'ジークリンデ',
  'ハルトムート', 'ギーゼラ', 'ディートマル', 'ブリュンヒルト', 'コンラート', 'マティルデ', 'ラインハルト', 'ヘートヴィヒ', 'エッケハルト', 'クニグンデ', 'ゴットフリート', 'ウタ',
];

/** 土地ごとの、集落の名前の頭。 */
export const PLACE_PREFIX: Record<Biome, string[]> = {
  [B_FARM]: ['麦', '風見', '畝', '藁', '白垣', '雲雀', '石臼', '柳'],
  [B_FOREST]: ['樫', '黒木', '梟', '苔', '樅', '狼', '栗', '楡'],
  [B_SWAMP]: ['葦', '鷺', '泥', '蒲', '霧沼', '蛍', '水楢', '菖蒲'],
  [B_ASH]: ['煤', '灰', '焦土', '錆', '黒砂', '燠'],
  [B_HIGH]: ['岩', '鷹', '風', '白石', '雪', '峠', '岳', '鷲'],
  [B_BATTLE]: ['錆', '骨', '旗'],
};

export type SettlementKind = 'farm' | 'hunter' | 'stilt' | 'ironcamp' | 'stonefort' | 'abbey' | 'woodcut';

/** 集落の性格の名前。手帳の集落のページにだけ出す（段階の名前が性格を言うので、名前の表示には並べない。§32）。 */
export const KIND_NAMES: Record<SettlementKind, string> = {
  farm: '畑の村', hunter: '狩人の里', stilt: '高床の村', ironcamp: '鉄掘りの里', stonefort: '石切りの里', abbey: '修道院の村', woodcut: '木こりの村',
};

/** 集落の名前の尾。段階の名前（小屋・砦・僧院など）と紛れる言葉は使わない（§32）。 */
export const KIND_SUFFIX: Record<SettlementKind, string[]> = {
  farm: ['村', 'の里', '畑'],
  hunter: ['の里', '谷', 'の狩場'],
  stilt: ['の杭村', 'の里', '浦'],
  ironcamp: ['掘り', 'の里', '窪'],
  stonefort: ['の石切り', 'の里', '岩屋'],
  abbey: ['の祈り村', 'の鐘', 'の里'],
  woodcut: ['の杣', 'の木こり村', 'の里'],
};

/**
 * 段階の名前（一の段・二の段・三の段）。性格ごとに手で書く（§32）。
 * 名前の表示には出さず、文の中の言葉として使う（「開墾地から始まり、いまは石垣の郷」）。
 */
export const STAGE_NAMES: Record<SettlementKind, readonly [string, string, string]> = {
  farm: ['開墾地', '垣の村', '石垣の郷'],
  hunter: ['狩り小屋', '柵の里', '物見の里'],
  stilt: ['杭の小屋', '高床の里', '石杭の村'],
  ironcamp: ['鉄掘りの野営地', '鉄小屋の囲い', '鉄の砦'],
  stonefort: ['石積み小屋', '石垣の里', '石の砦'],
  abbey: ['庵', '祈りの家', '僧院'],
  woodcut: ['杣小屋', '木柵の里', '木と石の里'],
};

/**
 * 四の段（頂）の候補。どれになるかは歴史で決める（§32 の 3）。
 * 頂の選び方を作るまでは、一つ目の候補を四の段の名前として使う。
 */
export const PEAK_NAMES: Record<SettlementKind, readonly string[]> = {
  farm: ['穀倉の町', '宿場町', '墓守の郷'],
  hunter: ['狩人の砦', '毛皮の宿場', '灰の郷'],
  stilt: ['施療の水郷', '水上の砦', '灰の水郷'],
  ironcamp: ['鍛冶の町', '鉄の城塞', '灰の町'],
  stonefort: ['城塞', '石の宿場', '墓丘の郷'],
  abbey: ['大修道院', '施療院', '墓守の僧院'],
  woodcut: ['木組みの城砦', '杣の宿場', '灰の郷'],
};

/** 段階の名前（0〜3）。 */
export function stageName(kind: SettlementKind, index: number): string {
  if (index >= 3) return PEAK_NAMES[kind][0];
  return STAGE_NAMES[kind][Math.max(0, index)];
}

/** 集落の名前を作る。土地の頭と性格の尾。すでに使った頭は避ける。 */
export function settlementName(rng: Rng, biome: Biome, kind: SettlementKind, used: Set<string>): string {
  const pre = PLACE_PREFIX[biome] ?? PLACE_PREFIX[B_FARM];
  const usedPre = [...used].map((n) => pre.find((p) => n.startsWith(p))).filter(Boolean);
  let free = pre.filter((p) => !usedPre.includes(p));
  if (!free.length) free = Object.values(PLACE_PREFIX).flat().filter((p) => ![...used].some((n) => n.startsWith(p)));
  const p = free.length ? rng.pick(free) : rng.pick(pre);
  for (const s of rng.shuffle([...KIND_SUFFIX[kind]])) {
    const name = p + s;
    if (!used.has(name)) return name;
  }
  return `${p}${KIND_SUFFIX[kind][0]}${used.size}`;
}

/** シャッフルバッグ：引いた札を戻さず、引き終わるまで同じ物を出さない。 */
export class Bag<T> {
  private left: T[] = [];
  constructor(private items: readonly T[], private rng: Rng) {}
  draw(): T {
    if (!this.left.length) this.left = this.rng.shuffle([...this.items]);
    return this.left.pop()!;
  }
}
