// 身につけた道具が動いた跡。足元を離れても元の位置や、どこを通ったかを読めるようにする。
import { cel, rand, Sheet, turnOf, type Cel, type P3 } from './cels';
import { HEMP, STEEL, twine, type Strike } from './strikes';

const tar = 0x181315;
const tau = Math.PI*2;

/** 回避で片袖が裏返り、肩から地面へ残る。焦げた縁と腐った裏地は同時に見える。 */
export function castOff(dir: number, age: number, burn: boolean, rot: boolean): Cel | null {
  const a = turnOf(dir,8), frame = Math.floor(age*12), f = frame<4 ? frame : 4+(frame-4)%7;
  return cel(`cast-off|${a}|${f}|${+burn}|${+rot}`, () => {
    const s = new Sheet(a*tau/8,41,23), lift = Math.max(0,4-f)*3.4;
    const colors = [0x211914,0x513327,0x865837,0xb68756,0xe8d2a2];
    // 両袖と二重に折れた襟。着ている敵の背中と間違えないよう、首の所を暗い穴にする。
    for (const b of [-1,1]) {
      const e:P3 = [7+b*4,b*16,3+lift*0.44], p:P3 = [b>0 ? -4 : 13,b*22,1];
      s.line([9,b*4,2],e,tar,11,9);
      s.line(e,p,tar,9,6);
      s.line([9,b*4,3],e,colors[2],8,6);
      s.line(e,p,colors[b>0?1:3],6,4);
      s.line([p[0]-2,p[1]-2,2],[p[0]+2,p[1]+1,2],colors[4],2);
    }
    for (let j=-5; j<=5; j++) {
      const hem = -17 + rand(j+9,13)*6;
      const p:P3 = [hem,j*2.8,0], q:P3 = [10,j*1.45,3+lift], inside = j>=-2 && j<=1;
      const c = inside ? rot ? [0x394820,0x7a932c,0x485124,0x202611][j+2] : colors[j===0 ? 2 : 0] : colors[Math.abs(j+6)%3+1];
      s.line(p,q,tar,5.5,4.3);
      s.line(p,q,c,3.2,2.7);
      if (j===2) s.line(p,q,colors[4],1.1);
      if (burn && j%2===0) s.line(p,[hem+3,j*2.7,1],0xb93714,2);
    }
    s.line([11,-5,lift+5],[11,5,lift+5],colors[4],6);
    s.line([11,-3,lift+5],[11,3,lift+5],tar,4);
    for (let j=-1; j<=1; j++) s.put([j*5,4,4+lift*0.52],0xffd27a,0.16,2);
    for (let i=0; i<15; i++) {
      const u=(f+i*3)%7, hot=burn && (!rot || i%2===0), t=i*2.4;
      const d= i<7 ? 10+rand(i,33)*5 : 25+rand(i,31)*10;
      const x = d*Math.cos(t), y = d*Math.sin(t);
      s.put([x,y,1],tar,0,4,3);
      s.put([x,y,2],hot ? 0xbf470f : 0x8b9d42,0,2,2);
      if (i>=7 && u>2) continue;
      if (hot) {
        const h = 3+Math.sin(u*0.88)*2+u*0.61;
        s.line([x,y,2],[x-1,y+1,h+3],0xdc4a13,3.8,0.5);
        s.line([x,y,2],[x,y+0.7,h+1],0xffd459,2.5,0.8);
        if (u<5) s.put([x-u*0.6,y,5+u*2.4],0xff9a16,0.66);
      } else {
        s.put([x,y,2+u*1.9],0x374119,0,4,4);
        s.put([x,y,3+u*1.9],u>3 ? 0x768b34 : 0xd5e790,0.18,2,2);
      }
    }
    return s;
  });
}

/** 左右の鉄鋲が一対ずつ起きる。防御の向きや、折り返す場所の印とは別に足元に付いていく。 */
export function planted(impulse:number): Cel | null {
  const rows = impulse<145 ? 1 : impulse<300 ? 2 : 3;
  return cel(`planted|${rows}`,()=> {
    const s = new Sheet(0,34,12);
    for (const side of [-1,1]) for (let i=0; i<rows; i++) {
      const x = (12+i*5)*side, y=4-i*2;
      const heel:P3=[x,y+4,0], nail:P3=[x+side*2,y-4,7];
      s.line(heel,nail,tar,6,5);
      s.line(heel,nail,0x774520,4,3);
      s.line([x-side,y+4,1],nail,0xda9747,1.6,2);
      s.put(nail,0xffe4a0,0.21,4,2);
      s.put([x,y,1],tar,0,2,2);
    }
    return s;
  });
}

