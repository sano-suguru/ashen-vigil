// 灯芯になった者（灯の消えない礼拝堂の地下）。油が尽きた夜の当番。札には同じ名だけが掛け替えられず、毎夜、自分の胸に芯を通して灯した。いまも消えていない。
// 輪郭：下は溶けて固まった太い蝋の柱、上は痩せた裸の胴。首の上は顔の半分まで溶け、頭の頂が炎になっている。胸の裂け目から燃える芯を引き出し、それを鞭に振る。首と腕に当番の札が鳴る。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { R, type BossArt } from './body';
import { Frame, limb } from './frame';

const WAX = 32, WAX2 = 33, WAX3 = 34, SK = 35, SK2 = 36, DARK = 37, FIRE = 38, FIRE2 = 39, CORE = 40, WICK = 41, CHAR = 42, TAG = 43, TAG2 = 44, INK = 45, NAIL = 46, EMBER = 47, SOOT = 48, RAG = 49;
const mats = ARM_MATS.slice();
mats[WAX] = { r: R(0xf0dca8, 0xc8ae7c, 0x8c7654, 0x574938) }; mats[WAX2] = { r: R(0xd0b27c, 0xa08458, 0x6c583e, 0x43372a) }; mats[WAX3] = { r: R(0xa87e54, 0x7c5b3e, 0x533d2c, 0x33271e) }; mats[SK] = { r: R(0xb06a52, 0x844a3c, 0x57312a, 0x35201c) }; mats[SK2] = { r: R(0x7c4238, 0x58302a, 0x3a211f, 0x241616) };
mats[DARK] = { r: R(0x140d0a, 0x140d0a, 0x0e0908, 0x090605), flat: 0x120b09 }; mats[FIRE] = { r: R(0xff9838, 0xff9838, 0xff9838, 0xff9838), flat: 0xff9838, glow: true }; mats[FIRE2] = { r: R(0xe0561e, 0xe0561e, 0xe0561e, 0xe0561e), flat: 0xe0561e, glow: true }; mats[CORE] = { r: R(0xfff0b8, 0xfff0b8, 0xfff0b8, 0xfff0b8), flat: 0xfff0b8, glow: true };
mats[WICK] = { r: R(0xd2bf94, 0x9e8a66, 0x685a45, 0x40382d) }; mats[CHAR] = { r: R(0x4a3a30, 0x322722, 0x211a18, 0x141010) }; mats[TAG] = { r: R(0xb89468, 0x8a6b48, 0x5b4631, 0x382b20) }; mats[TAG2] = { r: R(0x4c3a2e, 0x35281f, 0x231b16, 0x16110f) }; mats[INK] = { r: R(0x2a1e18, 0x2a1e18, 0x1c1411, 0x120d0b) }; mats[NAIL] = { r: R(0x3a2a24, 0x281d19, 0x1b1412, 0x110d0c) };
mats[EMBER] = { r: R(0xff6a28, 0xff6a28, 0xd84a1c, 0xa83414), flat: 0xf45f22, glow: true }; mats[SOOT] = { r: R(0x362a26, 0x261d1a, 0x191412, 0x0f0c0b) }; mats[RAG] = { r: R(0x8a8068, 0x645c4b, 0x433d33, 0x29251f) };

