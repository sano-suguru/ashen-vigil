// 縄綯いのヒルデ（丘の下の縄蔵）。首を吊る者の丈を測っては縄を綯い、最後の一本を自分の丈に合わせた（story.ts：結び目のない縄）。
// 輪郭：背に負った綯い車の大きな輪と、その柱から前へ突き出た梁。梁から下がる自分の縄に吊られ、首は折れ、爪先は地に着かない。
// 腰には浮き輪のように麻束を巻き、そこから綯いながら歩く。右手は重い結び目の付いた太縄、左手は口の開いた輪。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, Arm, S, norm } from '../arms';
import { Body, R, reel, rig, type BossArt, type Rig } from './body';

const HEMP = 32, HEMP2 = 33, HEMPD = 34, SKIN = 35, SKIN2 = 36, GOWN = 37, GOWN2 = 38, APRON = 39, KERCH = 40, KERCH2 = 41, HAIR = 42, OAK = 43, OAK2 = 44, EYE = 45, VOID = 46, BRUISE = 47, TAR = 48;
const mats = ARM_MATS.slice();
mats[HEMP] = { r: R(0xd8bf86, 0xb1955e, 0x7c653f, 0x4b3d2a) }; mats[HEMP2] = { r: R(0xb79c66, 0x907748, 0x635032, 0x3c3122) }; mats[HEMPD] = { r: R(0x8a7047, 0x695435, 0x483a27, 0x2b241b) };
mats[SKIN] = { r: R(0xb5ab98, 0x8b8376, 0x5f5a54, 0x3a3837) }; mats[SKIN2] = { r: R(0x938a7c, 0x6d675f, 0x494643, 0x2c2b2c) }; mats[GOWN] = { r: R(0x4f5a6e, 0x384257, 0x262d3e, 0x171b27) }; mats[GOWN2] = { r: R(0x3d4457, 0x2b3142, 0x1d212e, 0x12141d) }; mats[APRON] = { r: R(0xa59c88, 0x7b7466, 0x534e47, 0x32302e) };
mats[KERCH] = { r: R(0xcfc6b0, 0xa39b88, 0x6f695e, 0x444039) }; mats[KERCH2] = { r: R(0x9c927d, 0x776f60, 0x514b43, 0x32302b) }; mats[HAIR] = { r: R(0xb9b6b0, 0x8c8a88, 0x5d5c5e, 0x39393d) }; mats[OAK] = { r: R(0x8a6a48, 0x674d35, 0x453426, 0x291f19) }; mats[OAK2] = { r: R(0x604731, 0x483525, 0x30251c, 0x1d1713) };
mats[EYE] = { r: R(0xf0d890, 0xf0d890, 0xf0d890, 0xf0d890), flat: 0xf4dc94, glow: true }; mats[VOID] = { r: R(0x0c0a0c, 0x0c0a0c, 0x0c0a0c, 0x0c0a0c), flat: 0x0c0a0c }; mats[BRUISE] = { r: R(0x6d5266, 0x503a4d, 0x352735, 0x211923) }; mats[TAR] = { r: R(0x4c4038, 0x352c28, 0x231e1c, 0x151213) };

