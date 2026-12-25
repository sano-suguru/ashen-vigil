// 落ちて来た光（落ちた星の穴）。空から見ていた者。冷えて黒い石になる殻を、内側から手で押し開けて出てきた（story.ts の遺品の文）。
// 輪郭：左右へ割れた卵の殻が、翼のように体を挟んで浮く。中から垂れるのは、顔のない青白い体と、殻を押す何本もの腕。足は揃えて垂れ、床に届かない。
import { Part, add, hsh, type V3 } from '../kit';
import { ARM_MATS, cross, dot, mul, norm } from '../arms';
import { Body, R, reel, rig, type BossArt, type Rig } from './body';

const FLESH = 32, FLESH2 = 33, VEIN = 34, ROCK = 35, ROCK2 = 36, RIM = 37, INNER = 38, INNER2 = 39, PRINT = 40, CORE = 41, FACE = 42, SOOT = 43;
const mats = ARM_MATS.slice();
mats[FLESH] = { r: R(0xe4f0fa, 0xa4bcd6, 0x64799c, 0x38455f) }; mats[FLESH2] = { r: R(0xb8cfe6, 0x7d95b6, 0x4b5d7d, 0x2a354b) }; mats[VEIN] = { r: R(0xa8e0ff, 0xa8e0ff, 0xa8e0ff, 0xa8e0ff), flat: 0x9cd8ff, glow: true }; mats[ROCK] = { r: R(0x5e5a70, 0x3d3a4c, 0x262431, 0x15141c) }; mats[ROCK2] = { r: R(0x454256, 0x2c2a39, 0x1b1a24, 0x0f0e15) };
mats[RIM] = { r: R(0x9a94b4, 0x6a6482, 0x433f56, 0x282534) }; mats[INNER] = { r: R(0x7ba0cc, 0x4d6c98, 0x2f4466, 0x1b283e) }; mats[INNER2] = { r: R(0x5a7ca8, 0x39527a, 0x233450, 0x141e30) }; mats[PRINT] = { r: R(0xd4f0ff, 0xd4f0ff, 0xd4f0ff, 0xd4f0ff), flat: 0xc4e8ff, glow: true }; mats[CORE] = { r: R(0xffffff, 0xffffff, 0xffffff, 0xffffff), flat: 0xf0faff, glow: true };
mats[FACE] = { r: R(0xf2f6fa, 0xc0d0e2, 0x8094b0, 0x4b5a74) }; mats[SOOT] = { r: R(0x3c4660, 0x283048, 0x1a2032, 0x0e121e) };

interface Star extends Rig { /** 殻の開き（0 で閉じ、1 で開き切る）。 */ open: number; lift: number; more: number; core: number }
function pose(p: string, f: number): Star {
  const set = (o: Partial<Star>): Star => ({ ...rig({ drop: -4, lean: 0.05, handR: [-10, 6, 24], handL: [10, 6, 24], sway: 0.6, ...o }), open: o.open ?? 0.55, lift: o.lift ?? 0, more: o.more ?? 0, core: o.core ?? 1 });
  switch (p) {
    case 'slam': case 'attack': case 'sweep': return [set({ open: 0.3, handR: [-6, 6, 22], handL: [6, 6, 22], lean: 0.24, nod: 0.3, drop: -2.6 }), set({ open: 0.08, handR: [-3, 6.6, 24], handL: [3, 6.6, 24], lean: 0.4, nod: 0.6, drop: -1.4, core: 1.7, more: -0.4 }), set({ open: 1.15, handR: [-17, 7, 31], handL: [17, 7, 31], lean: -0.22, nod: -0.4, drop: -6, core: 2.3, more: 1, sway: 2 }), set({ open: 0.95, handR: [-16, 5, 25], handL: [16, 5, 25], lean: -0.12, nod: -0.2, drop: -5, core: 1.6, more: 0.7, sway: 1.4 })][f];
    case 'heave': return [set({ open: 0.6, handR: [-9, 3, 32], handL: [9, 3, 32], lean: -0.1, nod: -0.3 }), set({ open: 0.75, handR: [-7, 1, 42], handL: [7, 1, 42], lean: -0.24, nod: -0.7, drop: -5.6, core: 1.8 }), set({ open: 1, handR: [-9, 13, 27], handL: [9, 13, 27], lean: 0.2, nod: 0.1, core: 2.4, more: 0.6, sway: 1.8 }), set({ open: 0.95, handR: [-10, 12, 25], handL: [10, 12, 25], lean: 0.22, core: 2, more: 0.5, sway: 1.2 })][f];
    case 'rise': return [set({ open: 0.2, handR: [-5, 6, 21], handL: [5, 6, 21], lean: 0.3, nod: 0.5, drop: -1 }), set({ open: 0, handR: [-3, 6, 23], handL: [3, 6, 23], lean: 0.46, nod: 0.7, drop: -8, core: 2 }), set({ open: 1.2, handR: [-13, 12, 6], handL: [13, 12, 6], lean: 0.6, drop: 1, core: 2, more: 1, sway: 2.4 }), set({ open: 1, handR: [-13, 11, 5], handL: [13, 11, 5], lean: 0.56, drop: 0, core: 1.4, more: 0.6, sway: 1.2 })][f];
    case 'guard': return set({ open: 0.02, handR: [-3, 6, 25], handL: [3, 6, 25], lean: 0.2, nod: 0.4, core: 1.4 });
    case 'stagger': return { ...reel(f, { drop: 2 + f * 2, handR: [-12, 7, 7 - f * 2], handL: [12, 5, 8 - f * 2], lean: 0.46 + f * 0.1, nod: 0.5 }), open: 1.25 + f * 0.15, lift: -3 - f * 2, more: -0.3, core: 0.5 };
    case 'down': return set({ open: 1.3, handR: [-13, 3, 20], handL: [13, 3, 20], lean: 0, drop: 0, lift: -6, core: 0 });
    default: { const s = Math.sin((f / 4) * 6.2832), c = Math.cos((f / 4) * 6.2832); return set({ drop: -4 - s * 0.7, open: 0.55 + c * 0.05, handR: [-10.6, 5 + c, 24 + s], handL: [10.6, 5 - c, 24 - s * 0.6], sway: 1 + s * 0.5, lift: s * 0.6, more: c * 0.15 }); }
  }
}

