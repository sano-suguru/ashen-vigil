// 体勢を崩した時の一瞬。崩れ落ちる姿を中央に残し、周りに飛ぶものだけを描く。
import type { loosened } from '../game/foes';
import { rand, type P3 } from './cels';
import { BONE, EARTH, EDGE, WOODS, dust, type Strike } from './strikes';

type Trace = Exclude<ReturnType<typeof loosened>, 'metal'>;

export const SHED: Record<Trace, Strike> = {
  shell: { n: 6, fps: 21, turn: 1, reach: () => 20, up: 20, seeds: 3,
    air(s, f, _r, q) {
      // 背の折れた翅が白い筋を見せながら裏返る。
      const t = (f + 1) / 6;
      for (const d of [-1, 1]) {
        const x = d * (5 + t * (6 + rand(d, q) * 3)), z = 3 + 29 * t * (1 - t);
        const a = d * (t * 9 + q), u = 3.6 * Math.cos(a), v = 3.6 * Math.sin(a);
        s.blade([x - u, 0, z - v], [x + u, 0, z + v], k => 0.7 + Math.sin(k * Math.PI) * 1.8,
          (_k, side) => side < 0 ? 0x67536a : 0x342f40, EDGE);
        s.line([x - u * 0.5, 0, z - v * 0.5], [x + u, 0, z + v], BONE[1], 1.4, 0.8);
      }
    } },
  feather: { n: 9, fps: 14, turn: 1, reach: () => 34, up: 36, seeds: 3,
    air(s, f, _r, q) {
      // 風切羽がほどけ、ひらひらと表裏を返す。羽軸だけが最後まで光る。
      const t = f / 8;
      for (const d of [-1, 1]) {
        const u = t + 0.07 * rand(d, q), a = 0.6 + 4 * u + Math.sin(u * 8 + q);
        const x = d * (7 + 17 * u + 3 * Math.sin(u * 6 + d)), z = 15 + 11 * Math.sin(u * 3.1) - 12 * u;
        const p: P3 = [x, 0, z], tip: P3 = [x + 7 * d * Math.cos(a), 0, z + 6 * Math.sin(a)];
        const width = (3.1 - u) * Math.abs(Math.cos(u * 7 + d));
        if (width > 1) s.blade(p, tip, v => width * Math.sin(Math.PI * v), (_v, side) => side > 0 ? 0x635e65 : 0x3c3433, EDGE);
        if (t < 1 || d > 0) s.line(p, tip, 0xcbbca4, 1.1, 0.6);
      }
    } },
  fur: { n: 5, fps: 19, turn: 1, reach: () => 21, up: 19, seeds: 3,
    air(s, f, _r, q) {
      const t = (f + 1) / 5;
      for (const d of [-1, 1]) {
        const x = d * (4 + 9 * t);
        s.puff([x, 2, 2 + t * 3], 2.6 + t, EARTH, 0.85 - 0.6 * t, q + d);
        for (let i = 0; i < 2; i++) {
          const j = x + 4 * d * rand(q, d, i), h = 2 + (4 + i * 5) * Math.sin(t * Math.PI);
          s.line([j, 0, h], [j + d * 2, 0, h + Math.cos(t * 6 + i)], i ? 0x372520 : 0xaa8359, 1.4, 0.5);
        }
      }
    } },
  mud: { n: 6, fps: 19, turn: 1, reach: () => 24, up: 22, seeds: 3,
    air(s, f, _r, q) {
      const t = (f + 1) / 6;
      for (let i = 0; i < 7; i++) {
        const a = 0.94 * i + q, x = Math.cos(a) * (6 + t * 12), y = Math.sin(a) * (4 + t * 9);
        const z = Math.max(0, (10 + 36 * rand(i, q)) * t * (1 - t) - i % 3);
        s.line([x, y, z], [x + t * 2, y, z + (z < 1 ? 0 : 2)], 0x302c23, 3 - t, 1);
        s.put([x, y, z + 1], i % 2 ? 0x80968a : 0x918069);
      }
    } },
  ring: { n: 6, fps: 17, turn: 1, reach: () => 21, up: 24, seeds: 2,
    air(s, f, _r, q) {
      // 指先の環が弾けて一度跳ねる。
      const t = f / 5, x = (q ? 1 : -1) * (5 + t * 13);
      const z = t < 0.8 ? 10 + 14 * t - 44 * t * t : f === 4 ? 6 : 2;
      const w = 1.6 + Math.cos(t * 13);
      s.stroke(Array.from({ length: 9 }, (_, i) => ({ p: [x + w * Math.cos(i * Math.PI / 4), 0, z + 2 * Math.sin(i * Math.PI / 4)] as P3, w: 1.5 })), 0xa6742d);
      s.put([x, 0, z + 2], 0xf6d47b, 0, 2, 1);
    } },
  wood: { n: 6, fps: 17, turn: 1, reach: () => 36, up: 46, seeds: 2,
    air(s, f, _r, q) {
      const t = (f + 1) / 6;
      for (let i = 0; i < 6; i++) {
        const d = i % 2 ? 1 : -1, x = d * (5 + (8 + i * 3) * t), z = 20 + t * (21 + rand(i, q) * 20) - t * t * 48;
        const a = 0.58 + i * 0.6 - t * i;
        s.blade([x, 0, z], [x + 7 * Math.cos(a), 0, z + 10 * Math.sin(a)], v => 2.4 * (1 - v), (_v, side) => WOODS[side < 0 ? 2 : 0], EDGE);
      }
    } },
  bone: { n: 5, fps: 17, turn: 1, reach: () => 29, up: 41, seeds: 3,
    air(s, f, _r, q) {
      const t = (f + 1) / 5;
      for (let i = 0; i < 5; i++) {
        const d = i % 2 ? 1 : -1, x = d * (5 + (9 + 2 * i) * t), z = 15 + t * (38 + 14 * rand(i, q)) - t * t * 52;
        const a = t * 9 + i * 1.34;
        s.line([x, 0, z], [x + Math.cos(a) * 4, 0, z + Math.sin(a) * 4], BONE[3], 2.6, 1.6);
        s.put([x, 0, z + 1], BONE[1], 0, 2, 2);
      }
    } },
  flesh: { n: 5, fps: 17, turn: 1, reach: () => 24, up: 36, seeds: 3,
    air(s, f, _r, q) {
      const t = (f + 1) / 5;
      dust(s, 4, 5 + t * 12, 4, 0.78 - t * 0.52, q, EARTH, 3);
      for (const d of [-1, 1]) {
        const x = d * (6 + 11 * t), z = 20 + Math.sin(t * 4 + q) * 5 - t * t * 15;
        s.stroke([{ p: [x, 0, z], w: 2.6 }, { p: [x + d * 3, 0, z - 3], w: 2 }, { p: [x, 0, z - 6], w: 0.7 }], d > 0 ? 0x623833 : 0x403536);
      }
    } },
  ghost: { n: 8, fps: 18, turn: 1, reach: () => 29, up: 49, seeds: 2,
    air(s, f, _r, q) {
      // 裂けた霧が一度外へ流れ、足元に戻る。
      for (const d of [-1, 1]) {
        const pts = Array.from({ length: 8 }, (_, i) => {
          const t = (f + i * 0.32) / 9.24;
          const p: P3 = [d * (5 + 14 * Math.sin(t * 3.14) + 3 * Math.cos(t * 9 + q)), 0, 32 - 30 * t + i];
          return { p, w: 2.4 * Math.sin(i * 0.42) };
        });
        s.stroke(pts, t => t < 0.42 ? 0x71948b : 0x4b6b69);
      }
    } },
};
