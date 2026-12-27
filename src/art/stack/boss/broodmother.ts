// 根を食う母（首吊りの巨木の地下）。群れを捜して根の下へ入り、出られなくなった羊飼い。落ちてきた縄を綯っては身に巻き、縄は殻になり、腹には羊の鈴を抱いた卵が詰まった。
// 輪郭：低く長い虫の体に、綯った縄の殻が二枚。前には頭巾の女の上半身が残り、腰から下が虫の胸に溶けている。背から羊飼いの杖が突き出し、鈴が鳴る。打つのは、根のように節くれた大鎌の前脚。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, norm } from '../arms';
import { R, type BossArt } from './body';
import { Frame, limb } from './frame';

const ROPE = 32, ROPE2 = 33, ROPE3 = 34, CHIT = 35, CHIT2 = 36, JOINT = 37, SAC = 38, SAC2 = 39, VEIN = 40, EGG = 41, BELL = 42, WOOL = 43, WOOL2 = 44, HOOD = 45, HOOD2 = 46, SK = 47, DARK = 48, EYE = 49, NAIL = 50, CLAW = 51, CLAW2 = 52, CROOK = 53, GLOWEGG = 54;
const mats = ARM_MATS.slice();
mats[ROPE] = { r: R(0xc4a878, 0x957b54, 0x62503a, 0x3b3126) }; mats[ROPE2] = { r: R(0x9c825a, 0x735f42, 0x4b3e2d, 0x2e271e) }; mats[ROPE3] = { r: R(0x4a3c2c, 0x34291f, 0x231c16, 0x16120e) }; mats[CHIT] = { r: R(0x7a5a48, 0x553c32, 0x382823, 0x221916) }; mats[CHIT2] = { r: R(0x54403a, 0x3a2b28, 0x271d1c, 0x181212) }; mats[JOINT] = { r: R(0xa8745a, 0x7c5342, 0x52372e, 0x32221e) };
mats[SAC] = { r: R(0xd2b896, 0xa58a6c, 0x725d4a, 0x453930) }; mats[SAC2] = { r: R(0xb08a70, 0x86654f, 0x5a4438, 0x382b25) }; mats[VEIN] = { r: R(0x8c4a42, 0x663430, 0x442423, 0x2a1818) }; mats[EGG] = { r: R(0xf0e2b8, 0xc8b88c, 0x8e8060, 0x57503d) }; mats[GLOWEGG] = { r: R(0xe8c860, 0xe8c860, 0xe8c860, 0xe8c860), flat: 0xe8c860, glow: true }; mats[BELL] = { r: R(0xe4b46a, 0xa87c42, 0x6e502c, 0x43311d) };
mats[WOOL] = { r: R(0xddd4bc, 0xaea58f, 0x787061, 0x48443c) }; mats[WOOL2] = { r: R(0xa69c86, 0x7c7464, 0x544f45, 0x33302b) }; mats[HOOD] = { r: R(0x8a4c3e, 0x63352c, 0x42241f, 0x291715) }; mats[HOOD2] = { r: R(0x66382f, 0x482722, 0x301b19, 0x1e1210) }; mats[SK] = { r: R(0xc2b094, 0x928370, 0x61574c, 0x3b3630) };
mats[DARK] = { r: R(0x120d0c, 0x120d0c, 0x0d0a09, 0x080606), flat: 0x100b0a }; mats[EYE] = { r: R(0xffd070, 0xffd070, 0xffd070, 0xffd070), flat: 0xffd070, glow: true }; mats[NAIL] = { r: R(0x4a3c30, 0x342a22, 0x231c17, 0x15110e) }; mats[CLAW] = { r: R(0x9a7a58, 0x6e553e, 0x48382a, 0x2c231b) }; mats[CLAW2] = { r: R(0xe8d8b0, 0xb8a680, 0x7e7058, 0x4c4437) }; mats[CROOK] = { r: R(0xb08a58, 0x80623e, 0x54412b, 0x33281c) };

