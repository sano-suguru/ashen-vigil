// 建てている建物の脇に積む資材の山（art/buildpile.ts）を置く所（設計書 §33 普請の見た目）。
import { SCAFFOLD_REACH } from '../art/scaffold';
import { PILE_DEPTH, PILE_LENGTH } from '../art/buildpile';
import { bodyBox, bodyRect } from '../game/buildings';
import type { Building } from '../game/types';

/** 山とほかの建物の間に空ける長さ。 */
const GAP = 3;

type Spot = { x: number; y: number };

/**
 * 資材の山を置く所。山は建物の向きに回して描くので、建物の手元の座標（模型の南が正面）で決めて回す。
 *
 * 足場のない建物（家ははしごだけ）は、戸口（建物の向きに回した正面の外）の少し先の脇に置く。
 *
 * 足場を組む建物では、足場が壁の外へ張り出して戸口の前まで来るので、山を足場の外まで離す（柱と板の間に埋もれて見えないように）。
 * どの面に足場を組むかはカメラの向きで替わるが、山はカメラを回しても動かないよう、どの面の足場からも離す。
 * 離すと隣の建物や柵に掛かりやすいので、正面の右・左、右の脇・左の脇の順に、ほかの建物の体に掛からない所を選ぶ。
 * どこも塞がっていれば、足場のない建物と同じ戸口の脇に置く（足場に埋もれても、隣の屋根や柵の上に積むよりよい）。
 */
export function pileSpot(b: Building, scaffolded: boolean, others: readonly Building[]): Spot {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const at = (lx: number, ly: number): Spot => ({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c });
  const door = (b.doorY - b.y) * c - (b.doorX - b.x) * s;
  const near = at(b.w * 0.32, door + 5);
  if (!scaffolded) return near;
  const body = bodyRect(b);
  const x0 = body.x0 - b.x, x1 = body.x1 - b.x, y1 = body.y1 - b.y;
  const front = y1 + SCAFFOLD_REACH + PILE_DEPTH / 2 + 1;
  const side = SCAFFOLD_REACH + PILE_LENGTH / 2 + 1;
  const beside = y1 - PILE_DEPTH / 2;
  const tries: [number, number][] = [[b.w * 0.32, front], [-b.w * 0.32, front], [x1 + side, beside], [x0 - side, beside]];
  for (const [lx, ly] of tries) if (!blocked(b, lx, ly, others)) return at(lx, ly);
  return near;
}

/** 手元の座標 (lx, ly) に置いた山（と GAP）が、ほかの建物の体に掛かるか。 */
function blocked(b: Building, lx: number, ly: number, others: readonly Building[]): boolean {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  const hl = PILE_LENGTH / 2 + GAP, hd = PILE_DEPTH / 2 + GAP;
  // 回した山を囲む、軸に沿った枠。
  const ex = Math.abs(c) * hl + Math.abs(s) * hd, ey = Math.abs(s) * hl + Math.abs(c) * hd;
  const x = b.x + lx * c - ly * s, y = b.y + lx * s + ly * c;
  for (const o of others) {
    if (o === b || Math.abs(o.x - x) > 200 || Math.abs(o.y - y) > 200) continue;
    const r = bodyBox(o);
    if (x + ex > r.x0 && x - ex < r.x1 && y + ey > r.y0 && y - ey < r.y1) return true;
  }
  return false;
}
