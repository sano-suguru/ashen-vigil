// 峠では坑具と地形を取り合う。坑夫と石落としの得手は、最初の一手を許すとこちらにも回る。
import { HIGHSET } from '../../world/land/highset';
import { circle, foeStrike, inShape, stagger } from '../combat';
import { foeDmg, foeHp } from '../scale';
import type { Game } from '../game';
import { wound } from '../paths/wayside';
import { along, angle, dist, type Action, type Company, type Trace } from './company';

function gang(g:Game,c:Company): Action {
  const partner=c.retinue[0];
  c.place(g,partner,-31,32);
  c.place(g,c.retinue[1],19,-41);
  c.place(g,c.retinue[2],36,39);
  partner.waiting=true;
  const rope={a:c.leader,b:partner,z:2,iron:true};
  c.cords.push(rope);
  let wait=0, broken=false, tense=false;
  function cut(g:Game) {
    broken=true;
    c.cords.length=0;
    c.marks.length=0;
    if(partner.hp>0 && partner.waiting) c.signal(g,partner);
  }
  return {
    clue:'二人を繋ぐ鎖が張ると、真ん中の留め金が浮く。そこを打てば二人とも倒れる。',
    tick(g,dt) {
      if (broken) return;
      const a=rope.a=c.leader, b=rope.b;
      if(a.hp<=0 || b.hp<=0){cut(g);return;}
      // 後ろの一人が脚を踏ん張る。等間隔で鉤を同時に投げると、いつまでたっても張らない。
      if (partner.waiting && (a.state!=='sleep' || dist(g.hero,b)<53)) {
        wait+=dt;
        if(wait>=1.9 || dist(g.hero,b)<53)c.signal(g,b);
      }
      const d=dist(a,b), clear=d<336 && g.zone.sees(a.x,a.y,b.x,b.y);
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      if (!clear) {
        c.cords.length=c.marks.length=0;
        tense=false;
        return;
      }
      if (!c.cords.length)c.cords.push(rope);
      const strain=d>(tense?66:88);
      if (strain && !tense) g.fx({k:'clink',x,y});
      tense=strain;
      rope.z=tense?10:2;
      if(tense)c.marks[0]={x,y,dir:angle(a,b),kind:'link',v:0};
      else c.marks.length=0;
    },
    fall(g,f) { if(!broken && (f===c.leader || f===partner))cut(g); },
    blow(g,s,h) {
      const link=c.marks[0];
      if (!link || !tense || h.hazard || h.quiet || h.dmg<=0 || !inShape(s,link.x,link.y,10))return;
      cut(g);
      for(const f of [c.leader,partner]) if(f.hp>0) {
        c.signal(g,f);
        stagger(g,f,2.15);
      }
      g.fx({k:'snap',x:link.x,y:link.y});
      g.fx({k:'clink',x:link.x,y:link.y});
      c.secure(g,link);
    },
  };
}

