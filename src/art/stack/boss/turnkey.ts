// 鍵を呑んだ牢番（砦の水牢の下）。「開けたら、出ていくだろう」と、牢の鍵を残らず呑んで死んだ（story.ts：腹に三十四本）。
// 輪郭：地に着くほど膨れた腹を、鉄の箍で締めている。細い手足、上へ反った長い首、裂けた口から最後の一本の大きな鍵が突き出る。
// 腹は縫い目が裂けて鍵の束が覗く。右手は鍵の輪の分銅、左手は手枷の付いた三本の鎖。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, Arm, S, mul, norm } from '../arms';
import { Body, R, reel, rig, stride, type BossArt, type Rig } from './body';

const SKIN = 32, SKIN2 = 33, VEIN = 34, SHIRT = 35, SHIRT2 = 36, HOOP = 37, KEY = 38, KEY2 = 39, GUT = 40, EYE = 41, VOID = 42, WET = 43, CAP = 44, LINK = 45, TOOTH = 46;
const mats = ARM_MATS.slice();
mats[SKIN] = { r: R(0xa3b0a6, 0x7a8880, 0x525f5b, 0x323c3b) }; mats[SKIN2] = { r: R(0x88978f, 0x63716c, 0x424e4c, 0x29312f) }; mats[VEIN] = { r: R(0x63607c, 0x4a4660, 0x322f44, 0x201e2d) }; mats[SHIRT] = { r: R(0x857d66, 0x635d4d, 0x433f36, 0x292722) }; mats[SHIRT2] = { r: R(0x5c5a4e, 0x44433a, 0x2e2e29, 0x1d1d1a) };
mats[HOOP] = { r: R(0x7a6a5c, 0x554941, 0x38302d, 0x211d1c) }; mats[KEY] = { r: R(0xe0b765, 0xb08a42, 0x755a2c, 0x46361c) }; mats[KEY2] = { r: R(0xa79a86, 0x7d7366, 0x534c46, 0x32302e) }; mats[GUT] = { r: R(0x7c3436, 0x582426, 0x39171a, 0x210e11) }; mats[EYE] = { r: R(0xe8f0b0, 0xe8f0b0, 0xe8f0b0, 0xe8f0b0), flat: 0xe4eca0, glow: true };
mats[VOID] = { r: R(0x0a090b, 0x0a090b, 0x0a090b, 0x0a090b), flat: 0x0a090b }; mats[WET] = { r: R(0x4a4f45, 0x353a33, 0x242824, 0x171a18) }; mats[CAP] = { r: R(0x5a4436, 0x413128, 0x2a211c, 0x1a1512) }; mats[LINK] = { r: R(0x8f8a84, 0x625e5c, 0x3f3d3e, 0x262527) }; mats[TOOTH] = { r: R(0xd8ceac, 0xb0a684, 0x7a725a, 0x4a4538) };

