import { GLOW, rand, Sheet, cel, type Cel, type P3 } from './cels';
import { BLOOD, STEEL, HEMP, twine, knot, type Strike } from './strikes';
import { jawModel } from '../art/stack/fxprops';

const dark = 0x171313;
const circle = (r: number, a: number, h: number): P3 => [Math.cos(a) * r, Math.sin(a) * r, h];

/** 付いている歯の鋸目と、飛び出した二度目の罠の血色。 */
export const fangCel = (t: number) => {
  const f = Math.floor(t * 10) % 8;
  return cel(`fang|${f}`, () => {
    const s = new Sheet(0, 12, 8, 7);
    s.line([-7, 0, 2], [7, 0, 0], dark, 5);
    s.line([-7, 0, 2], [7, 0, 0], 0x772018, 3);
    for (let i = -6; i <= 6; i += 4) s.line([i, 0, 2 - i / 7], [i - 1, 0, 6 - i / 7], i === f * 4 - 6 ? STEEL[0] : 0xcc9366, 3, 1);
    s.put([3, 0, -f], BLOOD[1], 0, 2, 3);
    return s;
  });
};

/** 雨雲の真下、波紋が消えるころに次の雨粒が落ちる。 */
export function showers(radius: number, time: number): Cel | null {
  const r = Math.round(radius), f = Math.floor(time * 11) % 12;
  return cel(`showers|${r}|${f}`, () => {
    const s = new Sheet(0, r + 11, 32);
    for (let i = 0; i < 13; i++) {
      const a = i * 6.283185 / 13, d = r * (0.87 + rand(i, 3) * 0.11), t = (f + i * 7) % 12;
      const [x, y] = circle(d, a, 0);
      if (t < 4) s.line([x - 4 + t, y, 32 - 7 * t], [x + t - 3, y, 22 - 7 * t], 0xbdc9d1, 1);
      else {
        for (let j = 1; j < 13; j++) {
          const b = j * 0.493;
          if (t > 7 && (j + t) % 3) continue;
          s.put([x + (t - 3) * Math.cos(b), y + (t - 3) * Math.sin(b), 1], t > 8 ? 0x688a91 : j > 6 ? 0x354e61 : 0xb0d0d1, 0, 2);
        }
      }
    }
    return s;
  });
}

export const ARCHERY_ART: Record<string, Strike> = {
  teeth: { n: 7, fps: 23, turn: 1, up: 36, reach: () => 36,
    air(s, f) {
      s.model(jawModel(Math.max(0, 1 - f * 0.6)), [0, 0, Math.min(8, (6 - f) * 2)], -0.7, 0, Math.max(0, 1.48 - 0.24 * f));
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4, r = 5 + f * rand(i, 1) * 4, z = Math.sin(f * 0.48) * (8 + rand(i) * 20);
        s.line(circle(r, a, z), circle(r + 3, a, z + 4), BLOOD[i % 4], 1.7, 1);
      }
    } },
  reef: { n: 6, fps: 24, turn: 1, up: 16, reach: () => 28,
    air(s, f) {
      const z = 3 + f * 1.7, r = 21 - f * 2.6;
      const path = Array.from({ length: 21 }, (_, i) => circle(r, i * 0.3142, z + Math.sin(i * 0.63) * 2));
      twine(s, path, 1.7);
      knot(s, path[2 + f]);
    } },
  rainFeather: { n: 9, fps: 18, turn: 1, up: 72, reach: () => 32,
    air(s, f) {
      const y = Math.max(0, 3 - f) * 9, z = 44 - Math.min(5, f) * 2;
      for (const side of [-1, 1]) {
        s.blade([side * 21, y, z + 20], [0, 0, z], u => 2.6 - 1.8 * u, (u, v) => v > 0 ? (u > 0.7 ? 0xf0edc6 : 0x7899a1) : 0x32485a, dark);
        s.put([side * 10, y, z + 10], 0xefe9e2, 0.2, 3, 4);
      }
      s.put([0, 0, z], HEMP[1], 0.53, 5, 5);
    } },
  // 先に地面に小さな星図が見え、貫いた矢の軌道を追いかけて一本ずつ降る。
  starFletch: { n: 11, fps: 17, turn: 1, up: 110, reach: r => r + 12,
    ground(s, f, r) {
      const d = f < 7 ? r * (1 - f * 0.092) : r * 0.92;
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4 + 0.333;
        if (f < 7) {
          s.line(circle(d, a, 1), circle(d, a + Math.PI * 0.8, 1), f > 2 ? 0x776644 : 0x494137);
          s.put(circle(d, a, 1), 0xf7dc94, 0.12, 2, 2);
        } else s.line(circle(d * (f - 7) / 4, a, 2), circle(d, a, 2), 0xd1aa50, 2, 1);
      }
    },
    air(s, f, r) {
      if (f < 4) return;
      if (f <= 7) {
        const d = (7 - f) * 22;
        const c: P3 = [d * 0.36, 0, d + 4];
        s.line([c[0] + 14, 0, d + 40], c, 0xceaa6d, 1, 4);
        s.line([c[0] - 7, 0, c[2]], [c[0] + 7, 0, c[2]], 0xffe293 + GLOW, 2);
        s.line([c[0], 0, d - 2], [c[0], 0, d + 13], 0xfff7cd + GLOW, 2);
        s.put(c, 0xfdfce9, 1, 5);
      } else for (let i = 0; i < 10; i++) {
        const k = (f - 7) / 4, a = i * 0.6283, z = 4 + 14 * Math.sin(k * Math.PI) * rand(i, 2);
        s.line(circle(r * (k - 0.23), a, z), circle(r * k, a, z), i % 2 ? 0xffedbf : 0xfec758, 2.5, 1);
      }
    } },
};
