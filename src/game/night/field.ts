import type { Game } from '../game';
import { charge, dmgOf, face, pose } from '../foes';
import { circle, foeStrike, line, stagger } from '../combat';
import { along, angle, dist, type Point } from '../passages/company';
import type { Errand, ErrandRule, StageProp } from './errand';

// 人のいる方へ手を振る。一拍待って背を向ければ、何もない道へ灯が戻る。
function lampless(s: Errand): ErrandRule {
  const lamps = s.escorts.map(f => s.show('rushlight', f, 14));
  let wave = 0;
  return {
    id:'beckon', min:0, max:244, cd:6.6,
    clue:'夜番が手を振る。呼ばれたら背を向けるか、懐へ入る。',
    observe(g) {
      for (const [i,p] of lamps.entries()) {
        const q = s.escorts[i], side = along(q,q.heading,6,5);
        p.x = side.x; p.y = side.y;
        p.lift = 13 + 1.4*Math.sin(g.tick/12+i);
        p.opacity = q.hp <= 0 || q.hidden || q.state === 'rise' ? 0 : wave ? 1 : 0.66;
        p.frame = Math.floor(g.tick/5+i)%3;
      }
    },
    interrupt() { wave = 0; },
    *run(g,f) {
      wave = 1;
      face(g,f); pose(f,'beckon',1.3);
      g.fx({k:'beckon',x:f.x,y:f.y});
      for (let i = 0; i < 13; i++) { face(g,f); yield 0.1; }
      const h = g.hero;
      wave = 0;
      if (dist(h,f) < 39 || Math.cos(h.aim - angle(h,f)) < -0.08 || !g.zone.sees(h.x,h.y,f.x,f.y)) {
        g.fx({k:'snuff',x:f.x,y:f.y,z:18});
        for (const q of s.escorts) if (q.hp > 0 && q.state !== 'sleep') stagger(g,q,1.1);
        stagger(g,f,1.7);
        return;
      }
      // 応えた場所に灯が落ちる。一度印が付いた後は、向きではなく足で外せる。
      const mark = circle(h.x,h.y,42);
      pose(f,'attack',1.42,0.89); g.tell(f,mark,0.89,false,false,'shadow');
      yield 0.89;
      foeStrike(g,f,mark,dmgOf(f)*1.27,'taint',{slow:1.1});
      g.fx({k:'blast',x:mark.x,y:mark.y,r:42,type:'taint'});
      yield 0.53;
    },
  };
}

// 横へかわして、引きずられている空荷を踏む。荷車のように壁に当てる必要はない。
function panniers(s: Errand): ErrandRule {
  const bag = s.show('pannier',s.leader,20);
  let left = false;
  return {
    id:'strap', min:0, max:250, cd:7.5,
    clue:'馬が走り出すと空荷が落ちる。革紐が張っているうちに、荷を踏む。',
    observe(g) {
      const h = g.hero, f = s.leader;
      if (!left) {
        const pos = along(f,f.heading,-7,1);
        bag.x=pos.x; bag.y=pos.y; bag.dir=f.heading;
        bag.opacity=f.state==='rise'?0:1;
        bag.frame=0; bag.lift=19+Math.sin(f.walk*11);
      } else {
        const taut = dist(bag,f) > 43;
        bag.frame = taut ? 2 : 1;
        if (taut && h.z < 6 && dist(bag,h) < 25 && g.zone.sees(h.x,h.y,bag.x,bag.y)) {
          g.fx({k:'strapbreak',x:bag.x,y:bag.y});
          f.cds.shatter=6;
          stagger(g,f,2.9);
        }
      }
    },
    interrupt() { left = false; delete bag.tie; },
    *run(g,f) {
      // 先に外れた箱を見せてから駆ける。途中でよろめいた時は、残った紐では転ばせない。
      for (const t of charge(g,f,{wind:0.92,dist:189,speed:292,w:15,dmg:1.1,pose:'brace',rec:1.5,heavy:true})) {
        if (!left && f.pose==='run') {
          left=true; bag.lift=1; bag.dir=f.heading;
          bag.tie=f; bag.height=18;
          g.fx({k:'cargo',x:bag.x,y:bag.y});
        }
        yield t;
      }
    },
  };
}

const setDown = (g:Game, p:Point, r=6) => g.zone.near(p.x,p.y,r,50);

