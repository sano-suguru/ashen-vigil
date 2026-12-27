// 地面の種類と、地面の描画・規則が同じ形で使う縁の決まり（焦げ跡など）。
import { valueNoise, fbm } from '../core/rng';

/** 水の浅さ（water.shoal）がこれを超えると歩いて入れる。 */
export const SHOAL_WALK = 0.5;

/** 川に架かる橋。 */
export interface Bridge { x: number; y: number; ang: number; half: number; kind: 'log' | 'wood' | 'stone'; broad?: boolean; river: number; i: number }
/** 焦げ跡。age は焼けてからの日数。 */
export interface Scorch { x: number; y: number; r: number; age: number }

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
/**
 * 地下の床。床の材は、そこを掘った者と使い方で決まる：踏み固めた土に根の張る床、泥水の上に渡した濡れた板、のみ跡の残る切り岩、
 * 模様を敷いた石、煉瓦。G_DEEP は掘っていない所の、壁の上の面（床の形が読めるよう、どの床よりも暗い）。
 */
export const G_EARTH = 18, G_PLANK = 19, G_HEWN = 20, G_MOSAIC = 21, G_BRICK = 22, G_DEEP = 23;
/** 農地のうち、この値を超える所が古い畑の跡になる（fieldNoise）。 */
export const FIELD_AT = 0.6;
/** 古い畑の跡の広がりを決めるノイズ（0..1）。地面の描画も、畝を畑の縁で薄れさせるのに同じ値を使う。 */
export function fieldNoise(x: number, y: number, seed: number): number {
  return fbm(x / FIELD_SCALE, y / FIELD_SCALE, seed + 33, 3);
}
const FIELD_SCALE = 260;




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
