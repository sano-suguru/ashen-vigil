// 建物の定義と、村の建設計画。
import type { BuildingType, Building, Stock } from './types';
import type { ModelName } from '../art/models';
import { BUILDING_SCALE, townhouseSize, grandStairSize } from './constants';
import { MODEL_DATA as MODEL_DATA_ } from './footprint-data';
// Vitest で当たり判定のたびに import した値のプロパティ参照が走らないよう、ローカル変数にコピーする（AGENTS.md）。
const MODEL_DATA = MODEL_DATA_;

export interface BuildDef {
  name: string;
  model: ModelName;
  /** 敷地（建てる時の間隔）の幅・奥行き（ワールドの単位）。モデルから作った表（footprint-data.ts）の大きさで決める。家は型ごとに違う（lotOf）。 */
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
  /** 落ちた町の跡：片付けると出る木と石。片付ける手間は work。 */
  salvage?: Partial<Stock>;
  desc: string;
}

const DEFS: Record<BuildingType, Omit<BuildDef, 'w' | 'd'>> = {
  burnthouse: { name: '焼け落ちた家', model: 'burnthouse', maxHp: 9999, cost: {}, work: 40, salvage: { wood: 6, stone: 6 }, desc: '昨夜の火で焼け落ちた家。片付ければ、焼け残った木と石が拾える。' },
  wreckcart: { name: '焼けた荷車', model: 'wreckcart', maxHp: 9999, cost: {}, work: 15, salvage: { wood: 3 }, desc: '逃げる途中で倒れ、火が移った荷車。' },
  wallstub: { name: '町の壁の残り', model: 'wallstub', maxHp: 520, cost: {}, work: 45, salvage: { stone: 8 }, desc: '町が持ちこたえていた頃の石壁の一片。背にすれば柵が要らない。崩せば石が取れるが、二度と積めない。' },
  deadstock: { name: '死んだ家畜', model: 'deadstock', maxHp: 9999, cost: {}, work: 10, salvage: {}, desc: '逃げ遅れた牛や羊。放っておけば鴉が集まる。' },
  handcart: { name: '荷車', model: 'handcart', maxHp: 120, cost: {}, work: 10, desc: '開拓者が引いてきた荷車。倉庫か礼拝堂が建つまで、食料をここに納める。' },
  chapel: { name: '聖堂', model: 'chapel', maxHp: 1000, cost: { wood: 20, stone: 20 }, work: 90, capacity: 8, desc: '騎士が誓いを立てる場所。司祭が傷を癒し、亡骸を弔う。' },
  house: { name: '家', model: 'house', maxHp: 220, cost: { wood: 18, stone: 4 }, work: 50, capacity: 4, desc: '4人まで住める。家と食料が足りれば子が生まれる。' },
  storehouse: { name: '倉庫', model: 'storehouse', maxHp: 260, cost: { wood: 18, stone: 8 }, work: 55, desc: '資材と食料を蓄える。石壁を築くには倉庫が要る。' },
  well: { name: '井戸', model: 'well', maxHp: 9999, cost: {}, work: 10, desc: '村の水場。' },
  farm: { name: '畑', model: 'farm', maxHp: 60, cost: { wood: 6 }, work: 25, walkable: true, desc: '農夫が耕し、実れば食料になる。冬は育たない。' },
  palisade: { name: '柵', model: 'palisade', maxHp: 170, cost: { wood: 4 }, work: 12, desc: '村を囲む丸太の柵。屍者と骸骨兵を食い止める。死霊はすり抜ける。' },
  palisade_gate: { name: '門', model: 'palisade_gate', maxHp: 280, cost: { wood: 10 }, work: 25, desc: '昼は開いていて誰でも通れる。日暮れに閉ざし、夜は見張りが少しだけ開けて人を通す。アンデッドは、閉じた門を壊さないと通れない。' },
  stonewall: { name: '石壁', model: 'stonewall', maxHp: 520, cost: { stone: 10 }, work: 30, desc: '柵を石で築き直す。倉庫があり、柵が途切れずに集落を囲んでいることが要る。' },
  stonewall_gate: { name: '石の門', model: 'stonewall_gate', maxHp: 760, cost: { stone: 14, wood: 6 }, work: 40, desc: '石で築いた門。' },
  fencestep: { name: '踏み台', model: 'fencestep', maxHp: 120, cost: { wood: 6 }, work: 15, walkable: true, desc: '柵の内側に据える低い台。上に立てば、柵に取りついた敵を柵越しに突ける。' },
  hedge: { name: '垣', model: 'hedge', maxHp: 70, cost: { wood: 3 }, work: 10, desc: '柵のない村の家の菜園の側にめぐらす、腰ほどの高さの垣。屍者は越えられず、長い槍だけが越えて届く。' },
  watchtower: { name: '見張り台', model: 'watchtower', maxHp: 240, cost: { wood: 14 }, work: 35, desc: '高い所に灯りをともす。近くの見張りが遠くまで見渡せる。' },
  brazier: { name: '篝火', model: 'brazier', maxHp: 80, cost: { wood: 2, stone: 2 }, work: 8, desc: '夜に燃える灯り。死霊は灯りの近くで弱る。' },
  noticeboard: { name: '掲示板', model: 'noticeboard', maxHp: 9999, cost: {}, work: 5, desc: '集落の様子と、次に建てる物とその理由が貼り出されている。' },
  smithy: { name: '鍛冶場', model: 'smithy', maxHp: 300, cost: { wood: 15, stone: 20 }, work: 60, desc: '鍛冶屋が鉄から武具を打つ。三段まで増築でき、段が上がるほど良い武具が打てる。' },
  graveplot: { name: '墓地', model: 'graveplot', maxHp: 9999, cost: { stone: 15 }, work: 30, walkable: true, desc: '死者を葬る区画（6 人まで）。弔われない死者は翌晩起き上がる。司祭が埋葬し、区画が埋まれば木材で火葬する。' },
  cathedral: { name: '大聖堂', model: 'cathedral', maxHp: 9999, cost: {}, work: 1, desc: '聖都の大聖堂（試作）。' },
  citywall: { name: '市壁', model: 'citywall', maxHp: 9999, cost: {}, work: 1, desc: '聖都の市壁（試作）。' },
  walltower: { name: '壁の塔', model: 'walltower', maxHp: 9999, cost: {}, work: 1, desc: '聖都の壁の塔（試作）。' },
  citygate: { name: '大門', model: 'citygate', maxHp: 9999, cost: {}, work: 1, desc: '聖都の大門（試作）。' },
  townhouse: { name: '町家', model: 'townhouse', maxHp: 9999, cost: {}, work: 1, desc: '聖都の町家（試作）。' },
  markethall: { name: '市の館', model: 'markethall', maxHp: 9999, cost: {}, work: 1, desc: '聖都の市の館（試作）。' },
  fountain: { name: '噴水', model: 'fountain', maxHp: 9999, cost: {}, work: 1, desc: '聖都の噴水（試作）。' },
  stall: { name: '露店', model: 'stall', maxHp: 9999, cost: {}, work: 1, desc: '聖都の露店（試作）。' },
  sanctumwall: { name: '聖域の壁', model: 'sanctumwall', maxHp: 9999, cost: {}, work: 1, desc: '聖都の聖域の壁（試作）。' },
  oratory: { name: '小礼拝堂', model: 'oratory', maxHp: 9999, cost: {}, work: 1, desc: '聖都の小礼拝堂（試作）。' },
  belltower: { name: '鐘楼', model: 'belltower', maxHp: 9999, cost: {}, work: 1, desc: '聖都の鐘楼（試作）。' },
  saint: { name: '聖人の像', model: 'saint', maxHp: 9999, cost: {}, work: 1, desc: '聖都の聖人の像（試作）。' },
  ossuary: { name: '納骨堂', model: 'ossuary', maxHp: 9999, cost: {}, work: 1, desc: '聖都の納骨堂（試作）。' },
  cryptgate: { name: '地下墓所の入口', model: 'cryptgate', maxHp: 9999, cost: {}, work: 1, desc: '聖都の地下墓所の入口（試作）。' },
  tomb: { name: '都の墓', model: 'tomb', maxHp: 9999, cost: {}, work: 1, desc: '聖都の都の墓（試作）。' },
  barricade: { name: 'バリケード', model: 'barricade', maxHp: 9999, cost: {}, work: 1, desc: '聖都のバリケード（試作）。' },
  gibbet: { name: '吊り檻', model: 'gibbet', maxHp: 9999, cost: {}, work: 1, desc: '聖都の吊り檻（試作）。' },
  grandstair: { name: '大階段', model: 'grandstair', maxHp: 9999, cost: {}, work: 1, walkable: true, desc: '聖都の聖域へ上る大階段（試作）。' },
  colossus: { name: '巨像', model: 'colossus', maxHp: 9999, cost: {}, work: 1, desc: '聖都の巨大な聖人の像（試作）。' },
  colonnade: { name: '柱廊', model: 'colonnade', maxHp: 9999, cost: {}, work: 1, desc: '聖都の聖域の柱廊（試作）。' },
  wayshrine: { name: '辻の祠', model: 'wayshrine', maxHp: 9999, cost: {}, work: 1, desc: '聖都の下の町の辻の祠（試作）。' },
  pyre: { name: '火刑台', model: 'pyre', maxHp: 9999, cost: {}, work: 1, desc: '聖都の下の町の火刑台（試作）。' },
  ashstele: { name: '灰の碑', model: 'ashstele', maxHp: 9999, cost: {}, work: 5, desc: '火葬した者の名を刻む石。そばに焼き場がある。' },
};

