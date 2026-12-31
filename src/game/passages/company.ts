// 足跡を残した一団。通常の行動や技に、その一団がそこへ来た理由だけを加える。
// 当日の構成は roam.ts で再現する。ここで持つのは、目の前の戦闘が終われば消える位置と合図。
import type { Zone } from '../../world/zone';
import type { Game } from '../game';
import type { Foe, Hit, Shot } from '../types';
import type { Sighting } from '../roam';
import type { Shape } from '../combat';
import { prize } from '../death';
import { roomInPack } from '../formation';

export interface Point { x:number; y:number }
export const dist = (a:Point,b:Point) => Math.hypot(a.x-b.x, a.y-b.y);
export const angle = (a:Point,b:Point) => Math.atan2(b.y-a.y,b.x-a.x);
export const along = (p:Point,d:number,step:number,side=0): Point =>
  ({ x:p.x+Math.cos(d)*step-Math.sin(d)*side, y:p.y+Math.sin(d)*step+Math.cos(d)*side });

// 近くの小物は通れるものでも、仕掛けに重なる。カメラが一周しても見分けられる空間を取る。
export function furniture(z:Zone, p:Point) {
  return [...z.pots,...z.props.filter(q=>!q.flat&&!q.hidden&&/gravestone|rock|tree|barrel|chest|cart/.test(q.kind))]
    .filter(q=>dist(q,p)<212);
}

export type Trace = Point & { dir:number; kind:string; v:number; lift?:number };
export interface Action {
  clue: string;
  tick?(g:Game, dt:number): void;
  blow?(g:Game, s:Shape, hit:Hit, shot?:Shot): void;
  shot?(g:Game, f:Foe, shot:Shot): void;
  fall?(g:Game, f:Foe): void;
  crash?(g:Game, f:Foe): void;
  impact?(g:Game, f:Foe, s:Shape): void;
  intercede?(g:Game, from:Foe): boolean;
  loose?(g:Game, f:Foe): void;
  intercept?(g:Game, shot:Shot): 'caught' | 'turned' | undefined;
}

export class Company {
  readonly marks: Trace[] = [];
  readonly cords: { a:Point; b:Point; z:number; iron?:boolean }[] = [];
  readonly dir: number;
  readonly traces: Trace[] = [];
  rule?: Action;
  noticed = false;
  finished = false;
  constructor(g:Game, readonly sight:Sighting, readonly group:Foe[]) {
    // 入り口へ続く一番長く通れる筋。屋内では壁を越えず、屋外でも森の奥へ続く印は描かない。
    const f=this.leader;
    const outside = g.foes.filter(q => !group.includes(q));
    const start=g.zone.near(sight.x,sight.y,8,82);
    if (g.zone.fits(start.x,start.y,8) && roomInPack(outside,f,start.x,start.y)) {
      f.x=f.homeX=start.x; f.y=f.homeY=start.y;
    }
    const toward=angle(f,g.zone.mark('in')), z=g.zone;
    const line=sight.group.lead==='hanged', center={x:f.x,y:f.y};
    const clutter=line ? furniture(z,center) : [];
    let best=-Infinity, length=0,dir=toward, wide=false;
    // 沼の鈴は両端の杭と脇を通る足の幅が要る。狭い橋や岩陰なら、同じ一団を置ける範囲で前後にずらす。
    // 足跡を見つけてから追う相手。先に道を占めている群れの中に隊長や獣を隠さない。
    function search(place:Point) {
      if (!roomInPack(outside,f,place.x,place.y)) return;
      for(let i=0;i<24;i++) {
        const d=toward+i*Math.PI/12;
        let m=0;
        for(let s=6;s<=318;s+=6) {
          const q=along(place,d,s);
          if (s<=90 ? !z.fits(q.x,q.y,8) : !z.free(q.x,q.y)) break;
          m=s;
        }
        let width=0;
        if (line && m>=96) for(let side=6;side<=60;side+=6) {
          const a=along(place,d,76,side), b=along(place,d,76,-side);
          if (!z.fits(a.x,a.y,6) || !z.fits(b.x,b.y,6)) break;
          width=side;
        }
        let blocked=0;
        if (line && m>=96) {
          const bag=along(place,d,31), bell=along(place,d,76);
          for(const q of clutter) blocked=Math.max(blocked,30-dist(bag,q),30-dist(bell,q));
        }
        const score=m+(m>=96?850:0)+96*Math.cos(toward-d)+(width>=42?480:0)+width*1.7-dist(place,center)*1.1-blocked*22;
        if(score>best){
          best=score;dir=d;length=m;wide=width>=42 && blocked<=0;
          f.x=f.homeX=place.x;f.y=f.homeY=place.y;
        }
      }
    }
    search(center);
    if (length<96 || line&&!wide) {
      for(let r=16;r<=72;r+=12) {
        for(let i=0;i<18;i++) {
          const p=along(center,i*Math.PI/9,r);
          if(z.fits(p.x,p.y,9) && z.sees(center.x,center.y,p.x,p.y)) search(p);
        }
        if(length>=96 && (!line||wide)) break;
      }
    }
    this.dir = f.heading = f.moveDir = dir;
    for (const q of this.retinue) this.fit(g,q,q);
    for (let i=0;i<length-18;i+=26) {
      const a = i*0.021, p = along(f,dir,i+14,Math.sin(a)*7);
      if (g.zone.free(p.x,p.y)) this.traces.push({ ...p, dir:dir+Math.PI + Math.cos(a)*0.145, kind:sight.group.lead, v:i/26 });
    }
  }

