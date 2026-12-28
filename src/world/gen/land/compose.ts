// 土地の小物を、組にして据える。組は「誰が何をしていた跡か」で決め、部屋の縁を背にして、部屋の真ん中へ向ける。
// 一つずつ散らさないのは、離れて立つ物が何の跡か読めないから（設計書「生成の決まり」）。
import { eachFootCell, footprint } from '../../../game/footprint';
import { REMNANT } from '../../land/remnantset';
import type { LandKind } from '../../land';
import { G_BRIDGE, G_OLDROAD, G_PAVE, G_ROAD, G_WATER } from '../../surface';
import { CELL as CELL_, GRID_W as GRID_W_ } from '../../../game/constants';
import { FREE as FREE_, SHUT as SHUT_, SOLID, type Prop } from '../../zone';
import type { RELICS, Build, Pt, SiteDef } from '../site';
const GRID_W = GRID_W_, CELL = CELL_, FREE = FREE_, SHUT = SHUT_;

/** [番号, 横, 手前（部屋の真ん中の側）, 向きのずれ]。横と手前はワールドの単位。最初の一つが組の主役。 */
export type Item = readonly [n: number, u: number, v: number, turn?: number];
export interface Scene {
  /** 組のだいたいの半径。組どうしの間と、木を避ける広さになる。 */
  r: number;
  items: readonly Item[];
  /** 足もとに落ちている物。塞がない。 */
  low?: readonly (readonly [keyof typeof RELICS, number, number])[];
  /** 踏み固められた地面の種類。 */
  ground?: number;
}
/** 部屋の名から、置く組の名（大きい組から順に書く）。書いていない部屋は rest から選ぶ。 */
export interface Plan<S extends string> { rooms?: Readonly<Record<string, readonly S[]>>; rest?: readonly S[]; /** 道ばたに、間をおいて立つ物の番号。 */ way?: readonly number[] }

/** 道の線から、物の縁までの間。並んで歩いて、敵とすれ違える幅。 */
const ROAD = 34;

/** (x, y) に置いても、道・触れる物・出入口・空けておく所・ほかの物に掛からないか。 */
function fits(b: Build, kind: LandKind, n: number, x: number, y: number, rot: number): boolean {
  const { z } = b, f = footprint(`${kind}:${n}`);
  if (!f) return false;
  const R = Math.max(14, f.reach * 0.82);
  if (b.nearRoad(x, y, R + ROAD)) return false;
  if (b.clear.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + R * 0.5)) return false;
  if (z.spots.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + R + 12) || z.portals.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + R + 20)) return false;
  if (z.pots.some((p) => Math.hypot(p.x - x, p.y - y) < R) || z.packs.some((p) => Math.hypot(p.x - x, p.y - y) < R + 6)) return false;
  let ok = true;
  const nav = z.nav;
  if (!eachFootCell(f, x, y, rot, (k) => { if (nav[k] !== FREE) ok = false; })) return z.fits(x, y, 8);
  return ok;
}

/** 街道に着いた時、これから進む道と一緒に見える所。人や木が先に立っていれば、反対の路肩を探す。 */
export function verge(b: Build): void {
  const { z } = b, city = z.id === 'city';
  const goods = z.id === 'field' ? REMNANT.harvest : z.id === 'marsh' ? REMNANT.strand
    : z.id === 'high' ? REMNANT.leeward : city ? REMNANT.bier : 0;
  if (!goods) return;
  const s = b.stage(city ? 'in' : 'home'), cliff = z.id === 'high';
  const next = b.stage(cliff ? 'foot' : city ? 'outer' : z.id === 'marsh' ? 'dike' : 'farm');
  const along = Math.sign(cliff ? next.y - s.y : next.x - s.x);
  const shoulder = city ? [82, 97, 112, 124] : [92, 114, 77, 131];
  for (const side of [-1, 1]) for (const u of [63, 32, 97, -2, -28, 124]) for (const v of shoulder) {
    const x = s.x + (cliff ? side * v : u * along), y = s.y + (cliff ? u * along : side * v);
    const rot = (cliff ? -0.91 : 0) + (side > 0 ? Math.PI : 0) + (cliff || city ? 0 : -0.14);
    if (!fits(b, 'remnantset', goods, x, y, rot)) continue;
    if (z.props.some(p => !p.low && !p.hidden && Math.abs(x - p.x) < 52 && Math.abs(y - p.y) < 45)) continue;
    b.put('remnantset', goods, x, y, rot, { tag: 'margin' });
    b.clear.push({ x, y, r: 54 });
    return;
  }
}