interface Pull { g: Rig; /** 鍵の輪の振れ。 */ fly: V3; /** 鎖の先。 */ out: V3; /** 腹の膨れ。 */ fat: number; back: number }
function pose(p: string, f: number): Pull {
  const o = (g: Rig, fly: V3 = [0, 0.1, -1], out: V3 = [1, -1, -8], fat = 1, back = 0): Pull => ({ g, fly, out, fat, back });
  switch (p) {
    // 鍵の輪を頭上で回し、横殴りに払う。
    case 'attack': { const g = rig({ footL: [4.4, [1.6, 1, 5, 5.4][f], 0], footR: [-4.4, [-1.6, -2, -3, -3.4][f], 0], drop: [0.8, 1.4, 2, 2.2][f], twist: [-0.4, -0.8, 0.2, 0.8][f], lean: [-0.04, -0.12, 0.18, 0.14][f], handR: ([[-13, -2, 28], [-11.4, -7, 30], [-4, 14.6, 20], [9, 13, 17]] as V3[])[f], handL: ([[12, 5, 17], [12, 6.4, 18], [12, -3, 17], [12.4, -5, 18]] as V3[])[f] });
      return o(g, ([[-0.8, -0.4, 0.5], [-0.3, -0.9, 0.5], [0.5, 0.9, -0.1], [0.96, 0.1, -0.1]] as V3[])[f], [1, -3, -8], 1, [0, -0.1, 0.1, 0.1][f]); }
    // 左の三本の鎖を肩まで引き、前へ放る。
    case 'chain': { const g = rig({ footL: [4.4, [1, -0.6, 6, 6][f], 0], footR: [-4.4, [-1.4, -2, -3.6, -3.6][f], 0], drop: [0.8, 1.6, 2, 1.6][f], twist: [0.5, 0.95, -0.6, -0.4][f], lean: [0, -0.14, 0.24, 0.1][f], handL: ([[13, -3, 23], [11, -8.6, 27], [5, 15.6, 21], [6, 13, 19]] as V3[])[f], handR: ([[-11, 6, 19], [-10.4, 9, 21], [-12.6, -4, 16], [-12.6, -3, 16]] as V3[])[f] });
      return o(g, [0, 0.2, -1], ([[3, -8, -4], [3, -13, 1], [0.6, 20, -2], [1, 17, -7]] as V3[])[f]); }
    // 腹を抱え、のけぞってから地へ落とす。
    case 'slam': { const g = rig({ drop: [0.4, -0.6, 4.6, 5][f], lean: [-0.16, -0.34, 0.4, 0.42][f], footL: [5, 3, 0], footR: [-5, -1, 0], handR: ([[-10, 8, 20], [-11, 5, 27], [-11, 11, 6], [-11.4, 11, 5]] as V3[])[f], handL: ([[10, 8, 20], [11, 5, 27], [11, 11, 6], [11.4, 11, 5]] as V3[])[f] }); return o(g, f < 2 ? [-0.4, -0.7, 0.5] : [-0.5, 0.8, -0.3], f < 2 ? [2, -5, -8] : [3, 6, -4], [1.05, 1.16, 0.92, 0.95][f], [-0.2, -0.5, 0.5, 0.5][f]); }
    case 'guard': return o(rig({ drop: 1.6, lean: 0.1, handR: [-6.4, 10.4, 26], handL: [6.4, 10.4, 26] }), [0.2, 0.3, -1], [-0.6, 2, -9], 1.06, -0.5);
    // 格子を吊る鎖を左肩で引き上げ、拳を落とす。右の鍵は低く下がったまま。
    case 'grab': return o(rig({
      handL:[[12.6,8,24],[8,4,40],[8.5,16,14],[12,14,12]][f] as V3,
      handR:[-13,[-2,-5,1,3][f],[19,21,18,17][f]], twist:[0.14,0.51,-0.28,-0.12][f],
      drop:[1,0.2,4.3,4][f], lean:[0.03,-0.17,0.36,0.41][f],
      footL:[5.5,4.4,0], footR:[-4.6,-3,0],
    }), [-0.48,0,-1], [[3,0,11],[2,-1,12],[3,0,18],[0,1,7]][f] as V3, f<2?0.94:1.02);
    // 最後に一つ残る開いた房へ、鍵束を差し向ける。左は鉄鎖を手繰って締める。
    case 'lock': return o(rig({
      handR:[[-9,7,21],[-4,14.6,24],[-2,14,23],[-4,12,17]][f] as V3,
      handL:[[9,9,17],[14,2,19],[8,12,18],[7,10,13]][f] as V3,
      footL:[5,-2,0], footR:[-5,[1,2,6,5][f],0],
      lean:[0.1,0,0.17,0.2][f], twist:[-0.21,0.26,0.52,0.3][f], drop:[1,0.7,2.4,3][f],
    }), [[-0.45,0.8,0.04],[0.14,1,-0.14],[0.56,0.7,-0.6],[0.34,0.6,-0.94]][f] as V3, [2,1,-12], f<2?1.07:0.93, -0.15);
    case 'rise': return o(rig({ drop: 0.6, lean: -0.16, handR: [-14, 4, 28], handL: [14, 4, 28] }), [-0.4, 0.2, -1], [2, 0, -10], 1.1, -0.5);
    case 'stagger': return o(reel(f, { handR: [-13, 1, 17], handL: [13, 0, 21], footR: [-5, -4, 0], footL: [5, 2.4, 0] }), [-0.8, -0.2, -0.6], [4, -3, -8], 0.96, -0.5 - f * 0.1);
    case 'down': return o(rig({ handR: [-12, 1, 14], handL: [12, 1, 13], footR: [-4.4, 0, 0], footL: [4.4, 0, 0] }), [-0.1, -0.3, -1], [1, -1, -8], 0.86, -0.2);
    default: { const g = rig({ lean: 0.04, footR: [-4.4, 0, 0], footL: [4.4, 0, 0] }); stride(g, f, 3, 1.6); const s = Math.sin((f / 4) * 6.2832); g.handR = [-12.4, 3 - s * 1.6, 17]; g.handL = [12.4, 3 + s * 2, 16.4]; return o(g, [0.1 * s, -0.3 * s, -1], [1, -1.6 - s * 1.6, -9 + Math.abs(s)], 1 + Math.abs(s) * 0.03); }
  }
}
/** 大きな鍵。o は輪の中心、d は軸の向き、e は歯の向き。 */
function key(b: Body, part: Part, o: V3, d: V3, e: V3, len: number, w: number, mat: number): void {
  const a = new Arm(b.m, part, o, d, e); for (let i = 0; i < 14; i++) { const q = i * 0.4488, r = w * 2.1; a.rod(Math.cos(q) * r, Math.cos(q + 0.45) * r, w * 0.55, mat, Math.sin(q) * r, Math.sin(q + 0.45) * r); } a.rod(w * 2.4, len, w * 0.6, mat); for (const t of [0.72, 0.86, 1]) a.rod(len * t, len * t, w * 0.5, mat, 0, w * (t === 0.86 ? 1.6 : 2.5)); a.rod(w * 3.2, w * 3.2, w * 0.95, mat);
}

