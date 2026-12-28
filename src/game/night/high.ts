import type { Game } from '../game';
import { DRAUGHTS } from '../champions';
import { arc, circle, foeStrike, line, stagger } from '../combat';
import { dmgOf, face, pose } from '../foes';
import { along, angle, dist, type Point } from '../passages/company';
import type { Errand, ErrandRule, StageProp } from './errand';

export function highErrand(g:Game,s:Errand):ErrandRule|undefined {
  switch(s.task.id){
    case 'twentieth': return pit(g,s);
    case 'hammerer': return underforge(s);
    case 'birdwife': return pyres(s);
    case 'potwatcher': return draught(g,s);
  }
}

// 槌を振るう者の手が下りた後にだけ一拍の間が空く。そこを突けば坑道の向こうからの返事が途切れる。
function underforge(s:Errand):ErrandRule {
  let open=false, block:StageProp|undefined;
  return {
    id:'anvil', min:0, max:227, cd:7.83,
    clue:'鉄を打つ音を聞いたら、火花が消える前に打ち返す。地の底からの一打を止められる。',
    interrupt(){
      open=false;
      if(block) s.hide(block);
      block=undefined;
    },
    struck(g) {
      if(!open || !block) return;
      const f=s.leader;
      g.fx({k:'clink',x:block.x,y:block.y,z:11});
      g.fx({k:'joint',x:f.x,y:f.y,z:16});
      f.cds.shatter=5;
      stagger(g,f,1.87);
    },
    *run(g,f){
      const a=face(g,f), p=along(f,a,22,-4);
      block=s.show('anvil',p,1,a);
      for(let i=0;i<2;i++){
        const wind=i?0.74:1.12;
        pose(f,'forge',wind+1.06,wind);
        f.guard=0.47;
        g.tell(f,circle(p.x,p.y,29),wind,false,false,'ember');
        yield wind;
        f.guard=0;
        // 槌の直撃を正面で受けなくても、坑道へ伝わった音が足元まで追ってくる。
        g.fx({k:'forgeknock',x:p.x,y:p.y,z:12});
        g.fx({k:'clang',x:p.x,y:p.y,z:11,a,r:21});
        foeStrike(g,f,circle(p.x,p.y,29),dmgOf(f)*0.78,'blunt',{push:115});
        if(f.state!=='act') return;
        const h=g.hero, after=circle(h.x,h.y,i?66:48);
        g.tell(f,after,0.94,false,false,'crack');
        open=true;
        for (let j=0;j<7;j++) { block.frame=7-j; yield 0.1; }
        open=false; block.frame=0;
        yield 0.24;
        g.fx({k:'undermill',x:after.x,y:after.y});
        g.fx({k:'quake',x:after.x,y:after.y,r:after.r});
        foeStrike(g,f,after,dmgOf(f)*(i?1.45:1.12),'blunt',{push:167,heavy:true});
        yield 0.12;
      }
      yield 0.6;
    },
  };
}