/** 組を一つ、部屋の縁の側に据える。主役の置ける所がなければ false。 */
export function compose(b: Build, kind: LandKind, room: string, sc: Scene, k0 = 0.5, k1 = 0.92): boolean {
  const s = b.stage(room), { rng } = b;
  let best: { p: Pt; a: number; rot: number; fit: Item[] } | null = null;
  // 組がそろうほど跡として読めるので、いちばん多く置ける所を選ぶ。
  for (let i = 0; i < 26 && (!best || best.fit.length < sc.items.length); i++) {
    const a = rng.range(0, 6.283), d = s.r * rng.range(k0, k1), p = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
    if (b.clear.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < c.r + sc.r * 0.3)) continue;
    const ang = a + Math.PI + rng.range(-0.3, 0.3), rot = ang - Math.PI / 2;
    const at = (it: Item): Pt => place(p, rot, it[1], it[2]);
    const fit = sc.items.filter((it) => { const q = at(it); return fits(b, kind, it[0], q.x, q.y, rot + (it[3] ?? 0)); });
    if (fit[0] !== sc.items[0] || (best && best.fit.length >= fit.length)) continue;
    best = { p, a, rot, fit };
  }
  if (!best) return false;
  const { p, rot, fit } = best;
  if (sc.ground !== undefined) b.c.patch(p.x, p.y, sc.r * 0.85, sc.ground, KEEP_GROUND);
  for (const it of fit) {
    const q = place(p, rot, it[1], it[2]), r = rot + (it[3] ?? 0) + rng.range(-0.05, 0.05);
    // 前に置いた物と重なる組み合わせは、主役を優先して残りを捨てる。
    if (it !== fit[0] && !fits(b, kind, it[0], q.x, q.y, r)) continue;
    b.put(kind, it[0], q.x, q.y, r);
  }
  for (const [name, u, v] of sc.low ?? []) { const q = place(p, rot, u + rng.range(-6, 6), v + rng.range(-6, 6)); if (b.z.free(q.x, q.y)) b.relic(name, q.x, q.y); }
  b.clear.push({ x: p.x, y: p.y, r: sc.r * 0.72 });
  return true;
}
/** 道・橋・水は塗り替えない（surface.ts の番号）。 */
const KEEP_GROUND = [G_ROAD, G_OLDROAD, G_PAVE, G_BRIDGE, G_WATER];
/** 組の間隔。小物を人の背丈に縮めた（world/land/size.ts）分だけ寄せて、離ればなれに見えないようにする。 */
const TIGHT = 0.86;
/** 組の中の位置（横 u・手前 v）を、ワールドの位置にする。 */
const place = (p: Pt, rot: number, u: number, v: number): Pt => ({ x: p.x + (Math.cos(rot) * u - Math.sin(rot) * v) * TIGHT, y: p.y + (Math.sin(rot) * u + Math.cos(rot) * v) * TIGHT });

/** 主のいる部屋。間の作りは主ごとに別に決めているので、手を出さない。 */
const lair = (b: Build, room: string): boolean => { const s = b.stage(room); return b.z.packs.some((p) => p.boss && Math.hypot(p.x - s.x, p.y - s.y) < s.r); };

