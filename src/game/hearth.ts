import { movable } from './weapon-tech';
import { hypot } from '../core/math';
import type { Game } from './game';
import type { Foe, Hit } from './types';
import type { Cast } from './skills';
import { circle, ring, strike } from './combat';

interface Point { x: number; y: number }
interface Wick extends Point { life: number; wait: number; hop: () => boolean }
interface Band extends Point { age: number; scale: number; stage: number; hit: Hit; seen: Set<number> }

export const bandRadius = (age: number, scale: number) => (102 - Math.min(3, Math.max(0, age - 0.28) / 0.13) * 24) * scale;

export class Hearth {
  wicks: Wick[] = [];
  rings: Band[] = [];
  tracks: (Point & { a: number; t: number })[] = [];

  throw(c: Cast, blow: Hit, ember: Hit, halo: Hit): void {
    const { g, P, x, y, dir, ax, ay } = c, kiln = P.f.has('kiln'), lamp = P.f.has('lamp');
    // 同じ段で重なった壺は一発分だけ。火の輪は中央の壺に付くので跳ね返りと両立する。
    const first = new Set<number>(), second = new Set<number>();
    const hit = (p: Point, victims: Set<number>, k: number) => {
      const r = 46 * P.area;
      strike(g, circle(p.x, p.y, r), { ...blow, dmg: blow.dmg * k, burn: (blow.burn ?? 0) * k }, { seen: victims });
      g.igniteAt(p.x, p.y, r, false, blow.kit);
      g.patch('fire', p.x, p.y, 40 * P.area, 2.5 * P.dur, { ...ember, dmg: ember.dmg * k, burn: (ember.burn ?? 0) * k }, 0.5);
      g.fx({ k: 'blast', art: 'torch', x: p.x, y: p.y, r, type: 'fire' });
    };
    const left = (p: Point, n: number) => {
      if (n <= 0 || !lamp || c.repeat || this.wicks.length >= 3) return;
      // 火が待っている間に照準を動かせる。見える新しい標的がなければ、しばらくここで待つ。
      this.wicks.push({ ...p, life: 1.3, wait: 0.12, hop: () => {
        const f = choose(g, p, first);
        if (!f) return false;
        const target = { x: f.x, y: f.y };
        g.fx({ k: 'wispstep', x: p.x, y: p.y });
        g.lob(p.x, p.y, f.x, f.y, 'nightlight', () => {
          hit(target, first, 0.82 ** (5 - n));
          first.add(f.id);
          left(target, n - 1);
        });
        return true;
      } });
    };
    const cast = (offset: number) => {
      const p = { x: ax - Math.sin(dir) * offset, y: ay + Math.cos(dir) * offset };
      if (offset && (!g.zone.sees(x, y, p.x, p.y) || !g.zone.sees(ax, ay, p.x, p.y) || g.zone.blocksShot(p.x, p.y))) return;
      g.lob(x, y, p.x, p.y, 'firepot', () => {
        hit(p, first, 1);
        if (kiln) {
          const q = { x: p.x + Math.cos(dir) * 75, y: p.y + Math.sin(dir) * 75 };
          if (g.zone.sees(p.x, p.y, q.x, q.y) && !g.zone.blocksShot(q.x, q.y)) {
            g.fx({ k: 'clayskip', x: p.x, y: p.y });
            g.lob(p.x, p.y, q.x, q.y, 'clay', () => hit(q, second, 0.64));
          }
        }
        if (offset || c.repeat) return;
        if (P.f.has('kilnRing')) {
          this.rings.push({ ...p, age: 0, stage: 0, scale: P.area, hit: halo, seen: new Set() });
          g.fx({ k: 'hearthring', x: p.x, y: p.y });
        }
        left(p, 4);
      });
    };
    cast(0);
    if (kiln) { cast(-60); cast(60); }
  }

  tick(g: Game, dt: number): void {
    if (this.wicks.length) this.wicks = this.wicks.filter(q => {
      if ((q.life -= dt) <= 0 || g.hero.dead || g.gear.hands?.unique !== 'nightlight') return false;
      if ((q.wait -= dt) > 0) return true;
      q.wait = 0.08;
      return !q.hop();
    });
    if (this.rings.length) this.rings = this.rings.filter(q => {
      q.age += dt;
      if (q.stage < 4 && q.age >= 0.28 + 0.13 * q.stage) {
        const r = bandRadius(q.age, q.scale);
        strike(g, ring(q.x, q.y, r, r - 26 * q.scale), q.hit, { seen: q.seen });
        q.stage++;
      }
      return q.age < 0.82;
    });
    if (this.tracks.length) this.tracks = this.tracks.filter(q => (q.t += dt) < 0.27);
  }

  retrace(c: Cast, path: Point[], hit: Hit): void {
    const { g } = c, seen = new Set<number>();
    if (path.length < 2) return;
    g.fx({ k: 'backsweep', ...path[path.length - 1] });
    for (let i = path.length - 1; i >= 0; i--) {
      const p = path[i], q = path[i - 1] ?? p;
      g.after((path.length - 1 - i) * 0.055, () => {
        if (g.hero.dead || g.zone.blocksShot(p.x, p.y)) return;
        const a = i ? Math.atan2(q.y - p.y, q.x - p.x) : c.dir + Math.PI;
        const got = strike(g, circle(p.x, p.y, 35), hit, { seen });
        for (const f of got) {
          if (f.hp <= 0 || f.immune > 0 || !movable(f)) continue;
          f.vx = Math.cos(a) * 312; f.vy = Math.sin(a) * 312;
        }
        this.tracks.push({ ...p, a, t: 0 });
      });
    }
  }
}

function choose(g: Game, p: Point, seen: Set<number>): Foe | null {
  let aim: Foe | null = null, best = Infinity;
  const { ax, ay } = g.lastIntent;
  for (const f of g.foesNear(p.x, p.y, 210)) {
    if (f.state === 'dead' || f.hidden || seen.has(f.id)) continue;
    const d = hypot(p.x - f.x, p.y - f.y);
    if (d > 210 || !g.zone.sees(p.x, p.y, f.x, f.y)) continue;
    const score = hypot(f.x - ax, f.y - ay) + d * 0.08;
    if (score < best) { aim = f; best = score; }
  }
  return aim;
}
