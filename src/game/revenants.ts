import { shadeTime, wingLife } from './skill-measures';
import type { Game } from './game';
import type { Cast } from './skills';
import type { Ally, Body, Foe, Hit, Shot } from './types';
import { circle, line, strike } from './combat';
import { FOES } from './foes';
import { GIANTS } from './giants';
import { hypot } from '../core/math';

type Point = { x: number; y: number };
interface Ribs { n: number; life: number; fire: (x: number, y: number, dir: number) => void }
interface Twin { a: Ally; burst: (x: number, y: number) => void }
type Passage = { from: Point; to: Point; kind: 'inherit' | 'charnel' | 'pall' | 'trade'; heir?: Ally; age: number; life: number };
const distance = (p: Point, q: Point) => hypot(p.x - q.x, p.y - q.y);

export class Revenants {
  ribs: Ribs | null = null;
  twin: Twin | null = null;
  paths: Passage[] = [];

  private trace(g: Game, kind: Passage['kind'], p: Point, q: Point, life: number, heir?: Ally): void {
    this.paths.push({ from: { x: p.x, y: p.y }, to: { x: q.x, y: q.y }, kind, age: 0, life, heir });
    g.fx({ k: kind, x: p.x, y: p.y, a: Math.atan2(q.y - p.y, q.x - p.x), r: distance(p, q) });
  }

  tick(g: Game, dt: number): void {
    if (this.paths.length) this.paths = this.paths.filter(p => (p.age += dt) < p.life);
    if (this.ribs && (g.hero.dead || g.gear.body?.unique !== 'ribcage' || (this.ribs.life -= dt) <= 0)) this.ribs = null;
    if (this.twin) {
      const { a } = this.twin;
      if (g.hero.dead || g.gear.body?.unique !== 'twin' || a.hp <= 0 || a.t >= a.life || !g.allies.includes(a)) this.twin = null;
    }
  }

  command(g: Game, id: string): string {
    if (id === 'bones' && this.ribs && g.gear.body?.unique === 'ribcage') return '放' + this.ribs.n;
    if (id !== 'shadow' || !this.twin || g.gear.body?.unique !== 'twin') return '';
    const h = g.hero, { a } = this.twin;
    if (a.hp <= 0 || a.t >= a.life || !g.allies.includes(a)) return '';
    // 戻り道に門が閉じた場合は影が生きていても越せない。
    return distance(h, a) <= 335 && g.zone.passes(a.x, a.y, 6) && g.zone.sees(h.x, h.y, a.x, a.y) ? '替' : '';
  }

  use(g: Game, id: string): void {
    if (!this.command(g, id)) return;
    const h = g.hero;
    if (id === 'bones' && this.ribs) {
      const { n, fire } = this.ribs;
      this.ribs = null;
      for (let i = 0; i < n; i++) fire(h.x, h.y, h.aim + (i - (n - 1) / 2) * 0.123);
      g.fx({ k: 'unlace', x: h.x, y: h.y });
    } else if (id === 'shadow' && this.twin) {
      const { a, burst } = this.twin;
      this.twin = null;
      this.trace(g, 'trade', h, a, 0.23);
      const { x, y } = h;
      g.placeHero(a);
      h.ghost = Math.max(h.ghost, 0.16);
      a.x = x; a.y = y; a.t = 0; a.life = 0.3;
      g.after(0.26, () => { if (a.hp > 0 && g.allies.includes(a)) burst(x, y); });
    }
  }

  block(g: Game, s: Shot): boolean {
    const q = this.ribs;
    if (!q || s.team !== 'foe' || s.z > 32 || distance(g.hero, s) > 24 + s.r || !g.zone.sees(g.hero.x, g.hero.y, s.x, s.y)) return false;
    if (--q.n <= 0) this.ribs = null;
    g.fx({ k: 'snaprib', x: s.x, y: s.y, z: s.z, a: Math.atan2(-s.vy, -s.vx) });
    return true;
  }

