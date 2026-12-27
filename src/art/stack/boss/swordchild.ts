// 剣拾いの子（剣塚の底）。大人の肩の通らない穴から潜り、塚の剣を拾って売っていた。母の薬が六十枚で、まだ一本足りない（story.ts）。
// 輪郭：小さな体の背に、背丈の倍ある剣の束が孔雀の羽のように開く。扇の右寄りに、一本分だけ隙間がある。
// 足りないその一本は、拾う時に落ちて来た大剣で、いまも背から腹へ抜けている。剣にはどれも、値の札が結んである。
import { Part, add, hsh, type V3 } from '../kit';
import { ARM_MATS, Arm, S, mul, norm } from '../arms';
import { Body, R, reel, rig, stride, type BossArt, type Rig } from './body';

const SKIN = 32, SKIN2 = 33, TUNIC = 34, TUNIC2 = 35, HELM = 36, HELM2 = 37, VOID = 38, EYE = 39, TAG = 40, INK = 41, ROPE = 42, RAGS = 43, BL = 44, BL2 = 45, RUSTY = 46, STRAW = 47, DRY = 48;
const mats = ARM_MATS.slice();
mats[SKIN] = { r: R(0xc3b7a2, 0x9a8d7c, 0x6b6259, 0x423e3c) }; mats[SKIN2] = { r: R(0x8f8374, 0x6c6359, 0x4a4541, 0x2e2c2b) }; mats[TUNIC] = { r: R(0x8e6e44, 0x6b5233, 0x483825, 0x2c231a) }; mats[TUNIC2] = { r: R(0x6e5537, 0x523f2a, 0x382c1f, 0x221c16) };
mats[HELM] = { r: R(0xa4adb8, 0x747d8a, 0x4b525e, 0x2d323b) }; mats[HELM2] = { r: R(0x7f6655, 0x5b4a40, 0x3d332e, 0x25201e) }; mats[VOID] = { r: R(0x0b0b0d, 0x0b0b0d, 0x0b0b0d, 0x0b0b0d), flat: 0x0b0b0d }; mats[EYE] = { r: R(0xffd98a, 0xffd98a, 0xffd98a, 0xffd98a), flat: 0xffd98a, glow: true };
mats[TAG] = { r: R(0xf2e6c4, 0xd4c69f, 0x998c70, 0x625947) }; mats[INK] = { r: R(0x4a3c30, 0x3a2f27, 0x29221d, 0x1b1714) }; mats[ROPE] = { r: R(0xb79c66, 0x907748, 0x635032, 0x3c3122) }; mats[RAGS] = { r: R(0x7d8a86, 0x5c6765, 0x3e4646, 0x272c2d) };
mats[BL] = { r: R(0xd9e2ec, 0x9fadbe, 0x65717f, 0x3b434e) }; mats[BL2] = { r: R(0xa3a9ad, 0x767c82, 0x4d5259, 0x2f3338) }; mats[RUSTY] = { r: R(0x9a6242, 0x714630, 0x4c3023, 0x2f201a) }; mats[STRAW] = { r: R(0xb79a5a, 0x8d7544, 0x60502f, 0x3b3220) }; mats[DRY] = { r: R(0x6e2a26, 0x4f1f1d, 0x351615, 0x210f0f) };

