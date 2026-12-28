// 盾に重ならない背後の鏡と、斬り込んだ道を遅れて滑ってくる葬列。
import { cel, Sheet, GLOW, turnOf, rand, type Cel, type P3 } from './cels';
import { FIRE, STEEL, WOOD, type Strike } from './strikes';
import { bierModel } from '../art/stack/fxprops';

const dark = 0x1b1517, copper = [0xffe3a3, 0xe79b4e, 0xa85627, 0x673119];
const blank = [0xf3ffff, 0xaddade, 0x68999c, 0x486679, 0x2d323f];
const radial = (d: number, a: number, z: number): P3 => [d * Math.cos(a), d * Math.sin(a), z];

export function bierCel(a: number, full: boolean): Cel | null {
  const turn = turnOf(a, 16);
  return cel(`bier|${turn}|${full}`, () => {
    const s = new Sheet(turn * Math.PI / 8, 28, 24);
    s.model(bierModel(full), [0, 0, 0]);
    if (full) for (const y of [-7, 7]) {
      s.put([-13, y, 15], 0xecc48e, 0, 2, 4);
      s.put([-13, y, 19], FIRE[2], 0.75, 3, 4);
      s.put([-13, y, 19], FIRE[0], 1, 1, 2);
    }
    return s;
  });
}

export function mirrorCel(a: number, time: number): Cel | null {
  const turn = turnOf(a, 16), f = Math.floor(time * 10) % 12;
  return cel(`glass|${turn}|${f}`, () => {
    // 真横からも、割れた面の幅が少し残るように傾ける。
    const s = new Sheet(Math.PI / 2 - 0.82 * Math.cos(turn * Math.PI / 8), 18, 16, 15);
    for (let z = -11; z <= 11; z++) for (let y = -9; y <= 9; y++) {
      const d = ((z / 11) ** 2 + (y / 8.5) ** 2);
      if (d > 1) continue;
      const v = z - 0.8 * y;
      const k = d > 0.85 ? dark : d > 0.66 ? (z > 0 ? STEEL[1] : STEEL[3]) : blank[v < -6 ? 3 : v > 7 ? 1 : 2];
      s.put([-0.16 * z, y, z], k, 0, 2, 2);
      if (d < 0.56 && Math.abs(v - (f - 5) * 2.3) < 1.2) s.put([-0.16 * z, y, z], blank[0], 0.72, 2, 2);
    }
    s.line([1, -2, -9], [0, 1, -2], blank[4]);
    s.line([0, 1, -2], [-1, -3, 3], blank[4]);
    s.line([-1, -3, 3], [-1, 3, 7], blank[4]);
    s.line([0, 1, -2], [-1, 5, 2], blank[1]);
    for (const h of [-11, 11]) {
      s.put([-0.16 * h, 0, h], dark, 0, 5, 5);
      s.put([-0.16 * h, 0, h], copper[1], 0.19, 3, 3);
    }
    return s;
  });
}

export function coinCel(n: number): Cel | null {
  return cel(`pledge|${n}`, () => {
    const s = new Sheet(0, 9, 6, 5);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 8;
      s.put([x, 0, 0], dark, 0, 7, 5); s.put([x, 0, 0], dark, 0, 5, 7);
      s.put([x, 0, 0], copper[1], 0, 5, 5);
      s.put([x, 0, 0], copper[3], 0, 2, 3);
      s.put([x - 1, 0, 2], copper[0], 0.58, 3, 1);
    }
    return s;
  });
}

