// 主。体力の区切りで攻め方が変わり、それぞれ違う読み合いを持つ。弾を敷き詰めず、地面の予兆と踏み込みで攻める（設計書「やらないこと」の弾幕）。
import type { Game } from './game';
import type { Prop } from '../world/zone';
import type { Foe, Omen, Wound } from './types';
import { FOES, blow, charge, bolt, pose, face, dmgOf, reachOf, type FoeDef, type Move, type Script } from './foes';
import { arc, circle, line, ring, foeStrike, inShape, stagger, type Shape } from './combat';
import { FIELDHOLD } from '../world/land/fieldhold';
import { hypot } from '../core/math';
import { HIGHHOLD as HOLD } from '../world/land/highhold';
import { fell, holds, lees, sheltered, uncover } from './holds';
import { transit, retreat } from './observatory';
import { strew, onSafe } from './forms/steps';

export interface BossDef { id: string; title: string; line: string; phases: readonly number[]; onPhase?(g: Game, f: Foe, phase: number): void }

/** 落ちて来る物の兆し。上から来る物は影、力の宿る物はその力。書かない物は、その主の兆し。 */
const FALLS: Readonly<Record<string, Omen>> = { sword: 'shadow', rock: 'shadow', hangfall: 'shadow', star: 'star', waxfall: 'holy', blast: 'ember', gore: 'rot', upwell: 'water' };
/** 地面に円を次々に置いて落とす。 */
export function drops(g: Game, f: Foe, o: { n: number; r: number; wind: number; every: number; spread: number; dmg?: number; type?: Wound; fx?: string; leave?: 'fire' | 'rot'; lead?: number; at?: { x: number; y: number }; land?: (s: Shape) => void }): void {
  for (let i = 0; i < o.n; i++) g.foeAfter(f, i * o.every, () => {
    if (f.state === 'dead' || f.state === 'sleep') return;
    const t = o.at ?? g.hero, aim = i % 3 === 0, a = g.rng.range(0, 6.283), d = aim ? 0 : Math.sqrt(g.rng.range(0.05, 1)) * o.spread, x = t.x + Math.cos(a) * d + (aim && !o.at ? g.hero.wx * (o.lead ?? 0) : 0), y = t.y + Math.sin(a) * d + (aim && !o.at ? g.hero.wy * (o.lead ?? 0) : 0);
    const mark = g.tell(f, circle(x, y, o.r), o.wind, true, false, FALLS[o.fx ?? '']); if (o.fx === 'sword') mark.cast = 'sword'; if (o.fx) g.fx({ k: `${o.fx}mark`, x, y, r: o.r, n: o.wind });
    g.foeAfter(f, o.wind, () => { if (f.state === 'dead' || f.state === 'sleep') return; foeStrike(g, f, circle(x, y, o.r), dmgOf(f) * (o.dmg ?? 0.9), o.type ?? 'blunt', { push: 130 }); g.fx({ k: o.fx ?? 'thud', x, y, r: o.r, type: o.type ?? 'blunt', text: f.kind }); if (o.leave) g.foePatch(o.leave, x, y, o.r * 0.8, 5, dmgOf(f) * 0.25, f.id); o.land?.(circle(x, y, o.r)); });
  });
}
/** 形の中に立っている物を折り、折れた物の所と残骸の型を返す。 */
export function felled(g: Game, s: Shape): { x: number; y: number; v: number }[] { const on = g.zone.posts.filter((p) => inShape(s, p.x, p.y, p.r || 14)); g.smash(s); return on.map((p) => ({ x: p.x, y: p.y, v: p.variant })); }
/** 自分の技で折った物に崩される。技はここで終わる（崩れた時に技は捨てられ、続きは呼ばれない）。 */
export function* topple(g: Game, f: Foe, t: number): Script { stagger(g, f, t); yield 99; }
/** 最初の輪が来るまで。これより短いと、見てから動く人には間に合わない。 */
const FIRST = 0.6;
/** 外へ広がる輪。輪の間へ飛び込むか、回避で抜ける。 */
export function rings(g: Game, f: Foe, o: { n: number; step: number; every: number; wide: number; dmg?: number; type?: Wound; from?: number; fx?: string; /** 柱の陰など、当たらない所に主人公がいるか。 */ spare?: () => boolean }): void {
  const { x, y } = f;
  for (let i = 0; i < o.n; i++) { const r1 = (o.from ?? 0) + (i + 1) * o.step, s = ring(x, y, r1, r1 - o.wide); g.foeAfter(f, i * o.every * 0.4, () => { if (f.state !== 'dead' && f.state !== 'sleep') g.tell(f, s, FIRST + i * o.every * 0.6, true); }); g.foeAfter(f, FIRST + i * o.every, () => { if (f.state === 'dead' || f.state === 'sleep') return; foeStrike(g, f, s, dmgOf(f) * (o.dmg ?? 0.9), o.type ?? 'blunt', { push: 160, spare: !!o.spare?.() }); g.fx({ k: o.fx ?? 'ring', x, y, r: r1, type: o.type ?? 'blunt' }); }); }
}
/** まわりへ伸びる筋。 */
export function* spokes(g: Game, f: Foe, o: { n: number; len: number; w: number; wind: number; rec: number; turn?: number; times?: number; dmg?: number; type?: Wound; pose?: string; fx?: string; leave?: 'fire' | 'rot'; /** 立っている物の陰には届かない。 */ cover?: boolean; /** 筋に沿って、代わりに見せる絵。 */ show?: (l: Shape) => void }): Script {
  let a0 = face(g, f);
  for (let k = 0; k < (o.times ?? 1); k++) {
    pose(f, o.pose ?? 'attack', o.wind + 0.3, o.wind);
    const ls = Array.from({ length: o.n }, (_, i) => { const d = a0 + (i / o.n) * 6.283; return line(f.x, f.y, d, o.cover ? g.postOn(f.x, f.y, d, o.len, 0)?.d ?? o.len : o.len, o.w); });
    for (const l of ls) g.tell(f, l, o.wind);
    yield o.wind;
    for (const l of ls) { foeStrike(g, f, l, dmgOf(f) * (o.dmg ?? 1), o.type ?? 'cut', { push: 120 }); if (o.show) o.show(l); else g.fx({ k: o.fx ?? 'thrust', x: l.x, y: l.y, a: l.dir, r: l.r, type: o.type ?? 'cut', text: f.kind }); if (o.leave) for (let q = 40; q < l.r; q += 44) g.foePatch(o.leave, l.x + Math.cos(l.dir) * q, l.y + Math.sin(l.dir) * q, 20, 4, dmgOf(f) * 0.25, f.id); }
    a0 += o.turn ?? Math.PI / o.n;
    yield 0.12;
  }
  yield o.rec;
}
/** 跳んで落ちる。落ちる所は跳ぶ前に決まる。 */
export function* leapTo(g: Game, f: Foe, o: { r: number; air: number; rec: number; dmg?: number; type?: Wound; pose?: string; rings?: number; at?: { x: number; y: number }; heavy?: boolean; /** 物を折って落ちた時に、崩れる長さ。 */ stuck?: number }): Script {
  const t = o.at ?? g.targetOf(f), x = t.x, y = t.y, sx = f.x, sy = f.y;
  if (!o.at) face(g, f);
  pose(f, o.pose ?? 'attack', o.air + 0.75, 0.45 + o.air);
  g.tell(f, circle(x, y, o.r), 0.45 + o.air, false, false, 'shadow').cast = 'man';
  yield 0.45;
  f.immune = o.air;
  const n = Math.round(o.air * 60);
  for (let i = 1; i <= n; i++) { f.x = sx + ((x - sx) * i) / n; f.y = sy + ((y - sy) * i) / n; f.z = Math.sin((i / n) * 3.1416) * 70; yield 1 / 60; }
  f.z = 0; f.immune = 0;
  const p = g.zone.near(f.x, f.y, 8); f.x = p.x; f.y = p.y;
  foeStrike(g, f, circle(f.x, f.y, o.r), dmgOf(f) * (o.dmg ?? 1.4), o.type ?? 'blunt', { push: 260, heavy: o.heavy ?? true });
  const broke = g.smash(circle(f.x, f.y, o.r));
  g.fx({ k: 'slam', x: f.x, y: f.y, r: o.r, type: o.type ?? 'blunt', text: f.kind });
  if (broke && o.stuck) yield* topple(g, f, o.stuck);
  if (o.rings) rings(g, f, { n: o.rings, step: 62, every: 0.34, wide: 34, from: o.r - 10 });
  yield o.rec;
}
/** 突き進んだ先に立つ物があれば折り、主は t 秒よろめく。突進を誘い込む者への見返り。 */
export function crash(g: Game, f: Foe, t: number): boolean {
  if (!g.smash(circle(f.x + Math.cos(f.heading) * 20, f.y + Math.sin(f.heading) * 20, 22))) return false;
  stagger(g, f, t); return true;
}
/** 火薬の樽に火が移る。導火が走る間に離れれば巻き込まれない。形に掛かった山の数を返す。 */
function kegs(g: Game, f: Foe, s: Shape): number {
  const lit = g.zone.posts.filter((p) => p.kind === 'fieldhold' && p.variant === FIELDHOLD.KEGS && inShape(s, p.x, p.y, p.r));
  for (const p of lit) {
    const c = circle(p.x, p.y, 84); g.tell(f, c, 0.7, true, false, 'ember'); g.fx({ k: 'chargeup', x: p.x, y: p.y, n: 0.7 });
    g.foeAfter(f, 0.7, () => { if (p.breaks === undefined) return; g.smash(circle(p.x, p.y, 4)); foeStrike(g, f, c, dmgOf(f) * 1.3, 'fire', { push: 260, heavy: true, burn: 0.3 }); g.fx({ k: 'blast', x: p.x, y: p.y, r: 84, type: 'fire' }); g.foePatch('fire', p.x, p.y, 40, 5, dmgOf(f) * 0.3, f.id); if (f.state !== 'dead' && inShape(c, f.x, f.y, f.r)) stagger(g, f, 2.6); });
  }
  return lit.length;
}
/** 縄蔵の吊り荷。縄を切られた荷は、影の下へ落ちる。ヒルデがその下にいれば、しばらく起き上がれない。 */
export function loads(g: Game, f: Foe, s: Shape): void {
  for (const p of g.zone.posts.filter((q) => q.kind === 'fieldhold' && q.variant === FIELDHOLD.LOAD && inShape(s, q.x, q.y, q.r))) {
    const c = circle(p.x, p.y, 64); g.tell(f, c, 0.75, true, false, 'shadow').cast = 'rock';
    g.foeAfter(f, 0.75, () => { if (p.breaks === undefined) return; g.smash(circle(p.x, p.y, 4)); foeStrike(g, f, c, dmgOf(f) * 1.3, 'blunt', { push: 200, heavy: true }); g.fx({ k: 'rock', x: p.x, y: p.y, r: 64, type: 'blunt' }); if (f.state !== 'dead' && inShape(c, f.x, f.y, f.r)) stagger(g, f, 3); });
  }
}
/** 騎手の駆け抜け。樽の山へ突っ込めば火が移り、欄干に当たれば馬が膝を折る。止まったら true。 */
function* gallop(g: Game, f: Foe, o: { wind: number; dist: number; speed: number; dmg: number; w: number; rec: number }): Generator<number, boolean> {
  yield* charge(g, f, { ...o, rec: 0.02, heavy: true, trail: 'fire', pose: 'rear' });
  if (kegs(g, f, circle(f.x + Math.cos(f.heading) * 20, f.y + Math.sin(f.heading) * 20, 22))) { stagger(g, f, 1.2); return true; }
  if (crash(g, f, 1.9)) return true;
  yield o.rec; return false;
}
export function* call(g: Game, f: Foe, kinds: readonly string[], o: { r?: number; t?: number; pose?: string; cap?: number } = {}): Script {
  pose(f, o.pose ?? 'guard', o.t ?? 1); g.fx({ k: 'horn', x: f.x, y: f.y }); yield (o.t ?? 1) * 0.6;
  const room = (o.cap ?? 9) - g.inBattle(f);
  if (room > 0) kinds.slice(0, room).forEach((k, i) => { const a = (i / kinds.length) * 6.283 + g.rng.range(-0.3, 0.3), r = o.r ?? 130, p = g.zone.near(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 7); g.rise(k, p.x, p.y, f.level, f, true); });
  yield (o.t ?? 1) * 0.4 + 0.3;
}
/** 薙ぐ光。立っている物の陰には届かない。cover で物の側が変わる：何もなければ止まるだけ、break は主人公を庇った物が薙ぎ終わりに折れる（主のそばの物なら、主が下敷きになって崩れる）、mirror は近くで当て続けた光が跳ね返って物が割れ、主が崩れる。 */
export function* sweepBeam(g: Game, f: Foe, o: { len: number; w: number; turn: number; dur: number; dmg?: number; type?: Wound; pose?: string; fx?: string; cover?: 'break' | 'mirror' }): Script {
  const d0 = face(g, f) - o.turn / 2;
  pose(f, o.pose ?? 'attack', o.dur + 1, 0.8); g.held(f, line(f.x, f.y, d0, o.len, o.w), 0.85).spin = o.turn; g.fx({ k: 'chargeup', x: f.x, y: f.y, n: 0.85 });
  yield 0.85;
  let last = -1, held = 0, glass: Prop | null = null, hid: { x: number; y: number } | null = null;
  for (let t = 0; t < o.dur; t += 1 / 30) {
    const d = d0 + (o.turn * t) / o.dur, on = g.postOn(f.x, f.y, d, o.len, o.cover === 'break' ? 0 : 2), len = on ? on.d : o.len, h = g.hero; f.heading = d;
    if (o.cover === 'mirror') {
      // 遠くの二枚を続けてかすめても、どちらにも光は溜まらない。
      const now = on?.p.kind === 'highhold' && on.p.variant === HOLD.LENS ? on.p : null;
      if (glass !== now) { held = 0; glass = now; }
      if (glass && ++held === 8) {
        const dx = f.x-glass.x, dy = f.y-glass.y;
        g.fx({ k:'starline', x:glass.x, y:glass.y, a:Math.atan2(dy,dx), r:hypot(dx,dy), type:'holy' });
        g.smash(circle(glass.x,glass.y,6));
        yield* topple(g,f,2.4);
        return;
      }
    }
    if (on && o.cover === 'break' && inShape(line(f.x, f.y, d, o.len, o.w), h.x, h.y, h.r) && !inShape(line(f.x, f.y, d, len, o.w), h.x, h.y, h.r)) hid = on.p;
    g.fx({ k: o.fx ?? 'waxray', x: f.x, y: f.y, a: d, r: len, n: o.w, type: o.type ?? 'holy' });
    if (t - last > 0.35 && foeStrike(g, f, line(f.x, f.y, d, len, o.w), dmgOf(f) * (o.dmg ?? 0.8), o.type ?? 'holy', { push: 60 })) last = t;
    yield 1 / 30;
  }
  if (hid) { g.smash(circle(hid.x, hid.y, 6)); if (hypot(hid.x - f.x, hid.y - f.y) < 130) { stagger(g, f, 3); return; } }
  yield 0.8;
}
/** 鎖は獲物の向こうまで走る。相手の背に燭台があれば、引き寄せた火で主の手も焼ける。
 * 先に井戸の水を流しておくと、濡れた敷物の上では火が伸びず、車輪だけが脚に絡む。 */