interface Pull { g: Rig; /** 扇の開き（0 で束、1 で全開）。 */ open: number; /** 扇の倒れ（正で前へ）。 */ tip: number; /** 束に残っている剣の割合。 */ left: number; /** 右手の大剣。 */ d: V3; e: V3; back: number }
function pose(p: string, f: number): Pull {
  const o = (g: Rig, d: V3, e: V3 = [1, 0, 0], open = 0.8, tip = 0, left = 1, back = 5): Pull => ({ g, d, e, open, tip, left, back });
  switch (p) {
    // 背丈より長い剣を、体ごと投げ出すように突く。
    case 'attack': { const g = rig({ footL: [2.2, [1.6, 0.8, 6, 5.4][f], 0], footR: [-2.2, [-2, -3.4, -5, -4][f], [0, 0, 0.8, 0][f]], drop: [0.6, 1.6, 1.8, 1.4][f], twist: [-0.4, -0.7, 0.4, 0.3][f], lean: [0.04, -0.1, 0.46, 0.34][f], handR: ([[-6, -3, 13], [-6.4, -6.6, 14], [-2.4, 13, 12], [-2.6, 11.4, 10.6]] as V3[])[f], handL: ([[-1, 5, 13], [-3, 2, 14], [1.4, 9, 12], [1, 8, 11]] as V3[])[f] });
      return o(g, norm(([[0.24, 0.95, 0.12], [0.18, 0.97, 0.1], [0.04, 0.99, -0.02], [0.06, 0.98, -0.14]] as V3[])[f]), [0, 0, 1], [0.7, 0.45, 1, 0.9][f], [0, -0.1, 0.1, 0.1][f]); }
    // 束をほどき、残らず放り上げる。
    case 'chop': { const g = rig({ footL: [2.6, 1.4, 0], footR: [-2.6, -1, 0], drop: [1.4, 2.6, -0.6, 0][f], lean: [0.2, 0.34, -0.26, -0.14][f], handR: ([[-6, 5, 9], [-5, 6, 7], [-8, 1, 27], [-8.4, 2, 24]] as V3[])[f], handL: ([[6, 5, 9], [5, 6, 7], [8, 1, 27], [8.4, 2, 24]] as V3[])[f] });
      return o(g, f < 2 ? [-0.7, 0.5, -0.4] : [-0.34, 0.1, 0.93], [0, 0, 1], [0.5, 0.2, 1.2, 1.2][f], [0.1, 0.2, -0.1, -0.1][f], [1, 1, 0.4, 0.3][f], 3); }
    // 抱きしめるように腕を開き、剣を呼び戻す。
    case 'guard': case 'rise': return o(rig({ lean: -0.16, footL: [2.8, 1, 0], footR: [-2.8, 0, 0], handR: [-11, 4, 17], handL: [11, 4, 17] }), [-0.62, 0.1, 0.78], [0, 1, 0], 1.25, -0.12, 0.34, 4);
    // 大剣に振り回されて、輪になって回る。
    case 'sweep': { const g = rig({ footL: [3, [1, 0, 2, -1][f], 0], footR: [-3, [-1, -2, 1, 2][f], 0], drop: [0.6, 1.2, 0.6, 0.6][f], twist: [-0.7, -1.2, 0.6, 1.2][f], lean: [0, -0.06, 0.16, 0.1][f], handR: ([[-8, 0, 14], [-8, -5, 15], [2, 10, 13], [8, 5, 12.6]] as V3[])[f], handL: ([[-3, 5, 13], [-5, 0, 14], [5, 8, 12], [9, 1, 12]] as V3[])[f] });
      return o(g, norm(([[-0.9, -0.2, 0.1], [-0.6, -0.8, 0.14], [0.5, 0.86, 0], [0.98, -0.1, -0.06]] as V3[])[f]), [0, 0.2, 1], [0.9, 0.8, 1.25, 1.25][f]); }
    case 'run': { const s = Math.sin((f / 4) * 6.2832), g = rig({ drop: 1.6, lean: 0.62, footL: [2, s * 6, Math.max(0, s) * 2], footR: [-2, -s * 6, Math.max(0, -s) * 2], handR: [-6.4, 5, 9], handL: [5.6, 7, 10] }); return o(g, norm([-0.1, 0.96, -0.2]), [1, 0, 0], 0.35, -0.5, 1, 6); }
    case 'stagger': return o(reel(f, { handR: [-7.6, 1, 8], handL: [7, 1, 13], footL: [2.8, 2, 0], footR: [-2.8, -2, 0] }), norm([-0.6, -0.3, -0.5]), [0, 1, 0], 0.7, 0.2);
    case 'down': return o(rig({ handR: [-8, 1, 10], handL: [7, 2, 11], footL: [2.2, 0, 0], footR: [-2.2, 0, 0] }), norm([-0.7, 0.1, 0.4]), [0, 1, 0], 1.2, 0, 0.7);
    // 歩く：剣は重く、切っ先を引きずる。
    default: { const s = Math.sin((f / 4) * 6.2832), g = rig({ lean: 0.2, footR: [-2, 0, 0], footL: [2, 0, 0] }); stride(g, f, 3, 1.6); g.handR = [-6.6, -1 - s, 10.4]; g.handL = [5.6, 4 + s * 1.4, 12]; return o(g, norm([-0.34, -0.86, -0.36]), [1, 0, 0.3], 0.8 + s * 0.05, 0.02 * s, 1, 4); }
  }
}
/** 値の札。紐で下がり、面に墨の点が三つ。 */
function tag(b: Body, part: Part, at: V3, side: number): void { const c = add(at, [side * 0.7, 0.9, -3]); b.line([at, add(c, [0, 0, 1.6])], 0.45, ROPE, part); b.m.fill(part, [c[0] - 1.5, c[1] - 0.6, c[2] - 2], [c[0] + 1.5, c[1] + 0.6, c[2] + 1.9], (x, y, z) => (Math.abs(x - c[0]) > 1.3 || Math.abs(y - c[1]) > 0.45 || z - c[2] > 1.7 - Math.abs(x - c[0]) * 0.8 ? 0 : y > c[1] && Math.abs(((z - c[2] + 5) % 1.4) - 0.7) < 0.28 && Math.abs(x - c[0]) < 0.8 ? INK : TAG), true); }
const u0 = (t: number): number => (Math.floor(t * 2) % 2) * 0.03;
/** 一本ずつ形の違う拾い物の剣。柄を o に、刃を d へ。 */
function blade(b: Body, part: Part, o: V3, d: V3, e: V3, len: number, i: number, k = 1): Arm {
  const a = new Arm(b.m, part, o, d, e), kind = i % 5, m = i % 3 === 0 ? BL2 : BL, w = (1.05 + (i % 4) * 0.22) * k; a.rod(-3.4 * k, 0.6, 0.7 * k, i % 2 ? S.HIDE : RAGS); a.ball(-3.9 * k, 0, 1.05 * k, kind === 1 ? S.BRONZE : S.DARK); a.rod(1, kind === 2 ? 2.2 : 1, 0.72 * k, kind === 1 ? S.BRONZE : S.DARK, 0, 3 * k); a.rod(1, kind === 2 ? 2.2 : 1, 0.72 * k, kind === 1 ? S.BRONZE : S.DARK, 0, -3 * k);
  a.slab(1.6, len, 0.6 * Math.max(1, k * 0.9), (t) => { const q = (t - 1.6) / (len - 1.6), h = q < (kind === 3 ? 0.62 + u0(t) : 0.82) ? w * (1 - q * 0.25) : kind === 3 ? 0 : w * 0.8 * (1 - (q - 0.82) / 0.18) + 0.2; return h > 0 ? [-h, kind === 4 && q > 0.3 && q < 0.42 ? h * 0.4 : h] : null; }, (t, u) => (Math.abs(u) < w * 0.32 && t < len * 0.75 ? S.STEEL : hsh(t * 0.6, u, i, 4) < (i % 3 === 0 ? 0.4 : 0.14) ? RUSTY : m)); return a;
}

