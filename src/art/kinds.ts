import type { Tile } from '../render/atlas';
// 人物の種類と見た目の型（スプライトスタッキングのモデルと、ゲームの規則が共に使う）。
export type Dir = 0 | 1 | 2 | 3;
/** 門の戸が動いている途中のフレームの数（開け放つ・少し開ける、それぞれ。art/models.ts の門と game/gate.ts の gateLook）。 */
export const GATE_FRAMES = 6;
/** 描くスプライト：画像と、足元（地面の中心）が来るピクセル位置。 */
export interface Sprite {
  tile: Tile; ax: number; ay: number;
  /** 体だけの画像（振りの軌跡・松明の炎を重ねる前。足元は同じ）。重ねた物がない時はない。影は体だけから落とす。 */
  body?: { tile: Tile; ax: number; ay: number };
}
export type Job = 'farmer' | 'gatherer' | 'hunter' | 'carpenter' | 'blacksmith' | 'priest' | 'watchman' | 'gravekeeper' | 'herbalist' | 'peddler' | 'bellringer' | 'exorcist' | 'knight' | 'none';
/** 聖都の役目の装い（設計書 §56）。務めの姿（job）の上に重ねて、聖都にしかない役目を見分ける。 */
export type HolyGarb = 'archbishop' | 'monk' | 'templar' | 'guard' | 'merchant' | 'baker' | 'weaver';
export interface ResidentLook { sex: 'm' | 'f'; age: 'child' | 'adult' | 'elder'; job: Job; hair: number; skin: number; cloth: number; /** 老いが来て髪が白い（設計書 §33 の 18）。務めの姿はそのまま。 */ grey?: boolean; garb?: HolyGarb }
export type UndeadKind = 'zombie' | 'skeleton' | 'wraith' | 'sourcelord' | 'deadknight' | 'bloated' | 'banner' | 'hanged' | 'horse' | 'dog' | 'crow' | 'cart' | 'bell' | 'worm' | 'tree' | 'beetle' | 'armor' | 'werewolf';
/** 土の下から這い出す姿のある者（立って歩く人の形の屍）。死霊は宙を漂い、獣・鎧・荷は土の下から出てこない（設計書 §7）。 */
export const EMERGE_KINDS: ReadonlySet<UndeadKind> = new Set<UndeadKind>(['zombie', 'skeleton', 'bloated']);
/**
 * 這い出す姿 0〜5 が終わる割合（這い出した割合 0〜1 のうち）。0 片手が土を突き破る・1 土の縁をつかむ・2 頭と肩・3 腰まで・
 * 4 片膝で脚を引き抜く・5 前かがみに立ち上がる。描画（姿の流れ）とゲーム（土くれの跳ねる頃）が同じ区切りを見る。
 */
export const EMERGE_ENDS: readonly number[] = [0.18, 0.3, 0.5, 0.68, 0.86, 1];
/** 土地ごとの変わり種（設計書 §19）：溺れ屍・灰被り・凍え屍・枝絡み。 */
export type UndeadVariant = 'drowned' | 'ashen' | 'frost' | 'thorn';
export type AnimalKind = 'deer' | 'rabbit' | 'boar';

/** 住民の見た目の色の数（髪・肌・服。番号は回して使う）。 */
export const LOOK_COUNTS: { hair: number; skin: number; cloth: number } = { hair: 6, skin: 4, cloth: 6 };
