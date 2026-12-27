// 崩れ始めの半秒。立っていた物の上部を節・板・塊に分けて回しながら落とす。
// 元の絵を縮めると鏡枠も格子も一枚になって沈むので、表面のボクセルを各片の重心から回す。
import { propScale } from '../world/zone';
import type { Material } from '../game/breakage';
import type { ModelName } from '../art/models';
import { ANGLE_STEPS, SQ, model } from './stack';
import { rand, type Sheet } from './cels';
import type { Strike } from './strikes';

interface Piece {
  x:number; y:number; z:number;
  points:number[];
  speed:number; spin:number; axis:number;
}

function parts(kind:ModelName, variant:number, material:Material): { pieces:Piece[]; unit:number; height:number; span:number } {
  const m=model(kind,variant,false), unit=propScale(kind,variant);
  const {w,d,h,vox}=m, stride=w*d;
  const slab=material==='stone'||material==='bell'||material==='soil';
  const rail=material==='iron'||material==='swords'||material==='timber';
  const coral=material==='egg'||material==='wax';
  const glass=material==='glass';
  // 石は組積に沿って、木材や剣の束は上から縦に切れる。芯や卵は一つずつ根元を離れる。
  const wide=rail?5:coral?4:slab?9:6, deep=rail?6:coral?4:slab?9:6;
  const layer=rail?18:slab?7:glass?5:9, bottom=Math.max(2,Math.floor(h*(slab?0.27:0.23)));
  const groups=new Map<number,Piece>();
  let top=0;
  for(let z=bottom;z<h;z++) for(let y=0;y<d;y++) for(let x=0;x<w;x++){
    const k=x+y*w+z*stride,v=vox[k];
    if(!v)continue;
    top=z+1;
    const row=Math.floor((z+(glass?x%4:0))/layer);
    const gx=Math.floor((x+(slab?row%2*3:0))/wide), gy=Math.floor(y/deep);
    // 片の内側でも、割れ目の面には色を残す。
    if (x%wide && y%deep && z%layer && x<w-1 && y<d-1 && z>bottom && vox[k+1] && vox[k-1] && vox[k+w] && vox[k-w] && vox[k+stride] && vox[k-stride]) continue;
    const key=(row*256+gy)*256+gx;
    let p=groups.get(key);
    if(!p){
      const s=rand(key,variant,11);
      p={x:0,y:0,z:0,points:[],speed:(material==='bell'?12:slab?44:glass?94:68)*(0.36+0.64*s),
        spin:(slab?2.8:rail?4.2:6.4)*(rand(key,variant,8)>0.5?1:-1)*(0.31+0.69*s),axis:rand(key,variant)*6.283};
      groups.set(key,p);
    }
    const u=(x+0.5-w/2)*unit, b=(y+0.5-d/2)*unit, l=(z+0.5)*unit;
    const light=!vox[k+stride] ? 1.04 : !vox[k-w]||!vox[k-1] ? 0.78 : 0.63;
    const lum=light*(0.77+0.17*z/h);
    const col=(Math.min(255,(v>>16&255)*lum)<<16)|(Math.min(255,(v>>8&255)*lum)<<8)|Math.min(255,(v&255)*lum);
    p.x+=u; p.y+=b; p.z+=l;
    p.points.push(u,b,l,col);
  }
  const pieces=Array.from(groups.values());
  for(const p of pieces){
    const len=p.points.length/4;
    p.x/=len; p.y/=len; p.z/=len;
    for(let j=0;j<p.points.length;j+=4) {
      p.points[j]-=p.x; p.points[j+1]-=p.y; p.points[j+2]-=p.z;
    }
  }
  return { pieces, unit, height:Math.ceil(top*unit), span:Math.ceil(Math.hypot(w,d)*unit*0.5+56) };
}

function fall(s:Sheet, pieces:Piece[], unit:number, t:number):void {
  const zMin=new Float32Array(s.px.length);
  // 奥の面を乱さないように深度だけ一画素精度で取る。
  let x0=s.w,x1=0,y0=s.h,y1=0;
  const r=Math.floor(unit*0.5), {w,h,ox,oy}=s;
  for(const p of pieces) {
    const z=p.z-545*t*t;
    if(z < -12) continue;
    const a=Math.atan2(p.y,p.x)+p.axis*0.18;
    const cx=p.x+Math.cos(a)*p.speed*t,cy=p.y+Math.sin(a)*p.speed*t;
    const sn=Math.sin(p.spin*t), cs=Math.cos(p.spin*t), u=Math.cos(p.axis), v=Math.sin(p.axis);
    const data=p.points;
    for(let i=0;i<data.length;i+=4) {
      const x=data[i],y=data[i+1],b=data[i+2],across=x*u+y*v;
      const lift=z+b*cs+across*sn;
      if(lift<1) continue;
      const tilt=across*(cs-1)-b*sn, xx=cx+x+u*tilt, yy=cy+y+v*tilt;
      const depth=xx*s.s+yy*s.c, d=depth+lift*SQ+256;
      const X=ox+Math.round(xx*s.c-yy*s.s),Y=oy+Math.round(depth*SQ-lift);
      if(X<r||X>=w-r||Y<r||Y>=h-r) continue;
      x0=Math.min(x0,X-r);x1=Math.max(x1,X+r);y0=Math.min(y0,Y-r);y1=Math.max(y1,Y+r);
      for(let j=-r;j<=r;j++) for(let k=-r;k<=r;k++){
        const idx=(Y+j)*w+X+k;
        if(zMin[idx]>=d) continue;
        zMin[idx]=d;
        s.px[idx]=data[i+3]|0xff000000;
      }
    }
  }
  // 模型と同じく割れ目と接地側だけに暗い縁を引く。鏡や細い鉄格子を塗り潰さない。
  for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
    const i=y*w+x,d=zMin[i];
    if(!d)continue;
    if(zMin[i+w]<d-6 || zMin[i+1]<d-6) {
      const rgb=(s.px[i]>>1)&0x7f7f7f;
      s.px[i]=rgb|0xff000000;
    } else if(!zMin[i-1]) s.px[i-1]=0xff1a1716;
  }
}

const memo = new Map<string,Strike|null>();
export function collapse(kind:ModelName,variant:number,material:Material): Strike | null {
  const key=kind+'-'+variant;
  const hit=memo.get(key);
  if(hit !== undefined) return hit;
  const {pieces,unit,height,span}=parts(kind,variant,material);
  if(height<31 || pieces.length===0) { memo.set(key,null); return null; }
  const fps=18,n=Math.ceil(fps*Math.sqrt(height/545)-0.5);
  const strike:Strike={n,fps,turn:ANGLE_STEPS,reach:()=>span,up:height+12,down:10,front:2,
    air(s,f){fall(s,pieces,unit,(f+0.45)/fps);}
  };
  memo.set(key,strike);
  return strike;
}
