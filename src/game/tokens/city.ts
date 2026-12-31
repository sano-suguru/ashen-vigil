import type { Game } from '../game';
import type { Foe } from '../types';
import { type Script, pose, dmgOf } from '../foes';
import { stir } from '../awaken';
import { arc, circle, line, foeStrike, inShape, stagger, handReach } from '../combat';
import { bearing, offset, gap } from '../calls/common';

// 灯の円錐の中に居続けると見つかる。一瞬横切っただけでは追ってこない。犬の影が先に入ればそちらを抱え込む。
export function* lullaby(g: Game, f: Foe): Script {
  const a = bearing(f,g.hero), dir = Math.cos(a)>0 ? 1 : -1;
  f.heading = a-1.23*dir;
  pose(f,'heave',0.82,0.75);
  stir(g,'cradle',f,17);
  const t = g.held(f,arc(f.x,f.y,f.heading,335,0.98),0.82,'ember');
  t.sign = 'lantern';
  t.stay = 2.22;
  t.reaches = handReach(g,f);
  yield 0.82;
  pose(f,'sweep',2.22,1.11);
  let seen = 0;
  for (let i=0;i<66;i++) {
    t.dir = f.heading = a+dir*(i*2.46/65-1.23);
    const dog = g.relics.keeps.dog;
    if (dog && !dog.stop && inShape(t,dog.x,dog.y,7) && t.reaches(dog.x,dog.y)) {
      dog.stop = true;
      stir(g,'snarl',dog,8,f,16);
      stagger(g,f,2.4); return;
    }
    const h = g.hero;
    if (h.ghost<=0 && inShape(t,h.x,h.y,0) && t.reaches(h.x,h.y)) seen++;
    else seen=0;
    t.watching = seen ? { x:h.x, y:h.y, ratio:seen/17 } : undefined;
    if (seen===3) stir(g,'lamp',h,20);
    if (seen===17) {
      t.active = () => false;
      const catchAt = g.tell(f,circle(h.x,h.y,48),0.66,false,false,'ember');
      pose(f,'attack',1.4,0.66);
      stir(g,'cradle',f,14,catchAt,2);
      yield 0.66;
      g.fx({ k:'blast',x:catchAt.x,y:catchAt.y,r:48,type:'fire' });
      foeStrike(g,f,catchAt,dmgOf(f)*1.24,'fire',{ burn:0.32 });
      yield 0.74;
      return;
    }
    yield 1/30;
  }
  pose(f,'guard',1.08);
  yield 1.08;
}

// 三点を彫ってから一筆で名を繋ぐ。まだ立っている石には字が残る。削られた墓石でも陰に入れる。
export function* signature(g: Game, f: Foe): Script {
  const a = f.heading = bearing(f,g.hero);
  const start = { x:f.x,y:f.y };
  const points = [start,offset(g.hero,a,78,-83),offset(g.hero,a,78,83)];
  // 結びの字は、彫り始めた手元からしか届かない。
  const s = g.tell(f,circle(start.x,start.y,346),2.31,false,false,'holy');
  s.sign = 'seal'; s.dir=a;
  s.reaches = (x,y) => !g.postOn(start.x,start.y,Math.atan2(y-start.y,x-start.x),Math.hypot(y-start.y,x-start.x),1)
    && g.zone.swings(start.x,start.y,x,y) && !g.relics.across(start.x,start.y,x,y);
  for (let i=0;i<3;i++) {
    const p = points[i], q=points[(i+1)%3];
    const dir = bearing(p,q);
    pose(f,'slam',0.77,0.46);
    for (let j=0;j<23;j++) {
      const beam = g.relics.prayers.beam;
      if (beam && inShape(line(beam.x,beam.y,beam.a,beam.r,14),start.x,start.y,36)) {
        g.fx({ k:'decree',art:'sentence',x:start.x,y:start.y,r:37 });
        stagger(g,f,2.65); return;
      }
      if (j===14) {
        stir(g,'chisel',p,2,q,2);
        g.fx({ k:'gouge',x:p.x,y:p.y,a:dir,r:gap(p,q) });
      }
      yield 0.77/23;
    }
  }
  g.fx({ k:'ring',x:s.x,y:s.y,r:s.r,type:'holy' });
  foeStrike(g,f,s,1.4*dmgOf(f),'holy',{ reaches:s.reaches,push:160,heavy:true });
  pose(f,'kneel',1.1);
  yield 1.1;
}