export const SWORDCHILD: BossArt = {
  r: 2.05, half: 34, height: 58, span: { run: 36, attack: 44, sweep: 39, down: 35 }, mats, n: { walk: 4, run: 4, attack: 4, chop: 4, sweep: 4, guard: 1, rise: 1, stagger: 2, down: 3 }, laid: 18,
  make(m, p, f) {
    const { g, open, tip, left, d, e, back } = pose(p, f), b = new Body(m, g, { hip: 8.6, waist: 11, sho: 17, head: 20.4, wide: 4.6 });
    // 裸足の細い脚。片方だけ、大人の長靴。
    b.legs({ thigh: 1.35, shin: 1.1, mat: SKIN2, low: SKIN, boot: SKIN2, foot: 1.6, hipX: 1.9 }); m.cap(Part.LegL, add(g.footL, [0, 0, 6]), add(g.footL, [0, 0.2, 1.8]), 2, S.HIDE); m.cap(Part.LegL, add(g.footL, [0, 0, 1.6]), add(g.footL, [0.4, 3.6, 1.4]), 1.7, S.HIDE); m.ell(Part.LegL, add(g.footL, [0, 0, 6.2]), 2.4, 2.4, 0.9, S.DARK);
    // 大人の胴着を一枚着て、縄で締めている。裾は膝の下まで。
    b.torso([-7, -6, 3.4], [7, 6, 18.4], (x, y, z) => {
      const k = (z - 3.4) / 15, q = Math.atan2(x, y + 0.01), w = z < 11 ? 5.5 - k * 3.4 : 3.8 + (k - 0.5) * 2.6, hem = 3.8 + hsh(Math.round(q * 3), 0, 1, 5) * 2.2; if (z < hem) return 0; const r = Math.hypot(x, y * 1.12) + Math.sin(q * 8) * 0.25; if (r > w) return 0; if (r < w - 1.6 && z < 10) return 0;
      if (Math.abs(z - 10.8) < 0.8) return (Math.floor(q * 4 + z) & 1) === 0 ? ROPE : S.CORD; if (y > 0 && Math.abs(x - 0.6) < 1.7 && z > 11.6 && z < 15.4) return DRY; if (y > 0 && Math.abs(x - 0.4) < 1 && z > 5 && z < 11) return DRY; return Math.abs(((q * 3.2 + 40) % 1) - 0.5) < 0.12 ? TUNIC2 : hsh(x * 0.6, y * 0.6, z * 0.5, 6) < 0.16 ? STRAW : TUNIC;
    });
    // 頭には大きすぎる兜。縁の下の暗がりに、目だけ。
    b.hball([0, 0.4, 21.6], 2.5, 2.5, 2.4, (_x, y) => (y > 0.9 ? VOID : SKIN2)); b.head([-5, -5, 21], [5, 5.6, 28], (x, y, z) => { const r = Math.hypot(x, y - 0.1), dome = Math.hypot(r / 4.1, (z - 22.4) / 4.6); if (y > 1.4 && Math.abs(x) < 2.7 && z < 24.6 && z > 20) return y > 2.6 || dome > 1 ? 0 : VOID; if (z > 22.2 && dome < 1 && dome > 0.6) return Math.abs(x) < 0.6 ? S.STEEL : x > 1.4 && x < 2.6 && z < 25.4 && y > 0 ? HELM2 : hsh(x * 0.6, y * 0.6, z * 0.6, 3) < 0.2 ? HELM2 : HELM; return z < 23 && r < 5.2 && r > 2.4 ? (r > 4.6 ? S.STEEL : HELM) : 0; }); b.eyes(1.2, 2.9, 22.6, EYE); b.hcap([0, 2.8, 19.4], [0, 2.4, 19], 0.9, SKIN);
    for (const s of [-1, 1]) b.hcap([s * 2.6, 0.6, 21], [s * 1.2, 2.4, 18.4], 0.45, ROPE);
    // 扇：背の縄の束から開く剣。中ほどより右に、一本分の隙間。
    const c = b.T([0, -4.4, 13.6]), N = 15, gap = 9; b.m.ell(Part.Extra, c, 3.6, 2.6, 2.6, (x, y, z) => (Math.floor(x * 1.2 + z * 0.8 + y + 60) % 2 ? ROPE : S.CORD));
    for (let i = 0; i < N; i++) {
      if (i === gap || hsh(i, 3, 0, 8) > left) continue; const a = ((i - (N - 1) / 2) / ((N - 1) / 2)) * (0.32 + open * 1.18), layer = (i % 3) - 1, y0 = -1.4 - layer * 1.1, lay = tip + g.lean * 0.8, dz = Math.cos(a), dir: V3 = norm([Math.sin(a), -0.24 + dz * Math.sin(lay) - layer * 0.08, dz * Math.cos(lay) + 0.05]), len = 25 + (i % 4) * 2.8 + (i % 2) * 2.2 - Math.abs(a) * 2.4;
      // 柄を外へ向けて差してある（売り物は、握りを客に見せる）。五本に一本は、逆さに刃が立つ。
      const out = i % 5 !== 4, e3: V3 = [Math.cos(a), 0, -Math.sin(a)], root = add(c, [0, y0, 0]), bl = out ? blade(b, Part.Extra, add(root, mul(dir, len - 2)), mul(dir, -1), e3, len - 5, i, 1.12) : blade(b, Part.Extra, add(root, mul(dir, 3.6)), dir, e3, len, i); if (i % 2 === 0) tag(b, Part.Extra, bl.at(1.2, (a > 0) === out ? -3 : 3, 0.4), a > 0 ? 1 : -1);
    }
    for (const s of [-1, 1]) b.line([b.T([s * 2.6, -4, 11]), b.T([s * 3.4, 0.8, 17.4]), b.T([s * -1.6, 3.9, 11.6])], 0.7, (i) => (i % 2 ? ROPE : S.CORD), Part.Extra);
    // 背から腹へ抜けた一本。札には、いちばん高い値。
    { const o = b.T([1.4, -9.6, 20.6]), t = b.T([0, 9.4, 7.6]), v: V3 = [t[0] - o[0], t[1] - o[1], t[2] - o[2]]; const a = blade(b, Part.ItemL, o, norm(v), [1, 0, 0], Math.hypot(...v), 1, 1.15); tag(b, Part.ItemL, a.at(1.6, 3.2, 0), 1); m.ell(Part.ItemL, b.T([0.6, 4.4, 11]), 1.4, 0.8, 1.4, DRY); }
    // 腕と、引きずる大剣。
    b.arm(-1, { up: 1.5, fore: 1.05, mat: TUNIC, low: SKIN, hand: SKIN, fist: 1.35, out: 1.6 }); b.arm(1, { up: 1.5, fore: 1.05, mat: TUNIC, low: SKIN, hand: SKIN, fist: 1.35, out: 1.6 });
    { const o = add(g.handR, mul(d, back - 3.4)); const a = blade(b, Part.ItemR, o, d, e, 29, 2, 1.45); tag(b, Part.ItemR, a.at(1.2, 3.6, 0), -1); tag(b, Part.ItemR, a.at(1.2, -3.6, 0), 1); }
  },
};
