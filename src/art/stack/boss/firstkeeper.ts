// 最初の番人（大聖堂の奥）。初めに弔われず、門へ据えられた者。誰も代わりに来なかったので、いちども座っていない。
// 手は門の閂の形に曲がったままで（story.ts の遺品の文）、外した閂を、いまも肩に渡している。体に巻かれるはずだった白い屍衣が、解けて引きずられる。
// 輪郭：首の後ろを横切る長い閂と、両端から垂れる鎖（門の楣そのままの T の形）、平らな頂の古い兜、地を引く屍衣。人の背丈と動きで、主人公と同じ間合いに立つ。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { Body, R, heavySwing, reel, rig, stride, type BossArt, type Rig } from './body';

const MAIL = 32, MAIL2 = 33, PLATE = 34, PLATE2 = 35, SHROUD = 36, SHROUD2 = 37, OAK = 38, OAK2 = 39, BANDS = 40, EYE = 41, VOID = 42, MOSS = 43, HAND = 44, BOOT = 45, SCRATCH = 46, IVY = 47;
const mats = ARM_MATS.slice();
mats[MAIL] = { r: R(0x565d6c, 0x393f4c, 0x242833, 0x15181f) }; mats[MAIL2] = { r: R(0x3c424e, 0x282c36, 0x191c23, 0x0f1115) }; mats[PLATE] = { r: R(0xb6bec0, 0x828a8e, 0x52595e, 0x31363a) }; mats[PLATE2] = { r: R(0x7a6a58, 0x594b3e, 0x3a312a, 0x241f1b) };
mats[SHROUD] = { r: R(0xfaf5e6, 0xdcd4be, 0x9c947f, 0x5d584a) }; mats[SHROUD2] = { r: R(0xb8aa88, 0x8f8265, 0x5f5645, 0x3a352b) }; mats[OAK] = { r: R(0x9a7248, 0x6f5032, 0x483320, 0x2c2015) }; mats[OAK2] = { r: R(0x6c4e32, 0x4d3723, 0x322417, 0x1f170f) };
mats[BANDS] = { r: R(0x868a92, 0x575b64, 0x363941, 0x202228) }; mats[EYE] = { r: R(0xd8ecff, 0xd8ecff, 0xd8ecff, 0xd8ecff), flat: 0xc4e0ff, glow: true }; mats[VOID] = { r: R(0x07070a, 0x07070a, 0x07070a, 0x07070a), flat: 0x07070a };
mats[MOSS] = { r: R(0x7f8c4c, 0x5a6636, 0x3c4526, 0x262c19) }; mats[HAND] = { r: R(0x9c8f78, 0x746856, 0x4b4338, 0x2e2a24) }; mats[BOOT] = { r: R(0x5a4c40, 0x40352d, 0x2a231e, 0x1a1613) }; mats[SCRATCH] = { r: R(0xd8dcda, 0xb0b6b4, 0x767c7c, 0x4a4e50) }; mats[IVY] = { r: R(0x5c7a44, 0x42582f, 0x2c3b21, 0x1c2616) };

