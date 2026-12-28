import type { Game } from '../game';
import type { Body, Foe } from '../types';
import { circle, foeStrike, inShape, line, stagger, type Shape } from '../combat';
import { dmgOf, pose } from '../foes';
import { along, angle, dist, type Point } from '../passages/company';
import type { Errand, ErrandRule, StageProp } from './errand';

export function cityErrand(g:Game,s:Errand):ErrandRule|undefined {
  switch(s.task.id) {
    case 'queue': return waiting(g,s);
    case 'knocker': return closeGate(s);
    case 'baker': return bakehouse(g,s);
    case 'witness': return witness(s);
  }
}

// 昔の関所の手前。運河や塀をまたがずに列を置く。野営地の形で先頭の向きが変わる。
function turnstile(g:Game,s:Errand,people:Foe[]) {
  const f=s.leader,z=g.zone;
  const dir=angle(f,z.marks.get('knights')??g.hero);
  let best=-Infinity, route:Point[]=[], heading=dir;
  for(let i=0;i<32;i++){
    const a=dir+i*Math.PI/16;
    const path:Point[]=[];
    let nearest=Infinity;
    for(let j=0;j<people.length;j++){
      const p=along(f,a,25+j*22);
      if(!z.fits(p.x,p.y,7) || !z.sees(f.x,f.y,p.x,p.y))break;
      nearest=Math.min(nearest,dist(g.hero,p));
      path.push(p);
    }
    const score=path.length*53+26*Math.cos(a-dir)-Math.max(0,62-nearest)*3;
    if(score>best){best=score;route=path;heading=a;}
  }
  for(let i=0;i<route.length;i++){
    const p=route[i],q=people[i];
    q.x=q.homeX=p.x; q.y=q.homeY=p.y;
    q.heading=heading;
  }
  f.heading=heading;
}