// 敷地の大きさは、モデルの大きさ（モデルのマス）をワールドの単位へ変換して決める。手で書かない（モデルとずれないように）。
export const BUILD_DEFS = Object.fromEntries(Object.entries(DEFS).map(([t, def]) => {
  // 表にまだないモデル（新しく足した建物）は 0 にしておく。表を再生成するツールがこのファイルを import できるように（表のテストが落ちて知らせる）。
  const [w, d] = MODEL_DATA[def.model]?.size ?? [0, 0];
  return [t, { ...def, w: Math.round(w * BUILDING_SCALE), d: Math.round(d * BUILDING_SCALE) }];
})) as Record<BuildingType, BuildDef>;

/** 戸口（人が出入りに立つ所）を、建物の体の縁から外へ出す幅。 */
export const DOOR_OUT = 6;

/**
 * 型 variant の建物の敷地（ワールドの単位）。家は型ごとにモデルの大きさが違うので、その型のモデルに合わせる
 * （一つ目の型の大きさで取ると、大きい型が隣に寄りすぎ、戸口が体にめり込む）。ほかは BUILD_DEFS の w・d。
 */
export function lotOf(type: BuildingType, variant = 0): { w: number; d: number } {
  const def = BUILD_DEFS[type];
  const rows = def.model === 'house' ? MODEL_DATA.house?.body : undefined;
  const row = rows?.[Math.min(rows.length - 1, Math.max(0, variant))];
  return row ? { w: Math.round(row[0] * BUILDING_SCALE), d: Math.round(row[1] * BUILDING_SCALE) } : { w: def.w, d: def.d };
}