interface Pose { pitch: number; roll: number; yaw: number; by: V3; /** 前の胸の起き上がり。 */ rear: number; /** 腹の持ち上がり。 */ tail: number; /** 殻の開き。 */ open: number; clawR: V3; clawL: V3; gait: number; spread: number; jaw: number; bow: number; arms: number; flip?: boolean }
function pose(p: string, f: number): Pose {
  const b: Pose = { pitch: 0, roll: 0, yaw: 0, by: [0, 0, 0], rear: 0.1, tail: 0, open: 0.08, clawR: [-11, 27, 4], clawL: [11, 27, 4], gait: -1, spread: 1, jaw: 0.4, bow: 0.12, arms: 0 };
  const at = (l: Partial<Pose>[]): Pose => ({ ...b, ...l[f] });
  switch (p) {
    case 'attack': return at([{ rear: 0.4, clawR: [-14, 20, 24], clawL: [13, 21, 20], arms: 0.4 }, { rear: 0.72, clawR: [-17, 11, 38], clawL: [16, 13, 35], arms: 1, by: [0, -3, 0], jaw: 0.8, bow: -0.2 }, { rear: -0.1, clawR: [-4, 37, 4], clawL: [5, 36, 6], arms: 0.2, by: [0, 4, 0], jaw: 1.6, bow: 0.5, open: 0.2 }, { rear: -0.06, clawR: [3, 34, 3], clawL: [-3, 33, 5], arms: 0, by: [0, 3, 0], jaw: 1, bow: 0.44, open: 0.14 }]);
    case 'run': return { ...b, gait: f * 1.6 + 0.4, rear: -0.08, pitch: 0.05 + f * 0.03, clawR: [-13, 24, 10 + f * 3], clawL: [13, 25, 13 - f * 3], jaw: 1.3, bow: 0.5, open: 0.4, spread: 1.05, by: [0, 1, f] };
    case 'rear': return at([{ rear: 0.3, tail: 0.1, open: 0.3, clawR: [-14, 20, 12], clawL: [14, 20, 12], arms: 0.6 }, { rear: 0.66, tail: -0.2, open: 0.7, clawR: [-20, 13, 30], clawL: [20, 13, 30], arms: 1.2, jaw: 1, bow: -0.3 }, { rear: 0.96, tail: -0.3, open: 1.15, clawR: [-23, 14, 40], clawL: [23, 14, 40], arms: 1.5, jaw: 1.8, bow: -0.44, by: [0, -2, 2] }, { rear: 0.6, tail: -0.1, open: 0.8, clawR: [-20, 20, 20], clawL: [20, 20, 20], arms: 1, jaw: 1.2, bow: -0.1 }]);
    case 'guard': return { ...b, rear: -0.34, by: [0, -2, -4], open: -0.06, clawR: [-7, 22, 3], clawL: [7, 22, 3], spread: 0.72, jaw: 0, bow: 1, tail: 0.1 };
    case 'stagger': return { ...b, flip: true, roll: Math.PI - (f ? 0.2 : -0.24), by: [f ? 1 : -1, -2, 6], rear: 0.3, open: 0.3, gait: f * 2, clawR: [-16, 24, 26 - f * 5], clawL: [15, 22, 20 + f * 6], jaw: 1.5, bow: -0.3, arms: 1.2, tail: -0.1 };
    case 'down':
      if (f < 2) return {
        ...b, pitch: -0.08, roll: f ? -0.16 : 0.31, by: [1, -1, f ? -5 : -2], rear: 0.5 - 0.42 * f, open: f ? 0.52 : 1,
        clawR: [-16, 23, 10 - f * 7], clawL: [21, 19 + f * 7, 3], spread: 1.2, jaw: 1.4, arms: 0.4, tail: 0.4 + f * 0.4,
      };
      return { ...b, by: [0, 0, -6], roll: 0.16, rear: -0.3, open: 0.6, clawR: [-19, 24, 2], clawL: [15, 30, 2], spread: 1.4, jaw: 1, bow: 1.1, arms: -0.6, tail: 0.1 };
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a); return { ...b, gait: f, roll: s * 0.05, rear: 0.12 + Math.cos(a * 2) * 0.04, tail: s * 0.05, by: [s * 0.7, 0, Math.abs(Math.cos(a)) * 0.7], clawR: [-11, 26 + s * 4, 3 + Math.max(0, Math.cos(a)) * 5], clawL: [11, 26 - s * 4, 3 + Math.max(0, -Math.cos(a)) * 5], bow: 0.12 + s * 0.06 }; }
  }
}