/** 閂をどう持つか：肩に渡す・両手で握って振る・前に構える・頭の上へ外す。 */
type Bar = 'yoke' | 'club' | 'front' | 'high' | 'crutch';
interface Look { g: Rig; bar: Bar; /** 剣を抜いているか（閂を両手で使う間は、腰へ下げる）。 */ sword: boolean; /** 屍衣のなびき。 */ blow: number }
function pose(p: string, f: number): Look {
  const o = (g: Rig, bar: Bar = 'yoke', sword = true, blow = g.sway): Look => ({ g, bar, sword, blow });
  switch (p) {
    case 'chain': { // 両端を跳ね上げてから肘を伸ばし、鎖を前に振り出す。
      const y = [-1.6, 1.6, 12.2, 10.5][f], z = [29.5, 37, 20.6, 15.4][f];
      return o(rig({ footR: [-4.6, -3.2, 0], footL: [4.6, [1, 1.2, 5.4, 5.4][f], 0],
        drop: [1.8, 0, 2.2, 3.1][f], lean: [0.15, -0.22, 0.32, 0.38][f], nod: [0.34, -0.25, 0.06, 0.22][f],
        handR: [-9.2, y, z], handL: [9.2, y, z], sway: [0.4, 1.3, -4.3, -2][f] }), 'front', false, [0, -1, 2, 1.6][f]);
    }
    case 'bash': { // 胸元に引き付け、後ろ足で蹴って前の膝に体重を移す。
      const y = [8, 5.2, 14, 10][f], z = [17, 19.4, 20.5, 16.6][f];
      return o(rig({ footR: [-4.1, [-3.2, -5.2, -4.6, -2][f], 0], footL: [4.1, [5.4, 5, 7, 6][f], 0],
        drop: [2.8, 4.2, 2.9, 3.6][f], lean: [0.19, -0.18, 0.47, 0.27][f], nod: [0.12, 0.24, 0.1, 0.28][f],
        handR: [-7.8, y, z], handL: [7.8, y, z], sway: [-0.6, -1.5, 3.6, 0.2][f] }), 'front', false);
    }
    case 'attack': { // 剣の片手の薙ぎ。閂は肩に渡したまま、胴のひねりで一緒に回る
      const g = rig({ footR: [-3.2, [-2, -3.4, -4.4, -4.4][f], 0], footL: [3.2, [2.4, 1.6, 6.4, 6.6][f], 0], drop: [1, 1.8, 2.6, 2.6][f], sway: [0.4, 0, 3, 1.8][f], handL: [12, -1.4, 26.6] });
      if (f === 0) { g.handR = [-9.4, 0.6, 21]; g.dir = [-0.6, -0.3, 0.74]; g.twist = -0.4; } else if (f === 1) { g.handR = [-9, -4.6, 23]; g.dir = [-0.5, -0.8, 0.34]; g.twist = -0.8; g.lean = -0.02; } else if (f === 2) { g.handR = [-1.6, 10.4, 18]; g.dir = [0.24, 0.96, -0.06]; g.twist = 0.35; g.lean = 0.3; } else { g.handR = [5.4, 7.4, 16.4]; g.dir = [0.92, 0.16, -0.3]; g.twist = 0.85; g.lean = 0.24; }
      g.edge = [1, 0.2, 0]; return o(g); }
    case 'crouch': return o(rig({ drop: 4, lean: 0.4, footR: [-3.8, -5.4, 0], footL: [3.4, 4.4, 0], handR: [-8.6, -3.6, 15], dir: [0.12, 0.97, 0.1], edge: [0, 0, 1], handL: [11.6, 1, 24], twist: -0.55, sway: -0.6 }));
    case 'run': return o(rig({ drop: 3.6, lean: 0.62, footR: [-3, f ? 5.6 : -6, f ? 0 : 1.6], footL: [3, f ? -6 : 5.6, f ? 1.6 : 0], handR: [-3.6, 11.4, 18], dir: [0.06, 1, -0.06], edge: [0, 0, 1], handL: [11.4, 0, 25], twist: 0.25, sway: 4 }));
    case 'chop': return o(heavySwing('chop', f), 'club', false);
    case 'sweep': return o(heavySwing('sweep', f), 'club', false);
    case 'guard': return o(rig({ drop: 2.4, lean: 0.06, footR: [-4, -2, 0], footL: [4, 3, 0], handR: [-7.4, 7.6, 21], handL: [7.6, 8.2, 19.6], dir: [0, 0, 1] }), 'front', false);
    case 'slam': { // 剣を床へ立て、夜の祈りの形に膝をつく
      if (f < 2) return o(rig({ drop: 0.6 - f, lean: -0.06 - f * 0.14, handR: [-1, 6 - f * 2, 26 + f * 5], handL: [0.6, 6.4 - f * 2, 28 + f * 5], dir: [0, 0.05, -1], edge: [1, 0, 0], nod: -0.2 * f, sway: 0.4 }));
      return o(rig({ kneel: true, drop: 8, lean: 0.3, nod: 0.5, handR: [-0.7, 8.8, 17.4], handL: [0.8, 8.8, 19], dir: [0, 0.04, -1], edge: [1, 0, 0], sway: f === 2 ? 2.4 : 0.6 })); }
    case 'heave': return o(rig({ drop: f ? 0 : 1.6, lean: f ? -0.2 : 0, nod: -0.3, handR: [-6.4, f ? 0 : 3, f ? 37 : 30], handL: [6.4, f ? 0 : 3, f ? 37 : 30], footR: [-4.2, -1, 0], footL: [4.2, 1.6, 0], sway: f ? 2 : 0.4 }), 'high', false);
    case 'kneel': return o(rig({ kneel: true, drop: 8.4, lean: 0.44, nod: 0.6, handR: [-3, 9.4, 17], handL: [-2.4, 9.8, 21], dir: [0.06, 0.1, 1], edge: [1, 0, 0] }), 'crutch', false);
    case 'stagger': return o({ ...reel(f), handL: [12, -2, 23 - f * 3], handR: [-11, 0, 15] });
    case 'down':
      if (f < 2) return o(rig({ kneel: true, drop: 9.6, lean: f ? 0.05 : 0.31, nod: f ? -0.1 : 0.3,
        handR: [-7, f ? 0 : 4, 11], dir: [-0.2, 0.22, -0.94], handL: [5, f ? 2 : 6, 12] }));
      return o(rig({ handR: [-9, 0.6, 12], dir: [-0.1, 0.1, -0.98], handL: [8, 0.6, 12] }));
    default: { const g = rig({ lean: 0.14, nod: 0.12, footR: [-2.8, 0, 0], footL: [2.8, 0, 0], handL: [12, -1.4, 26] }); stride(g, f, 5); const s = Math.sin((f / 4) * 6.2832); g.handR = [-8.4, -1 + s * 1.6, 13]; g.dir = [-0.24, -0.62, -0.74]; g.edge = [0, -0.6, 0.6]; g.twist *= 0.6; return o(g); }
  }
}

