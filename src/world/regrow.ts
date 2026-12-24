// 主が倒れた後の再生。枯れ木に葉が戻り、草と若木が生え、荒れた地面が草に覆われ、残った物は朽ちていく。
// 遊ぶ区画とタイムラプスが、同じ決まりで姿を決める。
import type { Zone } from './zone';
import { FREE } from './zone';
import { hash2 } from '../core/rng';
import { G_BATTLE, G_FIELD, G_GRASS, G_OLDROAD, G_ROCK, G_RUIN, G_TILLED, G_WASTE } from './surface';
import { CELL, WORLD_W } from '../game/constants';

/** 広葉樹の季節の姿の番号（art/models.ts の treeVariant と同じ並び）。 */
export const leafed = (base: number, season: number): number => 8 + (base % 3) + season * 8;
/** 草に戻る、荒れた地面。 */
const POOR = new Set<number>([G_WASTE, G_BATTLE, G_FIELD, G_TILLED, G_ROCK, G_RUIN, G_OLDROAD]);
const COLS = WORLD_W / CELL;
/** 芽生える所。先に全部を隠して置き、進むにつれて見せる。描く物の一覧は区画に入った時に決まるため。 */
export function seedlings(z: Zone, x: number, y: number, r: number): void {
  for (let i = 0; i < 900; i++) {
    const a = hash2(i, 1, z.seed) * 6.283, d = Math.sqrt(hash2(i, 2, z.seed)) * r, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, k = z.cellOf(px, py), h = hash2(i, 3, z.seed);
    if (z.nav[k] !== FREE || z.spots.some((s) => Math.hypot(s.x - px, s.y - py) < 40)) continue;
    // 通る所には、踏んで歩ける草と花だけを生やす。
    const kind = h < 0.86 ? 'tuft' : 'herb';
    z.decor.push({ kind, variant: Math.floor(hash2(i, 4, z.seed) * (kind === 'tuft' ? 6 : 2)), x: px, y: py, r: 0, rot: 0, hidden: true, born: 0.1 + hash2(i, 5, z.seed) * 0.8 });
  }
}
/** 再生を k（0〜1）まで進める。(x, y) から離れた所ほど遅い。 */
export function regrow(z: Zone, x: number, y: number, r: number, k: number, season = 1, soil = true): void {
  const late = (px: number, py: number): number => 0.55 * Math.min(1, Math.hypot(px - x, py - y) / r);
  z.props.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.y - y); if (d > r) return;
    const t = late(p.x, p.y) + hash2(i, 7, z.seed) * 0.4;
    if (p.kind === 'tree' && (p.variant <= 2 || p.variant >= 5)) { if (k > t) p.variant = leafed(p.variant >= 8 ? p.variant & 7 : i, season); }
  });
  for (const q of z.decor) if (q.born !== undefined) q.hidden = k < Math.min(0.98, q.born * 0.5 + late(q.x, q.y));
  if (!soil) return;
  // 荒れた地面は、斑に草へ戻る。
  const n = Math.ceil(r / CELL), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const gx = cx + i, gy = cy + j; if (gx < 0 || gy < 0 || gx >= COLS || gy >= COLS || i * i + j * j > n * n) continue;
    const c = gx + gy * COLS, g = z.ground[c]; if (!POOR.has(g)) continue;
    if (k > late(gx * CELL, gy * CELL) + hash2(gx >> 3, gy >> 3, z.seed + 9) * 0.4) { z.ground[c] = G_GRASS; x0 = Math.min(x0, gx); y0 = Math.min(y0, gy); x1 = Math.max(x1, gx); y1 = Math.max(y1, gy); }
  }
  if (x1 >= 0) z.groundDirty.push({ x0: x0 * CELL, y0: y0 * CELL, x1: (x1 + 1) * CELL, y1: (y1 + 1) * CELL });
}
