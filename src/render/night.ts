// 夜の頼みで、依頼人が見たもの。夜空へ上げる目印と、足を置く地面の物は別に描く。
import { eelBack } from '../art/stack/eel';
import type { LightSource } from '../game/light';
import type { Errand, StageProp } from '../game/night/errand';
import { cel, dith, GLOW, Sheet, turnOf, type P3 } from './cels';

const ink=0x140e15, tau=2*Math.PI;

// 枝編みの背負い籠。革帯が切れかけると、中の白い布が縁から飛び出す。
function load(s:Sheet,f:number) {
  for (const side of [-1,1]) {
    const y=f ? 0 : side*7;
    for (let i=0;i<7;i++) {
      const w=6+i/4;
      s.line([-w,y,i],[w,y,i],i%2 ? 0x906440 : 0xc5985b,2.4);
    }
    for (const x of [-4,4]) s.line([x,y,0],[x,y,7],0x382620,2);
    s.line([-7,y,7],[7,y,7],0xd9b873,1.5);
    s.line([-5,y,7],[3,y,8],0x35221e,1.7);
    s.line([0,0,7],[0,y,7],0x442e21,2.2);
    if(f) {
      for(let i=0;i<6;i++)s.put([i+1,i*0.4,8-i*0.6],0xefcc9e, f===2 ? 0.86:0.2,3,2);
      break;
    }
  }
  s.rim(ink);
}

function pan(s:Sheet,f:number) {
  s.plane(0,0,0,39,(x,y,X,Y)=>{
    const r=Math.hypot(x,y),t=Math.atan2(x,y)*12;
    if (r>37) return 0x271922;
    if (r>35) return f===2 ? GLOW+0xffae45 : Math.sin(t)>-0.4 ? GLOW+0x9b9dac:0x403a48;
    if (r>31&&r<33 || r>34) return f===2?GLOW+0xbb6229:0x5b6570;
    if (r>30&&Math.sin(t*2)>0.78) return f===2?0xe8b069:0xaeaeb0;
    if (r>28) return 0;
    if (f===2 && (r<1.5 || r>9 && r<12)) return GLOW+0xd89050;
    return dith(X,Y,f===2 ? 0.33:0.14) ? (f===2 ? GLOW+0x925120:0x474154) : 0;
  });
}

function scale(s:Sheet,f:number) {
  const tip = (i:number):P3=>[i*16,0,i*(f-1)*6];
  s.line([0,0,-19],[0,0,6],0x643728,3);
  s.line(tip(-1),tip(1),0xc19646,2);
  for (const side of [-1,1]) {
    const p=tip(side);
    for(const x of [-5,5]) s.line(p,[p[0]+x,0,p[2]-7],0xd3b971);
    s.line([p[0]-5,0,p[2]-7],[p[0]+5,0,p[2]-7],0xb4813e,2.4);
    const heavy = side*(f-1)<0;
    if(heavy) s.put([p[0],0,p[2]-5],0x462623,0,5,4);
    s.put([p[0],0,p[2]-7],0xffda86,heavy ? 0.96:0.46,6,1);
  }
  s.put([0,0,0],0xffcc69,0.66,3,3);
  s.rim(ink);
}

function wreath(s:Sheet,f:number) {
  s.plane(1,0,0,18,(x,y)=> {
    const r=Math.hypot(x,y);
    if(r<10 || r>16) return 0;
    return Math.sin(Math.atan2(x,y)*15+r*0.43)>0 ? 0x496043 : 0x999457;
  });
  // 古い銅線に褪せた葉とサンザシの白い小花。二度目に踏まれた箇所は潰れている。
  for (let i=0;i<21;i++) {
    const a=tau*i/21, c=Math.cos(a), v=Math.sin(a), r=13+Math.sin(i*8.4)*1.4;
    const pos:P3=[r*c,r*v,1+Math.cos(i)*0.5];
    s.line(pos, [16*c-4*v,16*v+4*c,2.3], i%2?0x60804f:0x977943,2.5,0.9);
    if (i%3===0 || (f&&i<7)) continue;
    const [x,y,z]=pos;
    s.put([x,y,z+1],0x332522,0,5,3);
    s.put([x,y,z+1.4],f?0xa15e5a:0xd5c6ad,0.48,4,2);
    s.put([x+0.4,y,z+1.8],f?0x803323:0xf1daba,0.64,2,4);
    s.put([x+1,y,z+1.6],i%2?0xb57a42:0xae3d21,0.75,2,1);
  }
  s.line([12,0,2],[18,-6,0],0x993633,3,1);
  s.line([13,1,2],[20,6,0],0xd49472,2,3);
  s.put([13,0,3],0xbf5441,0.7,4,3);
}