// 残る護りの厚みだけ蝋を残す。時間切れの間際には両側の灯が一緒に小さくなる。
export function candleGuard(front:boolean,frame:number,left:number): Cel | null {
  const size=Math.ceil(Math.min(1,left)*3), f=frame%9;
  return cel(`candle-guard|${front}|${size}|${f}`,()=>{
    const s=new Sheet(0,29,32);
    for (const b of [-1,1]) {
      const x=b*(front?12:18), y=front?12:-7, h=(front?3:12)+size*2.3;
      const p:P3=[x,y,h], q:P3=[x,y,1];
      s.line(q,p,tar,5.4,4.7);
      s.line(q,p,0xb58553,3.6,2.9);
      s.line([x+0.6,y,h-3],p,0xfce6b5,1.2,2.4);
      const t:P3=[x+Math.sin(f*tau/9+b)*2,y,h+3+size*1.35+Math.sin(f*tau/3+b)];
      s.line(p,t,0xe55717,4.3,0.8);
      s.line(p,t,0xffd164,2.2,0.7);
      s.put([x,y,h+1.8],0xffefd5,0.4,1.8,2);
    }
    return s;
  });
}

// 傷をつけた相手の脇。白い糸が赤い布を留め、一秒に一針ずつほどける。
export function needleMark(left:number, crossed=false): Cel | null {
  const n=Math.min(3,Math.ceil(left)), shift=Math.floor(left*7)%6;
  return cel(`needle|${n}|${shift}|${+crossed}`,()=>{
    const s=new Sheet(0,19,21);
    const a=Math.sin(tau*shift/6)*1.35, low:P3=[-3+a,0,0], top:P3=[1,0,16];
    s.line(low,top,tar,7.4,9);
    s.line(low,top,0xb82c23,5,6);
    s.line(low,top,0x630c0b,1.7);
    for (let i=0; i<n; i++) {
      const x=i-1+a*(2-i)*0.34, z=4+i*4.5;
      // 下の技の欄にも同じ結び目。三針とも結ぶと、遠くから残り時間を読めない。
      if (crossed && !i) {
        const l:P3=[x-4,0,z-3], r:P3=[x+4,0,z+3], u:P3=[x-4,0,z+3], v:P3=[x+4,0,z-3];
        s.line(l,r,tar,4,6); s.line(u,v,tar,4,6);
        s.line(l,r,0xffde89,2,1); s.line(u,v,0xffde89,2,1);
        continue;
      }
      const p:P3=[x-3,0,z-1+(+crossed)], q:P3=[x+3,0,z+1+(+crossed)];
      s.line(p,q,0x46160b,3.8);
      s.line(p,q,0xffe9c5,2);
    }
    s.line([1,0,14],[6,0,20],tar,4,2); s.line([1,0,14],[6,0,20],STEEL[0],2.4,0.7);
    return s;
  });
}

// 相手が振り向けば斬る側も変わる。背中側の革を切り開いた二本の切り欠き。
export function notch(angle:number,r:number,left:number): Cel | null {
  const a=turnOf(angle,24), d=r<6 ? 11 : r<14 ? 16 : r<21 ? 24 : 32;
  const n=left>2 ? 3 : left>1 ? 2 : 1;
  return cel(`notch|${a}|${d}|${n}`,()=>{
    const s=new Sheet(a*tau/24,d+18,17);
    const tip:P3=[d,0,7];
    for (const b of [-1,1]) {
      const wing:P3=[d+6,b*8,7];
      s.line(wing,tip,tar,4,6); s.line(wing,tip,0xad3314,2,4);
      s.line([d+5,b*7,8],tip,0xffd890,1,2.7);
    }
    for (let j=1;j<n;j++) s.put([d+j*4,0,7],0xffdfa5,0.14,2,2);
    return s;
  });
}

