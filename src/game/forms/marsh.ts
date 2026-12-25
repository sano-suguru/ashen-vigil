// 沼と森の主の、最後の形。
import type { Game } from '../game';
import type { Foe, Omen, Wound } from '../types';
import { pose, face, charge, dmgOf, type Move, type Script } from '../foes';
import { circle, ring, line, arc, foeStrike, inShape, type Shape } from '../combat';
import { FAR } from './steps';
import { holds, lees, sheltered, topple } from '../holds';

/** 一拍：s が打たれ、safe の印の内か、spare が真の所にいれば当たらない。 */
interface Beat { s: readonly Shape[]; wind: number; safe?: readonly Shape[]; spare?: () => boolean; omen?: Omen; pose?: string; /** 打ち込んだ時に起こる事。 */ then?: () => void }
/** 予兆と打ち込みを順に繰り返す。steps と違い、立っていられる所が幾つもあり、打ち込みが主の間の物を動かす。 */
function* beats(g: Game, f: Foe, list: readonly (() => Beat)[], o: { type: Wound; fx: string; pose: string; dmg?: number }): Script {
  for (const next of list) {
    const b = next(); pose(f, b.pose ?? o.pose, b.wind + 0.12, b.wind);
    for (const q of b.s) g.tell(f, q, b.wind, false, false, b.omen);
    for (const q of b.safe ?? []) g.tell(f, q, b.wind, true, true);
    yield b.wind;
    const h = g.hero; let done = !!b.spare?.() || !!b.safe?.some((q) => inShape(q, h.x, h.y, 0));
    for (const q of b.s) { const on = inShape(q, h.x, h.y, h.r); foeStrike(g, f, q, dmgOf(f) * (o.dmg ?? 1.1), o.type, { push: 120, spare: on && done }); done ||= on; g.fx({ k: o.fx, x: q.x, y: q.y, a: q.dir, r: q.r, type: o.type }); }
    b.then?.();
    yield 0.12;
  }
}
/** 打ち終わりの長い隙。 */
function* spent(f: Foe, t: number): Script { pose(f, 'stagger', t); yield t; }

export const MARSH_FORMS: Record<string, Move['run']> = {
  // 舌で自分の鐘を打つと、堂に残った鐘も鳴り返す。真下と外がかわるがわる鳴り、外の音は、まだ立っている柱の陰には届かない。
  *toller(g, f) {
    const { x, y } = f, at = { x, y };
    const on = (): Beat => ({ s: [circle(x, y, 112), ...holds(g, 'belfry').map((p) => circle(p.x, p.y, 74))], wind: 0.9 }), out = (): Beat => ({ s: [ring(x, y, FAR, 120)], wind: 0.95, safe: lees(g, f, 'pier', 0), spare: () => sheltered(g, at, 'pier') });
    yield* beats(g, f, [() => ({ ...on(), wind: 1.2 }), out, on, out, on], { type: 'blunt', fx: 'bell', pose: 'horn' });
    yield* spent(f, 2.3);
  },
};
void [face, charge, line, arc, topple];