interface Pose { pitch: number; roll: number; twist: number; by: V3; nod: number; tilt: number; /** 芯を握る右手と、鞭の通る点。 */ handR: V3; handL: V3; whip: V3[]; burn: number; slide: number; gape: number; melt: number }
function pose(p: string, f: number): Pose {
  const b: Pose = { pitch: 0.1, roll: 0, twist: 0, by: [0, 0, 0], nod: 0.06, tilt: 0.12, handR: [-12, 7, 27], handL: [9, 6, 25], whip: [[-14, 9, 17], [-12, 13, 7], [-5, 15, 1.4], [3, 17, 1.2]], burn: 1, slide: 0, gape: 0.5, melt: 0 };
  const at = (l: Partial<Pose>[]): Pose => ({ ...b, ...l[f] });
  switch (p) {
    case 'attack': return at([{ twist: -0.4, handR: [-13, 1, 36], whip: [[-18, -5, 40], [-20, -13, 34], [-15, -19, 24], [-7, -21, 17]] }, { twist: -0.8, pitch: -0.2, handR: [-12, -5, 46], whip: [[-15, -13, 53], [-10, -21, 50], [-2, -26, 41], [4, -25, 30]], handL: [10, 9, 33], burn: 1.2, gape: 0.9 }, { twist: 0.4, pitch: 0.36, handR: [-5, 15, 27], whip: [[-3, 23, 25], [3, 30, 19], [12, 32, 12], [20, 28, 7]], handL: [11, -2, 28], burn: 1.5, gape: 1.4, slide: 2 }, { twist: 0.8, pitch: 0.28, handR: [4, 13, 24], whip: [[12, 15, 21], [21, 12, 15], [27, 5, 9], [29, -3, 4]], handL: [11, -4, 26], burn: 1.2, gape: 1, slide: 1.4 }]);
    case 'heave': return at([{ pitch: -0.04, handR: [-10, 9, 25], handL: [10, 9, 25], whip: [[-10, 13, 18], [-5, 15, 9], [0, 16, 3], [5, 16, 1.4]], burn: 0.8 }, { pitch: -0.3, nod: -0.4, handR: [-14, 1, 46], handL: [14, 1, 46], whip: [[-6, 0, 50], [0, -1, 52], [6, 0, 51], [12, 1, 48]], burn: 1.7, gape: 1.1 }, { pitch: 0.34, nod: 0.1, handR: [-11, 15, 24], handL: [11, 15, 24], whip: [[-13, 20, 18], [-9, 24, 9], [0, 26, 5], [8, 24, 4]], burn: 1.6, gape: 1.6, melt: 0.4, slide: 1.4 }, { pitch: 0.24, handR: [-11, 13, 22], handL: [11, 13, 22], whip: [[-12, 18, 14], [-8, 21, 6], [0, 22, 2], [8, 21, 1.4]], burn: 1.2, gape: 1.2, melt: 0.3, slide: 1 }]);
    // 左腕を受け皿にして芯から蝋を絞り、先端だけを床に打ち付ける。
    case 'pour': return at([
      { twist:-0.27, pitch:0.23, nod:0.4, handR:[-5,11,24], handL:[3,14,21], whip:[[-7,14,20],[0,15,22],[5,13,15],[4,12,4]], burn:0.66 },
      { twist:-0.37, pitch:-0.06, nod:0.26, handR:[-14,5,37], handL:[-2,11,29], whip:[[-7,10,32],[-2,12,28],[-2,13,15],[-1,12,4]], burn:0.48 },
      { twist:-0.61, pitch:-0.2, roll:0.12, handR:[-15,-4,44], handL:[4,14,26], whip:[[-19,-8,42],[-17,-17,32],[-13,-22,22],[-7,-26,14]], burn:1.12, gape:1.1 },
      { twist:0.44, pitch:0.54, nod:0.15, handR:[-5,19,20], handL:[14,8,32], whip:[[-5,25,17],[-3,30,10],[1,32,2],[7,33,1.3]], burn:1.36, gape:1.36, slide:2 },
      { twist:0.32, pitch:0.41, handR:[-6,15,21], handL:[13,9,25], whip:[[-4,22,13],[-1,25,5],[3,29,2],[9,30,1.3]], burn:0.79, slide:1.25 },
    ]);
    case 'doused': return at([
      { pitch:-0.2, roll:0.32, nod:0.3, handR:[-17,5,24], handL:[8,8,42], whip:[[-18,8,16],[-17,10,7],[-14,12,1],[-8,15,1]], burn:0, gape:1.5 },
      { pitch:0.91, nod:0.52, roll:-0.16, handR:[-12,19,7], handL:[10,19,9], whip:[[-13,22,3],[-10,26,1],[-3,27,1],[2,25,1]], burn:0, melt:0.84, by:[0,0,-3] },
      { pitch:0.62, nod:0.22, roll:-0.13, handR:[-11,16,15], handL:[5,17,26], whip:[[-13,20,7],[-11,24,1],[-4,26,1],[0,25,1]], burn:0.19, melt:0.66, by:[0,0,-2] },
    ]);
    case 'guard': return { ...b, pitch: 0.3, nod: 0.5, tilt: 0, handR: [-5, 10, 45], handL: [5.4, 9, 45], whip: [[-9, 13, 36], [-10, 14, 24], [-7, 15, 12], [-2, 16, 3]], burn: 0.4, gape: 0.1 };
    case 'run': return { ...b, pitch: 0.62, nod: -0.4, twist: f ? 0.2 : -0.1, handR: [-12, -4, 28], handL: [10, 16, 27], whip: [[-15, -13, 25], [-13, -22, 20 + f * 3], [-9, -29, 14], [-3, -34, 11 - f * 3]], burn: 1.6, slide: 5 + f, gape: 1.3, melt: 0.2 };
    case 'stagger': return { ...b, pitch: -0.36, roll: f ? 0.26 : 0.12, nod: -0.3, tilt: 0.4, handR: [-15, 2, 22 - f * 3], handL: [13, 4, 38 - f * 4], whip: [[-17, 5, 12], [-15, 9, 4], [-9, 13, 1.2], [-2, 13, 1.2]], burn: 0.4 - f * 0.15, gape: 1.2, melt: 0.5, by: [0, -1, -f] };
    case 'down':
      if (f < 2) return {
        ...b, pitch: 0.22 + f * 0.56, nod: 0.33, roll: 0.3 - f * 0.23, handR: [-14, 14, 11 - f * 5], handL: [12, 22, 21 - f * 12],
        whip: [[-17, 16, 6], [-21, 21, 1.5], [-15, 25, 1.1], [-6, 26, 1]], burn: 0.3 - f * 0.19, melt: 0.68 + 0.2 * f, by: [0, 0, -3],
      };
      return { ...b, pitch: 1.24, nod: 0.3, roll: 0.2, handR: [-13, 19, 1.6], handL: [11, 24, 1.8], whip: [[-18, 22, 1.2], [-21, 27, 1.2], [-15, 32, 1.2], [-7, 34, 1.2]], burn: 0, gape: 0.8, melt: 1, by: [0, 0, -4] };
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a), c = Math.cos(a); return { ...b, pitch: 0.16 + c * 0.06, roll: s * 0.1, twist: s * 0.18, handR: [-12 + s, 7 + s * 2, 27 + c], handL: [9 + s, 7 - s * 2.4, 25 - c], whip: [[-14 + s, 9, 17], [-12 + s * 2.4, 12, 7], [-6 + s * 3, 14, 1.4], [2 + s * 4, 15 + c * 2, 1.2]], slide: 1 + Math.abs(s) * 1.6, burn: 1 + c * 0.12, tilt: 0.12 + s * 0.08 }; }
  }
}
const curve = (ps: readonly V3[], t: number): V3 => { const n = ps.length - 1, i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i, p0 = ps[Math.max(0, i - 1)], p1 = ps[i], p2 = ps[i + 1], p3 = ps[Math.min(n, i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u)) as V3; };

