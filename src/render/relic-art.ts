// 身につけた品で地形に残るもの。壁は短い区間に分けて立たせ、兵や主人公と同じ順で隠す。
import { cel, Sheet, turnOf, rand, type Cel, type P3 } from './cels';
import { vanguard } from '../art/stack/vanguard';
import { EARTH, STEEL, STONE, WOOD } from './strikes';
import type { RelicWall } from '../game/relics';

const ink = 0x151419;
const tau = 2 * Math.PI;

/** 組んだ石。段ごとに目地をずらし、上段は欠けている。 */
function masonry(s: Sheet, seed: number): void {
  for (let j = 0; j < 3; j++) {
    const z = 2.5 + 6 * j, b = seed + 11 * j, h = j === 2 ? rand(b) * 4 : 0;
    const y = j === 1 ? 4 : 0;
    const lo: P3 = [0, -7 + y, z], hi: P3 = [0, 7 + y, z + h];
    s.line(lo, hi, ink, 9);
    s.blade(lo, hi, () => 4, (_, v) => v < -0.48 ? STONE[0] : v > 0.5 ? STONE[3] : STONE[1 + (rand(b) > 0.5 ? 1 : 0)]);
    for (let i = 0; i < 5; i++) s.put([0, y - 5 + 10 * rand(b, i), z + rand(b, i + 7) * 2], STONE[i % 2 === 0 ? 1 : 3]);
  }
  s.put([0, -4, 16], 0xd9c79c, 0, 3, 2);
}
/** 横板の上には鏃。横から見た時にも石壁と区別できる。 */
function lattice(s: Sheet, seed: number, gate: boolean): void {
  for (const y of [-4, 4]) {
    const z = 24 + (seed % 3) * 2;
    const a: P3 = [0, y, 0], b: P3 = [0, y, z], t: P3 = [0, y, z + 6];
    s.line(a, b, ink, 4.8); s.line(a, b, gate ? 0x56616a : STEEL[2], 2);
    s.blade(b, t, u => 2.9 * (1 - u), (_, v) => gate ? (v < 0 ? 0xa2a8ae : 0x56616a) : v < 0 ? STEEL[0] : STEEL[2], ink);
  }
  for (const z of [6, 19]) {
    s.line([0, -8, z], [0, 8, z], ink, 3.5); s.line([0, -8, z + 1], [0, 8, z + 1], 0x837669, 1.7);
    for (const y of [-4, 4]) s.put([0, y, z], gate ? 0x92743b : 0xe0be84, 0, 2);
  }
}
/** 血のついた枝。棘の先は主人公の立っていた方と反対に伸びる。 */
function briar(s: Sheet, seed: number): void {
  for (let n = 0; n < 3; n++) {
    const y = n * 4.5 - 5, sign = n === 1 ? -1 : 1, h = 11 + 8 * rand(n, seed);
    const a: P3 = [0, y, 0], b: P3 = [4, y + 4 * sign, h * 0.5], d: P3 = [11 + n, y - sign * 3, h];
    for (const w of [6, 3.6]) {
      const c = w === 6 ? ink : WOOD[1];
      s.line(a, b, c, w); s.line(b, d, c, w, 0.75);
    }
    s.line(b, [-3, y + sign * 8, h * 0.83], 0xb4a480, 2.8, 0.5);
    s.line([8, y, h * 0.75], d, 0x821c17, 2, 0.6);
    s.put([4, y + sign * 4, h * 0.43], 0x948f49, 0, 3, 2);
  }
}
export function barrierCel(kind: RelicWall['kind'], a: number, part: number, hinge = false): Cel | null {
  const t = turnOf(a, 32), seed = part % 5;
  return cel('barricade|' + kind + '|' + t + '|' + seed + (hinge ? '|post' : kind === 'bolt' && !part ? '|lock' : ''), () => {
    const s = new Sheet(t * tau / 32, 24, 38);
    if (kind === 'stone') masonry(s, seed);
    else if (kind === 'bars' || kind === 'bolt') {
      lattice(s, seed, kind === 'bolt');
      if (kind === 'bolt') {
        s.line([-1, -8, 11], [-1, 8, 11], ink, 6);
        s.line([-1, -8, 12], [-1, 8, 12], 0x735445, 3);
        if (hinge) {
          // 回避を始めた端、金具の巻かれた柱が回転の軸になる。
          s.line([0, 6, 0], [0, 6, 31], ink, 9);
          s.line([-1, 6, 0], [-1, 6, 30], 0x463f37, 6);
          for (const z of [5, 22, 29]) {
            s.line([0, 6, z - 1], [0, 6, z + 1], 0x85653f, 6);
            s.put([-3, 6, z], 0xd7a658, 0.08, 2);
          }
        } else if (!part) {
          s.line([-2, 2, 9], [-2, 2, 16], STEEL[3], 3);
          s.put([-3, 2, 11], 0xecc582, 0.19, 2);
        }
      }
    } else if (kind === 'piles') {
      // 河岸の石杭。片側だけ斜めに割れて、抜け止めに刻んだ二本の溝が見える。
      for (let i = 0; i < 2; i++) {
        const h = 17 + rand(seed, i, 3) * 13, y = -4 + 8 * i, u = 3 + rand(seed, i, 2) * 4;
        const p: P3 = [0, y, 0], q: P3 = [u, y - 1, h];
        s.blade(p, q, k => k < 0.62 ? 4 : 4 - (k - 0.62) * 9.5, (k, t) => {
          const groove = k > 0.45 && k < 0.52 || k > 0.32 && k < 0.38;
          return groove ? 0x35281e : k < 0.15 ? EARTH[2] : t < -0.1 ? STONE[1] : t > 0.47 ? STONE[3] : 0x726759;
        }, ink);
        s.line([u * 0.68, y - 0.5, h * 0.69], q, 0xd8c796, 3, 1);
      }
      s.put([3, 2, 2], EARTH[3], 0, 9, 5);
      s.put([3, 3, 4], STONE[2], 0, 4, 4);
    }
    else briar(s, seed);
    return s;
  });
}
export function hornFootman(a: number, side: number, distance: number): Cel | null {
  const t = turnOf(a, 32), step = Math.floor(distance / 8) % 8;
  return cel(`vanguard|${side}|${t}|${step}`, () => {
    const s = new Sheet(t * tau / 32, 30, 43);
    s.model(vanguard(side, step), [0, 0, 0], 0, 0, 1, 0x162018);
    return s;
  });
}
export function buriedBlade(a: number): Cel | null {
  const dir = turnOf(a, 16);
  return cel('edge|' + dir, () => {
    const s = new Sheet(dir * tau / 16, 18, 32);
    s.line([-3, 0, 0], [4, 0, 0], EARTH[3], 6);
    s.blade([0, 0, 0], [-6, 0, 16], t => 1.3 + t, (_, v) => v < 0 ? 0xd7eaf3 : 0x586884, ink);
    s.line([-6, 0, 16], [-9, 0, 24], ink, 3.5);
    s.line([-6, -5, 16], [-6, 5, 16], ink, 3.5);
    s.line([-6, -5, 17], [-6, 5, 17], 0xcfad6f, 1.4);
    s.put([-9, 0, 24], 0xcbb094, 0, 3, 3); s.put([-6, 0, 16], 0x9c312a, 0, 2);
    return s;
  });
}

