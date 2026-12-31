// 鈴を付けた時はまだ音を広げず、鳴り終える瞬間に舌が抜け落ちる。
import { Sheet, cel, rand, type P3, type Cel } from './cels';
import { BONE, EARTH, HOLY, STEEL, STONE, type Strike } from './strikes';

const BELL = [
  '.....kkk.....',
  '....kckck....',
  '....kkkkk....',
  '...kbddcck...',
  '..kbhaaacck..',
  '..kbaaadcck..',
  '..kahaaadck..',
  '..kahaaadck..',
  '.kbbaaaaadck.',
  'kbhhhbbbbback',
  'kkkkkkkkkkkkk',
];
const bronze: Record<string, number> = { k: 0x211515, h: 0xfff0af, b: 0xface72, a: 0xc78543, d: 0x945334, c: 0x5b2c20 };

function bell(s: Sheet, z: number, swing: number, fade: boolean): void {
  const [x,y] = s.at([0, 0, z]);
  BELL.forEach((row,j) => [...row].forEach((k,i) => {
    if (k === '.') return;
    s.dot(Math.round(x + swing * j / 10) + i - 6, Math.round(y) + j - 11, fade && k === 'a' ? bronze.d : bronze[k]);
  }));
  s.put([-swing * 0.5,0,z-1], bronze.k, 0, 4, 4);
  s.put([-swing * 0.5,0,z-1], bronze.b, 0, 2, 2);
}

export function gongCel(seconds: number): Cel | null {
  const last = seconds < 0.45, a = last || seconds > 2.38 ? Math.round(2*Math.sin(seconds*23)) : 0;
  return cel(`clapper|${a}|${last}`, () => {
    const s = new Sheet(0, 14, 20, 5);
    bell(s, 4, a, last);
    return s;
  });
}

function dust(s: Sheet, f: number, r: number, seed: number): void {
  for (let i = 0; i < 12; i++) {
    const t = (f + 0.6) / (4 + 3 * rand(i,seed,1));
    if (t >= 1) continue;
    const a = i*2.4 + seed, d = r*0.85*t;
    const x = d*Math.cos(a), y = d*Math.sin(a), z = 4*t*(1-t)*(3 + 13*rand(i,seed,4));
    const w = (1 - t*0.65) * (1.6 + rand(i,seed,3)*3.5);
    s.put([x,y,0], EARTH[3], 0, w+1, 1);
    s.line([x,y,z+1], [x+w*0.4,y,z-1], EARTH[4], w+1, w);
    s.line([x,y,z+1], [x+w*0.4,y,z-1], STONE[i%3], w, 1);
    if (w >= 3) s.put([x-0.6,y,z+2], BONE[0]);
  }
}

export const MACE_ART: Record<string, Strike> = {
  tremorDust: { n: 9, fps: 26, turn: 32, reach: r => r+8, up: 17, seeds: 2,
    ground(s, f, r, seed) {
      let p: P3 = [0,0,0];
      const side = seed === 1 ? -1 : 1, drift = Math.min(1, r/46);
      for (let j = 1; j <= Math.min(7, f*2+2); j++) {
        const u = j / 7, y = (rand(j,seed,42)-0.5)*13*drift;
        const q: P3 = [r*u, y, 0];
        if (j*0.6 + 5 >= f) {
          s.line(p,q,EARTH[4], 3.8-2.4*u, 2.2-1.5*u);
          if (j%3 !== 2) s.line([p[0],p[1],1.6],[q[0],q[1],1.3], f < 3 ? STONE[0] : EARTH[1],1.5,0.65);
          if (j === 3 || j === 5) {
            const elbow: P3 = [r*(u+0.05), y + side*drift*7, 0];
            s.line(q,elbow,EARTH[4],1.8,1.3);
            s.line(elbow,[r*(u+0.18),y + side*drift*11,0],EARTH[3],1.8,0.6);
          }
        }
        p = q;
      }
    },
    air(s, f, r, seed) {
      for (let i = 0; i < 3; i++) {
        const t = (f + 0.35 - i) / 6;
        if (t < 0 || t >= 1) continue;
        const x = r*(0.25 + 0.28*i + 0.13*t), y = (2+8*t)*(i%2 ? -1 : 1);
        const z = (3 + rand(i,seed,1)*7)*4*t*(1-t), w = 3.5-1.9*t;
        s.put([x,y,0],EARTH[3],0,w+1,1);
        s.line([x,y,z+1],[x+w*0.55,y,z],EARTH[4],w+1,w);
        s.put([x,y,z+1], STONE[i%2], 0, w, w*0.8);
      }
    }
  },
  chips: { n: 7, fps: 20, turn: 1, reach: () => 32, up: 22, front: 2, seeds: 3,
    air(s, f, r, seed) { dust(s, f, r, seed); }
  },
  resound: { n: 9, fps: 20, turn: 1, reach: () => 61, up: 42, front: 8,
    air(s, f, r) {
      if (f < 3) bell(s, 26 - f*3, f === 1 ? -3 : 3, false);
      for (const side of [-1,1]) for (let j = 0; j < 2; j++) {
        const t = (f + 0.25 - j*2) / 7;
        if (t < 0 || t >= 1) continue;
        const d = 10 + (r-10)*(2-t)*t;
        for (let i = -6; i < 6; i++) {
          const p = (k: number): P3 => [side*d*Math.cos(k*0.136), d*Math.sin(k*0.136), 18-8*t+k*0.45];
          const w = (1 - t)*2.3 * (1 - Math.abs(i/8));
          s.line(p(i),p(i+1),HOLY[j + (t > 0.5 ? 2 : 1)], w, w);
        }
      }
    }
  },
  cutQuill: { n: 6, fps: 24, turn: 16, reach: () => 25, up: 15, down: 12, front: 3,
    air(s,f) {
      const t = f/6;
      // 盾で受けた時の光と区別し、払った弾の位置で小さな金片を二つに割る。
      for (const sign of [-1,1]) {
        const x = 12*t, y = sign*(1+16*t), z = t*(14-26*t), w = 1-t*0.72;
        const a: P3 = [x,y,z], b: P3 = [x-6*w,y+4*w*sign,z+5*w];
        s.line(a,b,EARTH[4],4*w,2*w);
        s.line(a,b,STEEL[1],2.3*w,1.3*w);
        if (f < 3) s.line([x,y,z], [x+2,y+sign*3,z-4],HOLY[1],1.5,0.6);
        if (!f) s.line([0,0,0],[sign*6,-3,sign*4],STEEL[0],2,0.6);
      }
    }
  },
  clearBlades: { n: 6, fps: 26, turn: 16, reach: () => 95, up: 35, ahead: 27,
    air(s, f, r) {
      for (let i = 0; i < 13; i++) {
        const t = (f + 0.85 - (i%2)*0.72) / 6, a = (i-6)*0.185;
        const u = Math.cos(a), v = Math.sin(a), h = 7 + rand(i,4)*17, d = 12 + (r-12)*(1-(1-t)**2);
        const p: P3 = [u*d,v*d,h + t*7], back = d - (1-t)*(11+rand(i,2)*29);
        s.line([u*back,v*back,h],p,STEEL[i%2+1],0.25,1.9*(1-t));
        if (f < 4) s.line(p, [u*d - v*6,v*d + u*6,h+t*7], STEEL[0], 2.2*(1-t), 0.35);
      }
    }
  }
};
