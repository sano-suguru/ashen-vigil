import type { Game } from '../game';
import type { Foe } from '../types';
import { type Script, pose, dmgOf } from '../foes';
import { stir } from '../awaken';
import { circle, line, ring, inShape, foeStrike, stagger } from '../combat';
import { bearing, offset, gap } from '../calls/common';
import { holds, fell, douse, kindle } from '../holds';

// 水面に休符を残す。息を継ぐ時の一歩を待ってから、同じ波が二度岸へ返る。
export function* rest(g: Game, f: Foe): Script {
  f.heading = bearing(f,g.hero);
  pose(f,'horn',2.74,1.91);
  stir(g,'breath',f,24);
  yield 0.51;
  const {x,y} = g.hero;
  const room = g.tell(f,circle(x,y,30),1.4,false,true);
  room.sign = 'rest';
  const wave = ring(x,y,235,41);
  const beat = g.tell(f,wave,0.88,false,false,'water');
  beat.stay = 0.52;
  let heard = false;
  for (let i=0; i<=35; i++) {
    const q = g.relics.iron.tongue;
    if (q && q.t>=0 && gap(q,room)<=115) {
      stir(g,'chime',q,9,f,21);
      stagger(g,f,2.5); return;
    }
    if (i === 0 || i === 11) stir(g,'chime',room,3);
    if (i === 22 || i === 35) {
      g.fx({ k:'ring',x,y,r:235,type:'holy' });
      foeStrike(g,f,wave,dmgOf(f)*1.08,'holy',{ spare:heard, push:116 });
      heard ||= inShape(wave,g.hero.x,g.hero.y,g.hero.r-1);
    }
    if (i < 35) yield 0.04;
  }
  yield 0.83;
}

// 銅貨を口に投げ込む。二枚目まで同じ所、三枚目はかわした先に。普通の敵弾と同じく盾でも煙でも受けられる。
export function* fare(g: Game, f: Foe): Script {
  let a = f.heading = bearing(f,g.hero);
  for (let i=0; i<3; i++) {
    if (i === 2) a = f.heading = bearing(f,g.hero);
    const wind = [0.84,0.28,0.67][i];
    const t = g.held(f,line(f.x,f.y,a,420,7),wind,'water');
    t.sign = 'fare';
    t.brew = { look:'obol',type:'blunt',r:f.r,big:false };
    stir(g,'coin',f,24);
    pose(f,i===2?'heave':'attack',wind+0.15,wind);
    yield wind;
    g.foeShot(f,a,i===2?364:286,(i===2?0.98:0.7)*dmgOf(f),'blunt','obol',{ r:7, push:i===2?235:126 });
    yield 0.12;
  }
  pose(f,'guard',0.75);
  yield 0.75;
}

// 母が結ぶのはまだ孵っていない卵だけ。糸が掛かった間に限って主人公の刃や矢が殻を割る。
export function* nest(g: Game, f: Foe): Script {
  f.heading = bearing(f,g.hero);
  const eggs = holds(g,'clutch').sort((p,q) => gap(p,g.hero)-gap(q,g.hero)).slice(0,4);
  pose(f,'rear',2.23,1.65);
  stir(g,'vermin',f,27);
  if (!eggs.length) {
    // 先に一腹を片づけた。口元の糸が自分に絡む。
    yield 0.6;
    g.fx({ k:'snap',x:f.x,y:f.y });
    stagger(g,f,2); return;
  }
  const strands = eggs.map((egg,i) => {
    const end = i ? eggs[i-1] : g.hero;
    const length = gap(egg,end);
    const t = g.tell(f,line(egg.x,egg.y,bearing(egg,end),length+(i?0:90),16),1.65,false,false,'root');
    t.sign = 'silk';
    t.active = () => g.zone.posts.includes(egg) && (!i || g.zone.posts.includes(eggs[i-1]));
    stir(g,'rope',f,22,egg,17);
    return t;
  });
  f.unravel = s => {
    for (const p of eggs) if (g.zone.posts.includes(p) && inShape(s,p.x,p.y,p.r)) {
      fell(g,'clutch',circle(p.x,p.y,1));
      g.fx({ k:'snap',x:p.x,y:p.y });
    }
  };
  yield 1.65;
  delete f.unravel;
  let hit = false, pulled = false;
  for (const t of strands) if (t.active?.()) {
    g.fx({ k:'rope',x:t.x,y:t.y,a:t.dir,r:t.r });
    foeStrike(g,f,t,1.03*dmgOf(f),'pierce',{ spare:hit,root:0.7 });
    hit ||= inShape(t,g.hero.x,g.hero.y,g.hero.r-1);
    pulled = true;
  }
  if (!pulled) { stagger(g,f,2.25); return; }
  yield 0.58;
}

// 蝋を垂らしながら追う手とは別。一か所で油溜まりを焼く。桶を割るか、油が聖灯の根元に触れるようにして先に吸い取る。
export function* refill(g: Game, f: Foe): Script {
  const a = f.heading = bearing(f,g.hero);
  const p = offset(g.hero,a,0);
  pose(f,'pour',2.5,1.67);
  const oil = g.tell(f,circle(p.x,p.y,91),1.67,false,false,'ember');
  oil.sign = 'flask'; oil.fuel = 'jar';
  const flow = g.tell(f,line(f.x,f.y,a,gap(f,p),16),1.67,false,false,'ember');
  flow.active = () => g.tells.includes(oil);
  stir(g,'water',f,18,p,1);
  f.unravel = s => {
    for (const b of holds(g,'vat')) if (gap(b,p) <= 112 && inShape(s,b.x,b.y,b.r)) douse(g,circle(b.x,b.y,1));
  };
  for (let i=0;i<30;i++) {
    if (!g.tells.includes(oil)) break;
    if (g.relics.prayers.lamps.some(l => gap(l,p) <= oil.r+22)) {
      g.fx({ k:'wick',art:'lampDraw',x:p.x,y:p.y,r:oil.r });
      g.tells = g.tells.filter(t => t!==oil && t!==flow);
      break;
    }
    if (i===19) stir(g,'ember',f,25,p,1);
    yield 1.67/30;
  }
  delete f.unravel;
  if (!g.tells.includes(oil) || douse(g,flow)) {
    pose(f,'doused',1.6); yield 1.6; return;
  }
  kindle(g,f,flow);
  g.fx({ k:'blast',x:p.x,y:p.y,r:91,type:'fire' });
  g.fx({ k:'gouge',x:flow.x,y:flow.y,a,r:flow.r,type:'fire' });
  foeStrike(g,f,flow,0.74*dmgOf(f),'fire',{ spare:inShape(oil,g.hero.x,g.hero.y,g.hero.r-1),burn:0.16 });
  foeStrike(g,f,oil,1.18*dmgOf(f),'fire',{ push:110,burn:0.28 });
  g.foePatch('fire',p.x,p.y,76,3.4,dmgOf(f)*0.23,f.id);
  yield 0.83;
}
