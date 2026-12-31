import { cel, turnOf, Sheet, GLOW, noise, rand, type Cel, type P3 } from './cels';
import { EARTH, FIRE, STEEL, STONE, slash, rocks, spray, type Strike } from './strikes';

const turn = Math.PI * 2;
const ink = 0x17100c;

/** 水平な縁から黒い縦穴へ。上の土の塊ほど速くこぼれ、底が抜ける場所が残る。 */
export function pitCel(r: number, time: number): Cel | null {
  const size = Math.round(r / 3) * 3, f = Math.floor(time * 9) % 8;
  return cel(`pit|${size}|${f}`, () => {
    const s = new Sheet(0, size + 10, 18);
    s.plane(0, 0, 0, size + 6, (x, y, X, Y) => {
      const a = Math.atan2(y, x), d = Math.hypot(x, y) / size, p = noise(x * 0.051 + 40, y * 0.096 + 50, 11);
      const edge = d + (p - 0.5) * 0.14, i = Math.floor(a * 4.2);
      if (edge > 1.028) return 0;
      if (edge > 0.98) return (X + 3 * Y) % 5 > 2 ? 0 : i & 1 ? EARTH[0] : 0x685141;
      if (edge > 0.88) return p > 0.65 ? 0x6f4b2e : p < 0.45 ? 0x281911 : 0x453127;
      if (edge > 0.54) {
        const j = Math.floor(a * 9 + p) + (Math.floor(d * 6) % 2);
        return j % 7 === 0 ? 0x241613 : j % 3 === 0 ? 0x33231c : 0x483324;
      }
      if (edge > 0.48) return y < 0 ? 0x3c221c : 0x80583a;
      if (edge > 0.38 && y < 0) return i % 3 ? 0x271512 : 0x1d110d;
      return (X + Y) % 5 === 0 ? 0x130d0a : 0x0d0908;
    });
    for (let i = 0; i < 29; i++) {
      const k = ((i + f) % 8) / 8, d = (1 - k * 0.61) * size, a = i * 2.4;
      s.puff([Math.cos(a) * d, Math.sin(a) * d, 6 * k * Math.sin(Math.PI * k)], (3 + rand(i, 6) * 3.5) * (1 - k), EARTH, 0.94, i);
    }
    return s;
  });
}

