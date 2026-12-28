// 夜の頼みで、依頼人が見たもの。夜空へ上げる目印と、足を置く地面の物は別に描く。
import { eelBack } from '../art/stack/eel';
import type { StageProp } from '../game/night/errand';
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
  const d=turnOf(p.dir+angle,16), f=p.frame;
  return cel(`nt:${p.kind}:${d}:${f}`,()=>{
    const s=new Sheet(d*tau/16,p.kind==='pan'?40:24,18,21);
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