export const FIRSTKEEPER: BossArt = {
  r: 1.8, half: 34, height: 60, span: { run: 36, chop: 36, sweep: 37 }, mats, n: { walk: 4, attack: 4, crouch: 1, run: 2, chain: 4, bash: 4, chop: 4, sweep: 4, guard: 1, slam: 4, heave: 2, kneel: 1, stagger: 2, down: 3 }, laid: 16,
  make(m, p, f) {
    const { g, bar, sword, blow } = pose(p, f), b = new Body(m, g, { hip: 15, waist: 17.4, sho: 25.4, head: 28.4, wide: 6.6 }), kneel = !!g.kneel;
    b.legs({ thigh: 2.3, shin: 1.8, mat: MAIL2, low: PLATE2, boot: BOOT, foot: 2.1, hipX: 2.5 });
    for (const s of [-1, 1]) { const ft = s < 0 ? g.footR : g.footL; if (!kneel) { m.cap(s < 0 ? Part.LegR : Part.LegL, [ft[0], ft[1] + 0.5, ft[2] + 7.6], [ft[0], ft[1] + 0.8, ft[2] + 3.4], 2.1, PLATE); m.ell(s < 0 ? Part.LegR : Part.LegL, [ft[0] + s * 0.4, ft[1] * 0.6 + 1.8, 8.6 + ft[2] * 0.6], 2.1, 1.9, 1.9, PLATE); } }
    // 鎖帷子の長い裾。脚の動きで割れる。
    { const top = 15.4 - g.drop, z0 = Math.max(0.6, top - 9.6); m.fill(Part.Body, [-9, -9, z0], [9, 11, top + 1], (x, y, z) => { const q = (top - z) / 9.6, sw = (y > 0 ? Math.max(g.footL[1], g.footR[1]) : Math.min(g.footL[1], g.footR[1])) * 0.34 * Math.max(0, q), yy = y - sw * (y > 0 ? 1 : 1) - (kneel && y > 0 ? q * 3 : 0), d = Math.hypot(x / (5.6 + q * 1.8), yy / (4.2 + q * 1.4)); if (d > 1 || (d < 0.7 && q > 0.1) || q > 0.94 + hsh(x * 0.7, y * 0.7, 0, 2) * 0.1) return 0; if (Math.abs(x) < 0.6 && q > 0.3 && y > 0) return 0; return (Math.floor(x * 1.7) + Math.floor(z * 1.7)) % 2 ? MAIL : MAIL2; }); }
    // 胴：鎖帷子に、すり減った胸の板。屍衣を巻いた帯が、斜めに何度も渡る。
    b.barrel(14.6, 26.6, (k) => [5.2 + Math.sin(k * 2.6) * 1.8, 3.9 + Math.sin(k * 2.4) * 0.9], (x, y, z) => { const w = z * 0.9 + x * 0.55, w2 = z * 0.9 - x * 0.62; if (z < 22 && (Math.abs((((w % 5) + 5) % 5) - 2.5) < 0.62 || Math.abs((((w2 % 7) + 7) % 7) - 3.5) < 0.6)) return hsh(x, y, z, 2) < 0.2 ? SHROUD2 : SHROUD; if (y > 0 && z > 19.4 && Math.abs(x) < 5) return Math.abs(x) < 0.4 ? PLATE2 : hsh(x * 0.6, 0, z * 0.6, 4) < 0.14 ? PLATE2 : PLATE; return (Math.floor(x * 1.7) + Math.floor(z * 1.7)) % 2 ? MAIL : MAIL2; });
    b.barrel(14.6, 16.4, () => [5.9, 4.7], S.HIDE); m.ell(Part.Body, b.T([0, 4.6, 15.6]), 1.2, 0.8, 1.2, BANDS);
    // 腰の鍵束。どれも、もう合う錠がない。
    { const q = b.T([4.8, 3.4, 15]), c: V3 = [q[0] + 0.6, q[1] + 0.4 - g.sway * 0.4, q[2] - 3]; m.cap(Part.Extra, q, c, 0.4, BANDS, true); for (let i = 0; i < 3; i++) { const e: V3 = [c[0] + (i - 1) * 1.1, c[1] - g.sway * 0.3, c[2] - 3.6]; m.cap(Part.Extra, c, e, 0.42, i === 1 ? S.BRONZE : S.RUST, true); m.cap(Part.Extra, e, add(e, [0.9, 0, 0]), 0.42, i === 1 ? S.BRONZE : S.RUST, true); } }
    // 屍衣：肩から背を覆い、地へ長く引く。裾は擦り切れ、下ほど土の色。
    m.fill(Part.Extra, [-13, -30, 0], [13, 4, 28 - g.drop * 0.6], (x, y, z) => {
      const sh = b.T([0, -3, 25.4]), q = (sh[2] - z) / sh[2]; if (q < 0 || q > 1) return 0;
      const w = 6 + q * 3.6 + Math.sin(x * 0.4 + 1) * 0.3, fold = Math.sin(x * 1.25 + q * 1.6) * (0.3 + q * 0.9), at = sh[1] - 1.2 - q * 2 - blow * q * q * 3 - (q > 0.86 ? (q - 0.86) * 34 : 0) + fold - (kneel ? q * 3 : 0), cx = sh[0] + Math.sin(q * 3) * blow * 0.4, th = q > 0.86 ? 3.4 : 0.95;
      if (Math.abs(x - cx) > w || y > at + th || y < at - th || y < at - 0.95 - (q > 0.86 ? 2.4 : 0)) return 0;
      const rag = hsh(x * 0.5, 0, 1, 3); if (q > 0.7 && hsh(x * 0.55, 0, z * 0.28, 7) < (q - 0.7) * 1.1) return 0; if (Math.abs(x - cx) > w - 0.8 && hsh(0, 0, z * 0.5, 5) < 0.3) return 0;
      return q > 0.62 + rag * 0.2 || Math.sin(x * 1.25 + q * 1.6) < -0.62 ? SHROUD2 : SHROUD;
    }, true);
    b.torso([-8.6, -5.4, 22.6], [8.6, 5.4, 28], (x, y, z) => { const k = (28 - z) / 5.4, w = 3 + k * 5.4, d = 3.6 + k * 1.7, e = Math.hypot(x / w, y / d); if (e > 1 || e < 0.62 || z < 23.4 + hsh(x * 0.7, y * 0.7, 0, 9) * 1.8) return 0; return Math.sin(Math.atan2(y, x) * 11 + z) < -0.5 ? SHROUD2 : SHROUD; }, Part.Extra);
    // 前にも一筋、胸から膝下へ屍衣が垂れる。
    { const a = b.T([0, 5.4, 24]), ff = Math.max(g.footL[1], g.footR[1], 0) * 0.45, top = a[2]; m.fill(Part.Extra, [-5, -4, 2], [5, 18, top], (x, y, z) => { const q = (top - z) / (top - 3), w = 1.7 + q * 0.7, at = a[1] + (z < 15 ? ff * (15 - z) / 12 + 0.6 : 0) - (kneel ? 0 : 0) + (a[1] - 5.4) * -0.55 * q + 0.4 + Math.sin(x * 1.6 + q * 4) * 0.35, cx = 1.2 + Math.sin(q * 5) * 0.5; if (Math.abs(x - cx) > w || Math.abs(y - at) > 0.9 || (q > 0.8 && hsh(x * 0.7, 0, 0, 4) < (q - 0.8) * 4)) return 0; return q > 0.8 || Math.sin(x * 1.8) < -0.6 ? SHROUD2 : SHROUD; }, true); }
    // 腕。右は剣、左は閂の形に曲がったまま。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.ArmR : Part.ArmL, h = s < 0 ? g.handR : g.handL, el = b.arm(s, { up: 2, fore: 1.6, mat: MAIL, low: PLATE, hand: HAND, fist: 1.5, out: bar === 'yoke' && s > 0 ? 2.6 : 1.4 }); m.ell(part, b.T([s * 7.2, 0, 25]), 3, 2.9, 2.3, (x, y, z) => (z > b.T([0, 0, 26])[2] && hsh(x, y, 0, 3) < 0.5 ? MOSS : PLATE)); m.cap(part, lerp3(el, h, 0.3), lerp3(el, h, 0.5), 1.95, SHROUD); m.cap(part, lerp3(el, h, 0.52), add(lerp3(el, h, 0.55), [s * 0.6, -1 - g.sway, -4.6]), 0.55, SHROUD, true); }
    // 兜：平らな頂の古い大兜。十字の覗き穴。明けない夜を数えた傷が、額から頬まで。
    b.head([-4, -4.4, 26.6], [4, 4.8, 35.6], (x, y, z) => { const k = (z - 26.6) / 9, w = 3.5 - Math.abs(k - 0.45) * 0.5, d = 3.9 - Math.abs(k - 0.4) * 0.6; if (Math.abs(x / w) ** 2.4 + Math.abs(y / d) ** 2.4 > 1) return 0; if (z > 34.6) return hsh(x * 0.8, y * 0.8, 0, 8) < 0.42 ? MOSS : PLATE; if (y > 1) { if (Math.abs(z - 31.6) < 0.62 && Math.abs(x) < 2.9) return VOID; if (Math.abs(x) < 0.5 && z > 28.4 && z < 34) return z > 31 && z < 32.2 ? VOID : S.BRONZE; if (Math.abs(z - 32.9) < 0.4 || Math.abs(z - 30.3) < 0.35) return PLATE2; if (z < 30 && Math.abs(x) > 0.9 && Math.abs(((x * 1.5 + 9) % 1.5) - 0.75) < 0.32 && z > 27.8) return VOID; } if (Math.abs(((Math.atan2(y, x) * 6 + 40) % 1.4) - 0.7) < 0.24 && z > 30.4 && z < 34.2 && hsh(x, y, 0, 1) < 0.7) return SCRATCH; return z < 27.4 ? PLATE2 : PLATE; });
    for (const s of [-1, 1]) m.ell(Part.Head, b.H([s * 1.5, 3.9, 31.6]), 0.72, 0.7, 0.55, EYE);
    // 閂：鉄の帯を締めた樫の角材。両端に鎖。
    const beam = (c: V3, d: V3, half: number, off = 0): void => {
      const u = norm(d), A = b.hold(c, u, Math.abs(u[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1], bar === 'club' ? Part.ItemR : Part.ItemL);
      A.slab(off - half, off + half, 1.5, (t) => (Math.abs(t - off) > half - 0.5 ? [-1.2, 1.2] : [-1.6, 1.6]), (t, q, v) => { const e = Math.abs(t - off); if (Math.abs((e % 7) - 5.6) < 0.8) return Math.abs(q) < 0.4 && Math.abs(v) > 1 ? S.RUST : BANDS; return q > 1 && hsh(t * 0.6, v, 0, 5) < 0.4 ? MOSS : Math.abs(((q * 1.7 + 6) % 1.6) - 0.8) < 0.22 || hsh(t * 0.3, q, v, 3) < 0.16 ? OAK2 : OAK; });
      for (const s of [-1, 1]) { const e = A.at(off + s * (half - 1.4), -1.4), n = p === 'chain' && f >= 2 ? 1 : bar === 'club' ? 2 : 4; b.line([e, add(e, [0, -g.sway * 0.5, -n]), add(e, [s * 0.3, -g.sway * 1.1, -n * 1.9])], 0.6, (i) => (i % 2 ? BANDS : S.RUST), Part.Extra); m.disk(Part.Extra, add(e, [s * 0.3, -g.sway * 1.1, -n * 1.9 - 1.6]), [0, 1, 0], 1.7, 1, (_x, _y, _z, rr) => (rr > 0.5 ? BANDS : 0)); }
    };
    if (bar === 'yoke') { const c = b.T([0, -3.4, 26.6]), e = b.T([10, -3.4, 26.9]); beam(c, [e[0] - c[0], e[1] - c[1], e[2] - c[2]], 19); for (const s of [-1, 1]) { const q = b.T([s * 4.4, -3.2, 26.6]); m.cap(Part.Extra, q, b.T([s * 3.6, 3.6, 24]), 0.6, S.CORD, true); } b.line([b.T([-9, -3.6, 25.6]), b.T([-9.4, -4.2, 22.4]), b.T([-9, -4.4, 19.4])], 0.7, (i) => (i % 3 ? IVY : MOSS)); b.line([b.T([5.4, -4, 25.4]), b.T([5.9, -4.8, 21]), b.T([5.2, -5, 17])], 0.7, (i) => (i % 3 ? IVY : MOSS)); }
    else if (bar === 'club') beam(g.handR, g.dir, 18, 10);
    else if (bar === 'front') { const d = add(g.handL, mul(g.handR, -1)); beam(add(lerp3(g.handR, g.handL, 0.5), [0, 1.2, 0]), d, 19); }
    else if (bar === 'high') beam(add(lerp3(g.handR, g.handL, 0.5), [0, 0, 1.6]), [1, 0, 0], 19);
    else beam([g.handR[0], g.handR[1], 17], g.dir, 17, 1.6);
    if (bar !== 'yoke') for (const s of [-1, 1]) { const h = s < 0 ? g.handR : g.handL; m.ell(s < 0 ? Part.ArmR : Part.ArmL, add(h, [0, bar === 'front' ? 2.4 : 0.6, bar === 'high' ? 1.4 : 0]), 1.8, 1.8, 1.7, HAND); }
    // 剣：研ぎ減って細くなった、昔の形の長剣。
    const blade = (o: V3, d: V3, e: V3, part: Part): void => { const a = b.hold(o, d, e, part); a.rod(-3.4, 1, 0.8, S.HIDE); a.ball(-4, 0, 1.4, S.BRONZE); a.rod(1.4, 1.4, 0.95, BANDS, -4, 4); a.slab(2, 25, 0.66, (t) => { const q = (t - 2) / 23, h = 1.7 - q * 0.5 - (q > 0.88 ? (q - 0.88) * 8 : 0), n = Math.abs(t - 13.4) < 0.7 || Math.abs(t - 18.6) < 0.5 ? 0.7 : 0; return [-h, h - n]; }, (t, u) => (Math.abs(u) < 0.45 && t < 20 ? S.DARK : u > 0 ? S.EDGE : hsh(t, u, 0, 2) < 0.12 ? S.RUST : S.STEEL)); };
    if (sword) blade(g.handR, g.dir, g.edge, Part.ItemR); else if (p !== 'kneel') blade(b.T([6.4, 0.6, 17.4]), [0.1, -0.5, -0.86], [0, 0.86, -0.5], Part.Extra);
  },
};