/** 重い羽ばたき。肩が先に下がり、初列風切の先が遅れて開く。 */
export function raven(s: Sheet, f: number): void {
  const u = f * tau / 8;
  const dark = 0x0f0c15, blue = 0x343444;
  const elbow = 5 * Math.sin(u), tip = 11 * Math.sin(u - 0.82), span = 13 - 4 * Math.abs(Math.sin(u));
  for (const sign of [1, -1]) {
    for (let i = 0; i < 5; i++) {
      const q: P3 = [3 - i * 1.6, 6 * sign, elbow], p: P3 = [1 - i * 2.2, (span + 2 - i * 0.82) * sign, tip - i * 0.6];
      s.line([-2, 0, 0], q, dark, 4.2);
      s.line(q, p, dark, 3.7, 1);
      if (i % 2 === 0) s.line(q, p, blue, 1.3, 0.25);
    }
    s.line([-4, 0, 1], [-11, sign * 2.5, -1 + Math.sin(u)], dark, 2.5, 3.5);
  }
  s.line([-6, 0, -1], [3, 0, 1], dark, 4.5, 7);
  s.line([1, 0, 2], [6, 0, 3], blue, 3.3, 5);
  s.line([6, 0, 2], [11, 0, 1], 0x21191c, 3.5, 0.5);
  s.put([6, 0, 3], 0xffca7b, 0.4, 1.5);
}
