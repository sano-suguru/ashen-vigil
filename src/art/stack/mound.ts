// 這い出す死者の足元で盛り上がる土（設計書 §7）。
//   こぶ：這い出す前に、閉じたまま盛り上がって割れる土（手はこれを突き破って出る）。
//   輪：割れて押しのけられた土が、穴のまわりに不揃いに積もる。体が穴から出る間、手前の土が体の切り口（土の線）を隠す。
// 体を土の輪の中に置くので、輪は奥の半分と手前の半分に分けて焼き、体の前と後ろに描き分ける（分け目は見る向きで決まる）。
// lift（0〜1）は高さの割合：盛り上がりはじめと、這い出しきって地面へ沈む所で低くなる。
import { Model, Part, hsh, type Mat, type Ramp } from './kit';

const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const DIRT = 1, DIRT_D = 2, FRESH = 3, PIT = 4;
const MATS: Mat[] = [];
MATS[DIRT] = { r: rp(0x4a3c2c, 0.2, 0.36) };
MATS[DIRT_D] = { r: rp(0x2e251b, 0.16, 0.32) };
MATS[FRESH] = { r: rp(0x5c4a36, 0.24, 0.36) }; // 掘り返されたばかりの湿った土（跳ねる土くれと同じ色）
MATS[PIT] = { r: [0x120e0a, 0x120e0a, 0x120e0a, 0x120e0a], flat: 0x120e0a }; // 穴の底

export type MoundStage = 'swell' | 'open';
export type MoundSide = 'all' | 'back' | 'front';

const cache = new Map<string, Model>();
/** 割れた輪の高さ（size 1 で）。 */
export const MOUND_H = 3.2;

/** 盛り上がる土。a は焼く角度（奥と手前の分け目に使う）、size は這い出す者の大きさ、lift は高さの割合。 */
export function mound(stage: MoundStage, side: MoundSide, a: number, size: number, lift: number): Model {
  const key = `${stage}:${side}:${a.toFixed(4)}:${size}:${lift}`;
  let m = cache.get(key);
  if (m) return m;
  const s = Math.sin(a), c = Math.cos(a);
  const keep = (x: number, y: number) => side === 'all' || ((x * s + y * c >= 0) === (side === 'front'));
  m = new Model(1, MATS, Math.ceil(9 * size), Math.ceil(6 * size));
  if (stage === 'swell') {
    // 閉じたこぶ：真ん中が高く、割れ目が放射状に走る（割れ目は一段低く、暗い）。
    const R = 5.4 * size, H = 3.4 * size * lift;
    m.fill(Part.Body, [-R, -R, 0], [R, R, H], (x, y, z) => {
      const d = Math.hypot(x, y);
      if (d > R) return 0;
      const top = H * (1 - (d / R) ** 2) * (0.85 + 0.3 * hsh(Math.floor(x * 1.4), Math.floor(y * 1.4), 1, 7));
      const crack = d > 0.8 && Math.abs(Math.sin(Math.atan2(y, x) * 3 + d * 0.35)) < 0.16;
      if (z > top - (crack ? 0.9 : 0)) return 0;
      return crack ? DIRT_D : z > top - 0.9 ? FRESH : DIRT;
    });
  } else {
    // 割れた輪：穴のまわりに、高さの揃わない土の塊が積もる。内側の壁は暗い。
    const Rm = 4.3 * size, W = 2.3 * size, H = MOUND_H * size * lift;
    const out = Rm + W;
    m.fill(Part.Body, [-out, -out, 0], [out, out, H + 1], (x, y, z) => {
      if (!keep(x, y)) return 0;
      const d = Math.hypot(x, y), th = Math.atan2(y, x);
      if (d < Rm - W * 0.75 && z < 0.5) return PIT;
      const e = (d - Rm) / W;
      if (Math.abs(e) > 1) return 0;
      const lump = 0.7 + 0.45 * hsh(Math.floor((th + Math.PI) * 2.2), 0, 3, 11) + 0.15 * Math.sin(th * 5);
      const top = H * (1 - e * e) * lump;
      if (z > top) return 0;
      if (e < -0.25) return DIRT_D;
      return z > top - 0.9 ? FRESH : DIRT;
    });
    // 押しのけられた土くれ：輪の上と外に転がる。
    if (lift > 0.3) for (let i = 0; i < 7; i++) {
      const th = i * 0.9 + 0.4, d = out * (0.55 + 0.4 * hsh(i, 2, 5, 3));
      const x = Math.cos(th) * d, y = Math.sin(th) * d;
      if (!keep(x, y)) continue;
      const rr = (0.6 + 0.4 * hsh(i, 1, 5, 9)) * size;
      const zc = Math.max(rr * 0.6, MOUND_H * size * lift * (1 - ((d - Rm) / W) ** 2) * 0.8);
      m.ell(Part.Extra, [x, y, zc], rr, rr, rr * 0.8, i % 2 ? FRESH : DIRT);
    }
  }
  cache.set(key, m);
  return m;
}
