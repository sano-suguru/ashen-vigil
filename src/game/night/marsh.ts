import type { Game } from '../game';
import { circle, foeStrike, line, ring, stagger } from '../combat';
import { dmgOf, face, pose } from '../foes';
import { along, angle, dist } from '../passages/company';
import type { Errand, ErrandRule, StageProp } from './errand';

// 水の中へ逃げても背に走る白い筋は残る。そこに刃や矢が届けば、発射前に電気が抜ける。
function eel(): ErrandRule {
  return {
    id:'galvanic',min:0,max:178,cd:7.9,
    clue:'大鰻が身を固めたら、白く光る背を叩く。間に合わなければ横へ。',
    when: (_g,f)=>!!f.spine,
    *run(g,f) {
      face(g,f);
      const v=f.spine![4];
      f.cds.live=5;
      g.fx({k:'tremble',x:v.x,y:v.y,z:6});
      pose(f,'current',2.32);
      yield 0.64;
      // 頭より一体分うしろが発火点。曲がった水門では石の橋脚で途切れる。
      const d=angle(v,g.hero);
      let reach=0;
      while (reach<266) {
        const p=along(v,d,reach+7);
        if (!g.zone.sees(v.x,v.y,p.x,p.y) || g.relics.across(v.x,v.y,p.x,p.y)) break;
        reach+=7;
      }
      const q=line(v.x,v.y,d,reach,23);
      g.tell(f,q,1.68,false,false,'water');
      yield 1.68;
      f.cds.live=0;
      if (reach>0) {
        g.fx({k:'discharge',x:q.x,y:q.y,a:d,r:reach});
        for (let i=8;i<reach;i+=36) g.fx({k:'splash',...along(q,d,i),a:d});
        foeStrike(g,f,q,dmgOf(f)*1.65,'holy',{push:187,slow:1.24});
      }
      pose(f,'rest',1.37);
      yield 1.37;
    },
  };
}

export function marshErrand(g: Game, scene: Errand): ErrandRule | undefined {
  switch (scene.task.id) {
    case 'greateel': return eel();
    case 'floater': return sinker(g,scene);
    case 'caller': return names(scene);
    case 'doghusband': return track(scene);
  }
}

// 夜ごとに岸の空き具合が違う。立ち上がる時にだけ、水面を含めて振れる長さの縄を取る。
// 戦いながら柱の脇へ誘い出した時は、そこで器用に縄を巻き取らせない。
function swingRoom(g:Game,s:Errand):number {
  const z=g.zone, f=s.leader;
  let best=-Infinity, x=f.x, y=f.y, length=66;
  for (let offset=0;offset<=96;offset+=16) {
    for (let j=0;j<(offset?24:1);j++) {
      const p=along(f,j*Math.PI/12,offset);
      if (!z.fits(p.x,p.y,7) || !z.sees(f.x,f.y,p.x,p.y)) continue;
      let r=96;
      for (let dy=-96;dy<=96;dy+=8) for (let dx=-96;dx<=96;dx+=8) {
        const rr=dx*dx+dy*dy;
        if (rr<r*r && z.blocksShot(p.x+dx,p.y+dy)) r=Math.sqrt(rr);
      }
      const score=r-offset*0.18 - Math.max(0,73-r);
      if (score>best) { x=p.x; y=p.y; best=score; length=r===96?91:Math.max(61,Math.floor(r)-7); }
    }
    if (best>86 || best>=96-0.18*(offset+16)) break;
  }
  f.x=f.homeX=x; f.y=f.homeY=y;
  return length;
}

