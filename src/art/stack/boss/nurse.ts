// 子守りのドロテ（焼け残った子供部屋）。火の夜、三人の子を外から鍵を掛けた部屋に入れ、扉の前で火に背を向けて立った乳母（story.ts の部屋の札と子守唄）。
// 輪郭：大きな白い頭巾と、抱えた包みへ深く屈む背。広い裾は下から焼け、まだ火が這う。背中だけが炭になり、割れ目に熾火。右手に手燭、腰に鍵の輪。
import { Part, add, hsh, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { Body, R, reel, rig, type BossArt, type Rig } from './body';
import { disc, robe } from './highparts';

const DRESS = 32, DRESS2 = 33, APRON = 34, APRON2 = 35, CAP = 36, CAP2 = 37, SKIN = 38, SKIN2 = 39, CHAR = 40, CHAR2 = 41, EMBER = 42, BLANKET = 43, BLANKET2 = 44, KEY = 45, WAX = 46, FLAME = 47, FLAME2 = 48, EYE = 49, HAIR = 50, VOID = 51, RIBBON = 52;
const mats = ARM_MATS.slice();
mats[DRESS] = { r: R(0x7c8a94, 0x566470, 0x38434d, 0x20272e) }; mats[DRESS2] = { r: R(0x5c6974, 0x3f4b55, 0x29323a, 0x181d22) }; mats[APRON] = { r: R(0xf0e6d2, 0xc6b79f, 0x8a7d6b, 0x554d43) }; mats[APRON2] = { r: R(0xc8b498, 0x968470, 0x655849, 0x3c342c) }; mats[CAP] = { r: R(0xfaf4e6, 0xd2c7b4, 0x978c7d, 0x5e574f) }; mats[CAP2] = { r: R(0xd8ccb8, 0xa69a88, 0x736a5e, 0x464039) };
mats[SKIN] = { r: R(0xd6c6b8, 0xa69488, 0x6f615a, 0x443b38) }; mats[SKIN2] = { r: R(0x9a6a5c, 0x6e4840, 0x482e2a, 0x2a1b1a) }; mats[CHAR] = { r: R(0x4c4340, 0x322b29, 0x201b1a, 0x120f0f) }; mats[CHAR2] = { r: R(0x3a3230, 0x26201f, 0x181413, 0x0d0b0b) }; mats[EMBER] = { r: R(0xff7a30, 0xff7a30, 0xff7a30, 0xff7a30), flat: 0xf06a28, glow: true };
mats[BLANKET] = { r: R(0xa8c0d2, 0x7892a8, 0x4f6377, 0x303d4b) }; mats[BLANKET2] = { r: R(0xe6dcc4, 0xb9ac92, 0x80765f, 0x4e483a) }; mats[KEY] = { r: R(0xd8b468, 0x9f7c3e, 0x674e28, 0x3d2e18) }; mats[WAX] = { r: R(0xfaf0d4, 0xd8caa6, 0x9c8f72, 0x62594a) }; mats[FLAME] = { r: R(0xffd878, 0xffd878, 0xffd878, 0xffd878), flat: 0xffc858, glow: true }; mats[FLAME2] = { r: R(0xff9a40, 0xff9a40, 0xff9a40, 0xff9a40), flat: 0xff8a34, glow: true };
mats[EYE] = { r: R(0xffc070, 0xffc070, 0xffc070, 0xffc070), flat: 0xffb050, glow: true }; mats[HAIR] = { r: R(0x8a7464, 0x5f4e43, 0x3d322c, 0x231d1a) }; mats[VOID] = { r: R(0x120d0c, 0x120d0c, 0x120d0c, 0x120d0c), flat: 0x120d0c }; mats[RIBBON] = { r: R(0xb0505a, 0x7c353f, 0x4f222a, 0x2d1419) };

interface Care extends Rig { bob: number }
function pose(p: string, f: number): Care {
  const set = (hr: V3, d: V3, o: Partial<Care> = {}): Care => ({ ...rig({ handR: hr, dir: d, edge: [0, 1, 0], handL: [3.4, 7.4, 20], lean: 0.26, nod: 0.34, drop: -1.4, sway: 0.6, ...o }), bob: o.bob ?? 0 });
  switch (p) {
    case 'sweep': return [set([-11, -1, 24], [-0.5, -0.3, 0.8], { twist: -0.6, nod: 0.1, lean: 0.14 }), set([-11, -6, 29], [-0.55, -0.65, 0.5], { twist: -1, nod: 0, lean: 0.02, sway: 0 }), set([0, 15, 20], [0.2, 0.9, 0.3], { twist: 0.4, lean: 0.4, handL: [6, 3, 19], sway: 2.8 }), set([10, 10, 18], [0.8, 0.4, 0.36], { twist: 0.9, lean: 0.34, handL: [6, -1, 18], sway: 2 })][f];
    case 'attack': return [set([-8, 0, 23], [-0.2, 0.1, 0.96], { twist: -0.4 }), set([-9, -6, 24], [-0.2, -0.3, 0.92], { twist: -0.85, lean: 0.1, nod: 0.1, sway: 0 }), set([-2, 17, 22], [0, 0.86, 0.5], { twist: 0.45, lean: 0.5, nod: 0.05, handL: [5, 4, 19], sway: 3 }), set([-2, 16, 20], [0, 0.8, 0.58], { twist: 0.4, lean: 0.48, handL: [5, 4, 18], sway: 2 })][f];
    case 'heave': return [set([-9, 3, 29], [-0.1, 0, 0.99], { nod: 0, lean: 0.12 }), set([-8, 1, 39], [-0.05, -0.1, 0.99], { nod: -0.36, lean: -0.1, drop: -3, sway: 0 }), set([-8, 12, 24], [-0.1, 0.72, -0.66], { lean: 0.36, sway: 2.4 }), set([-9, 12, 21], [-0.1, 0.6, -0.76], { lean: 0.38, sway: 1.6 })][f];
    case 'guard': return [set([-3.4, 9, 19], [-0.5, 0.2, 0.84], { nod: 0.6, lean: 0.4, twist: -0.14, bob: 0 }), set([-3, 9, 18.4], [-0.5, 0.2, 0.84], { nod: 0.66, lean: 0.46, twist: 0.2, bob: 1 })][f % 2];
    case 'stagger': return { ...set([-9, 5, 9 - f * 2], [-0.6, 0.5, 0.6], { lean: 0.62 + f * 0.16, nod: 0.7, drop: 3.4 + f * 2.6, handL: [2.6, 8.6, 13 - f * 2.4], sway: -0.6 }), bob: 0 };
    case 'down': return { ...reel(0, { lean: 0, nod: 0, drop: 0, handR: [-10, 1, 16], dir: [-0.4, 0.1, -0.9], handL: [3.6, 5.4, 21] }), bob: 0 };
    default: { const s = Math.sin((f / 4) * 6.2832), c = Math.cos((f / 4) * 6.2832); return set([-8.6, 7 + c * 0.6, 21.6 + s * 0.8], [-0.1, 0.16, 0.98], { drop: -1.4 - s * 0.6, twist: s * 0.12, sway: 1.2 + s * 0.7, bob: c * 0.6 }); }
  }
}

export const NURSE: BossArt = {
  r: 1.95, half: 32, height: 56, mats, n: { walk: 4, sweep: 4, attack: 4, heave: 4, guard: 2, stagger: 2, down: 1 }, laid: 18,
  make(m, p, f) {
    const g = pose(p, f), b = new Body(m, g, { hip: 17, waist: 19.6, sho: 28, head: 31.4, wide: 6 }), lie = p === 'down', back = (an: number): boolean => Math.abs(an) > 1.9;
    // 裾：前は灰青の仕着せ、後ろは炭。下から火が這い上がり、輪郭が崩れる。
    const hip = b.T([0, 0, 20]), len = Math.max(8, hip[2] - 1.6); robe(m, hip, len, (k) => [4 + Math.sin(k * 1.5) * 7.4, 3.6 + Math.sin(k * 1.5) * 6.6], [0, -g.sway * 2.2], (an, k, z) => {
      const u = hsh(Math.round(an * 5), Math.round(z * 0.7), 1, 5), burn = k > 0.8 - hsh(Math.round(an * 3), 2, 1, 7) * 0.24 - (back(an) ? 0.5 : 0); if (k > 0.93 - u * 0.1) return u < 0.5 ? EMBER : CHAR; if (burn) return u < 0.09 ? EMBER : u < 0.5 ? CHAR2 : CHAR; return Math.sin(an * 11) < -0.4 ? DRESS2 : DRESS;
    }, { folds: 11, jag: 0.24 });
    // 前掛け：白い布に、小さな手の形の煤。
    m.fill(Part.Extra, [hip[0] - 7, hip[1] - 2, 2], [hip[0] + 7, hip[1] + 17, hip[2] + 0.6], (x, y, z) => { const k = (hip[2] - z) / len, fr = 3.6 + Math.sin(k * 1.5) * 6.6 - g.sway * 2.2 * k * k, X = x - hip[0], w = 3.4 + k * 3, d = y - hip[1] - (fr + 0.5 - (X / (5 + k * 7)) ** 2 * 5); if (k < 0 || k > 0.8 - hsh(Math.round(X), 1, 1, 3) * 0.12 || Math.abs(X) > w || Math.abs(d) > 0.8) return 0; for (const [u, v] of [[-2.2, 0.36], [2, 0.5], [0.2, 0.24]] as const) { const e = X - u, h = (v - k) * len; if (Math.abs(e) < 0.9 && Math.abs(h) < 0.9) return CHAR; if (h > 0.8 && h < 2.4 && Math.abs(((e + 1.5) % 1) - 0.5) < 0.28 && Math.abs(e) < 1.4) return CHAR; } return k > 0.68 ? SKIN2 : Math.abs(X) > w - 0.7 ? APRON2 : hsh(X * 0.6, 0, z * 0.5, 6) < 0.14 ? APRON2 : APRON; });
    // 火の舌：裾の後ろから立つ。
    if (!lie) for (let i = 0; i < 9; i++) { const a = 1.5 + i * 0.4, r = 10.4 + hsh(i, f, 1, 3), h = 2.6 + hsh(i, f, 2, 4) * 4, o: V3 = [hip[0] + Math.sin(a) * r, hip[1] + Math.cos(a) * r * 0.9 - g.sway * 2, 2]; m.cap(Part.Extra, o, add(o, [0, -g.sway * 0.4, h * 0.5]), 1.3, FLAME2); m.cap(Part.Extra, add(o, [0, 0, h * 0.4]), add(o, [Math.sin(i + f) * 0.6, -g.sway * 0.9, h]), 0.7, i % 2 ? FLAME : FLAME2); }
    // 胴：前屈みの細い体。背は炭になって割れ、熾火が覗く。
    b.barrel(18, 29, (k) => [4.2 + k * 1.6, 3.6 + Math.sin(k * 2.6) * 1.2], (x, y, z) => { if (y < -0.6) { const c = Math.abs(Math.sin(x * 1.1 + Math.sin(z * 0.8) * 1.4) + Math.cos(z * 0.9)); return c < 0.13 ? EMBER : hsh(x, y, z, 2) < 0.3 ? CHAR2 : CHAR; } return y > 2 && Math.abs(x) < 2.8 ? APRON : Math.sin(x * 2.6) < -0.5 ? DRESS2 : DRESS; }); b.barrel(18.2, 20, () => [5, 4.7], APRON2);
    for (const s of [-1, 1]) { b.tcap([s * 2.6, 4, 26], [s * 4, 0.6, 29], 0.9, APRON); m.ell(s < 0 ? Part.ArmR : Part.ArmL, b.T([s * 5.8, -0.2, 27.2]), 3.3, 3.1, 3, (x, y, z) => (y < b.T([0, -1.4, 27])[1] ? CHAR : hsh(x, y, z, 5) < 0.2 ? DRESS2 : DRESS)); } { const t = b.T([0, -3.6, 19.4]); for (const s of [-1, 1]) { m.ell(Part.Extra, add(t, [s * 2.4, -1, 0.4]), 2.4, 1.1, 1.7, APRON2); m.cap(Part.Extra, t, add(t, [s * 1.8, -1.6 - g.sway, -7]), 0.9, APRON2); } }
    // 腰の鍵の輪。
    { const t = b.T([-5, 3, 18.6]), c = add(t, [-0.6, 1 - g.sway * 0.3, -2.4]); disc(m, Part.Extra, c, norm([1, 0.5, 0]), 2.3, 0.8, (q) => (q > 0.6 ? KEY : 0)); for (let i = 0; i < 3; i++) { const o = add(c, [0, (i - 1) * 1.2, -1.8]), e = add(o, [0, (i - 1) * 0.8 - g.sway * 0.4, -4]); m.cap(Part.Extra, o, e, 0.6, KEY, true); m.cap(Part.Extra, e, add(e, [0, 1.4, 0]), 0.55, KEY, true); } }
    // 腕と、抱えた包み：丸めた毛布。顔の所には、何もない。
    for (const s of [-1, 1] as const) { b.arm(s, { up: 2.1, fore: 1.5, mat: DRESS, low: s < 0 ? SKIN2 : DRESS2, hand: SKIN, fist: 1.5, out: s < 0 ? 2.4 : 3 }); }
    if (p !== 'down') { const c = add(g.handL, [-1.6, 0.8, 1.4 + g.bob * 0.4]), ax = norm([1, 0.12, 0.34 + g.bob * 0.14]); const hd = add(c, mul(ax, 4.2)), fc = norm([0.1, 0.62, 0.78]); m.cap(Part.ItemL, add(c, mul(ax, -5)), add(c, mul(ax, 1)), 2.7, BLANKET); m.ell(Part.ItemL, hd, 3.6, 3.4, 3.4, (x, y, z) => { const e: V3 = [x - hd[0], y - hd[1], z - hd[2]], t = e[0] * fc[0] + e[1] * fc[1] + e[2] * fc[2], q = Math.hypot(e[0] - fc[0] * t, e[1] - fc[1] * t, e[2] - fc[2] * t); return t > 0.6 && q < 1.7 ? (t > 2 ? 0 : VOID) : t > 0.6 && q < 2.5 ? BLANKET2 : BLANKET; }); for (const t of [-3.4, -0.6]) disc(m, Part.ItemL, add(c, mul(ax, t)), ax, 3.1, 0.9, () => (t < -1 ? BLANKET2 : RIBBON)); for (let i = 0; i < 3; i++) m.cap(Part.ItemL, add(c, [-4 + i * 1.6, 0.8, -2]), add(c, [-4.6 + i * 1.6, 0.4 - g.sway * 0.5, -5.4 - i * 0.8]), 0.9, i % 2 ? BLANKET2 : BLANKET); m.cap(Part.ArmL, add(c, [2.4, 2.4, -1.4]), add(c, [-2, 3.2, -0.8]), 1.2, SKIN); }
    // 顔：頭巾の陰に、泣き腫らした目と閉じた口。頬の半分は焼けている。
    b.hball([0, 0.8, 32.6], 2.7, 2.9, 3.4, (x, _y, z) => (x > 0.6 && z < 33.4 ? SKIN2 : SKIN)); m.ell(Part.Head, b.H([0, 3.8, 32.2]), 0.7, 0.8, 0.9, SKIN); for (const s of [-1, 1]) { b.hball([s * 1.3, 3.2, 33], 0.9, 0.7, 0.7, VOID); m.cap(Part.Head, b.H([s * 1.4, 3.7, 32.4]), b.H([s * 1.6, 3.2, 30.4]), 0.35, CHAR, true); } b.eyes(1.3, 3.8, 33, EYE); b.hball([0, 3.4, 30.8], 1, 0.6, 0.3, VOID); for (const s of [-1, 1]) m.cap(Part.Head, b.H([s * 1.4, 2.4, 35.4]), b.H([s * 2.7, 1.4, 31.6]), 0.8, HAIR);
    // 大きな頭巾：前へ張り出す襞の庇と、膨らんだ後ろ。後ろは焼け落ちている。
    b.head([-8, -7.4, 27.6], [8, 6, 41], (x, y, z) => { const dz = z - 33.6, q = Math.hypot(x / 5, (y + 1.6) / 5.4, dz / 6); if (y < 1.8) { if (q > 1 || q < 0.72) return 0; const lim = 32.4 + Math.sin(x * 1.3) * 1.2 + Math.sin(x * 0.6 + 1) * 1.4; if (y < -2.4 && z < lim) return z > lim - 0.6 ? EMBER : CHAR; return Math.abs(y + 1) < 0.7 || Math.abs(((Math.atan2(x, dz) * 3.2 + 9) % 1) - 0.5) < 0.12 ? CAP2 : CAP; } const a = Math.atan2(x, dz), r = Math.hypot(x, dz * 0.92), R0 = 5.2 + (y - 1.8) * 0.62 + Math.sin(a * 13) * 0.36; if (Math.abs(a) > 2.5 || Math.abs(r - R0) > 0.75) return 0; return y > 5.1 ? CAP : Math.sin(a * 13) < -0.1 ? CAP2 : CAP; }, Part.Extra); b.line([b.H([-3.4, 2.8, 29]), b.H([0, 4, 28.2]), b.H([3.4, 2.8, 29])], 0.6, RIBBON);
    // 手燭：受け皿と、寝ずの番の太い蝋燭。
    const a = b.hold(g.handR, g.dir, g.edge); a.rod(-4, 3, 0.7, KEY); disc(m, Part.ItemR, a.at(3.6), a.d, 3.7, 1, (q) => (q > 0.8 ? KEY : S.DARK)); disc(m, Part.ItemR, a.at(4.5), a.d, 3.8, 0.8, (q) => (q > 0.84 ? KEY : 0)); a.rod(4.6, 10.6, 1.7, WAX); a.rod(7, 9.8, 0.7, WAX, 1.7, 1.9); const t = a.at(11.6); if (!lie) { m.cap(Part.ItemR, t, add(t, [0, -g.sway * 0.3, 2.4]), 1.7, FLAME); m.cap(Part.ItemR, add(t, [0, 0, 2]), add(t, [0, -g.sway * 0.9, 6]), 0.9, FLAME2); }
  },
};