// 後ろから押す手が順に伝わる。死んだ者、ひっくり返った者、押し出された者には渡らない。
// 戦いが始まって列がほどけた後も、移動した本人たちの手をつなぐ。一列に並べ直すために引き戻さない。
function waiting(g:Game,s:Errand):ErrandRule {
  const people=s.escorts.filter(e=>e.kind==='zombie');
  turnstile(g,s,people);
  const pass=s.show('docket',s.leader,19);
  let passing=false,extra=0;
  const slips:StageProp[]=[];
  const live=()=>people.filter(q=>q.hp>0 && dist(q,s.leader)<300);
  return {
    id:'admit',min:0,max:245,cd:8.47,
    clue:'赤い札が先頭まで届くと列が延びる。受け取る一人を倒すか、押し出して列を切る。',
    when:()=>live().length>0,
    observe(g){
      if(passing)return;
      const f=s.leader,p=along(f,f.heading,6,-7);
      pass.x=p.x;pass.y=p.y;pass.dir=f.heading;pass.frame=0;
      pass.lift=(f.state==='stagger'?10:18)+0.8*Math.cos(g.tick/10);
      pass.opacity=f.state==='rise'?0:1;
    },
    interrupt(){passing=false;s.hide(...slips);slips.length=0;},
    *run(g,f){
      const queue:Foe[]=[];
      const waiting=live();
      let from=f;
      while(waiting.length) {
        waiting.sort((a,b)=>dist(from,a)-dist(from,b));
        const q=waiting.shift()!;
        if(dist(from,q)>112 || !g.zone.sees(from.x,from.y,q.x,q.y))continue;
        queue.push(q);from=q;
      }
      if(!queue.length){f.cds.admit=2.2;return;}
      f.heading=angle(f,queue[0]);
      pose(f,'shove',1.51,0.86);
      passing=true;pass.frame=1;
      g.fx({k:'sealwax',x:f.x,y:f.y});
      for(const [i,q] of queue.entries()){
        const p=s.show('receipt',q,19);
        p.frame=i===0?1:0;slips.push(p);
      }
      const crush=(j:number)=>{
        for(const q of queue.slice(0,j))if(q.hp>0 && q.state!=='stagger')stagger(g,q,1.49);
        g.fx({k:'linebuckles',x:pass.x,y:pass.y});
        f.cds.shatter=4.61;
        stagger(g,f,1.97);
      };
      from=f;
      for(const [i,q] of queue.entries()) {
        const frames=i===0?20:7;
        for(let j=0;j<frames;j++){
          if (from.hp<=0 || q.hp<=0 || q.state==='stagger' || from.state==='stagger' ||
              dist(from,q)>112 || !g.zone.sees(from.x,from.y,q.x,q.y)){
            crush(i);return;
          }
          const t=j/frames;
          pass.x=from.x+(q.x-from.x)*t;
          pass.y=from.y+(q.y-from.y)*t;
          pass.lift=25+Math.sin(t*Math.PI)*11;
          for(let n=i;n<queue.length;n++){
            const r=slips[n],c=queue[n];
            r.x=c.x;r.y=c.y;r.opacity=c.hp>0?1:0;
            r.frame=+(i===n);
          }
          yield 0.043;
        }
        s.hide(slips[i]);
        g.fx({k:'tread',x:q.x,y:q.y});
        if(i===0)pose(f,'guard',1.54+queue.length*0.31);
        from=q;
      }
      // 門には一人も入れない。押された先頭から一撃が来て、最後尾だけが一人増える。
      const a=angle(from,g.hero);
      let reach=0;
      while(reach<108) {
        const p=along(from,a,reach+6);
        if(!g.zone.sees(from.x,from.y,p.x,p.y)|| g.relics.across(from.x,from.y,p.x,p.y))break;
        reach+=6;
      }
      const cut=line(from.x,from.y,a,reach,26);
      g.tell(f,cut,0.88,false,false,'rot');
      pass.x=from.x;pass.y=from.y;pass.lift=31;
      for(let j=0;j<11;j++){
        if(from.hp<=0 || from.state==='stagger' || dist(from,cut)>49){crush(queue.length);return;}
        yield 0.08;
      }
      pass.opacity=0;
      foeStrike(g,f,cut,dmgOf(f)*1.25,'blunt',{push:253,heavy:true});
      g.fx({k:'pressgate',x:cut.x,y:cut.y,a:cut.dir});
      for(let i=8;i<reach;i+=23)g.fx({k:'dirt',...along(cut,a,i),a});
      if(f.state!=='act')return;
      if(extra<2 && g.inBattle(f,330)<14){
        const q=along(f,f.heading,-22);
        const last=g.rise('zombie',q.x,q.y,f.level,f);
        if(g.foes.includes(last)){people.push(last);s.escorts.push(last);extra++;}
      }
      yield 0.78;
    },
  };
}