// 出入りを数える札掛け。二十枚目の札だけ、まだ坑夫が腰に下げている。
// 追いつかれても坑口に引き返さず、岩壁に沿って開けた方へ逃げる。
function passage(g:Game,s:Errand):{end:Point,dir:number} {
  const f=s.leader, dir=angle(g.hero,f), z=g.zone;
  let best=-Infinity, end:Point={x:f.x,y:f.y}, out=dir;
  for(let i=0;i<24;i++){
    const a=dir+Math.PI/12*(i%2?i+1:-i)/2;
    for(let r=5;r<=145;r+=5) {
      const p=along(f,a,r);
      if (!z.fits(p.x,p.y,8) || g.relics.across(f.x,f.y,p.x,p.y,7)) break;
      const score=r+6*Math.cos(dir-a)+0.54*dist(p,g.hero)-1.9*Math.max(0,dist(p,s.home)-235);
      if (score>best) {best=score;out=a;end=p;}
    }
  }
  return {end,dir:out};
}
function pit(g:Game,s:Errand):ErrandRule {
  const board=g.zone.near(s.home.x-37,s.home.y-26,7,52);
  s.show('tally',board,1);
  const embers:StageProp[]=[];
  return {
    id:'pit', min:0,max:192,cd:9.9,
    clue:'坑口を離れた一人が、油をこぼして逃げる。追うなら火の筋を外す。先を塞ぐと転ぶ。',
    interrupt(){s.hide(...embers); embers.length=0;},
    *run(g,f){
      const {end,dir}=passage(g,s), h=g.hero;
      const trip=()=>{
        f.cds.shatter=5;
        g.fx({k:'irontrip',x:f.x,y:f.y});
        stagger(g,f,2.4);
      };
      f.heading=dir;
      pose(f,'guard',0.74);
      g.fx({k:'pitlamp',x:f.x,y:f.y});
      yield 0.74;
      if(dist(f,end)<34){trip();return;}
      pose(f,'run',1.55);
      // 倒すか、回り込んで行く先を塞ぐ。軌跡は実際に油をこぼした座標から取る。
      for(let i=0;i<83 && dist(f,end)>3;i++){
        const a=angle(f,end), p=along(f,a,2.24);
        f.heading=f.moveDir=a;
        if(!g.zone.fits(p.x,p.y,8) || g.relics.across(f.x,f.y,p.x,p.y,7) ||
            h.z<6 && dist(p,h)<25 && Math.cos(angle(f,h)-a)>0.3){trip();return;}
        if(!embers.length || dist(embers[embers.length-1],p)>33) {
          const drop=s.show('slag',p,0,a);
          embers.push(drop);
          g.fx({k:'oil',x:p.x,y:p.y});
        }
        f.x=p.x; f.y=p.y;
        yield 1/60;
      }
      if(!embers.length) return;
      f.heading=angle(f,embers[0]);
      pose(f,'attack',1.8,0.78);
      for(const [i,e] of embers.entries()) {
        e.frame=1;
        g.tell(f,circle(e.x,e.y,22),0.78+0.11*(embers.length-1-i),false,false,'ember');
      }
      yield 0.78;
      let hit=false;
      for(let i=embers.length-1;i>=0;i--){
        const e=embers[i];
        g.fx({k:'blast',x:e.x,y:e.y,r:21,type:'fire'});
        e.frame=2;
        if(!hit) hit=foeStrike(g,f,circle(e.x,e.y,22),dmgOf(f)*1.28,'fire',{burn:dmgOf(f)*0.19});
        yield 0.11;
      }
      yield 0.56;
    },
  };
}

// 焼き場の女は生き残った鴉にだけ火を移せる。風切羽が二列に落ちる。
// 一列目を避けて横へ大きく走ると、もう片方の翼の下へ入ることがある。
function pyres(s:Errand):ErrandRule {
  const feathers:StageProp[]=[];
  const living=(g:Game)=>s.escorts.filter(q=>q.kind==='crow' && q.hp>0 && q.state!=='stagger' &&
    dist(q,g.hero)<274 && g.zone.sees(q.x,q.y,g.hero.x,g.hero.y));
  return {
    id:'pinions',min:0,max:257,cd:7,
    when:g=>living(g).length>0,
    clue:'赤い羽根を持つ鴉を落とすと、女も崩れる。炎は両翼から二列に落ちる。',
    interrupt(){s.hide(...feathers);feathers.length=0;},
    *run(g,f) {
      const h=g.hero;
      const q=living(g).sort((a,b)=>dist(a,h)-dist(b,h))[0];
      if(!q) return;
      f.heading=angle(f,q);
      const plume=s.show('pinion',q,39,q.heading);
      feathers.push(plume);
      pose(f,'moult',2.92,2.12);
      g.fx({k:'firebird',x:q.x,y:q.y});
      const lost=()=>{
        if(q.hp>0 && q.state!=='stagger') return false;
        f.cds.shatter=4;
        g.fx({k:'snuff',x:plume.x,y:plume.y,z:plume.lift});
        stagger(g,f,1.74);
        return true;
      };
      for(let i=0;i<28;i++){
        if(lost()) return;
        plume.x=q.x; plume.y=q.y; plume.dir=q.heading;
        plume.lift=q.z+17+Math.sin(i*0.5)*2; plume.frame=i%2+1;
        if(i<=22) f.heading=angle(f,q);
        yield 0.04;
      }
      const dir=angle(q,h), d=Math.min(267,dist(q,h)+52);
      const marks=[];
      for (const side of [0,1]){
        const right=Math.sin(q.heading-dir)>0?1:-1;
        const start=along(q,dir,0,side*61*right);
        let length=0;
        while(length+6<=d){
          const p=along(start,dir,length+6);
          if(!g.zone.sees(start.x,start.y,p.x,p.y) || g.relics.across(start.x,start.y,p.x,p.y)) break;
          length+=6;
        }
        if(!length) continue;
        const cut=line(start.x,start.y,dir,length,15);
        g.tell(f,cut,1,false,false,'ember');
        marks.push(cut);
        for(let i=10;i<length;i+=35) feathers.push(s.show('pinion',along(start,dir,i),52,dir));
      }
      for(let t=0;t<25;t++){
        if(lost())return;
        plume.x=q.x; plume.y=q.y; plume.lift=q.z+17; plume.dir=q.heading;
        for(let j=1;j<feathers.length;j++) {
          const p=feathers[j];
          p.lift=(55+j%3*5)*(1-(t/25)**1.63);
          p.dir=dir-0.62+0.046*t+Math.cos(0.43*t+j)*0.51;
        }
        yield 0.04;
      }
      if(lost())return;
      let hit=false;
      plume.opacity=0;
      for(const m of marks) {
        if(!hit) hit=foeStrike(g,f,m,dmgOf(f)*1.42,'fire',{burn:dmgOf(f)*0.24});
        g.fx({k:'firewings',x:m.x,y:m.y,a:m.dir,r:m.r});
        if(f.state!=='act')return;
      }
      for(const p of feathers) {p.frame=3;p.lift=1;}
      yield 0.75;
    },
  };
}

