// 武器の形に応じた一打の跡。光だけで敵を覆わず、刃を通した所と当たりの向きを残す。
import { type P3 } from './cels';
import { arcs, blunt, CENSER, cracks, dust, EARTH, HOLY, slash, spearHead, spray, STEEL, STONE, type Strike } from './strikes';
import type { StrokePose } from '../art/stack/strokes';

const point = (blade: 'sword' | 'axe' | 'spear'): Strike => ({
  n: 5, fps: 24, turn: 64, reach: r => r+8, up: 33, ahead: 26,
  air(s, f, r) {
    const a = r * [0.28,0.54,0.75,0.66,0.47][f];
    const b = r * [0.86,1,1,0.91,0.74][f];
    const z = blade === 'axe' ? 13 : 16;
    const t = 1 - f * 0.17;
    if (blade === 'sword') {
      s.stroke([{ p: [a,0,z], w: 3 }, { p: [b-9,0,z], w: 6-f*0.85 }, { p: [b,0,z], w: 0.65 }],
        (_, e) => e > 0.88 ? STEEL[4] : e > 0.44 ? STEEL[0] : STEEL[2]);
      if (f < 3) for (const j of [-1,1]) s.line([a-8,5*j,z], [b-10,2*j,z], STEEL[1], 1, t);
    } else {
      spearHead(s,[a,0,z],[b,0,z],blade === 'spear' ? 3 : 4,t);
      if (blade === 'axe' && f < 3)
        s.blade([b-16,0,z-11], [b-6,0,z+6], k => 4*Math.sin(Math.PI*k), (_, e) => Math.abs(e) > 0.7 ? STEEL[0] : STEEL[3]);
      if (blade === 'spear' && f > 1)
        spray(s, 6,[b-8,0,z],Math.PI,0.3,27,4,(f-1)*0.28,STEEL,1,1);
    }
  },
});

const hew = (pick: boolean): Strike => ({
  n: 5, fps: 22, turn: 32, reach: r => r+6, up: 54, ahead: 21,
  air(s, f, r) {
    if (f < 4) {
      const head = [0.74,0.94,1,1][f], tail = [0,0.08,0.44,0.78][f];
      s.stroke(Array.from({ length: 13 }, (_, i) => {
        const t = tail + (head-tail)*i/12;
        return { p: [r * (0.24 + 0.72 * Math.sin(t*1.84)), (pick ? -12 : 7)*(1-t), 44 - 39*t*t] as P3,
          w: (pick ? 8 : 5) * (0.18 + i/15) * (1 - f * 0.17) };
      }), (_, e) => e > 0.72 ? STEEL[3] : e < 0.2 ? STEEL[0] : pick ? STONE[1] : STEEL[1]);
    }
    if (pick && f < 3) {
      const d = r*0.92, z = [23,12,5][f];
      s.blade([d-2,0,z+5],[d+4,0,z-5],u => 5 * (1-u) + 0.6,(_, v) => v > 0.1 ? STONE[2] : STEEL[0]);
    }
    if (f > 0) spray(s,7,[r*0.8,0,2],pick ? Math.PI : 0,1.1,18,9,f*0.21,EARTH,7);
  },
});

// 弦が跳ね返る面をその射型と揃える。矢羽根は走る矢と間違えないよう足元へ落とす。
const bow = (tilt: number, len: number, bend: number): Strike => ({
  n: 5, fps: 25, turn: 32, reach: () => 46, up: 43, ahead: 8,
  air(s, f) {
    const k = [-0.82,1,-0.43,0.25,0][f] * bend, y = -Math.sin(tilt)*len, z = Math.cos(tilt)*len;
    if (f < 4) {
      const line = Array.from({ length: 13 }, (_, i) => {
        const t = i/6-1;
        return { p: [10+(1-t*t)*k, t*y, 17+t*z] as P3, w: 1.4 };
      });
      s.stroke(line,f < 2 ? 0xe6d5b3 : 0xa18d6f);
    }
    for (const i of [-1,1]) {
      const t = (f+1)*0.2, d = 13 + t * (16+i*4), a = 1.1*f + i;
      s.blade([d,i*t*10,16-11*t*t],[d+5*Math.cos(a),i*t*10+6*Math.sin(a),19-11*t*t], u => 2*(1-u*u), (_,e) => e > 0 ? 0xd8cfc1 : 0x8a6a61);
    }
  },
});

const [inside,outside] = arcs([[1.52,-1.52,-0.18,0,2],[-1.61,1.61,-0.15,0,0]], { w: 8 });
const [bit,backbit,beard] = arcs([[1.1,-1.02,0.19,0,3],[0.91,-0.82,-0.13,0,-1],[-1.55,1.6,0.28,0,1]],{ w: 11, heavy: true });