export const FALLEN_STAR: BossArt = {
  r: 1.9, half: 36, height: 62, mats, n: { walk: 4, slam: 4, heave: 4, rise: 4, guard: 1, stagger: 2, down: 1 }, laid: 20,
  make(m, p, f) {
    const g = pose(p, f), b = new Body(m, g, { hip: 16.6, waist: 20, sho: 29, head: 33, wide: 6 }), lie = p === 'down', skin = (x: number, y: number, z: number): number => (Math.abs(Math.sin(x * 0.7 + z * 0.55) + Math.cos(z * 0.4 - y * 0.6)) < 0.075 ? VEIN : hsh(x * 0.4, y * 0.4, z * 0.4, 6) < 0.18 ? FLESH2 : FLESH);
    // 垂れた脚：揃えて伸び、先は煤けて尖る。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.LegR : Part.LegL, h: V3 = b.T([s * 2.1, 0, 16.4]), bend = g.drop > 0 ? 4 : 1.2, k: V3 = [s * 2.6, h[1] + bend, Math.max(3, h[2] - 8)], a: V3 = [s * 1.9, h[1] - 1.4 - g.sway * 1.4, Math.max(1.6, h[2] - 16)]; m.cap(part, h, k, 2.2, FLESH); m.cap(part, k, a, 1.5, FLESH2); m.cap(part, a, [a[0], a[1] + 1.4, Math.max(0.8, a[2] - 3)], 0.95, SOOT); }
    // 痩せて長い胴。胸の真ん中に、割れ目から覗く芯。
    b.barrel(15.4, 30, (k) => [3.6 + Math.sin(k * 3 - 0.4) * 0.9 + k * 1.8, 2.8 + k * 0.9], skin); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.tcap([s * 0.8, 3.5, 24.6 + i * 1.3], [s * 4.2, 1.6, 25.4 + i * 1.3], 0.5, FLESH2);
    if (g.core > 0) { const c = b.T([0, 3.6, 25.4]); m.fill(Part.Extra, add(c, [-3, -1, -5]), add(c, [3, 2, 5]), (x, y, z) => { const X = x - c[0], Z = z - c[2]; return Math.abs(X + Math.sin(Z * 1.3) * 0.5) < (0.55 + g.core * 0.35) * (1 - Math.abs(Z) / (3 + g.core * 0.9)) && y < c[1] + 1.2 ? CORE : 0; }); }
    for (const s of [-1, 1]) m.ell(s < 0 ? Part.ArmR : Part.ArmL, b.T([s * 5.6, 0, 28.8]), 2.3, 2.2, 2, FLESH);
    // 頭：目も口もない、滑らかな面。額から頭の後ろへ、髪の代わりに細い石の棘。
    m.cap(Part.Head, b.T([0, 0, 29.6]), b.H([0, 0, 32.4]), 1.4, FLESH2); b.hball([0, 0.4, 34.6], 2.9, 3.2, 3.9, (x, y, z) => (y > 1.4 && Math.abs(x) < 0.45 && z > 33 && z < 37 ? VEIN : y > 0.4 ? FACE : FLESH)); for (const s of [-1, 1]) b.hball([s * 1.25, 2.9, 35], 0.8, 0.8, 0.5, SOOT); b.hball([0, 3, 32.8], 0.7, 0.7, 0.4, SOOT);
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.5, L = 5.4 - Math.abs(a) * 1.2; m.cap(Part.Head, b.H([Math.sin(a) * 2.4, -0.8, 35.4 + Math.cos(a) * 2]), b.H([Math.sin(a) * (3 + L * 0.7), -2.6 - g.sway * 0.4, 36.4 + Math.cos(a) * L]), 0.72, i % 2 ? ROCK : RIM, true); }
    // 殻：左右に割れた黒い石。内側に、青い手の跡がいくつも残る。
    const O = b.T([0, -1, 25]);
    for (const s of [-1, 1] as const) {
      const ang = g.open * 1.05, c: V3 = [O[0] + s * (3 + g.open * 8), O[1] - 1.6 - g.open * 3.2, O[2] + g.lift + (s > 0 ? 0.8 : -0.4)], fx = norm([s * Math.cos(ang * 0.55), -Math.sin(ang * 0.55), g.open * 0.12]), up = norm(add([0, 0, 1], mul(fx, -fx[2]))), fy = cross(up, fx), RX = 8.4, RY = 9.6, RZ = 15.4;
      m.fill(s < 0 ? Part.ItemR : Part.ItemL, add(c, [-17, -17, -17]), add(c, [17, 17, 18]), (x, y, z) => {
        const d: V3 = [x - c[0], y - c[1], z - c[2]], X = dot(d, fx) + 1.5, Y = dot(d, fy), Z = dot(d, up), q = Math.hypot(X / RX, Y / RY, Z / (Z > 0 ? RZ * (s > 0 ? 0.94 : 1.08) : RZ)); if (q > 1 || q < 0.8) return 0; const a = Math.atan2(Y, Z), jag = 1 + Math.sin(a * 7 + s) * 0.9 + Math.sin(a * 13) * 0.6; if (X < jag) return 0;
        if (s > 0 && Z > 6 && Y * s > 1 && Z > 9 - Y * 0.4) return 0; if (X < jag + 1) return q > 0.9 ? RIM : PRINT; if (q < 0.88) { const U = Y, W = Z; for (const [u, w] of [[-3.4, 2], [2.6, -3.4], [-1, -8], [3, 6]] as const) { const e = U - u, h = W - w; if (Math.abs(e) < 1.1 && Math.abs(h) < 1.1) return PRINT; if (h >= 1.1 && h < 3.1 && Math.abs(((e + 1.6) % 1.1) - 0.5) < 0.3 && Math.abs(e) < 1.7) return PRINT; } return hsh(x, y, z, 3) < 0.22 ? INNER2 : INNER; }
        const cr = Math.abs(Math.sin(Y * 0.55 + Math.sin(Z * 0.5) * 1.2) * 1.4 - Z * 0.09); return cr < 0.06 ? VEIN : hsh(Math.round(x * 0.5), Math.round(y * 0.5), Math.round(z * 0.5), 7) < 0.3 ? ROCK2 : ROCK;
      });
      for (let i = 0; i < 4; i++) { const a = 1.9 + i * 0.8 + s * 0.3, q: V3 = add(c, add(mul(fx, 7.4 + (i % 2) * 1.8 + g.open), add(mul(fy, Math.sin(a) * 6), mul(up, Math.cos(a) * 14)))), d: V3 = [s * (0.8 + i * 0.3), 0.4, 1.8 - i * 0.7]; if (q[2] > 2.4) m.cap(Part.Extra, add(q, mul(d, -1)), add(q, d), 0.95 - (i % 2) * 0.3, i % 2 ? ROCK : RIM); }
    }
    // 腕：長い二本と、殻の内側を押し続ける細い四本。
    for (const s of [-1, 1] as const) {
      const part = s < 0 ? Part.ArmR : Part.ArmL, h = s < 0 ? g.handR : g.handL, el = b.arm(s, { up: 1.7, fore: 1.35, mat: FLESH, low: FLESH2, hand: FLESH, fist: 1.5, out: 2.6 }), d = norm([h[0] - el[0], h[1] - el[1], h[2] - el[2]]), sd = norm(cross(d, [0, 0.3, 1])); for (let i = -2; i <= 2; i++) { const k = add(h, add(mul(d, 2.6 - Math.abs(i) * 0.3), mul(sd, i * 0.95))); m.cap(part, h, k, 0.7, FLESH); m.cap(part, k, add(k, add(mul(d, 2), [0, 0.3, -0.3])), 0.5, SOOT, true); }
      if (!lie) for (const [z, r, q] of [[26, 9.4, 3], [22, 8.4, -1.6]] as const) { const o = b.T([s * 4, -1, z]), e: V3 = [o[0] + s * (r * 0.5 + g.more * 2), o[1] - 1.6, o[2] + q * 0.6 + 1.6], k: V3 = [o[0] + s * (r + g.open * 4 + g.more * 2 - 3), o[1] - 1 - g.open * 1.4, o[2] + q + g.lift * 0.5]; m.cap(part, o, e, 1.05, FLESH2); m.cap(part, e, k, 0.85, FLESH2); m.ell(part, k, 1.3, 1.5, 1.5, FLESH); for (let i = -1; i <= 1; i++) m.cap(part, k, add(k, [s * 0.8, i * 1.2, 2]), 0.48, FLESH, true); }
    }
  },
};
