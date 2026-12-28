// 突き刺さった矢柄、肩の高さで散る布くず、壁から手前に返る破片。
import { rand, type P3, type Sheet } from './cels';
import { BONE, EARTH, STEEL, STONE, type Strike } from './strikes';

function chips(s: Sheet, f: number, seed: number, scale: number): void {
  for (let i = 0; i < 13; i++) {
    const side = i % 2 ? 1 : -1, a = rand(seed + 3, i);
    const t = Math.min(1, (f + 0.36) / (4 + rand(i, seed) * 4));
    if (t === 1) continue;
    const x = 7 - scale * (7 + a * 21) * t;
    const y = side * (2 + scale * (2 + rand(i, 12) * 23) * t);
    const z = (1 - t) * (5 + 12*a) + 4*t*(1-t) * (4 + rand(i, 5)*11);
    const w = (1.2 + rand(4, i) * 3.5) * scale * (1 - 0.55*t);
    const p: P3 = [x, y, z], end: P3 = [x + w*0.65, y - side*w, z - w*0.8];
    s.line(p, end, EARTH[4], w+1.4, w);
    s.line(p, end, STONE[i%3], w*0.88, 0.6);
    if (!f) s.line([7, y*0.7, z], p, BONE[1], 1.1, 0.5);
  }
}

export const IMPACT_ART: Record<string, Strike> = {
  wallCrash: { n: 8, fps: 19, turn: 16, reach: () => 37, up: 36, seeds: 2, front: 4,
    ground(s, f) {
      for (const side of [-1, 1]) {
        const d = (f + 1) * 3;
        for (let i = 1; i < 8-f; i++) {
          const x = 9 - f - i*0.9, y = side * (d + rand(i, 0) * 6);
          s.put([x, y, 0], EARTH[i%2 + 1], 0, 3, 2);
          s.put([x - f, y + side*2, 0], EARTH[4]);
        }
      }
    },
    air(s, f, _r, seed) { chips(s, f, seed, 1); }
  },
  wallPin: { n: 14, fps: 12, turn: 16, reach: () => 35, up: 36, front: 9,
    air(s, f) {
      if (f < 5) chips(s, f*1.45, 7, 0.7);
      // 尻が震え、矢尻は壁の同じ位置に残る。
      const y = [3.4,-2.7,1.6,-1.1,0.7,-0.4][f] ?? 0, u = f < 11 ? 1 : (14-f)/3;
      const along = (t: number, w = 0, z = 0): P3 => [9 - 37*t, y*t + w, 12 + (y*0.6 - 2)*t + z];
      s.line(along(0), along(1), 0x22160e, 4.6*u, 3.5*u);
      s.line(along(0,0,0.5), along(1), 0xdeae61, 2.2*u, 1.5*u);
      s.line(along(0), along(0.16), STEEL[1], 2.7*u);
      for (const side of [-1, 1]) {
        s.line(along(0.7), along(0.98,side*2,side*3), 0x261912, 1, 4*u);
        s.line(along(0.73), along(0.974,side*2,side*3), side > 0 ? 0x982c24 : BONE[0], 0.8, 2.4*u);
      }
      s.put(along(0.69), 0xe9d099, 0, 2*u, 3*u);
    }
  },
  bodyCheck: { n: 7, fps: 21, turn: 16, reach: () => 31, up: 31, front: 2,
    air(s, f) {
      const t = (f + 0.35) / 7;
      for (let i = 0; i < 12; i++) {
        const side = i%2 ? -1 : 1, d = 4 + t*(9 + rand(i, 2)*15), h = 4*t*(1-t);
        const x = 4 + t*(rand(i, 0) - 0.3)*18, y = side*d, z = 13*(1-t) + h*(4 + rand(i, 1)*8);
        const col = (i%3 ? EARTH : BONE)[i%3];
        s.line([x - 3, y - side*(1-t)*6, z - 2], [x, y, z], col, 0.4, 1.1 + (1-t)*1.2);
        if (f < 2 && i%2) s.put([x, -y, z - 4], STEEL[1], 0, 1, 2);
      }
    }
  }
};
