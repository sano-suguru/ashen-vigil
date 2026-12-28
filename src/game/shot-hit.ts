// 一刻みで矢が横切る体を、触れた順に扱う。最後の一点だけでは細い矢が小さな敵を
// 飛び越す上に、分裂やチェインがどの敵から始まるかを敵の登録順が決めてしまう。
import type { Game } from './game';
import type { Foe, Shot } from './types';
import { FOES } from './foes';
import { sideHit, type Vertebra } from './eel';
import { GIANTS, joint, jointFaces, openJoint } from './giants';
import { hitFoe } from './combat';
import { fracture, hitWall, wallAhead } from './ballistics';

interface Disc { x: number; y: number; r: number }
interface Touch { t: number; foe: Foe; weak: boolean; part?: Vertebra }

/** 二つの円が初めて接する時刻。動く前から重なっていたら 0、線分の外なら無限大。 */
function entry(x: number, y: number, dx: number, dy: number, r: number, body: Disc): number {
  const u = body.x - x, v = body.y - y, radius = r + body.r;
  const far = u*u + v*v - radius*radius;
  if (far <= 0) return 0;
  const along = dx*u + dy*v;
  if (along <= 0) return Infinity;
  const d2 = dx*dx + dy*dy, det = along*along - d2*far;
  if (det < 0) return Infinity;
  const time = far / (along + Math.sqrt(det));
  return time <= 1 ? time : Infinity;
}

function touches(g: Game, s: Shot, x: number, y: number, dx: number, dy: number): Touch[] {
  const out: Touch[] = [];
  const cover = (target: Disc, t: number) => {
    const ax = x + dx*t, ay = y + dy*t;
    return wallAhead(g, s, ax, ay, target.x - ax, target.y - ay);
  };
  const half = Math.sqrt(dx*dx + dy*dy) / 2;
  for (const f of g.inReach(x + dx/2, y + dy/2, s.r + half + 30)) {
    if (f.state === 'dead' || f.hidden || s.seen.has(f.id)) continue;
    if (s.hit.ground && f.z > 12 || s.hit.solid && FOES[f.kind].sound === 'ghost') continue;
    const giant = GIANTS[f.kind];
    if (s.quarry && s.quarry !== f.id && s.z > f.z + (giant?.height ?? (16 + f.r))) continue;
    let t = entry(x, y, dx, dy, s.r, f), weak = false, part: Vertebra | undefined;
    if (t <= 1 && cover(f, t)) t = Infinity;
    if (giant) {
      const p = joint(f), at = entry(x, y, dx, dy, s.r, p);
      if (at <= 1 && jointFaces(f, p, x, y) && !cover(p, at)) {
        weak = true;
        t = Math.min(t, at);
      }
    }
    if (f.spine) for (const q of f.spine) {
      const at = entry(x, y, dx, dy, s.r, q);
      if (at < t && !cover(q, at)) { t = at; part = q; }
    }
    if (t <= 1) out.push({ t, foe: f, weak, part });
  }
  if (out.length > 1) out.sort((a, b) => a.t - b.t || a.foe.id - b.foe.id);
  return out;
}

/** 今の一歩を進める。チェインで向きが変われば、残りの距離で元の列を貫かない。 */
export function advanceShot(g: Game, s: Shot, px: number, py: number): boolean {
  const wall = wallAhead(g, s, px, py, s.x - px, s.y - py);
  const x = wall?.x ?? s.x, y = wall?.y ?? s.y, dx = x - px, dy = y - py;
  let stopped = false, turned = false;
  for (const { t, foe: f, weak, part } of touches(g, s, px, py, dx, dy)) {
    if (f.state === 'dead' || f.hidden || s.seen.has(f.id)) continue;
    s.x = px + dx*t; s.y = py + dy*t;
    s.seen.add(f.id);
    const power = (s.returning && s.back ? 0.5 : 1) * (s.hops ? 0.75 ** s.hops : 1);
    const hit = power !== 1 ? { ...s.hit, dmg: s.hit.dmg * power } : s.hit;
    if (s.look === 'arrow' || s.look === 'greatarrow') hit.bowshot = Math.atan2(s.vy, s.vx);
    const landed = hitFoe(g, f, weak ? openJoint(g, f, hit) : part ? sideHit(g, f, hit, part) : hit, px, py);
    if (landed && f.hp > 0 && g.company?.rule?.shot && g.company.group.includes(f)) g.company.rule.shot(g, f, s);
    if (s.drill) s.hit.push = Math.min(420, (s.hit.push ?? 0) + 65);
    if (s.split) fracture(g, s, Math.atan2(s.vy, s.vx), f.id);
    if (s.chain > 0) {
      const n = g.nearest(s.x, s.y, 200, s.seen);
      if (n) {
        s.chain--;
        if (s.hops !== undefined) s.hops++;
        const v = Math.sqrt(s.vx*s.vx + s.vy*s.vy), a = Math.atan2(n.y - s.y, n.x - s.x);
        s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
        s.life = Math.max(s.life, s.t + 0.55);
        turned = true; break;
      }
    }
    if (s.pierce-- <= 0) { stopped = true; break; }
  }
  if (!turned && !stopped) { s.x = x; s.y = y; }
  if (wall && !turned && !stopped) stopped = hitWall(g, s, wall);
  return stopped || s.t >= s.life;
}