function* tableChain(g: Game, f: Foe): Script {
  if (reachOf(g, f) < 104) {
    const a = face(g, f);
    pose(f, 'crouch', 0.36, 0.2);
    f.vx -= Math.cos(a) * 660; f.vy -= Math.sin(a) * 660;
    yield 0.36;
  }
  const a = face(g, f), s = line(f.x, f.y, a, 406, 12);
  pose(f, 'chain', 1.42, 0.82);
  g.tell(f, s, 0.82, false, false, 'chain');
  yield 0.82;
  foeStrike(g, f, s, dmgOf(f) * 0.9, 'blunt', { push: -340 });
  g.fx({ k: 'whip', x: s.x, y: s.y, a, r: s.r, text: f.kind });
  const hot = !f.horde && g.zone.posts.find(p => p.variant === HOLD.CANDLES && p.kind === 'highhold' && inShape(s, p.x, p.y, p.r));
  g.smash(s);
  if (!hot) { yield 0.74; return; }
  const wet = g.flags['manor/well2'], len = hypot(hot.x - f.x, hot.y - f.y);
  const steps = Math.ceil(Math.min(178, len) / 32);
  for (let i = 0; i < steps; i++) {
    const x = hot.x - Math.cos(a) * 32 * i, y = hot.y - Math.sin(a) * 32 * i;
    if (wet) { g.fx({ k: 'douse', x, y, r: 24 }); break; }
    g.foePatch('fire', x, y, 22, 4, dmgOf(f) * 0.24, f.id);
    yield 0.09;
  }
  if (len <= 218) {
    g.fx({ k: wet ? 'douse' : 'blast', x: f.x, y: f.y, r: 26 });
    yield* topple(g, f, 2.45);
  }
  yield 0.55;
}