/** 聖都の建物の敷地（町家と大階段は型ごとに大きさが違うので、モデルの大きさから。ほかは lotOf）。 */
export function cityLot(type: BuildingType, variant = 0): { w: number; d: number } {
  if (type !== 'townhouse' && type !== 'grandstair') return lotOf(type, variant);
  const z = type === 'townhouse' ? townhouseSize(variant) : grandStairSize(variant);
  return { w: Math.round(z.w * BUILDING_SCALE), d: Math.round(z.d * BUILDING_SCALE) };
}

/**
 * 建物の体（当たり）は、モデルの高さ BODY_MIN_Z 段より上にある物の外枠で、壁と軒（屋根の張り出し）と煙突を含み、
 * 樽・薪・長椅子・家庭菜園などの膝より低い小物は含まない。敷地（w・d。建てる時の間隔）とは別。
 * 外枠はモデルから作った表（footprint-data.ts の MODEL_DATA の body）にある。家は型ごと、ほかは型を通した外枠を一つ。
 */
/** 歩けるマスで塞ぐ体の形の名前（footprint.ts）：家は型ごと、ほかは型を通して重ねた一つ。 */
export function bodyFootKey(b: Pick<Building, 'type' | 'variant' | 'tier'>): string {
  const m = modelOf(b);
  return m === 'house' ? `house:${Math.max(0, Math.min(6, b.variant ?? 0))}` : m;
}

/**
 * 聖堂の格：祈りの場・木の礼拝堂・石の聖堂。格を持たない聖堂（聖都の外の古い聖堂など）は石。
 * 夜襲で破られても格は下げず、同じ格で直す（何世代もかけた石の聖堂が一夜で木に戻ると、村の育ちの印が軽くなる）。
 */
export const SHRINE = 1, WOOD_CHAPEL = 2, STONE_CHAPEL = 3;
export const CHAPEL_TIER_NAMES = ['', '祈りの場', '木の礼拝堂', '聖堂'] as const;

export function chapelTier(b: Pick<Building, 'tier'>): number {
  return b.tier ?? STONE_CHAPEL;
}

/** 建物のモデル。聖堂は格ごとに別のモデル（どれも石の聖堂と同じ大きさのモデルの中に、石の聖堂の建つ所に収める）。 */
export function modelOf(b: Pick<Building, 'type' | 'tier'>): ModelName {
  if (b.type === 'chapel') { const t = chapelTier(b); if (t === SHRINE) return 'shrine'; if (t === WOOD_CHAPEL) return 'woodchapel'; }
  return BUILD_DEFS[b.type].model;
}

