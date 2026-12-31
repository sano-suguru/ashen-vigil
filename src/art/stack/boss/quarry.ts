// 奈落の蟲（石切り場の奈落）。底へ下りた石工たちを呑み、呑まれた者たちが一つの蟲になった。
// 輪郭：床を割って立ち上がる太い首と、四つに裂けて開く口。歯は石工の鶴嘴、背には切りかけの床石が刺さり、首の節からは呑まれた者の腕が伸びる。
// 喉の奥では、弁当と一緒に呑んだ坑内灯がまだ点いている。腹の裂け目には、弁当箱の角が並ぶ。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, cross, dot, mul, norm } from '../arms';
import { R, type BossArt } from './body';

const HIDE = 32, HIDE2 = 33, BELLY = 34, CREASE = 35, GUM = 36, GULLET = 37, SLAB = 38, SLAB2 = 39, DIRT = 40, DIRT2 = 41, LAMP = 42, ARM = 43, TIN = 44, BILE = 45, SLEEVE = 46;
const mats = ARM_MATS.slice();
mats[HIDE] = { r: R(0x9a8878, 0x6f5f56, 0x473c39, 0x2a2323) }; mats[HIDE2] = { r: R(0x82726a, 0x5a4d49, 0x3a3130, 0x221c1c) }; mats[BELLY] = { r: R(0xd6bcaa, 0xaa8c7c, 0x705852, 0x413231) }; mats[CREASE] = { r: R(0x54383a, 0x3a2628, 0x25181a, 0x160e10) };
mats[GUM] = { r: R(0x9c4c4a, 0x6e2f33, 0x451c22, 0x280f14) }; mats[GULLET] = { r: R(0x3a1416, 0x280d10, 0x1a080a, 0x100506) }; mats[SLAB] = { r: R(0xd0ccc0, 0xa39f94, 0x6d6a63, 0x43413d) }; mats[SLAB2] = { r: R(0xaeb09c, 0x83866f, 0x575a48, 0x35372c) };
mats[DIRT] = { r: R(0x6b5a48, 0x4d4034, 0x342b24, 0x211b17) }; mats[DIRT2] = { r: R(0x8d857a, 0x68625a, 0x45413c, 0x2b2926) }; mats[LAMP] = { r: R(0xffd98a, 0xffd98a, 0xffd98a, 0xffd98a), flat: 0xffc45e, glow: true };
mats[ARM] = { r: R(0xc4c0a8, 0x98937e, 0x656050, 0x3e3b32) }; mats[TIN] = { r: R(0xb08a54, 0x84643c, 0x573f27, 0x35271a) }; mats[BILE] = { r: R(0xc8e07a, 0xc8e07a, 0xc8e07a, 0xc8e07a), flat: 0xb4d060, glow: true }; mats[SLEEVE] = { r: R(0x5d6a78, 0x434e5a, 0x2d343d, 0x1c2127) };

