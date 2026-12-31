// 祈りの遺品。灯を拾うまで、毒を渡すまでなど、次に何ができるかを絵に残す。
import { cel, Sheet, turnOf, rand, GLOW, type Cel, type P3 } from './cels';
import { BONE, HOLY, STEEL, ROT, type Strike } from './strikes';
import { bellModel } from '../art/stack/fxprops';

const ink = 0x1a1212, turn = 2 * Math.PI;
type Kind = 'briar' | 'cup' | 'finger' | 'lamp' | 'bells';

export function prayerCel(kind: Kind, time: number, angle = 0, n = 0): Cel | null {
  const t = turnOf(angle, 16), f = Math.floor(time * 8) % 6;
  return cel(`votive-${kind}|${t}|${f}|${n}`, () => {
    const s = new Sheet(t * turn / 16, 26, 32);
    if (kind === 'briar') {
      for (let i = 0; i < n; i++) {
        const a = turn * i / n + f * 0.057, d = 18 + i % 2;
        const p = (a: number, d: number, z: number): P3 => [Math.cos(a) * d, Math.sin(a) * d, z];
        s.line(p(a - 0.49, d, 3), p(a + 0.55, d, 5), ink, 3);
        s.line(p(a - 0.49, d, 4), p(a + 0.55, d, 6), 0x987352, 1);
        s.line(p(a, d - 1, 4), p(a + 0.12, d + 3, 11), 0x943225, 4, 1);
        s.put(p(a + 0.12, d + 3, 11), HOLY[2], 0.3, 2);
      }
    } else if (kind === 'lamp') {
      // 三脚の油皿。近づいた時に手前側の脚に落ちる影。
      for (const d of [-5, 5, 0]) s.line([0, 0, 10], [d, d ? -2 : 4, 0], ink, 1.9, 1);
      s.blade([-7, 0, 12], [7, 0, 12], k => 1 + 2.2 * Math.sin(Math.PI * k), (_, v) => v < -0.5 ? HOLY[1] : v < 0.15 ? HOLY[3] : 0x4b2113, ink);
      s.tongue([0, 0, 14], 7 + f % 3, 4, HOLY, f, Math.sin(f) * 2);
      s.put([2, 0, 24 + f], 0xffcd61, 1);
    } else if (kind === 'cup') {
      s.put([0, 0, 0], ink, 0, 8, 3);
      s.put([0, 0, 4], 0x334352, 0, 4, 7);
      s.put([-1, 0, 4], STEEL[0], 0.6, 1, 8);
      for (let j = 0; j <= 6; j++) {
        const r = Math.ceil(Math.sqrt(j + 1) * 2);
        s.put([0, 0, j + 6], ink, 0, 2 * r + 2, 1);
        s.put([0, 0, j + 6], STEEL[j === 6 ? 0 : 3], 0.12, 2 * r, 1);
        s.put([2 - r, 0, j + 6], STEEL[0], 0.7, 2, 1);
      }
      s.put([0, 0, 13], ROT[2], 0.55, 9, 2);
      for (let i = 0; i < n; i++) {
        const p: P3 = [(i - (n - 1) / 2) * 4, 0, 17 + Math.sin(i + f) * 1.3];
        s.put(p, ROT[4], 0, 4, 4); s.put(p, ROT[0], 0.85, 2, 2);
      }
    } else if (kind === 'finger') {
      // 石の指骨を留めた赤い封蝋と、示す先に欠けのある真鍮の輪。
      for (let i = 3; i < 45; i++) {
        const a = i * turn / 48;
        const p: P3 = [20 * Math.cos(a), 20 * Math.sin(a), 1];
        s.put(p, ink, 0, 4, 3);
        s.put(p, i % 4 ? HOLY[2] : HOLY[0], 0.58, 3, 1);
      }
      const z = 13 + Math.cos(f * 1.047) * 1.6;
      const [X, Y] = s.at([-7, 0, z]);
      for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
        const d = Math.hypot(i, j);
        if (d > 6.36) continue;
        const c = d > 5.4 ? ink : d > 4.35 ? j < 0 ? 0xc68245 : 0x532615
          : i * i + j * j <= 6 ? 0x6f1e1b : i + j < 0 ? 0xc74628 : 0x8f271b;
        s.dot(Math.round(X) + i, Math.round(Y) + j, c, 0.15);
      }
      for (const [a, b, dz] of [[-5, 3, 3], [4, 10, 2], [11, 16, 1]]) {
        s.line([a, 0, z + dz], [b, 0, z + dz - 1], ink, 3, 2.4);
        s.line([a, 0, z + dz], [b, 0, z + dz - 1], BONE[0] + GLOW, 1.8, 0.75);
      }
    } else s.model(bellModel(12, true, Math.sin(f * 1.047) * 0.25, false), [0, 0, 0], 0, 0.25);
    return s;
  });
}