export const TURNKEY: BossArt = {
  r: 2.05, half: 34, height: 60, span: { attack: 38, chain: 37, lock: 41, stagger: 36 }, mats, n: { walk: 4, attack: 4, chain: 4, slam: 4, guard: 1, grab: 4, lock: 4, rise: 1, stagger: 2, down: 3 }, laid: 26,
  make(m, p, f) {
    const { g, fly, out, fat, back } = pose(p, f), b = new Body(m, g, { hip: 13.6, waist: 17, sho: 28, head: 32, wide: 6.6 });
    // 細い脚。水に浸かって黒ずんだ脛。
    b.legs({ thigh: 1.9, shin: 1.45, mat: SKIN2, low: WET, boot: CAP, foot: 2.2, hipX: 3.8 });
    // 腹：重みで垂れた梨の形。鍵の形が皮を押し上げ、正面は縦に裂けて鍵の束が覗く。
    const lumpy = (x: number, y: number, z: number): number => { const q = Math.atan2(x, y + 0.1); return Math.sin(q * 7 + z * 0.8) * Math.sin(z * 1.1 - q * 3); };
    b.torso([-13, -11, 7], [13, 16, 27.5], (x, y, z) => {
      const c = 15.6, k = (z - c) / 9.6, w = (z < c ? 10.6 : 10.6 - (z - c) * 0.34) * fat, d = (z < c ? 10 : 10 - (z - c) * 0.36) * fat, e = (x / w) ** 2 + ((y - 2.6) / d) ** 2 + (z < c ? ((z - c) / 7.8) ** 2 : k ** 4); const bump = lumpy(x, y - 2.6, z) > 0.6 ? 0.07 : 0; if (e > 1 + bump) return 0;
      const front = y > 4, tear = Math.abs(x + Math.sin(z * 0.7) * 0.7) - Math.max(0, 2.9 - Math.abs(z - 15.4) * 0.44);
      if (front && tear < 0 && z > 9) return e > 0.62 ? -1 : GUT; if (front && tear < 0.8 && z > 8 && z < 23) return GUT; if (front && tear < 2 && z > 8.6 && z < 22.4 && Math.abs(((z + 40) % 2.6) - 1.3) < 0.45) return S.CORD;
      if (bump && e > 0.98) return hsh(x * 0.6, y * 0.6, z * 0.6, 3) < 0.4 ? VEIN : SKIN2; if (Math.abs(Math.sin(x * 0.5 + z * 0.32) + Math.sin(z * 0.6 + y * 0.4)) < 0.12) return VEIN; return hsh(x * 0.3, y * 0.3, z * 0.3, 7) < 0.25 ? SKIN2 : SKIN;
    });
    // 裂け目から覗く、呑んだ鍵。
    for (let i = 0; i < 9; i++) { const z = 9.6 + ((i * 5) % 9) * 1.3, x = ((i * 7) % 5) * 0.8 - 1.6, c = b.T([x, 9.4 * fat - Math.abs(z - 15) * 0.26 + (i % 3) * 0.5, z]); key(b, Part.Extra, c, [Math.sin(i * 2.1), 0.5, Math.cos(i * 2.1)], [1, 0.3, 0], 3.6, 0.62, i % 3 ? KEY : KEY2); }
    // 腹を締める二本の鉄の箍と、前の錠。
    for (const [z, hh] of [[19.4, 0.8], [11.4, 0.8]] as const) b.torso([-13, -11, z - hh], [13, 16, z + hh], (x, y) => { const w = (z > 15.6 ? 10.6 - (z - 15.6) * 0.34 : 9.2) * fat, d = (z > 15.6 ? 10 - (z - 15.6) * 0.36 : 8.7) * fat, e = Math.sqrt((x / w) ** 2 + ((y - 2.6) / d) ** 2); return e > 0.9 && e < 1.1 ? (Math.abs(((Math.atan2(x, y - 2.6) + 6.4) % 0.52) - 0.26) < 0.06 ? S.STEEL : hsh(x, y, z, 5) < 0.3 ? S.RUST : HOOP) : 0; }, Part.Extra);
    for (const z of [19.4]) { const c = b.T([0, 12.6 * fat - (z - 15.6) * 0.36, z - 0.6]); m.fill(Part.Extra, [c[0] - 3, c[1] - 2, c[2] - 3.4], [c[0] + 3, c[1] + 2, c[2] + 3.4], (x, y, q) => { const u = x - c[0], v = q - c[2]; if (Math.abs(y - c[1]) > 1.1) return 0; if (v < 1 && v > -3 && Math.abs(u) < 2.3) return Math.abs(u) < 0.5 && v < 0 && v > -1.8 ? VOID : S.DARK; return v >= 1 && Math.abs(Math.hypot(u, v - 1) - 1.7) < 0.55 ? S.STEEL : 0; }); }
    // 胸：あばらの浮いた薄い胸と、破れた牢番の上着。
    b.barrel(23, 30, (k) => [6.8 - k * 1.2, 4.6 - k * 0.9], (x, y, z) => (y > 1.4 && Math.abs(x) < 3.2 ? (Math.abs(((z + 40) % 1.6) - 0.8) < 0.35 ? SKIN2 : SKIN) : hsh(x * 0.6, y, z * 0.6, 4) < 0.24 ? SHIRT2 : SHIRT));
    b.torso([-9.4, -9, 12], [9.4, 1, 27], (x, y, z) => { const w = 9.6 * fat - Math.max(0, z - 17) * 0.3, e = (x / w) ** 2 + ((y - 2.6) / (11 * fat - Math.max(0, z - 17) * 0.5)) ** 2; return e > 0.94 && e < 1.12 && z > 13 + hsh(x * 0.8, 0, 1, 6) * 4 ? (hsh(x * 0.5, y, z * 0.5, 4) < 0.3 ? SHIRT2 : SHIRT) : 0; }, Part.Extra, true);
    // 首は上へ反り、喉に呑みかけの鍵の軸が浮く。頭は後ろへ倒れ、裂けた口が天を向く。
    const n0 = b.T([0, 0.4, 28.6]), h = add(n0, [0, 3.4 - back * -2, 7.4]); for (let i = 0; i < 4; i++) m.ell(Part.Head, lerp3(n0, h, i / 4), 1.95 - (i % 2) * 0.25, 2.05 + (i % 2) * 0.3, 1.8, i % 2 ? SKIN2 : SKIN);
    m.ell(Part.Head, add(h, [0, -0.6, 1.4]), 3, 3.4, 3, (x, y, z) => (y < h[1] - 1.8 || z > h[2] + 3.2 ? (hsh(x, y, z, 3) < 0.3 ? S.HIDE : CAP) : SKIN)); m.ell(Part.Head, add(h, [0, 2.4, -0.4]), 2.4, 2.4, 1.5, SKIN2);
    { const mo = add(h, [0, 1.9, 2.4]); m.ell(Part.Head, mo, 2.2, 2.4, 2.4, VOID); for (let i = 0; i < 7; i++) { const q = i * 0.52 - 1.57; m.ell(Part.Head, add(mo, [Math.sin(q) * 2.1, Math.cos(q) * 2.1, -1.4]), 0.5, 0.5, 0.9, TOOTH); } key(b, Part.Head, add(mo, [0, 1.2, 10.6]), [0, -0.12, -0.99], [1, 0, 0], 11, 1.25, KEY); }
    for (const s of [-1, 1]) { m.ell(Part.Head, add(h, [s * 2.7, 1.9, 1.6]), 0.9, 1, 1, VOID); m.feature(add(h, [s * 2.8, 2.8, 1.6]), [s * 0.4, 0.9, 0], EYE, false); }
    // 腕：長く細い。手首に手枷。
    for (const s of [-1, 1] as const) { const hd = s < 0 ? g.handR : g.handL, el = b.arm(s, { up: 1.7, fore: 1.35, mat: SHIRT, low: SKIN2, hand: SKIN, fist: 1.7, out: 2.6 }), c = lerp3(el, hd, 0.8); m.ell(s < 0 ? Part.ArmR : Part.ArmL, c, 2.1, 2.1, 1.5, (x, y, z) => (hsh(x, y, z, 2) < 0.3 ? S.RUST : HOOP)); for (let i = 0; i < 4; i++) { const t = add(hd, [(i - 1.5) * 0.8, 1.2, -1]); m.cap(s < 0 ? Part.ArmR : Part.ArmL, add(hd, [(i - 1.5) * 0.6, 0.6, 0]), t, 0.55, SKIN2, true); } }
    // 鍵の輪：人の頭ほどの鉄の輪に、大きな鍵が扇に下がる。
    { const d = norm(fly), c = add(g.handR, mul(d, 6.6)), side: V3 = Math.abs(d[0]) < 0.6 ? [1, 0, 0] : [0, 0, 1], a = new Arm(m, Part.ItemR, c, d, side); b.line([g.handR, add(g.handR, mul(d, 2.6))], 0.8, (i) => (i % 2 ? LINK : S.DARK), Part.ItemR); for (let i = 0; i < 20; i++) { const q = i * 0.3142, r = 4; a.rod(Math.cos(q) * r, Math.cos(q + 0.32) * r, 0.85, i % 5 ? S.DARK : S.RUST, Math.sin(q) * r, Math.sin(q + 0.32) * r); }
      for (let i = 0; i < 7; i++) { const q = (i - 3) * 0.44, o = a.at(Math.cos(q) * 5.2, Math.sin(q) * 5.2, (i % 2) * 0.9), dir = norm(add(mul(a.d, Math.cos(q * 0.7)), mul(a.e, Math.sin(q * 0.7)))); key(b, Part.ItemR, add(o, mul(dir, 1)), dir, i % 2 ? a.n : a.e, 8.6 + (i % 3) * 1.4, 0.95, i % 3 === 1 ? KEY2 : KEY); } }
    // 三本の鎖。先に、開いたままの手枷。
    for (const k of [-1, 0, 1]) { const o = g.handL, long = p === 'chain' && f > 1 || p === 'grab', e = add(o, [out[0] + k * (long ? 6.4 : 1.8), out[1] + (long ? 0 : k * 0.9), Math.max(1.6 - o[2], out[2] - (k ? 0 : 2))]), c = add(lerp3(o, e, 0.5), [k * 0.6, 0, long ? -2 : -1.2]); b.line([o, c, e], 0.72, (i) => (i % 2 ? LINK : S.DARK), Part.ItemL); for (let i = 0; i < 6; i++) { const q = i * 0.9 + 0.5; m.ell(Part.ItemL, add(e, [Math.cos(q) * 1.6, Math.sin(q) * 0.9, -1.4 + Math.sin(q) * 1.4]), 0.75, 0.75, 0.75, i % 3 ? HOOP : S.RUST); } }
  },
};
