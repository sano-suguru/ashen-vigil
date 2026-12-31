import type { Game } from '../game';
import type { Foe } from '../types';
import { type Script, pose, dmgOf } from '../foes';
import { stir } from '../awaken';
import { circle, inShape, line, foeStrike, stagger } from '../combat';
import { bearing, offset, gap } from '../calls/common';

// 目の前と背中の結び目。片端を落とせば輪は閉じない。両端を一刀で払うと勢い余って転ぶ。
export function* measure(g: Game, f: Foe): Script {
  const h = { x:g.hero.x, y:g.hero.y }, a = f.heading = bearing(f,h);
  pose(f, 'grab', 1.25, 1.05);
  const cords = [-1,1].map((side, i) => {
    const p = offset(h,a,36*side), dir = a + Math.PI/2 + i*Math.PI;
    const l = g.tell(f,line(p.x,p.y,dir,155,15),1.2,false,false,'rope');
    l.sign = 'knot';
    const q = { l, cut:false };
    l.active = () => !q.cut;
    stir(g,'rope',f,23,p,8);
    return q;
  });
  f.unravel = (s) => {
    for (const q of cords) if (!q.cut && inShape(s,q.l.x,q.l.y,11) && g.zone.swings(s.x,s.y,q.l.x,q.l.y)) {
      q.cut = true;
      g.fx({ k:'snap', x:q.l.x, y:q.l.y, a:q.l.dir });
      stir(g,'rope',q.l,8);
    }
  };
  const loop = g.tell(f,circle(h.x,h.y,62),1.78,false,false,'noose');
  loop.active = () => cords.every(q => !q.cut);
  yield 1.2;
  delete f.unravel;
  if (cords.every(q => q.cut)) { stagger(g,f,2.1); return; }
  pose(f,'sweep',1.24,0.58);
  for (const { l,cut } of cords) if (!cut) {
    g.fx({ k:'rope', x:l.x, y:l.y, a:l.dir, r:l.r });
    foeStrike(g,f,l,0.7*dmgOf(f),'blunt',{ root:0.24, incoming:l.dir+Math.PI });
  }
  yield 0.58;
  if (loop.active()) {
    stir(g,'rope',h,0,f,30);
    foeStrike(g,f,loop,dmgOf(f),'blunt',{ root:0.6 });
  }
  yield 0.66;
}

// 三本の閂が同時に前へ。斜めに避けると隣の鉄にかかる。落城の石壁を一枚でも当てれば握り手に返る。
export function* bolt(g: Game, f: Foe): Script {
  const a = f.heading = bearing(f,g.hero);
  const reverse = Math.sin(a) < 0 ? 1 : -1;
  const bars = [-96,0,65].map((side,i) => {
    const p = offset(f,a,0,side*reverse);
    const t = g.tell(f,line(p.x,p.y,a,[365,440,290][i],19),1.38,false,false,'chain');
    t.sign = 'bar';
    t.reaches = (x,y) => g.zone.swings(t.x,t.y,x,y) && !g.relics.across(t.x,t.y,x,y);
    return t;
  });
  pose(f,'lock',2.1,1.38);
  for (const bar of bars) {
    stir(g,'shackle',bar,15);
    yield 0.2;
  }
  yield 0.78;
  let broken = false;
  for (const bar of bars) {
    const b = g.postOn(bar.x,bar.y,a,bar.r,2);
    const end = offset(bar,a,b ? b.d : bar.r);
    const wall = g.relics.across(bar.x,bar.y,end.x,end.y);
    const tip = wall || end;
    g.fx({ k:'chain',x:bar.x,y:bar.y,a,r:gap(bar,tip) });
    stir(g,wall ? 'stone' : 'iron',tip,9);
    broken ||= !!wall;
    foeStrike(g,f,bar,1.15*dmgOf(f),'blunt',{ push:280, heavy:true, incoming:a+Math.PI, reaches:bar.reaches });
  }
  if (broken) { stagger(g,f,2.4); return; }
  yield 0.72;
}

