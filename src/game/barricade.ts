// 盾の石壁、岩の杭、茨の柵。置いた場所が新しい壁になり、攻撃もその線から出る。
import type { Act } from './types';
import type { RelicWall } from './relics';
import type { Cast } from './skills';
import type { Game } from './game';
import { runOn, solid } from './ground-path';
import { line, strike } from './combat';
import { hypot } from '../core/math';

interface Row { x: number; y: number; dir: number; half: number }
export interface Sprout { anchor: Point; row?: Row; act: Act }
interface Point { x: number; y: number }

export function build(c: Cast, kind: RelicWall['kind'], d: number, half: number, life: number): void {
  const { g, dir } = c, reach = runOn(g, c.x, c.y, dir, d);
  const x = c.x + Math.cos(dir) * reach, y = c.y + Math.sin(dir) * reach;
  const row = opening(g, x, y, dir, half);
  if (row) plant(g, row, kind, life, c.P.kit);
}

// 通路を横切る壁は両端を建物の手前で切る。罠から出た杭も、罠の位置を起点にする。
function opening(g: Game, x: number, y: number, dir: number, half: number): Row | undefined {
  if (solid(g, x, y)) return;
  const left = runOn(g, x, y, dir - Math.PI / 2, half), right = runOn(g, x, y, dir + Math.PI / 2, half);
  const shift = (right - left) / 2;
  half = (left + right) / 2;
  if (half < 4) return;
  return { x: x - Math.sin(dir) * shift, y: y + Math.cos(dir) * shift, dir, half };
}

function plant(g: Game, row: Row, kind: RelicWall['kind'], life: number, kit = g.kit): void {
  const { dir, half } = row, w: RelicWall = { ...row, kind, life, time: 0 };
  // 同じ品の壁は次の一枚を立てるまで。道を完全に閉ざせない。
  g.relics.walls = g.relics.walls.filter(b => b.kind !== kind);
  g.relics.walls.push(w);
  g.fx({ k: 'wallrise', x: w.x, y: w.y, a: dir, r: half, text: kind });
  if (kind !== 'stone') {
    const pikes = line(w.x + Math.sin(dir) * half, w.y - Math.cos(dir) * half, dir + Math.PI / 2, half * 2, 14);
    const seen = new Set<number>(), power = kit.stats.wpn;
    g.during(life, () => {
      if (!g.relics.walls.includes(w)) return;
      strike(g, pikes, { kit, type: 'pierce', dmg: power, push: kind === 'piles' ? 0 : 110, bleed: kind === 'thorns' ? power * 0.2 : 0, root: kind === 'piles' ? 1.1 : 0, poise: 28, far: true }, { seen, from: w, alongGround: true });
    });
  }
}

/** 初突きと最後の穂先を結ぶ。乱れ突きの散り方には振り回されず、狙った所に張る。 */
export function weave(c: Cast, count: number): ((x: number, y: number, aim: number) => void) | undefined {
  const { g } = c, act = g.hero.act;
  if (!c.P.f.has('hedge') || !c.first || c.repeat || !act) return;
  let anchor: Point | undefined;
  return (x, y, aim) => {
    if (g.hero.act !== act) return;
    const reach = runOn(g, x, y, aim, 78);
    const a = x + Math.cos(aim) * reach, b = y + Math.sin(aim) * reach;
    anchor ??= { x: a, y: b };
    const { x: ax, y: ay } = anchor;
    const span = hypot(a - ax, b - ay);
    let row: Row | undefined;
    if (span < 20) {
      // 槍を振らなければ、槍先の左右に一人分ずつ伸びる。
      row = opening(g, a, b, aim, 37);
    } else {
      const angle = Math.atan2(b - ay, a - ax);
      // 回り込んで突いた時も、初突きから見て物陰になる場所には根を張らない。
      const d = runOn(g, ax, ay, angle, span) / 2;
      if (d >= 4) row = opening(g, ax + Math.cos(angle) * d, ay + Math.sin(angle) * d, angle - Math.PI / 2, Math.max(37, d + 9));
    }
    if (--count > 0) {
      g.relics.sprout = { anchor, row, act };
      return;
    }
    delete g.relics.sprout;
    if (row) plant(g, row, 'thorns', 2.1, c.P.kit);
  };
}