// 二度目の合図で扉の内外が決まる。寄って討つ、横へ外す、門ごと閉め出して復活を絶つ。
// 扉は閉まる瞬間だけ手応えがある。野営地への道を戦いの後まで塞がない。
function closeGate(s:Errand):ErrandRule {
  const panels:StageProp[]=[];
  let closed=0;
  function remove() {s.hide(...panels);panels.length=0;}
  return {
    id:'barred',min:0,max:201,cd:8.71,
    clue:'二度目の音で扉が閉まる。騎士と門を挟んで向き合う所まで下がれば、二度と起きない。',
    interrupt(){ if(!closed)remove(); },
    observe(_g,dt){
      if(closed>0){
        closed=Math.max(0,closed-dt);
        for(const p of panels)p.opacity=Math.min(0.86,closed*1.55);
        if(!closed)remove();
      }
    },
    *run(g,f){
      const h=g.hero, d=angle(f,h);
      f.heading=d;
      // 既に懐にいる者を無理に押し込みはしない。閉じる側を見て一歩下がれる所を選ぶ。
      const start=Math.min(206,Math.max(34,dist(f,h)));
      let at=along(f,d,start);
      for(let r=start;r>50;r-=8){
        const open=along(at,d,46);
        if(g.zone.fits(open.x,open.y,7) && g.zone.sees(at.x,at.y,open.x,open.y))break;
        at=along(f,d,r-8);
      }
      const right=d+Math.PI/2;
      const a=along(at,right,-54);
      const footprint=line(a.x,a.y,right,108,18);
      // 蝶番は動かさない。内開きの扉が左右から回るので、真横からも閉じる方向が見える。
      const place=(leaf:StageProp,side:number,open:number)=>{
        const hinge=along(at,right,side*52);
        leaf.dir=right+(side<0?Math.PI:0)-side*open;
        const p=along(hinge,leaf.dir,-26);
        leaf.x=p.x;leaf.y=p.y;
      };
      for(const side of [-1,1]) {
        const p=s.show('door',at,1);
        place(p,side,1.24);
        p.opacity=0.55;
        panels.push(p);
      }
      const sill=s.show('sill',at,0,right);
      panels.push(sill);
      pose(f,'knock',1.31,0.62);
      g.tell(f,footprint,2.14,false,false,'crack');
      for(let i=0;i<31;i++){
        if(i===15)g.fx({k:'doorbeat',x:f.x,y:f.y});
        for(let j=0;j<2;j++)panels[j].opacity=0.37+Math.min(i,18)*0.023;
        yield 0.04;
      }
      pose(f,'knock',1.65,0.90);
      sill.frame=1;
      for(let i=1;i<=27;i++){
        for(let j=0;j<2;j++){
          const p=panels[j];
          place(p,j?1:-1,1.24*(1-(i/27)**2));
          p.frame=i>23?2:1;
        }
        yield 1/30;
      }
      g.fx({k:'doorbar',x:at.x,y:at.y});
      const project=(p:Point,b:number)=>(p.x-at.x)*Math.cos(b)+(p.y-at.y)*Math.sin(b);
      const across=project(h,d)>26 && project(f,d)<-19 && Math.abs(project(f,right))<69;
      const u=along(at,d,34);
      if(across && Math.abs(project(h,right))<65 && dist(h,at)<207 && g.zone.sees(h.x,h.y,u.x,u.y)) {
        closed=1.24;
        for(const p of panels)p.frame=3;
        if(f.traits.includes('unquiet')){
          f.traits=f.traits.filter(t=>t!=='unquiet');
          g.note('閂が下りた。騎士の「再起」が消えた。','place');
        }
        g.fx({k:'doorlock',x:at.x,y:at.y,z:16});
        f.cds.shatter=5;
        stagger(g,f,2.18);return;
      }
      closed=0.71;
      foeStrike(g,f,footprint,dmgOf(f)*1.54,'blunt',{incoming:d+Math.PI,push:268,heavy:true});
      yield 0.76;
    },
  };
}

