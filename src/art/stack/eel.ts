// 水門の泥鰻。喉の底まで裂けた薄い口、張り付いた泥の膜、頬を貫く返し付きの針。
// 頭はほかの敵と同じく +y を向き、背は骨の前後をつなぐため +x に寝かせてある。
import { type Mat, type V3, hsh, Model, Part, ramp } from './kit';

const scale=1, moss=2, belly=3, jaw=4, lip=5, tooth=6, pit=7, pupil=8, old=9, sheen=10, iron=11, nerve=12;
const mats:Mat[]=[];
for (const [i,c] of [0x335251,0x7e8244,0xb6a778,0x6e2728,0x964942,0xf4d99f,0x130f17,0xfcbd4f,0x996331,0x83a099,0x484347,0xfff6c1].entries())
  mats[i+1]={r:ramp(c,0.34,0.39)};
mats[pupil].flat=0xffbc52; mats[pupil].glow=true;
mats[nerve].flat=0xfff6c1; mats[nerve].glow=true;
const cache=new Map<string,Model>();
type EelPose='walk'|'attack'|'coil'|'surge'|'rest'|'current'|'stagger'|'down';
export const EEL_POSES: [EelPose, number][]=[['walk',6],['attack',5],['coil',5],['surge',4],['rest',4],['current',6],['stagger',2],['down',1]];

export function eelHead(p:EelPose, f:number) {
  const key=p+f;
  let m=cache.get(key);
  if (m) return m;
  const down=p==='down', crawl=p==='walk', dart=p==='surge', live=p==='current';
  // 蛇行に合わせて首を左右に振る。頭の上下、地面を押す胸びれはそれぞれ一足先に返す。
  const phase = f * Math.PI / 3;
  const sweep = crawl ? Math.sin(phase) : 0;
  const bob = crawl ? Math.cos(phase) * 0.92 : dart ? [2.5, 1.6, -0.3, 0.7][f] : 0;
  // 突進前は顎を上げる。放電前は逆に顎を閉じ、えらを張り、胸びれで地面をつかむ。
  const spread = live ? [0.15, 0.42, 0.73, 0.82, 0.94, 1][f] : 0;
  const bend=p==='attack'?[2,5,6,0,1][f]:p==='coil'?2+f*1.22:live?[0.85,0.18,-0.66,-0.34,-0.9,-1.3][f]:
    p==='stagger'?-0.9:p==='rest'?1.3-f/3:bob;
  const gape=p==='attack'?[0.1,0.59,1,0.21,0.03][f]:p==='coil'?0.36+0.09*f:live?0.21*(1-spread):
    dart?0.74+0.09*bob:down?0.34:0.13;
  const offset=down?3.6:p==='stagger'?(f?1:3):crawl?-sweep*1.52:dart?[-1.1,-0.4,0.75,0.22][f]:0;
  const eye=down?pit:pupil;
  const local=(x:number,y:number,z:number):V3=>[x+offset*Math.min(1,Math.max(0,(y+8)/6)),y,z+(down?-1.45:bend*Math.min(1,Math.max(0,(y+8)/7)))];
  m=new Model(1,mats,18,27);
  m.ell(Part.Body,local(0,-5,6-bend*0.1),5.7,6.1,4.9,(x,y,z)=>z<3?belly:hsh(x,y,z)>.9?moss:scale);
  m.cap(Part.Body,[0,-8,5],local(0,-1,6.5),4.6,scale);
  m.ell(Part.Head,local(0,0,7),6.6,7.2,5.1,(x,y,z)=>{
    if ((z-bend)<5) return belly;
    if(y<-3 && Math.abs(x-offset)>4.4) return lip;
    if (z>10+bend && Math.abs(x-offset)<1.6) return sheen;
    return hsh(x,y,z)<0.22?moss:scale;
  });
  for (const side of [-1,1]) {
    const fillet=side<0?Part.ArmR:Part.ArmL;
    // 曲がる内側は胸びれで底を押し、外側は持ち上げてたたむ。
    const lift = crawl ? Math.max(0, side * Math.cos(phase - 0.27)) : 0;
    for(let i=0;i<6;i++) {
      const q=side*(dart ? 6.6 : 10.7 - i*0.45 + spread*(2.5+i*0.18) - lift*1.76);
      const push = crawl ? side*sweep*2.8 : live ? spread*(4.3 - i*0.43) : 0;
      m.cap(fillet,local(4*side,-3,6),[q,-3.5-i*1.45+push,1.2+i*0.44+lift*3.8-spread*0.6],0.7,i%3?scale:moss);
    }
    if (live) {
      const width = 5.6 + spread * 2.2;
      m.ell(fillet,local(side*width,-2.6,6.7),2.3,3.2,2.4,lip);
      for (let i=0; i<3; i++) {
        m.cap(fillet,local(side*(width+0.58),-5,6+i),local(side*(width+2.4),-2.7,5+i*1.6),0.61,i ? moss : belly,true);
      }
    }
    m.ell(Part.Head,local(5.1*side,2.3,8.4),1.42,2,1.95,pit);
    m.feature(local(5.9*side,3,9.2),[side*0.8,0.58,0.42],eye);
    m.ell(Part.Head,local(5.65*side,3,9),0.91,1,0.91,eye);
  }
  const open= 4.9*gape;
  // 下顎と上顎の間に歯列を挟む。低い姿勢では下顎を地面より下げない。
  for (let j=0;j<=9;j++) {
    const y=3+j, a=j/9, width=4.9-a*2.2;
    const up=7+open*0.65*a, low=5-open*0.49*a;
    m.ell(Part.Head,local(0,y,up),width,1.6,1.75,(x,_y,z)=>z-bend<up-0.7 ? lip : Math.abs(x-offset)<1.5?moss:scale);
    m.ell(Part.ItemR,local(0,y,low),width*0.97,1.4,1.08,belly);
    m.ell(Part.ItemR,local(0,y,low+0.75),width*0.9,1.1,0.7,jaw);
    if (j%2) for (const side of [-1,1]) {
      const x=side*width*0.81;
      m.cap(Part.ItemR,local(x,y,up-0.5),local(x*0.9,y-0.42,up-2.4),0.47,tooth,true);
      if (gape>0.45) m.cap(Part.ItemR,local(x,y+0.5,low+0.3),local(x,y+0.15,low+1.6),0.43,tooth,true);
    }
  }
  m.cap(Part.Extra,local(5,0,6),local(8,0,6),0.67,old,true);
  m.cap(Part.Extra,local(8,0,6),local(8,0,3),0.55,iron,true);
  m.cap(Part.Extra,local(8,0,3),local(6.2,1,4),0.59,old,true);
  cache.set(key,m);
  return m;
}

