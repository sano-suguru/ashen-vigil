// 門破り：大群の夜に来る、丸太を抱えた大きな屍。生きていた頃は樵か荷役で、縄の跡の残る肩に丸太を載せたまま門へ走る。
// 輪郭：体より長い丸太（先に鉄の箍と欠けた金具）、前のめりの広い背、裸の頭。雑兵の頭の上に丸太が突き出るので、群れの中でも目に付く。
import { Part, hsh, add, type V3 } from './kit';
import { ARM_MATS, S } from './arms';
import { Body, R, reel, rig, stride, type BossArt, type Rig } from './boss/body';

const SKIN = 32, SKIN2 = 33, HARN = 34, TROUS = 35, FOOT = 36, EYE = 37, VOID = 38, BARK = 39, BARK2 = 40, CUT = 41, BRUISE = 42, SHIRT = 43;
const mats = ARM_MATS.slice();
mats[SKIN] = { r: R(0xa39c8c, 0x7c766a, 0x545048, 0x34322e) }; mats[SKIN2] = { r: R(0x86806f, 0x635e53, 0x434039, 0x2a2826) }; mats[HARN] = { r: R(0x7a5a3c, 0x573f2b, 0x3a2a1e, 0x241b14) };
mats[TROUS] = { r: R(0x5a4a38, 0x413529, 0x2b231c, 0x1b1612) }; mats[FOOT] = { r: R(0x736c5e, 0x544f45, 0x38352f, 0x242220) }; mats[EYE] = { r: R(0xffb060, 0xffb060, 0xffb060, 0xffb060), flat: 0xffa850, glow: true };
mats[VOID] = { r: R(0x0c0a08, 0x0c0a08, 0x0c0a08, 0x0c0a08), flat: 0x0c0a08 }; mats[BARK] = { r: R(0x7d6448, 0x5b4733, 0x3c2f23, 0x261e17) }; mats[BARK2] = { r: R(0x5c4a37, 0x413428, 0x2b231c, 0x1b1612) };
mats[SHIRT] = { r: R(0x74624f, 0x54463a, 0x382f28, 0x231e1a) }; mats[CUT] = { r: R(0xc8a878, 0x9d7f58, 0x6c573d, 0x443728) }; mats[BRUISE] = { r: R(0x7c5a52, 0x5a403c, 0x3c2b29, 0x261c1b) };

/** 丸太の置き方：先の点と尻の点。 */
interface Log { tip: V3; butt: V3 }
function pose(p: string, f: number): { g: Rig; log: Log } {
  if (p === 'attack') {
    const g = rig({ footL: [3.6, [1, 0, 6.4, 5][f], 0], footR: [-3.6, [-2, -3.6, -5, -4.4][f], 0], drop: [1.4, 2.6, 2.8, 2][f], lean: [0.3, 0.06, 0.66, 0.44][f], nod: [0, 0.1, -0.2, 0][f] });
    const y = [0, -6.5, 9.5, 5][f], z = [19, 19.5, 16.5, 17][f];
    return { g, log: { tip: [-6.4, 21 + y, z + 0.6], butt: [-6.8, -16 + y, z - 0.8 + (f === 1 ? -1.4 : 0)] } };
  }
  if (p==='brace') {
    // 攻城槌を肩に立てて楔を踏み、頭ごと突く位置まで腰を沈める。
    const g=rig({footR:[-4,-5,0],footL:[4,[2,5,6][f],0],drop:[1,3.1,4][f],nod:-0.18,lean:[-0.04,0.22,0.47][f]});
    return { g, log:{
      tip:[[-8,7,34],[-7,16,27],[-6.5,21,17]][f] as V3,
      butt:[[-5,-7,1],[-6,-13,5],[-7,-16,17]][f] as V3,
    } };
  }
  if (p==='brake') {
    const g=rig({footR:[-4,[7,6,2][f],0],footL:[4,-4,0],drop:[3.5,4,2][f],lean:[0.72,0.52,0.36][f]});
    return { g, log:{
      tip:[[-6,23,9],[-7,21,5],[-7,21,13]][f] as V3,
      butt:[[-6,-12,21],[-7,-15,16],[-6,-16,17]][f] as V3,
    } };
  }
  if (p === 'guard') return { g: rig({ drop: 2.4, lean: 0.24, footR: [-4, -2, 0], footL: [4, 2, 0] }), log: { tip: [-9, 4, 34], butt: [-6, 5, 3] } };
  if (p === 'stagger') { const g = reel(f); return { g, log: { tip: [-9 - f * 3, 16, 5 - f * 3], butt: [-8 - f * 2, -13, 10 - f * 7] } }; }
  if (p === 'down') return { g: rig(), log: { tip: [-11.5, -2, 30], butt: [-12.5, 0, 2] } };
  const run = p === 'run', g = rig({ lean: run ? 0.5 : 0.3, footR: [-3.4, 0, 0], footL: [3.4, 0, 0], drop: 1.2 }); stride(g, f, run ? 6.4 : 4, run ? 3 : 1.8);
  const b = Math.abs(Math.sin((f / 4) * 6.283)) * 0.9;
  return { g, log: { tip: [-6.4, run ? 24 : 22, 20 - b], butt: [-6.8, run ? -13 : -16, 19 - b + (run ? 1.4 : 0)] } };
}

