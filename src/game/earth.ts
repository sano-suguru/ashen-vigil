// 両手武器の一撃の後に残るもの。
import type { Game } from './game';
import type { Cast } from './skills';
import type { Foe } from './types';
import { hitFoe, line, strike } from './combat';
import { hypot } from '../core/math';
import { solid } from './alchemy';
import { movable } from './weapon-tech';
import { FOES } from './foes';

interface Pit { x: number; y: number; r: number; t: number; next: number; base: number }

/** 溝を掘る際は、当たる点の間も調べる。キャラクターが撃てる高さの柵でも亀裂は止まる。 */
export function runOn(g: Game, x: number, y: number, a: number, reach: number): number {
  const u = Math.cos(a), v = Math.sin(a);
  let prev = 0;
  for (let d = 3; d < reach + 3; d += 3) {
    const l = Math.min(d, reach);
    if (solid(g, x + u * l, y + v * l)) break;
    prev = l;
  }
  return prev;
}

/** 打ち込み済みの畝に次の刃が擦れた時だけ火花が散る。火は既存の油を伝う。 */
export function till(c: Cast, x: number, y: number, a: number): void {
  const { g, P } = c;
  const lit = g.patches.find(p => p.kind === 'fire' && hypot(p.x - x, p.y - y) < p.r + 17 && g.zone.sees(x, y, p.x, p.y));
  if (lit?.hit.skill === 'oil' && hypot(lit.x - x, lit.y - y) < 23) return;
  const cut = g.patches.find(p => p.kind === 'oil' && p.hit.skill === 'wave' && p.t > 0.34 &&
    hypot(p.x - x, p.y - y) < p.r + 6 && g.zone.sees(p.x, p.y, x, y));
  const oil = g.patch('oil', x, y, 31, 5.5 * P.dur, { dmg: 0, type: 'fire', oil: 4, slow: 0.5, skill: 'wave', far: true }, 0.32);
  if (oil.r <= 32) oil.furrow = a;
  if (lit || cut) {
    g.igniteAt(x, y, 31);
    if (cut) g.fx({ k: 'flint', art: 'flint', x, y, a });
  }
}

/** 先に崩した相手から刃が抜ける。重なった三体を横から斬っても同じ奥の相手に三発分入れない。 */
export function behead(c: Cast, foes: Foe[], prepared: Set<number>): void {
  const { g } = c, shared = new Set(foes.map(f => f.id));
  const power = g.power('cut', 'great', ['melee', 'area']) * c.k * c.P.dmg;
  let n = 0;
  for (const f of foes) {
    if (!prepared.has(f.id) || f.immune > 0) continue;
    const x = f.x, y = f.y, a = Math.atan2(y - c.y, x - c.x);
    const d = runOn(g, x, y, a, 157);
    if (d < 13) continue;
    g.fx({ k: 'execution', art: 'headsmansEdge', x, y, a, r: d });
    for (let i = 0; i < 5; i++) g.after(0.035 * i, () => {
      const from = i * 0.2 * d, px = x + Math.cos(a) * from, py = y + Math.sin(a) * from;
      strike(g, line(px, py, a, 0.2 * d, 18), { dmg: power * 2.55, type: 'cut', bleed: power * 0.52, poise: 21, push: 150, bypass: true, far: true }, { seen: shared, from: { x, y } });
    });
    if (++n === 3) break;
  }
}

export class Earth {
  pit: Pit | null = null;
  open(c: Cast, x: number, y: number): void {
    const { g } = c;
    const r = Math.max(62, Math.min(135, 92 * c.P.area));
    this.pit = { x, y, r, t: 0, next: 0.24, base: g.power('blunt', 'great', ['area']) * c.k * c.P.dmg };
    g.fx({ k: 'subside', x, y, r });
  }
  tick(g: Game, dt: number): void {
    const p = this.pit;
    if (!p) return;
    if ((p.t += dt) < p.next) return;
    const end = p.t >= 1.84;
    p.next = Math.min(p.next + 0.21, 1.84);
    const r = end ? p.r * 0.53 : p.r;
    for (const f of g.foesNear(p.x, p.y, r)) {
      const def = FOES[f.kind];
      if (f.state === 'dead' || f.hidden || def.ai === 'fly' || f.z > 10 || f.immune > 0 || !g.zone.sees(p.x, p.y, f.x, f.y)) continue;
      if (end) {
        hitFoe(g, f, { dmg: p.base * 4.18, type: 'blunt', push: 210, poise: 91, far: true, stop: 4 }, p.x, p.y);
        continue;
      }
      if (!movable(f)) continue;
      const dx = p.x - f.x, dy = p.y - f.y, d = hypot(dx, dy);
      if (d < 10) continue;
      const k = Math.min(198 / d, 4.8) * (f.rank === 2 ? 0.43 : f.rank === 1 ? 0.68 : 1);
      f.vx += k * dx;
      f.vy += k * dy;
    }
    if (end) {
      this.pit = null;
      g.fx({ k: 'pitfall', art: 'pitfall', x: p.x, y: p.y, r });
    }
  }
}
