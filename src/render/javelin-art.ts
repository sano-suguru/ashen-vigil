import { GLOW, rand, type P3 } from './cels';
import { EARTH, STEEL, WOOD, twine, knot, type Strike } from './strikes';

const dark = 0x1c1718;

export const JAVELIN_ART: Record<string, Strike> = {
  heelSweep: { n: 6, fps: 24, turn: 32, reach: () => 40, up: 26,
    air(s,f) {
      const reach = [18,27,28,24,18,12][f], z = 12 + f*0.7, k = 1-f*0.15;
      const a = -Math.PI-0.42+f*0.2;
      const end: P3 = [Math.cos(a)*reach,Math.sin(a)*reach,z];
      const base: P3 = [Math.cos(a)*(reach-11),Math.sin(a)*(reach-11),z+3];
      s.line(base,end,0x2c211b,5*k,6*k);
      s.line(base,end,STEEL[2],2*k,4*k);
      s.put(end,STEEL[0],0,2.8*k,3*k);
      for (const side of [-1,1]) {
        const sweep = Array.from({length:14},(_,i) => {
          const b = (i/13*1.77+1.41 + 0.21*f)*side;
          return {p:[Math.cos(b)*reach,Math.sin(b)*reach,10+2*Math.sin(b)] as P3,w:(0.8+0.15*i)*k};
        });
        s.stroke(sweep, side > 0 ? WOOD[0] : STEEL[1]);
      }
    }
  },
  knot: { n: 10, fps: 17, turn: 1, up: 28, reach: () => 38,
    air(s, f) {
      for (let i = 0; i < 3; i++) {
        const a = 2.0944 * i + f * 0.29, k = 1 + Math.sin(f / 3) * 0.7;
        const path = Array.from({ length: 16 }, (_, j): P3 => {
          const t = j / 15, b = a + t * 2.1, d = (1 + Math.sin(t * Math.PI) * 12) * k;
          return [d * Math.cos(b), d * Math.sin(b), 9 + t * 8];
        });
        twine(s, path, 1.1);
      }
      knot(s, [0, 0, 12]);
      s.put([1, -1, 13], 0xffdfa8, 0.69, 2);
    } },
  breakCord: { n: 6, fps: 27, turn: 1, up: 26, reach: () => 40,
    air(s, f) {
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4 + f * 0.14, r = 4 + f * (3 + rand(i, 1) * 1.5);
        const path = Array.from({ length: 7 }, (_, j): P3 => {
          const d = r + j * 1.2, b = a + (0.16 - f * 0.021) * j;
          return [d * Math.cos(b), d * Math.sin(b), 11 + 4 * Math.sin(a * 2 + j * 0.87) - 0.25 * f * f];
        });
        twine(s, path, 1.2 - 0.17 * f);
      }
    } },
  pairedWings: { n: 7, fps: 22, turn: 8, up: 42, reach: () => 38,
    air(s, f) {
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
        const x = (i - 3) * 3.6, y = side * (f + 2) * 2.9, z = 11 + i * 3 - 0.35 * f ** 2;
        s.blade([x, y, z], [x - 11, y * 1.41, z + 11], u => Math.sin(u * Math.PI) * 2.6 + 0.5,
          (_, v) => v < -0.13 ? STEEL[1] : v < 0.25 ? STEEL[0] + GLOW : 0x7695a2);
      }
    } },
  coffinNail: { n: 10, fps: 14, turn: 8, up: 54, reach: () => 26,
    air(s, f) {
      const z = f === 0 ? 20 : f === 1 ? 3 : 0;
      const x = f === 1 ? -8 : -10;
      s.line([0, 0, z], [x, 0, z + 22], dark, 2, 7);
      s.line([0, 0, z], [x, 0, z + 22], 0x52504a, 1, 4);
      s.line([-1, 0, z + 3], [x + 1, 0, z + 18], 0xb9b3a3, 1);
      s.line([x, 0, z + 15], [x + 5, 0, z + 18], 0x3f1d14, 3);
      s.line([x, 0, z + 15], [x + 4, 0, z + 17], 0xba5d37, 1);
      s.line([x - 5, 0, z + 20], [x + 4, 0, z + 24], dark, 5);
      s.line([x - 5, 0, z + 21], [x + 4, 0, z + 25], 0x817666, 2);
      s.put([x + 1, 0, z + 24], STEEL[1], f >= 8 ? 0.9 : 0.3, 3, 1);
      if (f >= 1 && f <= 3) for (let i = 0; i < 8; i++) {
        const a = i * 2.4;
        s.put([f * 6 * Math.cos(a), f * 6 * Math.sin(a), (4 - f) * rand(i, 4) * 6], WOOD[i % 4], 0, 3, 3);
      }
    } },
  nailHole: { n: 7, fps: 25, turn: 1, up: 72, reach: () => 44,
    air(s, f) {
      const z = 12 * f;
      if (f < 4) {
        s.line([0, 0, z], [5 * f - 10, 0, z + 22], dark, 1, 5);
        s.line([0, 0, z], [5 * f - 10, 0, z + 22], 0xa09989, 1, 2);
        s.put([5 * f - 10, 0, z + 22], 0x817666, 0, 9, 4);
      }
      for (let i = 0; i < 14; i++) {
        const a = 2.4 * i, r = (f + 1) * (3 + rand(i) * 2.5), h = (6 - f) * 3.6 * rand(i, 3);
        s.line([r * Math.cos(a), r * Math.sin(a), h], [(r + 4) * Math.cos(a), (r + 4) * Math.sin(a), h + 4], i % 3 ? EARTH[i % 4] : STEEL[1], 3, 1);
      }
    } },
};