export const RAMMER: BossArt = {
  r: 1.35, half: 32, height: 44, span: { attack: 34 }, mats, n: { walk: 4, brace: 3, run: 4, brake: 3, attack: 4, guard: 1, stagger: 2, down: 1 }, laid: 16,
  make(m, p, f) {
    const { g, log } = pose(p, f), mid = (k: number): V3 => [log.butt[0] + (log.tip[0] - log.butt[0]) * k, log.butt[1] + (log.tip[1] - log.butt[1]) * k, log.butt[2] + (log.tip[2] - log.butt[2]) * k];
    if (p !== 'down') { g.handR = add(mid(0.62), [-0.6, 0, -3]); g.handL = p === 'stagger' ? g.handL : add(mid(0.8), [3.4, 0, -1]); }
    const b = new Body(m, g, { hip: 14, waist: 16.6, sho: 25, head: 27.4, wide: 8.2 });
    b.legs({ thigh: 2.8, shin: 2.1, mat: TROUS, low: SKIN2, boot: FOOT, foot: 2.2, hipX: 3 });
    // 胴：肩の広い、背の盛り上がった体。右の肩は丸太に擦れて剥けている。
    b.barrel(13.4, 26.6, (k) => (k < 0.4 ? [5.8 + k * 1.6, 4.6 + k * 2] : [6.4 + Math.sin((k - 0.4) * 2.4) * 2.6, 5.4 - (k - 0.4) * 2]), (x, y, z) => (x < -4.4 && z > 22.4 ? BRUISE : x + (z - 20) * 0.9 > -1.6 + hsh(0, y * 0.5, z * 0.5, 8) * 2.4 && z > 15 ? SHIRT : y > 2.6 && z < 20 && Math.abs(((z * 1.1) % 2) - 1) < 0.24 && Math.abs(x) > 1 ? SKIN2 : hsh(x * 0.4, y * 0.4, z * 0.4, 3) < 0.2 ? SKIN2 : SKIN));
    b.torso([-7, -6.8, 21], [7, -1.4, 27.2], (x, y, z) => ((x / 6.6) ** 2 + ((y + 1.6) / 4.8) ** 2 + ((z - 23.6) / 3.8) ** 2 < 1 ? (x > -2.4 + hsh(0, y * 0.6, z * 0.6, 8) * 2 ? SHIRT : hsh(x * 0.4, y * 0.4, z * 0.4, 4) < 0.2 ? SKIN2 : SKIN) : 0));
    // 荷役の革帯：胸で交わり、背で丸太の縄へ続く。
    b.torso([-7.6, -7, 14], [7.6, 7, 26], (x, y, z) => { const q = Math.hypot(x / 7.4, y / 5.9); if (q < 0.86 || q > 1.05) return 0; return Math.abs(x * 0.9 + (z - 20.4) * (y > 0 ? 1 : -1)) < 1.15 ? HARN : 0; }, Part.Extra);
    b.barrel(13.2, 15.4, () => [6.7, 5.4], HARN); b.barrel(9.6, 13.4, (k) => [6.2 - k * 0.2, 5 - k * 0.2], (x, _y, z) => (z < 10 + hsh(x * 0.7, 1, 2, 6) * 2.4 ? 0 : TROUS));
    b.arm(-1, { up: 2.6, fore: 2.1, mat: SKIN, low: SKIN2, hand: SKIN2, fist: 1.8, out: 2 }); b.arm(1, { up: 2.6, fore: 2.1, mat: SKIN, low: SKIN2, hand: SKIN2, fist: 1.8, out: 1.8 });
    // 頭：髪のない小さな頭が、肩の間に埋まる。顎は外れて垂れる。
    b.hball([0.8, 0.8, 28.2], 2.7, 2.9, 3.1, (x, y, z) => (y > 2 && z < 27.4 && Math.abs(x - 0.8) < 1.3 ? VOID : hsh(x, y, z, 9) < 0.14 ? SKIN2 : SKIN)); b.hball([0.8, 2.2, 25.8], 1.7, 1.7, 0.9, SKIN2);
    for (const s of [-1, 1]) { b.hball([0.8 + s * 1.1, 3.2, 28.8], 0.7, 0.7, 0.6, VOID); m.feature(b.H([0.8 + s * 1.1, 3.7, 28.8]), [0, 1, 0], EYE, false); }
    // 丸太：樹皮のまま。先は斧で削って尖らせ、鉄の箍を二つ嵌めてある。枝の付け根が残る。
    m.cap(Part.ItemR, log.butt, log.tip, 2.8, (x, y, z, t) => (t > 0.985 || t < 0.015 ? CUT : t > 0.86 ? (t > 0.93 ? S.DARK : S.RUST) : t > 0.68 && t < 0.72 || t > 0.2 && t < 0.24 ? S.DARK : t > 0.42 && t < 0.5 ? S.CORD : Math.abs(((Math.atan2(z - mid(t)[2], x - mid(t)[0]) * 3 + hsh(0, y * 0.3, 1, 5) * 2) % 1.4)) < 0.34 ? BARK2 : BARK));
    m.cap(Part.ItemR, mid(0.95), add(mid(1), [0, (log.tip[1] - log.butt[1]) * 0.05, 0]), 1.7, S.DARK);
    const k1 = mid(0.3), k2 = mid(0.56); m.cap(Part.ItemR, k1, add(k1, [-2.2, 0.6, 3]), 0.8, BARK2, true); m.cap(Part.ItemR, k2, add(k2, [-3.2, -1, -0.8]), 0.7, BARK2, true);
  },
};