/** 食いつく前に骸を奪える。咀嚼の途中でも残りの回復が止まる。 */
function* feast(g: Game, f: Foe): Script {
  const b = g.corpses(f.x, f.y, 420)[0];
  if (!b) return;
  yield* leapTo(g, f, { r: 40, air: 0.4, rec: 0.1, at: b });
  for (let i = 0; i < 3; i++) {
    pose(f, 'feed', 0.74, 0.36);
    yield 0.36;
    if (b.used || !g.bodies.includes(b) || hypot(b.x - f.x, b.y - f.y) > 50) {
      g.fx({ k: 'howl', x: f.x, y: f.y });
      yield* topple(g, f, 1.35);
      return;
    }
    f.hp = Math.min(f.max, f.hp + f.max * 0.009);
    g.fx({ k: 'drawblood', art: 'fed', x: b.x + Math.cos(f.heading) * 19, y: b.y + Math.sin(f.heading) * 19, r: 19, a: f.heading + Math.PI });
    yield 0.38;
  }
  g.takeCorpse(b);
  yield 0.3;
}

/** 肩を見て右へ抜けると、返しの爪も正面の空を裂く。血が半分を切ると、腰を下げて噛み直す。 */
function* rend(g: Game, f: Foe): Script {
  const dir = face(g, f);
  yield* blow(g, f, { wind: 0.55, rec: 0.13, reach: 78, w: 1.9, type: 'cut', lunge: 240, dmg: 0.7 });
  const s = arc(f.x, f.y, dir, 84, 2.65);
  f.heading = dir;
  pose(f, 'backhand', 0.97, 0.43);
  g.tell(f, s, 0.43, false, false, null);
  yield 0.43;
  foeStrike(g, f, s, dmgOf(f) * 0.74, 'cut', { push: 128 });
  g.fx({ k: 'foeswing', x: s.x, y: s.y, a: dir, r: s.r, n: s.w, type: 'cut', text: f.kind });
  if (!f.phase) { yield 1.05; return; }
  yield 0.29;
  yield* blow(g, f, { wind: 0.61, rec: 1.17, shape: 'line', pose: 'bite', reach: 112, w: 18, type: 'pierce', lunge: 385, dmg: 1, omen: 'blood', fx: 'thrust' });
}

/** 積まれた聖者から、その聖者の骨がもう離れたか（聖遺物台が割れたか）。 */
// 本拠へ来た個体には、討伐済みの脇の番人の弱点を持ち込まない。
const unsupported = (g: Game, f: Foe) => !f.horde && !!g.flags['won:' + g.zone.id + '/wing'];
const parted = (g: Game, saint: string): boolean => g.zone.props.some((p) => p.low && p.tag === `saint:${saint}`);
export const P = (n: number) => (_g: Game, f: Foe): boolean => f.phase >= n;
export const M = (id: string, min: number, max: number, cd: number, run: Move['run'], o: { w?: number; when?: Move['when'] } = {}): Move => ({ id, min, max, cd, run, ...(o.w !== undefined ? { w: o.w } : {}), ...(o.when ? { when: o.when } : {}) });
export const def = (d: Omit<FoeDef, 'ai'> & { ai?: FoeDef['ai'] }): FoeDef => ({ ai: 'melee', ...d });

