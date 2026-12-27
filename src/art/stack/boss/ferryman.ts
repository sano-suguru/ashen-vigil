// 渡し守（沈んだ宿場の地下）。水が来た夜、宿の客を舟で運び続けた者。渡し賃を舌の下に入れて死者を送る習わしを守り、自分の分だけを払っていない。同じ岸へ、何度でも着く。
// 輪郭：黒い水ごと滑る長い舟。艫に立つ長身と広いつばの帽子、斜めに立つ竿、反り返った舳先の灯。舟べりには、乗れなかった者の手。顎は外れ、銅貨がこぼれる。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, Arm, S, mul, norm } from '../arms';
import { R, type BossArt } from './body';
import { Frame, limb } from './frame';

const HULL = 32, HULL2 = 33, SEAM = 34, RIB = 35, COAT = 36, COAT2 = 37, HAT = 38, HAT2 = 39, BONE = 40, DARK = 41, EYE = 42, COIN = 43, COIN2 = 44, WATER = 45, WATER2 = 46, FOAM = 47, SK = 48, SK2 = 49, NAIL = 50, LAMP = 51, CORE = 52, SHROUD = 53, TONGUE = 54;
const mats = ARM_MATS.slice();
mats[HULL] = { r: R(0x8b7358, 0x65523f, 0x43372c, 0x2a231d) }; mats[HULL2] = { r: R(0x6c6450, 0x4d483a, 0x343128, 0x211f1a) }; mats[SEAM] = { r: R(0x322b24, 0x241f1a, 0x191613, 0x100e0c) }; mats[RIB] = { r: R(0x9c8260, 0x725e45, 0x4b3e2f, 0x2e271f) };
mats[COAT] = { r: R(0x5f6b62, 0x434d48, 0x2d3532, 0x1c2120) }; mats[COAT2] = { r: R(0x434c49, 0x303735, 0x212625, 0x151818) }; mats[HAT] = { r: R(0x5a4650, 0x3f313a, 0x2a2128, 0x1a1519) }; mats[HAT2] = { r: R(0x7e6670, 0x5a4852, 0x3b3037, 0x251e23) };
mats[BONE] = { r: R(0xd9cfae, 0xada383, 0x756e5a, 0x47433a) }; mats[DARK] = { r: R(0x100d0c, 0x100d0c, 0x0c0a09, 0x080706), flat: 0x0e0b0a }; mats[EYE] = { r: R(0xffb45a, 0xffb45a, 0xffb45a, 0xffb45a), flat: 0xffb45a, glow: true }; mats[COIN] = { r: R(0xf0a466, 0xb97040, 0x7a4829, 0x4b2d1b) }; mats[COIN2] = { r: R(0x86b098, 0x5e8472, 0x3f594e, 0x283833) };
mats[WATER] = { r: R(0x3f5d58, 0x2a4343, 0x1c2f31, 0x122022) }; mats[WATER2] = { r: R(0x2c4644, 0x1e3234, 0x152427, 0x0d181a) }; mats[FOAM] = { r: R(0xb8ccc0, 0x86a098, 0x5a7070, 0x384a4b) }; mats[SK] = { r: R(0xa9b09a, 0x7d8574, 0x545b51, 0x343934) }; mats[SK2] = { r: R(0x9a9486, 0x706c62, 0x4a4742, 0x2e2c29) }; mats[NAIL] = { r: R(0x4c4a40, 0x36342d, 0x24231f, 0x161513) };
mats[LAMP] = { r: R(0xffc266, 0xffc266, 0xffc266, 0xffc266), flat: 0xffc266, glow: true }; mats[CORE] = { r: R(0xfff2c4, 0xfff2c4, 0xfff2c4, 0xfff2c4), flat: 0xfff2c4, glow: true }; mats[SHROUD] = { r: R(0xc6bfa6, 0x979079, 0x666151, 0x3f3c33) }; mats[TONGUE] = { r: R(0xb0524c, 0x803836, 0x542625, 0x341818) };

