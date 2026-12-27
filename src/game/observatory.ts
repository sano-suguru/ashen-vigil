// 星読み。地に置く星図と、実際に星が通る所を同じ式で決める。
import type { Game } from './game';
import type { Foe, Transit } from './types';
import { HIGHHOLD as H } from '../world/land/highhold';
import { circle, line, inShape, foeStrike } from './combat';
import { dmgOf, face, pose, type Script } from './foes';

export function starAt(t: Transit, beat: number): { x: number; y: number } {
  const a = (beat - 0.25) * 2 * Math.PI, c = Math.cos(t.axis), s = Math.sin(t.axis);
  const x = 148 * Math.sin(a), y = 81 * Math.sin(2 * a);
  return { x: t.cx + x * c - y * s, y: t.cy + x * s + y * c };
}

/** 主人公のいた所を二度横切る。一つの星を弾幕のように何度も当てない。
 * 一度受けるかすり抜けると次の輪まで消え、交点の手前で灯り直す。 */
export function* transit(g: Game, f: Foe, late: boolean): Script {
  const h = g.hero, wind = late ? 1.46 : 0.9, steps = f.phase ? 140 : 172;
  const track: Transit = {
    cx: h.x, cy: h.y, axis: face(g,f) + g.rng.range(-0.72,0.72),
    tick: -1, steps, next: 0,
  };
  const origin = starAt(track,0);
  pose(f,'chart',wind + steps / 60,wind);
  const t = g.tell(f,circle(origin.x,origin.y,22),wind,false,false,'star');
  t.transit = track;
  t.stay = steps / 60;
  g.fx({ k: 'unroll', x: f.x, y: f.y });
  yield wind;
  for (let i = 0; i < steps; i++) {
    const p = starAt(track,i / steps);
    if (i === Math.max(steps/2,track.next) || !i) {
      g.fx({ k: 'meridian', x: p.x, y: p.y });
    }
    track.tick = i;
    t.x = p.x; t.y = p.y;
    if (i >= track.next) {
      const after = starAt(track,(i+1) / steps);
      const passes = h.ghost > 0 && inShape(t,h.x,h.y,h.r-1);
      const hit = foeStrike(g,f,t,dmgOf(f)*1.19,'holy',{
        push: 96, incoming: Math.atan2(p.y-after.y,p.x-after.x),
      });
      if (hit || passes) {
        track.next = i < steps/2 ? Math.max(steps/2,i+34) : steps;
        g.fx({ k: 'star', x:p.x, y:p.y, type:'holy', r:21 });
      }
    }
    yield 1/60;
  }
  track.tick = steps;
  yield 0.65;
}

const GLIDE = Array.from({length:35},(_,i) => (1-Math.cos(Math.PI*i/34))/2);

// 目盛りを打つ時にも実際の浮き沈みと同じ刻みを使う。普段歩く足元は半径7。
// すでに肩が柱に触れている場合だけ、最初のひと足で柱から離れることを許す。
function clear(g: Game, f: Pick<Foe,'x'|'y'|'r'>, dx: number, dy: number, shoulder: boolean): boolean {
  for (let i=1; i<=3; i++) {
    const x = f.x+dx*i/3, y = f.y+dy*i/3;
    if (!g.zone.fits(x,y,7) || shoulder && !g.zone.fits(x,y,f.r)) return false;
  }
  return true;
}

// 頂に続く廊下や壁の向こうへ飛ばさない。残った鏡の近くを好む分、
// どの鏡を背にして光を迎え撃つか、近づく方向で誘導できる。
function lane(g: Game, f: Foe): { dir:number; len:number } {
  const h = g.hero, back = face(g,f) + Math.PI;
  const shoulder = g.zone.fits(f.x,f.y,f.r);
  const glass = g.zone.posts.filter(p => p.kind === 'highhold' && p.variant === H.LENS);
  let dir = back, len = 0, best = -Infinity;
  for (let i = 0; i < 16; i++) {
    const a = back + Math.ceil(i/2) * (i%2 ? 1 : -1) * Math.PI/8;
    for (let d = 174; d >= 30; d -= 12) {
      const x = f.x + Math.cos(a)*d, y = f.y + Math.sin(a)*d;
      if (!g.zone.fits(x,y,f.r)) continue;
      const range = Math.hypot(h.x-x,h.y-y);
      const home = Math.hypot(x-f.homeX,y-f.homeY);
      let mirror = 0;
      for (const p of glass) {
        const gap = Math.hypot(x-p.x,y-p.y);
        mirror = Math.max(mirror,64 - Math.abs(gap-83));
      }
      const score = d*0.61 - Math.abs(range-192)*0.48 + mirror - Math.max(0,home-214) - i*1.4;
      if (score <= best) continue;
      const walker = {x:f.x,y:f.y,r:f.r};
      let ok = true;
      for (let j=1; j<GLIDE.length; j++) {
        const step = d*(GLIDE[j]-GLIDE[j-1]), dx = Math.cos(a)*step, dy = Math.sin(a)*step;
        if (!clear(g,walker,dx,dy,shoulder || d*GLIDE[j-1] >= 9)) { ok = false; break; }
        walker.x += dx; walker.y += dy;
      }
      if (ok) { best = score; dir = a; len = d; }
    }
  }
  return {dir,len};
}

/** 後退中も攻撃を受ける。残った光の糸が張り詰める前に隣へ回れば、追いついても安全。 */
export function* retreat(g: Game, f: Foe): Script {
  const {dir,len} = lane(g,f);
  if (len < 24) { pose(f,'guard',0.6); yield 0.6; return; }
  const wind = 1.13, s = line(f.x,f.y,dir,len,16);
  pose(f,'reel',wind + 0.63,wind);
  g.tell(f,s,wind,false,false,'star').cord = true;
  g.fx({ k:'sidereal', x:f.x, y:f.y });
  yield 0.19;
  const shoulder = g.zone.fits(f.x,f.y,f.r);
  for (let i=1; i<GLIDE.length; i++) {
    const step = len*(GLIDE[i]-GLIDE[i-1]), dx = Math.cos(dir)*step, dy = Math.sin(dir)*step;
    if (clear(g,f,dx,dy,shoulder || len*GLIDE[i-1] >= 9)) { f.x += dx; f.y += dy; }
    face(g,f);
    yield 1/60;
  }
  yield wind - 0.19 - 34/60;
  foeStrike(g,f,s,dmgOf(f)*1.08,'holy',{push:138,incoming:dir});
  g.fx({ k:'starline',x:s.x,y:s.y,a:s.dir,r:s.r,type:'holy' });
  yield 0.81;
}