// 武器の傷（切・突・打）への強さは 0.12 までに抑える。得物を替えないと倒せない主を作らない（設計書「戦い」）。
Object.assign(FOES, {
  headsman: def({ name: '首切り役人', hp: 1750, dmg: 21, speed: 54, r: 13, poise: 330, weak: { cut: 0.05, fire: 0.15 }, near: 44, sound: 'flesh', moves: [
    M('sweep', 0, 78, 2, (g, f) => blow(g, f, { wind: 0.72, rec: 0.55, reach: 88, w: 3.4, type: 'cut', lunge: 90, push: 200, pose: 'sweep' })),
    // 処刑剣が地に食い込み、しばらく動けない。背後へ回る隙になる。
    M('chop', 0, 130, 4, function* (g, f) { yield* blow(g, f, { wind: 0.85, rec: 0.1, shape: 'line', reach: 130, w: 17, type: 'cut', dmg: 1.6, lunge: 60, heavy: true, pose: 'chop' }); g.fx({ k: 'thud', x: f.x + Math.cos(f.heading) * 90, y: f.y + Math.sin(f.heading) * 90, r: 40 }); if (g.smash(line(f.x, f.y, f.heading, 130, 17))) { stagger(g, f, 2.4); return; } const rest = unsupported(g, f) ? 2.15 : 1.25; pose(f, 'kneel', rest); yield rest; }),
    M('triple', 0, 90, 6, function* (g, f) { yield* blow(g, f, { wind: 0.55, rec: 0.08, reach: 84, w: 2.4, type: 'cut', lunge: 140, pose: 'trail' }); yield* blow(g, f, { wind: 0.42, rec: 0.08, reach: 84, w: 2.4, type: 'cut', lunge: 160, pose: 'trail' }); yield* blow(g, f, { wind: 0.7, rec: 0.9, shape: 'line', reach: 120, w: 17, type: 'cut', dmg: 1.4, heavy: true, pose: 'chop' }); }, { when: P(1) }),
    // 鎖は、間に立つ物があれば、そこへ巻き付く。引き倒すまで、主は体勢を崩す。
    M('drag', 90, 320, 7, function* (g, f) {
      const d = face(g, f); pose(f, 'chain', 1.2, 0.8); g.held(f, line(f.x, f.y, d, 300, 13), 0.8, 'chain'); yield 0.8;
      const h = g.hero, on = g.postOn(f.x, f.y, d, 300), len = on ? on.d : 300, s = line(f.x, f.y, d, len, 13), hit = inShape(s, h.x, h.y, h.r);
      g.fx({ k: 'chain', x: f.x, y: f.y, a: d, r: len });
      if (foeStrike(g, f, s, dmgOf(f) * 0.5, 'blunt') && hit && h.ghost <= 0) g.yank(f.x + Math.cos(d) * 46, f.y + Math.sin(d) * 46);
      else if (on) { yield 0.3; g.smash(circle(on.p.x, on.p.y, 6)); stagger(g, f, 1.8); return; }
      yield 0.35;
      if (reachOf(g, f) < 90) yield* blow(g, f, { wind: 0.6, rec: 0.8, shape: 'line', reach: 124, w: 17, type: 'cut', dmg: 1.5, heavy: true, pose: 'chop' }); else yield 0.5;
    }),
    M('leap', 130, 420, 6, (g, f) => leapTo(g, f, { r: 62, air: 0.55, rec: 0.9, type: 'cut', pose: 'leap', rings: f.phase ? 2 : 0 })),
    M('heads', 0, 500, 15, (g, f) => {
      const line = ['zombie', 'zombie', f.phase ? 'hanged' : 'zombie'];
      return call(g, f, f.horde ? line : line.filter((_, i) => !g.flags['gallows/hang' + i]), { pose: 'call' });
    }, { w: 0.6, when: (g, f) => !!f.horde || [0, 1, 2].some(i => !g.flags['gallows/hang' + i]) }),
  ] }),
  warden: def({ name: '門扉の守備長', hp: 1620, dmg: 20, speed: 50, r: 14, poise: 340, weak: { blunt: 0.2, pierce: -0.06 }, near: 46, sound: 'armor', moves: [
    M('bash', 0, 70, 2, (g, f) => blow(g, f, { wind: 0.62, rec: 0.5, reach: 74, w: 2, dmg: 1, push: 300, heavy: f.phase === 0, lunge: 160 })),
    // 駆け抜けた後は、しばらく立ち直れない。立っている門柱や格子へ誘い込めば、それを折って、もっと長くよろめく。
    M('ram', 90, 420, 5, function* (g, f) { yield* charge(g, f, { wind: 0.85, dist: 420, speed: 390, rec: 0.05, dmg: 1.4, w: 26, heavy: true, pose: 'crouch' }); if (crash(g, f, 2.6)) return; pose(f, 'stagger', 1.6); yield 1.6; }, { when: (_g, f) => f.phase === 0 }),
    M('gate', 0, 170, 6, function* (g, f) { yield* blow(g, f, { wind: 0.95, rec: 0.1, shape: 'circle', ahead: 34, reach: 60, dmg: 1.3, heavy: true, pose: 'slam' }); g.smash(circle(f.x + Math.cos(f.heading) * 34, f.y + Math.sin(f.heading) * 34, 50)); rings(g, f, { n: 3, step: 74, every: 0.5, wide: 34, from: 20 }); yield 1.4; }),
    M('horn', 0, 600, 14, (g, f) => {
      const id = f.horde ? 0 : g.flags['fort/signal'];
      return call(g, f, id === 1 ? ['archer', 'archer'] : id === 2 ? ['skeleton', 'pavise'] : ['archer', 'archer', 'skeleton', 'skeleton'], { pose: 'horn', r: 190 });
    }, { w: 0.8, when: (g, f) => !!f.horde || g.flags['fort/signal'] !== 3 }),
    M('fury', 0, 90, 3, function* (g, f) { for (let i = 0; i < 3; i++) yield* blow(g, f, { wind: i ? 0.32 : 0.5, rec: i === 2 ? 0.9 : 0.08, reach: 70, w: 2.2, type: 'blunt', lunge: 200, dmg: 0.8, pose: ['sweep','backhand','chop'][i] }); }, { when: P(1), w: 1.6 }),
    M('cross', 60, 500, 6, (g, f) => leapTo(g, f, { r: 58, air: 0.45, rec: 0.5, rings: 2, pose: 'leap' }), { when: P(1) }),
  ], // 盾は、歩いて寄る間だけ上がっている。打つ時は下がるので、崩せない弓にも打ちどきがある。
  onUpdate(g, f) { if (f.phase === 0) f.guard = f.state === 'chase' && !unsupported(g, f) ? 0.6 : 0; } }),
  swordheap: def({ name: '剣塚の骸', hp: 1950, dmg: 22, speed: 48, r: 15, poise: 340, weak: { blunt: 0.25, holy: 0.1 }, near: 50, sound: 'metal', moves: [
    M('slam', 0, 74, 2, function* (g, f) { yield* blow(g, f, { wind: 0.7, rec: 0.05, shape: 'circle', ahead: 34, reach: 48, type: 'cut', push: 200, pose: 'slam' }); g.smash(circle(f.x + Math.cos(f.heading) * 34, f.y + Math.sin(f.heading) * 34, 40)); yield 0.5; }),
    // 地に刺さった剣が、まわりから順に突き上げる。筋は、立っている剣の列に当たるとそこで止まり、列は崩れる。
    M('thicket', 0, 400, 5, function* (g, f) {
      const n = f.phase ? 8 : 6, a0 = face(g, f);
      for (let k = 0; k < (f.phase ? 3 : 2); k++) {
        pose(f, 'slam', 1.05, 0.75);
        const ls = Array.from({ length: n }, (_, i) => { const d = a0 + ((i + k * 0.5) / n) * 6.283, on = g.postOn(f.x, f.y, d, 240, 0); return { s: line(f.x, f.y, d, on ? on.d : 240, 11), on }; });
        for (const l of ls) g.tell(f, l.s, 0.75);
        yield 0.75;
        for (const { s, on } of ls) { foeStrike(g, f, s, dmgOf(f), 'pierce', { push: 120 }); g.fx({ k: 'swords', x: s.x, y: s.y, a: s.dir, r: s.r, type: 'pierce' }); if (on) g.smash(circle(on.p.x, on.p.y, 6)); }
        yield 0.12;
      }
      yield 0.7;
    }, { when: (g, f) => !!f.horde || g.flags['swords/sword'] !== 1 }),
    M('rain', 80, 600, 7, function* (g, f) { pose(f, 'attack', 1.4, 0.8); drops(g, f, { n: f.phase ? 16 : 10, r: 25, wind: 0.75, every: 0.13, spread: 130, type: 'cut', fx: 'sword', lead: 0.4 }); yield 1.7; }, { when: (g, f) => !!f.horde || g.flags['swords/sword'] !== 2 }),
    // まわりの剣を身に集める。近い列から三つまでが、骸へ向かって飛ぶ。列が残っていなければ、手は空を掴む。
    M('gather', 0, 260, 11, function* (g, f) {
      pose(f, 'rise', 1.7, 1.3); const from = g.zone.posts.map((p) => ({ p, d: Math.hypot(p.x - f.x, p.y - f.y) })).filter((q) => q.d < 330).sort((p, q) => p.d - q.d).slice(0, unsupported(g, f) ? 1 : 3);
      const all = from.length ? [ring(f.x, f.y, 190, 74), ...from.filter((q) => q.d > 190).map(({ p, d }) => line(p.x, p.y, Math.atan2(f.y - p.y, f.x - p.x), d - 180, 15))] : [];
      for (const s of all) g.tell(f, s, 1.3); yield 1.3;
      if (!all.length) { g.fx({ k: 'thud', x: f.x, y: f.y, r: 30 }); stagger(g, f, 2); return; }
      let hit = false; for (const s of all) { const on = inShape(s, g.hero.x, g.hero.y, g.hero.r); foeStrike(g, f, s, dmgOf(f) * 1.3, 'cut', { push: s.shape === 'ring' ? -260 : 180, heavy: true, spare: on && hit }); hit ||= on; g.fx(s.shape === 'ring' ? { k: 'swordring', x: s.x, y: s.y, r: s.r, type: 'cut' } : { k: 'swords', x: s.x, y: s.y, a: s.dir, r: s.r, type: 'cut' }); }
      for (const { p } of from) g.smash(circle(p.x, p.y, 6)); yield 0.9;
    }, { when: P(1), w: 1.3 }),
    M('soldiers', 0, 600, 16, (g, f) => call(g, f, ['skeleton', 'skeleton', 'skeleton', 'deadknight'], { pose: 'rise' }), { w: 0.7, when: (g, f) => !!f.horde || g.flags['swords/sword'] !== 3 }),
  ] }),
  rider: def({ name: '橋を焼いた騎手', hp: 2100, dmg: 18, speed: 112, r: 15, poise: 320, weak: { holy: 0.1, fire: -0.6 }, near: 90, sound: 'bone', moves: [
    // 欄干の陰や火薬の樽の前に立ち、駆け込ませる。
    M('charge', 70, 600, 2.4, function* (g, f) { yield* gallop(g, f, { wind: 0.62, dist: 460, speed: 520, rec: 0.55, dmg: 1.3, w: 23 }); }),
    M('pass', 70, 600, 7, function* (g, f) { const n = unsupported(g, f) ? 2 : 3; for (let i = 0; i < n; i++) if (yield* gallop(g, f, { wind: i ? 0.4 : 0.65, dist: 380, speed: 560, rec: i === n - 1 ? 1.1 : 0.1, dmg: 1.1, w: 22 })) return; }, { when: P(1), w: 1.4 }),
    M('stomp', 0, 84, 3, function* (g, f) { yield* blow(g, f, { wind: 0.7, rec: 0.1, shape: 'circle', ahead: 18, reach: 62, dmg: 1.2, heavy: true, pose: 'stomp', burn: 0.25 }); rings(g, f, { n: f.phase ? 3 : 2, step: 62, every: 0.32, wide: 34, from: 40, type: 'fire', fx: 'firering' }); yield 0.9; }),
    M('lance', 0, 110, 2, (g, f) => blow(g, f, { wind: 0.55, rec: 0.45, reach: 104, w: 2.6, type: 'cut', push: 220 })),
    M('burning', 0, 900, 12, function* (g, f) { pose(f, 'rear', 1.2, 0.7); drops(g, f, { n: 12, r: 34, wind: 0.95, every: 0.2, spread: 210, type: 'fire', fx: 'blast', leave: 'fire' }); yield 0.7; /* 主人公の近くの樽にも、降る火が移る */ kegs(g, f, circle(g.hero.x, g.hero.y, 150)); yield 0.7; }, { w: 0.9 }),
  ] }),
  toller: def({ name: '鐘守り', hp: 2200, dmg: 23, speed: 44, r: 15, poise: 420, weak: { blunt: 0.2, cut: -0.12 }, near: 50, sound: 'metal', moves: [
    M('bash', 0, 76, 2, (g, f) => blow(g, f, { wind: 0.7, rec: 0.5, reach: 80, w: 2.4, push: 240, lunge: 110, pose: 'bash' })),
    // 被った鐘を打つ：輪が内から外へ、次に外から内へ来る。音は束ね柱の陰には届かないので、柱が立っている間は、そこでもしのげる。
    M('toll', 0, 500, 5.5, function* (g, f) {
      // 撞く前は中断できる。鳴った後は音と同じだけ柱の陰を残す。返りの音は改めて鳴らす。
      const echo = f.phase && !unsupported(g, f);
      pose(f, 'horn', 1.4, 0.5);
      for (const l of lees(g, f, 'pier', 0)) g.tell(f, l, 0.5, false, true);
      yield 0.5;
      const at = { x: f.x, y: f.y };
      lees(g, f, 'pier', FIRST + 3 * 0.42);
      g.fx({ k: 'peal', ...at });
      rings(g, f, { n: 4, step: 66, every: 0.42, wide: 36, from: 10, spare: () => sheltered(g, at, 'pier') });
      yield 1.9;
      if (echo) {
        const back = { x: f.x, y: f.y };
        lees(g, f, 'pier', 1.7);
        for (let i = 0; i < 4; i++) {
          const r = 264 - i * 62, s = ring(back.x, back.y, r, r - 36);
          g.foeAfter(f, i * 0.4, () => { if (f.state !== 'dead' && f.state !== 'sleep') g.tell(f, s, 0.5, true); });
          g.foeAfter(f, 0.5 + i * 0.4, () => {
            if (f.state === 'dead' || f.state === 'sleep') return;
            foeStrike(g, f, s, dmgOf(f) * 0.9, 'blunt', { push: -120, spare: sheltered(g, back, 'pier') });
            g.fx({ k: 'ring', ...back, r, type: 'blunt' });
          });
        }
        yield 2.1;
      }
      yield 0.5;
    }),
    // 着地で柱が折れる。鐘の架を折ると、吊ってあった鐘が自分の上に落ちる。
    M('heave', 40, 330, 5, function* (g, f) { const bells = holds(g, 'belfry').length; yield* leapTo(g, f, { r: 74, air: 0.65, rec: 0.2, dmg: 1.5, pose: 'heave' }); if (holds(g, 'belfry').length < bells) { g.fx({ k: 'bell', x: f.x, y: f.y, r: 120 }); stagger(g, f, 2.6); return; } pose(f, 'stagger', 1.3); yield 1.3; }),
    M('flood', 0, 900, 15, function* (g, f) { yield* call(g, f, ['zombie', 'zombie', 'hanged', 'zombie'], { pose: 'horn', r: 170 }); }, { w: 0.7 }),
    M('swing', 0, 120, 4, function* (g, f) { for (let i = 0; i < 3; i++) yield* blow(g, f, { wind: i ? 0.42 : 0.65, rec: i === 2 ? 0.9 : 0.05, shape: 'circle', reach: 86, dmg: 0.85, push: 210, pose: 'attack' }); }, { when: P(1) }),
  ] }),
  plague: def({ name: '宿に沈んだ者たち', hp: 2300, dmg: 22, speed: 46, r: 16, poise: 360, weak: { fire: 0.35, pierce: -0.1, taint: -0.5 }, near: 48, sound: 'flesh', moves: [
    // 打った所の浮き床は割れる。満ち潮をしのぐ床がなくならないよう、二つは残る。
    M('slam', 0, 76, 2, function* (g, f) { yield* blow(g, f, { wind: 0.68, rec: 0.05, shape: 'circle', ahead: 36, reach: 50, push: 200, pose: 'slam', rot: 0.12 }); if (holds(g, 'raft').length > 2) { const at = circle(f.x + Math.cos(f.heading) * 36 * f.scale, f.y + Math.sin(f.heading) * 36 * f.scale, 1), p = holds(g, 'raft').find((q) => inShape(at, q.x, q.y, q.r)); if (p) fell(g, 'raft', circle(p.x, p.y, 1)); } yield 0.45; }),
    M('grab', 0, 110, 6, function* (g, f) { yield* blow(g, f, { wind: 0.85, rec: 0.7, shape: 'line', reach: 120, w: 20, dmg: 1.4, root: 1.1, push: -260, heavy: true, pose: 'grab', fx: 'drag' }); }),
    M('spew', 60, 500, 5, function* (g, f) { pose(f, 'attack', 1.6, 0.7); drops(g, f, { n: f.phase ? 12 : 8, r: 34, wind: 0.85, every: 0.15, spread: 150, type: 'taint', fx: 'gore', leave: 'rot', dmg: 0.7 }); yield 1.8; }),
    M('birth', 0, 900, 12, (g, f) => call(g, f, unsupported(g, f) ? ['zombie', 'zombie'] : f.phase ? ['bloated', 'bloated', 'zombie', 'zombie'] : ['bloated', 'zombie', 'zombie'], { pose: 'grab', r: 90 })),
    // 床の一面が穢れ、まだ割れていない浮き床の上だけが残る。
    M('tide', 0, 900, 14, function* (g, f) {
      const c = f.homeX, e = f.homeY, boards = holds(g, 'raft'), safe = boards.length ? boards.map((p) => circle(p.x, p.y, 50)) : [0, 1, 2].map((i) => { const a = g.rng.range(0, 1) + i * 2.09, d = g.rng.range(90, 170); return circle(c + Math.cos(a) * d, e + Math.sin(a) * d, 52); });
      pose(f, 'attack', 3, 2.2); g.tell(f, circle(c, e, 330), 2.2); for (const s of safe) g.tell(f, s, 2.2, false, true); yield 2.2;
      if (!safe.some((s) => onSafe(g, s))) foeStrike(g, f, circle(c, e, 330), dmgOf(f) * 1.6, 'taint', { rot: 0.4 * dmgOf(f) }); strew(g, f, 'mire', 40, 80, 'taint', { x: c, y: e })(circle(c, e, 330), safe); yield 1;
    }, { when: P(1), w: 1.4 }),
  ] }),
  root: def({ name: '首吊りの巨木', hp: 2400, dmg: 19, speed: 0, r: 24, poise: 520, weak: { fire: 0.45, cut: 0.1, pierce: -0.12 }, near: 0, ai: 'rooted', rooted: true, sound: 'wood', moves: [
    // 薙いだ枝が支え木を払うと、支えられていた自分の大枝が落ちて来る。
    M('lash', 0, 150, 2, function* (g, f) { yield* blow(g, f, { wind: 0.75, rec: 0.12, reach: 150, w: 2, type: 'cut', push: 240, omen: 'root' }); /* 枝は画面の外まで上がり、構えだけでは薙ぐ側が見えない */ if (fell(g, 'prop', arc(f.x, f.y, f.heading, 150 * f.scale, 1.3)).length) { stagger(g, f, 2.2); return; } yield 0.38; }),
    // 根の列は、名の石塚に当たるとそこで止まり、石塚を崩す。
    M('roots', 0, 700, 4.5, function* (g, f) { pose(f, 'slam', 1.2, 0.7); const n = f.phase && (f.horde || !g.flags['won:tree/heart0']) ? 3 : 1; for (let k = 0; k < n; k++) { while (g.hero.statuses.root > 0) yield 0.1; /* 掛かっている間に次を伸ばすと、抜けられない */ pose(f, 'slam', 1.1, 0.6); const d = face(g, f), on = holds(g, 'cairn').map((p) => ({ p, d: (p.x - f.x) * Math.cos(d) + (p.y - f.y) * Math.sin(d) })).filter((q) => q.d > 60 && inShape(line(f.x, f.y, d, 460, 14), q.p.x, q.p.y, q.p.r)).sort((q, r) => q.d - r.d)[0], len = on ? Math.max(1, Math.floor((on.d - 50) / 46) + 1) : 9; if (on) g.foeAfter(f, 0.6 + (len - 1) * 0.07, () => fell(g, 'cairn', circle(on.p.x, on.p.y, 1))); let hit = false; /* 円は重なっているが、受けるのは一列に一度 */ for (let i = 0; i < len; i++) { const x = f.x + Math.cos(d) * (50 + i * 46), y = f.y + Math.sin(d) * (50 + i * 46); g.foeAfter(f, i * 0.07, () => g.tell(f, circle(x, y, 27), 0.6, true)); g.foeAfter(f, 0.6 + i * 0.07, () => { if (f.state !== 'dead') { const on = inShape(circle(x, y, 27), g.hero.x, g.hero.y, g.hero.r); if (!on || !hit) foeStrike(g, f, circle(x, y, 27), dmgOf(f), 'pierce', { root: 0.6 }); hit ||= on; g.fx({ k: 'roots', x, y, r: 27 }); } }); } yield 0.85; } yield 1.1; }),
    M('hang', 0, 900, 11, (g, f) => call(g, f, ['hanged', 'hanged', f.phase ? 'hanged' : 'crow', 'crow'], { r: 210 }), { when: (g, f) => !!f.horde || !g.flags['won:tree/heart1'] }),
    M('fall', 0, 900, 6, function* (g, f) { pose(f, 'slam', 1.4, 0.8); drops(g, f, { n: !f.horde && g.flags['won:tree/heart2'] ? 4 : f.phase ? 14 : 9, r: 30, wind: 0.85, every: 0.16, spread: 150, fx: 'hangfall' }); yield 1.6; }),
    M('cage', 0, 900, 13, function* (g, f) { const { x, y } = g.hero, s = ring(x, y, 120, 58); g.tell(f, s, 1.05); pose(f, 'slam', 1.6, 1); yield 1.05; foeStrike(g, f, s, dmgOf(f) * 1.2, 'pierce', { root: unsupported(g, f) ? 0 : 1 }); g.fx({ k: 'rootring', x, y, r: 120 }); g.tell(f, circle(x, y, 58), 0.9); yield 0.9; foeStrike(g, f, circle(x, y, 58), dmgOf(f) * 1.3, 'pierce', { heavy: true }); g.fx({ k: 'roots', x, y, r: 58 }); yield 0.9; }, { when: P(1) }),
  ] }),
  lampkeeper: def({ name: '灯守り', hp: 2300, dmg: 19, speed: 66, r: 12, poise: 300, weak: { holy: -0.4, taint: 0.2 }, near: 130, ai: 'fly', walls: 'through', nobody: true, sound: 'ghost', moves: [
    M('beam', 60, 600, 5, (g, f) => sweepBeam(g, f, { len: unsupported(g, f) ? 231 : 420, w: 11, turn: (g.rng.chance(0.5) ? 1 : -1) * (f.phase ? 2.6 : 1.8), dur: f.phase ? 1.9 : 1.6 })),
    M('motes', 40, 500, 3, (g, f) => bolt(g, f, { wind: 0.65, rec: 0.6, speed: 160, look: 'foemote', type: 'holy', n: f.phase ? 5 : 3, spread: 0.45, home: 1.4, r: 8 })),
    // 立っている灯台のそばへ移り、いた所で灯が弾ける。灯台を倒してしまうと、移った先でよろめく。
    M('blink', 0, 110, 4, function* (g, f) {
      pose(f, 'attack', 0.8, 0.4); yield 0.35; g.fx({ k: 'vanish', x: f.x, y: f.y });
      const { x, y } = f, far = holds(g, 'stand').filter((p) => Math.hypot(p.x - x, p.y - y) > 110), t = far.length ? g.rng.pick(far) : null, a = g.rng.range(0, 6.283), p = t ? g.zone.near(t.x + (f.homeX - t.x) * 0.16, t.y + (f.homeY - t.y) * 0.16, 10) : g.zone.near(g.hero.x + Math.cos(a) * 190, g.hero.y + Math.sin(a) * 190, 10);
      f.x = p.x; f.y = p.y; g.fx({ k: 'vanish', x: f.x, y: f.y }); const s = circle(x, y, 62); g.tell(f, s, 0.6, true);
      g.foeAfter(f, 0.6, () => { if (f.state === 'dead') return; foeStrike(g, f, s, dmgOf(f) * 1.1, 'holy', { push: 180 }); g.fx({ k: 'waxburst', x, y, r: 62, type: 'holy' }); fell(g, 'screen', s); const down = fell(g, 'stand', s); for (const q of down) g.foePatch('fire', q.x, q.y, 44, 6, dmgOf(f) * 0.25, f.id); if (down.length) stagger(g, f, 2); });
      yield 0.7;
    }),
    M('unveil', 0, 520, 7.6, uncover, { w:1.4 }),
    M('choir', 0, 900, 14, (g, f) => call(g, f, ['wraith', 'wraith', 'wraith'], { r: 160 }), { w: 0.7 }),
  ] }),
  quarry: def({ name: '奈落の蟲', hp: 1950, dmg: 19, speed: 78, r: 16, poise: 380, weak: { cut: 0.15, fire: 0.15, blunt: -0.1 }, near: 0, sound: 'flesh', moves: [
    M('burrow', 0, 900, 6, function* (g, f) { const n = unsupported(g, f) ? 1 : f.phase ? 3 : 2; for (let k = 0; k < n; k++) { pose(f, 'crouch', 0.35, 0.18); yield 0.35; f.hidden = true; g.fx({ k: 'dirt', x: f.x, y: f.y, r: 30 }); for (let t = 0; t < 1.5; t += 1 / 30) { const h = g.hero, a = Math.atan2(h.y - f.y, h.x - f.x), d = hypot(h.x - f.x, h.y - f.y); if (d < 12) break; f.x += Math.cos(a) * Math.min(d, 6.6); f.y += Math.sin(a) * Math.min(d, 6.6); if (Math.round(t * 30) % 3 === 0) g.fx({ k: 'dirt', x: f.x, y: f.y, r: 16 }); yield 1 / 30; } g.tell(f, circle(f.x, f.y, 58), 0.8); yield 0.8; f.hidden = false; pose(f, 'rise', 0.6, 0.08); foeStrike(g, f, circle(f.x, f.y, 58), dmgOf(f) * 1.3, 'pierce', { push: 260, heavy: true }); g.fx({ k: 'slam', x: f.x, y: f.y, r: 58, type: 'blunt' }); if (g.smash(circle(f.x, f.y, 58))) { g.fx({ k: 'rock', x: f.x, y: f.y, r: 40, type: 'blunt' }); yield* topple(g, f, 2.6); } /* 櫓の脚を折ると、吊り石が頭へ落ちる */ if (k === n - 1) rings(g, f, { n: 2, step: 60, every: 0.34, wide: 32, from: 50 }); yield 0.5; } pose(f, 'stagger', 2.2); yield 2.2; }),
    M('rocks', 0, 900, 7, function* (g, f) { pose(f, 'attack', 1.5, 0.5); g.fx({ k: 'quake', x: f.x, y: f.y }); drops(g, f, { n: f.phase ? 18 : 12, r: 32, wind: 0.95, every: 0.13, spread: 190, fx: 'rock', lead: 0.4 }); yield 1.9; }),
    M('lash', 0, 110, 2, (g, f) => blow(g, f, { wind: 0.62, rec: 0.55, reach: 112, w: 2.8, push: 240, pose: 'sweep' })),
    M('spit', 90, 600, 4, (g, f) => bolt(g, f, { wind: 0.6, rec: 0.6, pose: 'spill', speed: 260, look: 'bile', type: 'taint', n: 5, spread: 0.24, rot: 0.12, r: 8, mouth: 84 })),
  ] }),
  bones: def({ name: '骨の谷の王', hp: 2600, dmg: 26, speed: 46, r: 17, poise: 430, weak: { blunt: 0.3, pierce: -0.12, holy: 0.1 }, near: 56, sound: 'bone', moves: [
    // 拳が骨の束を割ると、体を継ぐ数が足りなくなって膝をつく。
    M('fist', 0, 90, 2, function* (g, f) { yield* blow(g, f, { wind: 0.7, rec: 0.1, shape: 'circle', ahead: 44, reach: 54, dmg: 1.1, push: 230, heavy: true, pose: 'slam' }); if (g.smash(circle(f.x + Math.cos(f.heading) * 44, f.y + Math.sin(f.heading) * 44, 54))) yield* topple(g, f, 2.2); yield 0.4; }),
    M('swipe', 0, 110, 3, (g, f) => blow(g, f, { wind: 0.65, rec: 0.5, reach: 112, w: 3, push: 260, pose: 'sweep' })),
    M('ribs', 0, 600, 6, (g, f) => spokes(g, f, { n: 5, len: 300, w: 15, wind: 0.8, rec: 0.7, times: f.phase ? 3 : 2, turn: 0.42, type: 'pierce', fx: 'ribline', pose: 'heave' })),
    // 肋の壁がまわりを囲み、内へ縮む。切れ目から抜ける。
    M('cage', 0, 900, 12, function* (g, f) { const { x, y } = g.hero, gap = g.rng.range(0, 6.283); pose(f, 'heave', 2.6, 0.8); for (let i = 0; i < 4; i++) { const r = 170 - i * 36; g.foeAfter(f, i * 0.42, () => { for (let k = 1; k < 9; k++) { if (k === 4 && unsupported(g, f)) continue; const a = gap + k * 0.698, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; g.tell(f, circle(px, py, 30), 0.6, true); g.foeAfter(f, 0.6, () => { if (f.state !== 'dead') { foeStrike(g, f, circle(px, py, 30), dmgOf(f), 'pierce', { push: 100 }); g.fx({ k: 'ribrise', x: px, y: py, r: 30, type: 'pierce' }); } }); } }); } yield 2.5; }, { when: P(1), w: 1.3 }),
    // 立つには数が要る。残っている束の数だけ起きるので、割らせた分だけ呼べなくなる。
    M('muster', 0, 900, 13, (g, f) => {
      const field = (i: number) => f.horde || !g.flags['won:valley/flag' + i];
      const files = [...(field(0) ? ['archer'] : []), ...(field(2) ? ['armor'] : []), ...(field(1) ? ['banner'] : []), 'skeleton', 'skeleton'];
      const heaps = g.zone.posts.filter(p => p.kind === 'highhold' && p.variant === HOLD.BUNDLE);
      return call(g, f, files.slice(0, 1 + heaps.length), { r: 150 });
    }, { when: (g, f) => !!f.horde || [0, 1, 2].some(i => !g.flags['won:valley/flag' + i]) }),
    M('leap', 150, 600, 6, (g, f) => leapTo(g, f, { r: 80, air: 0.7, rec: 0.9, rings: f.phase ? 3 : 1, pose: 'slam', stuck: 2.2 })),
  ] }),
  stargazer: def({ name: '星読み', hp: 2500, dmg: 26, speed: 60, r: 12, poise: 300, weak: { cut: 0.1, holy: -0.2 }, near: 150, ai: 'fly', sound: 'ghost', nobody: true, moves: [
    // 星座の形に落ちる。線の間が空く。
    M('constellation', 0, 900, 5, function* (g, f) { pose(f, 'sweep', 1.6, 1); const { x, y } = g.hero, a0 = g.rng.range(0, 6.283), n = f.phase ? 7 : 5; const pts = Array.from({ length: n }, (_, i) => ({ x: x + Math.cos(a0 + (i * 6.283 * 2) / n) * 130, y: y + Math.sin(a0 + (i * 6.283 * 2) / n) * 130 })); pts.forEach((p, i) => { const q = pts[(i + 1) % n], l = line(p.x, p.y, Math.atan2(q.y - p.y, q.x - p.x), hypot(q.x - p.x, q.y - p.y), 9); g.foeAfter(f, i * 0.12, () => g.tell(f, l, 1.05 - i * 0.04, true)); g.foeAfter(f, 1.05 + i * 0.08, () => { if (f.state !== 'dead') { foeStrike(g, f, l, dmgOf(f), 'holy', { push: 60 }); g.fx({ k: 'starline', x: l.x, y: l.y, a: l.dir, r: l.r, type: 'holy' }); } }); }); yield 2.4; }),
    M('fall', 0, 900, 6.4, (g, f) => transit(g, f, unsupported(g, f))),
    M('rays', 0, 700, 7, (g, f) => sweepBeam(g, f, { len: 460, w: 10, turn: (g.rng.chance(0.5) ? 1 : -1) * 2.4, dur: 1.9, cover: 'mirror', pose: 'horn', fx: 'coldray' }), { when: P(1) }),
    M('step', 0, 120, 4.8, retreat),
    M('well', 0, 900, 12, function* (g, f) { pose(f, 'heave', 2.4, 1.8); const x = f.x, y = f.y; g.tell(f, circle(x, y, 150), 1.9); g.fx({ k: 'chargeup', x, y, n: 1.9 }); for (let t = 0; t < 1.9; t += 1 / 30) { const h = g.hero, a = Math.atan2(y - h.y, x - h.x), d = hypot(x - h.x, y - h.y); if (d < 380 && h.ghost <= 0) { h.vx += Math.cos(a) * 11; h.vy += Math.sin(a) * 11; } yield 1 / 30; } foeStrike(g, f, circle(x, y, 150), dmgOf(f) * 1.8, 'holy', { push: 380, heavy: true }); g.fx({ k: 'starnova', x, y, r: 150, type: 'holy' }); yield 1.1; }, { when: P(1) }),
  ] }),
  manor: def({ name: '館の主', hp: 2600, dmg: 20, speed: 104, r: 14, poise: 330, weak: { fire: -0.2, holy: 0.15 }, near: 60, sound: 'flesh', moves: [
    M('rend', 0, 80, 4.5, rend),
    M('pounce', 80, 480, 3.2, function* (g, f) { const n = f.phase ? 3 : 1; for (let i = 0; i < n; i++) yield* leapTo(g, f, { r: 56, air: i ? 0.34 : 0.42, rec: i === n - 1 ? 0.95 : 0.05, type: 'cut', pose: 'crouch', stuck: 2.2 }); }), // 長机を踏み抜くと、割れた板に足を取られる
    M('hounds', 0, 900, 11, (g, f) => call(g, f, !f.horde && g.flags['manor/well1'] ? ['dog'] : ['dog', 'dog', 'dog', 'dog'], { pose: 'chain', r: 160 })),
    // 骸を喰って癒える。骸を先に片付けるか、喰う間に崩す。
    M('feed', 0, 900, 9, feast, { when: (g, f) => !unsupported(g, f) && f.hp < f.max * 0.8 && g.corpses(f.x, f.y, 420).length > 0, w: 1.2 }),
    M('chain', 0, 400, 7.4, tableChain, { w: 1.3 }),
    M('fires', 0, 900, 10, function* (g, f) { pose(f, 'chain', 1.2, 0.6); drops(g, f, { n: !f.horde && g.flags['manor/well2'] ? 5 : 12, r: 34, wind: 0.9, every: 0.16, spread: 170, type: 'fire', fx: 'blast', leave: 'fire' }); yield 1.3; }, { when: P(1) }),
  ] }),
  // 三人の聖遺物台を、自分の一打で割らせる。割れるたびに一人分の骨が離れて崩れ、その聖者の技が弱る。骨の棚を割ると、棚の骨が起きる。
  reliquary: def({ name: '積まれた聖者', hp: 2200, dmg: 26, speed: 42, r: 16, poise: 420, weak: { blunt: 0.25, holy: -0.4, taint: 0.1 }, near: 54, sound: 'bone', moves: [
    M('slam', 0, 80, 2, function* (g, f) {
      const heavy = !parted(g, 'helm'); yield* blow(g, f, { wind: 0.7, rec: 0.1, shape: 'circle', ahead: 38, reach: 52, push: 220, pose: 'slam', heavy, omen: 'bone' });
      const s = circle(f.x + Math.cos(f.heading) * 38, f.y + Math.sin(f.heading) * 38, 56), hit = g.zone.posts.filter((p) => inShape(s, p.x, p.y, p.r || 14)); g.smash(s);
      const saint = hit.find((p) => p.tag?.startsWith('saint:'));
      if (saint) { g.fx({ k: 'summon', x: saint.x, y: saint.y }); g.fx({ k: 'gore', x: f.x, y: f.y, r: 40, type: 'blunt', text: f.kind }); stagger(g, f, 3); return; }
      for (const p of hit) { const q = g.zone.near(p.x + (f.x - p.x) * 0.4, p.y + (f.y - p.y) * 0.4, 7); g.rise('skeleton', q.x, q.y, f.level, f, true); }
      yield 0.4;
    }),
    M('swipe', 0, 84, 4, (g, f) => blow(g, f, { wind: 0.75, rec: 0.55, reach: 92, w: 2.8, push: 240, lunge: 70, pose: 'attack' }), { w: 0.7 }),
    M('spill', 0, 400, 5, function* (g, f) { yield* call(g, f, ['skeleton', 'skeleton', 'skeleton'], { pose: 'spill', r: 70, cap: 12 }); }, { when: (g, f) => !unsupported(g, f) }),
    M('hymn', 0, 900, 6, function* (g, f) { pose(f, 'rise', 1.5, 0.6); drops(g, f, { n: parted(g, 'lamp') ? 7 : 14, r: 32, wind: 0.85, every: 0.14, spread: 150, type: 'holy', fx: 'waxfall' }); yield parted(g, 'lamp') ? 1.2 : 1.7; }),
    M('spokes', 0, 500, 6, (g, f) => spokes(g, f, { n: parted(g, 'sword') ? 4 : 6, len: 280, w: 12, wind: 0.75, rec: 0.6, times: parted(g, 'sword') ? 2 : 3, turn: 0.35, type: 'holy', pose: 'slam', fx: 'waxline' })),
  ] }),
  // 光はすべて柱で途切れる。薙ぐ光を一度受け切った柱は折れ、大司教の側へ倒れれば、大司教が下敷きになる。
  bishop: def({ name: '眠らせぬ大司教', hp: 2150, dmg: 27, speed: 56, r: 13, poise: 360, weak: { holy: -0.4, taint: 0.15 }, near: 140, ai: 'fly', sound: 'ghost', nobody: true, moves: [
    M('halo', 0, 700, 5, function* (g, f) { pose(f, 'slam', 1.4, 0.6); rings(g, f, { n: 5, step: 62, every: 0.36, wide: 32, from: 20, type: 'holy', fx: 'waxring' }); yield 2.3; }),
    M('pillars', 0, 900, 4, function* (g, f) { pose(f, 'attack', 1.3, 0.7); drops(g, f, { n: f.phase ? 16 : 10, r: 32, wind: 0.8, every: 0.15, spread: 140, type: 'holy', fx: 'waxfall', lead: 0.5 }); yield 1.6; }),
    // 寄られた時だけ、杖で薙ぐ。傍の柱に当たると、柱の頭が落ちて来る。
    M('staff', 0, 74, 5, function* (g, f) { yield* blow(g, f, { wind: 0.8, rec: 0.1, reach: 86, w: 2.6, dmg: 0.8, push: 260, pose: 'sweep' }); if (g.smash(arc(f.x, f.y, f.heading, 86, 2.6))) { stagger(g, f, 2.4); return; } yield 0.6; }, { w: 0.8 }),
    M('cross', 0, 700, 7, (g, f) => spokes(g, f, { n: 4, len: 420, w: 15, wind: 0.85, rec: 0.6, times: f.phase ? 4 : 2, turn: 0.4, type: 'holy', fx: 'waxline', pose: 'slam', cover: true })),
    M('beam', 80, 700, 8, (g, f) => sweepBeam(g, f, { len: 460, w: 12, turn: (g.rng.chance(0.5) ? 1 : -1) * 3, dur: 2.1, pose: 'attack', cover: 'break' }), { when: P(1) }),
    M('wake', 0, 900, 14, (g, f) => call(g, f, ['deadknight', 'deadknight', 'wraith', 'wraith'], { r: 180, pose: 'spill' })),
  ] }),
  // 最初の番人：主人公と同じ間合いで動き、回避と踏み込みを使う。肩の閂は石の間より長く、駆け抜ける先に数え石があると引っ掛かって転ぶ。
  firstkeeper: def({ name: '最初の番人', hp: 2850, dmg: 22, speed: 98, r: 10, poise: 330, weak: {}, near: 46, sound: 'armor', moves: [
    M('combo', 0, 66, 4.6, function* (g, f) { yield* blow(g, f, { wind: 0.45, rec: 0.06, reach: 60, w: 2, type: 'cut', lunge: 170, dmg: 0.7 }); yield* blow(g, f, { wind: 0.32, rec: 0.06, reach: 60, w: 2, type: 'cut', lunge: 170, dmg: 0.7 }); yield* blow(g, f, { wind: 0.55, rec: 1, reach: 72, w: 2.8, type: 'blunt', lunge: 260, dmg: 1.1, heavy: true, pose: 'sweep', omen: null }); }),
    // 閂を肩から下ろす。鎖を投げた時点で向きは固定。両脇を打った後、空いた中央へ樫の横木を突き出す。
    M('yoke', 0, 105, 6.2, function* (g, f) {
      const dir = face(g, f), c = Math.cos(dir), n = Math.sin(dir);
      pose(f, 'chain', 0.92, 0.72);
      const chains = [-23, 23].map(off => {
        const x = f.x - n * off, y = f.y + c * off;
        const s = line(x, y, dir, g.postOn(x, y, dir, 104, 6)?.d ?? 104, 7);
        g.tell(f, s, 0.72, false, false, 'chain');
        return s;
      });
      yield 0.72;
      for (const s of chains) {
        g.fx({ k: 'chain', x: s.x, y: s.y, a: dir, r: s.r, text: f.kind });
        foeStrike(g, f, s, 0.72 * dmgOf(f), 'cut', { incoming: dir + Math.PI, push: 105 });
      }
      yield 0.2;
      const bar = line(f.x, f.y, dir, 62, 18);
      pose(f, 'bash', 1.66, 0.66); g.tell(f, bar, 0.66);
      yield 0.66;
      f.vx += c * 285; f.vy += n * 285;
      foeStrike(g, f, bar, 1.15 * dmgOf(f), 'blunt', { incoming: dir + Math.PI, push: 360, heavy: true });
      g.fx({ k: 'gatebar', x: bar.x, y: bar.y, a: dir, r: bar.r, text: f.kind });
      yield 1;
    }),
    M('lunge', 60, 330, 4.4, function* (g, f) {
      const n = f.phase ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const run = charge(g, f, { wind: i ? 0.3 : 0.45, dist: 260, speed: 720, rec: i === n - 1 ? 0.6 : 0.08, dmg: 1.1, w: 15, type: 'cut', pose: 'crouch' });
        for (let s = run.next(); !s.done; s = run.next()) { yield s.value; if (f.pose !== 'crouch' && g.smash(circle(f.x, f.y, 22))) { stagger(g, f, 2.4); return; } }
      }
    }),
    M('leap', 100, 460, 5, (g, f) => leapTo(g, f, { r: 64, air: 0.42, rec: 0.7, type: 'blunt', rings: f.phase ? 3 : 1, pose: 'chop' })),
    M('stance', 0, 160, 7, function* (g, f) { pose(f, 'guard', 1.1); f.guard = 0.95; const hp = f.hp; for (let t = 0; t < 1.1; t += 0.05) { face(g, f); if (f.hp < hp - f.max * 0.001 || f.hitT > 0.1) { f.guard = 0; if (unsupported(g, f)) { yield* topple(g, f, 1.3); return; } yield* blow(g, f, { wind: 0.42, rec: 0.9, shape: 'circle', reach: 78, type: 'blunt', dmg: 1.1, heavy: true, pose: 'sweep' }); return; } yield 0.05; } f.guard = 0; yield 0.3; }),
    M('vigil', 0, 900, 9, function* (g, f) { pose(f, 'slam', 1.4, 0.8); yield* spokes(g, f, { n: 6, len: 340, w: 12, wind: 0.8, rec: 0.5, times: 3, turn: 0.52, type: 'holy', fx: 'gouge', pose: 'slam' }); }, { when: P(1) }),
    M('shades', 0, 900, 14, (g, f) => call(g, f, ['wraith', 'deadknight', 'wraith'], { r: 170, pose: 'heave' }), { when: P(1), w: 0.8 }),
    // 門を閉ざす：外から内へ輪が閉じ、最後に真ん中が割れる。
    M('close', 0, 900, 13, function* (g, f) { const x = f.homeX, y = f.homeY; f.x = x; f.y = y; pose(f, 'heave', 3.2, 2.4); f.immune = 2.4; for (let i = 0; i < 5; i++) { const r = 340 - i * 58, s = ring(x, y, r, r - 40); g.foeAfter(f, i * 0.36, () => g.tell(f, s, 0.62, true)); g.foeAfter(f, 0.62 + i * 0.36, () => { if (f.state !== 'dead') { foeStrike(g, f, s, dmgOf(f) * 1.1, 'taint', { push: 80 }); g.fx({ k: 'ring', x, y, r, type: 'taint' }); } }); } yield 2.4; f.immune = 0; yield* blow(g, f, { wind: 0.6, rec: 1.2, shape: 'circle', reach: 96, dmg: 1.6, type: 'taint', heavy: true, pose: 'chop' }); }, { when: P(2), w: 1.5 }),
  ] }),
} satisfies Record<string, FoeDef>);