export function nightCel(p:StageProp,angle:number) {
  const steps=p.kind==='door'?48:16;
  const d=turnOf(p.dir+angle,steps), f=p.frame;
  return cel(`nt:${p.kind}:${d}:${f}`,()=>{
    const s=new Sheet(d*tau/steps,p.kind==='pan'?40:p.kind==='sill'?58:p.kind==='door'?31:24,p.kind==='door'?52:18,21);
    switch(p.kind) {
      case 'rushlight': {
        s.put([0,0,2],ink,0,7,10);
        s.put([0,0,1],0x7c633c,0.35,5,7);
        s.put([0,0,2],0xe38236,0.86,3+f%2,4+f%2);
        s.put([0,0,1],0xffe09b,1,2,3+f%2);
        s.put([0,0,6],0xb48c54,0,3,2);
        break;
      }
      case 'pannier': load(s,f); break;
      case 'eye': {
        if(f===1){
          // 水面が一度だけ開く。中央には靴底と予兆を通す。
          s.plane(0,0,0,23,(x,y,X,Y)=>{
            const rim=Math.abs(12*(1-(x/23)**2)-Math.abs(y));
            if(rim<1.21) return GLOW+0xb9e3d1;
            const d=Math.hypot(x,y);
            if(d<7 || rim>9 || !dith(X,Y,0.42))return 0;
            return d>8&&d<10?GLOW+0x5da3af:0x245665;
          });
          break;
        }
        s.put([0,0,0],0x18171e,0,17,3);
        for(let x=-7;x<=7;x++){
          const m=(49-x*x)/49;
          s.put([x,0,3*m],f?0xe8cea1:0xbde1d4,0.88,1,2);
          s.put([x,0,-2*m],0x74a9a3,0.69,1,1);
        }
        s.put([0,0,0],f?0xe8ba72:0x87beba,1,5);
        s.put([0,0,0],ink,0,2,4);
        s.rim(ink);
        break;
      }
      case 'bonesack': {
        // 口の破れた粉袋。縫い糸のあいだから焼けた肋がのぞく。
        if(f===1){
          s.plane(0,0,0,15,(x,y,X,Y)=>dith(X,Y,0.5)?Math.sin(x+y*y)>0.2?0x241b1f:0x4c3c38:0);
          s.line([-8,2,2],[7,-3,1],0x69635c,2);
          break;
        }
        for(let z=0;z<10;z++){
          const w=10-0.13*(z-4)**2;
          s.line([-w,0,z],[w,0,z],z===7?0x4a372c:0x9a876b,6);
          s.put([-5.7,0,z],0xcdb386,0.12,2,1);
          s.put([4,0,z],z%2?0x493831:0x614a3a,0.12,2,1);
        }
        s.line([-6,0,11],[7,0,11],0x292127,4);
        for(const x of [-4,0,3]){
          s.line([x,0,10],[x+3,0,14-Math.cos(x)*1.5],0xc3b492,2);
          s.put([x+1,0,11],f?0xffd166:0xf08e3f,f?1:0.81,2,2);
        }
        s.rim(ink);
        break;
      }
      case 'meal': {
        s.plane(0,0,0,23,(x,y,X,Y)=>{
          if(Math.abs(y)>17 || !dith(X,Y,0.51+Math.cos(Math.hypot(x,y))*0.12))return 0;
          return f?GLOW+0xd56429:Math.sin(y*x*0.3)>0.47?0xcfb782:0x73695e;
        });
        for(let j=0;j<7;j++){
          const x=Math.cos(7*j)*14,y=Math.sin(7*j)*15;
          s.put([x,y,2+f*5+Math.sin(x)*3],f?0xffbc4e:0xddbe86,f?0.86:0.54,2,1+f*2);
        }
        break;
      }
      case 'bonegrit': {
        for(let j=0;j<6;j++)s.put([j*1.66,Math.sin(j*3.5)*3,0.6],f?0xff9441:0xb19d7f,f?1:0.39,j%2+1);
        break;
      }
      case 'door': {
        // 門を斜めから見下ろした時も向こうにいる者を隠さない。板が抜けた跡に鉄が残る。
        for(let j=-4;j<=4;j++){
          const x=j*6,z=30-j*1.9;
          if(Math.abs(j)===4 || j===3 || j===-3) {
            s.line([x,0,1],[x,0,z],0x3d2925,6);
            s.line([x-1,0,1],[x-1,0,z],0x6f4940,2);
          } else {
            s.line([x,0,2],[x,0,z+4],0x25252c,3);
            s.line([x-0.4,0,2],[x-0.4,0,z+3],GLOW+0x626673,1);
            s.line([x,0,z+1],[x,0,z+8],0x928e7e,3.6,0.8);
          }
        }
        const hot=f===3?0xead47f:f===2?0xf99739:0x8fa4a1;
        for(const z of [3,16,23]){
          const left:P3=[-25,0,z===23?38:z];
          const right:P3=[25,0,z];
          s.line(left,right,0x2b252a,4);
          s.line([left[0],0,left[2]+2],[25,0,z+1],GLOW+(z===23?hot:0x786e62),1);
          for(const x of [-23,-18,18,23])s.put([x,0,z===23?z+(25-x)*0.3:z],hot,0.51,2);
        }
        // 端から見ても留め金には厚みを残す。蝶番に近い下隅から斜材が内へ走る。
        s.line([-22,1,36],[21,1,3],0x6d4c36,3.4);
        s.line([-22,1,37],[21,1,4],0x89613c,1.6);
        for(const z of [6,19]){
          s.line([22,-5,z],[22,5,z],0x5b5343,4);
          s.line([22,-5,z+1],[22,5,z+1],GLOW+0xb78b55,1.6);
        }
        s.line([-25,0,0],[-25,0,39],GLOW+hot,2);
        if(f===3) {
          s.line([-26,0,13],[14,0,13],GLOW+0xd69a42,3);
          for(const z of [4,15,27,37])s.line([-23,-5,z],[-23,5,z],0x8b603b,3.6);
        }
        else {
          s.put([-18,0,12],hot,0.6,7);
          s.put([-18,0,12],ink,0,4);
        }
        s.rim(ink);
        break;
      }
      case 'sill': {
        for(const y of [-12,12]) for(let i=-9;i<=9;i++) {
          const x=i*6;
          s.put([x,y,0],0x312522,0,7,3);
          s.put([x,y,0],f===3?0xe0cd86:f?0xca6d37:0x776453,0.65,4,1);
        }
        for(const x of [-52,-26,0,26,52]) s.line([x,-14,0],[x,14,0],0x523930,3);
        break;
      }
      case 'docket': {
        // 通行札。渡す側に切込み、受け取る側には割った封蝋の跡。
        s.put([0,0,1],ink,0,9,13);
        s.put([0,0,1],f?0xec5b30:0x9e3930,f?0.81:0.26,7,11);
        s.put([0,0,4],0xffcd82,f?0.79:0.35,5,2);
        s.put([0,0,-1],0x672323,0,4);
        s.put([0,0,-1],f?0xfff3b6:0xa76132,0.94,2);
        s.put([-3,0,-3],ink,0,2,1);
        break;
      }
      case 'receipt': {
        s.put([0,0,0],0x291a1a,0,5,8);
        s.put([0,0,0],f?0xffeda6:0xaf8a67,f?0.89:0.37,3,6);
        s.put([0,0,-1],f?0xe64929:0x7e2824,0.63,f?5:3,2);
        break;
      }
      case 'tally': {
        for(const x of [-16,16]) s.line([x,0,0],[x,0,19],0x452b20,4);
        for(let i=0;i<14;i++)s.line([-20,0,6+i],[20,0,6+i],i%6?0x67422c:0x392625,1.9);
        s.line([-21,0,20],[21,0,20],0xa07752,3);
        for(let i=0;i<20;i++){
          const x=(i%10)*4-18, z=i<10?17:11;
          const y=s.c>0?1:-1;
          s.put([x,y,z-1],ink,0,3,5);
          if(i!==19) s.put([x,y,z-2],i%3?0xb5894e:0x91643b,0.38,2,3);
          s.put([x,y,z],0xf7c87a,i===19?0.96:0.55,1);
        }
        s.rim(ink);
        break;
      }
      case 'slag': {
        s.plane(0,0,0,20,(x,y,X,Y)=>{
          const d=y-Math.cos(x*0.26)*2;
          if(Math.abs(d)>5.5-Math.sin(x*0.37)*2 || Math.abs(x)>17.8)return 0;
          if(d<-3 || Math.abs(d-1.2)<0.8) return f?GLOW+0xc74b26:0x856c64;
          return dith(X,Y,f?0.86:0.66)? (f===2?GLOW+0xf88a2f:0x18141c):0;
        });
        for(let i=0;i<10;i++){
          const x=i*3.3-15;
          s.put([x,Math.cos(i)*4,1],f?0xffad45:0xdc8b44,f?0.98:0.48,i%3+1,1+f);
        }
        break;
      }
      case 'pinion': {
        if(f===3) {
          for(let x=-9;x<=10;x+=4) {
            const z=Math.cos(x*1.7)*4;
            s.line([x,0,1],[x-3,0,10+z],GLOW+0xda4a20,5,1);
            s.line([x,0,0],[x-2,0,8+z],GLOW+0xffaf3d,3,1);
          }
        } else {
          for(let i=-4;i<7;i++){
            const z=f?-i+4:3;
            for(const y of [-1,1]) s.line([i,0,z],[i-3,y*(4-0.07*i*i),z+(f?4:0)],i%3 ? GLOW+0xbd351e:0x752018,2,1);
          }
          s.line([8,0,f?-4:3],[-11,0,f?15:3],GLOW+(f===2?0xffe9a3:0xff832d),2,1);
          s.rim(ink);
        }
        break;
      }
      case 'kettle': {
        for(const x of [-7,7])s.line([x,0,0],[-x,1,3],f===4?ink:GLOW+0xbe451a,4);
        if(f===4) {
          s.plane(0,0,0,17,(x,y)=>x<1 || Math.abs(y)>8+Math.sin(x*0.59)*3?0:Math.sin(y*x)>-0.47?0x745336:0x43291c);
          s.line([-11,0,5],[0,0,4],0x4e4545,12);
          s.line([0,-6,3],[0,6,4],0xada591,4);
        } else {
          for(let z=3;z<=13;z++){
            const w=9-(8-z)**2*0.12;
            s.line([-w,0,z],[w,0,z],z===13?0x9f907e:z===6?0x61504a:0x26232b,5);
            s.put([-5,0,z],z%5?0x6b635e:0xc29055,0.3,2,2);
          }
          s.plane(14,0,0,7,(_x,y)=>Math.abs(y)>4?0:f>0?GLOW+0xcc7337:ink);
          for(let i=0;i<f;i++)s.put([(i-1)*4,0,14],0xffda77,0.81,2,2);
          for(const x of [-9,9])s.put([x,0,12],0x8c847a,0.26,5,3);
        }
        s.rim(ink);
        break;
      }
      case 'drip': {
        s.line([0,0,1],[-6-f,0,5],GLOW+0xbb803e,4,1);
        s.put([0,0,1],0xffcf64,0.69,2,2);
        s.rim(ink);
        break;
      }
      case 'anvil': {
        // 台木は焼けて黒い。鉄が赤いうちに端から一筋ずつ火が落ちる。
        for(let i=0;i<6;i++) s.line([-5,0,i],[5,0,i],i===4?0x766050:0x4c3530,8);
        for(let i=6;i<10;i++) s.line([-5,0,i],[4,0,i],i===9?0x8e9090:0x393841,5);
        s.line([-11,0,11],[9,0,11],0x636873,2,6);
        s.line([-8,0,13],[9,0,13],f?GLOW+0xffb647:0xb5aaa1,1,2);
        if(f) for(let i=0;i<6;i++){
          const d=(7-f)*1.7+i;
          s.put([Math.cos(i*4)*d,Math.sin(i*4)*d,12+f*0.6+4*Math.sin(d*0.43)],i%3?0xffb13d:0xffefb2,1,2,1);
        }
        s.rim(ink);
        break;
      }
      case 'scent': {
        // 踵と靴底。獣の足跡と取り違えないよう、足裏に泥の溝を残す。
        const base=f?0xb3543c:0x6c5342;
        s.line([-6,0,0],[-3,0,0],0x1b1615,6);
        s.line([-6,0,0],[-3,0,0],base,4);
        s.line([-1,0,0],[5,0,0],ink,7,5);
        s.line([0,0,0],[5,0,0],base,5,3);
        for (const x of [-5,0,3]) s.line([x,1,0],[x+1,-1,0],GLOW+(f?0xed8550:0xc5aa75),1);
        break;
      }
      case 'collar': {
        for(let i=0;i<29;i++){
          const a=1.4+i*0.17;
          const u=Math.cos(a)*12,v=Math.sin(a)*9;
          s.put([u,v,1],0x42231b,0.24,4,5);
          s.put([u,v,3],i%4?0x985335:0xb5905b,0.39,3,1);
        }
        s.put([8,-2,1],0xffcf63,f?0.93:0.38,7,5);
        s.put([8,-2,1],ink,0,5,3);
        s.put([8,-2,1],0xb49a75,0.4,1,5);
        s.rim(ink);
        break;
      }
      case 'nametag': {
        s.put([0,0,4],ink,0,7,12);
        s.put([0,0,4],f?0xffeed0:0x9d7553,f?0.94:0.23,5,10);
        s.put([0,0,9],0x332624,0,2,1);
        for (let i=1;i<8;i+=2) s.put([0,0,i],f?0x965b35:0x513a30,0,i===3?1:3,1);
        if(f) {
          s.put([0,0,7],0xfffae3,1,4,1);
          s.put([0,0,0],0xffefc8,1,3,2);
        }
        break;
      }
      case 'sinker': {
        // 扁平な石に二重に縄を掛ける。濡れた上側の稜が夜もわずかに見える。
        for (let i=0;i<=10;i++) {
          const w=10-Math.max(0,i-6)*1.1;
          s.line([-w+1,0,i],[w-1,0,i],i===10?0x9a9d92:i>5?0x62646a:0x39353a,5,4);
          s.put([-w+3,0,i],i===10?0xc3b997:0x78756e,f?0.44:0.16,3,2);
          for (const side of [-1,1]) s.put([side*4,0,i],i%2?0x583b2a:0xad8054,0.33,2,3);
        }
        s.line([-5,0,11],[5,0,11],GLOW+0xa8b7b3,2,1);
        s.put([0,0,12],0xc4aa77,0.3,5,4);
        s.put([0,0,12],ink,0,3,2);
        s.rim(ink);
        break;
      }
      case 'pan': pan(s,f); break;
      case 'beam': scale(s,f); break;
      case 'weight': {
        s.put([0,0,12],0x72532d,0.24,8,7);
        s.put([0,0,12],ink,0,4,4);
        for(let i=0;i<11;i++) {
          const w=16-Math.floor(i/2);
          s.put([0,0,i],i<2?0x955930:0x4a3937,0.28,w,1);
          s.put([-3,0,i],0xaa793f,0.68,3,1);
        }
        s.put([0,0,10],0xffcf7b,0.82,11,1);
        s.put([0,0,1],0xf2ac46,0.94,17,1);
        s.rim(ink);
        break;
      }
      case 'wreath': wreath(s,f); break;
      case 'veil': s.put([0,0,0],f===1?0xffe5b2:0xcdaea6,0.8,3); break;
    }
    return s;
  });
}

