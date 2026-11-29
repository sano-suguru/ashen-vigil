// 名前の材料（設計書 §17）。どれもくじ袋として使い、同じ物が続かないようにする（§15 の 4）。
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

export const KIND_NAMES: Record<SettlementKind, string> = {
  farm: '畑の村', hunter: '狩人の里', stilt: '高床の村', ironcamp: '鉄掘りの野営地', stonefort: '石造りの砦村', abbey: '修道院の村', woodcut: '木こりの村',
};

export const KIND_SUFFIX: Record<SettlementKind, string[]> = {
  farm: ['村', 'の里', '畑'],
  hunter: ['の狩り小屋', 'の里', '谷'],
  stilt: ['の高床', 'の杭村', 'の里'],
  ironcamp: ['の野営地', 'の鉄小屋', '掘り'],
  stonefort: ['の石砦', 'の砦村', '城'],
  abbey: ['の僧院', '修道院', 'の祈り村'],
  woodcut: ['の杣', 'の木こり村', '小屋'],
};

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

/** くじ袋：引いた札を戻さず、引き終わるまで同じ物を出さない。 */
export class Bag<T> {
  private left: T[] = [];
  constructor(private items: readonly T[], private rng: Rng) {}
  draw(): T {
    if (!this.left.length) this.left = this.rng.shuffle([...this.items]);
    return this.left.pop()!;
  }
}