export const PRAYER_ART: Record<string, Strike> = {
  bloomThorn: { n: 10, fps: 22, turn: 1, up: 41, reach: r => r + 8,
    air(s, f, r) {
      const k = Math.min(1, 0.22 + f * 0.26), fall = Math.min(1, (10 - f) * 0.21);
      for (let i = 0; i < 9; i++) {
        const a = i * turn / 9, h = (19 + rand(i) * 14) * fall;
        const p = (t: number, z = 0, o = 0): P3 => {
          const d = r * (0.1 + t * 0.9), b = a + 0.27 * Math.sin(t * Math.PI) + o;
          return [Math.cos(b) * d, Math.sin(b) * d, Math.sin(t * Math.PI) * h * 0.59 + z];
        };
        for (let j = 0; j < 6; j++) {
          const t = j / 6, u = (j + 1) / 6;
          if (u > k || t < 0.14 * (f - 5)) continue;
          s.line(p(t), p(u), ink, 4 * fall + 1);
          s.line(p(t, 1), p(u, 1), 0x886849, 2.6 * fall);
          const bud = j % 2 === 1;
          s.line(p(u), p(u, h * 0.42, -0.15), bud ? 0x752018 : 0xb5925e, (bud ? 6 : 4) * fall, 1);
          if (bud) {
            s.put(p(u, h * 0.39, -0.15), 0xbc3025, 0.12, 4 * fall, 5 * fall);
            s.put(p(u, h * 0.42, -0.15), HOLY[1], 0.53, 2 * fall, 2 * fall);
          }
        }
      }
    } },
  sentence: { n: 6, fps: 21, turn: 16, reach: r => r + 8, up: 48,
    air(s, f, r) {
      const z = f * 6;
      for (const i of [-1, 1]) {
        const x = i * r * f / 8;
        s.blade([x, -2, z], [x, 2, 35], k => (1 - k) * (6 - f) * 0.55,
          (_, v) => Math.abs(v) < 0.35 ? HOLY[0] + GLOW : HOLY[3]);
        s.line([x - 6, 0, z + 5], [x + 6, 0, z + 5], HOLY[1] + GLOW);
      }
    } },
  zenith: { n: 8, fps: 22, turn: 1, reach: r => r + 9, up: 100, seeds: 3,
    air(s, f, r, q) {
      const h = Math.max(0, 36 - f * 22);
      if (f <= 3) s.blade([0, 0, h], [22, 0, 90], k => (1 - k) * (6 - f),
        (k, v) => Math.abs(v) > 0.68 ? 0x28232c : Math.abs(v) > 0.42 ? 0x957039 : HOLY[k > 0.3 ? 2 : 0] + GLOW);
      for (let i = 0; i < 5 && f >= 1; i++) {
        const a = i * turn / 5 + 0.1 * f + q, d = r * Math.min(1, f / 4);
        s.blade([0, 0, h + 2], [Math.cos(a) * d, Math.sin(a) * d, h + 4],
          k => (1 - k) * (8 - f) * 0.55, (_, v) => v > 0 ? HOLY[1] + GLOW : 0x3c2d39);
      }
    } },
  poisonCup: { n: 9, fps: 18, turn: 1, up: 36, reach: r => r + 5, seeds: 3,
    air(s, f, r, q) {
      const k = f / 8;
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4, d = r * (0.42 + 0.58 * rand(i, 5, q)), z = 15 + rand(i, 6) * 19;
        const arc = (t: number): P3 => [Math.cos(a) * d * t, Math.sin(a) * d * t, z * (1 - t) * (2.4 * t + 0.6)];
        s.line(arc(Math.max(0, k - 0.14)), arc(k), ROT[4], 1, 2.3);
        s.put(arc(k), ROT[i % 2 + 1], 0.5, 2, 2);
      }
    } },
  lampDraw: { n: 8, fps: 19, turn: 1, up: 45, reach: r => r + 5,
    air(s, f, r) {
      const d = Math.max(0, r * (1 - f / 6));
      for (let i = 0; i < 13; i++) {
        const a = i * turn / 13, u = Math.cos(a), v = Math.sin(a);
        s.blade([d * u, d * v, 4], [(d + 16) * u, (d + 16) * v, 19 + i % 5],
          k => (1 - k) * 4, (_, w) => w > 0 ? HOLY[1] + GLOW : HOLY[3]);
      }
      if (f > 3) s.tongue([0, 0, 1], 11 * (8 - f), 9, HOLY, f);
    } },
};
