// 剣塚の骸（千の剣の野）。弔いに突き立てられた剣が塚ごと起き上がった物。人の形をしていない。
// 輪郭：柄を外へ向けた剣の山が、六本の大剣を脚にして歩く。右は剣を束ねた一本の大刃、左は剣の爪。
// 山の前の裂け目の奥に、いちばん小さな鎧を着た一人だけがいる（story.ts の主の後の文）。倒れると剣が散り、その一人が残る。
import { Part, add, hsh, lerp3, type Model, type V3 } from '../kit';
import { ARM_MATS, Arm, S, cross, mul, norm } from '../arms';
import { R, type BossArt } from './body';

const HEAP = 32, HEAP2 = 33, VOID = 34, EYE = 35, TIN = 36, TIN2 = 37, DULL = 38, DULL2 = 39, SOIL = 40, RAG = 41, SHINE = 42;
const mats = ARM_MATS.slice();
mats[HEAP] = { r: R(0x75706a, 0x54504d, 0x393739, 0x222126) }; mats[HEAP2] = { r: R(0x7d5a44, 0x5b4033, 0x3d2c26, 0x251c1a) }; mats[VOID] = { r: R(0x0b0a0d, 0x0b0a0d, 0x0b0a0d, 0x0b0a0d), flat: 0x0b0a0d }; mats[EYE] = { r: R(0xbfe4ff, 0xbfe4ff, 0xbfe4ff, 0xbfe4ff), flat: 0xb4dcff, glow: true };
mats[TIN] = { r: R(0xd8d2bc, 0xaea78f, 0x787262, 0x4a463d) }; mats[TIN2] = { r: R(0xa89c80, 0x82775f, 0x585042, 0x37322a) }; mats[DULL] = { r: R(0x8f9598, 0x687077, 0x454b53, 0x2a2e35) }; mats[DULL2] = { r: R(0x8a7360, 0x665246, 0x443731, 0x292220) };
mats[SOIL] = { r: R(0x6a5743, 0x4c3e30, 0x332a21, 0x1f1a15) }; mats[RAG] = { r: R(0x8a4234, 0x642e26, 0x421f1b, 0x271413) }; mats[SHINE] = { r: R(0xb9bdba, 0x8d9396, 0x5e646b, 0x3a3f46) };

const BLADES = [DULL, DULL, DULL2, S.DARK, S.RUST, DULL] as const, HILTS = [S.BRONZE, S.DARK, S.HIDE, S.BRONZE, S.DARK, S.GOLD] as const;
/** 一振り。p は鍔の所、d は切っ先の向き。 */
function sword(m: Model, part: Part, p: V3, d: V3, len: number, i: number, w = 1): void {
  const side: V3 = Math.abs(d[2]) > 0.9 ? [Math.cos(i * 1.7), Math.sin(i * 1.7), 0] : add(cross(norm(d), [0, 0, 1]), [0, 0, Math.sin(i * 2.3) * 0.7]), a = new Arm(m, part, p, d, side), b = BLADES[i % 6], h = HILTS[(i * 5) % 6];
  a.rod(-3, 0, 0.55, S.HIDE); a.ball(-3.4, 0, 0.85, h); a.rod(0, 0, 0.6, h, -1.9 * w, 1.9 * w); a.slab(0.4, len, 0.6, (t) => { const q = t / len, k = w * (q > 0.82 ? 1.1 * (1 - (q - 0.82) / 0.18) + 0.25 : 1.1); return i % 5 === 3 && q > 0.8 ? null : [-k, k]; }, (t, u) => (hsh(t * 0.28, 0, i, 4) < 0.2 ? S.RUST : u > 0.4 * w ? (i % 3 ? SHINE : S.EDGE) : b));
}

