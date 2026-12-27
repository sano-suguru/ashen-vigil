// 戦場に残る油、火薬、薬煙。持ち替えた後の威力は設置時のものを保つ。
import type { Game } from './game';
import type { Shot, Keg, Foe, Patch } from './types';
import { type Shape, arc, circle, inShape, strike } from './combat';
import { WALLED } from '../world/zone';
import { hypot } from '../core/math';

interface Fuse { x: number; y: number; dx: number; dy: number; n: number; t: number; power: number }
interface Mask { x: number; y: number; r: number; t: number; taken: number; inside: boolean; power: number }
interface Leech { x: number; y: number; t: number; host: Foe; amount: number }

export function solid(g: Game, x: number, y: number): boolean {
  const z = g.zone;
  return z.blocksShot(x, y) || z.nav[z.cellOf(x, y)] === WALLED;
}

export class Alchemy {
  fuses: Fuse[] = [];
  burning: (Fuse & { first: number })[] = [];
  mask: Mask | null = null;
  leeches: Leech[] = [];

  pour(g: Game, x: number, y: number, ax: number, ay: number, power: number): void {
    const steps = Math.max(1, Math.ceil(hypot(ax - x, ay - y) / 10)), dx = (ax - x) / steps, dy = (ay - y) / steps;
    let n = 0;
    for (let i = 1; i <= steps; i++) {
      if (solid(g, x + dx * i, y + dy * i) || solid(g, x + dx * (i - 0.5), y + dy * (i - 0.5))) break;
      n++;
    }
    if (this.fuses.length >= 3) this.fuses.shift();
    this.fuses.push({ x, y, dx, dy, n, t: 7, power });
    for (const p of g.patches) if (p.kind === 'fire') this.light(g, circle(p.x, p.y, p.r));
  }

  /** 着火点から両端へ。最初に筋を外し、同じ火が同じ筋に戻ることを防ぐ。 */
  light(g: Game, shape: Shape): void {
    if (!this.fuses.length) return;
    for (const q of this.fuses.slice()) {
      if (q.t <= 0) continue;
      let first = -1;
      for (let i = 0; i <= q.n; i++) {
        const x = q.x + i * q.dx, y = q.y + i * q.dy;
        if (inShape(shape, x, y, 7) && g.zone.sees(shape.x, shape.y, x, y)) { first = i; break; }
      }
      if (first < 0) continue;
      q.t = 0;
      this.fuses.splice(this.fuses.indexOf(q), 1);
      this.burning.push({ ...q, first });
      g.fx({ k: 'kindle', x: q.x + first * q.dx, y: q.y + first * q.dy });
      for (let i = 0; i <= q.n; i += 2) {
        const x = q.x + i * q.dx, y = q.y + i * q.dy;
        g.after(0.01 + 0.024 * Math.abs(i - first), () => {
          if (solid(g, x, y)) return;
          g.patch('fire', x, y, 18, 2.8, { dmg: q.power * 0.55, type: 'fire', burn: q.power * 0.28, skill: 'oil', far: true, poise: 5 }, 0.5);
        });
      }
    }
  }

  /** 通常攻撃で樽を射線・振りの方向に転がす。一つの樽を何度も加速させない。 */
  kick(g: Game, s: Shape, dir: number): void {
    if (this.fuses.length) this.light(g, s);
    for (const b of g.kegs) {
      if (!b.loose || b.roll || b.t <= 0 || !inShape(s, b.x, b.y, 10) || !g.zone.sees(s.x, s.y, b.x, b.y)) continue;
      b.roll = { a: dir, d: 0 };
      b.t = Math.min(b.t, 1.05);
      g.fx({ k: 'barrel', x: b.x, y: b.y, a: dir });
    }
  }

  roll(g: Game, b: Keg, dt: number): void {
    const q = b.roll;
    if (!q || b.t <= 0) return;
    const dx = Math.cos(q.a), dy = Math.sin(q.a);
    const stride = Math.min(dt * 360, dt * Math.max(115, 460 - q.d));
    for (let left = stride; left > 0; left -= 4) {
      const step = Math.min(4, left), x = b.x + dx * step, y = b.y + dy * step;
      if (solid(g, x + 8 * dx, y + 8 * dy) || g.relics.across(b.x, b.y, x, y, 8)) {
        b.t = 0; return;
      }
      b.x = x; b.y = y; q.d += step;
    }
    for (const f of g.foesNear(b.x, b.y, 64)) {
      if (f.state !== 'dead' && !f.hidden && f.z < 17 && hypot(b.x - f.x, b.y - f.y) <= 11 + f.r) {
        b.t = 0; break;
      }
    }
  }

