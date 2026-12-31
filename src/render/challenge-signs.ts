// 持ち物に応える主の動き。地面の危険は通常の予兆が描く。斬ったり先に取ったりできる物は上に姿を残す。
import type { Camera } from './camera';
import type { Scene } from './scene';
import type { Tell } from '../game/types';
import { GLOW, Sheet, cel, turnOf, type P3 } from './cels';
import { BONE, STEEL, knot, twine } from './strikes';
import { flyCel } from './hazards';

type Sign = NonNullable<Tell['sign']>;
const ink = 0x140f0c, oak = [0xc59769,0x90653d,0x563421,0x392417];
const linen = [0xf1dfb5,0xcdb78f,0x93805f,0x463526];

function wheel(s: Sheet,k: number) {
  // 一対の鉄輪の間に楔と樫の輪。進んだ分だけ周を送る。
  const p = (i:number,side:number,r=17):P3 => {
    const a=(i+k/2)*Math.PI/12;
    return [Math.sin(a)*r,side,18+Math.cos(a)*r];
  };
  const sort = Math.cos(s.angle)>=0 ? -1:1;
  for (let i=0;i<24;i++) {
    const a=p(i,4*sort), b=p(i+1,4*sort);
    s.line(a,b,ink,7);
    s.line(a,p(i,-4*sort),i%3 ? oak[3]:STEEL[4],7);
    s.line(a,p(i,-4*sort),i%3 ? oak[1]:STEEL[2],3);
  }
  for (let i=0;i<24;i++) {
    const side=-5*sort, a=p(i,side), b=p(i+1,side);
    if (i%3===0) {
      s.line([0,side,18],a,ink,5);
      s.line([0,side,18],a,oak[1],3);
    }
    s.line(a,b,ink,6);
    s.line(a,b,oak[1],4);
    s.line(p(i,side,19),p(i+1,side,19),a[2]>26?STEEL[1]:STEEL[3],2);
    if (i%3===0) s.put(a,STEEL[1],0,2,2);
  }
  const hub:P3 = [0,-8*sort,18];
  s.line([0,7*sort,18],hub,ink,10);
  s.line([0,6*sort,19],hub,oak[0],6);
  s.put(hub,STEEL[3],0,4);
}

