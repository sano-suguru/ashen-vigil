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

export const GARMENTS: Record<string,Strike> = {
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
