// 墓門の閂。回避の起点が蝶番、終点が取っ手。回転する格子そのものが弾と敵を遮る。
import { runOn } from './ground-path';
import type { Game } from './game';
import { hypot } from '../core/math';
import { hitFoe, line, strikeTargets } from './combat';
import { driveFoe, movable } from './weapon-tech';

export function boltDoor(g: Game, x: number, y: number, end: { x: number; y: number }, len: number): void {
  if (!g.flag('latch') || g.hero.cds['v.latch'] > 0) return;
  g.after(len, () => {
    if (g.hero.dead > 0 || !g.flag('latch')) return;
    const a = Math.atan2(end.y - y, end.x - x);
    // 斜めに壁をすべった時、始点と終点を結ぶ線が建物を横切ることがある。
    const d = runOn(g, x, y, a, hypot(end.x - x, end.y - y));
    if (d < 12) return;
    const centre = { x: x + Math.cos(a) * d / 2, y: y + Math.sin(a) * d / 2 };
    g.hero.cds['v.latch'] = 3 - len;
    g.relics.walls = g.relics.walls.filter(w => w.kind !== 'bolt');
    g.relics.walls.push({ ...centre, dir: a + Math.PI / 2, half: d / 2, time: 0, life: 1.3, kind: 'bolt' });
    g.fx({ k: 'wallrise', ...centre, r: d / 2, a: a + Math.PI / 2, text: 'bolt' });
  });
}

const DURATION = 0.32;

/** 横から格子を押す。長手に振る時や離れて戦う時は動かさない。 */
export function swingDoor(g: Game, aim: number): void {
  const w = g.relics.walls.find(q => q.kind === 'bolt');
  if (!w || w.swung || w.life - w.time < 0.12) return;
  const side = Math.cos(aim - w.dir);
  if (Math.abs(side) < 0.5) return;
  const { hero: h } = g, start = w.dir - Math.PI / 2, length = w.half * 2;
  const u = Math.cos(start), v = Math.sin(start);
  const x = w.x - u * w.half, y = w.y - v * w.half;
  const along = Math.min(length, Math.max(0, (h.x - x) * u + (h.y - y) * v));
  const px = x + u * along, py = y + v * along;
  if (hypot(h.x - px, h.y - py) > 35 || !g.zone.sees(h.x, h.y, px, py)) return;
  w.swung = true;
  const sign = Math.sign(side), seen = new Set<number>(), kit = g.kit;
  const hit = { kit, type: 'blunt', dmg: kit.stats.wpn * 0.88, poise: 26, ground: true, solid: true, far: true } as const;
  const t0 = w.time;
  let travel = 0, stopped = false;
  w.life = Math.max(w.life, w.time + DURATION + 0.32);
  g.fx({ k: 'hinge', x, y });
  g.during(DURATION + 0.04, () => {
    if (stopped || !g.relics.walls.includes(w)) return;
    // 開き始めは重く。先端の移動を3単位ずつに刻み、小さな敵や柵を飛び越さない。
    const phase = Math.min(1, (w.time - t0) / DURATION);
    const target = phase * phase * (2 - phase) * Math.PI / 2;
    while (travel < target) {
      const angle = Math.min(target, travel + 3 / length);
      const dir = start + sign * angle;
      if (runOn(g, x, y, dir, length) < length) { stopped = true; break; }
      travel = angle;
      w.x = x + Math.cos(dir) * w.half; w.y = y + Math.sin(dir) * w.half; w.dir = dir + Math.PI / 2;
      const bar = line(x, y, dir, length, 5);
      const shove = dir + sign * Math.PI / 2;
      for (const f of strikeTargets(g, bar, hit, { seen })) {
        seen.add(f.id);
        hitFoe(g, f, hit, f.x - Math.cos(shove) * 20, f.y - Math.sin(shove) * 20);
        if (f.hp > 0 && f.immune <= 0 && movable(f)) driveFoe(f, shove, 240 + Math.min(180, 2 * hypot(f.x - x, f.y - y)));
      }
    }
    if (!stopped && phase < 1) return;
    stopped = true;
    g.fx({ k: 'latch', x: 2 * w.x - x, y: 2 * w.y - y, a: w.dir, z: 10 });
  });
}
