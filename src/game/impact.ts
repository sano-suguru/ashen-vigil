// 当たった瞬間の一撃と、押し出された体が地形や別の体にぶつかった一撃を分ける。
import type { Game } from './game';
import type { Foe } from './types';
import { discEntry, hypot } from '../core/math';
import { bindFeet, hitFoe, pushFactor } from './combat';
import { aid, countDefense } from './kindling';
import { WALLED } from '../world/zone';

// 盾で壁に押し込んだ直後の大矢は、同じ壁で二度傷を負わせずに縫い止める。
export function canImpact(f: Foe, pin: boolean): boolean {
  return !(f.cds.impactLock > 0) || pin && !(f.cds.binding > 0);
}

function hard(g: Game, x: number, y: number): boolean {
  const z = g.zone;
  return z.blocksShot(x, y) || z.nav[z.cellOf(x, y)] >= WALLED;
}

/** 移動を止めた一歩を、足と同じ五点で調べる。水際で踏みとどまった場合は激突にならない。 */
export function wallAt(g: Game, x: number, y: number, r: number): boolean {
  return hard(g, x, y) || r > 0 && (hard(g, x-r, y) || hard(g, x+r-0.02, y) ||
    hard(g, x, y-r) || hard(g, x, y+r-0.02));
}

function divided(g: Game, x: number, y: number, q: Foe): boolean {
  if (g.relics.walls.length && g.relics.across(x, y, q.x, q.y)) return true;
  const dx = q.x - x, dy = q.y - y, n = Math.ceil(hypot(dx, dy) / 3);
  for (let i = 1; i < n; i++) if (hard(g, x + dx*i/n, y + dy*i/n)) return true;
  return false;
}

/** 周りの敵の登録順ではなく、動いた線上で最初に触れる相手を選ぶ。真後ろに残った敵は巻き込まない。 */
function collide(g: Game, f: Foe, x: number, y: number): void {
  const thrown = f.thrown;
  if (!thrown) return;
  const dx = f.x - x, dy = f.y - y, len = hypot(dx, dy);
  if (len < 0.01) return;
  let first = Infinity, near = Infinity, target: Foe | undefined;
  for (const q of g.foesNear(x, y, f.r + len + 2)) {
    if (q === f || q.hidden || q.state === 'dead' || q.state === 'rise' || q.immune > 0 || thrown.seen.has(q.id)) continue;
    if (Math.abs(q.z - f.z) > Math.max(12, f.r + q.r)) continue;
    const u = q.x-x, v = q.y-y, r = Math.min(f.r + q.r, 12);
    if (u*dx + v*dy <= r*len*0.2) continue;
    const t = discEntry(x, y, dx, dy, f.r + 2, q), d = u*u + v*v;
    if (t > 1 || t > first || t === first && (d > near || d === near && target && q.id >= target.id)) continue;
    if (divided(g, x + dx*t, y + dy*t, q)) continue;
    first = t; near = d; target = q;
  }
  if (!target) return;
  const { kit, seen } = thrown;
  seen.add(target.id); delete f.thrown; f.cds.toss = 0;
  // 衝撃で前の敵が動き出す。ぶつかった側がそのまま前へすり抜けないよう勢いを渡す。
  f.vx *= 0.36; f.vy *= 0.36;
  hitFoe(g, target, { kit, type: 'blunt', dmg: kit.stats.wpn, far: true, push: 240, poise: 45 }, x, y);
  g.fx({ k: 'slam', art: 'bodyCheck', x: x + dx*first, y: y + dy*first, a: Math.atan2(dy, dx), r: 28, type: 'blunt' });
}

export function pushed(g: Game, f: Foe, x: number, y: number, dt: number, blocked: boolean): void {
  const vx = f.vx, vy = f.vy;
  if (f.cds.toss > 0) collide(g, f, x, y);
  if (!blocked || !(f.cds.impact > 0) || !f.wallHit) return;
  const dx = vx * dt, dy = vy * dt, speed = hypot(vx, vy);
  // ゆっくり壁を擦っても打撃にはならない。大矢は押す力が残る間に壁に達すれば刺さる。
  if (!f.wallHit.pin && speed < 45 || hypot(x + dx - f.x, y + dy - f.y) < speed * dt * 0.25) return;
  const { kit, pin, dmg, station } = f.wallHit;
  f.cds.impact = f.cds.toss = f.vx = f.vy = 0;
  delete f.wallHit; delete f.thrown;
  let damage = 0;
  const wasBound = f.root;
  if (f.cds.impactLock > 0) {
    if (!pin || f.immune > 0 || f.cds.binding > 0) return;
    bindFeet(f, 1.7 * pushFactor(f));
  } else {
    f.cds.impactLock = 2.1;
    damage = hitFoe(g, f, { kit, type: pin ? 'pierce' : 'blunt', dmg, far: true, poise: 70, root: pin ? 1.7 : 0, stop: 4,
      ...(kit ? {} : { facility: 'ballista', hazard: true }) }, f.x - dx, f.y - dy);
  }
  if (f.horde && g.horde) {
    if (pin && f.root > wasBound) {
      if (kit) countDefense(g, 'pinned');
      else aid(g, station);
    } else if (!pin && kit && damage > 0) countDefense(g, 'crashes');
  }
  g.fx({ k: 'slam', art: pin ? 'wallPin' : 'wallCrash', x: f.x, y: f.y, r: 30, a: Math.atan2(vy, vx), type: pin ? 'pierce' : 'blunt' });
}
