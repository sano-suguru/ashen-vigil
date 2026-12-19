// 飢えの獣（主の系統の一つ目。設計書 §51）を積み重ねで作る。旅の見世物か領主の檻にいた、この土地の誰も知らない異国の獣が、
// 飢えた町で檻を破り、骸を喰って肥えた姿。ハイエナを歪めた怪物に寄せ、人狼（後ろ足で立つ灰茶の狼）とも屍犬（痩せた犬）とも、
// 熊（丸い胴・丸い耳・短い鼻面）とも輪郭で見分ける。
//   肩が大きく盛り上がって高く、背は腰へ急に落ち、腰は細く低い（前から見ても後ろから見ても、肩と腰の幅の差で前が重い）。
//   前脚は長く太く、後ろ脚は短くかがむ。長く太い首の先に、長い顎と牙の並ぶ裂けた口、尖って後ろへ寝た耳。
//   頭の後ろから背の中ほどまで、黒いたてがみが高く逆立つ。赤茶の地に黒い縞、背には一本の黒い筋。尾は短く細い。
//   見世物だった印：首に鉄の首輪（引き綱の鎖の千切れた端）、右の後ろ脚に枷と、地に引きずる千切れた鎖。
//   アンデッドの印：白く濁って光る目、腰の上で皮が破れて突き出た背骨、脇腹の裂け目から突き出た肋、むき出しの歯茎。
//   食べる前は、腹が背の方へ巻き上がるほど痩せ、肋が浮き、腰骨と背骨が突き出た飢えた体。口は耳の下まで裂ける。
//   骸を喰うたびに、痩せた体のまま腹だけが膨れて垂れる。
// 姿：歩き 4・攻撃 3（身を沈める → 跳ぶ → 噛みつく）・構え（頭を下げて骸を食らう）・よろめき 2・
//   鎖 3（腰をよじる → 振り抜く → 2 は振り上げ：枷の脚を引き上げ、肩越しに振り返って鎖を宙へ持ち上げる）・倒れ（伏せて崩れる）と、
//   飛びかかりの溜め 2（crouch。0 は肩を落として頭を下げはじめる、1 は攻撃 0 より深く伏せ、腰を高く残して後ろ脚を体の下へ引き寄せきる）。
//   飛びかかりは crouch 0 → 攻撃 0 → crouch 1 の順に深く沈み、鎖は振り上げ → よじる → 振り抜くの順に振る。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];

const SKIN = 16, FUR = 1, STRIPE = 2, MANE = 3, BELLY = 4, BONE = 5, FLESH = 6, GUM = 7, EYE = 8, SLIT = 9, IRON = 10, CLAW = 11, MUZZLE = 12, FUR_D = 13, LINK = 14, TOOTH = 15;
const MATS: Mat[] = [];
MATS[FUR] = { r: rp(0x8c5530, 0.22, 0.38) }; // 赤茶の毛
MATS[FUR_D] = { r: rp(0x5a3620, 0.2, 0.36) }; // 毛のむらと黒ずんだ脛
MATS[STRIPE] = { r: rp(0x23160f, 0.14, 0.3) }; // 黒い縞
MATS[MANE] = { r: rp(0x1c120c, 0.18, 0.3) }; // 逆立つ黒いたてがみと背の筋
MATS[BELLY] = { r: rp(0xa88a66, 0.2, 0.34) }; // 腹と喉の色の抜けた毛
MATS[BONE] = { r: rp(0xc8bc9c, 0.3, 0.34) }; // 皮を破って突き出た骨
MATS[SKIN] = { r: rp(0x86685a, 0.2, 0.34) }; // 膨れた腹の、毛の抜けた張りつめた皮
MATS[TOOTH] = { r: rp(0xe0d6bc, 0.3, 0.3) };
MATS[FLESH] = { r: rp(0x6a2420, 0.18, 0.32) };
MATS[GUM] = { r: rp(0x8a3a34, 0.18, 0.3) };
MATS[EYE] = { r: R(0xe8f2d4, 0xe8f2d4, 0xe8f2d4, 0xe8f2d4), flat: 0xe8f2d4, glow: true };
MATS[SLIT] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[IRON] = { r: rp(0x6a6460, 0.34, 0.34) }; // 錆びた鉄の首輪・枷・鎖（暗い毛と地面の上で見えるよう、明るめ）
MATS[LINK] = { r: rp(0x8a7a66, 0.34, 0.34) }; // 鎖の明るい節
MATS[CLAW] = { r: rp(0x9a8c74, 0.3, 0.34) }; // 曲がった爪（骨のような色。暗い爪だと足先が黒い塊になり、蹄に見えた）
MATS[MUZZLE] = { r: rp(0x2a1c16, 0.18, 0.3) }; // 黒ずんだ鼻面