interface Pull { g: Rig; /** 太縄の通る点（手から先、手を原点に）。 */ whip: V3[]; /** 輪の先（左手から）。 */ loop: V3; turn: number; swing: number }
function pose(p: string, f: number): Pull {
  const o = (g: Rig, whip: V3[] = [[-1, 1, -6], [-3, 2, -12], [-7, 0, -14.4]], loop: V3 = [1.4, 1, -10], turn = 0, swing = 0): Pull => ({ g, whip, loop, turn, swing });
  switch (p) {
    // 太縄を背へ回し、頭越しにまっすぐ打ち下ろす。
    case 'attack': { const g = rig({ drop: [-0.4, -1.6, 1.6, 1.8][f], twist: [-0.4, -0.8, 0.5, 0.4][f], lean: [-0.06, -0.22, 0.3, 0.2][f], handR: ([[-13, -3, 29], [-9, -7, 38], [-3.4, 15, 21], [-3, 13.6, 14]] as V3[])[f], handL: ([[10, 7, 22], [10.6, 9, 24], [11, -3, 19], [11, -2, 19]] as V3[])[f] });
      return o(g, ([[[-5, -3, 1], [-10, -7, -4], [-14, -9, -13]], [[-5, -4, 5], [-12, -7, 6], [-18, -9, 0]], [[0.6, 7, -1], [1.4, 14, -7], [2, 19, -15]], [[1, 6, -5], [2.6, 12, -10], [4, 17, -11]]] as V3[][])[f], [1.6, 0, -10], f * 0.2, [0, -0.25, 0.35, 0.2][f]); }
    // 結び目を頭の上で回し、まわりを一薙ぎにする。
    case 'sweep': { const g = rig({ drop: [0, -1.4, 0.8, 0.6][f], twist: [-0.6, -1, 0.9, 1.3][f], lean: [0, -0.12, 0.1, 0.06][f], handR: ([[-13, 0, 31], [-6, 0, 43], [-6, 14, 21], [10, 10, 19]] as V3[])[f], handL: ([[11, 5, 20], [12, 3, 22], [13, -6, 22], [11, -9, 22]] as V3[])[f] });
      return o(g, ([[[-5, 3, 1], [-11, 1, 0], [-15, -5, -2]], [[-6, 4, 2], [-13, 0, 2], [-14, -8, 0]], [[-4, 5, -2], [-11, 7, -4], [-17, 3, -5]], [[5, 5, -1], [12, 4, -3], [16, -3, -4]]] as V3[][])[f], [2, -1, -9], f * 0.35, [0, 0.2, -0.3, -0.35][f]); }
    // 左の輪を肩の上で回し、前へ放る。
    case 'grab': { const g = rig({ drop: [0, -1, 1, 1][f], twist: [0.4, 0.8, -0.5, -0.3][f], lean: [0, -0.14, 0.2, 0.1][f], handL: ([[12, 1, 31], [8, -3, 41], [4, 15, 27], [5, 13.6, 22]] as V3[])[f], handR: ([[-11, 5, 21], [-11, 7, 22], [-12, -2, 20], [-12, 0, 19]] as V3[])[f] });
      return o(g, undefined, ([[6, 0, 3], [9, -2, 5], [2, 15, -5], [2, 13, -12]] as V3[])[f], f * 0.3, [0, -0.15, 0.25, 0.1][f]); }
    // 両手で頭上の車を回す。部屋じゅうの縄が繰り出される。
    case 'guard': case 'rise': return o(rig({ drop: -1.4, lean: -0.1, handR: [-9.6, -2, 43 + (f % 2) * 2], handL: [9.6, -2, 41 - (f % 2) * 2] }), [[-2, 2, -8], [-4, 3, -17], [-7, 3, -27]], [3, 3, -9], f * 0.26, 0.1);
    case 'stagger': return o(reel(f, { handR: [-12.4, 2, 19], handL: [12.6, 0, 24] }), [[-2, 2, -7], [-4, 4, -14], [-8, 5, -17]], [3, -2, -8], 0.1, 0.45);
    case 'down': return o(rig({ handR: [-13, 1, 20], handL: [13, 1, 18] }), [[-4, 0, -4], [-9, 0, -8], [-13, 1, -12]], [5, 0, -6], 0, 0);
    default: { const s = Math.sin((f / 4) * 6.2832), g = rig({ drop: -0.6 + Math.abs(s) * 0.8, twist: s * 0.1, lean: 0.03 + s * 0.03, handR: [-11.4, 4 - s * 1.4, 21], handL: [10.8, 6 + s * 1.4, 21.6] }); return o(g, [[-1, 1 + s, -6], [-3, 2 + s * 2, -13], [-7, s * 3, -17.6]], [1.4 + s, 1 - s, -10], f * 0.13, s * 0.14); }
  }
}