  get leader() { return this.group[0]; }
  get retinue() { return this.group.slice(1); }

  // 合流時の一度だけ。初期配置の見栄えより、全員が同じ側にいて歩けることを優先する。
  place(g:Game, f:Foe, step:number, side:number, facing=this.dir) {
    this.fit(g,f,along(this.leader,this.dir,step,side));
    f.heading=f.moveDir=facing;
  }

  // 物置の向こうや格子の裏に一人だけ取り残されるのを避ける。近い点から探し、足元の幅も通す。
  private fit(g:Game, f:Foe, point:Point) {
    const z=g.zone, lead=this.leader;
    const accepts = (p:Point) => {
      if (!z.fits(p.x,p.y,Math.min(7,f.r)) || !roomInPack(g.foes,f,p.x,p.y)) return false;
      if (!z.sees(lead.x,lead.y,p.x,p.y)) return false;
      const n=Math.ceil(dist(lead,p)/7);
      for(let j=1;j<n;j++) if(!z.fits(lead.x+(p.x-lead.x)*j/n, lead.y+(p.y-lead.y)*j/n,5)) return false;
      f.x=f.homeX=p.x; f.y=f.homeY=p.y;
      return true;
    };
    if (accepts(point)) return;
    for (let r=9;r<=153;r+=9) for (let i=0;i<32;i++) {
      const p=along(point, this.dir + i*Math.PI/16, r);
      if (accepts(p)) return;
    }
  }

  signal(g:Game, f:Foe) {
    delete f.waiting;
    if (f.state==='sleep') g.wake(f);
  }

  // 一騎討ちの立会人などは、戦利品や経験値を産まずに去る。復活待ちの者は消さない。
  dismiss(g:Game, f:Foe) {
    if (f.state==='dead') return;
    g.stopScript(f);
    f.hp=0; f.state='dead'; f.deadT=2;
    g.departures.push(new Departure(g,f));
  }

  rejoin(old:Foe, now:Foe) {
    const j = this.group.indexOf(old);
    if (j>=0) this.group[j]=now;
  }

  tick(g:Game, dt:number) {
    if (this.finished || g.sighting!==this.sight) return;
    if (!this.noticed && dist(g.hero,this.sight)>485 && this.group.every(q=>q.state==='sleep')) return;
    if (!this.noticed && g.hero.dead<=0 && dist(g.hero,this.sight)<375 && (g.zone.sees(g.hero.x,g.hero.y,this.sight.x,this.sight.y)
      || this.traces.some(p=>dist(g.hero,p)<122) || dist(g.hero,this.sight)<223)) {
      this.noticed=true;
      g.note(this.rule?.clue ?? this.sight.group.sign, 'place');
    }
    this.rule?.tick?.(g,dt);
  }

  secure(g:Game, at:Point, level=this.leader.level): void {
    if (g.sighting!==this.sight || this.finished) return;
    this.finished=true;
    claim(g,this.sight,at,level);
  }
}

/** 仕掛けを利用すれば生き残りがいても積み荷を奪える。倒し切っても二度は出ない。 */
export function claim(g:Game, s:Sighting, at:Point, level:number): void {
  if (s!==g.sighting) return;
  (g.cleared[g.zone.id] ??= {})[s.index]=g.day;
  g.sighting=null; g.company=undefined;
  const p=g.zone.near(at.x,at.y,6,78);
  g.dropItem(p.x,p.y,prize(g,level,s.group.find));
  g.dropMat(p.x,p.y,s.group.mat,12+Math.floor(level*0.7));
}

/** 追い払った敵は照準や戦利品の対象からすぐ外す。立会人は背を向け、犬は脇を駆け抜ける。 */
export class Departure {
  private age=0;
  private dir=0;
  private speed=0;
  private delay=0;
  opacity=1;

  constructor(g:Game, readonly foe:Foe) {
    const dog=foe.kind==='dog', away=angle(g.hero,foe);
    this.delay=dog ? 0.05 : 0.26+foe.id%3*0.09;
    this.speed=dog?162:63;
    const toward=away+(dog?(foe.id%2?1.05:-1.05):0);
    let best=-Infinity;
    for(let i=0;i<20;i++) {
      const a=toward+i*Math.PI/10;
      let d=0;
      for(;d<this.speed*1.25;d+=6) {
        const p=along(foe,a,d+6);
        if (!g.zone.fits(p.x,p.y,5)) break;
      }
      const score=d+Math.cos(toward-a)*this.speed*0.7;
      if(score>best) { this.dir=a; best=score; }
    }
  }
  step(g:Game,dt:number): boolean {
    const f=this.foe;
    this.age+=dt;
    if(this.age<this.delay) return true;
    const t=this.age-this.delay;
    this.opacity=Math.max(0,Math.min(1,(1.25-t)*2));
    if(!this.opacity) return false;
    const difference=this.dir-f.heading;
    f.heading+=Math.atan2(Math.sin(difference),Math.cos(difference))*Math.min(1,dt*19);
    const stride=this.speed*dt*Math.min(1,t*9), p=along(f,this.dir,stride);
    f.moving=g.zone.fits(p.x,p.y,5);
    if(f.moving) { f.x=p.x; f.y=p.y; f.moveDir=this.dir; f.walk+=stride/(f.kind==='dog'?37:24); }
    return true;
  }
}
