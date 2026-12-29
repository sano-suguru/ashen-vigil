// 「援軍なき角笛」。二列の隙間へ敵を誘い、進路が交わる所で盾を外す。
import { freeFraction, solid, runOn } from './ground-path';
import type { Game } from './game';
import type { Cast } from './skills';
import { circle, hitFoe, strikeTargets } from './combat';

interface Footman {
  kit: Game['kit'];
  x: number; y: number; a: number; side: number; delay: number; fade: number;
  path: number; distance: number; seen: Set<number>;
}
const advance = 408;
export class Horn {
  ranks: Footman[] = [];
  private struck = new Set<number>();

  call(c: Cast): void {
    const { x, y, dir, g } = c;
    const kit = c.P.kit ?? g.kit;
    this.ranks = [];
    this.struck.clear();
    const u = Math.cos(dir), v = Math.sin(dir);
    for (const side of [-1, 1]) {
      // 足元の横から現れ、照準の先およそ120で交差。片方の道が塞がっていれば一人だけ来る。
      const dx = 22 * u - 108 * side * v, dy = 22 * v + 108 * side * u;
      if (freeFraction(g, x, y, dx, dy) < 1) continue;
      const a = dir - side * Math.atan2(108, 98);
      const path = runOn(g, x + dx, y + dy, a, 236);
      if (path < 12) continue;
      this.ranks.push({ kit, x: x + dx, y: y + dy, a, side, path, distance: 0, delay: 0.12, fade: 0.1, seen: new Set() });
    }
  }

  tick(g: Game, dt: number): void {
    for (const p of this.ranks) {
      if (p.delay > 0) { p.delay -= dt; continue; }
      if (p.distance >= p.path) { p.fade -= dt; continue; }
      const step = Math.min(p.path - p.distance, dt * advance);
      const x = p.x + Math.cos(p.a) * step, y = p.y + Math.sin(p.a) * step;
      if (solid(g, x, y)) { p.path = p.distance; continue; }
      p.x = x; p.y = y; p.distance += step;
      const hit = { kit: p.kit, type: 'blunt', dmg: p.kit.stats.wpn * 1.16, push: 96, drive: p.a, far: true, ground: true, poise: 32 } as const;
      for (const f of strikeTargets(g, circle(x, y, 18), hit, { seen: p.seen })) {
        if (freeFraction(g, x, y, f.x - x, f.y - y) < 1) continue;
        p.seen.add(f.id);
        if (this.struck.has(f.id)) {
          if (f.guard > 0) g.fx({ k: 'clang', x: f.x, y: f.y, z: 14, a: p.a });
          f.cds.shatter = Math.max(f.cds.shatter || 0, 3);
        }
        this.struck.add(f.id);
        hitFoe(g, f, hit, x - 15 * Math.cos(p.a), y - 15 * Math.sin(p.a));
      }
    }
    if (this.ranks.some(p => p.fade <= 0)) this.ranks = this.ranks.filter(p => p.fade > 0);
  }
}