function powder(g:Game,c:Company): Action {
  c.retinue.forEach((q,i)=>c.place(g,q,[49,-36,60][i],[-16,-46,-52][i]));
  const props=g.zone.props.filter(p=>!p.flat && !p.hidden && dist(p,c.leader)<186);
  const pots=g.zone.pots.filter(p=>dist(p,c.leader)<110);
  // 正面に立つだけで火掻きが火を付けてしまうと誘う余地がない。坑口の脇に樽を据える。
  // 風向きの旗は地面を塞がないが、斜面では樽の上にかかる。
  let score=-Infinity, barrel=along(c.leader,c.dir,39), side=1;
  for (const s of [58,48,68,39,77,31,87]) for (const sign of [1,-1]) for (const turn of [1.1,1.32,0.9,0.69,1.57,0.45,0.24,1.83,2.1,0]) {
    const d=turn*sign,p=along(c.leader,c.dir+d,s);
    if(!g.zone.fits(p.x,p.y,9) || !g.zone.sees(p.x,p.y,c.leader.x,c.leader.y))continue;
    let room=40, flag=0, gap=44;
    for (const q of props) {
      const r=dist(p,q);
      room=Math.min(room,r);
      if (q.kind==='highset' && q.variant===HIGHSET.windpoles)flag=Math.max(flag,110-r);
    }
    for (const q of pots)room=Math.min(room,dist(p,q));
    for (const q of c.group)gap=Math.min(gap,dist(p,q));
    const n=room+gap*0.5-Math.abs(s-58)*0.24-Math.abs(turn-1.1)*8-flag*0.74
      -Math.max(0,29-room,27-gap)*10 + Math.min(47,s*Math.sin(turn))*0.69 + sign*3;
    if(n>score){barrel=p; score=n;side=sign;}
  }
  const load={...barrel,dir:c.dir,kind:'blasting',v:0};
  c.marks.push(load);
  const trail:Trace[]=[load];
  const u=Math.cos(c.dir),v=Math.sin(c.dir);
  const limit=Math.min(36,side*((barrel.y-c.leader.y)*u-(barrel.x-c.leader.x)*v));
  for (let i=0;i<7;i++) {
    const last=trail[i];
    let best=-Infinity, step:Trace|undefined;
    for (const length of [22,16]) for(const turn of [0,0.31,-0.31,0.64,-0.64,0.95,-0.95,1.28,-1.28,1.58,-1.58]) {
      const dir=c.dir+turn*side,p=along(last,dir,length);
      if (!g.zone.fits(p.x,p.y,3) || !g.zone.sees(p.x,p.y,last.x,last.y) || trail.some(q=>dist(q,p)<14))continue;
      const offset=side*((p.y-c.leader.y)*u-(p.x-c.leader.x)*v);
      // 岩を避けて元の道へ戻る筋は、落とした炭の上を火が走ったように見える。
      if(offset<limit-0.5)continue;
      const n=(length-13)*Math.cos(turn)-Math.abs(offset-52)*0.63-Math.abs(turn-Math.sin(i*2.5)*0.2)*2;
      if(n>best){best=n;step={...p,dir,kind:'powder',v:i+2};}
    }
    if(!step)break;
    trail.push(step);c.traces.push(step);
  }
  let burning=false;
  function ignite(g:Game,i:number) {
    if (burning || i<0) return;
    burning=true;
    // 火の付いた所からだけ火花が走る。樽のそばで引火しても、転がって抜ける時間を残す。
    const count=i, delay=1.12+count*0.095, area=circle(barrel.x,barrel.y,62);
    g.tell(null,area,delay,true,false,'ember');
    g.fx({k:'lightfuse',x:trail[i].x,y:trail[i].y});
    for (let j=i;j>=0;j--) {
      const p=trail[j];
      g.after((i-j)*0.095,()=>{
        if (j>0)p.kind='coal';
        else p.v=1;
        g.fx({k:'shothit',x:p.x,y:p.y,z:4,n:1,a:angle(p,barrel)});
      });
    }
    g.after(delay,()=>{
      c.marks.length=0;
      if(!g.boss && g.zone.sees(g.hero.x,g.hero.y,area.x,area.y))
        foeStrike(g,null,area,14*foeDmg(g.zoneLevel()),'fire',{push:225});
      g.fx({k:'blast',...barrel,type:'fire',r:62});
      for (const f of c.group) if (f.hp>0 && inShape(area,f.x,f.y,f.r) && g.zone.sees(f.x,f.y,area.x,area.y))
        wound(g,f,area,74,'blunt',326,77);
      c.secure(g,barrel);
    });
  }
  return {
    clue:'炭に黒い火薬が混じる。火掻きの炎も、こちらの火も、樽まで走る。',
    blow(g,s,h) {
      if(!burning && (h.type==='fire' || h.burn))ignite(g,trail.findIndex(p=>inShape(s,p.x,p.y,11)));
    },
    tick(g) {
      if(!burning)for(const q of g.patches) if(q.kind==='fire' && q.life>q.t) {
        ignite(g,trail.findIndex(p=>dist(p,q)<=q.r+12));
        if(burning)break;
      }
    },
  };
}

function shell(g:Game,c:Company): Action {
  c.place(g,c.retinue[0],-34,81);
  c.place(g,c.retinue[1],22,52);
  c.place(g,c.retinue[2],22,-52);
  return {
    clue:'死霊の前を空の鎧が歩く。鬼火が鎧に当たると、来た方へ飛び返る。',
    intercept(g,s) {
      const f=c.leader, caster=c.group[1];
      if (s.from!==caster.id || s.look!=='wisp' || f.hp<=0 || dist(f,s)>s.r+f.r+2)return;
      const d=angle(s,caster);
      s.seen.add(f.id);
      s.vx=272*Math.cos(d);s.vy=272*Math.sin(d);s.home=0;
      s.team='hero'; s.pierce=1; s.life=s.t+0.99;
      // 鎧だけを抜け、直線上の骨にも当たる。装備の追撃・回復・連鎖は呼ばない。
      s.hit={dmg:44*foeHp(f.level),type:'holy',hazard:true,far:true,poise:29};
      g.fx({k:'shield',x:s.x,y:s.y,a:d,n:1});
      return 'turned';
    },
  };
}

function nest(g:Game,c:Company): Action {
  c.place(g,c.retinue[0],17,65);
  c.place(g,c.retinue[1],-42,-73);
  c.place(g,c.retinue[2],-74,-33);
  const pierced=new Set<number>();
  return {
    clue:'石を拾う鳥の背後に射手がいる。鳥が地面に降りたら、その陰へ。',
    intercept(g,s) {
      if (s.look!=='foearrow' || (s.from!==c.group[2].id && s.from!==c.group[3].id))return;
      for(const f of [c.leader,c.group[1]]) {
        if(f.hp<=0 || f.z>8 || f.pose!=='crouch' || dist(f,s)>s.r+f.r+3)continue;
        const d=Math.atan2(s.vy,s.vx);
        g.fx({k:'shothit',x:f.x,y:f.y,z:9,n:1,a:d});
        if(!pierced.has(f.id)) {
          pierced.add(f.id);
          wound(g,f,along(s,d,-20),29,'pierce',33,60);
          if(f.hp>0)stagger(g,f,2.25);
        } else wound(g,f,along(s,d,-20),19,'pierce',17,6);
        return 'caught';
      }
    },
  };
}

export function highParty(g:Game,c:Company): Action | undefined {
  switch(c.leader.kind) {
    case 'climber':return gang(g,c);
    case 'coal':return powder(g,c);
    case 'armor':return shell(g,c);
    case 'kite':return nest(g,c);
  }
}