/** 脚を横切る半分を描く。根や杭と違い錠前の下から鎖が伸びる。 */
export function ankleIron(radius:number): Cel | null {
  const r = Math.min(22,Math.max(7,Math.round(radius/3)*3));
  return cel(`ankle|${r}`,()=> {
    const s = new Sheet(0,r+18,17);
    for (let i=-6; i<6; i++) {
      const p = radial(r,Math.PI/2+i*0.24,7), q = radial(r,Math.PI/2+(i+1)*0.24,7);
      s.line(p,q,dark,5);
      s.line(p,q,i%3===0 ? STEEL[1] : STEEL[3],2.5);
    }
    for (let i=0; i<5; i++) {
      const p:P3 = [r*0.25+i*3,r*0.86+i*2,6-i*1.35];
      s.put(p,dark,0,5,i%2?4:6);
      s.put(p,STEEL[i%2?1:2],0,3,i%2?2:4);
    }
    s.put([r*0.22,r*0.86,6],dark,0,8,9);
    s.put([r*0.22,r*0.86,6],copper[2],0,6,6);
    s.put([r*0.22,r*0.86,7],copper[0],0.12,6,2);
    s.put([r*0.22,r*0.86,5],dark,0,2,3);
    return s;
  });
}

export const RETINUE_ART: Record<string, Strike> = {
  ironKnot: { n:8, fps:17, turn:1, reach:()=>35, up:24, ground(s,f) {
    const r = 7 + (7-f)*2.5;
    for (let i=0; i<5; i++) {
      const a = i*1.257+0.36, p = radial(r,a,0), q = radial(r+6,a+0.17,2);
      s.line(p,q,dark,5,4);
      s.line(p,q,STEEL[2],2.5,2);
      s.put(p,copper[0],0,2,2);
    }
    const head:P3 = [0,0,1+Math.max(0,5-f)*2.2];
    s.line([0,0,0],head,dark,4,6);
    s.line([0,0,0],head,STEEL[3],2,3);
    s.put(head,dark,0,11,6);
    s.put(head,copper[1],0,8,4);
    s.put(head,copper[0],0.1,6,2);
  } },
  // 息が地面に集まり、再び吸い込むと胸まで上る。足場に残る骨と同じ青緑。
  soulGlass: { n:7, fps:14, turn:1, reach:()=>27, up:34, air(s,f) {
    for (let i=0; i<6; i++) {
      const a = i*2.4 + f*0.14, r = 4 + (6-f)*2.8;
      const p = radial(r,a,(6-f)*(i%3+1.2));
      const q = radial(r+4,a-0.15,p[2]+3);
      s.line(p,q,0x183838,5,0.8);
      s.line(p,q,0x7dc7ad,3,0.4);
      s.put(p,0xcde8dc,0.35,2,2);
    }
  } },
  inhale: { n:7, fps:15, turn:1, reach:()=>28, up:38, front:6, air(s,f) {
    for (let i=0; i<3; i++) for (let j=4; j>=0; j--) {
      const t = f - j*0.3;
      if (t<0) continue;
      const p = radial(19-t*3,i*2.094+t*0.42,1+t*4.6);
      s.put(p, 0x20473c,0,5-j*0.55,6-j*0.66);
      s.put(p, j<2 ? 0xc0ffd9 : 0x5ca488,0.27,3-j*0.5,4-j*0.5);
    }
  } },
  // 三打目の合図。足元では従者の輪に隠れるので、敵の頭上に軍旗の裂け端を出す。
  pennant: { n:9, fps:14, turn:1, reach:()=>28, up:101, air(s,f,r) {
    const y = Math.max(39,r)+[8,3,0,1,2,2,3,6,11][f], length = [7,13,17,18,18,18,16,11,5][f];
    const ink = 0x181517;
    s.line([0,0,y],[0,0,y+21],ink,4,4);
    s.line([0,0,y],[0,0,y+20],0xd3a654,1.7);
    s.line([0,0,y-2],[0,0,y+4],ink,1,8);
    s.line([0,0,y],[0,0,y+4],0xfce7ad,1,5);
    s.put([0,0,y+22],ink,0,5); s.put([0,0,y+22],0xffdb76,0.25,3);
    for (let i=1; i<=length; i++) {
      const z = y+19 + Math.round(Math.sin(i*0.42-f*1.33)*1.6) - Math.floor(i/9);
      const cut = Math.max(0,i-length+5);
      for (let j=0; j<=10; j++) {
        if (Math.abs(j-5)<cut) continue;
        const edge = !j || j===10 || cut && Math.abs(j-5)===cut;
        const c = edge ? ink : j===1 || j===9 ? 0xe6c486 :
          i===5 || j===5 && i<9 ? 0xfff1cf : Math.sin(i*0.37-f*1.33)>0 ? 0x47867c : 0x194241;
        s.put([-i,0,z-j],c);
      }
    }
  } },
  lookingGlass: { n: 7, fps: 23, turn: 16, up: 45, reach: r => r + 8,
    air(s, f, r) {
      for (let i = 0; i < 28; i++) {
        const a = 1.34 * (rand(i, 2) - 0.5), k = (f + 1) / 7, d = 14 + (r - 14) * (0.54 + 0.46 * rand(i, 4)) * Math.sqrt(k);
        const z = 13 + Math.sin(k * Math.PI) * rand(i, 6) * 21 - k * k * 13;
        s.blade(radial(d - 9 - rand(i, 6) * 12, a + 0.08, z + 5), radial(d, a, z),
          u => (1 - u) * (0.95 + rand(i, 9) * (1.18 - k) * 4), (u, v) => v < -0.2 || u > 0.75 ? blank[0] + GLOW : blank[i % 4 + 1], blank[4]);
      }
    } },
  pyre: { n: 9, fps: 21, turn: 8, up: 51, reach: () => 44,
    air(s, f) {
      s.model(bierModel(true), [0, 0, Math.max(0, 5 - 2 * f)], 0, 0, Math.max(0, 1 - f * 0.14));
      for (let i = 0; i < 13; i++) {
        const x = (rand(i, 4) - 0.5) * 35, y = (rand(i, 8) - 0.5) * 19, v = Math.sin((f + 1) / 10 * Math.PI);
        s.blade([x, y, 3], [x - 8, y, 8 + v * (19 + rand(i, 13) * 19)], u => (1 - u) * v * 4,
          (u, d) => FIRE[Math.floor(u * 2 + Math.abs(d) * 2)] + GLOW);
      }
    } },
  emptyBier: { n: 6, fps: 20, turn: 8, up: 24, reach: () => 34,
    air(s, f) {
      s.model(bierModel(false), [0, 0, Math.max(0, 5 - f * 1.7)], 0, 0, Math.max(0, 1 - f * 0.24));
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4, z = Math.sin(f / 5 * Math.PI) * rand(i, 2) * 18;
        s.line(radial(8 + f * 3, a, z), radial(15 + f * 3, a, z + 2), WOOD[i % 4], 1.8);
      }
    } },
  slipCut: { n: 7, fps: 30, turn: 16, up: 42, reach: r => r + 7,
    air(s, f, r) {
      const t = (f + 1) / 7;
      for (const y of [-14, 14]) {
        const h = y < 0 ? 12 : 24;
        s.blade([r * t * t, y * 0.6, h * 0.54], [r * Math.sqrt(t), -y * 1.3, h + 4],
          u => 2.8 * (1 - Math.abs(u - 0.6)), (u, v) => v < -0.38 ? blank[1] + GLOW : blank[u > 0.4 ? 3 : 4]);
      }
      for (let i = 0; i < 9; i++) {
        const x = r * t + rand(i, 9) * 25 - 25, y = 26 * (rand(i, 3) - 0.5);
        s.line([x - 9, y, 3], [x + 4, y, 6], blank[i % 4], 1.4);
      }
    } },
  copperEdge: { n: 6, fps: 25, turn: 16, up: 36, reach: r => r + 5,
    air(s, f, r) {
      const k = (f + 1) / 6;
      s.blade([Math.max(0, (k - 0.53) * r * 2), 0, 24], [Math.min(1, 2.4 * k) * r, 0, 6],
        u => (0.58 + Math.sin(u * Math.PI)) * 4 * (1 - k), (_, v) => v > 0.2 ? copper[0] + GLOW : v < -0.6 ? dark : copper[2]);
      for (let i = 0; i < 8; i++) {
        const x = r / 2 + (rand(i, 2) - 0.5) * k * r;
        s.put([x, (rand(i, 4) - 0.5) * k * 50, 10 + rand(i, 7) * (1 - k) * 26], copper[i % 3], 0.66, 3, 2);
      }
    } },
};