/** 首の通り道（根元から口まで）と、口の開き（0〜1）。 */
interface Coil { p: V3[]; open: number; tail?: boolean; bile?: boolean; lie?: boolean; roll?: number }
function coil(p: string, f: number): Coil {
  switch (p) {
    case 'sweep': return ([{ p: [[0, -9, -4], [0, -8, 10], [-7, -6, 22], [-12, 0, 30], [-14, 8, 31]], open: 0.25 }, { p: [[0, -9, -4], [-1, -9, 9], [-9, -11, 17], [-18, -8, 20], [-23, 1, 19]], open: 0.15 }, { p: [[0, -9, -4], [0, -7, 8], [-2, 0, 13], [1, 11, 11], [4, 21, 8]], open: 0.8 }, { p: [[0, -9, -4], [1, -8, 8], [9, -3, 14], [18, 2, 13], [23, 9, 9]], open: 0.6 }] as Coil[])[f];
    case 'spill': return ([{ p: [[0, -9, -4], [0, -10, 10], [0, -10, 22], [0, -5, 31], [0, 3, 34]], open: 0.1, bile: true }, { p: [[0, -9, -4], [0, -12, 10], [0, -15, 22], [0, -12, 33], [0, -5, 39]], open: 0.05, bile: true }, { p: [[0, -9, -4], [0, -8, 9], [0, -3, 19], [0, 7, 22], [0, 17, 20]], open: 1, bile: true }, { p: [[0, -9, -4], [0, -8, 9], [0, -3, 18], [0, 6, 20], [0, 15, 15]], open: 0.75, bile: true }] as Coil[])[f];
    case 'rise': return ([{ p: [[0, 0, -10], [0, 0, -5], [0, 0, 0], [0, 0, 4], [0, 0, 9]], open: 1 }, { p: [[0, -1, -6], [0, -1, 8], [0, 0, 22], [0, 0, 36], [0, 1, 46]], open: 1 }, { p: [[0, -4, -6], [0, -4, 8], [0, -3, 22], [0, 2, 33], [0, 10, 35]], open: 0.55 }] as Coil[])[f];
    case 'crouch': return ([{ p: [[0, -9, -4], [0, -9, 12], [0, -4, 24], [0, 5, 24], [0, 11, 14]], open: 0.35 }, { p: [[0, -9, -4], [0, -8, 9], [0, -2, 17], [0, 6, 13], [0, 10, 2]], open: 0.1 }] as Coil[])[f];
    case 'stagger': return ([{ p: [[0, -9, -4], [1, -10, 9], [4, -10, 21], [9, -6, 28], [14, 2, 25]], open: 0.8 }, { p: [[0, -9, -4], [0, -8, 8], [4, -4, 15], [10, 3, 14], [14, 11, 7]], open: 0.7 }] as Coil[])[f];
    case 'down':
      // 中ほどから折れて、口は最後まで餌を探す。
      if (!f) return { p: [[0, -10, -5], [1, -9, 10], [8, -10, 21], [13, -2, 21], [10, 7, 17]], open: 1, roll: 0.6 };
      if (f === 1) return { p: [[-5, -15, -2], [2, -10, 7], [9, -7, 11], [6, 0, 8], [0, 8, 11], [-3, 15, 13]], open: 0.38, roll: 0.29 };
      return { p: [[-10, -18, 3], [-4, -13, 6], [5, -8, 6], [3, 1, 6], [-3, 9, 6], [-1, 18, 5]], open: 0.8, lie: true };
    case 'attack': return ([{ p: [[0, -9, -4], [0, -10, 11], [0, -9, 24], [0, -3, 33], [0, 6, 35]], open: 0.4 }, { p: [[0, -9, -4], [0, -12, 11], [0, -14, 25], [0, -9, 37], [0, 0, 42]], open: 0.2 }, { p: [[0, -9, -4], [0, -7, 9], [0, 0, 16], [0, 11, 13], [0, 17, 6]], open: 0.6 }, { p: [[0, -9, -4], [0, -7, 8], [0, 0, 14], [0, 11, 10], [0, 17, 4]], open: 0.35 }] as Coil[])[f];
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a), c = Math.cos(a); return { p: [[0, -9, -4], [s * 1.6, -9.5, 9], [s * 3, -7 + c, 20 + c], [s * 1.4, 0 + c, 28 + c * 1.4], [-s * 1.6, 9 + c, 28 + c * 2]], open: 0.3 + Math.max(0, s) * 0.2, tail: true, roll: s }; }
  }
}
/** 点を通るなめらかな曲線。 */
function curve(p: readonly V3[], t: number): V3 {
  const n = p.length - 1, i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)) as V3;
}

