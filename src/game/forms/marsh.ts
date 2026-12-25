// 沼と森の主の、最後の形。
import type { Game } from '../game';
import type { Foe, Omen, Wound } from '../types';
import { pose, face, dmgOf, type Move, type Script } from '../foes';
import { circle, ring, arc, foeStrike, inShape, type Shape } from '../combat';
import { sweepBeam } from '../bosses';
import { FAR } from './steps';
import { MARSHHOLD } from '../../world/land/marshhold';
import { holds, lees, sheltered, topple } from '../holds';

/** 一拍：s が打たれ、safe の印の内か、spare が真の所にいれば当たらない。 */
interface Beat { s: readonly Shape[]; wind: number; safe?: readonly Shape[]; /** 広い形の内側を読ませるために、重ねて見せるだけの印。 */ mark?: readonly Shape[]; spare?: () => boolean; omen?: Omen; pose?: string; /** 打ち込んだ時に起こる事。 */ then?: () => void }
/** 予兆と打ち込みを順に繰り返す。steps と違い、立っていられる所が幾つもあり、打ち込みが主の間の物を動かす。 */
function* beats(g: Game, f: Foe, list: readonly (() => Beat)[], o: { type: Wound; fx: string; pose: string; dmg?: number }): Script {
  for (const next of list) {
    const b = next(); pose(f, b.pose ?? o.pose, b.wind + 0.12, b.wind);
    for (const q of [...b.s, ...(b.mark ?? [])]) g.tell(f, q, b.wind, false, false, b.omen);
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
  // 開いている部屋は一つだけで、隣へ隣へと移っていく。立っている戸の前だけが空く。
  *plague(g, f) {
    const { homeX: x, homeY: y } = f, turn = g.rng.chance(0.5) ? 1 : -1, wrap = (a: number): number => Math.abs(a - Math.round(a / 6.2832) * 6.2832);
    const doors = f.horde ? [] : g.zone.props.filter((p) => p.kind === 'marshhold' && p.variant === MARSHHOLD.door && Math.hypot(p.x - x, p.y - y) < 330).map((p) => Math.atan2(p.y - y, p.x - x));
    let want = face(g, f) + turn * 1.571;
    yield* beats(g, f, [0, 1, 2, 3].map((i) => () => { const open = doors.length ? doors.reduce((b, d) => (wrap(d - want) < wrap(b - want) ? d : b)) : want; want = open + turn * 1.571; return { s: [arc(x, y, open + Math.PI, FAR, 4.5)], wind: i ? 1.1 : 1.5, mark: [arc(x, y, open + Math.PI, 250, 4.5)], safe: [circle(x + Math.cos(open) * 150, y + Math.sin(open) * 150, 84)] }; }), { type: 'taint', fx: 'gore', pose: 'slam' });
    yield* spent(f, 2.1);
  },
  // 吊られた者が枝から一斉に落ちる。空くのは幹の下と、支え木が枝を持ちこたえている所。支え木は一度で折れ、次に根が幹の下を突く。
  *root(g, f) {
    const { x, y } = f, out = ring(x, y, FAR, 122), on = circle(x, y, 112);
    yield* beats(g, f, [() => { const held = holds(g, 'prop'); return { s: [out], wind: 2, safe: held.map((p) => circle(p.x, p.y, 46)), then: () => { for (const p of held) topple(g, 'prop', circle(p.x, p.y, 1)); } }; }, () => ({ s: [on], wind: 1.05, omen: 'root' }), () => ({ s: [out], wind: 1.05 }), () => ({ s: [on], wind: 1.05, omen: 'root' })], { type: 'blunt', fx: 'hangfall', pose: 'slam' });
    yield* spent(f, 2.4);
  },
  // 灯が部屋を一回りし、残った灯台が一斉に弾け、もう一度逆へ回る。光は、内陣の仕切りの陰には届かない。
  *lampkeeper(g, f) {
    yield* sweepBeam(g, f, { len: 420, w: 11, turn: 5, dur: 2.8 });
    const lit = holds(g, 'stand'); if (lit.length) yield* beats(g, f, [() => ({ s: lit.map((p) => circle(p.x, p.y, 70)), wind: 0.8, then: () => { for (const p of lit) topple(g, 'stand', circle(p.x, p.y, 1)); } })], { type: 'holy', fx: 'nova', pose: 'heave', dmg: 1 });
    yield* sweepBeam(g, f, { len: 420, w: 11, turn: -5, dur: 2.8 }); yield* spent(f, 1.9);
  },
};