function carve(s:Sheet,sign:Sign,k:number) {
  const f=k/5;
  switch(sign) {
    case 'wheel': wheel(s,k); break;
    case 'knot': {
      const z=7+5*f;
      twine(s,[[-10,0,2],[-4,0,z],[6,0,z+2],[15,0,4]],2.7);
      twine(s,[[0,-8,2],[0,4,z+2],[0,1,z+9],[0,-5,z+2],[0,8,2]],2.3);
      knot(s,[0,0,z+2]);
      for (const a of [-5,5]) s.line([0,0,z+2],[a,a/2,z-6],0xa73522,4,2);
      s.put([1,-1,z+3],0xe8b763,0.17,3);
      break;
    }
    case 'bar': {
      const x = 20*f, z=11;
      s.line([-19,0,z],[x,0,z],ink,11);
      s.line([-19,0,z+1],[x,0,z+1],STEEL[3],7);
      for (const j of [-16,-10,-4]) s.line([x+j,0,z+2],[x+j+2,0,z+2],STEEL[1],8);
      s.line([x,0,z],[x+7,0,z],ink,16,11);
      s.line([x+1,0,z+1],[x+6,0,z+1],STEEL[2],12,8);
      s.line([x+2,0,z+7],[x+7,0,z+3],STEEL[0],2);
      break;
    }
    case 'price': {
      const a = Math.sin(1.04*k)*3;
      twine(s,[[0,0,24],[7,a,21],[11,a,14]],0.85);
      s.line([11,a,16],[13,a,4],ink,9);
      s.line([11,a,16],[13,a,4],linen[1],7);
      s.line([12,a,13],[13,a,7],0x80261b,2);
      s.put([11,a,16],0x6d5037,0,2);
      break;
    }
    case 'rest': {
      for (const i of [-1,1]) for (let u=0;u<9;u++) {
        const p=(v:number):P3 => [Math.cos(v*0.19-0.76)*i*23,Math.sin(v*0.19-0.76)*23,2];
        s.line(p(u),p(u+1),0x1d2125,5);
        s.line(p(u),p(u+1),u===k+1 ? 0xe7dab4 : 0xa8bac3,2);
      }
      break;
    }
    case 'silk': {
      const z=14+f*5;
      for (let i=-2;i<=2;i++) {
        const a:P3=[i*6,-6,4], b:P3=[-i*2,0,z-i*i], c:P3=[i*5,8,2];
        s.line(a,b,0x675f40,3,1); s.line(b,c,linen[1],2);
        s.line(a,b,linen[0],1);
      }
      s.line([0,0,z],[17,0,5],linen[0],2,1); knot(s,[0,0,z-1]);
      break;
    }
    case 'flask': {
      const z=6+3*f;
      s.line([-7,0,z+2],[4,0,z],ink,15,10);
      s.line([-7,0,z+3],[4,0,z+1],0x985434,12,7);
      s.line([4,0,z+1],[10,0,z-2],ink,7);
      s.line([4,0,z+1],[10,0,z-2],0xa86535,4);
      s.line([-5,0,z+5],[2,0,z+5],0xe9b571,2);
      s.line([10,0,z-2],[13,0,0],0xfccd6c+GLOW,2,1);
      break;
    }
    case 'plank': {
      for (const j of [-1,1]) {
        s.line([j*14,-24,0],[j*14,24,0],ink,6);
        s.line([j*14,-24,1],[j*14,24,1],oak[1],3);
      }
      for (let i=-2;i<=2;i++) {
        const u=i*8, drop=i===1?f*12:i===0?-f*6:0;
        s.line([-21,u,2],[21,u,2+drop],ink,9);
        s.line([-20,u,3],[20,u,3+drop],oak[(i+5)%3],6);
        for (const x of [-14,14]) s.put([x,u,3+drop*(x+20)/40],STEEL[3],0,2);
      }
      break;
    }
    case 'cage': {
      for (const j of [-1,1]) for (let i=0;i<4;i++) {
        const p:P3=[-8,j*(3+i),i*5], q:P3=[3,j*(12-i),i*5+3], r:P3=[11,j*(4+5*f),i*5+2];
        s.line(p,q,ink,4); s.line(q,r,ink,4);
        s.line(p,q,BONE[2],2); s.line(q,r,BONE[0],2);
      }
      s.line([-9,0,0],[-9,0,24],BONE[1],4);
      s.put([4,0,11],0x941915,0.14,5,6);
      break;
    }
    case 'feather': {
      const z=25-f*14;
      const a:P3=[-7,0,z+12], b:P3=[9,0,z];
      s.line(a,b,0x18203b,4,3); s.line(a,b,0xe2e7f1,2,1);
      for (const i of [-1,1]) for (let j=0;j<5;j++) s.line([-3+j*2,0,z+9-j*1.5],[-9+j*2,i*(6-j),z+11-j],j%2 ? 0x809ad4:0xacc6ff,2);
      s.put(b,0xffedd3,0.46,3);
      break;
    }
    case 'lantern': {
      const z=8+Math.sin(f*5);
      twine(s,[[0,0,z+17],[-7,0,z+8],[0,0,z+3],[7,0,z+8],[0,0,z+17]],1);
      s.line([0,0,z+7],[0,0,z-6],ink,11,14);
      s.line([0,0,z+5],[0,0,z-4],0xe88a32+GLOW,7,10);
      s.line([0,0,z+4],[0,0,z-3],0xffe3ae+GLOW,3,6);
      s.line([0,0,z+8],[0,0,z+11],oak[1],13,6);
      break;
    }
    case 'seal': {
      // 押印した赤蝋と三本指。削るほど先が下がる。
      s.line([-6,0,2],[6,0,2],0x511614,16);
      s.line([-6,0,3],[6,0,3],0x962922,12);
      for (const j of [-1,0,1]) {
        const p:P3=[-4,3*j,25-f*8], q:P3=[4,6*j,18-f*8], r:P3=[7-Math.abs(j)*3,6*j,11-f*8];
        s.line(p,q,ink,7,6); s.line(q,r,ink,6,5);
        s.line(p,q,linen[2],5,4); s.line(q,r,linen[0],4,2);
      }
    }
  }
}

