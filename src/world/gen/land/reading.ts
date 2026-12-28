import { footprint } from '../../../game/footprint';
import { CAM_BASE, CELL } from '../../../game/constants';
import type { Zone } from '../../zone';

// 足元が丸い物と踏み越えられる物は、幹や土台でなく枝張りや庇まで見る。
const SHADE: Record<string, [number, number]> = {
  tree: [29, 84], wayshrine: [20, 84], brazier: [16, 59], gibbet: [32, 110],
  rubble: [14, 15], reeds: [9, 17], bush: [12, 19], boulder: [13, 29],
};

function ledge(z: Zone, x: number, y: number) {
  if (!z.cliffs.levels.length) return 0;
  // 画面では地面の奥行きが半分になる。手前の台が持ち上がると縁が奥の物を隠す。
  const h = z.cliffs.lift(x, y);
  let high = 0;
  for (let i = 0; i < 8; i++) {
    const a = CAM_BASE + i * Math.PI / 4, dx = Math.sin(a), dy = Math.cos(a);
    for (let d = 32; d <= 96; d += 8) {
      const rise = z.cliffs.lift(x + dx * d, y + dy * d) - h - d * 0.5 + 11;
      high = Math.max(high, i ? rise : 2 * rise);
    }
  }
  return high;
}

/** 手記を読む位置に小岩が生えたり、櫃が重なることがある。通路と家具が決まった後、
 * 当の手記だけを少し寄せ、左右から手を伸ばせる幅と、手前の崖に隠れない場所を探す。
 * 物や敵を抽選し直すと、手記一枚の置き方でその先の敵や宝まで変わる。 */
export function layOutNotes(z: Zone): void {
  for (const s of z.spots) {
    if (s.kind !== 'note') continue;
    const start = z.near(s.x, s.y, 5, 40);
    const fixtures = [...z.spots.filter(p => p !== s), ...z.portals];
    const pieces = z.pots.filter(p => Math.abs(p.x - s.x) < 130 && Math.abs(p.y - s.y) < 130);
    const tall: { x: number; y: number; r: number; height: number }[] = [];
    for (const list of [z.props, z.decor]) for (const p of list) {
      if (p.hidden || p.kind === 'cliff' || Math.abs(p.x - s.x) > 290 || Math.abs(p.y - s.y) > 290) continue;
      const size = SHADE[p.kind];
      if (size) tall.push({ x: p.x, y: p.y, r: size[0], height: size[1] });
      else {
        const f = footprint(p.kind + ':' + p.variant);
        if (f && f.height >= 16) tall.push({ x: p.x, y: p.y, r: f.reach, height: f.height });
      }
    }
    const c = Math.cos(CAM_BASE), sn = Math.sin(CAM_BASE);
    let least = Infinity, bx = s.x, by = s.y;
    // ぴったりの候補がない狭い部屋では、入った時の視点から一番よく見える所を控える。
    const consider = (x: number, y: number) => {
      if (fixtures.some(p => Math.hypot(p.x - x, p.y - y) < 46)) return false;
      if (pieces.some(p => Math.hypot(p.x - x, p.y - y) < 26)) return false;
      const n = Math.ceil(Math.hypot(x - start.x, y - start.y) / 4);
      for (let i = 1; i < n; i++) if (!z.free(start.x + (x - start.x) * i / n, start.y + (y - start.y) * i / n)) return false;
      let tight = false;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const dd = i * i + j * j;
        if (dd > 10 || z.free(x + i * CELL, y + j * CELL)) continue;
        if (dd <= 5) return false;
        tight = true;
      }
      let shade = 0;
      for (const p of tall) {
        const dx = p.x - x, dy = p.y - y, inFront = sn * dx + c * dy;
        if (inFront <= 0) continue;
        const cover = Math.min(p.r + 12 - Math.abs(c * dx - sn * dy), p.height - inFront * 0.5);
        shade = Math.max(shade, cover);
      }
      let score = Math.max(0, shade) + n * 0.1 + (tight ? 100 : 0);
      if (score >= least) return false;
      const rise = ledge(z, x, y);
      score += rise;
      if (score < least) { least = score; bx = x; by = y; }
      return !tight && !shade && !rise;
    };
    z.near(s.x, s.y, 7, 96, consider);
    s.x = bx; s.y = by;
  }
}
