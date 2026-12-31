// 鐘の結界。三つの鐘が一か所に吸い込まれないよう、列の中央を基準にして同じ拍の中に置く。
import type { Cast } from './skills';
import type { Game } from './game';
import type { Foe, Hit, Patch } from './types';
import { hypot } from '../core/math';

type Point = { x: number; y: number };
export interface Chime {
  side: number; a: number; last: Point; swing: number;
  faint: boolean; folded: boolean;
}

function rest(g: Game, centre: Point, a: number, side: number, r: number): Point | null {
  for (const d of [1.34, 1.04, 0.8]) {
    const x = centre.x + Math.cos(a) * side * d * r, y = centre.y + Math.sin(a) * side * d * r;
    if (g.zone.passes(x, y, 4) && g.zone.sees(centre.x, centre.y, x, y)) return { x, y };
  }
  return null;
}

function lineOf(g: Game, centre: Point, a: number, r: number): number {
  // 横に入らない坑道では、一列を保ったまま奥行きを使う。
  let line = a, best = 0;
  for (const turn of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    const b = a + turn;
    const count = +!!rest(g, centre, b, 1, r) + +!!rest(g, centre, b, -1, r);
    if (count === 2) return b;
    if (count > best) { best = count; line = b; }
  }
  return line;
}

export function knell(c: Cast, hit: Hit): void {
  const { g, P } = c, h = g.hero, carried = P.f.has('carry') && !c.repeat;
  const choir = P.f.has('choir') && !c.repeat;
  const r = 84 * P.area, length = 7 * P.dur;
  const centre = carried ? h : { x: c.ax, y: c.ay };
  const a = choir ? lineOf(g, centre, c.dir + Math.PI / 2, r) : c.dir;
  // 響きだけを重ねる追撃で、さらに三つずつ鐘を増やさない。
  if (!c.repeat) g.patches = g.patches.filter(p => !p.chime || p.team !== 'hero');
  if (g.patches.filter(p => p.chime).length >= 5) return;
  for (const side of choir ? [-1, 0, 1] : [0]) {
    const q = side ? rest(g, centre, a, side, r) : centre;
    const at = q ?? centre;
    g.patches.push({
      id: g.nextId(), kind: 'bell', team: 'hero', x: at.x, y: at.y, r, t: 0, life: side ? length + side * 0.29 : length,
      hit, every: 1, tick: 0.05 + (choir ? (side + 1) * 0.29 : 0), follow: carried,
      chime: { side, a, last: { x: centre.x, y: centre.y }, swing: 1, folded: !q, faint: !!c.repeat },
    });
  }
}

export function advanceBell(g: Game, p: Patch, dt: number): void {
  const q = p.chime!;
  q.swing += dt;
  if (!p.follow) return;
  const h = g.hero, dx = h.x - q.last.x, dy = h.y - q.last.y;
  // 壁に向かって歩く入力を続けても拍は進まない。回避で一歩分を超えて進むこともない。
  p.tick -= Math.min(0.96 * dt, hypot(dx, dy) / 152);
  q.last.x = h.x; q.last.y = h.y;
  if (q.side) {
    const turn = h.aim + Math.PI / 2 - q.a;
    const delta = Math.atan2(Math.sin(turn), Math.cos(turn));
    q.a += Math.min(dt * 7.8, Math.max(-dt * 7.8, delta));
    const edge = rest(g, h, q.a, q.side, p.r);
    q.folded = !edge;
    p.x = edge?.x ?? h.x; p.y = edge?.y ?? h.y;
  } else { p.x = h.x; p.y = h.y; }
}

export function ringBell(g: Game, p: Patch): void {
  const q = p.chime;
  if (q) q.swing = 0;
  g.fx({ k: 'bell', ...(p.follow ? { art: 'handChime' } : {}), x: p.x, y: p.y, r: p.r, text: q?.faint ? 'echo' : q?.side === -1 ? 'low' : q?.side === 1 ? 'high' : p.follow ? 'step' : undefined });
}

/** 同じ相手に一度に三つ重ねても身動きを奪い続けない。遠くの別々の敵ならすべてに届く。 */
export function chimeHit(p: Patch, f: Foe): Hit {
  const overlap = f.cds.knell > 0;
  if (!overlap) f.cds.knell = 0.46;
  const h = p.hit;
  return overlap ? { ...h, dmg: h.dmg * 0.35, poise: 0, push: 0, far: true, stop: 0 } : { ...h, far: true, stop: 0 };
}
