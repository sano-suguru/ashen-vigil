// 角笛・鐘・縄など、主の一手に応じて来る者。誰がどの合図にどう応えるかは地方ごとに決める。
import type { Prop } from '../../world/zone';
import type { Game } from '../game';
import type { Foe } from '../types';

export interface Point { x: number; y: number }
export const bearing = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
export const gap = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
export const offset = (p: Point, a: number, step: number, side = 0): Point => ({
  x: p.x + step * Math.cos(a) - side * Math.sin(a), y: p.y + step * Math.sin(a) + side * Math.cos(a),
});
export const site = (f: Foe): Point => f.horde ? { x: f.x, y: f.y } : { x: f.homeX, y: f.homeY };

/** 隣の部屋には合図を送らない。同じ造りでも折れたものは除く。 */
export function furniture(g: Game, f: Foe, kind: string, variant: number): Prop[] {
  if (f.horde) return [];
  const center = site(f);
  return g.zone.props.filter(p => p.kind === kind && p.variant === variant && !p.hidden && !p.low && gap(p, center) <= 345);
}

/** 一人ずつ起こすたびに人数を数える。途中で別の呼び声が届いた時も、近くで戦う人数の枠は共通。 */
export function enlist(g: Game, f: Foe, kind: string, point: Point, cap = 9): Foe | undefined {
  if (g.inBattle(f) >= cap) return;
  return arrive(g, f, kind, point, true);
}

export const holdingSill = (g: Game, p: Point, r: number) =>
  gap(g.hero, p) < r && g.zone.sees(g.hero.x, g.hero.y, p.x, p.y);

export function behindLine(g: Game, f: Foe, x: number, y: number): boolean {
  const lamp = g.horde;
  if (lamp && (f.x - lamp.x) * (x - f.x) + (f.y - lamp.y) * (y - f.y) < -0.01) return false;
  return g.zone.walks(f.x, f.y, x, y) && (!g.relics.walls.length || !g.relics.across(f.x, f.y, x, y));
}

/** 遠征中も隊列を保つ。前に出るはずの兵は同じ奥行きで背後に並ぶ。 */
export function rally(g: Game, f: Foe, point: Point) {
  const p = gap(point, f) > 410 ? offset(f, bearing(f, point), 410) : point;
  if (!f.horde || !g.horde) return p;
  // 灯までの距離だけだと、細い開口を斜めに横切って壁の裏へ出られてしまう。
  const a = bearing(g.horde, f), x = p.x - f.x, y = p.y - f.y;
  const depth = x * Math.cos(a) + y * Math.sin(a);
  return depth >= 0 ? p : offset(f, a, Math.max(30, -depth), y * Math.cos(a) - x * Math.sin(a));
}

/** 床に卵や屍などの明確な起点を持たない呼び声。遠征中は誰が呼んでも防壁の手前で止める。 */
export function arrive(g: Game, f: Foe, kind: string, point: Point, quick = false): Foe | undefined {
  if (!quick && !f.horde) return g.rise(kind, point.x, point.y, f.level, f, false, 'nearby');
  const p = rally(g, f, point);
  const open = (x: number, y: number) => !f.horde || behindLine(g, f, x, y);
  const at = g.zone.near(p.x, p.y, 7, 76, open);
  if (!g.zone.fits(at.x, at.y, 7) || !open(at.x, at.y)) return;
  return g.rise(kind, at.x, at.y, f.level, f, quick, 'nearby');
}
