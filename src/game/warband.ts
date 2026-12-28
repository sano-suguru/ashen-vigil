// 従者への命令と、従者を失った時の装身具。
import type { Game } from './game';
import type { Ally, Foe } from './types';
import { freeFraction } from './ground-path';
import { hypot } from '../core/math';

/** 照準線上の、矢先に近い相手を優先する。手前の壁の裏や真横の敵で号令を潰さない。 */
function orderedTarget(g: Game, dir: number): Foe | undefined {
  const h = g.hero, dx = Math.cos(dir), dy = Math.sin(dir);
  const aim = (g.lastIntent.ax-h.x)*dx + (g.lastIntent.ay-h.y)*dy;
  const reach = aim > 0 ? Math.min(244,aim) : 110;
  let target: Foe | undefined, best = Infinity;
  for (const f of g.foesNear(h.x,h.y,244)) {
    if (f.hidden || f.hp <= 0 || f.state === 'dead' || f.state === 'rise' || f.immune > 0) continue;
    const u = f.x-h.x, v = f.y-h.y;
    const ahead = u*dx+v*dy, side = Math.max(0,Math.abs(u*dy-v*dx)-f.r);
    if (ahead <= 0 || side > ahead*0.56 || !g.zone.sees(h.x,h.y,f.x,f.y)) continue;
    const score = Math.abs(ahead-reach) + 3*side;
    if (score < best || score === best && (!target || f.id < target.id)) {
      target = f; best = score;
    }
  }
  return target;
}

/** 先に鎌の届く輪を埋め、混み合う時は内側へ。通路の壁や前の兵に重なるなら元の場所に残す。 */
function flank(g: Game, f: Foe, a: Ally, angle: number, placed: Ally[]): boolean {
  for (let d=f.r+a.reach-2; d>=f.r+a.r; d-=14) {
    const n = 4 * Math.floor(Math.PI*d/28);
    for (let i=0; i<n; i++) {
      // 先頭の二人が両脇を挟む。その後で正面と背後に回る。
      const front = i%2 === 0 ? 0 : Math.PI;
      const theta = angle + front + (i%4>=2 ? Math.PI/2 : 0) + Math.floor(i/4)*2*Math.PI/n;
      const u = Math.cos(theta)*d, v = Math.sin(theta)*d, x = f.x+u, y = f.y+v;
      if (!g.zone.passes(x,y,5) || !g.zone.sees(g.hero.x,g.hero.y,x,y)) continue;
      if (freeFraction(g,f.x,f.y,u,v) < 1 || placed.some(q => hypot(q.x-x,q.y-y)<13)) continue;
      a.x = x; a.y = y; a.heading = theta+Math.PI;
      return true;
    }
  }
  return false;
}

export function muster(g: Game, dir: number): void {
  if (!g.flag('v.drummer') || !g.allies.length) return;
  const f = orderedTarget(g,dir);
  if (!f) return;
  const angle = Math.atan2(f.y-g.hero.y, f.x-g.hero.x) - Math.PI/2;
  const placed: Ally[] = [];
  for (const a of g.allies) {
    if (a.kind !== 'thrall' && a.kind !== 'shade' || a.hp <= 0 || a.t >= a.life) continue;
    if (!flank(g,f,a,angle,placed)) continue;
    placed.push(a);
    delete a.windup;
    a.cd = 0; a.pose = 'idle'; a.moving = false; a.order = f;
  }
  if (!placed.length) return;
  g.focus = f.id; g.focusT = 3;
  g.fx({ k:'rally', art:'pennant', x:f.x, y:f.y, a:dir, r:Math.min(63, f.r+26) });
}
