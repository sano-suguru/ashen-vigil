// 人の骨組みに乗らない主（寝台・舟・虫・木など）を組む枠。枠の中の座標で書けば、傾きと向きに従って回る。
import { Model, Part, type V3 } from '../kit';
import { norm } from '../arms';

type At = (x: number, y: number, z: number) => number;
/** 前後の傾き（pitch：正で前が下がる）・左右の傾き（roll：正で右（-x）が下がる）・首振り（yaw：正で左へ向く）。o は回る中心、by はそこからのずれ。 */
export class Frame {
  private readonly r: readonly number[];
  constructor(readonly m: Model, readonly o: V3, pitch = 0, roll = 0, yaw = 0, readonly by: V3 = [0, 0, 0]) {
    const a = Math.cos(pitch), b = Math.sin(pitch), c = Math.cos(roll), d = Math.sin(roll), e = Math.cos(yaw), f = Math.sin(yaw);
    // 左右の傾き → 前後の傾き → 首振りの順。
    this.r = [e * c - f * b * d, -f * a, -e * d - f * b * c, f * c + e * b * d, e * a, -f * d + e * b * c, a * d, -b, a * c];
  }
  /** 枠の中の点を世界へ。 */
  P(p: V3): V3 { const { r, o, by } = this, x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2]; return [r[0] * x + r[1] * y + r[2] * z + o[0] + by[0], r[3] * x + r[4] * y + r[5] * z + o[1] + by[1], r[6] * x + r[7] * y + r[8] * z + o[2] + by[2]]; }
  /** 向きだけを世界へ。 */
  D(p: V3): V3 { const { r } = this; return [r[0] * p[0] + r[1] * p[1] + r[2] * p[2], r[3] * p[0] + r[4] * p[1] + r[5] * p[2], r[6] * p[0] + r[7] * p[1] + r[8] * p[2]]; }
  I(x: number, y: number, z: number): V3 { const { r, o, by } = this, a = x - o[0] - by[0], b = y - o[1] - by[1], c = z - o[2] - by[2]; return [r[0] * a + r[3] * b + r[6] * c + o[0], r[1] * a + r[4] * b + r[7] * c + o[1], r[2] * a + r[5] * b + r[8] * c + o[2]]; }
  /** この枠に付いて動く、もう一つの枠（胴に付いた首や腹など）。o はこの枠の中の点。 */
  sub(o: V3, pitch = 0, roll = 0, yaw = 0): Frame { const p = this.P(o); return new Frame(this.m, o, pitch, roll, yaw, [p[0] - o[0], p[1] - o[1], p[2] - o[2]]); }
  fill(part: Part, lo: V3, hi: V3, f: At, thin = false): void {
    let a: V3 = [1e9, 1e9, 1e9], b: V3 = [-1e9, -1e9, -1e9]; for (let i = 0; i < 8; i++) { const p = this.P([i & 1 ? lo[0] : hi[0], i & 2 ? lo[1] : hi[1], i & 4 ? lo[2] : hi[2]]); a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.min(a[2], p[2])]; b = [Math.max(b[0], p[0]), Math.max(b[1], p[1]), Math.max(b[2], p[2])]; }
    this.m.fill(part, a, b, (x, y, z) => { const p = this.I(x, y, z); return p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2] ? 0 : f(p[0], p[1], p[2]); }, thin);
  }
  cap(part: Part, a: V3, b: V3, r: number, mat: number): void { this.m.cap(part, this.P(a), this.P(b), r, mat, r < 0.8); }
  ell(part: Part, c: V3, rx: number, ry: number, rz: number, mat: number | At): void { this.fill(part, [c[0] - rx, c[1] - ry, c[2] - rz], [c[0] + rx, c[1] + ry, c[2] + rz], (x, y, z) => (((x - c[0]) / rx) ** 2 + ((y - c[1]) / ry) ** 2 + ((z - c[2]) / rz) ** 2 > 1 ? 0 : typeof mat === 'number' ? mat : mat(x, y, z))); }
  /** 顔：頭の形・くぼんだ目・開いた口。gape は口の開き。 */
  face(part: Part, c: V3, s: number, o: { skin: number; dark: number; eye?: number; hair?: number; gape?: number; look?: V3 }): void {
    this.ell(part, c, 2.5 * s, 2.7 * s, 3.1 * s, (_x, y, z) => (o.hair && (z > c[2] + 1.7 * s || y < c[1] - 0.6 * s) ? o.hair : o.skin));
    const n = this.D([0, 1, 0]); for (const k of [-1, 1]) { this.ell(part, [c[0] + k * 1.05 * s, c[1] + 2.2 * s, c[2] + 0.5 * s], 0.62 * s, 0.7 * s, 0.55 * s, o.dark); if (o.eye) this.m.feature(this.P([c[0] + k * 1.05 * s, c[1] + 2.8 * s, c[2] + 0.5 * s]), n, o.eye, false); }
    this.ell(part, [c[0], c[1] + 2.2 * s, c[2] - 1.2 * s - (o.gape ?? 0) * 0.5], 0.9 * s, 1 * s, (0.5 + (o.gape ?? 0)) * s, o.dark);
  }
}
/** 痩せた腕と、指の開いた手。座標は世界。palm は指の向き、open は指の開き。 */
export function limb(m: Model, part: Part, a: V3, k: V3, h: V3, r: number, mat: number, nail: number, palm: V3, open = 1): void {
  m.cap(part, a, k, r, mat); m.cap(part, k, h, r * 0.78, mat); m.ell(part, k, r * 1.12, r * 1.12, r * 1.12, mat); m.ell(part, h, r * 1.05, r * 1.05, r * 0.8, mat);
  const d = norm(palm), s = norm([-d[1], d[0], 0.001]); for (let i = -1.5; i <= 1.5; i++) { const e: V3 = [h[0] + d[0] * r * 2 + s[0] * i * r * 0.8 * open, h[1] + d[1] * r * 2 + s[1] * i * r * 0.8 * open, Math.max(0.5, h[2] + d[2] * r * 2 - 0.3)]; m.cap(part, h, e, r * 0.36, mat, true); m.ell(part, e, r * 0.36, r * 0.36, r * 0.36, nail); }
}