export const WICKMAN: BossArt = {
  r: 2.1, half: 37, height: 71, mats, n: { walk: 4, attack: 4, heave: 4, pour: 5, doused: 3, run: 2, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const g = pose(p, f), dead = p === 'down' && f === 2, t = f * 1.7 + (p === 'walk' ? 0 : 3), hip: V3 = [0, 0, p === 'down' ? 15 - f * 4.5 : 20];
    // 溶けた蝋の裾：床に広がり、後ろへ引いた跡が固まる。
    m.fill(Part.Body, [-20, -22, 0], [20, 18, 5], (x, y, z) => { const yy = y + g.slide * 1.3, an = Math.atan2(yy, x), rr = Math.hypot(x, yy * (yy < 0 ? 0.88 - g.slide * 0.05 : 1.06)), lim = 12.4 + g.melt * 4 + Math.sin(an * 5 + t * 0.3) * 1.6 + Math.sin(an * 9) * 1.1, h = 1 + 3.6 * Math.max(0, 1 - rr / lim) + (rr > lim - 1.6 ? 0.3 : 0); return rr > lim || z > h ? 0 : Math.sin(rr * 1.4 - an * 2) > 0.7 ? WAX2 : hsh(Math.round(x * 0.7), Math.round(y * 0.7), 1) < 0.05 ? CHAR : WAX; });
    // 柱：幾夜分もの蝋が重なり、筋になって垂れる。中に、固まった前掛けと足の形が透ける。
    m.fill(Part.Body, [-12, -14, 1], [12, 12, hip[2] + 3], (x, y, z) => { const q = z / (hip[2] + 2), cy = -((1 - q) ** 2) * g.slide * 1.6, cx = Math.sin(q * 3 + t) * 0.5, an = Math.atan2(y - cy, x - cx), id = Math.floor(((an + 3.1416) / 6.2832) * 19), run = 0.25 + hsh(id, 1, 1) * 0.7, w = 5 + (1 - q) ** 2 * 5.4 + (1 - q) * 1.6 + (1 - q > run - 0.12 && 1 - q < run ? 0.9 : 0) + (1 - q < run ? 0.5 : 0) + Math.sin(an * 4 + 1) * 0.35, d = Math.hypot(x - cx, (y - cy) * 1.08); if (d > w) return 0; if (y > 1 && Math.abs(Math.abs(x) - 2.4 - (1 - q)) < 1 && q < 0.5 && q > 0.1) return WAX3; return hsh(id, 3, 2) < 0.3 ? WAX2 : 1 - q < run ? WAX : (id % 3 ? WAX2 : WAX); });
    // 裾に埋まった、短くなった蝋燭たち。
    for (let i = 0; i < 7; i++) { const a = 0.5 + i * 0.93, r = 10 + hsh(i, 1, 4) * 3, h = 2.6 + hsh(i, 2, 4) * 4, c: V3 = [Math.cos(a) * r, Math.sin(a) * r - g.slide, 1]; m.cap(Part.Extra, c, add(c, [0, 0, h]), 1.25, i % 2 ? WAX : WAX2); if (i % 3 !== 1 && g.burn > 0.3) { m.ell(Part.Extra, add(c, [0, 0, h + 2]), 0.8, 0.8, 1.4, FIRE); m.ell(Part.Extra, add(c, [0, 0.3, h + 1.6]), 0.5, 0.5, 0.7, CORE); } else m.cap(Part.Extra, add(c, [0, 0, h]), add(c, [0, 0, h + 1.8]), 0.35, CHAR, true); }
    // 上体。
    const B = new Frame(m, hip, g.pitch, g.roll, g.twist, g.by), z0 = hip[2];
    B.fill(Part.Body, [-8, -6, z0 - 2], [8, 6, z0 + 18.6], (x, y, z) => { const q = (z - z0) / 17, w = q < 0.3 ? 4.6 - q * 1.4 : 4.2 + (q - 0.3) * 4.8, d = 3 + Math.sin(Math.min(1, Math.max(0, q)) * 2.6) * 1.3, cap = q > 0.88 ? (q - 0.88) * 18 : 0; if (w - cap < 0.6) return 0; const e = Math.abs(x / (w - cap)) ** 2.3 + Math.abs(y / (d - cap * 0.4)) ** 2.3; if (e > 1) return 0;
      // 胸の裂け目：中は熾火で、肋が両側へ開いている。
      const slit = 1.1 + Math.sin(Math.max(0, Math.min(1, (q - 0.3) / 0.55)) * 3.1416) * 1.5; if (y > 0 && q > 0.3 && q < 0.86 && Math.abs(x + 0.3) < slit) return y > d * 0.62 ? 0 : g.burn > 0.1 ? (Math.abs(x + 0.3) < slit * 0.5 ? CORE : EMBER) : CHAR; if (y > 0 && q > 0.27 && q < 0.89 && Math.abs(x + 0.3) < slit + 0.8) return CHAR;
      const drip = q > 0.76 + Math.sin(x * 1.3 + (y > 0 ? 0 : 2)) * 0.1 + hsh(Math.round(x), y > 0 ? 1 : 2, 3) * 0.14; if (drip) return Math.sin(x * 2.1) > 0.4 ? WAX2 : WAX; if (q < 0.14) return Math.sin(x * 1.8 + 1) > 0 ? RAG : WAX3; return y > 0 && q > 0.3 && Math.sin(z * 2.3 - Math.abs(x) * 0.5) > 0.45 ? SK2 : Math.abs(x) < 0.7 && y < 0 && Math.sin(z * 2.4) > 0 ? SK2 : SK; });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) B.cap(Part.Extra, [s * 5, 2.4, z0 + 7.4 + i * 2], [s * (2.2 + (i === 1 || i === 2 ? 0.7 : 0)) - 0.3, 5.2, z0 + 6.8 + i * 2], 0.5, S.BONE);
    // 札：腰に巻いた紐に、当番の名が一周する。焦げた物ほど数が多い。
    for (let i = 0; i < 12; i++) { const a = i * 0.5236 + 0.2, w = 6.4 + (i % 2) * 0.5, c = B.P([Math.cos(a) * w, Math.sin(a) * w * 0.86, z0 + 3.4 - (i % 3) * 0.8]), n = B.P([Math.cos(a + 0.5236) * 6.4, Math.sin(a + 0.5236) * 5.5, z0 + 4]), q = new Frame(m, c, Math.sin(a) * 0.18, Math.cos(a) * 0.18 + Math.sin(i * 2 + t) * 0.12, a - 1.571), burnt = i % 3 === 0; m.cap(Part.Extra, add(c, [0, 0, 0.6]), n, 0.45, WICK, true); q.fill(Part.Extra, [c[0] - 1.45, c[1] - 0.6, c[2] - 4.8], [c[0] + 1.45, c[1] + 0.7, c[2]], (x2, _y, z) => (Math.hypot(x2 - c[0], z - c[2] + 0.8) < 0.5 ? DARK : Math.abs(x2 - c[0]) < 0.5 && z < c[2] - 1.4 && z > c[2] - 4.2 && Math.sin(z * 5) > -0.3 ? (burnt ? EMBER : INK) : burnt ? TAG2 : TAG)); }
    // 頭：額から上は溶けて炎になり、片目だけが残る。
    const nk: V3 = [0, 0.4, z0 + 17], H = B.sub(nk, g.nod - g.pitch * 0.5, g.tilt), hz = z0 + 21.6; H.cap(Part.Body, [0, 0, z0 + 16], [0, 0.6, z0 + 19.6], 1.7, SK); H.face(Part.Head, [0, 1, hz], 1.2, { skin: SK, dark: DARK, gape: g.gape * 0.8 });
    H.fill(Part.Head, [-4, -3.6, hz - 4], [4, 5, hz + 5], (x, y, z) => { const e = (x / 3.5) ** 2 + ((y - 0.9) / 3.8) ** 2 + ((z - hz - 0.2) / 4.2) ** 2; if (e > 1 || e < 0.6) return 0; const lim = hz + 2.1 - Math.sin(x * 1.7 + 0.8) * 1.4 - (x > 0.4 ? 2.2 : 0) - (y < 0 ? 2.4 : 0); return z > lim ? (Math.sin(x * 2.2 + y) > 0.5 ? WAX2 : WAX) : 0; });
    if (!dead) m.feature(H.P([-1.3, 4.8, hz + 0.6]), H.D([0, 1, 0]), g.burn > 0.3 ? CORE : EMBER, false); for (let i = 0; i < 9; i++) { if (i === 2 || i === 3) continue; const a = i * 0.7 + 0.3, c = H.P([Math.cos(a) * 3, 0.9 + Math.sin(a) * 3.2, hz + 1]); m.cap(Part.Head, c, add(c, [0, 0, -2.4 - hsh(i, 3, 3) * 3.4]), 0.6, i % 2 ? WAX : WAX2); }
    { const c = H.P([0, 0.6, hz + 3.4]); m.cap(Part.Extra, c, add(c, [0, 0, 1.6]), 1.1, CHAR); if (g.burn > 0.05) { const k = g.burn, lag = -g.slide * 0.5; const top = 13.5 * k; m.fill(Part.Extra, [c[0] - 7, c[1] - 8, c[2] - 1], [c[0] + 7, c[1] + 6, c[2] + top + 3], (x, y, z) => {
      // 炎：根元で細く、胴でふくらみ、先は舌に分かれて散る。
      const q = (z - c[2]) / top; if (q < 0) return 0; const u = x - c[0] - Math.sin(t * 1.9 + q * 4.6) * q * 2, v = y - c[1] - lag * q * 1.6, an = Math.atan2(v, u), tongue = Math.sin(an * 3 + t * 1.3 + q * 3) * 0.5 + Math.sin(an * 5 - t + q * 5) * 0.35, w = (1.5 + Math.sin(Math.min(1, q * 1.25 + 0.12) * 2.9) * 2.7) * Math.sqrt(k) * (1 + tongue * q * 0.9), d = Math.hypot(u, v); if (d > w || q > 1 + tongue * 0.16) return 0;
      const hot = 1 - d / Math.max(0.5, w) - q * 0.75 + Math.sin(an * 4 + z * 0.8 + t) * 0.14; return q < 0.1 ? FIRE2 : hot > 0.18 ? CORE : hot > -0.32 ? FIRE : FIRE2; });
      for (let i = 0; i < 6; i++) { const q = hsh(i, f, 5), z = top * (0.7 + q * 0.5), e = add(c, [Math.sin(i * 2.3 + t) * 3.6, lag * 1.2 + Math.cos(i * 1.7) * 2.4, z]); m.ell(Part.Extra, e, 0.7, 0.7, 0.9, i % 2 ? FIRE2 : FIRE); } } }
    // 腕：蝋が袖のように垂れる。
    const arm = (s: -1 | 1, h0: V3): V3 => { const part = s < 0 ? Part.ArmR : Part.ArmL, a = B.P([s * 6.8, 0, z0 + 14.6]), h = add(h0, g.by), k = add(lerp3(a, h, 0.5), [s * 2.6, -1.2, -1.6]); m.ell(part, a, 2.7, 2.6, 2.6, WAX); limb(m, part, a, k, h, 1.55, SK, NAIL, norm(add(h, mul(k, -1))), 0.8); for (let i = 0; i < 6; i++) { const q = i / 9, c = q < 0.5 ? lerp3(a, k, q * 2) : lerp3(k, h, (q - 0.5) * 1.7), L = (2.6 + hsh(i, s, 6) * 5) * (1 - q * 0.3); m.ell(part, c, 1.95 - q * 0.4, 1.95 - q * 0.4, 1.5, WAX); if (c[2] > 4) { m.cap(part, c, add(c, [0, 0, -L]), 0.75, i % 2 ? WAX2 : WAX, true); m.ell(part, add(c, [0, 0, -L]), 0.9, 0.9, 1.1, WAX); } } const w = lerp3(k, h, 0.62); for (const q of [0, 1]) { const c = add(w, [q * s * 0.8, 0.6 - q * 1.4, -1.6]); m.box(part, c[0] - 1.1, c[1] - 0.5, c[2] - 3.4, c[0] + 1.1, c[1] + 0.5, c[2], q ? TAG : TAG2); } return h; };
    const hR = arm(-1, g.handR); arm(1, g.handL);
    // 得物：胸から引き出した芯。手までは白い撚り糸、手から先は燃えている。
    { const o = B.P([-0.3, 4, z0 + 10]), mid = add(lerp3(o, hR, 0.5), [0, 1.6, -3.4]); let c = o; for (let i = 1; i <= 12; i++) { const q = i / 12, e = lerp3(lerp3(o, mid, q), lerp3(mid, hR, q), q); m.cap(Part.Extra, c, e, 0.75, i % 3 === 0 ? CHAR : WICK, true); c = e; }
      const ps: V3[] = [hR, ...g.whip.map((v) => add(v, [g.by[0], g.by[1], 0]))], n = 34; c = hR; for (let i = 1; i <= n; i++) { const q = i / n, v = curve(ps, q), e: V3 = [v[0], v[1], Math.max(0.9, v[2])]; m.cap(Part.ItemR, c, e, 1.15 - q * 0.45, i % 4 === 0 ? CHAR : q > 0.3 && g.burn > 0.1 ? EMBER : WICK); if (g.burn > 0.2 && i > 5) { const h = (1.5 + hsh(i, f, 7) * 2.6) * Math.min(1.3, g.burn) * (0.5 + Math.sin(q * 3) * 0.7); m.cap(Part.ItemR, e, add(e, [Math.sin(i + t) * 0.5, -0.3, h]), 0.95, i % 3 ? FIRE : FIRE2); if (i % 2) m.ell(Part.ItemR, add(e, [0, 0.3, h * 0.35]), 0.7, 0.7, 0.8, CORE); } c = e; }
      m.ell(Part.ItemR, c, 1.4, 1.4, 1.5, g.burn > 0.1 ? CORE : SOOT); }
  },
};