interface Pose { pitch: number; roll: number; yaw: number; by: V3; lean: number; tilt: number; turn: number; handR: V3; handL: V3; dir: V3; edge: V3; nod: number; jaw: number; bow: number; rock: number }
function pose(p: string, f: number): Pose {
  const b: Pose = { pitch: 0, roll: 0, yaw: 0, by: [0, 0, 0], lean: 0.12, tilt: 0, turn: 0, handR: [-8, -4, 32], handL: [-6.6, -2, 23], dir: [-0.24, 0.06, -0.97], edge: [1, 0, 0], nod: -0.16, jaw: 0.4, bow: 0.4, rock: 0 };
  const at = (l: Partial<Pose>[]): Pose => ({ ...b, ...l[f] });
  switch (p) {
    case 'attack': return at([{ turn: -0.3, handR: [-9, -13, 28], handL: [-5, -2, 27], dir: [0.2, 0.97, -0.1] }, { turn: -0.6, lean: -0.16, handR: [-10, -20, 30], handL: [-6, -7, 28], dir: [0.24, 0.96, -0.12], pitch: -0.07 }, { turn: 0.2, lean: 0.5, nod: -0.4, handR: [-4, 3, 24], handL: [-1, 12, 22], dir: [0.06, 0.98, -0.17], pitch: 0.08, by: [0, 2, 0], jaw: 0.9, bow: 1 }, { turn: 0.16, lean: 0.42, nod: -0.36, handR: [-4, 1, 23], handL: [-2, 10, 21], dir: [0.08, 0.98, -0.18], pitch: 0.06, by: [0, 2, 0], jaw: 0.7, bow: 0.8 }]);
    case 'sweep': return at([{ turn: -0.5, handR: [-10, -7, 28], handL: [-3, -3, 28], dir: [-0.9, -0.3, 0.24] }, { turn: -0.95, lean: 0, handR: [-8, -13, 31], handL: [-2, -7, 29], dir: [-0.8, -0.56, 0.2], roll: 0.08 }, { turn: 0.2, lean: 0.34, nod: -0.34, handR: [-3, 1, 25], handL: [2, 3, 24], dir: [0.1, 0.98, -0.12], edge: [0, 0, 1], by: [0, 1, 0], jaw: 0.9, roll: -0.04 }, { turn: 0.9, lean: 0.24, handR: [3, -2, 25], handL: [8, -3, 24], dir: [0.9, 0.36, -0.1], edge: [0, 0, 1], roll: -0.12, jaw: 0.7 }]);
    case 'heave': return at([{ lean: -0.04, nod: 0.3, handL: [2, 1, 33], jaw: 0.5 }, { lean: -0.3, nod: -0.5, handL: [6, -6, 40], jaw: 0.3, pitch: -0.05 }, { lean: 0.46, nod: -0.4, handL: [9, 9, 25], jaw: 1.9, pitch: 0.06, bow: 0.8 }, { lean: 0.36, nod: -0.3, handL: [9, 7, 22], jaw: 1.4, pitch: 0.04 }]);
    case 'run': return { ...b, pitch: -0.1 - f * 0.03, lean: 0.52, nod: -0.5, handR: [-8, -14, 26], handL: [-6, -5, 25], dir: [-0.16, -0.86, -0.46], by: [0, 0, 1 + f * 0.6], bow: 1.7 + f * 0.4, rock: f * 2, jaw: 0.8, roll: f ? 0.04 : -0.04 };
    case 'guard': return { ...b, lean: 0.34, nod: 0.36, handR: [-8, 0, 24], handL: [8, 0, 27], dir: [0.98, 0.04, 0.18], edge: [0, 0, 1], jaw: 0.1, by: [0, 0, -1] };
    case 'stagger': return { ...b, roll: f ? 0.36 : 0.22, pitch: -0.06, lean: -0.24, tilt: f ? -0.6 : -0.4, nod: -0.3, handR: [-14, -6, 27 - f * 3], handL: [9, -4, 33], dir: [-0.7, 0.5, -0.5], jaw: 1.4, by: [0, -1, -1], bow: 0.1 };
    case 'down':
      if (f < 2) return {
        ...b, roll: 0.52, pitch: f ? -0.03 : -0.15, lean: 0.19 + f * 0.33, tilt: f ? 0.49 : -0.28, nod: 0.32,
        handR: [-21, 0, 19 - f * 8], handL: [3 - f * 7, 8, 24 - f * 10], dir: [-0.58, 0.78, -0.33],
        jaw: 1.31, by: [0, -1, -3], bow: 0.28 - f * 0.36,
      };
      return { ...b, roll: 0.5, pitch: 0.1, lean: 0.9, tilt: 0.7, nod: 0.5, handR: [-17, 6, 6], handL: [-8, 12, 7], dir: [-0.3, 0.95, -0.05], jaw: 1.2, by: [0, 0, -5], bow: -0.4 };
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a), c = Math.cos(a); return { ...b, roll: s * 0.05, pitch: c * 0.03, lean: 0.14 + s * 0.12, turn: s * 0.12, handR: [-8.6, -4 - s * 3, 33 + c * 1.6], handL: [-7.4, -2 - s * 2.4, 24 + c * 1.6], dir: [-0.22, 0.1 - s * 0.22, -0.96], by: [0, 0, 0.4 + c * 0.5], bow: 0.6 + s * 0.3, rock: f }; }
  }
}

