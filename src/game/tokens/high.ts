import type { Game } from '../game';
import type { Foe, Tell } from '../types';
import { type Script, pose, dmgOf } from '../foes';
import { stir } from '../awaken';
import { circle, line, ring, arc, inShape, foeStrike, stagger, handReach } from '../combat';
import { bearing, offset, gap } from '../calls/common';

// 坑口の縁から底が抜ける。先に外へ離れるか、縁が落ちたら真ん中から踏み出す。
// 奈落の護符で中央を掘り返すと、足場の下に居る頭の手に届く。
export function* shaft(g: Game, f: Foe): Script {
  const a = f.heading = bearing(f,g.hero);
  const {x,y} = g.hero;
  const rim = g.tell(f,ring(x,y,162,60),1.16,false,false,'crack');
  const boards = g.tell(f,circle(x,y,60),1.93,false,false,'crack');
  boards.sign = 'plank'; boards.dir = a;
  stir(g,'chisel',f,21,rim,1);
  pose(f,'kneel',1.16);
  let clipped = false;
  for (let i=0;i<30;i++) {
    const p = g.relics.earth.pit;
    if (p && gap(p,boards)<p.r) {
      g.fx({ k:'pitfall',art:'pitfall',x:p.x,y:p.y,r:60 });
      stagger(g,f,2.58); return;
    }
    if (i===18) {
      pose(f,'slam',1.64,0.77);
      clipped = inShape(rim,g.hero.x,g.hero.y,g.hero.r-1);
      foeStrike(g,f,rim,0.96*dmgOf(f),'blunt',{ push:180 });
      for (let n=0;n<9;n++) {
        const q = offset(rim,a+n*Math.PI*2/9,98);
        stir(g,'gravel',q,6);
      }
    }
    if (i===24) stir(g,'panel',boards,3);
    yield i<18?1.16/18:0.77/12;
  }
  g.fx({ k:'pitfall',art:'pitfall',x,y,r:60 });
  foeStrike(g,f,boards,1.45*dmgOf(f),'blunt',{ heavy:true, slow:1.2, spare:clipped });
  yield 0.87;
}

// 籠を持ち上げる間は胸の正面を塞ぐ。骨髄が抜けると留め金が外れ、一羽しか放てない。
export function* cagebird(g: Game, f: Foe): Script {
  const a = f.heading = bearing(f,g.hero);
  pose(f,'upbeat',1.43,1.21);
  const bars = g.held(f,arc(f.x,f.y,a,114,2.98),1.21,'bone');
  bars.sign = 'cage';
  bars.reaches = handReach(g,f);
  stir(g,'bone',f,39);
  f.guard = 0.42;
  const initial = g.relics.iron.splints.length;
  const paths = [0,-0.39,0.39].map((turn,i) => {
    const t = g.held(f,line(f.x,f.y,a+turn,410,14),1.21+0.26*i,'bone');
    t.active = () => !i || !loose;
    return t;
  });
  let loose = initial>0;
  yield 1.21;
  f.guard = 0;
  loose ||= g.relics.iron.splints.length > 0 || f.cds.hollow > 0;
  pose(f,'downbeat',1.65,0.52);
  g.fx({ k:'bonerise',x:f.x,y:f.y,a,r:bars.r });
  foeStrike(g,f,bars,0.85*dmgOf(f),'pierce',{ push:150,reaches:bars.reaches });
  for (const [i,t] of paths.entries()) {
    if (i && loose) break;
    stir(g,'bone',f,28);
    g.foeShot(f,t.dir,347,0.88*dmgOf(f),'pierce','ribwing',{ r:8 });
    yield 0.26;
  }
  if (loose) { stagger(g,f,1.85); return; }
  yield 0.87;
}

// 星は最初に撃った貫き矢を追う。何も撃たなければ三度、今立っている所に残る。
// 正面へ撃つか、隅へ撃って落下点を捨てるか。最後まで向きを変えない。
export function* quiver(g: Game, f: Foe): Script {
  f.heading = bearing(f,g.hero);
  pose(f,'rise',1.76,1.6);
  stir(g,'glass',f,40);
  let ray: { x:number; y:number; dir:number } | undefined;
  const tips: Tell[] = [];
  const h = g.hero;
  const mark = g.tell(f,circle(h.x,h.y,19),0.75,false,true);
  mark.sign = 'feather';
  for (let i=0;i<45;i++) {
    const s = g.shots.find(s => s.team === 'hero' && s.hit.skill==='longshot' && !s.back);
    if (s) {
      ray = { x:s.x, y:s.y, dir:Math.atan2(s.vy,s.vx) };
      break;
    }
    mark.x=h.x; mark.y=h.y; mark.dir=h.aim;
    yield 1/60;
  }
  mark.active = () => false;
  for (let i=0;i<3;i++) {
    const p = ray ? offset(ray,ray.dir,89+89*i) : { x:h.x,y:h.y };
    const t = g.tell(f,circle(p.x,p.y,46),1.32-i*0.32,false,false,'star');
    t.sign = 'feather'; t.dir = ray?.dir ?? f.heading;
    tips.push(t);
    stir(g,'glass',p,27);
    yield 0.32;
  }
  pose(f,'slam',1.27,0.36);
  yield 0.36;
  const at = tips.find(t => inShape(t,h.x,h.y,h.r-1));
  for (const t of tips) {
    g.fx({ k:'beam',art:'zenith',x:t.x,y:t.y,r:t.r,type:'holy' });
    foeStrike(g,f,t,1.25*dmgOf(f),'holy',{ spare:t!==at,heavy:true });
  }
  if (ray && tips.some(t => inShape(t,f.x,f.y,f.r))) { stagger(g,f,2.4); return; }
  yield 0.91;
}
