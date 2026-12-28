import type { Game } from '../game';
import type { Foe } from '../types';
import { foeStrike, line, stagger } from '../combat';
import { dmgOf, pose } from '../foes';
import { along, angle, dist, type Point } from '../passages/company';
import type { Errand, ErrandRule, StageProp } from './errand';

export function cityErrand(g:Game,s:Errand):ErrandRule|undefined {
  switch(s.task.id) {
    case 'queue': return waiting(g,s);
    case 'knocker': return closeGate(s);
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
      const a=along(at,right,-55);
      const footprint=line(a.x,a.y,right,110,18);
      for(const side of [-1,1]) {
        const p=s.show('door',along(at,right,side*57),1,right+(side<0?Math.PI:0));
        p.opacity=0.55;
        panels.push(p);
      }
      const sill=s.show('sill',at,0,right);
      panels.push(sill);
      pose(f,'knock',1.31,0.62);
      g.tell(f,footprint,2.14,false,false,'chain');
      for(let i=0;i<31;i++){
        if(i===15)g.fx({k:'doorbeat',x:f.x,y:f.y});
        for(let j=0;j<2;j++)panels[j].opacity=0.37+Math.min(i,18)*0.023;
        yield 0.04;
      }
      pose(f,'knock',1.65,0.90);
      sill.frame=1;
      for(let i=1;i<=27;i++){
        for(let j=0;j<2;j++){
          const p=panels[j], offset=(j?1:-1)*(57-31.5*(i/27)**3);
          const to=along(at,right,offset);
          p.x=to.x;p.y=to.y;
          p.frame=i>21?2:1;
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
