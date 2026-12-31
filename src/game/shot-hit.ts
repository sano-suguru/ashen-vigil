// 一刻みで矢が横切る体を、触れた順に扱う。最後の一点だけでは細い矢が小さな敵を
// 飛び越す上に、分裂やチェインがどの敵から始まるかを敵の登録順が決めてしまう。
import { discEntry } from '../core/math';
import type { Game } from './game';
import type { Foe, Shot } from './types';
import { FOES } from './foes';
import { sideHit, type Vertebra } from './eel';
import { GIANTS, joint, jointFaces, openJoint } from './giants';
import { hitFoe, otherSide } from './combat';
import { afterBank, countDefense } from './kindling';
import { fracture, hitWall, wallAhead } from './ballistics';

interface Disc { x: number; y: number; r: number }
interface Touch { t: number; foe: Foe; weak: boolean; part?: Vertebra }

function touches(g: Game, s: Shot, x: number, y: number, dx: number, dy: number): Touch[] {
  const out: Touch[] = [];
  const cover = (target: Disc, t: number) => {
    const ax = x + dx*t, ay = y + dy*t;
    return wallAhead(g, s, ax, ay, target.x - ax, target.y - ay);
  };
  const half = Math.sqrt(dx*dx + dy*dy) / 2;
  for (const f of g.inReach(x + dx/2, y + dy/2, s.r + half + 30)) {
    if (f.state === 'dead' || f.hidden || s.seen.has(f.id)) continue;
    if (s.swoop !== undefined && f.id !== s.swoop) continue;
    if (s.hit.cross && otherSide(s.hit.cross, f.id)) continue;
    if (s.hit.ground && f.z > 12 || s.hit.solid && FOES[f.kind].sound === 'ghost') continue;
    const giant = GIANTS[f.kind];
    if (s.quarry && s.quarry !== f.id && s.z > f.z + (giant?.height ?? (16 + f.r))) continue;
    let t = discEntry(x, y, dx, dy, s.r, f), weak = false, part: Vertebra | undefined;
    if (t <= 1 && cover(f, t)) t = Infinity;
    if (giant) {
      const p = joint(f), at = discEntry(x, y, dx, dy, s.r, p);
      // 胴を先に打ったらそこで止める。遠くから射線を見積もる時も、短い一歩を進める時も、
      // 向こう側かどうかを矢先が触れる一点から決め、矢速や更新の端数に左右されないようにする。
      if (at <= 1 && at <= t && jointFaces(f, p, x + dx * at, y + dy * at) && !cover(p, at)) {
        weak = true;
        t = at;
      }
    }
    if (f.spine) for (const q of f.spine) {
      const at = discEntry(x, y, dx, dy, s.r, q);
      if (at < t && !cover(q, at)) { t = at; part = q; }
    }
    if (t <= 1) out.push({ t, foe: f, weak, part });
  }
  if (out.length > 1) out.sort((a, b) => a.t - b.t || a.foe.id - b.foe.id);
  return out;
}

/** 何もない所へ広げた矢には近くの敵、狙って放った一本にはその射線上の敵。
 * 初めの一度だけ射線を調べ、命中か反射で解く。障害物や新たに割り込んだ敵は抜けない。 */
