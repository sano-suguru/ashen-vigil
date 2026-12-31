import { wardSize, wardTime } from './skill-measures';
// 聖都の遺品。一本の線、踏んだ灯、敵が振りかぶる時刻を覚える。
// 他の技や装備による再発動では、残っている印を複製しない。
import type { Game } from './game';
import type { Cast } from './skills';
import type { Foe, Hit } from './types';
import { circle, line, strike } from './combat';
import { hypot } from '../core/math';

interface Place { kit?: Hit['kit']; x: number; y: number; life: number; power: number }
interface Dose { kit: Game['kit']; carrier: Foe | null; life: number; left: number; power: number }
interface Peal extends Omit<Place, 'power'> { count: number; next: number; r: number; hit: (x: number, y: number) => void }

export class Prayers {
  seal: Place | null = null;
  beam: { x: number; y: number; a: number; r: number; life: number } | null = null;
  lamps: Place[] = [];
  cup: Dose | null = null;
  peal: Peal | null = null;
  thorns: { kit: Game['kit']; store: number; left: number; r: number; t: number } | null = null;

  guard(c: Cast, hit: Hit): void {
    const { g, P } = c;
    const left = wardSize((P.kit ?? g.kit).stats, P), t = wardTime(P);
    g.ward(left, t);
    this.thorns = P.f.has('briar') ? { kit: P.kit ?? g.kit, store: 0, left, r: 62 * P.area, t } : null;
    g.onWardBreak = () => {
      const { x, y } = g.hero;
      this.release(g, x, y, true);
      strike(g, circle(x, y, 86 * P.area), hit);
      g.fx({ k: 'ring', art: 'aegisBreak', x, y, r: 86 * P.area, type: P.type });
    };
  }

  /** 別の効果で護りが補充されても、元の祈りが引き受けられる量を超えては蓄えない。 */
  absorb(g: Game, d: number): void {
    const q = this.thorns;
    if (!q || q.left <= 0) return;
    const load = Math.min(q.left, d);
    q.left -= load; q.store += load * 2;
    g.fx({ k: 'briar', x: g.hero.x, y: g.hero.y, n: q.store });
  }

  private release(g: Game, x: number, y: number, end: boolean): void {
    const q = this.thorns;
    if (end) this.thorns = null;
    if (!q?.store) return;
    const dmg = q.store, r = q.r;
    q.store = 0;
    // 先に通常攻撃の討伐判定を終え、同じ相手のドロップを二度出さない。
    g.after(0.05, () => {
      strike(g, circle(x, y, r), { kit: q.kit, type: 'pierce', dmg, poise: 31, bleed: dmg * 0.14, far: true, bypass: true });
      g.fx({ k: 'bloomThorn', art: 'bloomThorn', x, y, r });
    });
  }

  cast(c: Cast): void {
    const { g, P, x, y, ax, ay, dir } = c;
    if (P.f.has('point')) {
      g.fx({ k: 'seal', x: ax, y: ay });
      this.seal = { kit: P.kit, x: ax, y: ay, life: 4, power: g.power('holy', 'prayer', ['area'], P.kit) * 2.1 * c.k };
    }
    if (P.f.has('votive')) {
      this.lamps.length = 0;
      const radius = Math.min(144, 101 * P.area);
      // 壁際では半径を詰め、なお収まらなければ道に沿わせる。灯は互いに重ねない。
      for (const i of [0, -1, 1]) {
        search: for (let off = 0; off <= 12; off++) {
          for (const sign of off ? [-1, 1] : [1]) {
            const a = dir + i * 2 * Math.PI / 3 + sign * off * Math.PI / 12;
            for (let r = radius; r >= 38; r -= 12) {
              const bx = x + Math.cos(a) * r, by = y + Math.sin(a) * r;
              if (!g.zone.sees(x, y, bx, by) || !g.zone.fits(bx, by, 6) || this.lamps.some(p => hypot(p.x - bx, p.y - by) < 46)) continue;
              g.fx({ k: 'lampPlaced', x: bx, y: by });
              this.lamps.push({ kit: P.kit, x: bx, y: by, life: 7, power: g.power('holy', 'prayer', ['area'], P.kit) * 1.55 * c.k });
              break search;
            }
          }
        }
      }
    }
  }

  taste(g: Game): void {
    if (!g.flag('taster')) return;
    const s = g.hero.statuses;
    this.cup = { kit: g.kit, carrier: null, life: 10, left: s.burn > 0 || s.rot > 0 ? 3 : 2, power: g.power('taint', 'taint', ['area']) };
    g.fx({ k: 'relic', x: g.hero.x, y: g.hero.y, text: 'lastmeal' });
  }

