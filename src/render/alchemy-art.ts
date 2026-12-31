import { cel, Sheet, turnOf, rand, type Cel, type P3 } from './cels';
import { BLOOD, BONE, FIRE, ROT, type Strike } from './strikes';
import { mandibleModel, rollingKegModel } from '../art/stack/fxprops';

const ink = 0x191113;
export function mandible(angle: number, phase: number, ready: boolean): Cel | null {
  const t = turnOf(angle, 16), frame = phase < 0 ? Number(ready) : Math.min(8, 2 + Math.floor(phase * 23));
  return cel(`mandible|${t}|${frame}`, () => {
    const s = new Sheet(t * Math.PI / 8, 31, 25);
    s.model(mandibleModel(frame), [0, 0, 0]);
    return s;
  });
}

export function rollingKeg(angle: number, d: number): Cel | null {
  const t = turnOf(angle, 16), f = Math.floor(d / 5.89) % 8;
  return cel(`barrel|${t}|${f}`, () => {
    const s = new Sheet(t * Math.PI / 8, 18, 22);
    s.model(rollingKegModel(f), [0, 0, 0]);
    s.put([-3, 8, 10], FIRE[0], 1, 2, 2);
    s.put([-6 - f % 2, 9, 12], FIRE[2], 0.75, 2, 1);
    return s;
  });
}

/** 吸った矢の数は、嘴の根元に立つ鉄の数で分かる。 */
export function sieve(time: number, count: number): Cel | null {
  const f = Math.floor(time * 6) % 6;
  return cel(`sieve|${count}|${f}`, () => {
    const s = new Sheet(0, 23, 38), z = 15 + 2 * Math.sin(f * 1.047);
    const p: P3 = [-5, 0, z];
    s.puff(p, 9, [0xa27648, 0x603829, 0x3e211c, ink], 1, 2);
    s.blade([-2, 0, z], [14, 0, z - 9], k => (1 - k) * 6.5, (k, v) => k > 0.64 || v > 0.22 ? BONE[3] : BONE[1], ink);
    s.put([-2, 0, z + 3], ink, 0, 7, 7);
    s.put([-2, 0, z + 3], ROT[2], 0.4, 5, 5);
    s.put([-3, 0, z + 4], ROT[0], 0.8, 2, 2);
    for (let i = 0; i < count; i++) {
      const dx = 6 * (i - 1);
      s.line([-6 + 0.5 * dx, 0, z + 6], [-6 + dx, 0, z + 17], ink, 2, 3);
      s.line([-6 + dx * 0.5, 0, z + 8], [-6 + dx, 0, z + 17], 0xc7955a, 1, 1);
      s.put([-6 + dx, 0, z + 17], 0xffdb83, 0.8, 3, 3);
    }
    return s;
  });
}
export function leech(time: number): Cel | null {
  const f = Math.floor(time * 7) % 6, ripe = time >= 1;
  return cel(`leech|${ripe}|${f}`, () => {
    const s = new Sheet(0, 15, 18);
    for (let i = 0; i < 8; i++) {
      const p: P3 = [-7 + i * 2, 0, Math.sin(i * 0.8 + f * 1.047) * 3 + 5];
      const r = ripe && i !== 7 && i !== 0 ? 6 : 4;
      s.put(p, ink, 0, r + 2, r + 2);
      s.put(p, ripe ? BLOOD[0] : 0x7f453e, 0.13, r, r);
      s.put([p[0] - 1, 0, p[2] + 1], ripe ? 0xffbe7c : 0xb38979, 0.54, 1, 2);
    }
    if (ripe) {
      s.put([4, 0, 13], 0x5a1813, 0, 5, 6);
      s.put([4, 0, 14], 0xffc5ab, 0.86, 3, 4);
    }
    return s;
  });
}

export const ALCHEMY_ART: Record<string, Strike> = {
  plagueWind: { n: 8, fps: 21, turn: 24, reach: r => r + 10, up: 48,
    air(s, f, r) {
      const k = f / 7;
      for (let i = 0; i < 17; i++) {
        const a = 1.1 * (i / 16 - 0.5), u = Math.cos(a), v = Math.sin(a);
        const d = r * (0.7 + 0.3 * rand(i, 8)) * Math.min(1, 0.14 + k * 1.32), z = 11 + 18 * rand(i, 4);
        const w = Math.min(d, (8 - f) * 11), p: P3 = [u * d, v * d, z];
        s.blade([u * (d - w), v * (d - w), z - 8], p, t => Math.min(t * 7, (1 - t) * 21) * (1 - k),
          (_, c) => c < -0.34 ? ROT[1] : c > 0.6 ? ROT[4] : ROT[3]);
        if (i % 3 === 0) s.puff(p, 4 + k * 7, ROT, 0.6 - k * 0.5, i);
        if (f < 6 && i % 4 === 2) {
          s.line([u * d - 9, v * d - 9 * v, z], p, ink, 1, 2);
          s.put(p, 0xe1c790, 0.6, 3, 2);
        }
      }
    } },
  fed: { n: 6, fps: 25, turn: 8, reach: r => r + 8, up: 28,
    air(s, f, r) {
      for (let i = 0; i < 3; i++) {
        const k = Math.max(0, Math.min(1, (f - i * 0.5) * 0.24));
        s.puff([r * k, i * 3 - 4, 6 + 12 * k + 8 * Math.sin(k * Math.PI)], 3, [0xffc4ac, ...BLOOD], 1, i, 0.45);
      }
    } },
};