export const BROODMOTHER: BossArt = {
  r: 1.8, half: 45, height: 58, span: { attack: 46, guard: 46 }, mats, n: { walk: 4, attack: 4, run: 2, rear: 4, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const g = pose(p, f), F = new Frame(m, [0, 0, 13], g.pitch, g.roll, g.yaw, g.by), dead = p === 'down' && f === 2, flip = !!g.flip;
    // 腹：卵の透ける、皺の寄った袋。節ごとにくびれ、羊の鈴が中で鳴る。
    const A = F.sub([0, -6, 14], g.tail);
    A.fill(Part.Body, [-13.5, -37, 2], [13.5, -2, 27], (x, y, z) => {
      const q = (-3 - y) / 33; if (q < 0 || q > 1) return 0; const w = 12.6 * Math.sin(Math.min(1, q * 0.86 + 0.16) * 2.86) ** 0.7, seg = 1 - 0.09 * Math.abs(Math.sin(q * 15.7)) ** 6 - (Math.sin(q * 15.7) ** 2 < 0.05 ? 0.07 : 0), rz = w * 0.84 * seg, cz = 13.4 - q * 2, e = Math.hypot(x / (w * seg), (z - cz) / rz); if (!(e <= 1)) return 0;
      const h = Math.hypot(((y + 60) % 5.6) - 2.8, ((Math.atan2(z - cz, x) * 9 + Math.floor((y + 60) / 5.6) * 2.4 + 60) % 5.4) - 2.7), id = hsh(Math.floor((y + 60) / 5.6), Math.floor((Math.atan2(z - cz, x) * 9 + Math.floor((y + 60) / 5.6) * 2.4 + 60) / 5.4), 1); if (h < 2.1 && id < 0.62) return h < 0.9 ? (id < 0.24 ? GLOWEGG : id < 0.4 ? BELL : EGG) : EGG;
      return Math.sin(x * 0.9 + y * 0.6 + Math.sin(z) * 1.4) > 0.86 ? VEIN : z < cz - rz * 0.4 ? SAC2 : Math.sin(q * 15.7) ** 2 < 0.08 ? SAC2 : SAC; });
    A.cap(Part.Body, [0, -34, 11], [0, -39, 8], 2, SAC2); A.cap(Part.Body, [0, -39, 8], [0, -42, 5], 1.1, CHIT);
    // 殻：縄を綯った二枚の覆い。端はほつれ、絡んだ羊毛と骨が覗く。
    for (const s of [-1, 1]) { const C = F.sub([s * 2, 1, 20], -Math.max(0, g.open) * 0.34, -s * g.open * 0.85, s * g.open * 0.3); C.fill(Part.Extra, [s < 0 ? -15 : -0.2, -31, 8], [s < 0 ? 0.2 : 15, 6, 32], (x, y, z) => {
      const q = (5 - y) / 34; if (q < 0 || q > 1) return 0; const w = 14.4 * Math.sin(Math.min(1, q * 0.74 + 0.24) * 2.8) ** 0.62, rz = w * 0.98, cz = 14.4, e = Math.hypot(x / w, (z - cz) / rz); if (!(e <= 1) || e < 0.84) return 0; const an = Math.atan2(z - cz, Math.abs(x)); if (an < -0.12 + Math.sin(q * 23) * 0.05 + hsh(Math.round(y), s, 1) * 0.14) return 0;
      const u = an * 10.5 + q * 3.4, st = Math.floor(u / 2.3), k = u / 2.3 - st; if (Math.abs(x) < 0.55) return ROPE3; if (k < 0.17) return ROPE3; const tw = (y * 0.72 + k * 2.1 + st * 1.3 + 90) % 2; if (tw < 0.42) return ROPE2; return hsh(st, Math.round(y / 9), 4) < 0.12 ? WOOL2 : st % 4 === 1 ? ROPE2 : ROPE; });
      for (let i = 0; i < 6; i++) { const y = -2 - i * 4.6, a = C.P([s * (13.4 - Math.abs(i - 2) * 0.7), y, 13.6]); m.cap(Part.Extra, a, [a[0] + s * 1.4, a[1] - 0.6, Math.max(0.8, a[2] + (flip ? 3 : -3.4 - hsh(i, s, 2) * 4))], 0.5, i % 2 ? ROPE : ROPE2, true); if (i === 1 || i === 4) { const c: V3 = [a[0] + s * 1.6, a[1] - 0.6, Math.max(2, a[2] + (flip ? 4 : -5))]; m.ell(Part.Extra, c, 1.7, 1.7, 1.9, BELL); m.ell(Part.Extra, [c[0], c[1], c[2] - 1.7], 0.7, 0.7, 0.5, DARK); } } }
    // 背に刺さったままの羊飼いの杖と、先の鈴。
    { const a: V3 = [2.6, -8, 24], b: V3 = [5.6, -13, 43]; F.cap(Part.Extra, a, b, 0.95, CROOK); let c = b; for (let i = 1; i <= 9; i++) { const w = (i / 9) * 3.7, e: V3 = [5.6 + 5 - Math.cos(w) * 5, -13 + i * 0.3, 43 + Math.sin(w) * 5.4]; F.cap(Part.Extra, c, e, 0.95 - i * 0.02, CROOK); c = e; } const h = F.P(c), k: V3 = add(h, [0, 0, flip ? 2 : -3.4]); m.cap(Part.Extra, h, k, 0.4, ROPE, true); m.ell(Part.Extra, add(k, [0, 0, -1.4]), 2.1, 2.1, 2.3, BELL); m.ell(Part.Extra, add(k, [0, 0, -3.4]), 0.8, 0.8, 0.6, DARK); for (let i = 0; i < 4; i++) F.ell(Part.Extra, lerp3(a, b, 0.42 + i * 0.05), 1.5, 1.5, 0.7, ROPE); }
    // 胸：黒い甲と、首まわりの羊毛。
    const T = F.sub([0, 2, 14], -g.rear);
    T.ell(Part.Body, [0, 7, 14.6], 9, 9.6, 8, (x, y, z) => (z > 19 && Math.abs(x) < 6 ? (Math.sin(y * 1.7) > 0.4 ? CHIT2 : CHIT) : Math.sin(y * 1.2 + x * 0.3) > 0.7 ? JOINT : z < 10 ? CHIT2 : CHIT)); T.ell(Part.Body, [0, 14, 16], 7, 6, 6.4, (x, y, z) => (Math.sin(x * 1.3) * Math.sin(y * 1.5) * Math.sin(z * 1.4) > 0.12 ? WOOL2 : WOOL));
    for (let i = 0; i < 22; i++) { const a = i * 2.4, q = i / 22, c: V3 = [Math.cos(a) * 6.8, 13.4 + Math.sin(a) * 4, 13 + q * 9]; T.ell(Part.Body, c, 2, 1.9, 1.8, i % 3 ? WOOL : WOOL2); }
    // 六本の脚：節の上が体より高く張る。
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, j = i >> 1, y0 = 8 - j * 7.6, ph = ((g.gait < 0 ? 0 : g.gait) / 4) * 6.2832 + (j % 2 ? 3.14 : 0) + (s > 0 ? 3.14 : 0), sw = g.gait < 0 ? 0 : Math.sin(ph) * 4, up = g.gait < 0 ? 0 : Math.max(0, Math.cos(ph)) * 3.4, part = s < 0 ? Part.LegR : Part.LegL, a: V3 = [s * 6.6, y0, 12], k: V3 = [s * (16 + j * 1.4) * (0.5 + g.spread * 0.5), y0 + (1 - j) * 3.4 + sw * 0.4, dead ? 13 : 23 - j * 1.6 + up * 0.5], h: V3 = [s * (21.6 + (j === 1 ? 2.6 : 0)) * g.spread, y0 + (1 - j) * 8.4 + sw, 0];
      const A2 = F.P(a), K = F.P(k), H: V3 = flip ? F.P([h[0] * 0.66, h[1], -12 + up * 2 + hsh(i, f, 1) * 3]) : [h[0] + g.by[0], h[1] + g.by[1], 0.8 + up], mid = lerp3(K, H, 0.52), out: V3 = [mid[0] + s * 1.6, mid[1], mid[2]]; m.cap(part, A2, K, 2, CHIT); m.ell(part, K, 2.4, 2.4, 2.3, JOINT); m.cap(part, K, out, 1.6, CHIT2); m.ell(part, out, 1.7, 1.7, 1.7, JOINT); m.cap(part, out, H, 1, CHIT); for (let q = 0; q < 3; q++) { const c = lerp3(K, out, 0.25 + q * 0.3); m.cap(part, c, [c[0] + s * 1.6, c[1] + 0.6, c[2] + (flip ? -1.4 : 1.4)], 0.45, CLAW2, true); } if (j === 1) for (let q = 0; q < 4; q++) m.ell(part, lerp3(A2, K, 0.35 + q * 0.09), 2.3, 2.3, 0.9, q % 2 ? ROPE : ROPE2); }
    // 女の上半身：頭巾と、羊毛の肩掛け。虫の顎は、帯のあった腹から生える。
    const W = T.sub([0, 14, 20], g.bow - g.rear * 0.4);
    W.fill(Part.Body, [-7, 9, 17], [7, 19, 32], (x, y, z) => { const q = (z - 17) / 14, w = 4.6 + Math.sin(q * 3) * 1 + (q > 0.8 ? -(q - 0.8) * 14 : 0), d = 3.6 - (q > 0.8 ? (q - 0.8) * 8 : 0); if (w < 0.6 || d < 0.6) return 0; const e = (x / w) ** 2 + ((y - 14) / d) ** 2; if (e > 1) return 0; return z < 22 && Math.sin(x * 2 + z) > 0.3 ? VEIN : Math.abs(z - 25) < 0.7 ? ROPE : Math.sin(x * 2.2) > 0.5 ? S.CLOTH : WOOL2; });
    W.fill(Part.Body, [-8.4, 8, 24], [8.4, 19.6, 33.4], (x, y, z) => { const k = (33 - z) / 8, w = 3 + k * 5.4, d = 2.8 + k * 3.2, e = (x / w) ** 2 + ((y - 13.6) / d) ** 2; if (k < 0 || e > 1 || e < 0.5) return 0; const an = Math.atan2(y - 13.6, x), low = 0.7 + hsh(Math.round(an * 5), 2, 2) * 0.3; if (y > 16 && Math.abs(x) < 1.6) return 0; return k > low ? 0 : Math.sin(an * 11) > 0.4 ? HOOD : HOOD2; });
    const H = W.sub([0, 14, 32], g.bow * 0.3), hz = 36.4; H.cap(Part.Body, [0, 14, 30.6], [0, 14.4, 34], 1.4, SK); H.face(Part.Head, [0, 15, hz], 1.12, { skin: SK, dark: DARK, eye: dead ? 0 : EYE, gape: g.jaw * 0.7 });
    H.fill(Part.Head, [-5, 7, hz - 5.4], [5, 18.6, hz + 6], (x, y, z) => { const e = Math.hypot(x / 4.3, (y - 13.8) / 4.6, (z - hz - 0.3) / 5); if (e > 1 || e < 0.72) return 0; if (y > 15.6 && Math.abs(x) < 3.1 && z < hz + 3.2) return 0; return y > 15 && (Math.abs(x) > 2.8 || z > hz + 2.8) ? HOOD2 : Math.sin(z * 1.2 + y) > 0.75 ? HOOD2 : HOOD; }); H.cap(Part.Head, [0, 10.4, hz + 3], [0, 6.6, hz + 0.4], 1.5, HOOD);
    // 額から生えた触角は、ほどけた縄。
    for (const s of [-1, 1]) { let c = H.P([s * 1.6, 17, hz + 4]); for (let i = 0; i < 7; i++) { const q = i / 7, e = H.P([s * (2.4 + q * 9), 18 + q * 11, hz + 5 + Math.sin(q * 3) * 5 - q * 3 + Math.sin(f * 1.6 + i) * 0.4]); m.cap(Part.Extra, c, e, 0.75 - q * 0.4, i % 2 ? ROPE : ROPE2, true); c = e; } }
    // 痩せた両の手は、最後の卵を抱いている。打つ時は空へ掲げる。
    for (const s of [-1, 1]) { const a = W.P([s * 5, 14, 29.4]), up = Math.max(0, g.arms), h = up > 0.3 ? W.P([s * (7 + up * 4), 18 + up, 28 + up * 9]) : W.P([s * 2.6, 20.6, dead ? 20 : 24.6]), k = add(lerp3(a, h, 0.5), [s * 2.4, 0, -1.4]); limb(m, s < 0 ? Part.ArmR : Part.ArmL, a, k, h, 1.15, SK, NAIL, W.D(up > 0.3 ? [s * 0.2, 0.3, 0.9] : [-s, 0.4, 0]), 0.9); m.cap(s < 0 ? Part.ArmR : Part.ArmL, a, lerp3(a, k, 0.8), 1.7, HOOD2); }
    W.ell(Part.Extra, [0, 20.4, 24.4], 2.4, 2.2, 3, (x, _y, z) => (Math.abs(z - 24.4 - x * 0.3) < 0.5 ? ROPE2 : EGG)); if (!dead) W.ell(Part.Extra, [0, 21.6, 24.8], 1.1, 1.4, 1.4, GLOWEGG);
    // 顎：根のように分かれた二本の牙。
    for (const s of [-1, 1]) { const a = T.P([s * 3.6, 17, 13]), b = T.P([s * (6.6 + g.jaw * 3.4), 23.4, 11.4]), c = T.P([s * (1.6 + g.jaw * 2.6), 28.6, 9.6]); m.cap(Part.Head, a, b, 1.7, CHIT); m.cap(Part.Head, b, c, 1.1, CLAW2); m.ell(Part.Head, b, 1.8, 1.8, 1.7, JOINT); m.cap(Part.Head, lerp3(b, c, 0.4), T.P([s * (0.6 + g.jaw * 2), 25, 10.4]), 0.7, CLAW2, true); } T.ell(Part.Head, [0, 18.4, 12.6], 3, 2.2, 2.6, DARK);
    // 前脚：根の節から伸びた大鎌。刃の内側に、齧った根の白い筋。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.ItemR : Part.ItemL, a = T.P([s * 6.4, 12, 15.6]), w0 = s < 0 ? g.clawR : g.clawL, h: V3 = flip ? w0 : add(w0, [0, 0, g.by[2] > 0 ? g.by[2] : 0]), k = add(lerp3(a, h, 0.36), [s * 6.4, 0, flip ? 3 : 9]), armPart = s < 0 ? Part.ArmR : Part.ArmL; m.cap(armPart, a, k, 2.5, CHIT); m.ell(armPart, k, 3, 3, 2.9, JOINT); for (let i = 0; i < 4; i++) m.ell(armPart, lerp3(a, k, 0.36 + i * 0.09), 2.9, 2.9, 1, i % 2 ? ROPE : ROPE2);
      const d = norm(add(h, [-k[0], -k[1], -k[2]])), mid = add(lerp3(k, h, 0.5), [s * 1.8, -d[1], 2.4]), n = 14; let o = k; for (let i = 1; i <= n; i++) { const q = i / n, e = lerp3(lerp3(k, mid, q), lerp3(mid, h, q), q); m.cap(part, o, e, 2.1 - q * 1.5, CLAW); m.cap(part, add(o, [-s * 0.9, 0, -1.1 + q]), add(e, [-s * 0.9, 0, -1.1 + q]), 1 - q * 0.45, S.EDGE); if (i % 3 === 0 && i < 12) m.cap(part, e, add(e, [s * 1.4, -0.8, 1.6]), 0.55, CLAW2, true); o = e; } }
  },
};