/** 建物の名前（聖堂は格の名前）。 */
export function nameOf(b: Pick<Building, 'type' | 'tier'>): string {
  return b.type === 'chapel' ? CHAPEL_TIER_NAMES[chapelTier(b)] : BUILD_DEFS[b.type].name;
}

/** 格ごとの丈夫さ（木の礼拝堂は石より壊れやすい）と、建て替えの資材と手間。 */
const CHAPEL_HP = [0, 400, 500, 1000] as const;
export const CHAPEL_UPGRADE: Record<number, { cost: Partial<Stock>; work: number }> = {
  [WOOD_CHAPEL]: { cost: { wood: 24 }, work: 60 },
  [STONE_CHAPEL]: { cost: { stone: 120, wood: 20 }, work: 300 },
};

/** 聖堂を格 t にする（丈夫さと戸口も格に合わせる）。傷みの割合は残す。 */
export function setChapelTier(b: Building, t: number): void {
  const worn = b.hp / b.maxHp;
  b.tier = t;
  b.maxHp = CHAPEL_HP[t];
  b.hp = Math.round(b.maxHp * worn);
  placeDoor(b);
}

/** 格ごとの聖堂の説明。 */
const CHAPEL_DESCS = ['', '木の十字架と祭壇の石。司祭がここで祈り、亡骸を弔う。屋根がなく、夜に籠もれない。人が増えれば礼拝堂が建つ。', '板壁の小さな礼拝堂。夜に籠もれ、鐘が吊られ、騎士が誓いを立てる。石より壊れやすい。豊かになれば石の聖堂に建て替える。'] as const;

/** 建物の説明（聖堂は格ごと）。 */
export function descOf(b: Pick<Building, 'type' | 'tier'>): string {
  return (b.type === 'chapel' && CHAPEL_DESCS[chapelTier(b)]) || BUILD_DEFS[b.type].desc;
}

/** 食料を納める所：倉庫・木の礼拝堂から上の聖堂・開拓者の荷車。立っているかは見ない。 */
export function isStore(b: Pick<Building, 'type' | 'tier'>): boolean {
  return b.type === 'storehouse' || b.type === 'handcart' || isHall(b);
}

/** 籠もれる・食料を納められる・鐘を吊る聖堂か（木の礼拝堂から。祈りの場ではできない）。立っているかは見ない。 */
export function isHall(b: Pick<Building, 'type' | 'tier'>): boolean {
  return b.type === 'chapel' && chapelTier(b) >= WOOD_CHAPEL;
}

/** 体の高さの境目（モデルのマス）。これより低い物には当たらない。 */
export const BODY_MIN_Z = 4;

/** 建物の体の外枠（ワールド座標、x1・y1 は含まない）。向き rot に回す前の枠（回して置く建物を囲む枠は bodyBox）。柵・石壁・門と、歩いて通れる建物には使わない。 */
export function bodyRect(b: Pick<Building, 'type' | 'x' | 'y' | 'w' | 'd' | 'variant' | 'tier'>): { x0: number; y0: number; x1: number; y1: number } {
  const rows = MODEL_DATA[modelOf(b)]?.body;
  if (!rows) return { x0: b.x - b.w / 2, y0: b.y - b.d / 2, x1: b.x + b.w / 2, y1: b.y + b.d / 2 };
  const [mw, md, x0, y0, x1, y1] = rows[Math.min(rows.length - 1, Math.max(0, b.variant ?? 0))];
  const S = BUILDING_SCALE;
  return { x0: b.x + (x0 - mw / 2) * S, y0: b.y + (y0 - md / 2) * S, x1: b.x + (x1 - mw / 2) * S, y1: b.y + (y1 - md / 2) * S };
}

/**
 * 戸口を置く：モデルの南面の外（歩けない建物は体の壁と軒の縁の外）を、向き rot に回した側。柵・門は真ん中。
 * 見張り台は梯子の下、柵の踏み台は村の内側になる（南の柵の踏み台を、柵の外から建てさせない）。聖堂は格が上がると置き直す。
 */
export function placeDoor(b: Building): void {
  if (isWall(b.type)) { b.doorX = b.x; b.doorY = b.y; return; }
  const r = BUILD_DEFS[b.type].walkable ? b.d / 2 + DOOR_OUT : bodyRect(b).y1 + DOOR_OUT - b.y;
  b.doorX = b.x - Math.sin(b.rot) * r;
  b.doorY = b.y + Math.cos(b.rot) * r;
}

