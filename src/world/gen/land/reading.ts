import { footprint } from '../../../game/footprint';
import { CAM_BASE, CELL } from '../../../game/constants';
import type { Zone } from '../../zone';

/** 手記を読む位置に小岩が生えたり、櫃が重なることがある。通路と家具が決まった後、
 * 当の手記だけを少し寄せ、左右から手を伸ばせる幅と、手前の崖に隠れない場所を探す。
 * 物や敵を抽選し直すと、手記一枚の置き方でその先の敵や宝まで変わる。 */
export function layOutNotes(z: Zone): void {
  for (const s of z.spots) {
    if (s.kind !== 'note') continue;
    const start = z.near(s.x, s.y, 5, 40);
    const fixtures = [...z.spots.filter(p => p !== s), ...z.portals];
    const pieces = z.pots.filter(p => Math.abs(p.x - s.x) < 110 && Math.abs(p.y - s.y) < 110);
    // 高い物を壁越しに動かすより、手を伸ばせる側で背後に隠れない位置を探す。
    const tall: { x: number; y: number; r: number }[] = [];
    for (const p of z.props) {
      if (p.hidden || p.low || p.kind === 'cliff' || Math.abs(p.x - s.x) > 230 || Math.abs(p.y - s.y) > 230) continue;
      const r = p.kind === 'tree' ? 28 : footprint(p.kind + ':' + p.variant)?.reach ?? 0;
      if (r >= 22) tall.push({ x: p.x, y: p.y, r });
    }
    const c = Math.cos(CAM_BASE), sn = Math.sin(CAM_BASE);
    const blocked = (x: number, y: number, cells: number, visible: boolean) => {
      if (fixtures.some(p => Math.hypot(p.x - x, p.y - y) < (cells >= 3 ? 52 : 46))) return true;
      if (pieces.some(p => Math.hypot(p.x - x, p.y - y) < 26)) return true;
      if (x !== s.x || y !== s.y) {
        const n = Math.ceil(Math.hypot(x - start.x, y - start.y) / 4);
        for (let i = 1; i < n; i++) if (!z.free(start.x + (x - start.x) * i / n, start.y + (y - start.y) * i / n)) return true;
      }
      const a = cells;
      for (let i = -a; i <= a; i++) for (let j = -a; j <= a; j++) {
        if (i * i + j * j <= a * a + 1 && !z.free(x + i * CELL, y + j * CELL)) return true;
      }
      if (visible && tall.some(p => {
        const dx = p.x - x, dy = p.y - y, inFront = sn * dx + c * dy;
        return inFront > 0 && inFront < Math.min(166, 2.3 * p.r + 35) && Math.abs(c * dx - sn * dy) < p.r + 11;
      })) return true;
      if (visible && z.cliffs.levels.length) {
        const h = z.cliffs.lift(x, y);
        // 視点を八方向に回しても、棚の奥の低い位置にある札が見えるように。
        for (let i = 0; i < 8; i++) {
          const a = (i + 0.5) * Math.PI / 4, dx = Math.cos(a), dy = Math.sin(a);
          for (let d = 32; d <= 96; d += 8) if (z.cliffs.lift(x + dx * d, y + dy * d) - h > d * 0.5 - 11) return true;
        }
      }
      return false;
    };
    // すべての角度を満たせない時はカメラを回せる余地を残し、最後に足場の幅を一マスだけ詰める。
    for (const [cells, visible] of [[3, true], [3, false], [2, false]] as const) {
      const p = z.near(s.x, s.y, 7, 88, (x, y) => !blocked(x, y, cells, visible));
      if (p.x === s.x && p.y === s.y && blocked(p.x, p.y, cells, visible)) continue;
      s.x = p.x; s.y = p.y;
      break;
    }
  }
}
