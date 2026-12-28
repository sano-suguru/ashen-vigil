// 土地の現象。敵も同じ場所で被害を受ける。仕掛けから武具の追撃を連鎖させない。
import type { Game } from '../game';
import type { Foe, Omen, Wound } from '../types';
import { circle, foeStrike, hitFoe, inShape, type Shape } from '../combat';
import { foeDmg, foeHp } from '../scale';
import { STEP } from '../../core/ticks';
import { prize } from '../death';

export type Point = { x: number; y: number };
export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export const angle = (a: Point, b: Point): number => Math.atan2(b.y - a.y, b.x - a.x);
export const forward = (p: Point, d: number, u: number, v = 0): Point => ({ x: p.x + Math.cos(d) * u - Math.sin(d) * v, y: p.y + Math.sin(d) * u + Math.cos(d) * v });
export const mark = (g: Game, id: string) => g.zone.mark(id);
export const at = (g: Game, id: string, r: number): boolean => dist(g.hero, mark(g, id)) <= r;
export const key = (g: Game, id: string): string => g.zone.id + '/' + id;
export const flag = (g: Game, id: string): number => g.flags[key(g, id)] ?? 0;
export const done = (g: Game, id: string, n = 1): number => (g.flags[key(g, id)] = n);
export const undo = (g: Game, id: string): void => { delete g.flags[key(g, id)]; };
export const spot = (g: Game, id: string) => g.zone.spots.find(q => q.id === id)!;
export const near = (g: Game, p: Point, r: number): Foe[] => g.foes.filter(f => f.hp > 0 && !f.hidden && dist(f, p) < r + f.r);
export const here = (g: Game, zone: string) => g.zone.id === zone && !g.boss && g.hero.dead <= 0;
/** 前回起こした敵を置き直す。動かした途端に離れても、入り直して二重に稼げない。 */
export function rouse(g: Game, id: string, rising = true): Foe[] {
  const pack: Foe[] = [];
  g.zone.packs.forEach((p, i) => {
    if (p.wake !== id || (p.boss && g.flags['slain:' + p.boss]) || g.cleared[g.zone.id]?.[i] !== undefined || g.waking.has(i + 1) || g.foes.some(f => f.pack === i + 1 && f.hp > 0)) return;
    pack.push(...g.spawnPack(i, rising));
  });
  if (g.zone.packs.some(p => p.wake === id)) done(g, 'stirred:' + id);
  return pack;
}
export function resume(g: Game) {
  for (const k of new Set(g.zone.packs.map(p => p.wake))) if (k && flag(g, 'stirred:' + k)) rouse(g, k, false);
}

/** 戦いで壊したらよい物を狙い、落ちる場所で受け取る。行き来だけでは増やさない。 */
export function cache(g: Game, p: Point, name: string, focus: readonly string[]): void {
  if (flag(g, 'gift:' + name)) return;
  done(g, 'gift:' + name);
  g.dropItem(p.x, p.y, prize(g, g.zoneLevel(), focus));
  g.fx({ k: 'chest', x: p.x, y: p.y, n: 3 });
}

export function wound(g: Game, f: Foe, from: Point, raw: number, type: Wound, push = 0, poise = 14) {
  return hitFoe(g, f, { type, dmg: raw * foeHp(g.zoneLevel()), poise, push, hazard: true, far: true }, from.x, from.y);
}
export function hurtBoth(g: Game, s: Shape, raw: number, type: Wound, push = 0, poise = 19, strikeHero = true) {
  if (strikeHero) foeStrike(g, null, s, raw * foeDmg(g.zoneLevel()), type, { push });
  for (const f of g.foes) {
    if (f.hp > 0 && !f.boss && !f.hidden && f.z < 18 && inShape(s, f.x, f.y, f.r)) wound(g, f, s, raw * 2, type, push, poise);
  }
  g.breakPots(s);
}

export function fall(g: Game, s: Shape, wind: number, omen: Omen, fx: string, raw: number, type: Wound, push = 0, after?: () => void) {
  const tell=g.tell(null, s, wind, true, false, omen);
  g.after(wind, () => {
    if (g.boss || tell.active && !tell.active()) return;
    g.fx({ k: fx, x: s.x, y: s.y, a: s.dir, r: s.r, n: s.w, type });
    hurtBoth(g, s, raw, type, push);
    after?.();
  });
  return tell;
}

export function moving(g: Game, from: Point, to: Point, look: readonly [string, number], speed: number, each: (p: Point & { z: number; dir: number }, d: number, t: number) => boolean | void, end?: (p: Point) => void, turn = 0) {
  const d = angle(from, to), length = Math.max(1, dist(from, to));
  const p = { x: from.x, y: from.y, z: 0, dir: d + turn, kind: look[0], v: look[1] };
  g.movingProps.push(p);
  const x = p.x, y = p.y;
  let t = 0;
  g.during(length / speed + STEP, () => {
    if (t >= 1) return;
    t = Math.min(1, t + speed * STEP / length);
    p.x = x + (to.x - x) * t; p.y = y + (to.y - y) * t;
    if (each(p, d, t) || t >= 1) {
      t = 1;
      const i = g.movingProps.indexOf(p);
      if (i >= 0) g.movingProps.splice(i, 1);
      end?.(p);
    }
  });
}

/** 斜面や滑車から放たれた物。一つの荷が同じ相手を毎コマ傷つけることはない。 */
export function downhill(g: Game, from: Point, to: Point, look: readonly [string, number], speed: number, r: number, raw: number, end?: (p: Point) => void) {
  const seen = new Set<number>();
  moving(g, from, to, look, speed, (p, d) => {
    if (g.zone.blocksShot(p.x, p.y)) return true;
    const behind = forward(p, d, -r - 2);
    for (const q of near(g, p, r)) if (!seen.has(q.id) && q.z < 17 && !q.boss) {
      seen.add(q.id); wound(g, q, behind, raw * 2.6, 'blunt', 368, 74);
    }
    if (dist(g.hero, p) < r + 5 && !seen.has(-1)) {
      seen.add(-1);
      foeStrike(g, null, circle(p.x, p.y, r), raw * foeDmg(g.zoneLevel()), 'blunt', { push: 188, incoming: d + Math.PI });
    }
    if (g.tick % 10 === 0) g.fx({ k: 'footfall', x: p.x, y: p.y, text: 'kiln', r: 11, a: d });
  }, p => {
    g.fx({ k: 'slam', x: p.x, y: p.y, r: r * 2.1 }); end?.(p);
  }, look[0] === 'handcart' ? 0 : -Math.PI / 2);
}


export function lure(g: Game, f: Foe, bait: Point, seconds: number, moving = false): void {
  if (f.boss || f.hp <= 0) return;
  g.wake(f);
  f.bait = { x: bait.x, y: bait.y, r: 8, trail: moving ? undefined : g.trailTo(bait.x, bait.y) }; f.cds.bait = seconds; f.think = 0;
}