export function guideShot(g: Game, s: Shot, dt: number): Foe | null {
  const h = s.hit;
  if (s.t <= dt && !s.back && (h.basic || h.skill === 'volley' || h.skill === 'longshot')) {
    const dx = s.vx*s.life, dy = s.vy*s.life;
    const p = wallAhead(g,s,s.x,s.y,dx,dy);
    const first = touches(g,s,s.x,s.y,p ? p.x-s.x : dx,p ? p.y-s.y : dy)[0];
    if (first) s.guided = { id: first.foe.id, part: !!(first.weak || first.part) };
  }
  // 追尾も同じ割り振りを使い、撃てない相手を中心に旋回し続けない。
  if (s.guided) {
    const target = g.foeById(s.guided.id);
    if (target && target.hp > 0 && !target.hidden && target.state !== 'dead' && !s.seen.size && !s.back &&
        (!h.cross || !otherSide(h.cross, target.id))) {
      const x = target.x-s.x, y = target.y-s.y, r = 170+target.r;
      return s.guided.part || x*x+y*y > r*r ? null : target;
    }
    delete s.guided;
  }
  // 杖の素の誘導などには壁を狙う操作を課さない。
  if (s.seekAt === undefined) return g.nearest(s.x, s.y, 170, s.seen, h.cross);
  if (s.t < s.seekAt) return null;
  // 発射・貫通・反射の先、左右45度。後ろの群れへ自動で折り返さない。
  let best: Foe | null = null, distance = 170;
  const forward = Math.SQRT1_2 * Math.hypot(s.vx,s.vy);
  for (const f of g.foesNear(s.x,s.y,170)) {
    if (f.state === 'dead' || f.hidden || s.seen.has(f.id) || h.cross && otherSide(h.cross,f.id)) continue;
    const dx = f.x-s.x, dy = f.y-s.y, r = Math.hypot(dx,dy);
    if (r-f.r >= distance || s.vx*dx+s.vy*dy < forward*r) continue;
    distance = r-f.r; best = f;
  }
  return best;
}

// 折り返す瞬間に矢先が触れている体は、まだ一度の接触の途中。
// 貫いた相手には帰りも当たる。止めた相手の表面で丸め誤差による二発目を作らない。
export function turnShot(g:Game, s:Shot):void {
  delete s.bankPost;
  delete s.rise;
  s.back=true; s.drilled=false; s.home=s.chain=0; s.life=s.t+1.2; s.pierce=99; s.ret=false;
  const touching = (q:Disc) => (s.x-q.x)**2+(s.y-q.y)**2 <= (s.r+q.r+1e-6)**2;
  for (const id of s.seen) {
    const f=g.foeById(id);
    if (f && (touching(f) || f.spine?.some(touching) || GIANTS[f.kind] && touching(joint(f)))) continue;
    s.seen.delete(id);
  }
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
    const power = (s.volley?.has(f.id) ? 0.7 : 1) * (s.returning && s.back ? 0.5 : 1) * (s.hops ? 0.75 ** s.hops : 1);
    const hit = power !== 1 ? { ...s.hit, dmg: s.hit.dmg * power } : s.hit;
    if (s.look === 'arrow' || s.look === 'greatarrow') hit.bowshot = Math.atan2(s.vy, s.vx);
    // 飛来した側も弾の先端が触れた一点から取る。前の刻みの長さで金具が外れたり外れなかったりしない。
    const landed = weak ? hitFoe(g, f, openJoint(g, f, hit), s.x, s.y) :
      hitFoe(g, f, part ? sideHit(g, f, hit, part) : hit, px, py);
    if (landed) s.volley?.add(f.id);
    if (landed && g.horde && f.horde && !s.hit.facility) {
      if (s.bankPost) afterBank(g, s.bankPost, s.x, s.y, s.banks === undefined);
      if (s.drilled) countDefense(g, 'through');
      if (s.banks !== undefined && s.bankPost !== undefined) countDefense(g, 'turned');
    }
    if (landed && f.hp > 0 && g.company?.rule?.shot && g.company.group.includes(f)) g.company.rule.shot(g, f, s);
    if (s.drill) s.hit.push = Math.min(420, (s.hit.push ?? 0) + 65);
    if (s.split) fracture(g, s, Math.atan2(s.vy, s.vx), f.id);
    if (s.chain > 0) {
      const n = g.nearest(s.x, s.y, 200, s.seen, s.hit.cross);
      if (n) {
        delete s.rise;
        s.chain--; s.drilled = false;
        delete s.bankPost;
        if (s.hops !== undefined) s.hops++;
        const v = Math.sqrt(s.vx*s.vx + s.vy*s.vy), a = Math.atan2(n.y - s.y, n.x - s.x);
        s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v;
        s.life = Math.max(s.life, s.t + 0.55);
        turned = true; break;
      }
    }
    if (s.pierce-- <= 0) { stopped = true; break; }
    if (landed && s.drill && !s.back && f.horde && g.horde) s.drilled = true;
  }
  if (!turned && !stopped) { s.x = x; s.y = y; }
  if (wall && !turned && !stopped) stopped = hitWall(g, s, wall);
  return stopped || s.t >= s.life;
}