// 振り返る軸足から刃までが一度につながるのは命中の瞬間だけ。背後の予兆を覆わない。
const aftercut = (side: number): Strike => ({
  n: 5, fps: 29, turn: 32, reach: r => r + 7, up: 39, ahead: 10,
  air(s, f, r) {
    const head = [0.56,0.79,0.96,1,1][f], tail = [0.06,0.31,0.55,0.77,0.91][f];
    const path = { a0: side*1.78, a1: -side*1.78, head, tail, z: 14, ky: side*0.17, glow: 0 };
    slash(s, { ...path, r, w: 6.5-f*0.63, keep: 1-f*0.09, ramp: [STEEL[0],0x95a7bd,STEEL[3],STEEL[4]] });
    if (f < 3) {
      slash(s, { ...path, r: r*0.82, w: 3, tail: tail+0.17, keep: 0.71, ramp: [STEEL[2],STEEL[3],STEEL[4],STEEL[4]] });
      const a = side * (1.78 - 3.56*head);
      const p = (d: number): P3 => [Math.cos(a)*d,Math.sin(a)*d,14 + side*0.17*Math.sin(a)*d];
      s.stroke([{ p:p(21 + 6*f),w:1 }, { p:p(r*0.69),w:4.5-f }, { p:p(r),w:1 }], STEEL[2]);
    }
  },
});

