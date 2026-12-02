// 地面に散らす飾りの小物（草むら・石・骨。設計書 §10）。当たらず、調べられず、保存もしない。
// 置き場所の候補は世界の種と座標だけで決まり、何を置くか（置かないか）は、その時の地面・建物・穢れ・焦げ跡で毎回決める。
// こうして、集落が建てば消え、陥落して荒れ地になれば骨や石に変わり、穢れれば草が枯れて見える。
import { World, REGROW_DAYS, G_GRASS, G_ROAD, G_FOREST, G_GRAVE, G_RUIN, G_VILLAGE, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD, N_FREE, N_BUILDING, N_WALL, N_GATE } from '../world/world';
import { CELL, GRID_W, GRID_H } from '../game/constants';
import { hash2 } from '../core/rng';

export type DecorName = 'tuft' | 'stones' | 'bonebits';

export interface Decor {
  name: DecorName;
  variant: number;
  x: number;
  y: number;
  /** モデルの向き（カメラの角度に足す）。 */
  rot: number;
}

/** 候補を置く升目の大きさと、升目ごとの候補の数。 */
export const DECOR_CELL = 48;
const PER_CELL = 6;

/** 地面ごとの、候補に草むら・石・骨を置く割合（足して 1 未満。残りは何も置かない）。 */
const ODDS: Record<number, [number, number, number]> = {
  [G_GRASS]: [0.5, 0.05, 0],
  [G_FOREST]: [0.55, 0.05, 0],
  [G_SWAMP]: [0.6, 0.02, 0],
  [G_FIELD]: [0.1, 0.05, 0],
  [G_ROAD]: [0, 0.03, 0],
  [G_GRAVE]: [0.25, 0.1, 0.12],
  [G_BATTLE]: [0.15, 0.12, 0.2],
  [G_RUIN]: [0, 0.15, 0.1],
  [G_WASTE]: [0, 0.2, 0.08],
  [G_ROCK]: [0.08, 0.45, 0],
  // 集落の中は壁ぎわと隅だけ（下の決まり）。
  [G_VILLAGE]: [0.5, 0.2, 0],
};

/**
 * 升目 (cx, cy) の飾りを out に足す。
 * 集落の中（村の地面）では、建物・柵の際（2 升以内）の空いた所だけに置き、門のそば・開けた真ん中・道には置かない
 * （人の通る所は踏み固められている）。壺・木箱・骨は置かない（調べられる壺・木箱と紛れないように）。
 */
export function decorIn(world: World, cx: number, cy: number, out: Decor[]): void {
  const seed = world.seed + 7001;
  for (let k = 0; k < PER_CELL; k++) {
    const x = (cx + hash2(cx * 16 + k, cy, seed)) * DECOR_CELL, y = (cy + hash2(cx, cy * 16 + k, seed + 1)) * DECOR_CELL;
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    if (gx < 2 || gy < 2 || gx >= GRID_W - 2 || gy >= GRID_H - 2) continue;
    const gi = gx + gy * GRID_W;
    if (world.nav[gi] !== N_FREE) continue;
    const g = world.ground[gi];
    const odds = ODDS[g];
    if (!odds) continue;
    if (g === G_VILLAGE && !byWall(world, gx, gy)) continue;
    const r = hash2(cx * 31 + k, cy * 17 - k, seed + 2);
    let name: DecorName;
    if (r < odds[0]) name = 'tuft';
    else if (r < odds[0] + odds[1]) name = 'stones';
    else if (r < odds[0] + odds[1] + odds[2]) name = 'bonebits';
    else continue;
    const v = (hash2(k, cx + cy * 7, seed + 3) * 12) | 0;
    let variant = name === 'tuft' ? v % 4 : v % 3;
    if (name === 'tuft') {
      if (scorched(world, x, y)) continue;
      // 穢れた地面の上では、半分ほどが枯れ落ち、残りは枯れた色。
      if (world.blights.length && world.blightAt(x, y)) {
        if (v % 2) continue;
        variant = 4 + ((v >> 1) % 2);
      }
    }
    out.push({ name, variant, x, y, rot: hash2(k, cx - cy, seed + 4) * Math.PI * 2 });
  }
}

/** 建物・柵の際（2 升以内）で、門のそばではないか。 */
function byWall(world: World, gx: number, gy: number): boolean {
  let wall = false;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const n = world.nav[gx + dx + (gy + dy) * GRID_W];
      if (n === N_GATE) return false;
      if (n === N_BUILDING || n === N_WALL) wall = true;
    }
  return wall;
}

/** 焦げ跡の上で、まだ草が戻っていないか。 */
function scorched(world: World, x: number, y: number): boolean {
  for (const s of world.scorches) {
    if (Math.abs(x - s.x) > s.r || Math.abs(y - s.y) > s.r) continue;
    if ((x - s.x) ** 2 + (y - s.y) ** 2 < s.r * s.r && s.age < REGROW_DAYS) return true;
  }
  return false;
}