// 鍋を返すと次の一口も蘇った後の一口も失う。今あるぶんを熱い汁として使い、空鍋からは吸わない。
function draught(g:Game,s:Errand):ErrandRule {
  const f=s.leader;
  let spot:Point=f;
  for(let i=0;i<20;i++) {
    const p=along(f,i*Math.PI/10,43);
    if(g.zone.fits(p.x,p.y,9) && g.zone.sees(f.x,f.y,p.x,p.y)) {spot=p;break;}
  }
  const pot=s.show('kettle',spot,1);
  const drops:StageProp[]=[];
  let overturned=false, paw=false;
  return {
    id:'kettle',min:0,max:189,cd:8.43,
    when:(g,f)=>!overturned && (f.draughts??DRAUGHTS)>0 && dist(f,pot)<159 &&
      g.zone.sees(f.x,f.y,pot.x,pot.y) && !g.relics.across(f.x,f.y,pot.x,pot.y,5),
    clue:'回避で鍋を蹴倒すと、人狼の吸血を絶てる。顔を突っ込んだ時が狙い目。',
    interrupt(){paw=false;s.hide(...drops);drops.length=0;},
    observe(g) {
      if(overturned)return;
      const f=s.leader,h=g.hero;
      pot.frame=f.draughts??DRAUGHTS;
      if(!pot.frame || h.act?.kind!=='dodge' || dist(h,pot)>24 || !g.zone.sees(h.x,h.y,pot.x,pot.y))return;
      overturned=true;
      pot.frame=4;pot.dir=h.heading;
      f.draughts=0;
      g.fx({k:'tipstew',x:pot.x,y:pot.y});
      g.fx({k:'splash',x:pot.x,y:pot.y,a:pot.dir});
      if(paw && dist(f,pot)<50){
        f.cds.shatter=7;
        stagger(g,f,2.62);
      }
    },
    *run(g,f){
      f.heading=angle(f,pot);
      pose(f,'crouch',0.51);
      yield 0.51;
      if(overturned)return;
      pose(f,'run',0.8);
      for(let i=0;i<48 && dist(f,pot)>22;i++){
        const a=angle(f,pot),p=along(f,a,3.8);
        if(!g.zone.fits(p.x,p.y,7) || g.relics.across(f.x,f.y,p.x,p.y,6))return;
        f.heading=f.moveDir=a;f.x=p.x;f.y=p.y;
        yield 1/60;
        if(overturned)return;
      }
      if(dist(f,pot)>24 || !(f.draughts??DRAUGHTS))return;
      f.heading=angle(f,pot);
      paw=true;
      pose(f,'lap',1.16);
      g.fx({k:'lappot',x:pot.x,y:pot.y});
      yield 1.16;
      paw=false;
      const a=face(g,f),area=arc(f.x,f.y,a,142,1.34);
      pose(f,'howl',1.89,0.83);
      g.tell(f,area,0.93,false,false,'rot');
      yield 0.72;
      f.draughts=Math.max(0,(f.draughts??DRAUGHTS)-1);
      for(let i=0;i<15;i++){
        const p=s.show('drip',f,23,a+((7*i)%15-7)*0.089);
        p.frame=i%3;drops.push(p);
      }
      g.fx({k:'spitbroth',x:f.x,y:f.y});
      for(let i=1;i<=11;i++){
        drops.forEach((p,j)=>{
          const t=i/11,end=along(area,p.dir,t*(138-(j%5)*20));
          p.x=end.x;p.y=end.y;p.lift=(1-t)*(23+43*t);
        });
        yield 0.02;
      }
      foeStrike(g,f,area,dmgOf(f)*1.22,'taint',{slow:1.4});
      yield 0.89;
    },
  };
}