  hit(g: Game, f: Foe, h: Hit): void {
    if (!h.basic || h.far) return;
    if (this.thorns?.store) this.release(g, f.x, f.y, false);
    const q = this.seal;
    if (q) {
      const d = hypot(f.x - q.x, f.y - q.y);
      if (d < 420 && g.zone.sees(q.x, q.y, f.x, f.y)) {
        this.seal = null;
        const a = d < 2 ? g.hero.aim : Math.atan2(f.y - q.y, f.x - q.x);
        let reach = d;
        while (reach < Math.min(440, d + 72) && !g.zone.blocksShot(q.x + Math.cos(a) * (reach + 4), q.y + Math.sin(a) * (reach + 4))) reach += 4;
        // 今の一撃の死亡処理を先に済ませる。重複した討伐・ドロップを避ける。
        g.after(0.03, () => {
          strike(g, line(q.x, q.y, a, reach, 14), { kit: q.kit, dmg: q.power, type: 'holy', far: true, bypass: true, mark: 3, poise: 36 });
          this.beam = { x: q.x, y: q.y, a, r: reach, life: 0.35 };
          g.fx({ k: 'decree', art: 'sentence', x: q.x + d * Math.cos(a), y: q.y + d * Math.sin(a), a, r: 28 });
        });
      }
    }
    const cup = this.cup;
    if (cup && !cup.carrier && f.hp > 0) {
      cup.carrier = f;
      cup.life = 12;
      g.fx({ k: 'tainted', x: f.x, y: f.y });
    }
  }

  /** 鐘は一度に一つずつ。術者が集中するか、迫る敵に一つずつ使わせるか。 */
  belfry(c: Cast, hit: Peal['hit']): void {
    this.peal = { x: c.ax, y: c.ay, life: 2.8, count: 5, next: 0, r: Math.min(184, 128 * c.P.area), hit };
    const f = c.g.foesNear(c.ax, c.ay, this.peal.r).find(f => f.state === 'act' && !f.hidden && f.hp > 0);
    if (f) this.ring(f);
  }
  private ring(f: Foe): void {
    const p = this.peal;
    if (!p || p.next > 0 || f.hidden || hypot(f.x - p.x, f.y - p.y) > p.r + f.r) return;
    p.hit(f.x, f.y);
    p.next = 0.13;
    if (!--p.count) this.peal = null;
  }
  attack(g: Game, f: Foe): void {
    if (this.peal) this.ring(f);
    const q = this.cup;
    if (q?.carrier !== f) return;
    if (!--q.left) this.cup = null;
    const { x, y } = f;
    g.after(0.13, () => {
      strike(g, circle(x, y, 89), { kit: q.kit, dmg: q.power * 1.4, type: 'taint', rot: q.power * 0.52, slow: 1, far: true, poise: 14 });
      g.fx({ k: 'poisonCup', art: 'poisonCup', x, y, r: 89 });
    });
  }

  tick(g: Game, dt: number): void {
    if (this.thorns) {
      if (g.hero.dead > 0) this.thorns = null;
      else if ((this.thorns.t -= dt) <= 0 || this.thorns.left <= 0) this.release(g, g.hero.x, g.hero.y, true);
    }
    if (this.beam && (this.beam.life -= dt) <= 0) this.beam = null;
    if (this.seal && (this.seal.life -= dt) <= 0) this.seal = null;
    if (this.cup && ((this.cup.life -= dt) <= 0 || this.cup.carrier?.state === 'dead')) this.cup = null;
    if (this.lamps.length) {
      const h = g.hero;
      for (const p of this.lamps) {
        if ((p.life -= dt) <= 0 || hypot(h.x - p.x, h.y - p.y) > 22 || h.z > 8 || h.dead > 0) continue;
        p.life = 0;
        const hit = strike(g, circle(p.x, p.y, 114), { kit: p.kit, dmg: p.power, type: 'holy', push: -190, poise: 20, far: true });
        if (hit.length) g.heal(g.stats.hp * 0.018 * Math.min(3, hit.length), true);
        g.fx({ k: 'wick', art: 'lampDraw', x: p.x, y: p.y, r: 114 });
      }
      if (this.lamps.some(p => p.life <= 0)) this.lamps = this.lamps.filter(p => p.life > 0);
    }
    const p = this.peal;
    if (p) {
      p.next -= dt;
      if ((p.life -= dt) <= 0) {
        // 敵が踏み込まなくても、初めに狙った足場を中心に残りが落ちる。
        this.peal = null;
        const a = Math.atan2(p.y - g.hero.y, p.x - g.hero.x);
        for (let i = 0; i < p.count; i++) g.after(i * 0.15, () => {
          const d = i ? 48 : 0;
          p.hit(p.x + Math.cos(a + i * 1.57) * d, p.y + Math.sin(a + i * 1.57) * d);
        });
      }
    }
  }
}