// もう小麦がない。灰の下の焼け残りから、次の死体へ火が渡る。
// 聖都の白い石に転がった一体一体を主人公と取り合う。発火直前まで取り上げられる。
function bakehouse(g:Game,s:Errand):ErrandRule {
  const hearth=g.zone.near(s.home.x-32,s.home.y+17,9,64);
  const fuel=s.show('bonesack',hearth,1);
  const ash:StageProp[]=[];
  let empty=false;
  const links=(g:Game)=>{
    const f=s.leader;
    const corpses=g.corpses(f.x,f.y,238).filter(b=>!b.raised);
    const trail:{at:Point,body?:Body}[]=[];
    function draw(origin:Point){
      let next=origin;
      while(corpses.length && trail.length<4){
        corpses.sort((a,b)=>dist(a,next)-dist(b,next));
        const i=corpses.findIndex(b=>dist(next,b)<98 && g.zone.sees(next.x,next.y,b.x,b.y));
        if(i<0)break;
        const [body]=corpses.splice(i,1);
        trail.push({at:body,body});
        next=body;
      }
    }
    if(!empty && dist(hearth,f)<193 && g.zone.sees(f.x,f.y,hearth.x,hearth.y)){
      trail.push({at:hearth});
      draw(hearth);
    } else draw(f);
    return trail;
  };
  return {
    id:'rake',min:0,max:218,cd:5.81,
    clue:'灰の下に骨がある。死体が近いと順に火が移る。先に死体を使えば次の火は消える。',
    when:g=>links(g).length>0,
    interrupt(){s.hide(...ash);ash.length=0;fuel.frame=+empty;},
    *run(g,f){
      const trail=links(g);
      if(!trail.length){f.cds.rake=1;return;}
      f.heading=angle(f,trail[0].at);
      g.fx({k:'scoop',x:f.x,y:f.y});
      pose(f,'rake',1.87,1.16);
      // 炎が順番に進む速さも、印が赤くなる速さも振り手に合わせる。
      for(const [i,{at}] of trail.entries()){
        const before=trail[i-1]?.at??f, d=angle(before,at);
        const flour=s.show('meal',at,1,d);
        ash.push(flour);
        if(i)for(let j=8;j<dist(at,before)-6;j+=9){
          ash.push(s.show('bonegrit',along(before,d,j),0,d));
        }
        g.tell(f,circle(at.x,at.y,38+i*9),1.16+i*0.54,false,false,'ember');
      }
      let hit=false;
      for(const [i,{at,body}] of trail.entries()) {
        const lost=()=>{
          if(!body || !body.used && g.bodies.includes(body))return false;
          f.cds.shatter=5;
          g.fx({k:'smother',x:at.x,y:at.y});
          stagger(g,f,1.82);
          return true;
        };
        const beats=i===0?15:7;
        for(let j=0;j<beats;j++){
          if(lost())return;
          if(j===beats-5){
            if(!body)fuel.frame=2;
            for(const p of ash)if(dist(at,p)<10)p.frame=1;
          }
          yield (i?0.54:1.16)/beats;
        }
        if(lost())return;
        const r=38+i*9;
        if(body)g.takeCorpse(body);
        else {empty=true;fuel.frame=1;}
        g.fx({k:'flourfire',x:at.x,y:at.y});
        g.fx({k:'blast',x:at.x,y:at.y,r,type:'fire'});
        if(!hit)hit=foeStrike(g,f,circle(at.x,at.y,r),dmgOf(f)*(1.07+0.17*i),'fire',{burn:0.16*dmgOf(f)});
        if(f.state!=='act')return;
        for(const p of ash)if(dist(at,p)<25)p.opacity=0;
      }
      yield 0.87;
    },
  };
}

