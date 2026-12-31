// 壁の置き方：近くの壁の端へ、端どうしでつなぐ。マウスの向きへ折れ線を延ばしていける。
import type { Game } from './game';
import type { BuildKind, Structure } from './types';
import { BUILDS } from './builds';
import { footprint } from './footprint';

export const wallHalf = (kind: BuildKind): number => { const d = BUILDS[kind], f = footprint(`${d.model}:${d.variant}`); return f ? (f.w * f.s) / 2 : 36; };
const ends = (b: Structure): [number, number][] => { const h = wallHalf(b.kind), c = Math.cos(b.rot) * h, s = Math.sin(b.rot) * h; return [[b.x + c, b.y + s], [b.x - c, b.y - s]]; };
export function snapWall(g: Game, kind: BuildKind, x: number, y: number, rot: number, moving?: Structure): { x: number; y: number; rot: number } | null {
  const h = wallHalf(kind);
  let best: { x: number; y: number; rot: number } | null = null, bd = h + 26;
  for (const b of g.structs) if (b !== moving && BUILDS[b.kind].walls && Math.hypot(b.x - x, b.y - y) < h * 2 + 60) for (const [ex, ey] of ends(b)) {
    const d = Math.hypot(x - ex, y - ey);
    if (d > bd || Math.hypot(x - b.x, y - b.y) < wallHalf(b.kind) * 0.9) continue;
    bd = d; const a = d < 6 ? rot : Math.atan2(y - ey, x - ex); best = { x: ex + Math.cos(a) * (h - 2), y: ey + Math.sin(a) * (h - 2), rot: a };
  }
  return best;
}
