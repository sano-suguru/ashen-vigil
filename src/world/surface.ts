// 地面の種類と、地面の描画・規則が同じ形で使う縁の決まり（焦げ跡・穢れ・守られた所）。
import { valueNoise, fbm, RowFbm, RowNoise, BandNoise } from '../core/rng';
import { CELL, GRID_W } from '../game/constants';

/** 水の浅さ（water.shoal）がこれを超えると歩いて入れる。 */
export const SHOAL_WALK = 0.5;
/** 渇水の時に歩いて入れる浅さ。 */
export const SHOAL_LOW = 0.3;
/** 渇水の時に干上がる浅さ。 */
export const SHOAL_DRY = 0.66;

/** 川に架かる橋。 */
export interface Bridge { x: number; y: number; ang: number; half: number; kind: 'log' | 'wood' | 'stone'; river: number; i: number }
/** 真ん中の落ちた大橋。 */
export interface BrokenBridge { x: number; y: number; ang: number; half: number }
/** 穢れの広がり。 */
export interface Blight { x: number; y: number; r: number }
/** 焦げ跡。age は焼けてからの日数。 */
export interface Scorch { x: number; y: number; r: number; age: number; regrow?: boolean }

export const G_GRASS = 0, G_ROAD = 1, G_FOREST = 2, G_WATER = 3, G_GRAVE = 4, G_RUIN = 5, G_VILLAGE = 6, G_FORD = 7, G_BRIDGE = 8;
/** 第4段階の土地の地面。沼・灰の荒野・岩場・古戦場・古い畑の跡。 */
export const G_SWAMP = 9, G_WASTE = 10, G_ROCK = 11, G_BATTLE = 12, G_FIELD = 13;
/** 石畳（聖都の通りと広場。試作）。 */
export const G_PAVE = 14;
/** 白い敷石（聖都の聖域の台の上。下の町の擦り減った灰色の石畳と色で分ける。試作）。 */
export const G_HOLY = 15;
/** 古い街道：草に埋もれかけた、踏み固められた土の筋。 */
export const G_OLDROAD = 16;
/** 耕された畑（聖都のまわりの人の土地）：畝の筋に作物が並ぶ、手入れの行き届いた土。捨てられた畑の跡（G_FIELD）と分ける。 */
export const G_TILLED = 17;
/** 農地のうち、この値を超える所が古い畑の跡になる（fieldNoise）。 */
export const FIELD_AT = 0.6;
/** 古い畑の跡の広がりを決めるノイズ（0..1）。地面の描画も、畝を畑の縁で薄れさせるのに同じ値を使う。 */
export function fieldNoise(x: number, y: number, seed: number): number {
  return fbm(x / FIELD_SCALE, y / FIELD_SCALE, seed + 33, 3);
}
const FIELD_SCALE = 260;
/** fieldNoise と同じ値を、一行ずつ走るループで速く引く（at に x・y をそのまま渡す）。 */
export function fieldNoiseRow(seed: number): { at(x: number, y: number): number } {
  const f = new RowFbm(seed + 33, 3);
  return { at: (x, y) => f.at(x / FIELD_SCALE, y / FIELD_SCALE) };
}

/** 地面を塗る時の3段の fbm。マスの中心の値を行ごとに求め、必要な所だけ3段を合わせる。
 * CELL も周波数も2のべき乗なので、マス単位に直しても元と同じ座標になる。 */
export function groundNoise(seed: number, scale: number) {
  const low = new BandNoise(seed, scale / CELL, 0.5, GRID_W);
  const mid = new BandNoise(seed + 101, scale / CELL / 2, 0.5, GRID_W);
  const high = new BandNoise(seed + 202, scale / CELL / 4, 0.5, GRID_W);
  return {
    setRow(gy: number) { low.row(gy + 0.5); mid.row(gy + 0.5); high.row(gy + 0.5); },
    at(gx: number) { return (low.out[gx] * 0.5 + mid.out[gx] * 0.25 + high.out[gx] * 0.125) / 0.875; },
  };
}