export type HyPose = 'walk' | 'attack' | 'crouch' | 'guard' | 'stagger' | 'chain' | 'down';
export const HY_POSES: [HyPose, number][] = [['walk', 4], ['attack', 3], ['crouch', 2], ['guard', 1], ['stagger', 2], ['chain', 3], ['down', 1]];

/**
 * by は体の上下、tilt は腰の高さの差（+ で腰が上がる）、twist は腰の横へのずれ（鎖を振る）、head は頭の中心、snout は鼻面の向き、mouth は顎の開き、
 * chainUp は枷の鎖を宙へ持ち上げる度合い（0..1）。
 */
interface Rig { by: number; tilt: number; twist: number; feet: [V3, V3, V3, V3]; head: V3; snout: V3; mouth: number; tail: number; chainUp?: number }

const FX = 4.2, FY = 9.4, HX = 1.6, HY = -10.2;
function rigOf(pose: HyPose, f: number): Rig {
  const st = (o: [number, number, number, number], up: [number, number, number, number] = [0, 0, 0, 0], sx = 0): [V3, V3, V3, V3] => [
    [-FX, FY + o[0], 1 + up[0]], [FX, FY + o[1], 1 + up[1]], [-HX + sx, HY + o[2], 1 + up[2]], [HX + sx, HY + o[3], 1 + up[3]],
  ];
  const head: V3 = [0, 14.8, 17.6], snout: V3 = [0, 0.9, -0.38];
  switch (pose) {
    case 'walk': {
      const k = (i: number) => (f + [0, 2, 1, 3][i]) % 4, sw = (i: number) => [-3, 0, 3, 0][k(i)], up = (i: number) => (k(i) === 1 ? 1.6 : 0);
      return { by: f % 2 ? -0.4 : 0, tilt: 0, twist: 0, feet: st([sw(0), sw(1), sw(2), sw(3)], [up(0), up(1), up(2), up(3)]), head: add(head, [0, 0, f % 2 ? -0.4 : 0]), snout, mouth: 0, tail: f % 2 ? 1 : -1 };
    }
    case 'attack':
      // 身を沈める：前を低く、後ろ脚を引き寄せて溜める。跳ぶ：前脚を前へ、後ろ脚を後ろへ伸ばし、顎を開く。噛む：頭を下げて顎を開く。
      if (f === 0) return { by: -4.6, tilt: -0.4, twist: 0, feet: st([3.4, 3.4, 4, 4]), head: [0, 16.8, 11.4], snout: [0, 1, -0.05], mouth: 0.3, tail: -1 }; // 体ごと低く、頭を前へ水平に突き出す
      if (f === 1) return { by: 3.2, tilt: -1.4, twist: 0, feet: st([6, 6, -6, -5], [5, 4.4, 3, 3.4]), head: [0, 18.4, 20.4], snout: [0, 0.96, -0.28], mouth: 1, tail: 0 };
      return { by: -2.2, tilt: 1.6, twist: 0, feet: st([2.6, 1.4, 0.6, -0.6]), head: [0, 17.4, 8.4], snout: [0, 0.45, -0.9], mouth: 1, tail: 0 }; // 頭を地まで下げて、押し倒した者の首に噛みつく
    case 'crouch':
      // 溜めはじめ：肩を落とし、頭を前へ下げて獲物を見据える。溜めきる：胸を地すれすれまで伏せ、腰を高く残して後ろ脚を体の下へ引き寄せ、尾を立てる。
      if (f === 0) return { by: -2.0, tilt: 0.2, twist: 0, feet: st([1.6, 1.6, 1.4, 1.4]), head: [0, 16.4, 14.6], snout: [0, 0.98, -0.2], mouth: 0.2, tail: -0.4 };
      return { by: -6.4, tilt: 2.6, twist: 0, feet: st([4.4, 4.0, 6.6, 6.2]), head: [0, 17.6, 10.2], snout: [0, 1, 0.08], mouth: 0.7, tail: -1 };
    case 'guard': { // 前脚を開いて踏ん張り、腰を高く残したまま、頭を地まで下げて骸を食らう
      const feet = st([1.6, 0.8, 0, 0]);
      feet[0][0] -= 1.6; feet[1][0] += 1.6;
      return { by: -1.6, tilt: 3.2, twist: 0, feet, head: [0, 16.2, 6.8], snout: [0, 0.25, -1], mouth: 0.8, tail: 1 };
    }
    case 'stagger':
      return { by: -0.8, tilt: -0.6, twist: 0, feet: st([-1, 0.8, 1, -0.8]), head: [0, 13, 21.2 + f * 0.8], snout: [0, 0.6, 0.8], mouth: 1, tail: 0 };
    case 'chain': // 腰をよじって、枷の鎖を横へ振る（0 は溜め、1 は振り抜いた所、2 は振り上げ）
      if (f === 2) return { by: -0.2, tilt: 0.8, twist: -1.6, feet: st([0.6, -0.4, -2.6, 0.4], [0, 0, 3.8, 0], -0.8), head: [-3.0, 12.8, 16.4], snout: [-0.7, 0.4, -0.3], mouth: 0.6, tail: 1, chainUp: 1 };
      if (f === 0) return { by: -0.6, tilt: 0.4, twist: -3.4, feet: st([0, 0, 0, 0], [0, 0, 0, 1.6], -1.6), head: [1.8, 14.4, 15.6], snout: [0.3, 0.86, -0.4], mouth: 1, tail: 1, chainUp: 0.55 };
      return { by: -0.6, tilt: 0.4, twist: f === 0 ? -3.4 : 4.2, feet: st([0, 0, 0, 0], [0, 0, f === 0 ? 0 : 1.6, f === 0 ? 1.6 : 0], f === 0 ? -1.6 : 2), head: [f === 0 ? 1.8 : -2, 14.4, 15.6], snout: [f === 0 ? 0.3 : -0.3, 0.86, -0.4], mouth: 1, tail: f === 0 ? 1 : -1 };
    default:
      return { by: 0, tilt: 0, twist: 0, feet: st([0, 0, 0, 0]), head, snout, mouth: 0, tail: 0 };
  }
}