export const BOSSES: Record<string, BossDef> = Object.fromEntries(([
  { id: 'headsman', title: '首切り役人', line: '列は、まだ終わっていない。', phases: [0.5] },
  { id: 'warden', title: '門扉の守備長', line: '開けろと言ったのは、内の者だった。', phases: [0.5], onPhase(g: Game, f: Foe, n: number) { if (n !== 1) return; f.guard = 0; f.speed *= 1.55; g.fx({ k: 'doorbreak', x: f.x, y: f.y }); } },
  { id: 'swordheap', title: '剣塚の骸', line: '持ち主は、もう決まっていない。', phases: [0.55] },
  { id: 'rider', title: '橋を焼いた騎手', line: '渡り終えた者から、火を放った。', phases: [0.5] },
  { id: 'toller', title: '鐘守り', line: '鳴らさなければ、忘れられる。', phases: [0.55] },
  { id: 'plague', title: '宿に沈んだ者たち', line: '部屋は、まだ空いている。', phases: [0.5] },
  { id: 'root', title: '首吊りの巨木', line: '枝は、足りている。', phases: [0.6] },
  { id: 'lampkeeper', title: '灯守り', line: '消せば、来てしまう。', phases: [0.55] },
  { id: 'quarry', title: '奈落の蟲', line: '底は、口だった。', phases: [0.5] },
  { id: 'bones', title: '骨の谷の王', line: '立つには、数が要る。', phases: [0.55] },
  { id: 'stargazer', title: '星読み', line: '滅びは、前の年から見えていた。', phases: [0.6] },
  { id: 'manor', title: '館の主', line: '犬たちに、もう餌はやらなくていい。', phases: [0.5] },
  { id: 'reliquary', title: '積まれた聖者', line: '名は、混ざってしまった。', phases: [] },
  { id: 'bishop', title: '眠らせぬ大司教', line: '番人は、一人でよい。', phases: [0.5] },
  { id: 'firstkeeper', title: '最初の番人', line: '代わりに、来たのか。', phases: [0.66, 0.33] },
] as BossDef[]).map((b) => [b.id, b]));