/** グリッドの通行状態。 */
export const N_FREE = 0, N_BLOCK = 1, N_BUILDING = 2, N_WALL = 3, N_GATE = 4;

/**
 * 川の様子：ふだん・増水（浅瀬が渡れない）・凍結（どこでも渡れる）・
 * 渇水（夏。水が引いて浅く入れる所が広がる）・凍り始め（冬の初め。岸の縁だけ凍って歩け、真ん中は流れていて渡れない）。
 */
export type RiverMode = 'normal' | 'flood' | 'frozen' | 'low' | 'icing';

/** 焦げた地面に草が戻りきるまでの日数。 */
export const REGROW_DAYS = 8;
/** 焦げ跡の縁は半径の 0.8〜1.2 倍で揺れる。描く・焼き直す範囲は、半径のこの倍まで取る（チャンクの境で直線に切れないように）。 */
export const SCORCH_REACH = 1.2;
/** 焦げ跡の、この点での縁の半径（地面のテクスチャと、草むらを隠すかの判断で同じ形にする）。 */
export function scorchEdge(x: number, y: number, s: { r: number }, seed: number): number {
  return s.r * (2 - SCORCH_REACH + valueNoise(x / 9, y / 9, seed + 95) * (SCORCH_REACH - 1) * 2);
}
/** 焦げ跡の揺れた縁が、この四角（地面のチャンクなど）にかかり得るか。 */
export function scorchTouches(s: { x: number; y: number; r: number }, x0: number, y0: number, x1: number, y1: number): boolean {
  const R = s.r * SCORCH_REACH;
  return s.x + R > x0 && s.x - R < x1 && s.y + R > y0 && s.y - R < y1;
}

// 穢れの広がりの縁の揺れ（半径に対する割合）。大きなうねりから細かい段まで重ねる。
const BL_OCT = [[150, 0.36], [62, 0.24], [24, 0.14], [8, 0.06]] as const; // [ノイズの大きさ, 揺れ幅]
const BL_SPOT = 0.12, BL_HOLE = 0.16; // 縁の外の飛び地のしみ・縁の内の抜けた所の深さ
const BL_OUT = BL_OCT.reduce((s, o) => s + o[1] / 2, 0) + BL_SPOT;
const BL_IN = BL_OCT.reduce((s, o) => s + o[1] / 2, 0) + BL_HOLE;
// 穢れの入らない所（生きている集落の柵の内側）の縁の揺れ。決まった半径より外へだけ、SAFE_OUT まで揺らす（内へは揺らさないので、柵のまわりの畑には今までどおり入らない）。
const SAFE_OCT = [[120, 0.5], [44, 0.3], [14, 0.2]] as const; // [ノイズの大きさ, 揺れの割合（足して 1）]
/** 穢れの入らない所の縁が、決まった半径からどこまで外へ揺れるか。 */
export const SAFE_OUT = 110;

/**
 * 穢れの入らない所からの、点 (x, y) の距離（ワールド単位。負なら内）。縁は決まった半径から外へだけ、ノイズを重ねて揺らす。
 * 穢れの縁と同じく、きれいな円の弧で穢れを切らないため。地面（描画）と blightAt の両方がこれを使う。
 * 重ねたノイズは真ん中寄りの値になりやすく、そのままでは揺れが小さく円に見えるので、0〜1 の全体に引き伸ばす。
 * 揺れの届く所より十分外では、ノイズを振らずにおおよその値を返す（その時は、30 以上であることだけが確か）。
 */
export function safeDepth(x: number, y: number, z: { x: number; y: number; r: number }, seed: number, n?: readonly RowNoise[]): number {
  const dx = x - z.x, dy = y - z.y;
  const d = Math.sqrt(dx * dx + dy * dy) - z.r;
  if (d <= 0) return d;
  if (d >= SAFE_OUT + 30) return d - SAFE_OUT;
  let j = 0;
  for (let i = 0; i < 3; i++) { const sc = SAFE_OCT[i][0]; j += (n ? n[i].at(x / sc, y / sc) : valueNoise(x / sc, y / sc, seed + 211 + i)) * SAFE_OCT[i][1]; }
  j = Math.min(1, Math.max(0, (j - 0.5) * 2.4 + 0.5));
  return d - j * SAFE_OUT;
}

