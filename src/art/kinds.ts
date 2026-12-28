import type { Tile } from '../render/atlas';
// 人物の種類と見た目の型（スプライトスタッキングのモデルと、ゲームの規則が共に使う）。
/** 描くスプライト：画像と、足元（地面の中心）が来るピクセル位置。 */
export interface Sprite {
  tile: Tile; ax: number; ay: number;
  /** 体だけの画像（振りの軌跡・松明の炎を重ねる前。足元は同じ）。重ねた物がない時はない。影は体だけから落とす。 */
  body?: { tile: Tile; ax: number; ay: number };
  /** 得物の先（なければ振る手の先）。足元からのピクセル。打つ直前の刃の光を置く。 */
  tip?: [number, number];
  /** 先が得物か。爪や体で打つ者は、刃でなく目が光る。 */
  armed?: boolean;
}
export type Job = 'farmer' | 'gatherer' | 'hunter' | 'carpenter' | 'blacksmith' | 'priest' | 'watchman' | 'gravekeeper' | 'herbalist' | 'peddler' | 'bellringer' | 'exorcist' | 'knight' | 'none';
/** 聖都の役目の装い。務めの姿（job）の上に重ねて、聖都にしかない役目を見分ける。 */
export interface ResidentLook { sex: 'm' | 'f'; age: 'child' | 'adult' | 'elder'; job: Job; hair: number; skin: number; cloth: number; /** 老いが来て髪が白い。務めの姿はそのまま。 */ grey?: boolean }
export type UndeadKind = 'eel' | 'zombie' | 'skeleton' | 'archer' | 'wraith' | 'deadknight' | 'hammerer' | 'miner' | 'baker' | 'bloated' | 'banner' | 'hanged' | 'horse' | 'dog' | 'crow' | 'cart' | 'bell' | 'worm' | 'tree' | 'beetle' | 'armor' | 'werewolf';
/** 土の下から這い出す姿のある者（立って歩く人の形の屍）。死霊は宙を漂い、獣・鎧・荷は土の下から出てこない。 */
export const EMERGE_KINDS: ReadonlySet<UndeadKind> = new Set<UndeadKind>(['zombie', 'skeleton', 'archer', 'bloated']);
/**
 * 這い出す姿 0〜5 が終わる割合（這い出した割合 0〜1 のうち）。0 片手が土を突き破る・1 土の縁をつかむ・2 頭と肩・3 腰まで・
 * 4 片膝で脚を引き抜く・5 前かがみに立ち上がる。描画（姿の流れ）とゲーム（土くれの跳ねる頃）が同じ区切りを見る。
 */
export const EMERGE_ENDS: readonly number[] = [0.18, 0.3, 0.5, 0.68, 0.86, 1];
/** 土地ごとの変わり種：溺れ屍・灰被り・凍え屍・枝絡み。 */
export type UndeadVariant = 'drowned' | 'ashen' | 'frost' | 'thorn';
