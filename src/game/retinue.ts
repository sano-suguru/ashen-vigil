// 踏み込みの跡をたどる棺と、手甲の裏で一度だけ受ける鏡。
import type { Game } from './game';
import type { Cast } from './skills';
import type { Act, AttackKit } from './types';
import { arc, circle, strike } from './combat';
import { shieldFacing } from './shield';
import { hypot } from '../core/math';

interface Step { x: number; y: number }
interface Bier extends Step {
  kit?: AttackKit;
  path: Step[]; a: number; age: number; spent: boolean; fire: number; base: number; act: Act;
  seen: Set<number>;
}

export class Retinue {
  biers: Bier[] = [];
  mirror: { kit?: AttackKit; t: number; base: number } | null = null;

  march(c: Cast): void {
    const { g, x, y, dir } = c;
    if (!g.hero.act || c.repeat || !c.P.f.has('march')) return;
    if (this.biers.length === 3) this.biers.shift();
    this.biers.push({ kit: c.P.kit, x, y, path: [{ x, y }], a: dir, age: -0.36, spent: false, act: g.hero.act, seen: new Set<number>(),
      base: g.power('blunt', 'sword', ['melee'], c.P.kit) * c.k, fire: g.power('fire', 'sword', ['area'], c.P.kit) * c.k });
  }

  private follow(g: Game, b: Bier, dt: number): boolean {
    const h = g.hero;
    // 技を中断したり、回避で角を曲がったりしても、棺は走った道の先までしか進まない。
    let tracing = h.act === b.act && b.act.t <= b.act.freeAt;
    if (tracing) {
      // 三連の一、二歩目が壁に当たると、折り返す前に棺が追いつく。今いる所から続きを記す。
      const last = b.path[b.path.length - 1] ?? b;
      if (hypot(h.x - last.x, h.y - last.y) > 6 && b.path.length < 40) b.path.push({ x: h.x, y: h.y });
    }
    if ((b.age += dt) < 0) return true;
    let left = 298 * dt;
    while (b.path.length && left > 0) {
      const p = b.path[0], d = hypot(p.x - b.x, p.y - b.y);
      if (d > 0.05) b.a = Math.atan2(p.y - b.y, p.x - b.x);
      const k = Math.min(d, left);
      const x = b.x + k * Math.cos(b.a), y = b.y + k * Math.sin(b.a);
      if (g.zone.blocksShot(x, y)) {
        // 通過した後に閉じた戸の先へは、主人公が動き続けても進めない。
        b.path.length = 0; tracing = false; break;
      }
      b.x = x; b.y = y; left -= k;
      if (k === d) b.path.shift();
    }
    if (!b.spent) {
      const body = g.corpses(b.x, b.y, 26).find(q => g.zone.sees(q.x, q.y, b.x, b.y));
      if (body) {
        g.takeCorpse(body); b.spent = true;
        g.fx({ k: 'coffin', x: b.x, y: b.y, a: b.a });
      }
    }
    const x = b.x, y = b.y;
    strike(g, circle(x, y, 21), { kit: b.kit, type: 'blunt', dmg: b.base, poise: 21, push: 196, ground: true, far: true },
      { seen: b.seen, from: { x: x - 9 * Math.cos(b.a), y: y - 9 * Math.sin(b.a) } });
    if (b.path.length || tracing) return true;
    if (b.spent) {
      g.patch('fire', x, y, 54, 3.6, { kit: b.kit, type: 'fire', dmg: b.fire * 0.66, burn: b.fire * 0.25, poise: 7, far: true }, 0.5);
      g.fx({ k: 'cremate', art: 'pyre', x, y, r: 54, a: b.a });
    } else g.fx({ k: 'woodfall', art: 'emptyBier', x, y, a: b.a });
    return false;
  }

  cover(c: Cast): void {
    this.mirror = { kit: c.P.kit, t: 4, base: c.g.power('holy', 'sword', ['melee'], c.P.kit) * c.P.dmg * c.k };
  }
  /** 正面で返し刃を使い、背を向けて退く。真横や足下からの攻撃に鏡を消費しない。 */
  shatter(g: Game, incoming: number): boolean {
    const q = this.mirror;
    if (!q || Math.cos(incoming - shieldFacing(g.hero)) > -0.36) return false;
    this.mirror = null;
    const { x, y } = g.hero;
    strike(g, arc(x, y, incoming, 168, 1.36), { kit: q.kit, type: 'holy', dmg: q.base * 2.7, poise: 61, push: 215, far: true });
    g.fx({ k: 'breakglass', art: 'lookingGlass', x, y, a: incoming, r: 168 });
    return true;
  }

  tick(g: Game, dt: number): void {
    if (g.hero.dead > 0) { this.biers.length = 0; this.mirror = null; return; }
    if (this.mirror && (this.mirror.t -= dt) <= 0) this.mirror = null;
    if (this.biers.length) this.biers = this.biers.filter(b => this.follow(g, b, dt));
  }
}
