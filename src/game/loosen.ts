// 露出した継ぎ目を正しい側から打つと荷が一度だけ外れる。地面の炎や従者が踏んでも外れない。
// 隣の敵には落ちた道具そのものが当たる。武器の追撃、回復、別の部位破壊へは繋がない。
import { bindFeet, circle, hitFoe, inShape, line, ring, stagger, type Shape } from './combat';
import type { Game } from './game';
import type { Foe, Hit, Shot } from './types';
import { foeHp } from './scale';
import { runOn } from './ground-path';
import { discEntry } from '../core/math';

export const COFFER_RADIUS = 68;
export const LOAD_CHANCE = 0.20;

export function canLoosen(f: Foe, hit: Hit, x: number, y: number): boolean {
  if (hit.joint !== f.id || f.loosed || !hit.impact || hit.hazard || hit.far ||
      !hit.basic && !hit.skill || !(hit.dmg > 0) || !(f.cds.expose > 0 || f.state === 'stagger')) return false;
  // 広い一撃が先端をかすめても胴の反対側からは外せない。バウンドは跳ね返った側で測る。
  const dx = x - f.x, dy = y - f.y, u = hit.impact.x - f.x, v = hit.impact.y - f.y;
  const dot = dx * u + dy * v;
  return dot > 0 && dot * dot >= 0.25 * (dx * dx + dy * dy) * (u * u + v * v);
}

function caught(g: Game, f: Foe, s: Shape, ground: boolean): Foe[] {
  return g.foesNear(s.x,s.y,s.r + s.w).filter(q => q !== f && q.hp > 0 && !q.hidden &&
    q.state !== 'sleep' && q.state !== 'rise' && q.immune <= 0 && q.rank !== 3 &&
    (!ground || q.z < 13) && inShape(s,q.x,q.y,q.r) && g.zone.sees(s.x,s.y,q.x,q.y));
}

export function shedLoad(g: Game, f: Foe, hit: Hit): void {
  // 倒れる一打や追撃を処理する前に確定しておく。
  f.loosed = true;
  const { x, y, heading: a } = f;
  const p = hit.impact!;
  g.fx({ k: 'unfasten', x:p.x, y:p.y, z:p.z, a, text:f.kind, id:f.id });
  // 踏みとどまっていても一度だけ中断する。すでに崩れていたら時間を延ばさない。
  if (f.state !== 'stagger' && f.hp > 0) stagger(g, f, f.cds.steady > 0 ? 0.55 : undefined);
  const k = foeHp(f.level);
  switch (f.kind) {
    case 'harrow': {
      // 柄の下に潜り、間合いの外側にいる雑兵だけを刈り取る。
      f.speed *= 0.55;
      const sweep = ring(x,y,106,41);
      g.fx({ k:'fallingBlade', x,y,a,r:sweep.r });
      for (const q of caught(g,f,sweep,true)) {
        hitFoe(g,q,{ type:'cut', dmg:38*k, poise:56, push:280, hazard:true }, x,y);
      }
      break;
    }
    case 'keel': {
      // 戻る網に巻き込む。船を通れる深みでも、陸の者を水中へ移さない。
      g.fx({ k:'netCastOff', x:p.x,y:p.y,a,r:112 });
      for (const q of caught(g,f,circle(p.x,p.y,112),true)) {
        if (q.giant || q.def.rooted) continue;
        hitFoe(g,q,{ type:'blunt', dmg:6*k, poise:26, push:-500, hazard:true },p.x,p.y);
        if (q.hp > 0) bindFeet(q,1.65);
      }
      break;
    }
    case 'kiln': {
      // 背を破ると、正面の拳の跡が冷えて最後の一息が一度だけ敵の列を抜く。
      for (const patch of g.patches) if (patch.team === 'foe' && patch.from === f.id && patch.kind === 'fire') {
        patch.life = patch.t; patch.tick = 1;
        g.fx({ k:'fizzle',x:patch.x,y:patch.y });
      }
      const length = runOn(g,x,y,a,210);
      if (length < 12) break;
      const air = line(x,y,a,length,25);
      g.fx({ k:'draught',x,y,a,r:length });
      for (const q of caught(g,f,air,false)) {
        hitFoe(g,q,{ type:'fire', dmg:33*k, poise:14, burn:k*4, hazard:true },x,y);
      }
      break;
    }
    case 'shrinebearer': {
      // 聖堂から落ちた小箱の周りだけが、撃ち下ろす矢の来ない場所になる。
      const site = g.zone.near(p.x,p.y,5,26);
      const q = g.zone.sees(x,y,site.x,site.y) ? site : f;
      g.patch('coffer',q.x,q.y,COFFER_RADIUS,6,{type:'holy',dmg:0},7);
      g.fx({ k:'cofferFall',x:q.x,y:q.y,a,r:COFFER_RADIUS });
      break;
    }
  }
}

/** 矢が輪を横切った所で落ちる。輪と矢の間に石壁があれば届かない。 */
export function interceptAtCoffer(g: Game, s: Shot, px: number, py: number): boolean {
  for (const p of g.patches) {
    if (p.kind !== 'coffer' || p.t >= p.life) continue;
    const dx = s.x - px, dy = s.y - py;
    const t = discEntry(px,py,dx,dy,s.r,p);
    if (t > 1) continue;
    const x = px + dx*t, y = py + dy*t;
    if (!g.zone.sees(p.x,p.y,x,y)) continue;
    g.fx({ k:'clang', art:'cutQuill',x,y,z:s.z,a:Math.atan2(s.vy,s.vx) });
    return true;
  }
  return false;
}