interface Shape6 { /** 体の真ん中。 */ c: V3; lean: number; /** 剣の逆立ち（0 で寝て、1 で立つ）。 */ up: number; R: V3; Rd: V3; Re: V3; L: V3; Ld: V3; step: number; lift: number }
function pose(p: string, f: number): Shape6 {
  const o: Shape6 = { c: [0, -1, 16.5], lean: 0.1, up: 0.25, R: [-13, 3, 17], Rd: [-0.3, 0.45, -0.84], Re: [0, 1, 0.4], L: [12.5, 5, 13], Ld: [0.1, 0.6, -0.8], step: 0, lift: 0 };
  const set = (q: Partial<Shape6>): Shape6 => Object.assign(o, q);
  switch (p) {
    // 束ねた刃で薙ぐ。
    case 'attack': return set([{ c: [1, -2, 16.5], lean: 0, up: 0.5, R: [-13.5, -2, 21], Rd: [-0.72, -0.5, 0.48], Re: [-0.6, 0.8, 0] }, { c: [2, -3, 16], lean: -0.1, up: 0.7, R: [-12, -6, 23], Rd: [-0.35, -0.86, 0.36], Re: [-0.9, 0.4, 0] }, { c: [-1, 2, 15.4], lean: 0.3, R: [-5, 12, 15], Rd: [0.3, 0.94, -0.1], Re: [1, -0.2, 0] }, { c: [-1, 1.4, 15], lean: 0.24, R: [4, 11, 13.6], Rd: [0.95, 0.24, -0.16], Re: [-0.2, -0.95, 0] }][f] as Partial<Shape6>);
    // 両の腕を頭上へ重ね、山ごと倒れ込む。
    case 'slam': return set([{ c: [0, -2, 18], lean: -0.14, up: 0.6, R: [-9, 2, 30], Rd: [0.2, -0.1, 0.97], L: [10, 2, 30], Ld: [-0.2, -0.1, 0.97], step: 0.6 }, { c: [0, -3, 20.4], lean: -0.32, up: 1, R: [-7, -2, 33], Rd: [0.24, -0.6, 0.76], L: [8, -2, 33], Ld: [-0.24, -0.6, 0.76], step: 1 }, { c: [0, 4, 12.4], lean: 0.5, up: 0.5, R: [-5.4, 13, 10.4], Rd: [0.16, 0.92, -0.36], L: [6.4, 13, 9.4], Ld: [-0.16, 0.92, -0.36], step: 1.2 }, { c: [0, 3.6, 11.4], lean: 0.54, up: 0.2, R: [-5.4, 12.6, 8.4], Rd: [0.16, 0.94, -0.3], L: [6.4, 12.6, 7.4], Ld: [-0.16, 0.94, -0.3], step: 1.2 }][f] as Partial<Shape6>);
    // 身を縮め、すべての剣を逆立てて解き放つ。
    case 'rise': return set([{ c: [0, -1, 12.6], lean: 0.24, up: 0, R: [-10, 8, 12], Rd: [0.6, 0.7, -0.4], L: [10, 8, 12], Ld: [-0.6, 0.6, -0.5] }, { c: [0, -1, 11], lean: 0.32, up: 0.1, R: [-8.4, 9, 11], Rd: [0.8, 0.5, -0.4], L: [8.6, 9, 11], Ld: [-0.7, 0.5, -0.5] }, { c: [0, -1, 20], lean: -0.12, up: 1.25, R: [-15, 2, 26], Rd: [-0.6, 0.2, 0.77], L: [15, 2, 26], Ld: [0.6, 0.2, 0.77], step: 1 }, { c: [0, -1, 19], lean: -0.08, up: 1, R: [-15, 3, 24], Rd: [-0.7, 0.3, 0.6], L: [15, 3, 24], Ld: [0.7, 0.3, 0.6], step: 0.8 }][f] as Partial<Shape6>);
    case 'guard': return set({ lean: 0.2, up: 0.8, R: [-5, 11, 17], Rd: [0.8, 0.1, 0.6], Re: [0, 1, 0], L: [8, 10, 15], Ld: [-0.8, 0.2, 0.5] });
    case 'down': return set({
      c: f ? [2, 0, 4] : [0, -2, 10], lean: f ? 0.55 : -0.18, up: f ? 0 : 0.78,
      R: [-18, 4, f ? 3 : 8], Rd: [-0.85, 0.5, -0.09], L: [17, 7, f ? 4 : 11], Ld: [0.69, 0.72, -0.13], step: 0,
    });
    case 'stagger': return set({ c: [1 + f, -4 - f, 13.4 - f], lean: -0.34 - f * 0.1, up: 0.05, R: [-15, -1, 10], Rd: [-0.8, 0.2, -0.56], L: [15, 0, 11], Ld: [0.8, 0.2, -0.5], step: -0.6 });
    default: { const s = Math.sin((f / 4) * 6.2832 + 0.4); return set({ c: [s * 0.7, -1, 16.5 + Math.abs(s) * 0.7], R: [-13, 3 - s * 1.6, 17], L: [12.5, 5 + s * 2, 13 + s], step: 0, lift: f + 1 }); }
  }
}
/** 裂け目の奥の一人。背丈は子どもほど。 */
function small(m: Model, c: V3, t: (p: V3) => V3): void {
  const q = (x: number, y: number, z: number): V3 => t([c[0] + x, c[1] + y, c[2] + z]);
  m.cap(Part.Head, q(0, 0, -2.6), q(0, 0.2, 0.8), 2.1, TIN); m.cap(Part.Head, q(-2, 0.2, 0.6), q(-2.8, 1.6, -2.4), 0.9, TIN2); m.cap(Part.Head, q(2, 0.2, 0.6), q(2.8, 1.6, -2.4), 0.9, TIN2);
  const h = q(0, 0.9, 4); m.ell(Part.Head, h, 2.3, 2.3, 2.4, (x, y, z) => (y > h[1] + 1 && Math.abs(z - h[2]) < 0.75 ? VOID : z > h[2] + 1.6 && Math.abs(x - h[0]) < 0.5 ? TIN2 : TIN)); for (const s of [-1, 1]) m.feature([h[0] + s * 0.9, h[1] + 2.1, h[2]], [0, 1, 0], EYE, false);
}