/** 穢れの広がりの縁が、半径の何倍まで外へ揺れるか。地面を焼く時やチャンクごとに拾う時は、ここまでを見る。 */
export const BLIGHT_REACH = 1 + BL_OUT;
/**
 * 穢れの縁の外で、草が枯れかけた塊が疎らに散る遠さ（縁から。穢れた場所の手前の野）。縁のすぐ外の黄ばんだ帯より外まで、
 * 外へ行くほど疎らに薄くなる。地面を焼き直す範囲は、縁の揺れの外にこれを足した所まで。
 */
export const WITHER_FAR = 200;

/**
 * 穢れの広がりの、点 (x, y) での深さ（ワールド単位。正なら穢れの内で、おおよそ縁からの距離。負なら外で、縁までのおおよその距離）。
 * 縁は大きなうねりから細かい段までノイズを重ねて揺らし、縁の外に飛び地のしみ、縁の内に抜けた所を作る。輪郭は千切れて見え、きれいな円にしない。
 * 地面の穢れた土（描画）と、穢れた地面の上か（blightAt：畑・枯れた木と草むら）の両方がこれを使い、大きな形がずれないようにする。
 * ただし描画は縁の前後 22 で穢れた土と草地を塊ごとにまぜるので、その幅の中では、穢れた土のしみの上の木が生きていたり、草の島の上の木が枯れていたりする（blightAt は depth > 0 で決める）。
 * 深さが lo 以下・hi 以上と決まった所で、残りのノイズを振らずに返す（重いループの中で使うため）。返す値はその時、lo 以下・hi 以上であることだけが確か。
 */
export function blightDepth(x: number, y: number, b: { x: number; y: number; r: number }, seed: number, lo: number, hi: number, n?: readonly RowNoise[]): number {
  const r = b.r, dx = x - b.x, dy = y - b.y;
  let d = r - Math.sqrt(dx * dx + dy * dy);
  let up = BL_OUT * r, down = BL_IN * r; // まだ振っていない揺れで、上へ・下へ動ける幅
  for (let i = 0; i < 4; i++) {
    if (d + up <= lo || d - down >= hi) return d;
    const s = BL_OCT[i][0], a = BL_OCT[i][1] * r;
    d += ((n ? n[i].at(x / s, y / s) : valueNoise(x / s, y / s, seed + 191 + i)) - 0.5) * a;
    up -= a / 2; down -= a / 2;
  }
  if (d + up <= lo || d - down >= hi) return d;
  // 飛び地のしみ：ところどころ、縁の外へ小さな塊が飛ぶ。抜けた所：縁の近くで、黒い地面がところどころ抜ける。
  // 一つのノイズの高い所をしみ、低い所を抜けた所にする（負荷を抑えるため）。
  const sp = n ? n[4].at(x / 22, y / 22) : valueNoise(x / 22, y / 22, seed + 195);
  if (sp > 0.64) d += ((sp - 0.64) / 0.36) * BL_SPOT * r;
  else if (sp < 0.34) d -= ((0.34 - sp) / 0.34) * BL_HOLE * r;
  return d;
}

/**
 * 穢れの縁（blightDepth）と穢れの入らない所の縁（safeDepth）のノイズを、点を左から右へ順に引くループで速く引くヘルパー（値は同じ）。
 * 縁のノイズは穢れごと・場所ごとに変わらないので、一組を同じ帯のすべての穢れ・場所に使ってよい。
 */
export const blightNoises = (seed: number): RowNoise[] => [191, 192, 193, 194, 195].map((k) => new RowNoise(seed + k));
export const safeNoises = (seed: number): RowNoise[] => [211, 212, 213].map((k) => new RowNoise(seed + k));