export const ROPEWIFE: BossArt = {
  r: 2.05, half: 34, height: 66, span: { attack: 37, grab: 38 }, mats, n: { walk: 4, attack: 4, sweep: 4, grab: 4, guard: 2, rise: 2, stagger: 2, down: 3 }, laid: 26,
  make(m, p, f) {
    const { g, whip, loop, turn, swing } = pose(p, f), b = new Body(m, g, { hip: 15.4, waist: 20, sho: 30.6, head: 35, wide: 5.6 });
    const twist3 = (i: number): number => [HEMP, HEMP2, HEMPD][i % 3], thin = (i: number): number => (i % 2 ? HEMP : HEMPD);
    // 吊られた足。爪先は下を向き、地に着かない。
    for (const s of [-1, 1]) { const k = b.T([s * 2.4, 0.6, 10]), t: V3 = [s * 2 + swing * 3, 0.8 - swing * 5 - s * 0.4, 5.4 - g.drop * 0.5 + (s > 0 ? 0.8 : 0)]; m.cap(Part.LegL, k, t, 1.4, SKIN2, true); m.cap(Part.LegL, t, add(t, [0, 1.1, -3]), 1.05, SKIN, true); }
    // 裾：重ねた喪服。前に、麻の屑の付いた前掛け。裾は揺れて片側へ流れる。
    b.torso([-13, -12, 6], [13, 13, 21], (x, y, z) => {
      const k = (21 - z) / 14, q = Math.atan2(x, y + 0.01), hem = 7.2 + hsh(Math.round(q * 4), 0, 0, 4) * 2.4 + Math.abs(Math.sin(q * 5)) * 1.2; if (z < hem) return 0;
      const cx = -swing * k * 4, w = 4.6 + k * 4.2 + Math.sin(q * 9) * 0.45 * k, e = Math.hypot(x - cx, (y + swing * k * 3) * 1.06) / w; if (e > 1) return 0; if (e < 0.6) return z > 18 ? GOWN2 : 0;
      if (y > 1.6 && Math.abs(x - cx) < 3.4 + k * 0.8 && z > 9.4) return hsh(x * 0.7, y, z * 0.7, 3) < 0.13 ? HEMP : APRON; return Math.sin(q * 9) < -0.3 ? GOWN2 : hsh(x * 0.5, y * 0.5, z * 0.4, 5) < 0.12 ? S.CLOTH : GOWN;
    });
    // 腰に巻いた麻束：繊維の流れる太い輪。左の脇から、綯いかけの三本が車へ上がる。
    b.torso([-14, -12, 14], [14, 14, 24], (x, y, z) => { const q = Math.atan2(y, x), t = Math.hypot(x, y * 1.06) - 6.9, u = z - 18.4 - Math.sin(q * 2 + 1) * 0.7, e = Math.hypot(t, u * 0.9) / (3.5 + Math.sin(q * 3 + 2) * 0.35); if (e > 1) return e < 1.16 && hsh(x, y, z, 9) < 0.12 ? HEMP : 0; const st = (u * 1.5 + q * 7 + t + 60) % 3; return st < 0.8 ? HEMPD : hsh(x * 0.4, y * 0.4, z, 4) < 0.5 ? HEMP : HEMP2; }, Part.Extra);
    // 痩せた胴と、肩掛け。
    b.barrel(20, 31.6, (k) => [3.7 + Math.sin(k * 2.4) * 1.9, 3 + Math.sin(k * 2.6) * 0.9], (x, y, z) => (Math.abs(x) < 0.5 && y > 0 ? (Math.floor(z) % 2 ? HEMP2 : GOWN2) : hsh(x, y, z * 0.5, 6) < 0.2 ? GOWN2 : GOWN));
    b.torso([-9.6, -6, 25], [9.6, 6.4, 33.6], (x, y, z) => { const k = (33.4 - z) / 7.4, w = 2.6 + Math.min(1, k * 1.7) * 5.2, d = 2.4 + Math.min(1, k * 1.6) * 2.3, e = Math.hypot(x / w, y / d); if (e > 1 || e < 0.72 || z < 26 + Math.abs(x) * 0.42 + hsh(Math.round(x), Math.round(y), 0, 2) * 1.4) return 0; return (Math.floor(z + Math.abs(x) * 0.5) % 3 === 0 ? KERCH2 : TAR); }, Part.Extra);
    // 背の綯い台：柱と、前へ突き出た梁と、三つの鉤の付いた大きな輪。
    const c = b.T([0, -7.4, 36]), foot = b.T([0, -6.4, 17]), top = b.T([0, -7.6, 55]), nose = add(top, [0, 11.4, 1]);
    b.line([foot, top], 1.5, (i) => (i % 5 ? OAK : OAK2), Part.Extra); b.line([add(top, [0, -2.4, -0.4]), nose], 1.35, (i) => (i % 4 ? OAK : OAK2), Part.Extra); b.line([lerp3(foot, top, 0.8), lerp3(top, nose, 0.55)], 0.9, () => OAK2, Part.Extra); for (const s of [-1, 1]) b.line([b.T([s * 4.6, 3.6, 29]), b.T([s * 4.6, -3, 31.6]), b.T([s * 1.2, -7, 24])], 0.8, () => S.HIDE, Part.Extra);
    { const a = new Arm(m, Part.Extra, c, [1, 0, 0], [0, 0, 1]), W = 11.4; for (let i = 0; i < 40; i++) { const q = i * 0.15708; a.rod(Math.cos(q) * W, Math.cos(q + 0.16) * W, 1.15, i % 8 === 0 ? S.DARK : i % 3 ? OAK : OAK2, Math.sin(q) * W, Math.sin(q + 0.16) * W); } for (let i = 0; i < 8; i++) { const q = i * 0.7854 + turn; a.rod(0, Math.cos(q) * W, 0.7, i % 2 ? OAK : OAK2, 0, Math.sin(q) * W); } a.ball(0, 0, 2.4, S.DARK);
      // 輪の縁に掛けたままの、寸法の違う縄。どれも誰かの丈。
      for (const [q, l] of [[3.5, 13], [4.1, 9], [5.3, 15], [5.85, 10.6]] as const) { const o = add(c, [Math.cos(q) * W, -1.4, Math.sin(q) * W]), e = add(o, [swing * 3, 0, -l]); b.line([o, e], 0.62, thin, Part.Extra); for (let i = 0; i < 9; i++) { const t = i * 0.7; m.ell(Part.Extra, add(e, [Math.cos(t) * 1.7, 0, -2 + Math.sin(t) * 2.1]), 0.62, 0.62, 0.62, i % 2 ? HEMP : HEMPD); } }
      for (const s of [-1, 0, 1]) b.line([add(c, [s * 3.4, 2, 5]), b.T([7.6, -5.4, 25 + s]), b.T([6.6, 5.4, 20 + s])], 0.55, thin, Part.Extra); }
    // 折れた首と、梁へ張った自分の縄。頭は肩へ落ち、顔がこちらを見る。
    const n0 = b.T([0, 0.6, 31.4]), h = add(n0, [3.3 + g.twist * -1, 2.6, 4.7]); b.line([n0, add(n0, [0.5, 0.7, 2.6]), add(h, [-1, -0.6, -1])], 1.6, (i) => (i % 3 ? SKIN2 : BRUISE), Part.Head); b.line([nose, add(n0, [0.4, 0.6, 5.6]), add(n0, [0.2, 0.7, 2.4])], 0.85, twist3, Part.Extra);
    for (let i = 0; i < 12; i++) { const q = i * 0.5236; m.ell(Part.Head, add(n0, [0.4 + Math.cos(q) * 2.3, 0.7 + Math.sin(q) * 2.2, 2.2 + Math.cos(q) * 0.7]), 0.8, 0.8, 0.8, i % 3 ? HEMP : HEMPD); }
    { const a = new Arm(m, Part.Head, h, norm([0.62, 0, 0.78]), [0, 1, 0]); // a.d＝頭の上
      a.ball(0.9, 0, 3.1, SKIN); m.ell(Part.Head, a.at(1.7, -0.7), 3.5, 3.5, 3.5, (x, y, z) => { const d = (x - h[0]) * 0.62 + (z - h[2]) * 0.78; return y - h[1] > 1 && d < 2.6 ? 0 : hsh(x * 0.6, y, z * 0.6, 3) < 0.25 ? KERCH2 : KERCH; }); a.rod(-1.6, -2.4, 1.6, SKIN2, 1.2, 1.4); a.rod(-1.2, -1.4, 1, VOID, 2.8, 3); a.rod(0.2, -0.4, 0.7, SKIN, 3.2, 4);
      for (const s of [-1, 1]) { const e = a.at(1, 2.6, s * 1.35); m.ell(Part.Head, e, 0.95, 0.9, 0.9, VOID); m.feature(add(e, [0, 0.8, 0]), [0, 1, 0], EYE, false); }
      // 白髪の三つ編み：縄に混ぜて綯い、腰の麻束へ続く。
      for (const s of [-1, 1]) { const o = a.at(-0.6, 0.2, s * 2.9), e = b.T([s * 5.4, 7.4, 20.6]); b.line([o, add(lerp3(o, e, 0.5), [s * 2, 2.6, -2.4]), e], 1.05, (i) => (i % 3 === 2 ? HEMP : i % 3 ? HAIR : S.DARK), Part.Head); } }
    // 腕：縄で擦り切れた細い腕。掌だけが大きい。
    b.arm(-1, { up: 1.75, fore: 1.25, mat: GOWN, low: SKIN2, hand: SKIN, fist: 1.8, out: 2.8 }); b.arm(1, { up: 1.75, fore: 1.25, mat: GOWN, low: SKIN2, hand: SKIN, fist: 1.8, out: 2.8 });
    const loops = (o: V3, r: number, part: Part): void => { for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) { const q = i * 0.7; m.ell(part, add(o, [Math.cos(q) * r + k * 0.8, k - 0.4, -r * 0.8 + Math.sin(q) * r * 1.1]), 0.75, 0.75, 0.75, (i + k) % 3 ? HEMP2 : HEMPD); } }; loops(g.handR, 2.6, Part.ItemR);
    // 太縄。先は、鉛を編み込んだ大きな結び目。
    { const ps = whip.map((q) => add(g.handR, q)).map((q): V3 => [q[0], q[1], Math.max(2.4, q[2])]); b.line([g.handR, ...ps], 1.15, twist3, Part.ItemR); const k = ps[ps.length - 1]; m.ell(Part.ItemR, k, 3.2, 3.2, 3, (x, y, z) => { const u = Math.sin((x - k[0]) * 1.5 + (z - k[2]) * 1.1) * Math.cos((y - k[1]) * 1.5 - (z - k[2]) * 0.9); return u > 0.35 ? HEMP : u > -0.25 ? HEMP2 : HEMPD; }); m.cap(Part.ItemR, k, add(k, [-2, 0, -2.6]), 0.8, HEMP, true); }
    // 左手の輪。口は、ちょうど首ひとつ分。
    { const e = add(g.handL, loop), d = norm(loop), side: V3 = Math.abs(d[0]) > 0.7 ? [0, 0, 1] : [1, 0, 0], a = new Arm(m, Part.ItemL, add(e, [d[0] * 3.6, d[1] * 3.6, d[2] * 3.6]), d, side); b.line([g.handL, e], 0.8, thin, Part.ItemL); for (let i = 0; i < 4; i++) m.ell(Part.ItemL, lerp3(add(g.handL, loop), g.handL, i * 0.09), 1.25, 1.25, 1.1, i % 2 ? HEMPD : HEMP); for (let i = 0; i < 16; i++) { const q = i * 0.3927; a.rod(Math.cos(q) * 4.2, Math.cos(q + 0.4) * 4.2, 0.85, i % 3 ? HEMP : HEMPD, Math.sin(q) * 3.5, Math.sin(q + 0.4) * 3.5); } }
  },
};