export const GARMENTS: Record<string,Strike> = {
  sever: { n:6, fps:19, turn:16, reach:()=>36, up:38, front:9, air(s,f) {
    const g=Math.max(0,f-2), x=7+4.5*f;
    for (const j of [-1,1]) {
      const foot:P3=[x-4,j*(14-4*g),6+g*3], tip:P3=[x+2,j*g,22+f*1.3];
      s.line(foot,tip,0x6e1712,4-g,1);
      s.line(foot,tip,f>2?0xbe3625:0xffc485,2-g*0.4,0.6);
      for (let i=0;i<4;i++) s.put([x+i*2,j*(4+i*3),17+i*4-g*3],i%2?0x952121:0x4b1613,0,2,3);
    }
  } },
  suture: { n:8, fps:18, turn:1, reach:()=>27, up:34, front:11, air(s,f) {
    // 右から左、次は逆に糸を通す。最後は一筋に引き絞って途切れる。
    for (let i=0; i<3; i++) {
      const t=f-i, b=i%2===0?1:-1, z=8+6*i, w=Math.max(1,18-3.6*(t-1));
      if (t<0 || t>5) continue;
      const p:P3=[b*w,0,z+2], q:P3=[-b*w,0,z-2];
      s.line(p,q,0x661c13,3,2);
      s.line(p,q,0xffdfb7,1.6,1);
      if (t<3) s.put(q,STEEL[0],0.33,3,2);
    }
  } },
  // 先に蝋の雫が消えた骸を離れ、それから足元で一対ずつ芯が燃え上がる。
  wick: { n:6, fps:19, turn:16, reach:r=>r+8, up:29, air(s,f,r) {
    for (let i=-1; i<2; i++) {
      const u=Math.max(0,Math.min(1,(f-i*0.6)/5));
      const x=u*u*r, y=i*(3+Math.sin(Math.PI*u)*4);
      const p:P3=[x,y,2+10*u+11*Math.sin(Math.PI*u)];
      s.line(p,[x-5*u,y,3+u*10],0x704123,2.8,0.5);
      s.put(p,0xffca6c,0.36,3,3);
      if (!i) s.put([x,y,p[2]+2],0xffffcb,0.43,2,2);
    }
  } },
  tallow: { n:10, fps:20, turn:1, reach:()=>31, up:33, front:10, air(s,f) {
    for (const side of [-1,1]) for (const i of [-1,0,1]) {
      const t=f-i-1;
      if (t<0 || t>=8) continue;
      const x=side*(19-i*i*5), y=3+i*11, h=4+(1-i)*3+Math.min(4,t)*2;
      const stem:P3=[x,y,h], base:P3=[x,y,Math.max(0,t-4)*2];
      s.line(base,stem,tar,6,5);
      s.line(base,stem,0xd29f5d,4,3);
      s.line([x+1,y,h-4],stem,0xffeec7,2,3);
      const tip:P3=[x+Math.sin(t*1.7+i)*2,y+1,h+4+Math.sin(0.5*t)*6];
      s.line(stem,tip,0xc45e14,6-t*0.55,0.7);
      s.line([x,y,h+1],tip,0xffcd58,4-t*0.4,0.4);
      s.put([x,y,h+3],0xfff6c9,0.31,2,3);
    }
  } },
  shoulder: { n:7, fps:21, turn:16, reach:r=>r+14, up:40, ground(s,f,r) {
    for (const j of [-1,1]) {
      const x = Math.min(1,0.28+0.22*f)*(r-8);
      s.line([Math.max(0,x-27),j*11,0],[x,j*12,0],0x473323,0.8,3);
      s.line([Math.max(0,x-23),j*11+2,0],[x,j*12+2,0],0xad8863,0.5,1.5);
      for (let i=0; i<5; i++) {
        const d = (i*3+f*2.8)%25;
        s.put([x-d,j*(11+i*2),Math.max(0,6-f)],i%2 ? 0x7f6750 : 0x4d351e,0,2,3);
      }
    }
  }, air(s,f,r) {
    const x = Math.min(1,0.24+f*0.18)*(r-3), lift = 19-f*1.25;
    const p:P3 = [x,0,lift];
    // 先頭は分厚い肩当ての縁。後ろへ砂が弾ける。
    for (const side of [-1,1]) {
      const edge:P3=[x-9,side*10,lift+3], tail:P3=[x-16,side*14,lift+1];
      if (f<5) {
        s.line(p,edge,tar,7-f,6-f);
        s.line(p,edge,STEEL[2],5-f,3);
        s.line(p,edge,STEEL[0],2,1);
        s.line(edge,tail,0x855c39,3,1);
        s.put(edge,0xffd08c,0.14,3,2);
      }
      const end:P3=[x-13-f*3,side*(10+2*f),lift+Math.sin(f*0.76)*4];
      s.line(edge,end,STEEL[f<3?1:3],2.2-f*0.23,0.4);
    }
  } },
  // 結び目が飛び、引きずっていた二本の縄が逆に地面へ跳ねる。
  looseEnds: { n:7, fps:17, turn:8, reach:r=>r+6, up:18, ground(s,f,r) {
    for (const side of [-1,1]) {
      const end = [0.31,0.57,0.88,1,0.89,0.63,0.38][f], a = side*(1+0.41*f);
      const points:P3[] = [];
      for (let j=0; j<=22; j++) {
        const u = j/22, t = a+side*(u*1.97+Math.sin(u*5)*0.51);
        const d = 6+end*(r-9)*u;
        points.push([Math.cos(t)*d,Math.sin(t)*d,Math.sin(u*Math.PI)*Math.max(0,5-f)*1.2]);
      }
      twine(s,points,1.22);
      const [x,y,z] = points[22];
      s.put([x,y,z],tar,0,7,5);
      s.put([x,y,z+1],HEMP[0],0,5,3);
      if (f<4) for(let j=-1;j<=1;j++) s.line([x,y,z+1],[x+j*3-2,y-5,z+4-j],HEMP[j?1:0],1.2);
    }
  } },
  heelBlade: { n:5, fps:21, turn:16, reach:()=>26, up:18, air(s,f) {
    for (const b of [-1,1]) {
      const y = b*(9+f*1.8), tail = -16+f*6;
      const p:P3=[tail,y,6], q:P3=[tail+7,y+b*4,8+f*0.55], tip:P3=[tail+12,y,9];
      s.line(p,q,tar,3,6); s.line(q,tip,tar,6,1);
      s.line(p,q,STEEL[3],1,4); s.line(q,tip,STEEL[2],4,0.5);
      s.line(p,q,STEEL[1],0.5,1.8); s.line(q,tip,STEEL[0],2,0.5);
      if (f>1) s.put([tail-5,y+b*2,8],0xb02e25,0,2,2);
    }
  } },
};