export const FERRYMAN: BossArt = {
  r: 1.8, half: 45, height: 60, span: { run: 49 }, mats, n: { walk: 4, attack: 4, sweep: 4, heave: 4, run: 2, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const g = pose(p, f), F = new Frame(m, [0, 0, 5], g.pitch, g.roll, g.yaw, g.by), dead = p === 'down' && f === 2, t = g.rock * 1.57;
    // 舟の下に付いて来る黒い水。舳先で割れて盛り上がる。
    m.fill(Part.Extra, [-22, -36, 0], [22, 38, 9], (x, y, z) => {
      const an = Math.atan2(y / 34, x / 17), e = Math.hypot(x / 17, y / 34) + Math.sin(an * 7 + t) * 0.05 + Math.sin(an * 3 - t) * 0.06, front = Math.max(0, y - 8) / 26, crest = Math.max(0, g.bow) * 5 * front * Math.exp(-(((Math.abs(x) - 3 - (30 - y) * 0.34) / 2) ** 2)), wave = 0.8 + Math.sin(x * 0.5 + t) * 0.35 + Math.sin(y * 0.4 - t * 2) * 0.4 + crest;
      if (e > 1 || z > wave) return 0; if (e > 0.93 - 0.05 * Math.sin(an * 11)) return FOAM; if (crest > 1.6 && z > wave - 1.3) return FOAM; return Math.sin(y * 0.7 + Math.sin(x * 0.4) * 2 - t) > 0.72 ? FOAM : Math.sin(y * 0.33 + x * 0.21) > 0.1 ? WATER : WATER2; });
    // 舟：板を重ねた細長い腹。片側の板は抜け、肋が見える。
    const wide = (y: number): number => 9.6 * Math.max(0, 1 - Math.abs((y + 1) / 29) ** 2.4) ** 0.62, keel = (y: number): number => 1.2 + Math.abs((y + 1) / 29) ** 3 * (y > 0 ? 12 : 6), rim = (y: number): number => 10 + Math.abs((y + 1) / 29) ** 2.6 * (y > 0 ? 13 : 3);
    F.fill(Part.Body, [-10.4, -30, 0], [10.4, 28.4, 24], (x, y, z) => {
      const w = wide(y), z0 = keel(y), z1 = rim(y), q = (z - z0) / Math.max(1, z1 - z0); if (w < 0.7 || q < 0 || q > 1) return 0; const s = w * (0.5 + 0.5 * Math.sqrt(q)), u = Math.abs(x) / s; if (u > 1) return 0;
      const wall = Math.abs(x) > s - 1.25, floor = z < z0 + 1.6; if (!wall && !floor) return z < 5.4 && Math.abs(x) < s - 1 ? (Math.abs(((y + 60) % 3.4) - 1.7) < 0.35 ? SEAM : HULL2) : 0;
      if (wall && x < 0 && y > -17 && y < -5 && q > 0.42 && q < 0.82 && hsh(Math.round(y * 0.5), 1, Math.round(q * 6)) < 0.7) return 0;
      if (q > 0.9) return RIB; const pl = (q * 4.2) % 1; return pl < 0.17 ? SEAM : z < 3.4 + Math.sin(y * 0.8) * 0.7 ? HULL2 : hsh(Math.round(y / 3), Math.floor(q * 4.2), 7) < 0.25 ? HULL2 : HULL; });
    for (const y of [-17, -9, 0, 9, 17]) for (const s of [-1, 1]) { const w = wide(y); F.cap(Part.Body, [s * w * 0.4, y, 3.4], [s * (w - 1.6), y, rim(y) - 0.4], 0.7, RIB); }
    for (const y of [12, -20]) { const w = wide(y) - 0.6; F.fill(Part.Body, [-w, y - 1.8, 8.4], [w, y + 1.8, 9.8], () => RIB); }
    // 舳先：鳥の首のように反り、口に灯を下げる。艫は低く折れている。
    { const ps: V3[] = [[0, 25, 12], [0, 28.5, 20], [0, 29.6, 27], [0, 28.6, 32], [0, 31, 35.4], [0, 34.6, 34.4]]; for (let i = 0; i + 1 < ps.length; i++) F.cap(Part.Body, ps[i], ps[i + 1], 1.9 - i * 0.2, i % 2 ? HULL : RIB); F.cap(Part.Body, [0, -28, 12], [0, -30.4, 16], 1.4, RIB); F.ell(Part.Body, [0, 31, 35.6], 1.9, 2.2, 1.7, RIB);
      const h = F.P([0, 34.6, 34]), sw = p === 'walk' ? Math.sin(t) * 1 : p === 'run' ? -2.4 : 0, c: V3 = [h[0] + sw * 0.4, h[1] + (p === 'run' ? -2 : 0), h[2] - 7]; m.cap(Part.Extra, h, add(c, [0, 0, 3.4]), 0.45, S.DARK, true); m.ell(Part.Extra, add(c, [0, 0, 3]), 2.2, 2.2, 1.3, S.DARK); m.ell(Part.Extra, add(c, [0, 0, -3]), 2.1, 2.1, 0.9, S.DARK); m.box(Part.Extra, c[0] - 1.8, c[1] - 1.8, c[2] - 2.6, c[0] + 1.8, c[1] + 1.8, c[2] + 2.4, (x, y) => (Math.abs(x - c[0]) > 1.2 && Math.abs(y - c[1]) > 1.2 ? S.DARK : dead ? DARK : Math.hypot(x - c[0], y - c[1]) < 1.9 ? CORE : LAMP)); }
    // 荷：渡し賃の山と、敷布にくるまれて座る客。
    F.fill(Part.Extra, [-6, -4, 4], [6, 8, 9.6], (x, y, z) => { const e = (x / 5.6) ** 2 + ((y - 2) / 5.6) ** 2 + ((z - 4) / 4.6) ** 2 + (hsh(Math.round(x), Math.round(y), Math.round(z * 1.4)) - 0.5) * 0.3; return e > 1 ? 0 : hsh(Math.round(x * 0.9), Math.round(y * 0.9), Math.round(z * 1.6), 3) < 0.26 ? COIN2 : COIN; });
    for (const [x, y, s] of [[-2.6, 16, 1], [3, 12.6, 1.14]] as const) { F.ell(Part.Extra, [x, y, 11.4], 3 * s, 2.9 * s, 5 * s, (a, _b, z) => (Math.sin(z * 1.9 + a * 0.6) > 0.66 ? S.CORD : SHROUD)); F.ell(Part.Extra, [x, y + 0.6, 17.4 + s], 2.1 * s, 2.2 * s, 2.5 * s, (_a, _b, z) => (Math.sin(z * 2.4) > 0.8 ? S.CORD : SHROUD)); F.ell(Part.Extra, [x, y + 2.7 * s, 16.9 + s], 0.7, 0.5, 0.7, COIN); }
    // 舟べりを掴む手。
    for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1, y = -14 + i * 5.2, w = wide(y), h = F.P([s * (w - 0.2), y, rim(y) + 0.5]), k: V3 = [h[0] + s * 4, h[1] - 1, h[2] - 1.6 + (i % 3)], a: V3 = [h[0] + s * 5.4, h[1] - 3, 0.6]; limb(m, Part.LegL, a, k, h, 1.3, i % 3 ? SK : SK2, NAIL, [-s, 0.15, -0.5], 1.1); if (i === 2 || i === 5) { const q = new Frame(m, [a[0] + s * 2.2, a[1] + 4, 3.4], -0.5, 0, s * -0.5); q.face(Part.LegL, [q.o[0], q.o[1], q.o[2]], 1.05, { skin: SK, dark: DARK, eye: dead ? 0 : FOAM, hair: SK2, gape: 0.5 }); } }
    // 渡し守：濡れた長い外套。裾は舟底まで落ち、背は水草で緑に。
    const o: V3 = [0, -10, 13], B = F.sub(o, g.lean, g.tilt * 0.7, g.turn);
    F.fill(Part.Body, [-7, -18, 4], [7, -3, 15], (x, y, z) => { const an = Math.atan2(y + 10, x), q = (15 - z) / 11, w = 5 + q * 1.8 + Math.sin(an * 7) * 0.5; return Math.hypot(x, (y + 10) * 1.1) > w ? 0 : Math.sin(an * 7) < -0.4 ? COAT2 : COAT; });
    B.fill(Part.Body, [-9, -16.4, 11], [9, -4, 37], (x, y, z) => { const q = (z - 11) / 24, an = Math.atan2(y + 10, x), w = (q < 0.86 ? 5 + q * 3.2 : 7.8 - (q - 0.86) * 28) + Math.sin(an * 7 + z * 0.1) * 0.35, d = (q < 0.86 ? 4.4 + q * 1 : 5.2 - (q - 0.86) * 20); if (w < 1 || d < 1) return 0; const e = Math.abs(x / w) ** 2.4 + Math.abs((y + 10) / d) ** 2.4; if (e > 1) return 0; if (y > -8 && Math.abs(x) < 0.7) return DARK; return Math.abs(z - 20) < 0.9 ? S.CORD : Math.sin(an * 7 + z * 0.1) < -0.4 ? COAT2 : COAT; });
    // 肩掛け：藻と、紐に通した銅貨の帯。
    B.fill(Part.Body, [-10.4, -17, 25], [10.4, -3, 36.6], (x, y, z) => { const k = (36 - z) / 10, w = 4 + k * 6.6, d = 3.4 + k * 3.4, e = Math.abs(x / w) ** 2.2 + Math.abs((y + 10) / d) ** 2.2, an = Math.atan2(y + 10, x); if (k < 0 || e > 1 || e < 0.5) return 0; const low = 0.72 + Math.sin(an * 6) * 0.1 + hsh(Math.round(an * 5), 1, 1) * 0.16; return k > low ? 0 : k > low - 0.1 ? S.GREEN : Math.sin(an * 12) > 0.5 ? COAT : COAT2; });
    for (let i = 0; i <= 13; i++) { const q = i / 13, x = -7 + q * 13; B.ell(Part.Extra, [x, -4.7 - Math.abs(q - 0.5) * 3.4, 32 - q * 12], 1.15, 0.6, 1.25, i % 4 === 1 ? COIN2 : COIN); }
    // 頭：広いつばの帽子の下の骨。外れた顎と、銅貨を載せた舌。
    const H = B.sub([0, -10, 34], g.nod, g.tilt * 0.4, -g.turn * 0.7), hz = 39.4;
    H.cap(Part.Body, [0, -10, 33], [0, -9.6, 37], 1.6, BONE); H.ell(Part.Head, [0, -9.2, hz], 3.2, 3.6, 3.7, BONE); for (const s of [-1, 1]) { H.ell(Part.Head, [s * 1.4, -6.2, hz + 0.3], 1, 1.1, 1, DARK); if (!dead) m.feature(H.P([s * 1.4, -5.2, hz + 0.3]), H.D([0, 1, 0]), EYE, false); H.cap(Part.Head, [s * 2.6, -8.6, hz - 1.6], [s * 1.8, -6.4, hz - 3.6 - g.jaw * 1.5], 0.65, BONE); } H.ell(Part.Head, [0, -5.8, hz - 1.1], 0.5, 0.6, 0.6, DARK);
    H.ell(Part.Head, [0, -7.2, hz - 3 - g.jaw * 0.6], 1.8, 1.8, 0.9 + g.jaw * 0.8, DARK); H.cap(Part.Head, [-1.7, -6.3, hz - 4 - g.jaw * 1.5], [1.7, -6.3, hz - 4 - g.jaw * 1.5], 0.85, BONE); H.cap(Part.Head, [0, -7.4, hz - 3.4 - g.jaw], [0, -5, hz - 3.2 - g.jaw * 1.5], 0.8, TONGUE); H.ell(Part.Head, [0, -4.6, hz - 2.6 - g.jaw * 1.5], 0.9, 0.8, 0.5, COIN);
    for (let i = 0; i < (g.jaw > 1 ? 16 : 5); i++) { const q = i / 16, far = p === 'heave' && g.jaw > 1 ? 16 : 1.5; const c = H.P([(hsh(i, 1, 2) - 0.5) * (2 + q * far * 0.8), -4.4 + q * far, hz - 5 - g.jaw - q * (8 + q * 9)]); if (c[2] > 1) m.ell(Part.Extra, c, 0.8, 0.8, 0.6, i % 4 ? COIN : COIN2); }
    H.fill(Part.Head, [-9.6, -20, hz + 0.6], [9.6, 1, hz + 9], (x, y, z) => { const u = Math.hypot(x, (y + 9.4) * 0.98), an = Math.atan2(y + 9.4, x), fr = Math.max(0, Math.sin(an)) ** 1.5, max = 8.4 - fr * 2.6 + Math.sin(an * 5) * 0.4, br = hz + 3.4 - u * u * 0.022 + Math.sin(an * 3 + 1) * 0.5 * (u / 9) + (u > 3.6 ? fr * (u - 3.6) * 2.4 : 0); if (u < max && Math.abs(z - br) < 0.7 + fr * 1.1 * (u > 3.6 ? 1 : 0)) return u > max - 0.9 ? HAT2 : HAT; const q = (z - hz - 2.4) / 5.6; return q > 0 && q < 1 && u < 4 - q * 1.1 + (q > 0.8 ? -(q - 0.8) * 5 : 0) ? (q < 0.26 ? S.CORD : HAT) : 0; });
    for (let i = 0; i < 3; i++) H.ell(Part.Extra, [-2.6 + i * 2.6, -3.6 - Math.abs(i - 1) * 0.7, hz + 7], 0.8, 0.6, 0.8, i === 1 ? COIN2 : COIN);
    for (let i = 0; i < 7; i++) { const a = -2.6 + i * 0.35, c = H.P([Math.cos(a) * 3, -9.6 + Math.sin(a) * 3, hz]); m.cap(Part.Extra, c, [c[0] + Math.cos(a) * 1.2, c[1] - 1.2, c[2] - 8 - hsh(i, 2, 2) * 5], 0.55, i % 2 ? S.GREEN : SK2, true); }
    // 腕と竿。
    for (const s of [-1, 1] as const) { const a = B.P([s * 6.8, -10, 31.6]), h = add(s < 0 ? g.handR : g.handL, g.by), k = add(lerp3(a, h, 0.5), [s * 2.4, -1.6, -2]), part = s < 0 ? Part.ArmR : Part.ArmL; limb(m, part, a, k, h, 1.7, BONE, NAIL, norm(add(h, mul(k, -1))), 0.7); m.ell(part, a, 3, 2.8, 2.8, COAT); for (let i = 0; i <= 8; i++) { const q = i / 8, c = q < 0.55 ? lerp3(a, k, q / 0.55) : lerp3(k, h, (q - 0.55) * 1.3); m.ell(part, [c[0], c[1], c[2] - q * 1.2], 2.4 + q * 0.8, 2.4 + q * 0.8, 2.4 + q * 1.4, i % 3 === 1 ? COAT2 : COAT); } }
    const P = new Arm(m, Part.ItemR, add(g.handR, g.by), g.dir, g.edge), L = p === 'attack' || p === 'sweep' ? 30 : 31; P.rod(-15, L, 0.95, S.WOOD); for (const q of [-13, -3, 7, 16]) P.rod(q, q + 1.6, 1.3, q === 7 ? COIN2 : S.CORD); P.rod(L - 2, L + 1, 1.4, S.DARK); P.rod(L, L + 7, 0.95, S.STEEL, 0, 1.6); P.rod(L + 1, L + 3, 0.9, S.STEEL, 0, -3.4); P.rod(L + 3, L + 0.4, 0.8, S.EDGE, -3.4, -4.8);
  },
};
