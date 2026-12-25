// 主の間を、画面で見た向きで組むための道具。
import { CAM_BASE } from '../../../game/constants';
import type { Build, Pt } from '../site';

/** p から、画面の右へ sx、手前へ sy の所（カメラの初めの向きで）。 */
export function onView(p: Pt, sx: number, sy: number): Pt { const c = Math.cos(CAM_BASE), s = Math.sin(CAM_BASE); return { x: p.x + sx * c + sy * s, y: p.y - sx * s + sy * c }; }
/** p から見た q が、画面でどこか。 */
export function seenFrom(p: Pt, q: Pt): { sx: number; sy: number } { const c = Math.cos(CAM_BASE), s = Math.sin(CAM_BASE), x = q.x - p.x, y = q.y - p.y; return { sx: x * c - y * s, sy: x * s + y * c }; }
/** 主の待つ所の手前に、燃え残りを置く。背の物より主の体を明るくしないと、同じ色の石や剣の前で姿が見えない。 */
export function footlight(b: Build, p: Pt): void { const q = onView(p, -34, 46); b.relic('ashbed', q.x, q.y); b.light(q.x, q.y, 175, 34); }
