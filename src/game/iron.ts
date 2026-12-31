// 鈍器の遺品。複写された技は二つ目の仕掛けを作らない。
import { solid } from './ground-path';
import type { Game } from './game';
import type { Cast } from './skills';
import type { AttackKit, Foe } from './types';
import { arc, circle, ring, inShape, strike, hitFoe, type Shape } from './combat';
import { hypot } from '../core/math';
import { rollMill, type Millstone } from './mill';

interface Clapper {
  x: number; y: number; kit?: AttackKit; base: number; t: number; a: number; reach: number; d: number; z: number;
  coming: boolean; seen: Set<number>;
}
interface Seal { x: number; y: number; r: number; t: number; kit?: AttackKit; base: number }
interface Manacle { x: number; y: number; t: number; kit?: AttackKit; base: number; seen: Set<number> }
interface Shoes { steps: number; still: number; kit?: AttackKit; base: number; t: number }
const cycle = 0.84;

export class Iron {
  mill: Millstone | null = null;
  tongue: Clapper | null = null;
  bell: Seal | null = null;
  chain: Manacle | null = null;
  shoes: Shoes | null = null;
  splints: number[] = [];

  cast(c: Cast): void {
    const { g, P, x, y, dir } = c;
    if (P.f.has('tongue')) {
      this.tongue = { kit: P.kit, x, y, base: g.power('blunt', 'mace', ['area'], P.kit) * c.k * P.dmg, t: -3, a: dir, reach: 0, d: 0, z: 0, coming: false, seen: new Set() };
    }
    if (P.f.has('sentence')) {
      // 設置の手甲でも発動場所を基準にする。切り返しを連発して前の鐘を何度も落とさない。
      const r = Math.min(75, Math.max(42, 49 * P.area));
      const dx = Math.cos(dir) * 28, dy = Math.sin(dir) * 28;
      const at = g.zone.sees(x, y, x + dx, y + dy) && !solid(g, x + dx, y + dy);
      this.bell = { kit: P.kit, x: at ? x + dx : x, y: at ? y + dy : y, t: 0, r, base: g.power('holy', 'mace', ['area'], P.kit) * c.k * P.dmg };
    }
    if (P.f.has('barred')) this.chain = { kit: P.kit, x, y, t: 0, base: (P.kit ?? g.kit).stats.wpn * c.k, seen: new Set() };
    if (P.f.has('ironTide')) {
      const seen = new Set<number>(), r0 = Math.min(296, (46 + 42 * (2 + P.n)) * P.area + 72), base = (P.kit ?? g.kit).stats.wpn * c.k;
      for (let i = 0; i < 6; i++) g.after(0.16 * (3 + P.n) + i * 0.09, () => {
        const r = (6 - i) * r0 / 6;
        strike(g, ring(x, y, r + 6, Math.max(0, r - r0 / 6)), { kit: P.kit, type: 'blunt', dmg: base * 1.1, far: true, push: -266, poise: 26 }, { seen });
        g.fx({ k: 'cage', art: 'closingCage', x, y, r, type: 'blunt' });
      });
    }
    if (P.f.has('anvil')) this.shoes = { kit: P.kit, steps: 0, still: 0, base: g.power('fire', 'mace', ['area'], P.kit) * c.k * P.dmg, t: 7 * P.dur };
  }

  /** 振り子を打った向きと、壁までの距離を記録。来た道を通って一度だけ戻る。 */
  knock(g: Game, s: Shape, a: number): void {
    const q = this.tongue;
    if (!q || q.t >= 0 || !inShape(s, q.x, q.y, 13) || !g.zone.sees(s.x, s.y, q.x, q.y)) return;
    q.t = 0; q.a = a;
    for (let d = 4; d <= 164; d += 4) {
      if (solid(g, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d)) break;
      q.reach = d;
    }
    g.fx({ k: 'swingweight', x: q.x, y: q.y, a });
  }

  private swing(g: Game, q: Clapper, dt: number): void {
    if (q.t < 0) {
      if ((q.t += dt) >= 0) this.tongue = null;
      return;
    }
    q.t += dt;
    const t = Math.min(1, q.t / cycle);
    if (!q.coming && t >= 0.5) {
      q.coming = true;
      q.seen.clear();
      if (q.reach < 164) g.fx({ k: 'clang', x: q.x + Math.cos(q.a) * q.reach, y: q.y + Math.sin(q.a) * q.reach, a: q.a });
    }
    q.d = q.reach * Math.sin(t * Math.PI);
    q.z = q.d * q.d / 1140;
    const x = q.x + Math.cos(q.a) * q.d, y = q.y + Math.sin(q.a) * q.d;
    const force = q.coming ? -380 : 82;
    strike(g, circle(x, y, 20), { kit: q.kit, type: 'blunt', dmg: q.base * (q.coming ? 1.7 : 1.2), far: true, poise: 27, push: force, stop: 1 }, { seen: q.seen, from: q });
    if (t >= 1) this.tongue = null;
  }

