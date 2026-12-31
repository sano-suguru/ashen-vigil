// 水門と修道院の舟着きにいる鰻。頭は通れる岸を這い、背は浅瀬にも残る。
// 節ごとに別の敵を立てると、貫通や一薙ぎで同じ鰻に何度も傷が入る。一体の骨格だけを動かす。
import type { Game } from './game';
import type { Foe, Hit } from './types';
import { angle, along, dist, type Point } from './passages/company';
import { circle, foeStrike, handReach, line, stagger } from './combat';
import { dmgOf, face, pose, type FoeDef } from './foes';

export interface Vertebra extends Point {
  a: number; r: number; lift: number;
}
const allowed = (g:Game,a:Point,b:Point) =>
  !g.zone.blocksShot(b.x,b.y) && g.zone.sees(a.x,a.y,b.x,b.y) &&
  (!g.relics.walls.length || !g.relics.across(a.x,a.y,b.x,b.y));

function unfurl(g:Game,f:Foe,n:number,step:number) {
  let best=0, toward=f.heading+Math.PI;
  for (let i=0;i<16 && best<n;i++) {
    const a=f.heading+Math.PI+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8;
    let j=0;
    for (;j<n;j++) if (!allowed(g,f,along(f,a,(j+1)*step))) break;
    if (j>best) { best=j; toward=a; }
  }
  f.spine=Array.from({length:n},(_,j)=>({
    ...along(f,toward,Math.min(j+1,best)*step), a:toward,
    r:f.scale*(5.8-3.2*(j/n)**2), lift:0,
  }));
}

export function followEel(g:Game,f:Foe): void {
  if (f.state==='dead' || (f.spine && (f.state==='sleep' || !f.pace))) return;
  const step=6.8*f.scale, n=f.hunt==='greateel'?12:8;
  if (!f.spine) unfurl(g,f,n,step);
  const joints=f.spine!;
  let prev:Point=f, a=f.heading+Math.PI;
  const live=f.cds.live>0;
  if (live && Math.abs(dist(f,joints[0])-step)<0.6) return;
  // 頭の振りと同じ時刻から節をたわませる。眠り・時止め・放電の準備では一緒に止まる。
  const phase = f.swim = f.walk * 4.6 + g.tick * 0.088;
  // 一節ごとの曲がりを制限し、振り返っても頭と尾が一度に入れ替わらないようにする。
  for(let i=0;i<joints.length;i++){
    const q=joints[i], u=i/joints.length;
    const driven=f.state==='stagger'?0.03:f.moving||f.pose==='surge'?0.18:0.11;
    const wave=driven*Math.sin(phase - i*0.99);
    const delta=(angle:number)=>Math.atan2(Math.sin(angle), Math.cos(angle));
    const trail=angle(prev,q);
    // 頭が急に逆を向いても、一刻に曲げられる角度だけたわませる。
    const toward=delta(a-q.a);
    const pull=delta(trail-q.a);
    const turn=Math.min(0.22, Math.max(-0.22, 0.66*pull + 0.21*toward + wave));
    const dir=q.a+turn;
    let target:Point | undefined;
    // 在来の地形に沿って巻く。壁際で先の節が動けなければ少し縮める。
    for (const off of [0,0.39,-0.39,0.82,-0.82,1.23,-1.23]) {
      const b=along(prev,dir+off,step);
      if (allowed(g,prev,b)) { target=b; break; }
    }
    if (target) a=angle(prev,target);
    else target=prev;
    q.x=target.x; q.y=target.y; q.a=a;
    q.lift=f.state==='stagger'?0:(0.5+0.5*Math.cos(g.tick*0.15-i*0.87))*(1.2+u);
    prev=q;
  }
}

/** 大鰻が放電する前だけ、腹の芯が白くなる。胴の他の部分は頭と同じ威力で通る。 */
export function flank(f: Foe, touches: (q: Vertebra) => boolean): Vertebra | undefined {
  if (!f.spine) return;
  if (f.cds.live>0) for (const i of [4,3,5]) if (touches(f.spine[i])) return f.spine[i];
  for (const q of f.spine) if (touches(q)) return q;
}

export function sideHit(g:Game,f:Foe,hit:Hit,part:Vertebra): Hit {
  const core=f.spine?.[4];
  const impact = { x:part.x, y:part.y, z:part.lift + part.r * 0.76 };
  if (f.cds.live>0 && core && f.immune<=0 && Math.abs(f.spine!.indexOf(part)-4)<=1 && !hit.hazard && !hit.far) {
    g.fx({k:'short',x:core.x,y:core.y,z:6});
    stagger(g,f,2);
    f.cds.shatter=4.4;
    return { ...hit, impact, dmg:hit.dmg*1.38 };
  }
  return { ...hit, impact };
}

export function mudEel(): FoeDef {
  return {
    name:'泥鰻', hp:85, dmg:15, speed:84, r:8, poise:48, ai:'melee', near:32, sound:'flesh', xp:1.8,
    weak:{ cut:0.31, pierce:0.12, taint:-0.29 },
    moves:[
      { id:'jaw',min:0,max:52,cd:2.9,*run(g,f){
        const a=face(g,f), at=along(f,a,31), area=circle(at.x,at.y,28);
        pose(f,'attack',1.38,0.61);
        g.held(f,area,0.61,'water');
        yield 0.61;
        const jaw = along(f, a, 31);
        const got=foeStrike(g,f,circle(jaw.x, jaw.y, 28),dmgOf(f),'pierce',{push:-144,slow:0.62,reaches:handReach(g,f)});
        g.fx({k:'jaw',x:f.x,y:f.y,a,n:+got});
        yield 0.77;
      } },
      // 貫く瞬間まで顎を上げたまま滑り、振り向くまで脇が空く。
      { id:'breach',min:32,max:230,cd:4.9,*run(g,f){
        const d=face(g,f), n=Math.min(234,dist(f,g.targetOf(f))+46);
        let reach=0;
        for(;reach+4<=n;reach+=4) {
          const p=along(f,d,reach+4);
          if(!g.zone.fits(p.x,p.y,7) || !allowed(g,f,p)) break;
        }
        if(reach<20) { yield 0.12; return; }
        const trace=g.held(f,line(f.x,f.y,d,reach,14),0.77,'water');
        trace.stay=reach/240;
        pose(f,'coil',0.77);
        g.fx({k:'backwash',x:f.x,y:f.y});
        yield 0.77;
        let got=false;
        pose(f,'surge',reach/240);
        for(let j=0;j<reach;j+=4){
          const p=along(f,d,4);
          if (!g.zone.fits(p.x,p.y,7) || !allowed(g,f,p)) break;
          f.x=trace.x=p.x; f.y=trace.y=p.y; trace.r=reach-j;
          f.walk+=0.16;
          if (!got) got=foeStrike(g,f,circle(p.x,p.y,14),dmgOf(f)*1.21,'pierce',{push:161,reaches:handReach(g,f)});
          if (!(j%24)) g.fx({k:'splash',x:p.x,y:p.y,a:d});
          yield 1/60;
        }
        g.tells=g.tells.filter(t=>t!==trace);
        pose(f,'rest',1.14);
        yield 1.14;
      } },
    ],
  };
}
