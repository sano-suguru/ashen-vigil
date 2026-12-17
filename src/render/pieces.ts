// 坂に立つ柵・石壁・柵の踏み台を、長さの向きに切って、切れごとにその所の地面に立てる（art/models.ts の cutPiece・モデルの wallpiece）。
// 石壁の内側の石段は地面でなく隣の壁の切れの高さに立て、石段と通路の上の者もその高さに描く（stairParts・onWallZ）。
// 一枚のスプライトは足元の一点の高さに描くので、坂の上では高い側の端が手前の地面に沈み、一直線に切り落とされて見えた。
// 輪に沿って長く続く物なので、家のように土台にならすと、輪に沿って段と土手が続いてしまう。
import { PIECE_BASES, PIECE_COUNTS, MODEL_W, pieceSpan, pieceRange, pieceVariant, type PieceBase, type ModelName } from '../art/models';
import type { BuildingType } from '../game/types';

/** 一切れの中で許す地面の高さの差（ワールドの単位）。これより大きく違う所は、もっと細かく切る。手前の地面に沈む分の上限になる。 */
export const PIECE_RISE = 4;

// 土台を選ぶループ（lift.ts の padsKey）から毎フレーム建物の数だけ呼ばれるので、import した値をローカル変数にコピーしておく。
const BASES: ReadonlySet<string> = new Set(PIECE_BASES);

/** 長さの向きに切って立てる物か。門は開け閉めのスプライトの柱と戸がずれるので切らず、土台にならす。 */
export function pieceBase(t: BuildingType): PieceBase | null {
  return BASES.has(t) ? (t as PieceBase) : null;
}

/** 切り方：切る数と、切れの真ん中（at は継ぎ目を重ねた切れ、tight は重ねない切れ。art/models.ts の pieceRange）。 */
export type Pieces = { n: number; at: { x: number; y: number }[]; tight: { x: number; y: number }[] };

/**
 * base を (x, y) に向き rot で立てる時の、モデルの幅 w（ボクセル）の物を切る数と、切れの真ん中。lift は地面の見た目の高さ。
 * 物の端から端までの地面の高さの差から、どの切れの中でも差が PIECE_RISE に収まる数を選ぶ（平らな所では切らない。
 * 選べる数で収まらない急な坂では、いちばん細かく切る）。
 */
