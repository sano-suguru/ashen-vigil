// 主の間に立つ物（柱・浮き床・灯台など）を、主の技が読む。物のない所で戦う時（大群を率いて来た時など）は、どれも空になる。
import type { Game } from './game';
import type { Foe } from './types';
import type { Prop } from '../world/zone';
import { MARSHHOLD, type Marshhold } from '../world/land/marshhold';
import { circle, line, inShape, foeStrike, type Shape } from './combat';
import { dmgOf } from './foes';

export type Hold = Marshhold;
/** 型 v の、まだ折れていない物。 */
export const holds = (g: Game, v: Hold): Prop[] => g.zone.posts.filter((p) => p.kind === 'marshhold' && p.variant === MARSHHOLD[v]);
/** (x, y) から見た、物の陰。陰は物の根元から len だけ伸びる。 */
export const lee = (x: number, y: number, p: Prop, len = 96): Shape => { const a = Math.atan2(p.y - y, p.x - x); return line(p.x, p.y, a, len, p.r + 7); };
/** 立っている物の陰。dur の間、青い印で見せる（0 なら見せない）。reach より遠い物は数えない。 */
export function lees(g: Game, f: Foe, v: Hold, dur: number, reach = 330): Shape[] {
  const ls = holds(g, v).filter((p) => Math.hypot(p.x - f.x, p.y - f.y) < reach).map((p) => lee(f.x, f.y, p));
  if (dur > 0) for (const l of ls) g.tell(f, l, dur, true, true);
  return ls;
}
/** 主人公が、いま立っている物の陰か、印の内にいるか。陰を作った物が途中で折れたら、陰も消える。 */
export const sheltered = (g: Game, f: { x: number; y: number }, v: Hold): boolean => holds(g, v).some((p) => inShape(lee(f.x, f.y, p), g.hero.x, g.hero.y, -2));
/** s に入っている型 v の物だけを折る。折った物を返す。 */
export function topple(g: Game, v: Hold, s: Shape): Prop[] { const l = holds(g, v).filter((p) => inShape(s, p.x, p.y, p.r)); for (const p of l) g.smash(circle(p.x, p.y, 1)); return l; }
/** 主の炎が油の大壺に触れると、割れて油が広がり、一拍おいて燃え上がる。主人公は、わざと壺のそばへ炎を呼ばないようにも、炎の壁を先に使わせるようにも立てる。 */
export function kindle(g: Game, f: Foe, s: Shape): void {
  for (const p of topple(g, 'jar', s)) { const c = circle(p.x, p.y, 60); g.tell(f, c, 0.75, true, false, 'ember'); g.after(0.75, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f) * 0.9, 'fire', { push: 160 }); g.fx({ k: 'blast', x: c.x, y: c.y, r: 60, type: 'fire' }); g.foePatch('fire', c.x, c.y, 46, 6, dmgOf(f) * 0.25); }); }
}
