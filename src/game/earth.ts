// 両手武器の一撃の後に残るもの。
import type { Game } from './game';
import type { Cast } from './skills';
import type { AttackKit, Foe } from './types';
import { hitFoe, line, strike } from './combat';
import { hypot } from '../core/math';
import { runOn } from './ground-path';
import { driveFoe, movable } from './weapon-tech';
import { FOES } from './foes';

interface Pit { x: number; y: number; r: number; t: number; next: number; kit?: AttackKit; base: number }

/** 打ち込み済みの畝に次の刃が擦れた時だけ火花が散る。火は既存の油を伝う。 */
export function till(c: Cast, x: number, y: number, a: number): void {
  const { g, P } = c;
  const lit = g.patches.find(p => p.kind === 'fire' && hypot(p.x - x, p.y - y) < p.r + 17 && g.zone.sees(x, y, p.x, p.y));
  if (lit?.hit.skill === 'oil' && hypot(lit.x - x, lit.y - y) < 23) return;
  const cut = g.patches.find(p => p.kind === 'oil' && p.hit.skill === 'wave' && p.t > 0.34 &&
    hypot(p.x - x, p.y - y) < p.r + 6 && g.zone.sees(p.x, p.y, x, y));
  const oil = g.patch('oil', x, y, 31, 5.5 * P.dur, { kit: P.kit ?? g.kit, dmg: 0, type: 'fire', oil: 4, slow: 0.5, skill: 'wave', far: true }, 0.32);
  if (oil.r <= 32) oil.furrow = a;
  if (lit || cut) {
    const spark = cut || !lit ? P.kit : (lit.team === 'foe' || lit.hit.hazard ? null : lit.hit.kit);
    g.igniteAt(x, y, 31, false, spark);
    if (cut) g.fx({ k: 'flint', art: 'flint', x, y, a });
  }
}

/** 先に崩した相手から刃が抜ける。重なった三体を横から斬っても同じ奥の相手に三発分入れない。 */
export function behead(c: Cast, foes: Foe[], prepared: Set<number>): void {
  const { g } = c, shared = new Set(foes.map(f => f.id));
  const power = g.power('cut', 'great', ['melee', 'area'], c.P.kit) * c.k * c.P.dmg;
  let n = 0;
  for (const f of foes) {
    if (!prepared.has(f.id) || f.immune > 0) continue;
    const x = f.x, y = f.y, a = Math.atan2(y - c.y, x - c.x);
    const d = runOn(g, x, y, a, 157);
    if (d < 13) continue;
    g.fx({ k: 'execution', art: 'headsmansEdge', x, y, a, r: d });
    for (let i = 0; i < 5; i++) g.after(0.035 * i, () => {
      const from = i * 0.2 * d, px = x + Math.cos(a) * from, py = y + Math.sin(a) * from;
      strike(g, line(px, py, a, 0.2 * d, 18), { kit: c.P.kit, dmg: power * 2.55, type: 'cut', bleed: power * 0.52, poise: 21, push: 150, bypass: true, far: true }, { seen: shared, from: { x, y } });
    });
    if (++n === 3) break;
  }
}

export const FAULT_HALF_ANGLE = 0.2;

/** 岩盤砕き。両岸が届いた区間だけ地面が落ちる。押す先は亀裂の軸で、術者側へは戻さない。 */
export function collapse(c: Cast): void {
  const { x, y, dir, g } = c, seen = new Set<number>();
  const u = Math.cos(dir), v = Math.sin(dir), co = Math.cos(FAULT_HALF_ANGLE), si = Math.sin(FAULT_HALF_ANGLE);
  const floor = () => Math.min(runOn(g, x, y, dir, 206) / co,
    runOn(g, x, y, dir - FAULT_HALF_ANGLE, 206), runOn(g, x, y, dir + FAULT_HALF_ANGLE, 206));
  const end = floor(), power = (c.P.kit ?? g.kit).stats.wpn;
  for (let i = 0; i < 7 && 26 + i * 30 <= end; i++) g.after(0.44 + i * 0.045, () => {
    const d = 26 + i * 30;
    if (floor() < d) return;
    const px = x + u * d * co, py = y + v * d * co, r = Math.max(9, si * d);
    const hit = { kit: c.P.kit, type: 'blunt', dmg: power * 1.8, ground: true, poise: 54, far: true } as const;
    const struck = strike(g, line(px - 15 * u, py - 15 * v, dir, 30, r), hit, { seen, from: { x: px, y: py }, alongGround: true });
    for (const f of struck) {
      if (!movable(f) || f.immune > 0 || f.hp <= 0) continue;
      const lateral = (f.y - y) * u - (f.x - x) * v;
      driveFoe(f, dir - Math.sign(lateral) * Math.PI / 2, Math.min(Math.abs(lateral) * 7.3, 357));
    }
    g.fx({ k: 'slam', art: 'subsidence', x: px, y: py, a: dir, r, type: 'blunt' });
  });
}

export class Earth {
  pit: Pit | null = null;
  open(c: Cast, x: number, y: number): void {
    const { g } = c;
    const r = Math.max(62, Math.min(135, 92 * c.P.area));
    this.pit = { kit: c.P.kit, x, y, r, t: 0, next: 0.24, base: g.power('blunt', 'great', ['area'], c.P.kit) * c.k * c.P.dmg };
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
        hitFoe(g, f, { kit: p.kit, dmg: p.base * 4.18, type: 'blunt', push: 210, poise: 91, far: true, stop: 4 }, p.x, p.y);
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