export function tokenCel(t:Tell,angle:number) {
  const sign = t.sign;
  if (!sign) return;
  const turn = turnOf(t.dir+angle,32), at=Math.min(1,t.t/t.dur);
  const frame = sign==='wheel' ? Math.round((476-t.r)/17*12/Math.PI*2)%6 :
    sign==='lantern' ? Math.floor(t.t*9)%6 : Math.round(at*5);
  const c = sign==='fare' ? flyCel('obol','blunt',angle+t.dir,t.t) :
    cel(`token|${sign}|${turn}|${frame}`,()=>{
      const s = new Sheet(turn*Math.PI/16,32,42,6);
      carve(s,sign,frame);
      return s;
    });
  if (!c) return;
  const ahead = sign==='lantern' ? 41 : sign==='cage' ? 28 : sign==='fare' ? 22 : 0;
  const glow = sign==='lantern'||sign==='feather'||sign==='flask' ? 0.54 : 0;
  return {
    x: t.x + Math.cos(t.dir)*ahead, y: t.y + Math.sin(t.dir)*ahead,
    z: sign==='fare' ? 22 : sign==='cage' ? 12 : sign==='lantern' ? 14 : 0, c,
    alpha: sign==='rest' || sign==='plank' ? 0.79 : 1, glow,
  };
}

// 灯を振る間は火を出さない。明かりの端はごく薄く、見つかる間際に足元の光だけが尖る。
// 床で遮られた所を塗り潰さないよう、扇の中でも届く部分だけに木や埃の反射を打つ。
export function sweepLight(t:Tell,ctx:Scene,cam:Camera) {
  const floor = Math.max(0.24,Math.min(1,t.t/t.dur)), k=cam.zoom;
  const from = t.dir - t.w/2, len = t.r*Math.min(1,floor*1.65);
  const lamp = cam.toScreen(t.x,t.y,21);
  const edge = [1,0.79,0.41,0.7*floor] as const;
  const dust = [1,0.78,0.4,0.39*floor] as const;
  // 十八本の光。端だけ明るく、床の奥ほど散らす。
  for (let j=0;j<=18;j++) {
    const angle=from+t.w*j/18, ux=Math.cos(angle), uy=Math.sin(angle);
    const rim = j===0||j===18;
    const step=rim?7:14;
    for (let d=18+(j%3)*4;d<=len;d+=step) {
      const x=t.x+ux*d,y=t.y+uy*d;
      if (t.reaches&&!t.reaches(x,y)) break;
      const p=cam.toScreen(x,y,0);
      const q=j*300+d;
      const width=k*(rim?2:5+d*0.035);
      if (rim || d>len-step) {
        ctx.tint(p.x-k,p.y-k,3*k,2*k,edge);
        if (d%2) ctx.tint(p.x,p.y-5*k,1.7*k,4*k,dust);
      } else {
        const a = (0.13+0.14*(1-d/len)) * floor;
        ctx.tint(p.x-width*0.5,p.y-width*0.3,width,width*0.6,[1,0.74,0.31,a]);
        if (q%17===1) ctx.tint(p.x,p.y-k*7,1.8*k,2.2*k,dust);
      }
    }
  }
  ctx.tint(lamp.x-k*2,lamp.y-k*2,k*4,k*4,dust);
}

export function listening(t:Tell,ctx:Scene,cam:Camera) {
  if (!t.watching) return;
  const {x,y,ratio}=t.watching, k=cam.zoom;
  for (let sign=-1;sign<=1;sign+=2) {
    for(let j=0;j<4;j++){
      const p=cam.toScreen(x+sign*(21-10*ratio+j),y+j*3-5,4+2*j);
      ctx.tint(p.x,p.y,2*k,4*k,[1,0.83-0.4*ratio,0.33,0.78]);
    }
  }
}
