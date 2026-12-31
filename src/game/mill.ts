// 石臼は打った方向へだけ転がる。壁で戻っても、次に自分で打つまでは同じ敵を轢かない。
import { WATERY } from '../world/zone';
import { circle, hitFoe, inShape, strikeTargets, type Shape } from './combat';
import type { Game } from './game';
import { contact, millContact, rebound } from './shot-path';

export interface Millstone {
  kit: Game['kit'];
  x: number; y: number; a: number; speed: number; arc: number; age: number; life: number;
  might: number; taps: number; banks: number; run: number; foot: number; hit: Set<number>;
}

export function turnMill(g: Game, zone: Shape, dir: number, last: boolean, power: number): void {
  const iron = g.relics.iron, p = iron.mill, h = g.hero;
  // 足元で振り始めても、当たる瞬間には踏み込みで臼をまたいでいる。振りかぶる間だけ拾えるようにする。
  const atFoot = p && p.foot > 0 && inShape(circle(h.x, h.y, 24), p.x, p.y, 0);
  if (p && p.taps < 2 && (atFoot || inShape(zone, p.x, p.y, 10)) && !contact(g, 'bank', h.x, h.y, p.x - h.x, p.y - h.y)) {
    p.a = dir; p.taps++; p.banks = 0; p.run = 0;
    p.speed = 257; p.life = 2.6; p.foot = 0;
    p.hit.clear();
    g.fx({ k: 'milltap', x: p.x, y: p.y, a: dir, z: 9 });
  } else if (last) {
    // 同時に転がせるのは一つ。次の三打目が空振りなら、離れた臼を追う必要はない。
    iron.mill = {
      kit: g.kit, x: h.x, y: h.y, a: dir, speed: 225, arc: 0, age: 0, life: 3.6, might: power * 0.37,
      taps: 0, banks: 0, run: 0, foot: 0, hit: new Set(),
    };
    g.fx({ k: 'millstart', x: h.x, y: h.y, a: dir });
  }
}

export function rollMill(g: Game, p: Millstone, dt: number): void {
  p.age += dt;
  if (g.hero.dead || (p.life -= dt) <= 0) { g.relics.iron.mill = null; return; }
  p.foot = inShape(circle(g.hero.x, g.hero.y, g.hero.r), p.x, p.y, 9) ? 0.12 : Math.max(0, p.foot - dt);
  if (p.speed <= 0) return;
  const d = dt * p.speed, dx = Math.cos(p.a), dy = Math.sin(p.a);
  // 曲がった板塀の角で法線を取り違えないよう、矢に使う壁の面をここでも使う。
  const face = millContact(g, p.x, p.y, dx * d, dy * d, 9);
  if (face) {
    if (p.banks >= 2 || p.run < 5) { p.speed = 0; return; }
    p.a = face.plane === null ? p.a + Math.PI : rebound(p.a, face.plane);
    p.banks++;
    p.run = 0;
    p.speed *= 0.81;
    g.fx({ k: 'millbank', x: face.x, y: face.y, a: p.a, z: 6 });
    return;
  }
  const x = p.x + d * dx, y = p.y + d * dy;
  if (g.zone.nav[g.zone.cellOf(x, y)] === WATERY) {
    g.fx({ k: 'millsink', x, y });
    g.relics.iron.mill = null;
    return;
  }
  const active = p.speed > 40;
  p.x = x; p.y = y; p.run += d;
  p.arc += d / 10;
  p.speed = Math.max(0, p.speed - dt * 145);
  if (Math.floor((p.run - d) / 54) < Math.floor(p.run / 54)) g.fx({ k: 'millroll', x, y, a: p.a });
  if (!active) return;
  const hit = { kit: p.kit, type: 'blunt', ground: true, solid: true, far: true, dmg: p.might * (p.taps ? 1.2 : 1), poise: 38, stop: 1, push: 164, drive: p.a } as const;
  for (const f of strikeTargets(g, circle(x, y, 11), hit, { seen: p.hit })) {
    if (f.state === 'rise' || f.immune > 0 || contact(g, 'bank', x, y, f.x - x, f.y - y)) continue;
    p.hit.add(f.id);
    hitFoe(g, f, hit, x - dx * 11, y - dy * 11);
  }
}