  private toll(g: Game, p: Seal, dt: number): void {
    p.t += dt;
    const away = hypot(g.hero.x - p.x, g.hero.y - p.y) > p.r;
    if (p.t < 0.8 && !away) return;
    this.bell = null;
    const r = p.r * (away ? 1 : 2.32);
    strike(g, circle(p.x, p.y, r), { kit: p.kit, type: 'holy', dmg: p.base * (away ? 4.35 : 2.55), far: true, push: away ? 26 : 216, poise: away ? 45 : 81, stop: 4 });
    g.fx({ k: away ? 'verdict' : 'clemency', art: away ? 'ironVerdict' : 'breakingBell', x: p.x, y: p.y, r });
  }

  private shackle(g: Game, p: Manacle, dt: number): void {
    p.t += dt;
    if (p.t >= 1.68) { this.chain = null; return; }
    if (p.t < 0.19) return;
    for (const f of g.foesNear(p.x, p.y, 133)) {
      if (f.hidden || f.z > 14 || f.state === 'dead' || f.immune > 0 || p.seen.has(f.id) || f.cds.unshackled > 0) continue;
      if (Math.abs(hypot(f.x - p.x, f.y - p.y) - 72) > f.r + 7 || !g.zone.sees(p.x, p.y, f.x, f.y)) continue;
      p.seen.add(f.id);
      f.cds.unshackled = 2.8;
      hitFoe(g, f, { kit: p.kit, type: 'blunt', dmg: p.base * 0.8, root: 1.3, poise: 32, far: true }, p.x, p.y);
      g.fx({ k: 'lockchain', art: 'ironCuff', x: f.x, y: f.y });
    }
  }

  /** 髄の残り時間は一片ずつ別に数える。連打で全てを更新できない。 */
  take(g: Game, f: Foe): void {
    if (this.splints.length >= 3 || f.cds.hollow > 0) return;
    f.cds.hollow = 5;
    this.splints.push(6);
    g.fx({ k: 'splinter', art: 'boneSplit', x: f.x, y: f.y, a: Math.atan2(g.hero.y - f.y, g.hero.x - f.x), r: Math.min(92, hypot(f.x - g.hero.x, f.y - g.hero.y)) });
  }

  absorb(g: Game, d: number): number {
    if (d <= 0 || !this.splints.length) return d;
    this.splints.shift();
    g.fx({ k: 'crackmarrow', art: 'braceCrack', x: g.hero.x, y: g.hero.y });
    return d / 2;
  }

  step(g: Game): void {
    const p = this.shoes;
    if (!p || p.steps >= 3) return;
    if (++p.steps === 3) g.fx({ k: 'hotiron', x: g.hero.x, y: g.hero.y });
  }

  private heat(g: Game, p: Shoes, dt: number): void {
    if ((p.t -= dt) <= 0) { this.shoes = null; return; }
    if (p.steps < 3 || g.hero.moving) { p.still = 0; return; }
    if ((p.still += dt) < 0.5) return;
    p.still = 0; p.steps = 0;
    const { x, y, aim: a } = g.hero;
    const at = g.aimPoint(x + 38 * Math.cos(a), y + 38 * Math.sin(a), 38);
    const victims = strike(g, circle(at.x, at.y, 47), { kit: p.kit, type: 'blunt', dmg: p.base * 1.7, poise: 67, push: 85, far: true, stop: 4 });
    for (const f of victims) if (f.immune <= 0) f.cds.shatter = 3;
    strike(g, arc(at.x, at.y, a, 118, 1.67), { kit: p.kit, type: 'fire', dmg: p.base * 1.3, burn: p.base * 0.3, poise: 19, far: true });
    g.igniteAt(at.x, at.y, 45, false, p.kit);
    g.fx({ k: 'dropiron', art: 'dropAnvil', x: at.x, y: at.y, r: 118, a });
  }

  tick(g: Game, dt: number): void {
    if (this.mill) rollMill(g, this.mill, dt);
    if (g.hero.dead > 0) {
      this.splints.length = 0;
      this.tongue = this.chain = this.bell = this.shoes = null;
      return;
    }
    if (this.tongue) this.swing(g, this.tongue, dt);
    if (this.bell) this.toll(g, this.bell, dt);
    if (this.chain) this.shackle(g, this.chain, dt);
    if (this.shoes) this.heat(g, this.shoes, dt);
    for (let i = this.splints.length - 1; i >= 0; i--) {
      if ((this.splints[i] -= dt) > 0) continue;
      this.splints.splice(i, 1);
      g.heal(g.stats.hp * 0.02);
    }
  }
}
