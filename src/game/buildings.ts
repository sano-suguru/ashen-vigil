// 建物の定義と、村の建設計画。
import type { BuildingType, Building, Stock } from './types';
import type { ModelName } from '../art/models';
import { BUILDING_SCALE } from './constants';

export interface BuildDef {
  name: string;
  model: ModelName;
  w: number;
  d: number;
  maxHp: number;
  cost: Partial<Stock>;
  /** 大工が建てるのにかかる秒。 */
  work: number;
  /** 歩いて通れるか。 */
  walkable?: boolean;
  /** 住める人数。 */
  capacity?: number;
  /** 優先に選べるか（第1段階）。 */
  choosable?: boolean;
  desc: string;
}

export const BUILD_DEFS: Record<BuildingType, BuildDef> = {
  chapel: { name: '聖堂', model: 'chapel', w: 56, d: 40, maxHp: 1000, cost: { wood: 20, stone: 20 }, work: 90, capacity: 8, desc: '騎士が誓いを立てる場所。司祭が傷を癒し、亡骸を弔う。' },
  house: { name: '家', model: 'house', w: 30, d: 24, maxHp: 220, cost: { wood: 18, stone: 4 }, work: 50, capacity: 4, choosable: true, desc: '4人まで住める。家と食料が足りれば子が生まれる。' },
  storehouse: { name: '倉庫', model: 'storehouse', w: 32, d: 24, maxHp: 260, cost: { wood: 18, stone: 8 }, work: 55, choosable: true, desc: '資材と食料を蓄える。石壁を築くには倉庫が要る。' },
  well: { name: '井戸', model: 'well', w: 12, d: 12, maxHp: 9999, cost: {}, work: 10, desc: '村の水場。' },
  farm: { name: '畑', model: 'farm', w: 40, d: 32, maxHp: 60, cost: { wood: 6 }, work: 25, walkable: true, choosable: true, desc: '農夫が耕し、実れば食料になる。冬は育たない。' },
  palisade: { name: '柵', model: 'palisade', w: 32, d: 4, maxHp: 170, cost: { wood: 4 }, work: 12, choosable: true, desc: '村を囲む丸太の柵。屍者と骸骨兵を食い止める。死霊はすり抜ける。' },
  palisade_gate: { name: '門', model: 'palisade_gate', w: 32, d: 6, maxHp: 280, cost: { wood: 10 }, work: 25, desc: '昼は開いていて誰でも通れる。日暮れに閉ざし、夜は見張りが少しだけ開けて人を通す。閉じた門は、アンデッドは壊さないと通れない。' },
  stonewall: { name: '石壁', model: 'stonewall', w: 32, d: 6, maxHp: 520, cost: { stone: 10 }, work: 30, choosable: true, desc: '柵を石で築き直す。倉庫と、柵の輪が閉じていることが要る。' },
  stonewall_gate: { name: '石の門', model: 'stonewall_gate', w: 32, d: 8, maxHp: 760, cost: { stone: 14, wood: 6 }, work: 40, desc: '石で築いた門。' },
  watchtower: { name: '見張り台', model: 'watchtower', w: 14, d: 14, maxHp: 240, cost: { wood: 14 }, work: 35, choosable: true, desc: '高い所に灯りをともす。近くの見張りが遠くまで見張れる。' },
  brazier: { name: '篝火', model: 'brazier', w: 6, d: 6, maxHp: 80, cost: { wood: 2, stone: 2 }, work: 8, choosable: true, desc: '夜に燃える灯り。死霊は灯りの近くで弱る。' },
  noticeboard: { name: '掲示板', model: 'noticeboard', w: 12, d: 4, maxHp: 9999, cost: {}, work: 5, desc: '次に建てる物の優先をここで決める。' },
  smithy: { name: '鍛冶場', model: 'smithy', w: 34, d: 26, maxHp: 300, cost: { wood: 15, stone: 20 }, work: 60, choosable: true, desc: '鍛冶屋が鉄から武具を打つ。三段まで増築でき、段が上がるほど良い武具が打てる。' },
  graveplot: { name: '墓地', model: 'graveplot', w: 28, d: 20, maxHp: 9999, cost: { stone: 15 }, work: 30, walkable: true, choosable: true, desc: '死者を葬る区画（6 人まで）。弔われない死者は翌晩起き上がる。司祭が埋葬し、区画が埋まれば木材で火葬する。' },
  ashstele: { name: '灰の碑', model: 'ashstele', w: 12, d: 8, maxHp: 9999, cost: {}, work: 5, desc: '火葬した者の名を刻む石。そばに焼き場がある。' },
};

// モデルの大きさ（ボクセル）から、ワールドの足場の大きさへ。
for (const def of Object.values(BUILD_DEFS)) {
  def.w = Math.round(def.w * BUILDING_SCALE);
  def.d = Math.round(def.d * BUILDING_SCALE);
}

export function isWall(t: BuildingType): boolean {
  return t === 'palisade' || t === 'palisade_gate' || t === 'stonewall' || t === 'stonewall_gate';
}
export function isGate(t: BuildingType): boolean {
  return t === 'palisade_gate' || t === 'stonewall_gate';
}
export function isDone(b: Building): boolean {
  return b.progress >= 1;
}
/** 完成していて壊れていない。 */
export function isStanding(b: Building): boolean {
  return b.progress >= 1 && !b.broken;
}

export function costText(cost: Partial<Stock>): string {
  const names: Record<string, string> = { food: '食料', wood: '木材', stone: '石', iron: '鉄', herb: '薬草' };
  const parts = Object.entries(cost).filter(([, v]) => v && v > 0).map(([k, v]) => `${names[k]}${v}`);
  return parts.length ? parts.join('・') : 'なし';
}

/** 優先に選べる建物。 */
export const CHOOSABLE: BuildingType[] = (Object.keys(BUILD_DEFS) as BuildingType[]).filter((t) => BUILD_DEFS[t].choosable);

/** 墓地一つの区画の数（設計書 §19）。 */
export const GRAVE_SLOTS = 6;
