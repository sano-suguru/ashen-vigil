// 坂に立つ柵・石壁・柵の踏み台を、長さの向きに切って、切れごとにその所の地面に立てる（art/models.ts の wallPiece）。
// 一枚の絵は足元の一点の高さに描くので、坂の上では高い側の端が手前の地面に沈み、一直線に切り落とされて見えた。
// 輪に沿って長く続く物なので、家のように土台にならすと、輪に沿って段と土手が続いてしまう。
import { PIECE_BASES, PIECE_COUNTS, pieceSpan, type PieceBase } from '../art/models';
import type { BuildingType } from '../game/types';

/** 一切れの中で許す地面の高さの差（ワールドの単位）。これより大きく違う所は、もっと細かく切る。手前の地面に沈む分の上限になる。 */
export const PIECE_RISE = 4;

/** 長さの向きに切って立てる物か。門は開け閉めの絵の柱と戸がずれるので切らず、土台にならす。 */
export function pieceBase(t: BuildingType): PieceBase | null {
  return (PIECE_BASES as readonly string[]).includes(t) ? (t as PieceBase) : null;
}

/**
 * base を (x, y) に向き rot で立てる時の、模型の幅 w（ボクセル）の物を切る数と、切れの真ん中。lift は地面の見た目の高さ。
 * 物の端から端までの地面の高さの差から、どの切れの中でも差が PIECE_RISE に収まる数を選ぶ（平らな所では切らない。
 * 選べる数で収まらない急な坂では、いちばん細かく切る）。
 */
export function wallPieces(base: PieceBase, lift: (x: number, y: number) => number, x: number, y: number, rot: number, w: number, scale: number): { n: number; at: { x: number; y: number }[] } {
  const c = Math.cos(rot), s = Math.sin(rot), half = (w * scale) / 2;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 16; i++) {
    const t = -half + (i / 16) * 2 * half, h = lift(x + c * t, y + s * t);
    if (h < lo) lo = h;
    if (h > hi) hi = h;
  }
  const rise = hi - lo;
  const counts = PIECE_COUNTS[base], n = counts.find((k) => rise / k <= PIECE_RISE) ?? counts[counts.length - 1];
  const at: { x: number; y: number }[] = [];
  for (let p = 0; p < n; p++) {
    const [x0, x1] = pieceSpan(w, n, p), t = ((x0 + x1) / 2 - w / 2) * scale;
    at.push({ x: x + c * t, y: y + s * t });
  }
  return { n, at };
}