function balance(s: Errand): ErrandRule {
  let plates:StageProp[] = [];
  return {
    id:'scales',min:0,max:189,cd:8.6,
    clue:'二枚の秤皿。重い方に分銅が落ちる。屍騎士も一人に数える。',
    interrupt() { s.hide(...plates); plates=[]; },
    *run(g,f) {
      const d=face(g,f), h=g.hero;
      const a=setDown(g,along(f,d,-18)), b=setDown(g,along(f,d,Math.min(195,Math.max(77,dist(f,h)))));
      if (dist(a,b)<81) { yield 0.32; return; }
      const l=s.show('pan',a), r=s.show('pan',b);
      const beam=s.show('beam',along(a,d,dist(a,b)/2),24,d);
      plates=[l,r,beam];
      const weight=(p:Point) => [h,...g.allies,...g.foes].filter(v=>v.hp>0 && dist(p,v)<=38 && !('z' in v && v.z>9)).length;
      let diff = 0;
      pose(f,'guard',1.88); f.guard=0.58;
      for (let i=0;i<18;i++) {
        diff=weight(l)-weight(r);
        l.frame=diff>0?2:diff<0?0:1;
        r.frame=2-l.frame; beam.frame=l.frame;
        if (!i || !(i%6)) g.fx({k:'weigh',x:beam.x,y:beam.y,n:diff});
        yield 0.1;
      }
      f.guard=0;
      if (!diff) {
        f.cds.shatter=4; stagger(g,f,1.7); return;
      }
      const at=diff>0?l:r, hit=circle(at.x,at.y,40);
      f.heading=angle(f,at); pose(f,'sweep',1.52,0.88);
      g.tell(f,hit,0.88,false,false,'chain');
      const block = s.show('weight', at, 48);
      plates.push(block);
      for (let i=1;i<=22;i++) {
        block.lift=48 - 47*(i/22)**3;
        yield 0.04;
      }
      g.fx({k:'thud',x:at.x,y:at.y,r:40});
      foeStrike(g,f,hit,dmgOf(f)*1.25,'blunt',{push:160,heavy:true});
      for (const q of [f,...s.escorts]) if (q.hp>0 && dist(q,at)<=40+q.r) {
        q.cds.shatter=6; stagger(g,q,2.1);
      }
      yield 0.64;
    },
  };
}

// 花冠は初めの持ち主のそばに置かれたまま。二度目には、倒れた場所でなく花冠の下から戻る。
function groom(g:Game, s:Errand): ErrandRule {
  let at: Point = s.home;
  for (let i=0;i<12;i++) {
    // 風車の東側、水車の手前。夜を迎えた時の主人公の向きでは決めない。
    const p = along(s.home,0.42+i*Math.PI/6,58);
    if (g.zone.fits(p.x,p.y,7) && g.zone.sees(p.x,p.y,s.leader.x,s.leader.y)) { at=p; break; }
  }
  const crown=s.show('wreath',at);
  let veil:StageProp|undefined;
  return {
    id:'vow',min:0,max:216,cd:8.2,
    clue:'白い花冠を間に入れると、婿は剣を下ろす。花の下で鎧が鳴る。',
    returnTo() { crown.frame=1; return crown; },
    interrupt() { if (veil) { s.hide(veil); veil=undefined; } },
    *run(g,f) {
      const h=g.hero;
      veil = s.show('veil',f,22);
      veil.tie=crown;
      pose(f,'guard',1.68);
      let d=0;
      for (let i=0;i<16;i++) {
        d=face(g,f);
        const ahead=(crown.x-f.x)*Math.cos(d)+(crown.y-f.y)*Math.sin(d);
        const dx=crown.x-f.x-Math.cos(d)*ahead, dy=crown.y-f.y-Math.sin(d)*ahead;
        const covered=ahead>=0 && ahead<dist(f,h)+4 && dx*dx+dy*dy<23*23;
        veil.frame=covered?1:0; veil.x=f.x; veil.y=f.y;
        if (covered && i>=4 && g.zone.sees(f.x,f.y,crown.x,crown.y)) {
          f.cds.shatter=6; f.heading=angle(f,crown);
          g.fx({k:'garland',x:crown.x,y:crown.y});
          stagger(g,f,2.6); return;
        }
        yield 0.1;
      }
      const strike=line(f.x,f.y,d,Math.min(242,dist(f,h)+43),17);
      pose(f,'reap',1.68,0.84); g.tell(f,strike,0.84,false,false,'bone');
      yield 0.84;
      if (g.zone.sees(f.x,f.y,h.x,h.y))
        foeStrike(g,f,strike,dmgOf(f)*1.16,'cut',{push:-183});
      g.fx({k:'foeswing',x:f.x,y:f.y,a:d,r:54,n:1.45,type:'cut',text:f.kind});
      yield 0.84;
    },
  };
}

export function fieldErrand(g: Game, scene: Errand): ErrandRule | undefined {
  switch (scene.task.id) {
    case 'nolantern': return lampless(scene);
    case 'mule': return panniers(scene);
    case 'scales': return balance(scene);
    case 'suitor': return groom(g,scene);
  }
}
