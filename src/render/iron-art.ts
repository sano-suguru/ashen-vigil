// 鈍器の遺品。鐘の影の縁と、外へ出られない鎖は地面に置き、足をどこに置けばよいかを見せる。
import { cel, Sheet, turnOf, rand, GLOW, type Cel, type P3 } from './cels';
import { BONE, HOLY, EARTH, STEEL, FIRE, type Strike } from './strikes';
import { bellModel, clapperModel, anvilModel } from '../art/stack/fxprops';

const dark = 0x151413, turn = 2 * Math.PI;
const radial = (r: number, a: number, z: number): P3 => [r * Math.cos(a), r * Math.sin(a), z];

export function ironRing(chain: boolean, r: number, time: number): Cel | null {
  const n = Math.round(r), frame = chain ? Math.min(3, Math.floor(time * 18)) : Math.min(11, Math.floor(time * 14));
  return cel(`iron-ring|${n}|${chain}|${frame}`, () => {
    const s = new Sheet(0, n + 14, 20);
    if (!chain) {
      // 金箔の割れた円盤。黒い影の周りが欠片ごと金色に変わる。
      const progress = (1 + frame) / 12;
      s.plane(0, 0, 0, r + 1, (x, y, X, Y) => {
        const d = Math.hypot(x, y), a = (Math.atan2(-x, y) + Math.PI) / turn;
        if (d > r - 4) return d < r - 1 && (a * 12) % 1 < 0.88 ? (a < progress ? HOLY[1] : 0x776441) : dark;
        return (X + 3 * Y) % 4 > 1 ? 0x22160d : 0;
      });
      for (let i = 0; i < 12; i++) {
        const a = turn * i / 12;
        s.line(radial(r - 8, a, 0), radial(r + 2, a, 0), HOLY[2], 1.1, 3);
      }
    } else {
      const z = 1 + frame * 2.6;
      for (let i = 0; i < 8; i++) {
        const a = turn * i / 8;
        s.line(radial(n, a, 0), radial(n, a, z + 6), dark, 5.5, 4.6);
        s.line(radial(n, a, 3), radial(n, a, z + 6), STEEL[3], 3, 2);
        s.put(radial(n, a, z + 6), STEEL[0], 0.5, 3, 2);
      }
      for (let i = 0; i < 68; i++) {
        const a = turn * i / 68, h = z - Math.abs(4 * Math.sin(a * 4));
        s.line(radial(n, a, h + 1), radial(n, a + 0.103, h + 1), dark, 4);
        s.line(radial(n, a, h + 1), radial(n, a + 0.079, h + 1), i % 2 ? STEEL[1] : STEEL[3], i % 2 ? 1 : 2.4);
      }
    }
    return s;
  });
}

type IronKind = 'judge' | 'tongue' | 'hot' | 'marrow';
export function ironCel(kind: IronKind, time: number, a = 0): Cel | null {
  const t = turnOf(a, 8), f = Math.floor(time * 9) % 8;
  return cel(`iron|${kind}|${f}|${t}`, () => {
    const s = new Sheet(t * turn / 8, 30, 67);
    switch (kind) {
      case 'judge':
        s.model(bellModel(35, true, 0.085 * Math.sin(0.786 * f)), [0, 0, 0], 0, 0.31);
        for (const i of [-1, 1]) s.line([0, 9 * i, 41], [i * 3, i * 12, 58], 0xc9ad72, 2, 0.4);
        break;
      case 'tongue':
        s.model(clapperModel(), [0, 0, 0], 0, 0.1);
        s.put([-3, -3, 12], HOLY[0], 0.5, 2, 2);
        break;
      case 'hot':
        for (const i of [-1, 1]) {
          s.line([-6, 6 * i, 2], [6, 6 * i, 3], 0x9b2c0d, 3, 4);
          s.line([-5, 6 * i, 3], [5, 6 * i, 3], FIRE[1] + GLOW, 1);
          s.put([(5 * f + i * 3) % 12 - 4, 7 * i, 4 + f], FIRE[1], 0.85, 2, 2);
        }
        break;
      case 'marrow':
        s.line([-4, 0, 0], [4, 0, 7], 0x331315, 6, 5);
        s.line([-4, 0, 0], [4, 0, 7], BONE[0], 4, 2.7);
        s.line([-3, 0, 0], [4, 0, 7], 0xac2d21, 2, 1.1);
        s.put([4, 0, 7], 0xffecd2, 0.6, 4, 3);
    }
    return s;
  });
}