// 沈めた時の縄は右の手首に結んだまま。遠くから押すと、石に手を取られて倒れる。
function sinker(zone:Game,s:Errand):ErrandRule {
  const rope=swingRoom(zone,s);
  const rock=s.show('sinker',s.leader,1);
  let swing=false;
  return {
    id:'stonecast',min:0,max:160,cd:7.6,
    clue:'沈めた時の石を振り回す。縄の内へ飛び込むか、男を押して足を崩す。',
    observe(g) {
      const f=s.leader;
      if(swing) return;
      const p=along(f,f.heading,-12,7);
      rock.opacity=f.state==='rise'?0:1;
      rock.x=p.x; rock.y=p.y; rock.height=9; rock.tie=f; rock.dir=f.heading;
      if(f.moving && !(g.tick%19))g.fx({k:'splash',x:p.x,y:p.y,a:f.heading});
    },
    interrupt() { swing=false; rock.lift=1; rock.frame=0; },
    *run(g,f) {
      const a=face(g,f), at={x:f.x,y:f.y};
      swing=true;
      const drop=()=>{
        f.cds.shatter=5;
        g.fx({k:'thud',x:rock.x,y:rock.y,r:28});
        stagger(g,f,2.08);
      };
      pose(f,'flail',2.83);
      g.tell(f,ring(f.x,f.y,rope+25,rope-25),1.22,false,false,'water');
      g.fx({k:'haulstone',x:f.x,y:f.y});
      let caught=false;
      for(let i=0;i<=84;i++) {
        const t=Math.min(1,i/36), d=a-Math.PI*0.95+(i<36?t*t*3.5:3.5+(i-36)*Math.PI/24);
        const p=along(f,d,14+(rope-14)*t**2);
        if (dist(f,at)>24 || g.zone.blocksShot(p.x,p.y) || !g.zone.sees(f.x,f.y,p.x,p.y) || g.relics.across(f.x,f.y,p.x,p.y)) {
          drop(); return;
        }
        f.heading=d; rock.dir=d; rock.x=p.x; rock.y=p.y;
        rock.lift=1+10*t+Math.cos(d)*t*2; rock.height=9+8*t; rock.frame=i>31?2:1;
        if (i===36) g.fx({k:'stonespin',x:p.x,y:p.y});
        if(i>=36 && !caught) {
          caught=foeStrike(g,f,circle(p.x,p.y,25),dmgOf(f)*1.43,'blunt',{push:256,heavy:true});
          if (caught) g.fx({k:'thud',x:p.x,y:p.y,r:26});
        }
        yield 1/30;
      }
      rock.lift=1; rock.frame=0; rock.height=2;
      pose(f,'guard',0.78);
      g.fx({k:'splash',x:rock.x,y:rock.y});
      yield 0.78;
    },
  };
}

// 鐘の下に縫い付けた名札は三枚。白くなった札に足音で答えると、その持ち主がそこに戻る。
// 聞き届けた名も答えた名も消すので、同じ鐘を相手にいつまでも死者が湧き続けることはない。
function names(s:Errand):ErrandRule {
  const list=[['渡し守ネス','hanged'],['炭焼きハンナ','wraith'],['弟のアーレ','bloated']];
  const tags=list.map(()=>s.show('nametag',s.leader,21));
  let next=0, listening=false;
  return {
    id:'rollcall',min:0,max:254,cd:6.8,
    when:()=>next<list.length,
    clue:'札が白くなったら、鐘が鳴り終わるまで歩かない。足音が返事になる。',
    interrupt() { listening=false; },
    observe(g) {
      const f=s.leader;
      for(let i=next;i<tags.length;i++){
        const p=tags[i], a=f.heading+Math.PI*(0.5*i-0.5), v=along(f,a,14);
        p.x=v.x; p.y=v.y; p.dir=a;
        p.frame=+(listening && i===next); p.height=36; p.tie=f;
        p.lift=14+1.3*Math.sin(g.tick/14+i*3)+p.frame*9;
        p.opacity=f.state==='rise'?0:1;
      }
    },
    *run(g,f) {
      const h=g.hero, [name,kind]=list[next];
      face(g,f);
      pose(f,'rollcall',2.37);
      g.fx({k:'whisper',x:f.x,y:f.y});
      g.note(`「${name}」`,'place');
      yield 0.83;
      listening=true;
      g.fx({k:'callnote',x:f.x,y:f.y});
      let step=0;
      for(let i=0;i<16;i++){
        if (h.moving || h.act?.kind==='dodge') step++;
        yield 0.05;
      }
      listening=false;
      s.hide(tags[next++]);
      if(step<=2 || dist(h,f)>315 || !g.zone.sees(h.x,h.y,f.x,f.y)) {
        f.cds.shatter=4.5;
        g.fx({k:'snuff',x:f.x,y:f.y,z:24});
        stagger(g,f,1.49); return;
      }
      const p=g.zone.near(h.x,h.y,6,54);
      // 先に足音が残り、死者が這い出すまでにそこから逃げられる。
      const area=circle(p.x,p.y,39);
      g.tell(f,area,0.74,false,false,'shadow');
      yield 0.74;
      foeStrike(g,f,area,dmgOf(f)*1.23,'taint',{slow:0.95});
      g.fx({k:'bonerise',x:p.x,y:p.y,r:39});
      if(g.inBattle(f,340)<12) {
        const raised=g.rise(kind,p.x,p.y,f.level,f);
        raised.name=name;
      }
      yield 0.67;
    },
  };
}