export const SWORDHEAP: BossArt = {
  r: 2.05, half: 34, height: 58, span: { attack: 36, slam: 36, down: 40 }, mats, n: { walk: 4, attack: 4, slam: 4, rise: 4, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    if (p === 'down' && f === 2) { // 剣が散り、下にいた一人だけが横たわる
      m.ell(Part.Body, [0, -1, 0], 13, 11, 3.4, (x, y, z) => (hsh(x * 0.5, y * 0.5, z, 3) < 0.3 ? HEAP : hsh(x * 0.4, y * 0.4, z, 5) < 0.4 ? HEAP2 : SOIL)); for (let i = 0; i < 30; i++) { const a = i * 2.4, d = 4 + (i % 7) * 2.3, dir = a + Math.sin(i * 3.1) * 0.9; if (Math.abs(Math.cos(a) * d) < 6 && Math.sin(a) * d > 0 && Math.sin(a) * d < 9) continue; sword(m, Part.ItemL, [Math.cos(a) * d, Math.sin(a) * d - 1, 2 + (i % 3) * 0.8 + Math.max(0, 6 - d) * 0.3], [Math.cos(dir), Math.sin(dir), i % 6 === 0 ? -0.9 : -0.06], 9 + (i % 4) * 2, i); }
      small(m, [0, 0, 0], (q) => [q[0], 4.6 - q[2], 3.6 + q[1] * 0.7]); m.cap(Part.LegR, [-1, 7, 3], [-1.6, 10.4, 2.4], 0.95, TIN2); m.cap(Part.LegL, [1, 7, 3], [1.4, 10.6, 2.4], 0.95, TIN2); return;
    }
    const g = pose(p, f), ca = Math.cos(g.lean), sa = Math.sin(g.lean), T = (q: V3): V3 => [g.c[0] + q[0], g.c[1] + q[1] * ca + q[2] * sa, g.c[2] - q[1] * sa + q[2] * ca], D = (q: V3): V3 => [q[0], q[1] * ca + q[2] * sa, -q[1] * sa + q[2] * ca];
    // 脚：地に突き立てた六本の大剣。
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2) - 1, on = (i % 2 + (k + 1)) % 2 === 0, w = g.lift ? Math.sin(((g.lift - 1) / 4) * 6.2832 + (on ? 0 : 3.1416)) : 0, top = T([s * (6.4 - Math.abs(k) * 1.4), k * 4.4, -3.4]), foot: V3 = [s * (12.4 - Math.abs(k) * 2.4) + g.step * s * 1.6, k * 9.4 - 0.6 + w * 2.6, g.lift ? Math.max(0, Math.cos(((g.lift - 1) / 4) * 6.2832 + (on ? 0 : 3.1416))) * 2 : 0], d: V3 = [foot[0] - top[0], foot[1] - top[1], foot[2] - top[2]], L = Math.hypot(...d); sword(m, s < 0 ? Part.LegR : Part.LegL, top, d, L, i * 3 + 1, 1.75); }
    // 山の芯：錆びて噛み合った鉄と、塚の土。前に裂け目がある。
    const lump = (x: number, y: number, z: number): number => { const h = hsh(x * 0.5, y * 0.5, z * 0.5, 7); return h < 0.3 ? HEAP2 : h < 0.42 ? SOIL : h > 0.93 ? S.STEEL : HEAP; };
    const c0 = T([0, -1.6, 0.6]), c1 = T([0, -3, 6.4]); m.ell(Part.Body, c0, 9.6, 7.8, 7, lump); m.ell(Part.Body, c1, 7.6, 6.4, 5.6, lump); for (const s of [-1, 1]) m.ell(Part.Body, T([s * 8, 0.6, 3.6]), 4.6, 4.4, 4.6, lump);
    { const v = T([0, 6, 2.6]); m.fill(Part.Body, [v[0] - 5, v[1] - 6, v[2] - 6.4], [v[0] + 5, v[1] + 6, v[2] + 8], (x, y, z) => { const u = (x - v[0]) / 4.2, w = (z - v[2] - 0.4) / 6.8, e = u * u + w * w; if (e > 1) return 0; return y > v[1] - 4.4 - (1 - e) ? -1 : e < 0.98 && y > v[1] - 6 ? VOID : 0; }); }
    small(m, [0, 3.4, 1.6], T);
    // 裂け目の縁に、牙のように噛み合う剣。
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2), z = [8.8, 4.2, -2.6][k]; sword(m, Part.Extra, T([s * (8.4 - k * 0.4), 4.4, z]), D([-s, 0.42, [-0.42, -0.1, 0.16][k]]), [5.4, 4.4, 6][k] + (i % 3) * 0.5, i + 2, 0.8); }
    // 背の剣：墓標のように柄を外へ向けて立つ。逆立つほど広がる。
    for (let i = 0; i < 34; i++) {
      const v = 0.06 + (i / 34) * 0.98, a = i * 2.39996, ex = Math.sqrt(1 - Math.min(1, v * 0.86) ** 2), dir = norm([Math.cos(a) * ex, Math.sin(a) * ex * 0.95 - 0.34, 0.24 + v * 0.95]); if (dir[1] > 0.42 && dir[2] < 0.75) continue;
      const lift = 3 + (i % 5) * 1.5 + g.up * 5.6, base = T([dir[0] * 8.4, dir[1] * 7 - 1.8, dir[2] * 8.6 + 1.4]), w = D(dir); sword(m, Part.Extra, add(base, mul(norm(w), lift)), mul(w, -1), lift + 1.6, i, 0.95);
    }
    // 埋もれた盾と兜と、千切れた隊旗。
    m.disk(Part.Extra, T([-7.6, 5.4, 5.6]), D([-0.6, 0.8, 0.3]), 3.4, 1.2, (_x, _y, _z, q) => (q > 0.8 ? S.DARK : q < 0.25 ? S.STEEL : RAG)); { const h = T([5.4, 4.2, 9.6]); m.ell(Part.Extra, h, 2.1, 2.2, 2.4, (_x, y, z) => (y > h[1] + 0.8 && z < h[2] + 0.4 && z > h[2] - 0.8 ? VOID : S.DARK)); }
    { const a = T([-3, -5, 15 + g.up * 3]); m.fill(Part.Extra, [a[0] - 1, a[1] - 9, a[2] - 9], [a[0] + 8, a[1] + 2, a[2] + 1], (x, y, z) => { const u = x - a[0] + (a[1] - y) * 0.2; if (u < 0 || u > 6 - hsh(z, 0, 1, 2) * 1.8 || z > a[2] || z < a[2] - 7 + hsh(x, 0, 2, 5) * 3) return 0; return Math.abs(y - a[1] + u * 0.6 + Math.sin(z * 0.7 + f) * 0.5) < 0.5 ? (Math.abs(z - a[2] + 3) < 0.8 ? S.PALE : RAG) : 0; }, true); }
    // 腕：剣を束ねた太い軸。右は一枚の大刃に、左は五本の爪になる。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.ArmR : Part.ArmL, sh = T([s * 9, 1.4, 5]), h = s < 0 ? g.R : g.L, el = add(lerp3(sh, h, 0.5), [s * 3.4, -2, 1.6]); m.cap(part, sh, el, 2.7, lump); m.cap(part, el, h, 2.3, lump); for (let i = 0; i < 4; i++) { const o: V3 = [Math.cos(i * 1.6) * 2, Math.sin(i * 1.6) * 2, 1]; sword(m, part, add(el, mul(o, 1.3)), [sh[0] - el[0], sh[1] - el[1], sh[2] - el[2] - 0.2], 7, i + 3, 0.85); sword(m, part, add(el, o), [h[0] - el[0], h[1] - el[1], h[2] - el[2]], 8, i + 7, 0.85); } }
    { const a = new Arm(m, Part.ItemR, g.R, g.Rd, g.Re); a.ball(-1, 0, 2.6, S.DARK); for (const [u, l, i] of [[-3.2, 15, 1], [3.2, 16.6, 4], [-1.7, 20, 2], [1.7, 21.5, 0], [0, 25, 1]] as const) { sword(m, Part.ItemR, a.at(0, u * 0.7), add(a.d, mul(a.e, u * 0.035)), l, i, 1.35); } a.rod(4, 4, 0.8, S.CORD, -3.6, 3.6); a.rod(9, 9, 0.8, S.CORD, -3.2, 3.2); }
    { const a = new Arm(m, Part.ItemL, g.L, g.Ld, [1, 0, 0]); a.ball(0, 0, 2.4, S.DARK); for (let i = 0; i < 5; i++) { const k = i - 2; sword(m, Part.ItemL, a.at(0.4, k * 1.3, Math.abs(k) * -0.4), add(a.d, add(mul(a.e, k * 0.24), mul(a.n, 0.1 - Math.abs(k) * 0.06))), 11 - Math.abs(k) * 1.2, i + 1, 0.9); } }
  },
};