export function eelBack(size:number, hot:boolean, dead:boolean, tail:boolean) {
  const key=`back${size}/${hot}/${dead}/${tail}`;
  let m=cache.get(key);
  if (m) return m;
  const w=size+0.57, z=dead?w*0.5:w*0.86;
  m=new Model(1,mats,14,23);
  if (tail) {
    for (let i=0;i<=12;i++) {
      const h=0.7+(1-i/12)*w;
      m.ell(Part.Body,[i-2,0.6*i,z*0.72],1.7,h,h,i<4?moss:belly);
      m.cap(Part.Extra,[i-2,0.6*i,z*0.72],[i,0.6*i,z*0.95+h+i/8],0.66,i%3?moss:scale,true);
    }
  }
  m.cap(Part.Body,[-3.9,0,z],[tail?0:3.9,0,z],w,(x,y,h)=>{
    if (h<z*0.63) return belly;
    if (h>z+w*0.63) return Math.abs(y)>2 && hsh(x,y,h)>0.5 ? sheen : moss;
    return hsh(x,y,h)>0.93?old:scale;
  });
  for (let x=-5;x<=(tail?0:5);x++) {
    m.cap(Part.Extra,[x,0,z+0.5*w],[x+2.1,0.12,z+w+1+Math.sin(x*0.76)],0.62,
      hot?nerve:x%3 ? moss : scale,true);
  }
  if (hot) for(const y of [-1,1]) m.cap(Part.Extra,[-4,y*w,z],[4,y*w,z+1],1,nerve,true);
  cache.set(key,m);
  return m;
}
