// 坂に立つ柵・石壁・柵の踏み台を、長さの向きに切って、切れごとにその所の地面に立てる（art/models.ts の cutPiece・模型の wallpiece）。
// 一枚の絵は足元の一点の高さに描くので、坂の上では高い側の端が手前の地面に沈み、一直線に切り落とされて見えた。
// 輪に沿って長く続く物なので、家のように土台にならすと、輪に沿って段と土手が続いてしまう。
import { PIECE_BASES, PIECE_COUNTS, pieceSpan, pieceRange, type PieceBase } from '../art/models';
import type { BuildingType } from '../game/types';

/** 一切れの中で許す地面の高さの差（ワールドの単位）。これより大きく違う所は、もっと細かく切る。手前の地面に沈む分の上限になる。 */
export const PIECE_RISE = 4;

// 土台を選ぶ繰り返し（lift.ts の padsKey）から毎フレーム建物の数だけ呼ばれるので、読み込んだ値を手元に写しておく。
const BASES: ReadonlySet<string> = new Set(PIECE_BASES);

/** 長さの向きに切って立てる物か。門は開け閉めの絵の柱と戸がずれるので切らず、土台にならす。 */
export function pieceBase(t: BuildingType): PieceBase | null {
  return BASES.has(t) ? (t as PieceBase) : null;
}

/**
 * base を (x, y) に向き rot で立てる時の、模型の幅 w（ボクセル）の物を切る数と、切れの真ん中。lift は地面の見た目の高さ。
 * 物の端から端までの地面の高さの差から、どの切れの中でも差が PIECE_RISE に収まる数を選ぶ（平らな所では切らない。
 * 選べる数で収まらない急な坂では、いちばん細かく切る）。
 */
/** 切り方：切る数と、切れの真ん中（at は継ぎ目を重ねた切れ、tight は重ねない切れ。art/models.ts の pieceRange）。 */
export type Pieces = { n: number; at: { x: number; y: number }[]; tight: { x: number; y: number }[] };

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
 * 杭と縄の一辺（真ん中 (x, y)・向き rot・長さ len）を、坂では短い辺に分ける数。どの短い辺の中でも地面の高さの差が PIECE_RISE に
 * 収まる、いちばん少ない数（短い辺の長さが ROPE_MIN を切るほどの急な坂では、そこで止める）。分けた辺は、それぞれの真ん中の地面に描く。
 * 縄の模型は辺の長さに合わせて組むので、柵と違って模型を切らずに、短い辺として組み直す。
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
