import { hitFoe, line, strike } from './combat';
import { driveFoe, movable } from './weapon-tech';
import type { Game } from './game';
import type { Cast } from './skills';
import type { Foe, Hit, Orbit } from './types';
import { hypot } from '../core/math';

export const LAMP_RADIUS = 54;

interface Rope { kit: Game['kit']; victims: Foe[]; t: number; next: number; pulls: number; dmg: number }
type Point = { x: number; y: number };

export class Rites {
  rope: Rope | null = null;

  tie(c: Cast, hit: Hit): void {
    const { g, P, x, y } = c, r = 220 * P.area, noose = P.f.has('noose');
    const seen = new Set<number>(), victims: Foe[] = [];
    for (let n = 0; n < (noose ? 4 : 1); n++) {
      const a = c.dir + n * Math.PI / 2;
      const got = strike(g, line(x, y, a, r, 40), hit, { seen });
      for (const f of got) {
        // 四本の縄が交わる所にいる敵も、一度しか打たない。
        g.fx({ k: 'rope', art: 'rope', x, y, a: Math.atan2(f.y - y, f.x - x), r: hypot(f.x - x, f.y - y) });
        if (f.hp <= 0) continue;
        if (noose && victims.length < 4) victims.push(f);
        if (movable(f)) {
          f.vx = (x + Math.cos(a) * 34 - f.x) * 6.5;
          f.vy = (y + Math.sin(a) * 34 - f.y) * 6.5;
        }
      }
      if (!got.length) g.fx({ k: 'rope', art: 'rope', x, y, a, r });
    }
    if (noose && !c.repeat) this.rope = victims.length > 1 ? { kit: hit.kit ?? P.kit ?? g.kit, victims, t: 3.5, next: 0, pulls: 2, dmg: hit.dmg * 0.88 } : null;
  }

  tick(g: Game, dt: number): void {
    const q = this.rope;
    if (!q) return;
    q.next -= dt;
    if (q.victims.some(f => f.hp <= 0 || f.hidden)) q.victims = q.victims.filter(f => f.hp > 0 && !f.hidden);
    if ((q.t -= dt) <= 0 || g.hero.dead > 0 || q.victims.length < 2) this.rope = null;
  }

  // 追加の傷は通常攻撃扱いにしない。束ねた敵の数だけ気力が戻ったり、ほかの縄を引いたりはしない。
  tug(g: Game, source: Foe): void {
    const q = this.rope;
    if (!q || q.next > 0 || !q.victims.includes(source)) return;
    q.next = 0.42;
    if (--q.pulls <= 0) this.rope = null;
    for (const f of q.victims) {
      if (f === source || f.hp <= 0 || !g.zone.sees(source.x, source.y, f.x, f.y)) continue;
      const a = Math.atan2(f.y - source.y, f.x - source.x);
      hitFoe(g, f, { kit: q.kit, type: 'taint', dmg: q.dmg, poise: 34, far: true, bypass: true, push: -42 }, source.x, source.y);
      g.fx({ k: 'pullknot', x: f.x, y: f.y, a, art: 'knotBurn' });
    }
  }
}

/** 二回目の入力は燭台を動かす。三回目の合図で残った灯を投げ、地面を空ける。 */
export function moveWatch(g: Game, ax: number, ay: number): boolean {
  const o = g.orbs.find(o => o.watch?.ready && o.still);
  if (!o?.watch || !o.still) return false;
  o.watch = { ready: false, target: { x: ax, y: ay } };
  g.fx({ k: 'liftwatch', x: o.still.x, y: o.still.y });
  return true;
}

export function advanceWatch(g: Game, o: Orbit, dt: number): void {
  const to = o.watch?.target, s = o.still;
  if (!to || !s) return;
  const d = hypot(s.x - to.x, s.y - to.y);
  const k = Math.min(1, dt * 387 / Math.max(d, 0.001));
  const x = s.x + k * (to.x - s.x), y = s.y + k * (to.y - s.y);
  const open = g.zone.sees(s.x, s.y, x, y) && !g.zone.blocksShot(x, y);
  if (open) { s.x = x; s.y = y; }
  if (k === 1 || !open) {
    delete o.watch!.target;
    g.fx({ k: 'setwatch', art: 'candleFoot', x: s.x, y: s.y });
  }
}

/** 灯の軌道は壁の手前に折りたたむ。絵、衝突、投げ始める場所で同じ点を使う。 */
export function lampAt(g: Game, o: Orbit, i: number): Point {
  const c = o.still ?? g.hero;
  const a = o.satellite ? (o.heading ?? g.hero.aim) + (i ? 1.07 : -1.07) : o.t * 3.4 + i*2*Math.PI/o.n;
  const dx = Math.cos(a), dy = Math.sin(a);
  let x = c.x + dx * o.r, y = c.y + dy * o.r;
  if (!g.zone.sees(c.x, c.y, x, y) || g.zone.blocksShot(x, y)) {
    for (let r = o.r - 7; r > 0; r -= 7) {
      x = c.x + r * dx; y = c.y + r * dy;
      if (g.zone.sees(c.x, c.y, x, y) && !g.zone.blocksShot(x, y)) return { x, y };
    }
    return { x: c.x, y: c.y };
  }
  return { x, y };
}

/** 左右の小皿。触れた敵を正面の一列に集める。片方が先に当たっても、
 * 残った方は別の敵を待つ。急に振り向いても後ろへ飛ばさず、肩を回す速さで追わせる。 */
export function sideLamps(g: Game, o: Orbit, dt: number): void {
  const h = g.hero;
  if (h.dead > 0) { o.life = 0; return; }
  const a = o.heading ?? h.aim, diff = h.aim-a;
  o.heading = a + Math.max(-9*dt, Math.min(9*dt, Math.atan2(Math.sin(diff), Math.cos(diff))));
  const cx = h.x + 55*Math.cos(o.heading), cy = h.y + 55*Math.sin(o.heading);
  for (let i=0; i<2; i++) {
    if (!o.fuel[i]) continue;
    const p = lampAt(g,o,i);
    let closest: Foe | undefined, best = Infinity;
    for (const f of g.foesNear(p.x,p.y,11)) {
      if (f.hidden || f.state === 'dead' || f.state === 'rise' || f.immune > 0 || o.seen.has(f.id)) continue;
      const d = hypot(f.x-p.x,f.y-p.y) - f.r;
      if (d > best || (d === best && closest && f.id > closest.id) || !g.zone.sees(p.x,p.y,f.x,f.y)) continue;
      best = d; closest = f;
    }
    if (!closest || !hitFoe(g,closest,o.hit,p.x,p.y)) continue;
    o.seen.set(closest.id,o.life);
    o.fuel[i] = 0;
    const dx = cx-closest.x, dy = cy-closest.y, angle = Math.atan2(dy,dx);
    if (movable(closest) && closest.hp > 0) driveFoe(closest,angle,Math.min(400,hypot(dx,dy)*7.3));
    g.fx({ k:'cup', art:'sidelight', x:p.x, y:p.y, a:angle, r:32 });
  }
}

/** 灯は狙った場所を囲む。壁の向こうの別室には蛾を出さない。 */
export function mothAt(g: Game, cx: number, cy: number, a: number, r: number): Point {
  for (let d = r; d >= 12; d -= 12) {
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    if (g.zone.sees(cx, cy, x, y) && !g.zone.blocksShot(x, y)) return { x, y };
  }
  return { x: cx, y: cy };
}