export const EARTH_ART: Record<string, Strike> = {
  // 岩盤砕き。切り口が持ち上がり、その間の土が沈んで縁から小石が転げ落ちる。
  riftLip: { n: 10, fps: 20, turn: 32, reach: () => 34, up: 20, seeds: 3,
    ground(s, f, _r, q) {
      s.plane(0, 0, 0, 24, (x, y) => {
        if (Math.abs(x) > 16) return 0;
        const centre = 3 * Math.sin(x * 0.27 + q);
        const l = Math.abs(y - centre);
        if (l > 3.6 + 2 * rand(Math.floor(x), q)) return 0;
        return l < 2 ? 0x17120e : l > 3 || f >= 8 ? EARTH[3] : EARTH[1];
      });
    },
    air(s, f, _r, q) {
      const k = Math.min(1, (f + 1) / 3, (10 - f) / 4);
      for (let i = 0; i < 5; i++) {
        const x = -13 + i * 6.7, y = 3 * Math.sin(x * 0.27 + q), z = 4 + 9 * rand(q, i, 4);
        const tip: P3 = [x + 4 * k, y + (i % 2 ? 3 : -3), z * k];
        const a: P3 = [x, y, 0];
        s.blade(a, tip, u => 3.7 - u * 1.72, (u, v) => u > 0.8 ? 0xad9674 : v > 0.33 ? EARTH[2] : v < -0.1 ? 0x8c755a : 0x59483b, ink);
      }
      if (f < 5) rocks(s, 5, 2, 16, 16, (f + 1) / 6, q, EARTH, 1.1);
    } },
  subsidence: { n: 10, fps: 17, turn: 32, reach: r => r + 21, up: 19, seeds: 3,
    ground(s, f, r, q) {
      const k = Math.min(1, (f + 1) / 3, (10 - f) / 4);
      s.plane(0, 0, 0, r + 19, (x, y, X, Y) => {
        if (Math.abs(x) > 16.6) return 0;
        const side = Math.sign(y), chip = Math.floor(x / 4) + 21;
        const depth = r - Math.abs(y) + 5 * (rand(chip, q, side) - 0.5);
        if (depth < 0) return 0;
        if (depth < 1.8) return 0x8f7754;
        if (depth < 6.6 * k) return depth < 2.8 * k || chip % 3 === 0 ? 0x473528 : 0x30251e;
        if (depth < r * k) return noise(X * 0.05 + 71, Y * 0.09 + 54, q) < 0.52 ? 0x19110e : 0x211c16;
        return rand(Math.floor(x / 7), Math.floor(y / 6), q) > 0.5 ? 0x514334 : 0x463829;
      });
    },
    air(s, f, r, q) {
      for (const sign of [-1, 1]) for (let i = 0; i < 5; i++) {
        const t = (f - i % 3) / 6;
        if (t < 0 || t >= 1) continue;
        const x = (rand(i, sign, q) - 0.5) * 28, y = sign * (r - 2) * (1 - t * 0.83);
        const z = Math.sin(Math.PI * t) * (4 + rand(i, 5, q) * 9);
        s.put([x, y, z], ink, 0, 5, 4);
        s.put([x, y, z + 1.3], i % 2 ? EARTH[1] : 0x79634e, 0, 3, 3);
        if (i === 2 || i === 4) s.puff([x + 1, y, z], 3.5 + t * 4, EARTH, (1 - t) * 0.71, q);
      }
    } },
  executioner: { n: 7, fps: 22, turn: 16, reach: r => r + 14, up: 47,
    air(s, f, r) {
      const head = Math.min(1, 0.4 + f * 0.25), tail = Math.max(0, (f - 1) * 0.18);
      slash(s, { r, w: 22, a0: -2.75, a1: 3.53, z: 17, kx: 0.08, ky: -0.12, head, tail, ramp: [STEEL[0], 0xd9b7a0, 0x9c412a, 0x531410, 0x281219], glow: 0.35 });
      slash(s, { r: r - 16, w: 5, a0: -2.35, a1: 3.7, z: 16, kx: 0.09, ky: -0.12, head, tail, ramp: STEEL, glow: 0.17 });
    } },
  headsmansEdge: { n: 6, fps: 30, turn: 24, reach: r => r + 12, up: 46,
    air(s, f, r) {
      const x = r * (f + 0.42) / 5.42;
      for (let i = -2; i <= 2; i++) {
        const y = i * 7;
        s.line([x - 32 + Math.cos(i) * 12, y, 16], [x, y, 18], i % 2 ? 0x922f20 : 0x55201e, 1, 2.4);
      }
      s.blade([x, -19, 21], [x + 3, 19, 14], k => (1 - k * k) * 6 + 4, (_, v) => v > 0.5 ? STEEL[0] + GLOW : v > -0.6 ? STEEL[3] : 0xa8341c, ink);
      s.put([x + 1, -11, 18], ink, 0, 3, 3);
    } },
  pitfall: { n: 8, fps: 21, turn: 1, reach: r => r + 24, up: 57,
    ground(s, f, r) {
      for (let i = 0; i < 15; i++) {
        const a = i * turn / 15, p = (d: number, h: number): P3 => [d * Math.cos(a), d * Math.sin(a), h];
        s.blade(p(r + 11, 2), p(r * f * 0.13, 7), k => k * (8 - f) + 1, (_, v) => v < -0.3 ? EARTH[1] : EARTH[3], ink);
      }
    },
    air(s, f, r) {
      rocks(s, 17, 10, r * 0.96, 44, 0.13 * f, 9, STONE, 6);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, d = (0.25 + f * 0.12) * r;
        s.puff([d * Math.cos(a), d * Math.sin(a), f * 1.8], 11 + i % 4, EARTH, 0.69 - f * 0.085, i);
      }
    } },
  plough: { n: 7, fps: 21, turn: 16, reach: () => 37, up: 33, seeds: 3,
    ground(s, f) {
      s.line([-19, 0, 0], [18, 0, 0], ink, 8, 10);
      for (const i of [-1, 1]) {
        s.line([-19, 6 * i, 3], [15, 7 * i, 2], 0x9d673b, 4, 7);
        s.line([-19, 3 * i, 4], [19, 3 * i, 3], 0xca9660, 1.5, 2);
      }
      s.line([-14, 0, 0], [16, 0, 1], f % 2 ? 0x986a34 : 0x683e21, 1, 2);
    },
    air(s, f, _r, q) {
      const h = Math.max(0, 13 - 3 * f);
      if (h) s.blade([12, 0, 0], [-2, 0, h], k => 2.6 + 4 * k, (_, v) => v < 0 ? STEEL[2] : STEEL[4], ink);
      for (const side of [-1, 1]) {
        spray(s, 4, [4, 5 * side, 2], 1.82 * side, 0.61, 25, 16, 0.13 + f * 0.14, EARTH, q + side, 3.2);
      }
    } },
  flint: { n: 5, fps: 22, turn: 8, reach: () => 52, up: 31,
    air(s, f) {
      spray(s, 9, [0, 0, 3], Math.PI, 1.22, 43, 25, 0.16 + f * 0.17, FIRE, 5, 2, 1);
    } },
};

/** 畝の端と端はつながる。油壺の丸い油染みと見分けがつき、燃えても敵の膝まで。 */
export function furrow(a: number, time: number, fire: boolean): Cel | null {
  const t = turnOf(a, 32), f = Math.floor(time * (fire ? 8 : 3)) % 5;
  return cel(`furrow|${t}|${f}|${fire}`, () => {
    const s = new Sheet(t * turn / 32, 39, 18);
    s.plane(0, 0, 0, 36, (x, y, X, Y) => {
      const w = Math.abs(y + 2 * Math.sin(x * 0.14)), q = noise(31 + x * 0.07, 21 + y * 0.18, 2);
      if (Math.abs(x) > 31) return 0;
      if (w > 14 + 11 * q) return 0;
      if (w > 12 && (w > 16 || q < 0.35)) return (X + Y) % 3 ? 0 : 0x331e14;
      if (w > 8 + q * 4) return q < 0.48 ? EARTH[3] : q < 0.65 ? 0x66442b : 0x9c7443;
      if (fire) return q > 0.62 ? FIRE[3] + GLOW : q < 0.38 ? 0x37120b : 0x7a210a;
      const n = Math.sin(2 * w + x * 0.12 + f);
      return n > 0.85 && q > 0.54 ? 0x916232 : n > 0.3 ? 0x3e2716 : ink;
    });
    for (let i = 0; i < 8; i++) {
      const x = -28 + i * 8;
      if (fire) s.tongue([x, i % 2 ? 5 : -5, 0], 5 + rand(i, f) * 8, 4, FIRE, f + i);
      else s.puff([x, i % 2 ? 12 : -12, 1], 2 + rand(i, 4) * 2, EARTH, 1, i);
    }
    return s;
  });
}
