// 人物の種類と見た目の型（積み重ねの立体と、ゲームの規則が共に使う）。
export type Dir = 0 | 1 | 2 | 3;
/** 門の戸が動いている途中の絵の数（開け放つ・少し開ける、それぞれ。art/models.ts の門と game/gate.ts の gateLook）。 */
export const GATE_FRAMES = 6;
/** 描く絵：画像と、足元（地面の中心）が来る画素位置。 */
export interface Sprite {
  canvas: HTMLCanvasElement; ax: number; ay: number;
  /** 体だけの絵（振りの軌跡・松明の炎を重ねる前。足元は同じ）。重ねた物がない時はない。影は体だけから落とす。 */
  body?: { canvas: HTMLCanvasElement; ax: number; ay: number };
}
export type Job = 'farmer' | 'gatherer' | 'hunter' | 'carpenter' | 'blacksmith' | 'priest' | 'watchman' | 'gravekeeper' | 'herbalist' | 'peddler' | 'bellringer' | 'exorcist' | 'knight' | 'none';
/** 聖都の役目の装い（設計書 §54）。務めの姿（job）の上に重ねて、聖都にしかない役目を見分ける。 */
export type HolyGarb = 'archbishop' | 'monk' | 'templar' | 'guard' | 'merchant' | 'baker' | 'weaver';
export interface ResidentLook { sex: 'm' | 'f'; age: 'child' | 'adult' | 'elder'; job: Job; hair: number; skin: number; cloth: number; /** 老いが来て髪が白い（設計書 §33 の 18）。務めの姿はそのまま。 */ grey?: boolean; garb?: HolyGarb }
export type UndeadKind = 'zombie' | 'skeleton' | 'wraith' | 'altarlord' | 'deadknight' | 'bloated' | 'banner' | 'hanged' | 'horse' | 'dog' | 'crow' | 'cart' | 'bell' | 'worm' | 'tree' | 'beetle' | 'armor' | 'werewolf';
/** 土地ごとの変わり種（設計書 §19）：溺れ屍・灰被り・凍え屍・枝絡み。 */
export type UndeadVariant = 'drowned' | 'ashen' | 'frost' | 'thorn';
export type AnimalKind = 'deer' | 'rabbit' | 'boar';

/** 住民の見た目の色の数（髪・肌・服。番号は回して使う）。 */
export const LOOK_COUNTS: { hair: number; skin: number; cloth: number } = { hair: 6, skin: 4, cloth: 6 };