/** 向き rot に回した w×d の物を囲む、軸に沿った枠の半分の幅と奥行き。 */
export function turnedHalf(w: number, d: number, rot: number): { hw: number; hd: number } {
  if (!rot) return { hw: w / 2, hd: d / 2 };
  const c = Math.abs(Math.cos(rot)), sn = Math.abs(Math.sin(rot));
  return { hw: (c * w + sn * d) / 2, hd: (sn * w + c * d) / 2 };
}

/** 建物の体を向き rot に回して、それを囲む軸に沿った枠（ワールド座標）。 */
export function bodyBox(b: Pick<Building, 'type' | 'x' | 'y' | 'w' | 'd' | 'variant' | 'rot'>): { x0: number; y0: number; x1: number; y1: number } {
  const r = bodyRect(b);
  if (!b.rot) return r;
  const { hw, hd } = turnedHalf(r.x1 - r.x0, r.y1 - r.y0, b.rot);
  // 体の中心が建物の中心からずれている分も、建物の向きに回す。
  const c = Math.cos(b.rot), sn = Math.sin(b.rot), ox = (r.x0 + r.x1) / 2 - b.x, oy = (r.y0 + r.y1) / 2 - b.y;
  const x = b.x + c * ox - sn * oy, y = b.y + sn * ox + c * oy;
  return { x0: x - hw, y0: y - hd, x1: x + hw, y1: y + hd };
}

/** 点から建物の体の縁までの距離（中なら 0）。回して建てた建物は、点を建物の向きに戻してから測る。 */
export function bodyDist(b: Pick<Building, 'type' | 'x' | 'y' | 'w' | 'd' | 'variant' | 'rot'>, x: number, y: number): number {
  const r = bodyRect(b);
  if (b.rot) {
    const c = Math.cos(b.rot), sn = Math.sin(b.rot), dx = x - b.x, dy = y - b.y;
    x = b.x + c * dx + sn * dy;
    y = b.y - sn * dx + c * dy;
  }
  const dx = Math.max(0, r.x0 - x, x - r.x1), dy = Math.max(0, r.y0 - y, y - r.y1);
  return Math.hypot(dx, dy);
}

export function isWall(t: BuildingType): boolean {
  return t === 'palisade' || t === 'palisade_gate' || t === 'stonewall' || t === 'stonewall_gate';
}

// 大工と見張りが何度も調べる建物を種類で分け、集落の一覧と同じ順に保つ。
// 建物の種類は建てた後は変わらず、Game.bOf の配列は追加・撤去や読み込み、昔の景色への切り替えで替わる。
// 進み具合や破損、柵の段などはその都度見る。
export interface BuildingGroups {
  walls: Building[];
  /** 付け柵の印は planIceFence が追加直後、最初に一覧を引く前に付け、撤去まで変わらない。 */
  winterWalls: Building[];
  others: Building[];
  towers: Building[];
  steps: Building[];
  houses: Building[];
  hasHedge: boolean;
  cart?: Building;
  smithy?: Building;
}
const groups = new WeakMap<Building[], BuildingGroups>();
export function groupBuildings(own: Building[]): BuildingGroups {
  const had = groups.get(own);
  if (had) return had;
  const list: BuildingGroups = { walls: [], winterWalls: [], others: [], towers: [], steps: [], houses: [], hasHedge: false };
  for (const b of own) {
    if (isWall(b.type) || b.type === 'wallstub') {
      list.walls.push(b);
      if (b.winter) list.winterWalls.push(b);
    } else list.others.push(b);
    switch (b.type) {
      case 'watchtower': list.towers.push(b); break;
      case 'fencestep': list.steps.push(b); break;
      case 'house': list.houses.push(b); break;
      case 'hedge': list.hasHedge = true; break;
      case 'handcart': list.cart ??= b; break;
      case 'smithy': list.smithy ??= b; break;
    }
  }
  groups.set(own, list);
  return list;
}

/** 歩行グリッドで線分として塞ぐ建物か（柵・石壁・門と、家ごとの垣）。垣は村の囲いではないので isWall に入れない。 */
export function isLine(t: BuildingType): boolean {
  return isWall(t) || t === 'hedge' || t === 'wallstub';
}

/** 落ちた町の跡か（片付けると消え、木と石が出る）。 */
export function isRemnant(t: BuildingType): boolean {
  return t === 'burnthouse' || t === 'wreckcart' || t === 'wallstub' || t === 'deadstock';
}
export type GateType = 'palisade_gate' | 'stonewall_gate';
export function isGate(t: BuildingType): t is GateType {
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

/** 墓地一つの区画の数。 */
export const GRAVE_SLOTS = 6;