// 二本足になっても、走る時だけ足跡をたどる。遠吠えの後は主人公の方へ急に折り返さない。
function track(s:Errand):ErrandRule {
  const collar=s.show('collar',s.home);
  let trail:StageProp[]=[];
  return {
    id:'trail',min:0,max:198,cd:8.3,
    clue:'人狼が地面に鼻を寄せた。遠吠えが聞こえたら足跡から離れる。',
    interrupt(){s.hide(...trail); trail=[]; collar.frame=0;},
    *run(g,f) {
      const h=g.hero;
      face(g,f);
      const first=s.show('scent',h,0,h.heading);
      trail=[first];
      pose(f,'scent',1.32);
      g.fx({k:'sniff',x:f.x,y:f.y});
      for(let i=0;i<12;i++){
        const p=trail[trail.length-1];
        if(dist(p,h)>14 && h.z<=6) trail.push(s.show('scent',h,0,angle(p,h)));
        f.heading=angle(f,first);
        yield 0.11;
      }
      // 最後の足が地に着いた所で道を閉じる。途中の等間隔の跡だけでは、曲がった直後に立ち止まった相手を通り過ぎる。
      const end=trail[trail.length-1];
      if (h.z<=6 && dist(end,h)>3) trail.push(s.show('scent',h,0,angle(end,h)));
      for (const p of trail) p.frame=1;
      collar.frame=1;
      const a=angle(f,first);
      pose(f,'howl',0.81,0.47);
      g.tell(f,line(f.x,f.y,a,dist(f,first),17),0.81,false,false,'track');
      g.fx({k:'howl',x:f.x,y:f.y});
      yield 0.81;
      let bit=false, steps=0;
      pose(f,'run',2);
      for(const p of trail) {
        while (dist(f,p)>3 && steps++<105) {
          const d=angle(f,p), to=along(f,d,Math.min(5.1,dist(f,p)));
          if(!g.zone.fits(to.x,to.y,6) || g.relics.across(f.x,f.y,to.x,to.y,5)) {
            g.fx({k:'clutch',x:f.x,y:f.y,a:d,r:23});
            stagger(g,f,1.38); return;
          }
          f.heading=f.moveDir=d;
          f.x=to.x; f.y=to.y; f.walk+=0.2;
          if(!bit) bit=foeStrike(g,f,circle(f.x,f.y,19),dmgOf(f)*1.26,'cut',{push:136,slow:0.87});
          if(!(steps%9)) g.fx({k:'dirt',x:f.x,y:f.y,a:d});
          yield 1/60;
        }
        p.opacity=0;
      }
      if(!bit) f.cds.shatter=3.5;
      pose(f,'crouch',bit?0.63:1.31);
      yield f.poseDur;
    },
  };
}