export function wallPieces(base: PieceBase, lift: (x: number, y: number) => number, x: number, y: number, rot: number, w: number, scale: number): Pieces {
  const c = Math.cos(rot), s = Math.sin(rot);
  // 地面の高さを、切れ目の上と切れの中で測る（どの数で切っても切れ目に点が来るよう、ボクセルの列ごとに）。
  const h: number[] = [];
  for (let i = 0; i <= w; i++) { const t = (i - w / 2) * scale; h.push(lift(x + c * t, y + s * t)); }
  // 段のある所（土台の縁・崖の台の縁）では、高さの差が一つの切れに寄るので、切れごとに確かめる。
  const fits = (n: number) => {
    for (let p = 0; p < n; p++) {
      const [x0, x1] = pieceSpan(w, n, p);
      let lo = Infinity, hi = -Infinity;
      for (let i = x0; i <= x1; i++) { lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
      if (hi - lo > PIECE_RISE) return false;
    }
    return true;
  };
  const counts = PIECE_COUNTS[base], n = counts.find(fits) ?? counts[counts.length - 1];
  // 焼いた切れの真ん中に置く（継ぎ目を重ねるために延ばした列の分だけ、等分した所からずれる）。
  const centre = (tight: boolean) => Array.from({ length: n }, (_, p) => {
    const [x0, x1] = n > 1 ? pieceRange(base, n, p, tight) : [0, w], t = ((x0 + x1) / 2 - w / 2) * scale;
    return { x: x + c * t, y: y + s * t };
  });
  return { n, at: centre(false), tight: centre(true) };
}

/**
 * 長さ w（ボクセル）の物を n に切った時、(x, y) に向き rot で立つ物の、(px, py) を受け持つ切れの番号（長さの向きに測る）。
 * 切れ目の上では -x 側の切れ：石壁の真ん中の切れ目は、石段の上の端が着く所（そこは壁の真ん中から向きを足して求めるので、
 * 計算の誤差で切れ目を越えても -x 側にする）。
 */
export function pieceAt(n: number, w: number, scale: number, x: number, y: number, rot: number, px: number, py: number): number {
  const u = ((px - x) * Math.cos(rot) + (py - y) * Math.sin(rot)) / scale + w / 2;
  for (let p = 0; p < n - 1; p++) if (u <= pieceSpan(w, n, p)[1] + 1e-6) return p;
  return n - 1;
}

/**
 * 石壁を n に切った時の、内側の石段（壁の -x の半分に沿い、壁の真ん中へ上る）の切れ。石段は壁の切れと同じ所で切り（石段の x は、
 * 壁の x の前半分と同じ）、切れ q は壁の切れ q と同じ高さに立てる：上の端が通路にぴったり着き、上る者の描く高さ（壁の切れの高さ）とも合う。
 * mid は石段の真ん中（game/watch.ts の stairOf）。返す所は、切れの真ん中（焼いた切れの真ん中）。
 */
export function stairParts(n: number, mid: { x: number; y: number }, rot: number, scale: number): { model: ModelName; v: number; x: number; y: number; wall: number }[] {
  const c = Math.cos(rot), s = Math.sin(rot), w = MODEL_W.wallstair, m = n >> 1;
  if (m <= 1) return [{ model: 'wallstair', v: 0, x: mid.x, y: mid.y, wall: 0 }];
  return Array.from({ length: m }, (_, q) => {
    const [x0, x1] = pieceRange('wallstair', m, q), t = ((x0 + x1) / 2 - w / 2) * scale;
    return { model: 'wallpiece', v: pieceVariant('wallstair', 0, m, q), x: mid.x + c * t, y: mid.y + s * t, wall: q };
  });
}

/** 長さの向きに立つ物の置き方（建物の x・y・向き・長さ）。 */
type Span = { x: number; y: number; rot: number; w: number };

/** 石壁 w（切り方 pc。切らない壁は null）の (px, py) の所の、壁の切れが立つ地面の高さ。石段と通路はこの高さに立つ。 */
function wallLift(pc: Pieces | null, lift: (x: number, y: number) => number, w: Span, scale: number, px: number, py: number): number {
  const at = pc ? pc.at[pieceAt(pc.n, Math.round(w.w / scale), scale, w.x, w.y, w.rot, px, py)] : w;
  return lift(at.x, at.y);
}

/**
 * 石壁 w の石段と通路の上の (x, y) にいる者を描く、その所の地面からの高さ。z は石段の下からの高さ（game/watch.ts の Perch）。
 * 石段も通路も壁の切れの高さに立つので、その高さに合わせる（その所の地面の高さのままだと、段から浮いたり沈んだりする）。
 * 登り口から石段の一段目に上がる間に、地面の高さから壁の切れの高さへ移る（登り口で跳ねない）。
 */
export function onWallZ(pc: Pieces | null, lift: (x: number, y: number) => number, w: Span, scale: number, x: number, y: number, z: number): number {
  if (z <= 0) return z;
  const k = Math.min(1, z / (STAIR_STEP * scale));
  return z + (wallLift(pc, lift, w, scale, x, y) - lift(x, y)) * k;
}
/** 石段の一段目の踏み面の高さ（ボクセル。art/models.ts の wallStair）。 */
const STAIR_STEP = 2;

/**
 * 杭と縄の一辺（真ん中 (x, y)・向き rot・長さ len）を、坂では短い辺に分ける数。どの短い辺の中でも地面の高さの差が PIECE_RISE に
 * 収まる、いちばん少ない数（短い辺の長さが ROPE_MIN を切るほどの急な坂では、そこで止める）。分けた辺は、それぞれの真ん中の地面に描く。
 * 縄のモデルは辺の長さに合わせて組むので、柵と違ってモデルを切らずに、短い辺として組み直す。
 */
export function ropeSplit(lift: (x: number, y: number) => number, x: number, y: number, rot: number, len: number): number {
  const c = Math.cos(rot), s = Math.sin(rot), m = Math.max(1, Math.ceil(len / 2.5));
  const h: number[] = [];
  for (let i = 0; i <= m; i++) { const t = (i / m - 0.5) * len; h.push(lift(x + c * t, y + s * t)); }
  const most = Math.max(1, Math.floor(len / ROPE_MIN));
  for (let k = 1; k < most; k++) {
    let ok = true;
    for (let p = 0; p < k && ok; p++) {
      const i0 = Math.floor((m * p) / k), i1 = Math.ceil((m * (p + 1)) / k);
      let lo = Infinity, hi = -Infinity;
      for (let i = i0; i <= i1; i++) { lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
      ok = hi - lo <= PIECE_RISE;
    }
    if (ok) return k;
  }
  return most;
}

/** 分けた短い辺の長さの下限（杭の間ほど。これより短く分けると杭ばかりが並ぶ）。 */
export const ROPE_MIN = 12;

/** 長さ len（整数）の辺を k に分けた、それぞれの辺の始めと終わり（辺の始めからの長さ。整数にして、継ぎ目に隙間を作らない）。 */
export function ropeSpans(len: number, k: number): [number, number][] {
  return Array.from({ length: k }, (_, i) => [Math.round((len * i) / k), Math.round((len * (i + 1)) / k)]);
}