export const TRAILS: Record<StrokePose | 'spit' | 'backbit' | 'backShield' | 'backEdge' | 'fellRight' | 'fellLeft', Strike> = {
  fellLeft: aftercut(1), fellRight: aftercut(-1),
  backEdge: arcs([[-1.31,1.3,-0.23,0,0]], { w: 6 })[0],
  backShield: {
    n: 4, fps: 24, turn: 32, up: 28, reach: r => r + 8,
    air(s, f, r) {
      const x = [0.56,0.8,0.97,1][f]*r, y = 7 + 2*f;
      const k = f === 0 ? STEEL[2] : f === 1 ? 0xffe6ab : STONE[1];
      for (const sign of [-1,1]) {
        const v = sign*y;
        s.stroke([{ p:[x-9,1.35*v,19], w:1 }, { p:[x,v,16], w:3.3-f*0.72 }, { p:[x-4,0.63*v,10], w:1 }], k);
      }
      if (f > 0) spray(s, 6, [x-3,0,8], 0, 1.59, 10, 6, f / 4, STONE, 2);
    },
  },
  inside, outside, fence: point('sword'), splitter: hew(false),
  press: {
    n: 4, fps: 22, turn: 16, reach: r => r+8, up: 35, ahead: 13,
    air(s,f,r) {
      for (const side of [-1,1]) {
        const a = side*(7+f*2), b = [0.71,0.93,0.98,1][f]*r;
        s.stroke([{p:[b-12,1.35*a,24],w:1},{p:[b,a,17],w:4-f},{p:[b-6,1.25*a,9],w:1}],f < 2 ? STEEL[1] : STONE[1]);
      }
      spray(s, 9, [r*0.72,0,12],0,1.25,14,6,(f+1)*0.23,STONE,3);
    },
  },
  bit, backbit, beard, pike: point('axe'),
  wheel: {
    n: 7, fps: 23, turn: 32, reach: r => r+8, up: 39, front: 7,
    air(s, f, r) {
      const head = [0.29,0.48,0.64,0.83,1,1,1][f], tail = [0,0.12,0.28,0.42,0.57,0.78,0.92][f];
      slash(s, {r, w: 13, a0: 1.39, a1: -4.89, head, tail, z: 15, ky: -0.15, keep: 1-f*0.085});
      if (f < 5) slash(s,{r:r*0.77, w:4, a0:1.37,a1:-4.91,head,tail:tail+0.13,z:13,ky:-0.15,keep:0.68,glow:0});
    },
  },
  withdraw: point('spear'),
  part: arcs([[1.5,-1.5,-0.14,0,0]],{w:6})[0],
  spit: {
    n: 7, fps: 29, turn: 64, reach: r => r+9, up: 28, ahead: 48,
    air(s, f, r) {
      // 一本の柄の延長線上に、猪を受け止める横木と、引き戻すときの擦れ。
      const k = 1-f*0.118, u = Math.min(1, r/52);
      const d = r*[0.97,1,1,0.96,0.86,0.68,0.48][f], b = d-22*u;
      const start = Math.min(r*0.2,29);
      s.line([start,0,16], [b,0,15], 0x201b12, 3.5*k, 4*k);
      s.line([start,0,16], [b,0,15], 0xa4865f, 2*k, 2.4*k);
      s.line([b,-7*u,15], [b,7*u,15], STEEL[4], 4*k);
      s.line([b,-6*u,16], [b,6*u,16], STEEL[1], 2*k);
      spearHead(s,[b-2*u,0,15],[d,0,15],4.8*k,1);
      if (f < 3) {
        for (const side of [-1,1]) {
          s.line([r*0.37,side*6,15],[b,side*4,15], STEEL[1],0.3,1.6*k);
          s.line([b,side*6*u,15],[b-6*u,side*5*u,15],STEEL[2],1.7,0.6);
        }
      } else if (r > 40) {
        for (const i of [1,2,3]) {
          const x = d*0.91+i*(f-2)*4;
          s.line([x,4-i*3,17],[x+7,3-i*3,17-0.56*(f-2)*i],STEEL[1],1,0.45);
        }
      }
    }
  },
  prongs: {
    n: 5, fps: 21, turn: 32, reach: r => r+12, up: 32, ahead: 18,
    air(s,f,r) {
      const d = [0.7,1,0.85,0.64,0.49][f]*r, gap = [26,23,15,9,4][f];
      for (const side of [-1,1]) {
        s.stroke([{p:[d-18,side*(gap+2),15],w:1},{p:[d,side*gap,11],w:5-f*0.7},{p:[d-5,side*(gap-7),11],w:1}],(_,e) => e > 0.6 ? STEEL[3] : STEEL[0]);
        if (f > 1) spray(s,4,[d,side*gap,5],-side*Math.PI/2,0.32,20,8,(f-1)*0.23,EARTH,7);
      }
    },
  },
  pick: hew(true), lower: blunt(-1.44,1.44,-0.12,-3),
  starfall: {
    n: 6, fps: 19, turn: 1, reach: r => r+13, up: 46, ahead: 6,
    ground(s,f,r) { cracks(s, r*0.97, 1 - f*0.13, 7, 9, { wide: 1.4 }); },
    air(s,f,r) {
      if (f < 3) {
        s.line([0,0,40-f*13],[0,0,6],STONE[3],6-f*2,0.73);
        s.puff([0,0,6],9-f,STONE,0.88-f*0.24,0);
      }
      const k = (f+1)/6;
      for (let i=0; i<8; i++) spray(s,5,[0,0,5],i*Math.PI/4,0.28,r+8,16,k,i%2 ? STONE : EARTH,i+3,2.3);
      dust(s,14,r*k,7,0.8-k*0.68,1);
    },
  },
  lift: {
    n: 5, fps: 22, turn: 32, reach: r => r+17, up: 51, ahead: 14,
    air(s,f,r) {
      for (let i=-1; i<=1; i++) {
        const x = r*(0.39+f*0.12), y = i*(12+f*3);
        s.stroke([{ p:[x-11,y,3+3*f], w:0.8 },{ p:[x,y,8+f*6], w:6-f },{ p:[x+5,y,14+f*7], w:1 }],
          (_,e) => e > 0.68 ? STONE[2] : STONE[0]);
        spray(s,5,[r*0.59,y,4],0,0.19,25,28,(f+1)*0.18,EARTH,i+5);
      }
    },
  },
  longdraw: bow(0.05,20,12), cant: bow(1.38,16,8), drawback: bow(-0.83,14,7), parting: bow(0.56,15,10),
  cense: CENSER,
  beacon: {
    n: 6, fps: 18, turn: 1, reach: r => r+10, up: 52,
    ground(s,f,r) {
      const d = r*[0.38,0.74,0.96,1,1.03,1.04][f];
      for (let i=0; i<6; i++) {
        const a = i*Math.PI/3, x = Math.cos(a), y = Math.sin(a);
        s.line([x*d*0.46,y*d*0.46,0],[x*d,y*d,0],HOLY[3],3-f*0.37,1-f*0.15);
      }
    },
    air(s,f,r) {
      if (f < 3) s.line([0,0,48-10*f],[0,0,3],HOLY[1],3-f,0.84);
      s.tongue([0,0,1], [18,32,25,20,13,7][f],12-1.5*f,HOLY,0.2,0.11);
      for (let i=0; i<6; i++) spray(s,3,[0,0,1],i*Math.PI/3,0.32,r,18,(f+1)*0.15,HOLY,9+i);
    },
  },
  crook: {
    n: 6, fps: 22, turn: 64, reach: r => r+12, up: 32, ahead: 24,
    ground(s,f,r) {
      const a = [0.03,0.06,0.16,0.32,0.65,0.83][f], b = [0.61,0.94,1,1,1,1][f];
      s.line([r*a,0,0],[r*b,0,0],HOLY[1],3-f*0.45,0.88);
      for (let d=18; d<r; d+=18) if (d >= r*a && d <= r*b)
        for (const side of [-1,1]) s.line([d-6,side*11,0],[d,side*2,0], HOLY[3],2,0.85-f*0.13);
    },
    air(s,f,r) {
      for (let x=27; x<=r; x+=28) {
        const age = f+1-2*x/r;
        if (age>0 && age<4) spray(s,5,[x,0,1],0,1.17,16,15,age/4,HOLY,x);
      }
    },
  },
};
