// 本拠地に置く物。強さは主人公の段階に合わせて伸び、素材で一段ずつ鍛えられる。
import type { BuildKind, Mats } from './types';

// 弩台の向きは設置時に決まる。巻き上げ中に追えるのは左右各75度。壁を横切る射線は門を開けて通す。
export const BOLT_ARC = Math.PI * 5 / 12;
export const BOLT_REACH = 346;
// 建築時の目安も、足止めも、霊の焼ける所も同じ。青銅の舌を鳴らせる距離とは別。
export const LAMP_RADIUS = 130;

// 一組を回収すれば、すでに建てた分も含めて仕掛けに使える。修繕や移設で取り直さない。
export function fitted(g: { flags: Record<string, number> }, kind: BuildKind): boolean {
  const row = SALVAGE[kind];
  return !!row && !!g.flags[`salvage:${row.land}`];
}
interface Part {
  land: string; place: string; name: string; effect: string; clue: string;
  /** 調べて取れるもの。網だけは水路の上で攻撃を届かせて取る。 */
  spot?: string;
}
export const SALVAGE: Partial<Record<BuildKind, Part>> = {
  ballista: { land: 'field', place: '古戦場', name: 'ねじり紐', spot: 'cord',
    clue: '据え弩の裏に回ると、弓を引く太い紐に手が届く。',
    effect: '自分が攻撃を当てた敵に太矢を放つと、壁に縫い止める。' },
  spikes: { land: 'marsh', place: '沼の渡し場', name: '漁網',
    clue: '舟で渡る途中、水路の杭に干した網を切り落とせる。',
    effect: '足や車輪を絡めて突進を止める。押し込むと長く留める。' },
  firepot: { land: 'high', place: '灰の荒野', name: '耐火煉瓦', spot: 'brick',
    clue: '灰をかぶった荷台。風が通り過ぎると積み荷が見える。',
    effect: '自分が火を当てた敵まで油に火が走る。' },
  holylamp: { land: 'city', place: '市内の葬列', name: '青銅の舌', spot: 'clapper',
    clue: '市壁に沿って葬列が行く。弔鐘には車の後ろから手が届く。',
    effect: '近くで回避すると鐘が鳴り、敵の弾と灯を狙った迷い火の印を消す。' },
};
const stations = new Map(Object.entries(SALVAGE).map(([kind, row]) => [row.land, { kind: kind as BuildKind, ...row }]));
export const localPart = (land: string) => stations.get(land);

export interface BuildDef { name: string; desc: string; cost: Partial<Mats>; hp: number; model: string; variant: number; r: number; limit?: number; walls?: 'wall' | 'gate'; near?: boolean; from?: string }
export const BUILDS: Record<BuildKind, BuildDef> = {
  palisade: { name: '柵', desc: '安く立てられる木の壁。敵は壊して通る。', cost: { wood: 6 }, hp: 170, model: 'palisade', variant: 0, r: 16, walls: 'wall' },
  wall: { name: '石壁', desc: '重い石の壁。壁を壊す者にもしばらく耐える。', cost: { stone: 14 }, hp: 520, model: 'stonewall', variant: 0, r: 16, walls: 'wall' },
  gate: { name: '門', desc: '自分と仲間、弩の太矢が通る。敵の矢を止めるが、破られやすい。', cost: { wood: 10, iron: 3 }, hp: 300, model: 'palisade_gate', variant: 0, r: 16, walls: 'gate' },
  spikes: { name: '杭の床', desc: '踏んだ敵を鈍らせる。押し込んで深く刺す。', cost: { wood: 5, iron: 1 }, hp: 260, model: 'spikes', variant: 0, r: 22 },
  firepot: { name: '油火', desc: '火を当てた敵を狙って油を撒く。霊と空には届かない。', cost: { wood: 5, iron: 3, dust: 3 }, hp: 140, model: 'firepot', variant: 0, r: 12 },
  ballista: { name: '弩', desc: '地上の敵を盾ごと４体まで射抜く。門は通る。', cost: { wood: 14, iron: 9 }, hp: 160, model: 'ballista', variant: 0, r: 14, limit: 6 },
  holylamp: { name: '聖灯', desc: 'まわりの霊を焼き、死者の足を重くする。壁を抜ける者への備え。', cost: { stone: 6, iron: 3, dust: 10 }, hp: 150, model: 'holylamp', variant: 0, r: 10, limit: 6 },
  brazier: { name: '篝火', desc: '夜を照らす。近くで戦うと気力の戻りが増す。', cost: { wood: 6, iron: 2 }, hp: 140, model: 'brazier', variant: 0, r: 8, limit: 8 },
  smithy: { name: '鍛冶場', desc: '装備を作り、鍛え、穢れを宿す。', cost: { wood: 20, stone: 20, iron: 6 }, hp: 420, model: 'smithy', variant: 0, r: 34, limit: 1 },
  herbs: { name: '薬草台', desc: '薬の数を増やす。鍛えるほど、効きも伸びる。', cost: { wood: 16, dust: 12 }, hp: 160, model: 'herbbench', variant: 0, r: 14, limit: 1 },
  tower: { name: '見張り台', desc: '射手が鳥や足の速い敵を狙い、動きを鈍らせて印を付ける。', cost: { wood: 30, stone: 16 }, hp: 420, model: 'watchtower', variant: 0, r: 22, limit: 3 },
  grave: { name: '墓', desc: '弔った強敵を葬る。墓が多いほど、夜明けに得る残滓が増える。', cost: { stone: 6 }, hp: 200, model: 'gravestone', variant: 0, r: 8, limit: 20 },
};
export const BUILD_KINDS = Object.keys(BUILDS) as BuildKind[];
export const MAX_BUILD_LEVEL = 5;
/** 段を上げる代金。 */
export const upgradeCost = (k: BuildKind, level: number): Partial<Mats> => Object.fromEntries(Object.entries(BUILDS[k].cost).map(([m, n]) => [m, Math.ceil((n as number) * (0.8 + level * 0.7))])) as Partial<Mats>;