export const QUARRY_WORM: BossArt = {
  r: 1.95, half: 32, height: 58, span: { sweep: 39, attack: 33, down: 34 }, mats, n: { walk: 4, sweep: 4, spill: 4, attack: 4, rise: 3, crouch: 2, stagger: 2, down: 3 },
  make(m, p, f) {
    const g = coil(p, f), N = 46, at = (t: number): V3 => curve(g.p, t), len = g.p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - g.p[i][0], q[1] - g.p[i][1], q[2] - g.p[i][2]), 0);
    const frame = (t: number): { c: V3; T: V3; Sx: V3; D: V3 } => { const a = at(Math.max(0, t - 0.02)), b = at(Math.min(1, t + 0.02)), T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), Sx = norm([1 - T[0] * T[0], -T[0] * T[1], -T[0] * T[2]]); return { c: at(t), T, Sx, D: cross(Sx, T) }; };
    const SEG = 5.2, rad = (t: number): number => { const k = (t * len) / SEG, u = k - Math.floor(k); return (6.4 + Math.sin(t * 3.0) * 1.7) * (0.8 + 0.25 * Math.sin(Math.min(1, u * 1.08) * 3.1416) ** 0.7); };
    // 節のある胴。腹は青白く薄い皮、背は土の色。節の継ぎ目は深い。
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), { c, T, Sx, D } = frame(t), r = rad(t), k = (t * len) / SEG, u = k - Math.floor(k), h = (len / N) * 0.75 + 0.5;
      m.fill(Part.Body, add(c, [-r - 1, -r - 1, -r - 1]), add(c, [r + 1, r + 1, r + 1]), (x, y, z) => {
        const d: V3 = [x - c[0], y - c[1], z - c[2]], v = dot(d, T); if (Math.abs(v) > h) return 0; const a = dot(d, Sx), b = dot(d, D), q = Math.hypot(a, b); if (q > r) return 0; if (q < r - 2.6) return HIDE2;
        const an = Math.atan2(a, b); if (u < 0.12 || u > 0.92) return CREASE;
        if (Math.abs(an) > 2.25) { if (Math.abs(an) > 3.0 && t > 0.3 && t < 0.8) return CREASE; return hsh(a * 0.6, b * 0.6, k * 3, 3) < 0.13 ? HIDE : BELLY; }
        return hsh(an * 3, k * 4, 0, 7) < 0.24 ? HIDE2 : HIDE;
      });
    }
    // 背に刺さった、切りかけの床石。角を立てて斜めに食い込み、縁に楔の穴が並ぶ。
    for (const [t, sz, tl, side, sp] of [[0.17, 4.6, 0.5, 0.75, 0.4], [0.33, 5.6, -0.35, -0.5, -0.3], [0.52, 5.2, 0.6, 0.45, 0.5], [0.7, 4.2, -0.3, -0.45, -0.5], [0.86, 3.2, 0.5, 0.2, 0.2]] as const) {
      const { c, T, Sx, D } = frame(t), r = rad(t), out = norm(add(mul(D, Math.cos(side)), mul(Sx, Math.sin(side)))), o = add(c, mul(out, r - 0.8)), up = norm(add(out, mul(T, tl))), al0 = norm(add(T, mul(up, -dot(T, up)))), wd0 = cross(up, al0), al = add(mul(al0, Math.cos(sp)), mul(wd0, Math.sin(sp))), wd = cross(up, al);
      m.fill(Part.Extra, add(o, [-sz * 2, -sz * 2, -sz * 2]), add(o, [sz * 2, sz * 2, sz * 2]), (x, y, z) => { const d: V3 = [x - o[0], y - o[1], z - o[2]], a = dot(d, wd), b = dot(d, al), h = dot(d, up), top = sz * 1.15 - (a > sz * 0.3 ? (a - sz * 0.3) * 0.9 : 0); if (Math.abs(a) > sz * 0.92 || Math.abs(b) > 1.45 || h < -1 || h > top) return 0; if (h > top - 1.6 && Math.abs(((a + sz) % 2.6) - 1.3) < 0.4 && b > 0.5) return CREASE; if (b < -0.7) return SLAB2; return h < 0.8 ? CREASE : SLAB; });
    }
    // 腹の裂け目から角を出す弁当箱。
    for (const [t, side] of [[0.38, 0.32], [0.5, -0.28], [0.64, 0.24]] as const) { const { c, T, Sx, D } = frame(t), r = rad(t), o = add(c, add(mul(D, -(r - 0.4) * Math.cos(side)), mul(Sx, r * Math.sin(side)))); m.fill(Part.ItemL, add(o, [-4, -4, -4]), add(o, [4, 4, 4]), (x, y, z) => { const d: V3 = [x - o[0], y - o[1], z - o[2]], a = dot(d, Sx) + dot(d, T) * 0.3, b = dot(d, T) - dot(d, Sx) * 0.3, h = -dot(d, D); return Math.abs(a) < 2 && Math.abs(b) < 1.4 && Math.abs(h) < 1.5 ? (Math.abs(b) < 0.35 ? S.CORD : TIN) : 0; }); }
    // 節の間から伸びる、呑まれた者の腕。袖の残った物もある。
    for (const [t, side, L, sl] of [[0.3, 1.5, 8.4, 1], [0.46, -1.7, 9.4, 0], [0.6, 1.8, 8, 1], [0.72, -1.4, 7.2, 1], [0.8, 1.35, 6, 0], [0.24, -1.3, 8, 0], [0.4, 2.3, 7, 0]] as const) {
      const { c, T, Sx, D } = frame(t), r = rad(t), n = norm(add(mul(D, Math.cos(side)), mul(Sx, Math.sin(side)))), o = add(c, mul(n, r - 0.6)), e = add(o, add(mul(n, L * 0.62), mul(T, L * 0.16))), w = hsh(t * 9, f, 1, 3) - 0.5, h = add(e, add(mul(T, L * 0.62), add(mul(n, 0.8), [w * 1.6, w * 2, -1 + w]))), pt = side > 0 ? Part.ArmL : Part.ArmR;
      m.cap(pt, o, e, 1.35, sl ? SLEEVE : ARM); m.cap(pt, e, h, 1.05, ARM); m.ell(pt, h, 1.35, 1.35, 1.35, ARM); for (const q of [-1, 0, 1]) m.cap(pt, h, add(h, add(mul(T, 2.6), add(mul(Sx, q * 1.3), mul(n, 0.5)))), 0.5, ARM, true);
    }
    // 頭：四つに裂けた口。縁に沿って鶴嘴の歯が並び、喉の奥で灯が点いている。
    const hd = frame(1), H = hd.T, o = add(hd.c, mul(H, 0.6)), open = g.open;
    m.ell(Part.Head, hd.c, 7, 7, 7, (x, y, z) => { const d: V3 = [x - hd.c[0], y - hd.c[1], z - hd.c[2]], a = dot(d, H), q = Math.hypot(dot(d, hd.Sx), dot(d, hd.D)); return a > 2.4 && q < 5.2 ? (q > 4.4 ? GUM : -1) : a > 1.8 ? GUM : hsh(x, y, z, 2) < 0.2 ? HIDE2 : HIDE; });
    m.disk(Part.Head, add(hd.c, mul(H, 2.2)), H, 5, 1, () => GULLET);
    const lamp = add(o, mul(H, 6.2)); m.cap(Part.Extra, add(hd.c, mul(H, 2)), lamp, 0.8, S.CORD); m.ell(Part.Extra, lamp, 2.3, 2.3, 2.3, g.bile ? BILE : LAMP); for (const q of [-1, 1]) { m.cap(Part.Extra, add(lamp, add(mul(hd.D, 2.4), mul(H, q * 1.4))), add(lamp, add(mul(hd.D, -2.4), mul(H, q * 1.4))), 0.45, S.DARK, true); m.cap(Part.Extra, add(lamp, add(mul(hd.Sx, 2.3), mul(H, q * 1.2))), add(lamp, add(mul(hd.Sx, -2.3), mul(H, q * 1.2))), 0.45, S.DARK, true); } m.feature(add(lamp, mul(H, 1.6)), H, g.bile ? BILE : LAMP, false);
    for (let i = 0; i < 4; i++) {
      const an = i * 1.5708 + 0.7854, n = add(mul(hd.D, Math.cos(an)), mul(hd.Sx, Math.sin(an))), s = cross(H, n), th = 0.16 + open * 1.06, L = 12.6, root = add(o, add(mul(n, 4.6), mul(H, 1)));
      const dir = (k: number): V3 => { const q = th + (0.5 - k) * 0.95; return norm(add(mul(H, Math.cos(q)), mul(n, Math.sin(q)))); };
      let a = root; const pts: V3[] = [a]; for (let k = 1; k <= 8; k++) { a = add(a, mul(dir(k / 8), L / 8)); pts.push(a); }
      for (let k = 0; k < 8; k++) {
        const c = lerp3(pts[k], pts[k + 1], 0.5), d = dir((k + 0.5) / 8), inn = cross(d, s), w = 5.1 * Math.sin(Math.min(1, 0.32 + (1 - (k + 0.5) / 8) * 0.9) * 1.5708);
        m.fill(Part.Head, add(c, [-6.6, -6.6, -6.6]), add(c, [6.6, 6.6, 6.6]), (x, y, z) => { const e: V3 = [x - c[0], y - c[1], z - c[2]], u = dot(e, d), v = dot(e, s), h = dot(e, inn) * (dot(inn, n) > 0 ? -1 : 1) - v * v * 0.05; if (Math.abs(u) > 1.15 || Math.abs(v) > w || Math.abs(h) > 1.15) return 0; return h > 0.2 ? (Math.abs(v) < 0.5 ? GULLET : GUM) : Math.abs(v) > w - 0.9 ? CREASE : hsh(x, y, z, 6) < 0.25 ? HIDE2 : HIDE; });
        // 歯：縁の両側に、内へ向いた鶴嘴の先。根元に木の柄が折れて残る。
        if (k % 2 === 1) for (const q of [-1, 1]) { const e = add(c, mul(s, q * (w - 0.4))), t = add(e, add(mul(n, -3.1 + k * 0.12), add(mul(d, 1.5), mul(s, -q * 0.7)))); m.cap(Part.ItemL, e, lerp3(e, t, 0.62), 0.78, k === 3 ? S.RUST : S.DARK, true); m.cap(Part.ItemL, lerp3(e, t, 0.6), t, 0.5, S.STEEL, true); }
      }
      const tip = pts[8], t2 = add(tip, add(mul(dir(1), 3.2), mul(n, -1.6))); m.cap(Part.ItemR, tip, t2, 0.8, S.STEEL, true); m.cap(Part.ItemR, t2, add(t2, mul(n, -1.4)), 0.5, S.EDGE, true);
    }
    // 吊り上げの鉤と縄。首に食い込んだまま切れている。
    if (!g.lie) { const { c, Sx, D } = frame(0.8), r = rad(0.8), e = add(c, add(mul(Sx, r * 0.9), mul(D, r * 0.3))); m.cap(Part.Extra, e, add(e, [1.8, 0, 1]), 0.8, S.DARK); let q = add(e, [2, 0, 1]); for (let i = 0; i < 9; i++) { const nx: V3 = [q[0] + 0.25 + (g.roll ?? 0) * 0.2, q[1] - 0.3, q[2] - 1.5]; if (nx[2] < 0.5) break; m.cap(Part.Extra, q, nx, 0.6, S.CORD, true); q = nx; } }
    // 割れた床：根元を囲む土と、めくれた石。
    if (!g.lie) {
      const b = at(0.12), k = p === 'rise' ? [0.8, 1.25, 1.1][f] : 1; m.ell(Part.Extra, [b[0], b[1], 0], 11.5 * k, 10 * k, 3.4, (x, y, z) => (hsh(x * 0.6, y * 0.6, z, 4) < 0.35 ? DIRT2 : DIRT));
      for (let i = 0; i < 13; i++) {
        const a = i * 0.483 + hsh(i, 0, 0, 2) * 0.3, d = (8.6 + hsh(i, 1, 2, 5) * 4.6) * k, h = (1.6 + hsh(i, 4, 1, 6) ** 2 * 7.4) * k, w0 = 1.3 + hsh(i, 2, 2, 7) * 2, c: V3 = [b[0] + Math.cos(a) * d, b[1] + Math.sin(a) * d * 0.9, 0], ln = 0.35 + hsh(i, 3, 3, 8) * 0.6, u: V3 = norm([Math.cos(a) * ln, Math.sin(a) * ln, 1]), w: V3 = [-Math.sin(a), Math.cos(a), 0], n = cross(u, w), sk = hsh(i, 5, 5, 9) - 0.5;
        m.fill(Part.LegL, add(c, [-9, -9, 0]), add(c, [9, 9, 10]), (x, y, z) => { const e: V3 = [x - c[0], y - c[1], z - c[2]], q = dot(e, u), v = dot(e, w); return q < h + v * sk * 1.4 && Math.abs(v) < w0 && Math.abs(dot(e, n)) < 0.9 + w0 * 0.12 ? (i % 4 === 1 ? DIRT2 : i % 3 ? SLAB2 : SLAB) : 0; });
      }
      if (g.tail) for (let i = 0; i < 16; i++) { const t = i / 15, a = t * 3.1416, c: V3 = [(g.roll ?? 0) * 2.4 * Math.sin(a), -14 - t * 13, Math.sin(a) * 9 - 3.4], r = 5.6 - t * 1.8; m.ell(Part.LegR, c, r, r * 0.8, r, (x, y, z) => (i % 3 === 0 ? CREASE : z > c[2] + r * 0.72 ? (hsh(x, y, z, 3) < 0.4 ? SLAB2 : HIDE2) : HIDE)); }
    }
  },
};