  inherit(g: Game, king: Ally): void {
    if (g.gear.head?.unique !== 'crown') return;
    let far = -1, next: Ally | null = null;
    for (const a of g.allies) {
      if (a.role !== 'heir' || a.hp <= 0 || a.t >= a.life) continue;
      const d = distance(king, a);
      if (d > far && d < 430 && g.zone.sees(king.x, king.y, a.x, a.y)) { next = a; far = d; }
    }
    if (!next) return;
    next.role = 'king';
    // 寿命で消えた場合は継承だけ。残り時間をそろえて重ねても連鎖しない。
    if (king.hp > 0) return;
    const a = Math.atan2(next.y - king.y, next.x - king.x);
    this.trace(g, 'inherit', king, next, 0.36, next);
    strike(g, line(king.x, king.y, a, far, 24), { kit: king.hit.kit, dmg: king.hit.dmg * 2.45, type: 'taint', far: true, poise: 42, push: 95 });
  }

  feed(g: Game, b: Body): void { this.trace(g, 'pall', b, g.hero, 0.45); }

  detonate(c: Cast, hit: (mult: number) => Hit): void {
    const { g, P } = c, keyed = P.f.has('charnel');
    const list: Body[] = [];
    let p: Point = { x: c.ax, y: c.ay };
    // 先に使用する骸を押さえる。途中で死んだ者へ無限に渡ったり、同時に二度起こしたりできない。
    const n = keyed ? 10 : 1 + P.n;
    while (list.length < n) {
      const b = g.corpses(p.x, p.y, keyed && list.length ? 135 : 160).find(b => g.zone.sees(p.x, p.y, b.x, b.y));
      if (!b) break;
      g.takeCorpse(b);
      list.push(b);
      if (keyed) p = b;
    }
    if (!list.length) {
      g.refund(c);
      g.fx({ k: 'fizzle', x: c.ax, y: c.ay });
      return;
    }
    const once = new Set<number>(), twice = new Set<number>();
    list.forEach((b, i) => {
      const big = GIANTS[b.kind] ? 2 : Math.min(1, Math.max(0, ((FOES[b.kind]?.r ?? 8) * b.scale - 9) / 9));
      const r = (72 + big * 18) * P.area;
      const blow = hit(2.6 + b.rank * 1.5 + big * 0.85);
      g.after(0.115 * i, () => {
        const got = strike(g, circle(b.x, b.y, r), blow, { seen: twice });
        for (const f of got) {
          if (!once.has(f.id)) { once.add(f.id); twice.delete(f.id); }
        }
        g.fx({ k: 'gore', art: 'corpseburst', x: b.x, y: b.y, r, type: P.type });
        if (keyed && list[i + 1]) this.trace(g, 'charnel', b, list[i + 1], 0.21);
      });
    });
  }

  wings(c: Cast, hit: Hit): void {
    const { g, ax, ay, dir, P } = c, x = Math.cos(dir), y = Math.sin(dir);
    for (const sign of [-1, 1]) {
      let aim: Foe | undefined, best = 200;
      for (const f of g.foesNear(ax, ay, 200)) {
        if (f.hidden || f.state === 'dead' || f.state === 'sleep') continue;
        const ai = FOES[f.kind].ai;
        if (ai !== 'ranged' && ai !== 'support') continue;
        const dx = f.x - ax, dy = f.y - ay;
        if ((-dx * y + dy * x >= 0 ? 1 : -1) !== sign) continue;
        const d = hypot(dx, dy);
        if (d < best && g.zone.sees(ax, ay, f.x, f.y)) { best = d; aim = f; }
      }
      const a = aim ? Math.atan2(aim.y - ay, aim.x - ax) : dir + sign * Math.PI / 2;
      let p = { x: ax, y: ay };
      for (let d = aim ? best + 32 : 118; d > 10; d -= 10) {
        const px = ax + Math.cos(a) * d, py = ay + Math.sin(a) * d;
        if (g.zone.passes(px, py, 6) && g.zone.sees(ax, ay, px, py) && hypot(px - g.hero.x, py - g.hero.y) < 410) {
          p = { x: px, y: py };
          break;
        }
      }
      const side = g.summon('shade', p.x, p.y, shadeTime(P), hit, wingLife((P.kit ?? g.kit).stats), 'wing');
      if (aim) side.quarry = aim;
      side.heading = a + Math.PI;
      g.fx({ k: 'shaderise', art: 'warden', x: side.x, y: side.y });
    }
  }
}