export function eelCel(r: number, angle: number, live: boolean, down: boolean, tail: boolean) {
  const size=Math.max(3, Math.min(8,Math.round(r))), d=turnOf(angle,16);
  return cel(`eel:${size}:${d}:${+live}:${+down}:${+tail}`,()=>{
    const s=new Sheet(d*tau/16,16,23,10);
    s.model(eelBack(size,live,down,tail),[0,0,0],0,0,1,0x263b3b);
    return s;
  });
}

export function knotCel() {
  return cel('nt:knot',()=>{
    const s=new Sheet(0,3,2);
    s.put([0,0,0],0xf2ca8a,0.71,2,1);
    return s;
  });
}

// 予兆の火と手元を照らす灯りは別物。灯りの位置は、その人か持ち物に追従する。
// 画面全体の露出を上げず、特に横から見た時の暗い腕と、落ちる火花の距離を読めるようにする。
export function errandLights(job:Errand,out:LightSource[],seen:(x:number,y:number,r:number)=>boolean) {
  const f=job.leader;
  if(f.hp<=0 || f.state==='rise')return;
  if (job.task.id==='twentieth' && seen(f.x,f.y,113)) {
    const d=f.heading, n=f.pose==='run'?-16:8;
    out.push({x:f.x+n*Math.cos(d)-Math.sin(d)*12,y:f.y+n*Math.sin(d)+Math.cos(d)*12,z:17,
      r:99,rgb:[1,0.64,0.38],k:0.73,flicker:0.63,person:true,soft:true});
  }
  for(const p of job.props) {
    if(!p.opacity || !seen(p.x,p.y,125)) continue;
    let k=0,r=88,z=p.lift;
    switch(p.kind){
      case 'door': if(p.frame===3){k=0.48;r=97;z+=16;}break;
      case 'bonesack': k=p.frame===1?0:p.frame===2?0.69:0.38;r=72;z+=8;break;
      case 'anvil': k=p.frame?0.76+p.frame*0.067:0.29; r=107;z+=14;break;
      case 'kettle': k=p.frame===4?0:0.66;r=111;z+=7;break;
      case 'pinion': if(p.frame===1 || p.frame===2){k=0.68;r=66;}break;
      case 'rushlight': k=0.36*p.opacity;r=62;break;
      case 'slag': if(p.frame===2){k=0.5;r=64;}break;
    }
    if(k)out.push({x:p.x,y:p.y,r,z,rgb:[1,0.56,0.26],k,flicker:0.68,person:true,soft:true});
  }
}