// 証人は見た一打の間合いを記憶する。剣ならその場の弧を、矢なら最初の射線だけを水面に残す。
// 装備固有の処理も継続時間も持ち帰らない。後から持ち替えても、像の手には見せた方の得物が残る。
function witness(s:Errand):ErrandRule {
  const eye=s.show('eye',s.leader,42);
  let watching=false;
  let saved:{shape:Shape;mirror:StageProp}|undefined;
  const read=()=>saved;
  function stop(){
    watching=false;
    if(saved)s.hide(saved.mirror);
    saved=undefined;
    eye.frame=0;
  }
  return {
    id:'witness',min:0,max:243,cd:7.22,
    clue:'水面の目が一撃を返す。水から出れば女を崩せる。追手を誘い込んでもいい。',
    interrupt:stop,
    holds(g){
      if(!saved || saved.mirror.reflection!.progress>=0.5)return false;
      const h=g.hero,t=saved.shape;
      return inShape(t,h.x,h.y,h.r) && g.zone.sees(t.x,t.y,h.x,h.y);
    },
    observe(g){
      const f=s.leader, h=g.hero;
      const follow=watching && !saved;
      eye.x=follow?h.x:f.x;
      eye.y=follow?h.y:f.y;
      eye.lift=follow?0:60+2*Math.sin(g.tick/21);
      eye.opacity=f.state==='rise'?0:watching?1:0.55;
      eye.frame=follow?1:saved && this.holds?.(g) && !(f.cds.shatter>0)?2:0;
    },
    imitate(g,v,hit) {
      if(!watching || saved || (!hit.basic && !hit.skill) || hit.far || hit.hazard || hit.facility || hit.dmg<=0)return;
      const h=g.hero,f=s.leader;
      if(dist(h,f)>343 || !g.zone.sees(f.x,f.y,h.x,h.y))return;
      let shape:Shape;
      if('team' in v) {
        if(dist(v,h)>55)return;
        let reach=0;
        const dir=Math.atan2(v.vy,v.vx), max=Math.min(263,v.life*Math.hypot(v.vx,v.vy));
        while(reach+6<=max){
          const p=along(h,dir,reach+6);
          if(!g.zone.sees(h.x,h.y,p.x,p.y)||g.relics.across(h.x,h.y,p.x,p.y))break;
          reach+=6;
        }
        if(!reach)return;
        shape=line(h.x,h.y,dir,reach,Math.max(9,Math.min(24,v.r+6)));
      } else {
        if(dist(v,h)>216 || v.r<6)return;
        const r=Math.min(v.r,v.shape==='line'?249:122);
        shape={...v,r,w:v.shape==='ring'?Math.min(v.w,r-8):v.w};
      }
      const pose=h.act?.pose??(g.family()==='bow'?'shoot':g.family()==='rite'?'cast':'attack');
      const mirror=s.show('image',h,0.5,h.act?.dir??h.aim);
      mirror.opacity=0.24;
      mirror.reflection={gear:{...g.gear},pose,progress:0};
      saved={shape,mirror};
      g.fx({k:'witnessed',x:mirror.x,y:mirror.y});
    },
    *run(g,f){
      f.heading=angle(f,g.hero);
      pose(f,'swear',2.31);
      watching=true;
      g.fx({k:'watchme',x:f.x,y:f.y});
      for(let i=0;i<46 && !read();i++){
        f.heading=angle(f,g.hero);
        yield 0.05;
      }
      const imprint=read();
      if(!imprint){stop();pose(f,'guard',0.89);yield 0.89;return;}
      const {shape,mirror}=imprint;
      f.heading=angle(f,mirror);
      const reflection=mirror.reflection!;
      pose(f,'pass',1.85,1.17);
      g.tell(f,shape,1.17,false,false,'water');
      for(let i=0;i<26;i++){
        mirror.opacity=0.29+0.37*(i/26);
        reflection.progress=0.46*i/26;
        yield 0.045;
      }
      reflection.progress=0.51;
      g.fx({k:'stolen',x:mirror.x,y:mirror.y,a:mirror.dir});
      g.fx({k:'splash',x:shape.x,y:shape.y,a:mirror.dir});
      // 連れは追い込めば倒れ込む。映した刃で別の集団を自動で狩ることはない。
      for(const q of s.escorts)if(q.hp>0 && q.state!=='rise' &&
        inShape(shape,q.x,q.y,q.r) && g.zone.sees(shape.x,shape.y,q.x,q.y)){
        g.fx({k:'splash',x:q.x,y:q.y});
        q.cds.shatter=4;
        stagger(g,q,2.24);
      }
      if(g.zone.sees(shape.x,shape.y,g.hero.x,g.hero.y))
        foeStrike(g,f,shape,dmgOf(f)*1.43,'taint',{slow:0.98,push:115});
      if(f.state!=='act')return;
      for(let i=0;i<10;i++){
        reflection.progress=0.52+i*0.05;
        mirror.opacity=0.61*(1-i/10);
        yield 0.047;
      }
      stop();
      yield 0.34;
    },
  };
}
