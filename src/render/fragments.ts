// 主の間。跡に残る模型は地形が持ち、空を切る物と着地の一瞬だけを描く。
import type { Material } from '../game/breakage';
import { Sheet, rand, type P3 } from './cels';
import { EARTH, STONE, BONE, STEEL, FIRE, WOOD, bone, dust, chip, rocks, spray, twine, type Strike } from './strikes';

const WATER = [0xc0d6d7,0x839fa8,0x566e7d,0x313e49] as const;
const WAX = [0xf6ecca,0xd6b773,0x987254,0x463127] as const;
const fire = (s:Sheet, x:number, y:number, z:number, k:number):void => {
  s.put([x,y,z],FIRE[2],0.5,3,3);
  s.put([x,y,z+1.6*k],FIRE[0],0.6,1,2);
};

// 小さな欠片。上がる速さの違いで先に着地したものから消える。
function burst(t:number,q:number,n:number,h:number,far:number,
    draw:(x:number,y:number,z:number,i:number,a:number)=>void):void {
  for (let i=0;i<n;i++) {
    const a=i*2.4+q, xz=rand(i,q,5), u=t*(1.26-xz*0.26);
    if (u>=1) continue;
    const d=3+u*far*(0.4+0.6*rand(i,q,2));
    draw(Math.cos(a)*d,Math.sin(a)*d,h*(1-u)*(0.42+u*(0.86+1.6*xz)),i,a);
  }
}
const debris = (n:number, fps:number, draw:(s:Sheet,t:number,q:number)=>void):Strike => ({
  n, fps, turn:1, reach:()=>50, up:55, seeds:2, front:11,
  air(s,f,_r,q) { draw(s,(f+0.5)/n,q); },
});
const board = (s:Sheet,x:number,y:number,z:number,a:number,w:number,face:number) => {
  const u=Math.cos(a)*w, v=Math.sin(a)*w;
  s.line([x-u,y,z-v],[x+u,y,z+v],0x231d18,2.1,1.2);
  s.line([x-u,y,z-v+0.6],[x+u,y,z+v+0.6],face,1.5,0.45);
};
const fragments: Record<Exclude<Material,'timber'>,Strike> = {
  // 鏡板が上端から剥がれる。片面しか光らず、回りながら細い縁を見せる。
  glass: debris(11,19,(s,t,q)=>{
    burst(t,q,16,30,38,(x,y,z,i,a)=>{
      const f=a+t*(i%2?-6:5), w=2.6+2*Math.sin(f), u=Math.cos(f)*6, v=Math.sin(f)*6;
      const mid:P3=[x,y,z], tip:P3=[x+u,y,z+v];
      s.line(mid,tip,0x283442,w+1,0.5);
      s.line([x,y,z+0.4],tip,i%3?0x7d9aa4:0xb4cbd4,w,0.1);
      s.line([x+Math.sin(f)*w*0.85,y,z-Math.cos(f)*w*0.85],tip,w>2.7?0xe1faff:0x486d82,0.82,0.26);
    });
  }),
  stone: debris(9,16,(s,t,q)=>{
    dust(s,7,8+24*t,6,1-t,q,STONE);
    rocks(s,9,4,39,27,t,q,STONE,5);
    if (t>0.5) rocks(s,5,9,33,9,(t-0.5)*2,q+3,STONE,2.3);
  }),
  soil: debris(10,16,(s,t,q)=>{
    rocks(s,13,6,37,14,t,q,EARTH,2.8);
    dust(s,11,6+t*26,8,1-t,q,EARTH,3+t*12);
  }),
  bone: debris(10,18,(s,t,q)=>{
    if (t<0.61) spray(s,13,[0,0,15],0,3.14,23,16,t*1.54,BONE,q,1);
    burst(t,q,6,22,35,(x,y,z,i,a)=>{
      const d = a+6*t*(i%2?1:-1);
      bone(s,[x,y,z],[Math.cos(d),0,Math.sin(d)],10+rand(i,q)*10,1.6,1.2+i%3);
    });
  }),
  iron: debris(8,17,(s,t,q)=>{
    if (t<0.63) spray(s,17,[0,0,7],0,3.14,41,13,t*1.5,FIRE,q,1,0.46);
    for(let i=0;i<4;i++){
      const d=i*1.79+q, a=t*4+d, k=t*(i%2?1:1.23);
      if (k>1) continue;
      const x=Math.cos(d)*(10+k*22),y=Math.sin(d)*(10+k*22),z=2+19*(1-k*k);
      board(s,x,y,z,a,8,STEEL[2]);
      s.put([x,y,z],STEEL[1],0,3,3);
    }
  }),
  swords: debris(10,18,(s,t,q)=>{
    for (let i=-2;i<=2;i++) {
      const a=i*(0.28+t*0.76)+t*0.55-q*0.31, h=t*(1+0.08*Math.abs(i));
      if (h>=1) continue;
      const x=i*(4+8*t), y=Math.sin(i*2+q)*t*23, z=2+20*(1-h*h);
      const at=(d:number,u=0):P3=>[x+d*Math.sin(a)+u*Math.cos(a),y,z+d*Math.cos(a)-u*Math.sin(a)];
      s.line(at(1),at(17),STEEL[4],2.8,1);
      s.line(at(1,-0.6),at(17),STEEL[1],1.3,0.4);
      s.line(at(-6),at(1),0x4c3831,1.4);
      s.line(at(0,5),at(0,-5),0x947b54,1.15);
    }
  }),
  bell: debris(11,16,(s,t,q)=>{
    if (t<0.67) {
      const u=t*1.45;
      for (let i=0;i<4;i++) board(s,Math.cos(i*1.75+q)*u*27,Math.sin(i*1.75+q)*u*23,22-19*u*u,i+u*2.3,11,WOOD[2]);
    }
    if (t>0.15) {
      const u=(t-0.15)/0.85;
      dust(s,11,5+u*31,9,1-u,q,EARTH);
      spray(s,12,[0,0,3],0,3.14,36,11,u,FIRE,q,1,0.36);
    }
  }),
  wax: debris(10,16,(s,t,q)=>{
    spray(s,16,[0,0,17],0,3.14,34,13,t,WAX,q,1.8);
    for (let i=-2;i<=2;i++) {
      const x=i*(4+7*t), y=Math.sin(i+q)*12, k=t*(1+0.06*i), z=Math.max(1.6,25-k*k*35);
      board(s,x,y,z,1.4-k*(1+i*0.36),5,WAX[1]);
      if (t<0.59+0.09*i) fire(s,x,y,z+3,1-t);
    }
  }),
  egg: debris(9,17,(s,t,q)=>{
    spray(s,14,[0,0,3],0,3.14,28,15,t,[0xd4d799,0xa0a76b,0x626330,0x37361e],q,2.1);
    burst(t,q,6,13,22,(x,y,z,i,a)=>{
      const b=a+t*6;
      for(let j=0;j<5;j++){
        const p=b+j*0.68;
        s.put([x+Math.cos(p)*4,y,z+Math.sin(p)*4],i%2?0xab956c:0xe4dbb7,0,2,2);
      }
    });
  }),
  pot: debris(8,16,(s,t,q)=>{
    spray(s,11,[0,0,11],0,3.14,31,15,t,[0xba945e,0x80613b,0x463328,0x241813],q,2.4);
    burst(t,q,10,21,32,(x,y,z,i)=>{
      const [u,v]=s.at([x,y,z]);
      chip(s,u,v,3.4+i%2,q+i,[0xe09d6b,0xbf7045,0x834327,0x44211a,0x251211]);
    });
  }),
  raft: debris(10,16,(s,t,q)=>{
    for (const a of [0,Math.PI]) {
      spray(s,14,[Math.cos(a)*12,0,1],a,1.24,32,28,t,WATER,q,2);
      board(s,Math.cos(a)*(6+22*t),0,2+8*Math.sin(t*Math.PI),Math.sin(a+t*4)*0.7,11,WOOD[2]);
    }
  }),
  vat: debris(9,16,(s,t,q)=>{
    spray(s,22,[0,0,12],0,Math.PI,38,18,t,WATER,q,2);
    // 飛んだ箍が弾んで向こうへ転がる。
    for (let i=0;i<38;i++) {
      const a=i*Math.PI/19;
      s.put([22*t+Math.cos(a)*10,8*t+Math.sin(a)*(9-8*t),5+13*Math.abs(Math.sin(5*t))+(10*t)*Math.sin(a)],i<16?STEEL[1]:STEEL[3],0,2,2);
    }
  }),
  quill: debris(13,16,(s,t,q)=>{
    rocks(s,6,1,22,10,t,q,STONE,2);
    for(let i=0;i<6;i++) {
      const a=i*2.4+q, b=a+8*t, x=Math.cos(a)*t*30+Math.sin(b)*6, y=Math.sin(a)*t*27, z=2+20*(1-t)+13*Math.sin(Math.PI*t);
      for (let j=-4;j<=4;j++) {
        const d=Math.sin(b+j*0.22);
        s.line([x-3.5,y+j,z+d*2],[x+3.5,y+j,z-d*4],(j%3 || j===-4)?0xd9c8a4:0x7c664d,0.82);
      }
    }
  }),
  silk: debris(12,18,(s,t,q)=>{
    // 寝台の衝立。切れた端が舞ってから布の重みで垂れる。
    for (const k of [-1,1]) {
      for (let i=0;i<16;i++){
        const a=q+t*7+i*0.35, x=k*(4+i*(0.68+t)), y=Math.cos(a)*7, z=3+Math.cos(i*0.1)*29*(1-t*t)+Math.sin(a)*5;
        s.line([x,y,Math.max(1,z-4)],[x,y,Math.max(1,z+5+2*Math.sin(i*2))],(i===2||i===12)?0xc9ad79:Math.cos(a)>0.4?0x99685b:0x633939,1);
      }
    }
  }),
  rope: debris(10,17,(s,t,q)=>{
    rocks(s,4,0,29,12,t,q,WOOD,3);
    for(const k of [-1,1]) {
      const pts:P3[]=[];
      for(let j=0;j<=18;j++){
        const f=j/18, a=j*0.36+q+t*5;
        pts.push([k*(5+f*(15+17*t)+Math.cos(a)*6),Math.sin(a)*6,2+Math.max(0,21*(1-t*t)+Math.sin(a)*8-10*f)]);
      }
      twine(s,pts,1.65);
    }
  }),
  skin: debris(8,14,(s,t,q)=>{
    // 膜に張った力が抜けて縁が内側へ戻る。
    for(let i=0;i<9;i++){
      const a=i*0.698+q, d=10+10*t, z=1+20*(1-t*t), r=(1-t)*13;
      s.line([Math.cos(a)*d,Math.sin(a)*d,z],[Math.cos(a)*(d-r),Math.sin(a)*(d-r),z+r*Math.sin(i+t*5)],i%2?0xaa8361:0xc5ab73,3.5,0.3);
    }
    spray(s,10,[0,0,13],0,Math.PI,29,15,t,WOOD,q);
  }),
};
export function installFragments(): Record<string,Strike> {
  return Object.fromEntries(Object.entries(fragments).map(([name,strike])=>[`postfell:${name}`,strike]));
}