/** 区画の全部の部屋へ、決めた組を大きい順に据え、道ばたに目印を立てる。 */
export function dressPlan<S extends string>(b: Build, def: SiteDef, kind: LandKind, scenes: Readonly<Record<S, Scene>>, plan: Plan<S>): void {
  const { rng } = b;
  let turn = rng.int(0, 7);
  for (const room of Object.keys(def.stages)) {
    if (lair(b, room)) continue;
    const s = b.stage(room), n = def.indoor ? (s.r > 190 ? 2 : 1) : s.r > 250 ? 3 : s.r > 160 ? 2 : 1, rest = plan.rest ?? [];
    // 決めていない部屋は、隣り合う部屋で同じ組が続かないよう、順に回して選ぶ。
    const list = plan.rooms?.[room] ?? Array.from({ length: rest.length ? n : 0 }, () => rest[turn++ % rest.length]);
    const put = (id: S): boolean => compose(b, kind, room, scenes[id], def.indoor ? 0.4 : 0.5, def.indoor ? 0.84 : 0.95);
    let short = 0;
    for (const id of [...list].sort((p, q) => scenes[q].r - scenes[p].r)) if (!put(id)) short++;
    // 大きな組の入らない狭い部屋は、同じ場所の小さな組で埋める。
    if (short && !plan.rooms?.[room]) for (const id of [...rest].sort((p, q) => scenes[p].r - scenes[q].r)) { if (short <= 0) break; if (!list.includes(id) && put(id)) short--; }
  }
  if (!plan.way?.length) return;
  for (const l of b.links.values()) {
    if (l.length < 8 || rng.chance(0.35)) continue;
    // 道の片側に一つ。曲がり角に近い半ばを選ぶ。
    for (let i = 0; i < 6; i++) {
      const k = Math.round(l.length * rng.range(0.32, 0.68)), p = l[Math.min(k, l.length - 2)], q = l[Math.min(k + 1, l.length - 1)], a = Math.atan2(q.y - p.y, q.x - p.x), o = rng.chance(0.5) ? 1 : -1, d = rng.range(44, 62);
      const x = p.x - Math.sin(a) * d * o, y = p.y + Math.cos(a) * d * o, v = plan.way[turn % plan.way.length], rot = a + (o > 0 ? Math.PI : 0) + rng.range(-0.3, 0.3);
      if (!b.z.fits(x, y, 12) || b.clear.some((c) => Math.hypot(c.x - x, c.y - y) < c.r) || b.z.spots.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + 30) || b.z.packs.some((s) => Math.hypot(s.x - x, s.y - y) < 40)) continue;
      const f = footprint(`${kind}:${v}`)!; let ok = f.reach < d + 8;
      eachFootCell(f, x, y, rot, (c) => { if (b.z.nav[c] !== FREE) ok = false; });
      if (!ok) continue;
      b.put(kind, v, x, y, rot); turn++; break;
    }
  }
}

/**
 * 土地の小物に囲まれて、触れる物・群れ・出入口へ行けなくなった所を開ける。部屋の縁の櫃や骸は、壁と小物の間に挟まれることがある。
 * 道を塞ぐ物は site.ts の clearLinks が退けるので、ここでは部屋の中だけを見る。
 */
export function freeStuck(b: Build, from: Pt): void {
  const { z } = b, { nav } = z, open = b.c.open;
  const steps = [1, -1, GRID_W, -GRID_W];
  const reached = (): Uint8Array => {
    const seen = new Uint8Array(nav.length), stack = [z.cellOf(from.x, from.y)]; seen[stack[0]] = 1;
    while (stack.length) { const k = stack.pop()!; for (const d of steps) { const n = k + d; if (!seen[n] && (nav[n] === FREE || nav[n] === SHUT)) { seen[n] = 1; stack.push(n); } } }
    return seen;
  };
  const goals = [...z.spots.map((s) => ({ x: s.x, y: s.y, r: s.r })), ...z.portals.map((p) => ({ x: p.x, y: p.y, r: 30 })), ...z.packs.map((p) => ({ x: p.x, y: p.y, r: 30 }))];
  let seen = reached();
  const ok = (g: Pt & { r: number }): boolean => { for (let y = g.y - g.r; y <= g.y + g.r; y += CELL) for (let x = g.x - g.r; x <= g.x + g.r; x += CELL) if (Math.hypot(x - g.x, y - g.y) <= g.r && seen[z.cellOf(x, y)] && z.fits(x, y, 4)) return true; return false; };
  const mine = (p: Prop): boolean => p.kind.endsWith('set');
  for (const g of goals) for (let i = 0; i < 5 && !ok(g); i++) {
    const near = z.props.filter((p) => mine(p) && Math.hypot(p.x - g.x, p.y - g.y) < 190).sort((p, q) => Math.hypot(p.x - g.x, p.y - g.y) - Math.hypot(q.x - g.x, q.y - g.y))[0];
    if (!near) break;
    z.props.splice(z.props.indexOf(near), 1);
    const f = footprint(`${near.kind}:${near.variant}`);
    if (f) eachFootCell(f, near.x, near.y, near.rot ?? 0, (k) => { if (nav[k] === SOLID && open[k]) nav[k] = FREE; });
    // 退けた物に重なっていた物を、塞ぎ直す。
    for (const p of z.props) if (p.kind !== 'tree' && Math.hypot(p.x - near.x, p.y - near.y) < 320) z.block(p, SOLID);
    seen = reached();
  }
}
