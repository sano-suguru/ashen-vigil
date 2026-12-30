import type { Sprite } from '../art/kinds';
import type { Game } from '../game/game';
import type { Foe, Sight } from '../game/types';
import { XRAY_FOE, type Fig } from './xray';

export interface Shown {
  sp: Sprite; scale: number; frame: number; z: number;
  x: number; y: number; chest?: number; waterline?: number;
  /** 火の粉が見える一瞬だけ。揺れ・補間も含め、実際に描いた点。 */
  seam?: Sight & { sx: number; sy: number };
}

/** 斜面の土と水面に隠れた手足は指せない。 */
function buried(edge: readonly number[], x: number, y: number): boolean {
  for (let i = 2; i < edge.length; i += 2) if (x <= edge[i]) {
    const t = (x - edge[i-2]) / (edge[i] - edge[i-2]);
    return y > edge[i-1] + t * (edge[i+1] - edge[i-1]);
  }
  return false;
}

/** 頭上の名前や影は指せても、そこへ矢を曲げない。背後の敵が透ける所は手前の体を優先する。
 * 画面を読み戻さず、透かしに使った順と、足の影にも使う姿のビット列を読む。 */
export function pickShot(g: Game, mx: number, my: number, figs: readonly Fig[], last: WeakMap<object, Shown>): { foe: Foe; sight: Sight } | undefined {
  for (let i = figs.length - 1; i >= 0; i--) {
    const p = figs[i];
    if (!p.owner || p.alpha < 0.5) continue;
    const k = (p.x1 - p.x0) / (p.src.width + 2);
    const x = mx + p.lean * (my - p.by);
    if (my < p.y0 - 8*k || my >= p.y1 + 8*k || x < p.x0 - 8*k || x >= p.x1 + 8*k) continue;
    const q = last.get(p.owner);
    if (!q) continue;
    const b = q.sp.body ?? q.sp, t = b.tile, zoom = k / q.scale;
    const u = (x - p.x0) / k - 1 - q.sp.ax, v = (my - p.y0) / k - 1 - q.sp.ay;
    const col = Math.floor(u + b.ax), row = Math.floor(v + b.ay);
    const a = q.seam;
    const spark = a && (mx - a.sx)**2 + (my - a.sy + zoom)**2 <= (6 * zoom)**2;
    if (!spark && (col < 0 || col >= t.width || row < 0 || row >= t.height || !t.opaque(row * t.width + col))) continue;
    if (!spark && (q.waterline !== undefined && my > q.waterline || p.bury && buried(p.bury, mx, my))) continue;
    if (p.tint !== XRAY_FOE || q.chest === undefined) return;
    const f = p.owner as Foe;
    if (f.hidden || f.hp <= 0 || f.state === 'dead' || f.state === 'rise' || f.state === 'sleep' && f.cds.unseen > 0 || !g.foes.includes(f)) return;
    if (!spark && Math.abs(u) * q.scale > f.r + 4) continue;
    const at = spark ? a : q;
    if (!g.zone.sees(g.hero.x, g.hero.y, at.x, at.y)) return;
    // 敵の参照を渡さない。次の絵までに走り去れば、撃った所を通り抜ける。
    return { foe: f, sight: { x: at.x, y: at.y, z: spark ? a.z : q.chest, r: spark ? a.r : f.r } };
  }
}
