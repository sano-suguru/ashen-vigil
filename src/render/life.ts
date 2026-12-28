// 構えと足元を残し、体力と特性を同じ頭上に置く。数字は空いた所だけを使う。
import type { Game } from '../game/game';
import type { Foe } from '../game/types';
import { GIANTS } from '../game/giants';
import { escort } from '../game/champions';
import { badge, BADGE_SIZE, crownHeight } from './badges';
import type { Camera } from './camera';
import type { Block } from './numbers';
import type { Scene } from './scene';

type Surface = Pick<Scene, 'fillRect' | 'fillStyle'> & {canvas: {width: number; height:number}};
type Position = { x: number; y: number };
type Subject = Position & { hp: number; max: number };
type Protected = Block & { id: number };
type Memory = { frame: number; tick: number; step: number; hold: number };

export class LifeBars {
  // 同じ集団が擦れ合う間は先に読めていた棒を残す。別の個体には表示位置を引き継がない。
  private readonly last = new WeakMap<object, Memory>();
  private frame = 0;

  draw(g: Game, cam: Pick<Camera, 'zoom' | 'toScreen' | 'flatY'>, o: Surface, dpr: number, reading?: number): Block[] {
    const frame = ++this.frame, tick = g.tick, scale = cam.zoom;
    const q = Math.max(1, Math.round(scale * 0.7)), k = Math.max(1, Math.round(dpr)), size = BADGE_SIZE*k;
    const avoid: Protected[] = [], taken: Block[] = [];
    function protect(owner: Position, z: number, width: number, height: number, id=-1): void {
      const p = cam.toScreen(owner.x,owner.y,z);
      avoid.push({id,x:p.x,half:width*scale,top:p.y-height*scale,bottom:p.y});
    }
    if (g.hero.dead<=0) protect(g.hero,g.hero.z,9,33);
    // 引いて見渡した時も、一度に読む数は画面幅で決める。強敵と照準先の表示は削らない。
    const limit = Math.min(18,Math.max(11,Math.round(o.canvas.width/(dpr*64))));
    const readingHead = (f:Foe) => f.id===reading;
    const previous = (s:Subject) => {
      const m = this.last.get(s);
      return m && m.frame===frame-1 && tick>=m.tick && tick-m.tick<16 ? m : undefined;
    };
    function priority(f:Foe) {
      const near = Math.hypot(f.x-g.hero.x,f.y-g.hero.y);
      return (readingHead(f)?100:0) + 12*f.rank + (GIANTS[f.kind]?8:0) + (f.state==='act'?1:0) +
        (f.hp<f.max*0.22?5:0) + ((previous(f)?.step??-1)>=0?2:0) + (f.hitT>0?2:0) - Math.min(2,near/148);
    }
    const foes: { f:Foe; rank:number }[] = [];
    for (const f of g.foes) {
      if (f.hidden || f.state==='dead' || f.state==='sleep') continue;
      if (f.rank===3) {
        protect(f,f.z,1.7*f.r,70);
        continue;
      }
      if (f.state==='act' && f.poseT<=f.poseHit+0.1) protect(f,f.z,f.r+1,crownHeight(f)-f.z-3,f.id);
      if (f.hp<f.max || f.rank) foes.push({f,rank:priority(f)});
    }
    const place = (s: Subject, z: number, width: number, height: number, color: string, f?: Foe): void => {
      const at = cam.toScreen(s.x,s.y,z), x=Math.round(at.x);
      if (at.y<0 || x<-30 || x>o.canvas.width+30 || at.y>o.canvas.height+24*k) return;
      const badges = f?.traits.length ?? 0, half = Math.ceil(Math.max(width*q,badges*size)*0.5)+q;
      const m = previous(s);
      if (m && m.step<0 && tick<m.hold && !(f && readingHead(f))) {
        m.frame=frame; m.tick=tick;
        return;
      }
      if (taken.length>=limit && !(f && (readingHead(f) || f.rank || GIANTS[f.kind]))) {
        if (m && m.step>=0) this.last.set(s,{frame,tick,step:-1,hold:tick+7});
        return;
      }
      // 横へずらすと隣の敵の印に見える。上げられるのは棒一本の厚みまで。
      const first = m?.step===1 ? 1 : 0;
      for (let i=0;i<2;i++) {
        const step = i ? 1-first : first, y=Math.round(at.y)-step*5*q;
        const top=y-q-(badges?size+k:0), bottom=y+(height+1)*q;
        const blocks = (p:Block) => Math.abs(p.x-x)<p.half+half && top<p.bottom && bottom>p.top;
        if (top<0 || avoid.some(p=>p.id!==f?.id && blocks(p)) || taken.some(blocks)) continue;
        taken.push({x,half,top,bottom});
        this.last.set(s,{frame,tick,step,hold:0});
        const X=x-width*q/2;
        o.fillStyle = 'rgba(12,10,10,0.75)'; o.fillRect(X-q,y-q,(width+2)*q,(height+2)*q);
        o.fillStyle = 'rgba(70,28,24,0.9)'; o.fillRect(X,y,width*q,height*q);
        o.fillStyle = color; o.fillRect(X,y,Math.max(0,Math.round(width*s.hp/s.max))*q,height*q);
        if (f && badges) marks(o,g,f,Math.round(x-badges*size*0.5),y-q-size,k);
        return;
      }
      this.last.set(s,{frame,tick,step:-1,hold:tick+7});
    };
    foes.sort((a,b)=>b.rank-a.rank || cam.flatY(b.f.x,b.f.y)-cam.flatY(a.f.x,a.f.y));
    for (const {f} of foes) {
      const w=GIANTS[f.kind]?42:f.rank===2?30:f.rank===1?22:16;
      place(f,crownHeight(f),w,f.rank?3:2,f.rank?'#d8953f':'#c9553d',f);
    }
    // 灯の残りは画面上端にも出る。灯の下で戦う人や、傍で構えた敵の頭は隠さない。
    if (g.horde && g.horde.hp<g.horde.max) place(g.horde,52,40,4,'#f0c060');
    for (const a of g.allies) if (a.kind!=='decoy' && a.hp<a.max) place(a,34,16,2,'#8fae74');
    if (g.zone.id==='home') {
      const posts=g.structs.filter(b=>b.hp>0 && (b.hitT>0 || g.horde && b.hp<b.max*0.6));
      posts.sort((a,b)=>Number(b.hitT>0)-Number(a.hitT>0) || a.hp/a.max-b.hp/b.max);
      for(const b of posts) place(b,26,20,2,'#a9a08c');
    }
    return taken.concat(avoid);
  }
}

function marks(o:Surface,g:Game,f:Foe,x:number,y:number,k:number):void {
  const size=BADGE_SIZE*k;
  for(const id of f.traits) {
    const spent = id==='drinking' && (f.draughts===0 || f.cds.drinking>0) ||
      id==='hard' && f.cds.shatter>0 || id==='calling' && !!f.cds.called && !(f.cds.calling>0) ||
      id==='warded' && !escort(g,f);
    badge(o,id,x,y,k,spent);
    if (id==='calling' && f.cds.calling>0) {
      o.fillStyle='#ffe8af';
      o.fillRect(x,y-k,Math.ceil(size*f.cds.calling/0.9),k);
    }
    x+=size;
  }
}
