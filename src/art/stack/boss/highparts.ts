// 高地と灰の荒野の主たちが使う部品：垂れる衣と、束ねた骨。形の寸法は、使う主がそれぞれ決める。
import { Model, Part, add, hsh, lerp3, type V3 } from '../kit';
import { cross, dot, mul, norm } from '../arms';

/** 裾の垂れる衣。top から下へ len、裾へ向かって広がり、遅れて流れる。col には角（前が 0、±π が後ろ）と上からの割合を渡す。 */
export function robe(m: Model, top: V3, len: number, w: (k: number) => readonly [number, number], flow: readonly [number, number], col: (an: number, k: number, z: number) => number, o: { part?: Part; folds?: number; jag?: number; thick?: number; seed?: number } = {}): void {
  const part = o.part ?? Part.Body, folds = o.folds ?? 9, jag = o.jag ?? 0.16, th = o.thick ?? 1.5, sd = o.seed ?? 0; let a = 0, d = 0; for (let i = 0; i <= 8; i++) { const [x, y] = w(i / 8); a = Math.max(a, x); d = Math.max(d, y); }
  m.fill(part, [top[0] - a - 2 - Math.abs(flow[0]), top[1] - d - 2 - Math.abs(flow[1]), Math.max(0, top[2] - len)], [top[0] + a + 2 + Math.abs(flow[0]), top[1] + d + 2 + Math.abs(flow[1]), top[2]], (x, y, z) => {
    const k = (top[2] - z) / len, [wx, wy] = w(k), X = x - top[0] - flow[0] * k * k, Y = y - top[1] - flow[1] * k * k, an = Math.atan2(X, Y), f = 1 + Math.sin(an * folds + sd + k * 1.4) * 0.075 * k, q = Math.hypot(X / (wx * f), Y / (wy * f));
    if (q > 1 || k > 1 - hsh(Math.floor(an * 5.5), sd, 1, 3) * jag) return 0; if (k > 0.06 && q < 1 - th / Math.min(wx, wy)) return 0; return col(an, k, z);
  });
}
/** 何本もの骨を縄で束ねた一本の手足。 */
export function bundle(m: Model, part: Part, a: V3, b: V3, r: number, n: number, mat: (i: number) => number, cord: number, sd = 0): void {
  const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), u = norm(cross(d, Math.abs(d[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1])), v = cross(d, u);
  for (let i = 0; i < n; i++) { const g = (i / n) * 6.2832 + sd, q = i === 0 && n > 4 ? 0 : r * 0.62, off = add(mul(u, Math.cos(g) * q), mul(v, Math.sin(g) * q)), e = hsh(i, sd, 3, 5) * 1.6, A = add(add(a, off), mul(d, -e * 0.5)), B = add(add(b, mul(off, 0.86)), mul(d, e)); m.cap(part, A, B, r * 0.4, mat(i)); m.ell(part, A, r * 0.52, r * 0.52, r * 0.52, mat(i)); m.ell(part, B, r * 0.52, r * 0.52, r * 0.52, mat(i)); }
  for (const t of [0.25, 0.72]) { const c = lerp3(a, b, t); m.disk(part, c, d, r * 1.18, 0.55, () => cord); }
}
/** 頭蓋。n は顔の向き。 */
export function skull(m: Model, part: Part, c: V3, r: number, n: V3, bone: number, hole: number): void { const s = norm(cross(n, [0, 0, 1])); m.ell(part, c, r, r * 1.08, r, bone); m.ell(part, add(add(c, mul(n, r * 0.5)), [0, 0, -r * 0.7]), r * 0.62, r * 0.62, r * 0.5, bone); for (const q of [-1, 1]) m.ell(part, add(add(c, mul(n, r * 0.82)), add(mul(s, q * r * 0.42), [0, 0, r * 0.04])), r * 0.3, r * 0.3, r * 0.3, hole); }

/** 円い板。色は、中心からの割合 q と、板の上の角 a で塗り分ける（0 を返した所は抜ける）。 */
export function disc(m: Model, part: Part, c: V3, n: V3, rad: number, th: number, col: (q: number, a: number) => number): void {
  const d = norm(n), u = norm(Math.abs(d[2]) > 0.9 ? cross(d, [0, 1, 0]) : cross(d, [0, 0, 1])), v = cross(d, u);
  m.disk(part, c, n, rad, th, (x, y, z, q) => { const e: V3 = [x - c[0], y - c[1], z - c[2]]; return col(q, Math.atan2(dot(e, u), dot(e, v))); });
}
