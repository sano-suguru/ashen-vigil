// 沼と森の主の、最後の形。
import type { Game } from '../game';
import type { Foe, Omen, Tell, Wound } from '../types';
import { pose, face, charge, dmgOf, type Move, type Script } from '../foes';
import { circle, ring, arc, line, foeStrike, inShape, type Shape } from '../combat';
import { sweepBeam } from '../bosses';
import { FAR, strew, onSafe } from './steps';
import { MARSHHOLD } from '../../world/land/marshhold';
import { holds, lees, sheltered, fell } from '../holds';

/** 一拍：s が打たれ、safe の印の内か、spare が真の所にいれば当たらない。 */
interface Beat { s: readonly Shape[]; wind: number; safe?: readonly Shape[]; /** 広い形の内側を読ませるために、重ねて見せるだけの印。 */ mark?: readonly Shape[]; spare?: () => boolean; omen?: Omen; pose?: string; /** 打ち込んだ時に起こる事。 */ then?: () => void }
/** 予兆と打ち込みを順に繰り返す。steps と違い、立っていられる所が幾つもあり、打ち込みが主の間の物を動かす。 */
function* beats(g: Game, f: Foe, list: readonly (() => Beat)[], o: { type: Wound; pose: string; dmg?: number; /** 打った絵を、形ごとに置く。 */ show(q: Shape, safe: readonly Shape[]): void }): Script {
  for (const next of list) {
    const b = next(); pose(f, b.pose ?? o.pose, b.wind + 0.12, b.wind);
    for (const q of [...b.s, ...(b.mark ?? [])]) g.tell(f, q, b.wind, false, false, b.omen);
    for (const q of b.safe ?? []) g.tell(f, q, b.wind, false, true);
    yield b.wind;
    const h = g.hero; let done = !!b.spare?.() || !!b.safe?.some((q) => onSafe(g, q));
    for (const q of b.s) { const on = inShape(q, h.x, h.y, h.r); foeStrike(g, f, q, dmgOf(f) * (o.dmg ?? 1.1), o.type, { push: 120, spare: on && done }); done ||= on; o.show(q, b.safe ?? []); }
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
    yield* beats(g, f, [() => ({ ...on(), wind: 1.2 }), out, on, out, on], { type: 'blunt', pose: 'horn', show(q) { for (const r of q.shape === 'ring' ? [168, 232, 296] : [q.r * 0.55, q.r]) g.fx({ k: 'ring', x: q.x, y: q.y, r, type: 'blunt' }); } });
    yield* spent(f, 2.3);
  },
  // 開いている部屋は一つだけで、隣へ隣へと移っていく。立っている戸の前だけが空く。
  *plague(g, f) {
    const { homeX: x, homeY: y } = f, turn = g.rng.chance(0.5) ? 1 : -1, wrap = (a: number): number => Math.abs(a - Math.round(a / 6.2832) * 6.2832);
    const doors = f.horde ? [] : g.zone.props.filter((p) => p.kind === 'marshhold' && p.variant === MARSHHOLD.door && Math.hypot(p.x - x, p.y - y) < 330).map((p) => Math.atan2(p.y - y, p.x - x));
    let want = face(g, f) + turn * 1.571;
    yield* beats(g, f, [0, 1, 2, 3].map((i) => () => { const open = doors.length ? doors.reduce((b, d) => (wrap(d - want) < wrap(b - want) ? d : b)) : want; want = open + turn * 1.571; return { s: [arc(x, y, open + Math.PI, FAR, 4.5)], wind: i ? 1.1 : 1.5, safe: [circle(x + Math.cos(open) * 150, y + Math.sin(open) * 150, 84)] }; }), { type: 'taint', pose: 'slam', show: strew(g, f, 'mire', 40, 80, 'taint') });
    yield* spent(f, 2.1);
  },
  // 吊られた者が枝から一斉に落ちる。空くのは幹の下と、支え木が枝を持ちこたえている所。支え木は一度で折れ、次に根が幹の下を突く。
  *root(g, f) {
    const { x, y } = f, out = ring(x, y, FAR, 122), on = circle(x, y, 112);
    yield* beats(g, f, [() => { const held = holds(g, 'prop'); return { s: [out], wind: 2, safe: held.map((p) => circle(p.x, p.y, 46)), then: () => { for (const p of held) fell(g, 'prop', circle(p.x, p.y, 1)); } }; }, () => ({ s: [on], wind: 1.05, omen: 'root' }), () => ({ s: [out], wind: 1.05 }), () => ({ s: [on], wind: 1.05, omen: 'root' })], { type: 'blunt', pose: 'slam', show(q) { if (q.shape === 'ring') strew(g, f, 'hangfall', 32, 70, 'blunt')(q); else g.fx({ k: 'roots', x: q.x, y: q.y, r: q.r }); } });
    yield* spent(f, 2.4);
  },
  // 灯が部屋を一回りし、残った灯台が一斉に弾け、もう一度逆へ回る。光は、内陣の仕切りの陰には届かない。
  *lampkeeper(g, f) {
    yield* sweepBeam(g, f, { len: 420, w: 11, turn: 5, dur: 2.8 });
    const lit = holds(g, 'stand'); if (lit.length) yield* beats(g, f, [() => ({ s: lit.map((p) => circle(p.x, p.y, 70)), wind: 0.8, then: () => { for (const p of lit) fell(g, 'stand', circle(p.x, p.y, 1)); } })], { type: 'holy', pose: 'heave', dmg: 1, show: (q) => g.fx({ k: 'waxburst', x: q.x, y: q.y, r: q.r, type: 'holy' }) });
    yield* sweepBeam(g, f, { len: 420, w: 11, turn: -5, dur: 2.8 }); yield* spent(f, 1.9);
  },
  // 立っている譜面台どうしが、部屋を横切って歌い交わす。声の筋の間を渡り、最後の一声だけは、譜面台の足元で息を継ぐ。
  *undersong(g, f) {
    const { homeX: x, homeY: y } = f, up = holds(g, 'lectern'), a0 = face(g, f), at = up.length > 2 && !f.horde ? [...up].sort((p, q) => Math.atan2(p.y - y, p.x - x) - Math.atan2(q.y - y, q.x - x)) : [0, 1, 2, 3, 4].map((i) => ({ x: x + Math.cos(a0 + i * 1.257) * 150, y: y + Math.sin(a0 + i * 1.257) * 150 }));
    const song = (p: { x: number; y: number }, q: { x: number; y: number }): Shape => { const a = Math.atan2(q.y - p.y, q.x - p.x); return line(p.x - Math.cos(a) * 240, p.y - Math.sin(a) * 240, a, 480 + Math.hypot(q.x - p.x, q.y - p.y), 19); };
    const verse = (step: number, wind: number) => (): Beat => { const h = g.hero, s = at.map((p, i) => song(p, at[(i + step) % at.length])), own = song({ x: f.x, y: f.y }, Math.hypot(h.x - f.x, h.y - f.y) > 8 ? h : { x: f.x + 9, y: f.y }); return { s: [...s, own], wind, omen: 'water' }; };
    yield* beats(g, f, [verse(2, 1.4), verse(1, 1.1), verse(2, 1.1), () => ({ s: [circle(x, y, FAR)], wind: 1.7, safe: at.map((p) => circle(p.x, p.y, 56)), then: () => { for (const p of up) fell(g, 'lectern', circle(p.x, p.y, 1)); } })], { type: 'taint', pose: 'horn', dmg: 1, show(q, safe) { if (q.shape === 'line') for (let d = 0; d < q.r - 40; d += 176) g.fx({ k: 'waterline', x: q.x + Math.cos(q.dir) * d, y: q.y + Math.sin(q.dir) * d, a: q.dir, r: 176 }); else strew(g, f, 'upwell', 40, 78, 'taint')(q, safe); } });
    yield* spent(f, 2.6);
  },
  // 舟が部屋の縁から内へ渦を巻いて漕ぎ、真ん中へ着くと、最後の一人を迎えに真っすぐ来る。
  *ferryman(g, f) {
    const { homeX: x, homeY: y } = f, turn = g.rng.chance(0.5) ? 1 : -1, a0 = Math.atan2(f.y - y, f.x - x), n = 18, SPEED = 430, ps = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + turn * i * 0.66, r = 236 - (i / n) * 176; return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }; });
    // 曲がり角ごとに端数も一歩を使う。舟の歩数で次の筋を出し、止まった時は先の筋も待たせる。
    const lead = 66, wakes: Tell[] = [];
    let end = 0;
    const legs = ps.slice(1).map((q, i) => {
      const p = ps[i], l = line(p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x), Math.hypot(q.x - p.x, q.y - p.y), 24);
      const begin = end, steps = Math.ceil(l.r * 60 / SPEED);
      end += steps;
      return { l, begin, steps };
    });
    let elapsed = 0;
    const warn = () => {
      const next = legs[wakes.length];
      if (next && next.begin === elapsed) {
        const t = g.tell(f, next.l, lead / 60, false, false, 'track');
        t.stay = next.steps / 60;
        wakes.push(t);
      }
      elapsed++;
    };
    pose(f, 'guard', 0.9); g.fx({ k: 'burrow', x: f.x, y: f.y });
    f.hidden = true; f.immune = lead / 60;
    for (let i = 0; i < lead; i++) { warn(); yield 1 / 60; }
    f.hidden = false; f.immune = 0; f.x = ps[0].x; f.y = ps[0].y; g.fx({ k: 'burrow', x: f.x, y: f.y });
    let since = 9, k = 0;
    for (const [index, {l, steps}] of legs.entries()) {
      const wake = wakes[index];
      pose(f, 'run', 0.6); f.heading = l.dir;
      for (let i = 0; i < steps; i++) {
        warn();
        const d = i * SPEED / 60;
        f.x = wake.x = l.x + Math.cos(l.dir) * d; f.y = wake.y = l.y + Math.sin(l.dir) * d;
        wake.r = l.r - d;
        const s = circle(f.x, f.y, l.w);
        g.smash(circle(f.x, f.y, 16));
        if ((since += 1 / 60) > 0.5 && foeStrike(g, f, s, dmgOf(f), 'blunt', { push: 180 })) since = 0;
        if (k++ % 9 === 0) g.foePatch('rot', f.x, f.y, 20, 2.4, dmgOf(f) * 0.25, f.id);
        yield 1 / 60;
      }
      g.tells = g.tells.filter(t => t !== wake);
    }
    { const p = g.zone.near(f.x, f.y, 10); f.x = p.x; f.y = p.y; } yield* charge(g, f, { wind: 0.85, dist: 420, speed: 500, rec: 0.02, dmg: 1.2, w: 24, heavy: true, trail: 'rot' });
    yield* spent(f, 2.6);
  },
  // 地の下を、根に沿って何度も掘り抜ける。筋は主人公のいた所を通り、最後に寝床の真ん中から突き出て、起き上がれなくなる。
  *broodmother(g, f) {
    const { homeX: x, homeY: y } = f; pose(f, 'rear', 0.7, 0.4); yield 0.6; f.hidden = true; f.immune = 6; g.fx({ k: 'burrow', x: f.x, y: f.y });
    let a = g.rng.range(0, 6.283); for (let i = 0; i < 5; i++) { a += 1.1 + g.rng.range(0, 0.7); const h = g.hero, l = line(h.x - Math.cos(a) * 300, h.y - Math.sin(a) * 300, a, 600, 23); g.tell(f, l, 0.95, true, false, 'root'); g.foeAfter(f, 0.95, () => { if (f.state === 'dead') return; foeStrike(g, f, l, dmgOf(f) * 0.85, 'pierce', { push: 160 }); for (let d = 40; d < 600; d += 46) g.fx({ k: 'roots', x: l.x + Math.cos(a) * d, y: l.y + Math.sin(a) * d, r: 24 }); fell(g, 'clutch', l); }); yield 0.72; }
    const p = g.zone.near(f.horde ? g.hero.x : x, f.horde ? g.hero.y : y, 12), s = circle(p.x, p.y, 128); g.tell(f, s, 1.15, false, false, 'root'); yield 1.15; f.x = p.x; f.y = p.y; f.hidden = false; f.immune = 0; pose(f, 'rear', 0.5, 0.05); foeStrike(g, f, s, dmgOf(f) * 1.4, 'pierce', { push: 260, heavy: true }); g.fx({ k: 'slam', x: p.x, y: p.y, r: 128 }); yield 0.5;
    yield* spent(f, 2.8);
  },
  // 葦の灯が一つずつ吹き消される。次に消える灯は、先に爆ぜる印で分かる。最後に消えるのは、当番の頭の火。
  *wickman(g, f) {
    const { homeX: x, homeY: y } = f, a0 = g.rng.range(0, 6.283), lit = f.horde ? [] : holds(g, 'rushlight'), at: { x: number; y: number }[] = lit.length > 1 ? [...lit] : [0, 1, 2, 3].map((i) => ({ x: x + Math.cos(a0 + i * 1.571) * 130, y: y + Math.sin(a0 + i * 1.571) * 130 }));
    let left = at; const list: (() => Beat)[] = Array.from({ length: at.length }, (_, i) => () => {
      const far = [...left].sort((p, q) => Math.hypot(p.x - g.hero.x, p.y - g.hero.y) - Math.hypot(q.x - g.hero.x, q.y - g.hero.y)), out = left.length > 1 ? far[0] : null; if (out) left = left.filter((p) => p !== out);
      return { s: [circle(x, y, FAR)], mark: out ? [circle(out.x, out.y, 54)] : [], wind: i ? 1.7 : 2.2, safe: left.map((p) => circle(p.x, p.y, 54)), then: () => { if (out) { fell(g, 'rushlight', circle(out.x, out.y, 1)); g.fx({ k: 'blast', x: out.x, y: out.y, r: 54, type: 'fire' }); } } };
    });
    yield* beats(g, f, list, { type: 'fire', pose: 'guard', show: strew(g, f, 'blast', 38, 74, 'fire') });
    yield* spent(f, 2.8);
  },
};