  catchShot(g: Game, s: Shot): boolean {
    const m = this.mask;
    if (!m || m.t <= 0 || m.taken >= 3 || s.team !== 'foe' || s.z > 40 || hypot(s.x - m.x, s.y - m.y) > m.r) return false;
    m.taken++;
    g.fx({ k: 'inhale', x: s.x, y: s.y, z: s.z });
    return true;
  }

  /** 薬煙の内側から抜けた時、一度だけ。奥から撃たれた弾を一本ずつ返すのではなく風向きを選ぶ。 */
  private exhale(g: Game, m: Mask): void {
    const a = Math.atan2(g.hero.y - m.y, g.hero.x - m.x), r = 93 + m.taken * 41;
    strike(g, arc(m.x, m.y, a, r, 1.12), {
      dmg: m.power * (0.64 + m.taken * 0.69), type: 'taint', rot: m.power * 0.55, slow: 2.4, poise: 16 * m.taken, push: 85, far: true,
    });
    g.fx({ k: 'exhale', art: 'plagueWind', x: m.x, y: m.y, a, r });
  }

  attach(g: Game, f: Foe): void {
    if (this.leeches.length >= 4 || this.leeches.some(q => q.host === f) || f.cds.leechring > 0) return;
    f.cds.leechring = 2;
    this.leeches.push({ x: f.x, y: f.y, host: f, t: 0, amount: g.stats.hp * 0.018 });
    g.fx({ k: 'clasp', x: f.x, y: f.y });
  }

  tick(g: Game, dt: number): void {
    if (this.fuses.length) this.fuses = this.fuses.filter(q => (q.t -= dt) > 0);
    if (this.burning.length) this.burning = this.burning.filter(q => (q.t += dt) < q.n * 0.024);
    const m = this.mask;
    if (m) {
      if ((m.t -= dt) <= 0 || g.hero.dead > 0) this.mask = null;
      else {
        const inside = hypot(g.hero.x - m.x, g.hero.y - m.y) <= m.r;
        if (m.taken && m.inside && !inside) {
          this.mask = null;
          this.exhale(g, m);
        }
        m.inside = inside;
      }
    }
    if (this.leeches.length) {
      for (const q of this.leeches) {
        q.t += dt;
        if (q.host.state !== 'dead') { q.x = q.host.x; q.y = q.host.y; }
        const r = q.host.state === 'dead' ? 24 : 24 + q.host.r;
        if (q.t >= 1 && q.t < 6 && g.hero.dead <= 0 && hypot(q.x - g.hero.x, q.y - g.hero.y) <= r && g.zone.sees(q.x, q.y, g.hero.x, g.hero.y)) {
          q.t = 6;
          g.heal(q.amount);
          g.fx({ k: 'drawblood', art: 'fed', x: q.x, y: q.y, r: hypot(g.hero.x - q.x, g.hero.y - q.y), a: Math.atan2(g.hero.y - q.y, g.hero.x - q.x) });
        }
      }
      this.leeches = this.leeches.filter(q => q.t < 6);
    }
  }

  surge(g: Game, dir: number): void {
    let n = 0;
    for (const p of g.patches) if (p.tide && p.tide.a === undefined) {
      p.tide.a = dir;
      p.life = Math.min(p.life, p.t + 4);
      n++;
    }
    if (n) g.fx({ k: 'tide', x: g.hero.x, y: g.hero.y, a: dir });
  }

  flow(g: Game, p: Patch, dt: number): void {
    const q = p.tide!;
    if (q.a === undefined) {
      if (q.placed) return;
      // 中心の沼だけが足元に付く。甲殻鎧で増えた左右の二つは横の間隔を保つ。
      let k = 1;
      while (k > 0 && solid(g, g.hero.x + k * q.dx, g.hero.y + k * q.dy)) k -= 0.25;
      p.x = g.hero.x + k * q.dx;
      p.y = g.hero.y + k * q.dy;
      return;
    }
    const d = Math.min(173 - q.travel, dt * 285);
    if (d <= 0) return;
    const x = p.x + Math.cos(q.a) * d, y = p.y + Math.sin(q.a) * d;
    if (solid(g, x, y)) q.travel = 173;
    else { q.travel += d; p.x = x; p.y = y; }
  }
}