// 一本ごとの値札は地面の刃そのものに付く。「旋回斬り」で先に拾える。中断後も刃は通常の寿命まで使える。
export function* pledge(g: Game, f: Foe): Script {
  const a = f.heading = bearing(f,g.hero);
  const blades = [];
  pose(f,'guard',1.1);
  for (const side of [0,-1,1]) {
    const p = offset(f,a,-35,side*88);
    const blade = { ...p, dir:bearing(p,g.hero), life:12 };
    if (g.relics.swords.length === 7) g.relics.swords.shift();
    g.relics.swords.push(blade);
    blades.push(blade);
    stir(g,'coin',p,19);
    yield 0.24;
  }
  const stakes = blades.map(b => {
    const l = g.tell(f,line(b.x,b.y,bearing(b,g.hero),Math.min(530,gap(b,g.hero)+80),13),1.16,false,false,'shadow');
    l.active = () => g.relics.swords.includes(b);
    l.reaches = (x,y) => !g.relics.across(l.x,l.y,x,y);
    l.cast = 'lain'; l.sign = 'price';
    return { b,l };
  });
  pose(f,'chop',1.94,1.16);
  yield 1.16;
  let count = 0, on = false;
  for (const { b,l } of stakes) {
    const i = g.relics.swords.indexOf(b);
    if (i < 0) continue;
    g.relics.swords.splice(i,1);
    count++;
    g.fx({ k:'swords',x:l.x,y:l.y,a:l.dir,r:l.r,type:'cut' });
    foeStrike(g,f,l,1.2*dmgOf(f),'cut',{ spare:on, reaches:l.reaches, incoming:l.dir+Math.PI });
    on ||= inShape(l,g.hero.x,g.hero.y,g.hero.r-1) && !!l.reaches?.(g.hero.x,g.hero.y);
  }
  if (!count) { stagger(g,f,2.2); return; }
  yield 0.78;
}

// 川を渡った最後の荷車。中心の狭い轍は安全。左右の車輪は橋を端から進み、一方ずつ障害物に当たって砕ける。
export function* wheel(g: Game, f: Foe): Script {
  const a = f.heading = bearing(f,g.hero);
  const side = Math.cos(a) > 0 ? -1 : 1;
  const road = offset(g.hero,a,-238,48*side);
  const tyres = [-1,1].map(k => {
    const p = offset(road,a,0,k*48);
    const t = g.tell(f,line(p.x,p.y,a,476,18),1.05,false,false,'track');
    t.sign = 'wheel';
    const q = { t, broken:false };
    t.active = () => !q.broken;
    t.stay = 1.6;
    return q;
  });
  stir(g,'hoof',road,16);
  pose(f,'heave',2.72,1.05);
  yield 1.05;
  let hit = false;
  for (let i=0; i<48; i++) {
    for (const tyre of tyres) if (!tyre.broken) {
      const t = tyre.t, p = offset(t,a,10);
      const post = g.postOn(t.x,t.y,a,10,13);
      if (post || g.relics.across(t.x,t.y,p.x,p.y,13)) {
        tyre.broken = true;
        stir(g,'panel',t,14);
        if (post) g.smash(circle(post.p.x,post.p.y,1));
        continue;
      }
      t.x=p.x; t.y=p.y; t.r=Math.max(0,t.r-10);
      const roll = circle(p.x,p.y,t.w);
      foeStrike(g,f,roll,1.28*dmgOf(f),'blunt',{ push:230,heavy:true,spare:hit,incoming:a+Math.PI });
      hit ||= inShape(roll,g.hero.x,g.hero.y,g.hero.r-1);
      if (i%11 === 2) stir(g,'gravel',p,1);
    }
    if (tyres.every(q => q.broken)) break;
    yield 1/30;
  }
  pose(f,'guard',0.61);
  yield 0.61;
}