export const IRON_ART: Record<string, Strike> = {
  ironCuff: { n: 6, fps: 19, turn: 1, up: 20, reach: () => 30,
    air(s, f) {
      const d = 21 - Math.min(3, f) * 5;
      for (let i = 0; i < 22; i++) {
        const p = radial(d, i * turn / 22, 6 + Math.sin(i * 1.7) * 2);
        s.put(p, dark, 0, 5, 6); s.put(p, i % 2 ? STEEL[3] : STEEL[1], 0, 4, 3);
      }
      if (f > 2) s.put([1, d, 8], HOLY[2], 0.62, 5, 6);
    } },
  closingCage: { n: 4, fps: 25, turn: 1, up: 34, reach: r => r + 5,
    air(s, f, r) {
      const d = Math.max(9, r - f * 10), h = 31 - f * 6;
      for (let i = 0; i < 24; i++) {
        const a = turn * i / 24;
        s.line(radial(d, a, 0), radial(d * 0.93, a, h), dark, 2.5, 1);
        s.line(radial(d, a, 1), radial(d * 0.93, a, h - 3), 0x9b855f);
        if (i % 2 === 0) s.line(radial(d, a, 4), radial(d, a + turn / 24, 4), 0xb6986f, 1, 2);
        s.put(radial(d * 0.93, a, h), BONE[0], 0.45, 2);
      }
    } },
  ironVerdict: { n: 8, fps: 23, turn: 1, up: 74, reach: r => r + 8,
    air(s, f, r) {
      const z = f < 2 ? 34 - 16 * f : f === 3 ? 8 : 0;
      s.model(bellModel(35, true), [0, 0, z], 0, 0.32, Math.min(1, (8 - f) / 4));
      if (f > 1) for (let i = 0; i < 23; i++) {
        const a = i * turn / 23;
        s.line(radial(r * (f - 2) / 7, a, 3), radial(r * Math.min(1, f / 4), a, 6), i % 3 ? HOLY[2] : HOLY[0] + GLOW, 3.7 - f * 0.46, 1);
      }
    } },
  breakingBell: { n: 8, fps: 21, turn: 1, up: 75, reach: r => r + 20,
    air(s, f, r) {
      for (let i = 0; i < 36; i++) {
        const a = i * 2.4, k = (f + 1) / 8, d = r * (0.53 + 0.47 * rand(i, 3)) * Math.sqrt(k);
        const h = (1 - k) * (42 + rand(i, 7) * 31 * Math.sin(k * Math.PI));
        const w = rand(i, 4) * 5 * (1.1 - k);
        s.blade(radial(d - 8, a - 0.06, h + 7), radial(d + 9, a + 0.04, h),
          u => (1 - u) * w + 0.8, (_, v) => v < 0 ? HOLY[1] + GLOW : HOLY[i % 3 + 2], dark);
      }
    } },
  boneSplit: { n: 7, fps: 24, turn: 8, up: 34, reach: r => r + 14,
    air(s, f, r) {
      for (let i = 0; i < 3; i++) {
        const k = Math.max(0, Math.min(1, (f - i * 0.6) / 5)), x = r * k, y = 9 * (i - 1) * (1 - k);
        const z = 11 + Math.sin(k * Math.PI) * 13;
        s.line([x - 5, y, z - 1], [x, y, z + 2], i === 1 ? BONE[0] : 0x992520, 4, 1.5);
      }
    } },
  braceCrack: { n: 5, fps: 18, turn: 1, up: 35, reach: () => 40,
    air(s, f) {
      for (let i = 0; i < 9; i++) {
        const a = i * turn / 9, d = (f + 2) * 4, h = 10 + 3 * i - 1.2 * f * f;
        s.line(radial(d, a, h), radial(d + 6, a + 0.1, h + 3), i % 3 ? BONE[0] : BONE[2], 3, 1);
      }
    } },
  dropAnvil: { n: 10, fps: 24, turn: 12, up: 74, reach: r => r + 10,
    air(s, f, r) {
      const h = f < 2 ? 53 - 27 * f : f === 3 ? 5 : 0;
      s.model(anvilModel(), [0, 0, h], 0, 0, Math.min(1, (10 - f) / 4));
      if (f < 2) return;
      for (let i = 0; i < 28; i++) {
        const a = 1.6 * (i / 27 - 0.5), v = Math.max(0, (f - 1) / 8), d = r * (0.35 + 0.65 * rand(i, 9));
        const p = (k: number): P3 => radial(11 + d * k, a, (16 + k * 110 * rand(i, 6)) * (1 - k));
        s.line(p(Math.max(0, v - 0.21)), p(v), i % 3 ? FIRE[2] : FIRE[4], 0.7, 2.1);
        s.put(p(v), FIRE[0], 1, 2, 1);
      }
      for (let i = 0; i < 11; i++) {
        s.puff(radial(9 + f * 4, i * 2.4, 2), 3 + f * 0.62, EARTH, (10 - f) / 11, i);
      }
    } },
};
