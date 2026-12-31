// 都でまだ役目を果たす一団。誰の傷を引き受けるか、何が音に乗るか、どの手が印璽を持つか。
import { inShape, stagger } from '../combat';
import type { Game } from '../game';
import { wound } from '../paths/wayside';
import { along, dist, type Action, type Company, type Trace } from './company';

function pledge(g:Game,c:Company): Action {
  c.place(g,c.retinue[0],44,0);
  c.place(g,c.retinue[1],5,59);
  c.place(g,c.retinue[2],6,-62);
  return {
    clue:'僧が膝をついたら、背中の白い輪へ。従者の一撃を肩代わりする。',
    tick(g) {
      const f=c.leader;
      if(f.hp<=0 || f.state!=='act' || f.pose!=='kneel' || !(f.cds.vow>0)) { c.marks.length=0;return; }
      const dir=f.heading+Math.PI;
      // 壁を背負って祈る時は、足の入る側へ半歩ずらす。
      if(c.marks.length && dist(c.marks[0],f)<60 && dist(c.marks[0],f)>18)return;
      for(const step of [39,27])for(const d of [0,0.4,-0.4,0.83,-0.83,1.23,-1.23]) {
        const p=along(f,dir+d,step);
        if(!g.zone.fits(p.x,p.y,8) || !g.zone.sees(f.x,f.y,p.x,p.y))continue;
        c.marks[0]={...p,dir:dir+d,kind:'vigil',v:0};
        g.fx({k:'kneel',...p});
        return;
      }
      c.marks.length=0;
    },
    intercede(g,from) {
      const f=c.leader,p=c.marks[0],h=g.hero;
      if(!p || f.hp<=0 || f.state!=='act' || !(f.cds.vow>0) || from===f ||
        dist(h,p)>25 || !g.zone.sees(h.x,h.y,f.x,f.y))return false;
      c.marks.length=0;
      stagger(g,f,1.86);
      for(const q of c.retinue)q.cds.shelter=0;
      g.fx({k:'ward',x:h.x,y:h.y});
      g.fx({k:'vow',x:f.x,y:f.y,r:38});
      wound(g,f,from,61,'blunt',86,24);
      return true;
    },
  };
}

function score(g:Game,c:Company): Action {
  c.place(g,c.retinue[0],-30,65);
  c.place(g,c.retinue[1],64,-45);
  let duration=0, preview=0;
  function clear() { preview=duration=0;c.marks.length=0; }
  return {
    clue:'金縁の楽譜が一枚、音に舞う。鳴り終えた列へ踏み込めば奪える。',
    tick(g,dt) {
      const f=c.leader,h=g.hero;
      if (duration>0) {
        const p=c.marks[0];
        duration-=dt;
        p.lift=3+Math.min(1,(1.65-duration)*6)*Math.sqrt(Math.max(0,duration))*14;
        p.v=1+Math.floor(duration*11)%4;
        if (duration<=0) { clear();return; }
        // 列で打たれ、楽譜の上へ押し戻された分だけでは拾わない。
        if(h.dead>0 || !(h.moving || h.act?.kind==='dodge') || dist(p,h)>21 || !g.zone.sees(h.x,h.y,p.x,p.y))return;
        if(f.hp>0 && f.state!=='sleep')stagger(g,f,1.89);
        g.fx({k:'page',x:p.x,y:p.y});
        c.secure(g,p);
        return;
      }
      if (preview && g.tells.some(t=>t.id===preview))return;
      clear();
      if(f.hp<=0 || f.state!=='act' || f.pose!=='call')return;
      // 楽譜は実際に音の通る床からしか舞い上がらない。石壁で先の一列が詰まれば次の管を待つ。
      for(const t of g.tells) {
        if(t.foe!==f.id || t.shape!=='line' || t.omen!=='holy' || t.r<48)continue;
        const mid=Math.min(t.r-11,Math.max(68,Math.min(165,dist(t,h))));
        for (let r=0;r<156;r+=13) for(const sign of [1,-1]) {
          const s=mid+sign*r;
          if(s<33 || s>t.r-10)continue;
          const p=along(t,t.dir,s);
          if(!g.zone.fits(p.x,p.y,9) || !g.zone.sees(h.x,h.y,p.x,p.y))continue;
          preview=t.id;
          c.marks[0]={...p,kind:'folio',v:0,dir:t.dir};
          return;
        }
      }
    },
    impact(g,f,s) {
      const p=c.marks[0];
      if(f!==c.leader || !preview || !p || duration>0 || s.shape!=='line' ||
        !inShape(s,p.x,p.y,0) || !g.zone.sees(s.x,s.y,p.x,p.y))return;
      duration=1.65;
      p.lift=3; p.v=1;
      g.fx({k:'page',x:p.x,y:p.y});
    },
    fall(_g,f){ if(f===c.leader && duration<=0)clear(); },
  };
}

function thieves(g:Game,c:Company): Action {
  for(const [i,q] of c.retinue.entries())c.place(g,q,66-Math.abs(i-2)*24,41*(i-2));
  let hand=1+((g.day+g.zone.seed)>>>0)%(c.group.length-1), to=0, time=0, flight=0;
  const owner=c.group[hand];
  const ring:Trace={kind:'signet',x:owner.x,y:owner.y,lift:13,dir:c.dir,v:0};
  c.marks.push(ring);
  function bind(p:{x:number;y:number}){
    ring.x=p.x;ring.y=p.y;ring.lift=13;ring.v=0;
  }
  return {
    clue:'五つの手が一つの指輪を奪い合う。渡し切る前に、指輪をはめた手を潰せ。',
    tick(g,dt) {
      const f=c.group[hand];
      bind(f);
      if(f.hp<=0){ring.lift=3;return;}
      if(!to) {
        if(f.state==='sleep' || g.hero.dead>0 || (time+=dt)<2.7)return;
        // 次に飛ぶ手を最後の瞬間まで見ていられる距離に限る。塀の向こうへは渡さない。
        let best=23;
        for(let i=1;i<c.group.length;i++) {
          const q=c.group[i],d=dist(q,f);
          if(q.hp<=0 || i===hand || d<=best || d>126 || !g.zone.sees(f.x,f.y,q.x,q.y))continue;
          best=d;to=i;
        }
        if(!to){time=2.35;return;}
        flight=0;
        g.fx({k:'tossring',x:f.x,y:f.y});
      }
      const q=c.group[to];
      if(q.hp<=0 || !g.zone.sees(f.x,f.y,q.x,q.y) || dist(q,f)>168) {
        to=0;time=1.2;return;
      }
      flight+=dt;
      if(flight>=0.95) {
        hand=to;to=time=0;bind(q);
        g.fx({k:'tossring',x:q.x,y:q.y});
        return;
      }
      // 投げる前の光を溜め、山を描く間は元の手を狙ってよい。
      const t=Math.max(0,(flight-0.5)/0.45);
      ring.v=t?2:1;
      ring.lift=14+Math.min(1,flight*4)*4+4*t*(1-t)*27;
      ring.x+=(q.x-f.x)*t;ring.y+=(q.y-f.y)*t;
    },
    fall(g,f) {
      if(f!==c.group[hand])return;
      for(const q of c.retinue) if(q.hp>0) {c.signal(g,q);stagger(g,q,2.32);}
      g.fx({k:'tossring',x:f.x,y:f.y});
      c.secure(g,f);
    },
  };
}

export function cityParty(g:Game,c:Company): Action | undefined {
  switch(c.leader.kind) {
    case 'penitent':return pledge(g,c);
    case 'organ':return score(g,c);
    case 'wraith':return thieves(g,c);
  }
}
