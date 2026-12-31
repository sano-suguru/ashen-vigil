// 従者への命令と、従者を失った時の装身具。
import type { Game } from './game';
import type { Ally, Foe } from './types';
import { bindFeet, circle, strike } from './combat';
import { rankAndFile } from './weapon-tech';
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

const patient = (a: Ally) => a.kind !== 'decoy' && a.hp > 0 && a.hp <= a.max-1 && a.t < a.life;

export function canShare(g: Game): boolean {
  return !!g.flag('v.exchange') && g.allies.some(patient);
}

/** 少ししか傷を負っていない者を先に満たして分け直す。使わなかった分は飲み手に戻す。 */
export function shareDose(g: Game, dose: number): number {
  if (!g.flag('v.exchange')) return dose;
  const friends = g.allies.filter(patient).sort((a,b) => (a.max-a.hp)-(b.max-b.hp));
  let left = dose/2;
  for (const [i,a] of friends.entries()) {
    const amount = Math.min(a.max-a.hp,left/(friends.length-i));
    left -= amount;
    a.hp = Math.min(a.max,a.hp+amount);
    g.fx({ k:'heal', x:a.x, y:a.y, n:amount });
  }
  return dose/2 + left;
}

/** 同じ足場で倒れた者の火はひとつ。近い順に拾えるよう通り道に残し、満タンなら消さない。 */
export function lastLight(g: Game, a: Ally): void {
  if (!g.flag('v.exchange') || g.hero.dead > 0) return;
  const list = g.wisps;
  const i = list.findIndex(p => hypot(p.x-a.x,p.y-a.y)<30 && freeFraction(g,a.x,a.y,p.x-a.x,p.y-a.y,true) === 1);
  if (i >= 0) list.splice(i,1);
  if (list.length >= 3) list.shift();
  list.push({ x:a.x, y:a.y, t:5 });
  if (i < 0) g.fx({ k:'breath', art:'soulGlass', x:a.x, y:a.y, r:19 });
}

export function gather(g: Game, dt: number): void {
  const h = g.hero, list = g.wisps;
  if (!g.flag('v.exchange')) { list.length = 0; return; }
  let closest = -1, best = 25;
  for (let i=list.length-1; i>=0; i--) {
    if ((list[i].t-=dt)<=0) list.splice(i,1);
  }
  if (h.spirit >= g.stats.spirit || h.cds['v.exchange'] > 0) return;
  for (const [i,p] of list.entries()) {
    const dx = p.x-h.x, dy = p.y-h.y, d = hypot(dx,dy);
    if (d >= best || freeFraction(g,h.x,h.y,dx,dy,true)<1) continue;
    closest = i; best = d;
  }
  if (closest<0) return;
  list.splice(closest,1);
  h.cds['v.exchange'] = 0.53;
  g.gainSpirit(24);
  g.fx({ k:'breath', art:'inhale', x:h.x, y:h.y });
}

/** 足枷は矢をたどって射手にも届く。倒れた足場へ引き込む鎖は地面を這い、柵を越えない。 */
export function mourn(g: Game, a: Ally): void {
  const f = g.foeById(a.killer);
  if (f && f.hp>0 && f.state!=='dead' && f.state!=='rise' && !f.hidden && f.immune<=0 &&
      f.rank<3 && g.zone.sees(a.x,a.y,f.x,f.y)) {
    const before = f.root;
    bindFeet(f,rankAndFile(f) ? 2 : 0.7);
    if (f.root>before) f.cds.fetter = f.root;
  }
  const { x, y } = a;
  const foes = strike(g,circle(x,y,110),{ type:'taint', dmg:g.stats.wpn*1.15, push:-260, poise:24, far:true },
    { alongGround:true, allow:q => q.state!=='rise' && q.immune<=0 });
  g.fx({ k:'mourn', art:'ironKnot', x, y, r:24 });
  const reach = (q: Foe) => hypot(q.x-x,q.y-y);
  // 鎖の先が密集したときも、敵の足と予兆を隠さない。
  for (const q of foes.filter(q => q.hp>0 && reach(q)>15).sort((u,v)=>reach(v)-reach(u)).slice(0,4)) {
    g.fx({ k:'tug', art:'mourningLink', x,y, z:1, a:Math.atan2(q.y-y,q.x-x), r:reach(q), n:7 });
  }
}