const cache = new Map<string, Model>();
/** fed は食べた骸の数（腹が重く垂れる）。 */
export function hyena(pose: HyPose, f: number, fed = 0, r = 1): Model {
  const key = `${pose}:${f}:${fed}:${r}`;
  let m = cache.get(key);
  if (!m) {
    if (pose === 'down') {
      // 腹を地に着けて崩れ、四肢を横へ投げ出し、頭を地に伏せる（横倒しは前と後ろから見ると何の形か読めなかった）。
      const lie: Rig = { by: -10, tilt: 0, twist: 0, feet: [[-FX - 5, FY + 3, 1], [FX + 5, FY + 2, 1], [-HX - 5, HY - 3, 1], [HX + 5, HY - 2, 1]], head: [1.2, 16.6, 14], snout: [0.2, 0.9, -0.4], mouth: 1, tail: 1 }; // 頭の高さは体と一緒に by だけ下がる
      m = build(lie, fed, r);
    } else m = build(rigOf(pose, f), fed, r);
    cache.set(key, m);
  }
  return m;
}

function build(g: Rig, fed: number, r: number): Model {
  const m = new Model(r, MATS, 26, 34);
  const by = g.by;
  // 胴の上の線：肩（y 6）が高く盛り上がり、腰（y -10）へまっすぐ落ちる。下の線：胸は深く、腹は巻き上がり、食べると垂れる。
  const back = (y: number) => (y < 0 ? g.tilt * (-y / 12) : 0);
  const topAt = (y: number) => (y > 6 ? 23 - (y - 6) * 0.9 : 23 - (6 - y) * 0.55) + Math.max(0, 1 - ((y - 5) / 3.5) ** 2) * 1.4 + back(y) + by;
  // 飢えた体：胸は深いが、腹は背の方へ巻き上がるほど痩せ、腰は細い。骸を食べるたびに、痩せた体のまま腹だけが膨れて垂れる。
  const gut = Math.min(4, fed);
  const sag = (y: number) => (y > -6 && y < 4 ? Math.sin(((y + 6) / 10) * Math.PI) * gut * 1.4 : 0);
  const thin = (y: number) => (y > 4 ? 11 : y > -5 ? 11 + (4 - y) * 0.48 : 15.3 - (-5 - y) * 0.3) + back(y) + by; // 食べる前の腹の線
  const botAt = (y: number) => thin(y) - sag(y);
  // 幅：肩が広く、腹から腰へ細くくびれる（前と後ろで幅が大きく違う）。腹は食べると横に張る。
  const half = (y: number) => (y > 2 ? 5.0 : y > -5 ? 2.8 + ((y + 5) / 7) * 2.2 : 2.9);
  const sx = (y: number) => (y < 0 ? g.twist * (-y / 12) : 0); // 腰を横へよじる
  m.fill(Part.Body, [-9, -13, Math.max(0, 6 + by - 6)], [9, 12, 27 + by], (x, y, z) => {
    if (y > 10.4 || y < -12) return 0;
    const t = topAt(y), b0 = thin(y), xx = x - sx(y);
    if (z > t) return 0;
    const ey = y > 8.6 ? ((y - 8.6) / 1.8) ** 2 : y < -10.4 ? ((y + 10.4) / 1.6) ** 2 : 0;
    if (z < b0) {
      // 膨れた腹：痩せた体の下に、丸く張った袋が垂れる。張りつめた皮は色が抜け、暗い筋（血の管）が走る。
      const sg = sag(y);
      if (sg <= 0) return 0;
      const cz = b0, rz = sg + 1.2, rx = half(y) * 0.8 + sg * 0.35;
      if ((xx / rx) ** 2 + ((z - cz) / rz) ** 2 > 1) return 0;
      // 上は毛のまま膨れ、下ほど毛が抜けて、張りつめた色の悪い皮に暗い血の管が浮く。
      if (z > cz - rz * 0.35) return hsh(x, y, z, 76) < 0.2 ? FUR_D : FUR;
      return hsh(x * 1.3, y * 0.5, z * 1.3, 75) < 0.14 ? FLESH : SKIN;
    }
    const ez = ((z - (t + b0) / 2) / ((t - b0) / 2)) ** 2;
    if ((xx / half(y)) ** 2 + ez + ey > 1.08) return 0;
    const b = b0;
    if (Math.abs(xx) < 0.8 && z > t - 1.6) return MANE; // 背の一本の黒い筋
    if (z < b + (t - b) * 0.3 && Math.abs(xx) < half(y) * 0.75) return BELLY;
    // 浮いた肋：胸の後ろから腹の前まで、皮の上に肋が一本ずつ浮き、間は暗く落ちくぼむ。
    if (y > -2 && y < 4.6 && Math.abs(xx) > half(y) * 0.5 && z > b + 0.8 && z < t - 2.4) return Math.sin(y * 2.4) > 0.25 ? BELLY : STRIPE;
    // 黒い縞：肩の後ろから腰まで、背から斜め後ろ下へ流れる帯。
    if (y < 4 && Math.abs(xx) > half(y) * 0.3 && Math.sin((y + (z - b) * 0.45) * 0.95) > 0.45) return STRIPE;
    return FUR;
  });
  // 盛り上がった肩：肩甲骨の塊が左右に張り出し、前から見ると肩幅が腰の倍近くある。
  for (const k of [-1, 1]) m.ell(Part.Body, [k * 4.4, 6.2, topAt(6.2) - 5.2], 1.9, 3.4, 3.2, FUR);
  // たてがみ：頭の後ろから背の中ほどまで、黒い毛が高く逆立つ（肩で最も高い）。
  for (let y = -3; y <= 10; y += 0.7) {
    const t = y > 8 ? topAt(8) + (y - 8) * 0.6 : topAt(y), h = 1.6 + Math.max(0, 1 - ((y - 5.5) / 5.5) ** 2) * 4.2 + hsh(y, 3, 1, 71) * 1.2;
    for (const k of [-0.8, 0, 0.8]) m.cap(Part.Body, [sx(y) + k, y, t - 0.8], [sx(y) + k * 1.6 + (hsh(y, 5, k, 73) - 0.5) * 0.8, y - 1.2, t + h * (k ? 0.7 : 1)], 0.55, MANE); // 幅のある房にして、前と後ろからも見える
  }
  // 痩せて皮の下から突き出た腰骨と、肩の骨の峰。
  for (const k of [-1, 1]) m.ell(Part.Body, [k * 2.4 + sx(-8), -8, topAt(-8) - 1.0], 1.1, 1.3, 1.0, BELLY);
  // 腰の上で皮が破れ、背骨の節が突き出る。脇腹の裂け目からは肋が突き出る（縦に長い骨。丸い点にすると目に見えた）。
  m.cap(Part.Body, [0, -3.6, topAt(-3.6) - 0.4], [0, -8.6, topAt(-8.6) - 0.4], 1.0, FLESH);
  for (let y = -4.2; y >= -8.4; y -= 1.4) m.ell(Part.Body, [0, y, topAt(y) + 0.5], 0.7, 0.5, 0.8, BONE);
  m.ell(Part.Body, [-half(-1.5) + 0.3 + sx(-1.5), -1.5, (topAt(-1.5) + thin(-1.5)) / 2 + 0.6], 0.8, 2.4, 2.4, FLESH);
  for (const y of [-2.7, -1.5, -0.3]) m.cap(Part.Body, [-half(y) - 0.1 + sx(y), y, (topAt(y) + thin(y)) / 2 + 2.2], [-half(y) - 0.2 + sx(y), y - 0.3, (topAt(y) + thin(y)) / 2 - 1.0], 0.32, BONE, true);
  // 尾：腰から下がる短く細い尾、先は黒い。
  const tb: V3 = [sx(-11), -11.2, topAt(-11) - 1.0];
  const tt: V3 = add(tb, [g.tail * 1.2, -2.4, -4.0]);
  m.cap(Part.Extra, tb, tt, 0.7, (_x, _y, _z, t) => (t > 0.5 ? MANE : FUR));
  // 脚。前脚は長く太く、肘が張る。後ろ脚は短く、深くかがんで飛節が後ろへ突き出る。足先は大きく、黒い爪。
  const tops: V3[] = [[-FX + 0.6, 6.6, botAt(6.6) + 3.2], [FX - 0.6, 6.6, botAt(6.6) + 3.2], [-HX + sx(-9), -9, botAt(-9) + 2.4], [HX + sx(-9), -9, botAt(-9) + 2.4]];
  g.feet.forEach((foot, i) => {
    const part = [Part.LegR, Part.LegL, Part.ItemR, Part.ItemL][i];
    const top = tops[i];
    // 脚：下ほど暗く（脛から下は黒ずむ）、膝の上にまばらな縞。
    // 脛は下ほど少しずつ暗くする（境目で急に色を変えると、蹄の付いた脚に見えた）。
    const legStripe = (x: number, y: number, z: number) => (z < 3 || (z < 7 && hsh(x * 2, y * 2, z * 2, 74) < (7 - z) / 4) ? FUR_D : Math.sin(z * 1.3 + i) > 0.8 ? STRIPE : FUR);
    if (i < 2) {
      const elbow: V3 = add(lerp3(top, foot, 0.42), [top[0] < 0 ? -0.6 : 0.6, -1.0, 0]);
      m.cap(part, top, elbow, 2.6, FUR);
      m.cap(part, elbow, foot, 1.7, legStripe);
    } else {
      const hock: V3 = [lerp3(top, foot, 0.5)[0], Math.min(top[1], foot[1]) - 3.0, (top[2] + foot[2]) * 0.38];
      m.cap(part, top, hock, 1.8, legStripe);
      m.cap(part, hock, foot, 1.05, FUR);
    }
    // 足：丸い足の甲から四本の指が前へ広がり、長く曲がった爪が地を掴む（角ばった塊に短い爪だと、蹄に見えた）。
    const pw = i < 2 ? 1.9 : 1.5;
    m.ell(part, [foot[0], foot[1] + 0.3, Math.max(1.0, foot[2])], pw, 1.7, 1.1, FUR);
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      const toe: V3 = [foot[0] + k * pw * 0.42, foot[1] + 1.6 - Math.abs(k) * 0.35, Math.max(0.7, foot[2] - 0.3)];
      m.ell(part, toe, 0.6, 0.85, 0.65, FUR);
      const c0: V3 = add(toe, [0, 0.6, 0.2]), c1: V3 = add(toe, [k * 0.15, 1.6, 0.2]), c2: V3 = add(toe, [k * 0.2, 2.5, -0.6]);
      m.cap(part, c0, c1, 0.36, CLAW, true);
      m.cap(part, c1, [c2[0], c2[1], Math.max(0.2, c2[2])], 0.28, CLAW, true);
    }
    // 右の後ろ脚の枷と、千切れて地に引きずる鎖（振ると横へ払う）。
    if (i === 2) {
      const ank: V3 = add(foot, [0, 0.2, 1.8]);
      m.disk(part, ank, [0, 0, 1], 1.8, 1.6, (_x, _y, _z, rr) => (rr > 0.35 ? IRON : 0));
      const swing = g.twist > 2 ? -1 : g.twist < -2 ? 1 : 0; // 振り抜いた向きと逆へ鎖が流れる
      const lift = g.chainUp ?? 0; // 振り上げる時は、鎖が脚から外へ弧を描いて宙に浮く（先ほど高く）
      let p: V3 = add(ank, [-0.8, -0.6, -0.6]);
      for (let n = 0; n < 8; n++) {
        const q: V3 = add(p, lift ? [-1.3 - lift * 0.7, -1.2 + lift * 0.3, lift * (3.2 - n * 0.62)] : swing ? [swing * -2.4, -0.5, n < 2 ? -0.3 : 0] : [-0.5, -1.9, n < 2 ? -0.5 : 0]);
        q[2] = Math.max(0.7, q[2]);
        m.cap(Part.Extra, p, q, 0.7, n % 2 ? IRON : LINK, true); // 輪を一つおきに明るくして、鎖の節に見せる
        p = q;
      }
    }
  });
  // 首：長く太く、肩の前から前上へ伸びる。喉は色が抜ける。鉄の首輪と、千切れた引き綱の端。
  const sh: V3 = [0, 8.2, topAt(8.2) - 3.6], hc: V3 = add(g.head, [0, 0, by]);
  const neckEnd = add(hc, [0, -2.0, 0]);
  m.cap(Part.Head, sh, neckEnd, 4.2, (_x, _y, z, t) => (z < sh[2] + (neckEnd[2] - sh[2]) * t - 1.6 ? BELLY : FUR));
  const col = lerp3(sh, neckEnd, 0.55);
  m.disk(Part.Head, col, [0, neckEnd[1] - sh[1], neckEnd[2] - sh[2]], 3.9, 1.6, (_x, _y, _z, rr) => (rr > 0.72 ? IRON : 0));
  let lp: V3 = add(col, [0, 0, -3.1]);
  for (let n = 0; n < 4; n++) { const q = add(lp, [0.3, 0.3, -1.4]); m.cap(Part.Head, lp, q, 0.6, n % 2 ? IRON : LINK, true); lp = q; } // 千切れた引き綱の鎖
  // 頭：細長い頭蓋と、頭の上の稜（顎の筋が付く骨の峰）。長い鼻面と厚い下顎、裂けた口に並ぶ牙。尖って後ろへ寝た耳（片方は千切れている）。
  const sd = norm(g.snout);
  m.ell(Part.Head, hc, 3.7, 4.2, 3.6, FUR);
  m.cap(Part.Head, add(hc, [0, -2.4, 2.0]), add(hc, [0, 1.4, 2.4]), 0.8, MANE); // 頭の上の稜
  const tip = add(hc, scale(sd, 6.8));
  const down: V3 = norm(cross(sd, [1, 0, 0])).map((v) => -v) as V3;
  // 上顎：付け根は太く、先へ細くなる（先まで同じ太さの筒だと、平たい鼻先の猪に見えた）。先に黒い鼻。
  const muzR = (t: number) => 2.6 - t * 1.6;
  for (let n = 0; n < 5; n++) {
    const t0 = n / 5, t1 = (n + 1) / 5;
    m.cap(Part.Head, add(hc, scale(sd, 1.4 + t0 * 5.4)), add(hc, scale(sd, 1.4 + t1 * 5.4)), muzR(t1), t0 > 0.5 ? MUZZLE : FUR);
  }
  m.ell(Part.Head, add(tip, [0, 0, 0.3]), 0.8, 0.6, 0.6, SLIT); // 黒い鼻
  const open = 2.0 + g.mouth * 2.2; // 口はいつも大きく裂けて開き、歯茎と牙が見える
  // 口は耳の下まで裂ける：口の角は目より後ろ、耳の付け根の下にある。下顎はそこから生え、先へ細くなる。
  const corner = add(add(hc, scale(sd, -1.2)), scale(down, 1.4));
  const jaw = (t: number): V3 => add(add(hc, scale(sd, -1.0 + t * 6.6)), scale(down, 1.9 + t * (open - 0.2)));
  for (let n = 0; n < 5; n++) m.cap(Part.Head, jaw(n / 5), jaw((n + 1) / 5), 1.8 - ((n + 1) / 5) * 0.9, FUR_D);
  // 裂け目に沿って、上下の歯茎がむき出しになる（唇が引きつれて、口の角まで赤い）。頭の側面の表面に描く（内に置くと頭の肉に隠れた）。
  const lipEnd = add(add(tip, scale(sd, -1.0)), scale(down, 1.0));
  for (const k of [-1, 1]) {
    m.cap(Part.Head, add(corner, [k * 3.1, 0, 0]), add(lipEnd, [k * 1.3, 0, 0]), 0.6, GUM, true); // 上の歯茎
    m.cap(Part.Head, add(corner, [k * 3.0, 0, 0]), add(corner, [k * 2.6, 0.4, -0.9]), 0.55, SLIT, true); // 口の角の暗い切れ込み
  }
  m.cap(Part.Head, corner, lipEnd, 0.75, GUM);
  m.cap(Part.Head, jaw(0.02), jaw(0.85), 0.7, GUM);
  // 牙：上の犬歯は鼻先の近くから下へ長く垂れ、下顎の外を越える。下の犬歯は短く上へ（長く上へ突き出すと、猪の牙に見えた）。
  // 奥には小さな歯がまばらに並ぶ（細かく密に並べると、白い塊になった）。
  for (const k of [-1, 1]) {
    const a = add(add(tip, scale(sd, -1.2)), scale(down, 0.9));
    const w = muzR(0.8) * 0.7;
    m.cap(Part.Head, add(a, [k * w, 0, 0]), add(add(a, [k * w, 0, 0]), scale(down, 2.2)), 0.42, TOOTH, true); // 上の犬歯（鼻面の下に寄せ、前から見て横へ張り出す牙にしない）
    const b0 = add(jaw(0.85), [k * (w - 0.5), 0, 0]);
    m.cap(Part.Head, b0, add(b0, scale(down, -1.0)), 0.42, TOOTH, true); // 下の犬歯
    // 口の角まで、上下にまばらな歯が並ぶ（裂けた口の長さが歯の並びで分かる）。
    for (const t of [0.15, 0.4, 0.62]) {
      const q = lerp3(corner, add(tip, scale(sd, -1.2)), t);
      const wx = 3.0 - t * 1.6; // 頭の側面の表面に沿う
      m.cap(Part.Head, add(q, [k * wx, 0, 0]), add(add(q, [k * wx, 0, 0]), scale(down, 1.0)), 0.32, TOOTH, true); // 上の歯
      const qb = add(jaw(t * 0.9 + 0.05), [k * (1.7 - t * 0.6), 0, 0]);
      m.cap(Part.Head, qb, add(qb, scale(down, -0.8)), 0.28, TOOTH, true); // 下の歯
    }
  }
  m.cap(Part.Head, add(hc, [-2.6, 1.6, 2.0]), add(hc, [2.6, 1.6, 2.0]), 0.8, MANE); // 目の上に張り出した暗い眉の骨
  // 白く濁って光る目（1 ピクセルだと暗い所で見失うので、小さな玉にする）。
  for (const k of [-1, 1]) m.ell(Part.Head, add(hc, [k * 2.9, 2.7, 1.2]), 0.6, 0.6, 0.5, EYE);
  m.cap(Part.Head, add(hc, [-1.9, -1.2, 2.4]), add(hc, [-2.6, -2.8, 6.0]), 0.9, MANE); // 尖って立ち、少し後ろへ反った耳（頭の輪郭で、猪や熊と見分ける）
  m.cap(Part.Head, add(hc, [-2.6, -2.8, 6.0]), add(hc, [-2.8, -3.4, 6.8]), 0.5, MANE);
  m.cap(Part.Head, add(hc, [1.8, -1.6, 2.2]), add(hc, [2.4, -2.6, 3.2]), 0.7, FLESH); // 千切れた耳の根
  // 毛のむら（同じ色が平たく塗られて見えないように）。
  for (let i = 0; i < m.mat.length; i++) {
    if (m.mat[i] !== FUR) continue;
    const x = (i % m.w) / m.r, y = (Math.floor(i / m.w) % m.d) / m.r, z = Math.floor(i / (m.w * m.d)) / m.r;
    if (hsh(x * 0.35, y * 0.35, z * 0.35, 72) < 0.22) m.mat[i] = FUR_D; // 大きめのむら（細かい点にすると、ぬいぐるみの毛羽に見えた）
  }
  return m;
}

function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
