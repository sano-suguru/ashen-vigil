// 鳴り続ける鐘（主の系統の五つ目。設計書 §51）を積み重ねで作る。見捨てられた町で、助けを呼んで鐘を鳴らし続け、綱を握ったまま死んだ者の骸。
//   死に方の歪み：台から引きちぎった鐘を、軛（くびき）の横木で背に負う。背骨は首の後ろから上へ伸びて鐘の頂に食い込み、骸と鐘は一つになっている。
//   鐘の綱は胸から入って両腕に幾重にも巻きつき、手首から地へ垂れる（握りしめた綱が、手から離れなくなった）。
//   体は干からびて人より長く伸び、鐘の重みで二つ折れに前へかがむ。長い腕は地に届きそう。頭は低く垂れ、顎の外れた口が開き、細い髪が垂れる。
//   鐘は大きな青銅で、緑青が吹き、横腹に一筋のひび。口から錆びた舌（鐘を打つ玉）が垂れる。
// 姿：歩き 4・攻撃 3（鐘を右へ振りかぶる・左へ打ちつける・振り抜く）・構え 1（かがんで動かない）・鳴らす 2（背を反らして鐘を高く上げる・
//   前へ打ち下ろして鳴らす）・よろめき 2・倒れ 1（前へ崩れ、鐘は横に転がる）。
import { Model, Part, ramp, hsh, pitch, add, lerp3, type Mat, type V3 } from './kit';

const SKIN = 1, BONE = 2, GAP = 3, BRONZE = 4, PATINA = 5, CRACK = 6, ROPE = 7, WOOD = 8, IRON = 9, EYE = 10, HAIR = 11, RAG = 12;
const MATS: Mat[] = [];
MATS[SKIN] = { r: ramp(0x6e6252, 0.22, 0.34) }; // 干からびた皮
MATS[BONE] = { r: ramp(0xa49a80, 0.28, 0.36) };
MATS[GAP] = { r: ramp(0x161210), flat: 0x161210 };
MATS[BRONZE] = { r: ramp(0x7a5a32, 0.3, 0.36) };
MATS[PATINA] = { r: ramp(0x4e7a66, 0.24, 0.34) };
MATS[CRACK] = { r: ramp(0x100c0a), flat: 0x100c0a };
MATS[ROPE] = { r: ramp(0x6a5a3c, 0.2, 0.3) };
MATS[WOOD] = { r: ramp(0x4e3c28, 0.2, 0.32) };
MATS[IRON] = { r: ramp(0x4c4440, 0.22, 0.32) };
MATS[EYE] = { r: ramp(0xa8d8e0), flat: 0xa8d8e0, glow: true }; // 淡く青い、死霊の色の目
MATS[HAIR] = { r: ramp(0x8a8478, 0.2, 0.3) };
MATS[RAG] = { r: ramp(0x3e3830, 0.18, 0.3) };

export type TlPose = 'walk' | 'attack' | 'guard' | 'heave' | 'stagger' | 'down';
export const TL_POSES: [TlPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['heave', 2], ['stagger', 2], ['down', 1]];

/** 姿のリグ。tilt は胴の前へのかがみ、bellUp は鐘を背から持ち上げる高さ、bellTip は鐘の口を後ろ（+）・前（-）へ傾ける角度、
 * bellSide は鐘を左右へ振る量（+ で左）、head は頭の上げ下げ（+ で上げる）、hands は左右の手の位置。 */
interface Rig { stride: [number, number]; lift: [number, number]; crouch: number; tilt: number; bellUp: number; bellTip: number; bellSide: number; head: number; handR: V3; handL: V3 }

function rigOf(pose: TlPose, f: number): Rig {
  const base: Rig = { stride: [0, 0], lift: [0, 0], crouch: 1, tilt: 0.55, bellUp: 0, bellTip: 0.15, bellSide: 0, head: 0, handR: [-5.4, 6, 6], handL: [5.4, 6, 6] };
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      return { ...base, stride: [s * 3, -s * 3], lift: [f === 3 ? 1.4 : 0, f === 1 ? 1.4 : 0], bellSide: s * 0.15, handR: [-5.4, 6 - s * 1.5, 6], handL: [5.4, 6 + s * 1.5, 6] };
    }
    case 'guard': return { ...base, crouch: 2, tilt: 0.7, handR: [-5, 7, 3], handL: [5, 7, 3] };
    case 'attack':
      if (f === 0) return { ...base, tilt: 0.45, bellSide: -0.6, handR: [-7, 3, 10], handL: [3, 7, 8], head: 0.1 };
      if (f === 1) return { ...base, tilt: 0.6, stride: [2, -2], bellSide: 0.7, handR: [-3, 8, 7], handL: [7, 3, 9] };
      return { ...base, tilt: 0.65, stride: [2, -2.4], bellSide: 0.9, handR: [-2, 8, 5], handL: [7.5, 2, 7] };
    case 'heave':
      return f === 0
        ? { ...base, crouch: 0, tilt: -0.05, bellUp: 4, bellTip: 0.55, head: 0.7, handR: [-6, 2, 20], handL: [6, 2, 20] }
        : { ...base, crouch: 2.4, tilt: 0.85, bellUp: -1, bellTip: -0.35, head: -0.2, stride: [2.5, -2], handR: [-5, 9, 2], handL: [5, 9, 2] };
    case 'stagger': return { ...base, tilt: 0.2 - f * 0.1, crouch: 2 + f, bellTip: 0.5, bellSide: f ? -0.4 : 0.4, head: 0.4, handR: [-7.5, 1, 10], handL: [7.5, 1, 10] };
    default: return base;
  }
}

const cache = new Map<string, Model>();
export function toller(pose: TlPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = pose === 'down' ? fallen(r) : build(rigOf(pose, f), r)));
  return m;
}

function build(g: Rig, r: number): Model {
  const m = new Model(r, MATS, 24, 46);
  const hip = 15 - g.crouch, top = hip + 10;
  const pelvis: V3 = [0, 0, hip];
  const T = (p: V3) => pitch(p, pelvis, g.tilt);

  // 脚：人より長い、干からびた脚。膝が前へ大きく折れる。
  for (const [i, sd] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const hipJ: V3 = [sd * 2.2, 0, hip - 0.5], foot: V3 = [sd * 2.6, g.stride[i], 1 + g.lift[i]];
    const knee: V3 = add(lerp3(hipJ, foot, 0.5), [sd * 0.4, 2.6 + g.crouch * 0.8, 0]);
    m.cap(part, hipJ, knee, 1.05, SKIN);
    m.cap(part, knee, foot, 0.85, SKIN);
    m.ell(part, knee, 1.1, 1.1, 1.0, BONE);
    m.box(part, foot[0] - 0.7, foot[1] - 0.6, foot[2] - 1, foot[0] + 0.7, foot[1] + 2.4, foot[2] - 0.2, SKIN);
  }
  // 腰のぼろ。
  m.fill(Part.Body, [-4, -4, hip - 4], [4, 4, hip + 2], (x, y, z) => {
    const d = (x / 2.9) ** 2 + (y / 2.1) ** 2;
    if (d > 1 || z < hip - 3.5 || z > hip + 1) return 0;
    if (z < hip - 1.2 && hsh(x, 0, 0, 11) < (hip - 1.2 - z) / 2.3) return 0;
    return RAG;
  });
  // 胴：痩せて長い。皮が肋に張りつき、肋の間は落ちくぼむ。
  m.fill(Part.Body, [-6, -6, hip - 2], [6, 8, top + 8], (x, y, z) => {
    const [lx, ly, lz] = pitch([x, y, z], pelvis, -g.tilt);
    if (lz < hip + 0.5 || lz > top) return 0;
    const rx = 3.1 - Math.max(0, hip + 3 - lz) * 0.4, e = (lx / rx) ** 2 + ((ly - 0.1) / 2.2) ** 2;
    if (e > 1) return 0;
    if (e < 0.6) return GAP;
    if (lz > hip + 4 && Math.floor(lz) % 2 === 1 && ly > 0.4) return GAP; // 肋の間のくぼみ
    return lz > hip + 4 && ly > 0.4 ? BONE : SKIN;
  });
  const shR = T([-3.8, 0, top - 0.6]), shL = T([3.8, 0, top - 0.6]);
  m.cap(Part.Body, shR, shL, 0.8, SKIN);

  // 鐘：背の上に、軛の横木で負う。口は下（と少し後ろ）を向く。
  const back = T([0, -2.6, top - 0.5]);
  const crown: V3 = add(back, [g.bellSide * 6, -2.5 - g.bellTip * 3, 10 + g.bellUp]);
  const axis = norm([g.bellSide * 0.6, -Math.sin(g.bellTip), -Math.cos(g.bellTip)]); // 頂から口へ
  const BL = 15, mouth = add(crown, scale(axis, BL));
  m.fill(Part.Extra, add(lerp3(crown, mouth, 0.5), [-12, -12, -12]), add(lerp3(crown, mouth, 0.5), [12, 12, 12]), (x, y, z) => {
    const d: V3 = [x - crown[0], y - crown[1], z - crown[2]];
    const t = dot(d, axis) / BL;
    if (t < -0.06 || t > 1.02) return 0;
    const w = Math.hypot(...sub(d, scale(axis, t * BL)));
    const rad = 2.8 + 4.6 * Math.max(0, t) ** 1.5 + (t > 0.9 ? (t - 0.9) * 8 : 0);
    if (w > rad) return 0;
    if (t > 0.05 && w < rad - 1.4) return t > 0.96 ? 0 : GAP; // 中は暗い空洞、口は開く
    const ang = Math.atan2(d[0], d[1] + 0.001);
    if (Math.abs(ang - 0.9) < 0.12 && t > 0.15 && t < 0.92) return CRACK; // 横腹のひび
    if (t > 0.86 || hsh(x * 0.7, y * 0.7, z * 0.7, 13) < 0.3) return PATINA;
    return BRONZE;
  });
  m.cap(Part.Extra, crown, add(crown, scale(axis, -1.6)), 1.2, BRONZE); // 頂の吊り手
  const tongue = add(mouth, scale(axis, -2));
  m.cap(Part.Extra, add(crown, scale(axis, 2)), tongue, 0.5, IRON);
  m.ell(Part.Extra, add(tongue, scale(axis, 0.8)), 1.3, 1.3, 1.3, IRON); // 鐘の舌
  // 軛の横木：両肩の上から鐘の頂へ。背骨は首の後ろから上へ伸び、鐘の頂に食い込む。
  const yokeR = add(shR, [-1.5, -1.5, 1.6]), yokeL = add(shL, [1.5, -1.5, 1.6]);
  m.cap(Part.Extra, yokeR, yokeL, 0.9, WOOD);
  m.cap(Part.Extra, yokeR, add(crown, [-1, 0, 0]), 0.6, ROPE);
  m.cap(Part.Extra, yokeL, add(crown, [1, 0, 0]), 0.6, ROPE);
  for (let i = 0; i <= 6; i++) {
    const p = lerp3(back, crown, i / 6);
    m.ell(Part.Body, p, 0.8, 0.8, 0.8, BONE); // 鐘へ伸びた背骨の節
  }

  // 腕：長い骨の腕に、鐘の綱が幾重にも巻きつく。綱は胸から入り、手首から地へ垂れる。
  const arm = (part: Part, sh: V3, hand: V3, sd: number) => {
    const elbow = add(lerp3(sh, hand, 0.5), [sd * 1.4, -1.2, 0.4]);
    m.cap(part, sh, elbow, 0.75, SKIN);
    m.cap(part, elbow, hand, 0.65, SKIN);
    m.ell(part, hand, 1.0, 1.0, 0.9, SKIN);
    for (let i = 0; i < 6; i++) {
      const p = lerp3(elbow, hand, i / 6 + 0.04), q = lerp3(elbow, hand, (i + 0.7) / 6);
      m.cap(part, add(p, [0.5, 0, 0.5]), add(q, [-0.5, 0, -0.5]), 0.45, ROPE); // 巻きついた綱
    }
    m.cap(Part.Extra, hand, [hand[0] + sd * 0.6, hand[1] + 2, 0.5], 0.45, ROPE); // 手首から地へ垂れる綱
    return elbow;
  };
  arm(Part.ArmR, shR, g.handR, -1);
  arm(Part.ArmL, shL, g.handL, 1);
  m.cap(Part.Extra, T([0, 1.8, top - 3]), lerp3(shR, g.handR, 0.4), 0.45, ROPE); // 胸から腕へ入る綱
  m.cap(Part.Extra, T([0, 1.8, top - 3]), lerp3(shL, g.handL, 0.4), 0.45, ROPE);

  // 頭：低く垂れ、顎の外れた口が開く。細い髪が垂れる。目は淡く青く光る。
  const neck = T([0, 1.6, top + 0.6]);
  const hc = add(T([0, 3.6, top + 1.2 + g.head * 2]), [0, 0, g.head * 2]);
  const look = norm([0, Math.cos(g.tilt * 0.6 - g.head), -Math.sin(g.tilt * 0.6 - g.head)]);
  m.cap(Part.Head, T([0, 0.4, top - 0.4]), neck, 0.7, SKIN);
  m.ell(Part.Head, hc, 2.0, 2.3, 2.3, SKIN);
  m.ell(Part.Head, add(hc, add(scale(look, 1.2), [0, 0, -1.8])), 1.2, 1.2, 1.6, GAP); // 開いた口
  m.cap(Part.Head, add(hc, add(scale(look, 1.4), [0, 0, -2.2])), add(hc, add(scale(look, 2.2), [0, 0, -3.8])), 0.6, BONE); // 外れた顎
  for (const sd of [-1, 1]) m.feature(add(hc, add(scale(look, 1.9), [sd * 0.9, 0, 0.5])), look, EYE);
  for (let i = 0; i < 7; i++) {
    const a = add(hc, [(i - 3) * 0.6, -0.6, 1.6]);
    m.cap(Part.Head, a, add(a, [(i - 3) * 0.3, 1.2 + (i % 2), -4 - (i % 3)]), 0.3, HAIR);
  }
  return m;
}

/** 倒れた姿：前へ崩れた干からびた体と、横に転がった鐘。 */
function fallen(r: number): Model {
  const m = new Model(r, MATS, 24, 16);
  m.cap(Part.Body, [-6, 2, 1.4], [6, 2, 1.6], 2.2, SKIN);
  for (let i = 0; i < 5; i++) m.cap(Part.Body, [-4 + i * 2, 3.4, 1.8], [-4 + i * 2, 4.2, 1.6], 0.5, BONE);
  m.ell(Part.Head, [8, 3, 2], 2, 2.2, 1.8, SKIN);
  m.cap(Part.ArmR, [-4, 4, 1], [-12, 9, 0.8], 0.6, SKIN);
  m.cap(Part.ArmL, [4, 4, 1], [10, 10, 0.8], 0.6, SKIN);
  m.cap(Part.Extra, [-12, 9, 0.8], [-4, 14, 0.6], 0.45, ROPE);
  // 横に転がった鐘（口は横を向く）。
  const crown: V3 = [-2, -10, 7], axis: V3 = [0.95, 0, -0.3], BL = 15;
  m.fill(Part.Extra, [-10, -20, 0], [16, 0, 15], (x, y, z) => {
    const d: V3 = [x - crown[0], y - crown[1], z - crown[2]];
    const t = dot(d, axis) / BL;
    if (t < -0.05 || t > 1) return 0;
    const w = Math.hypot(...sub(d, scale(axis, t * BL))), rad = 2.8 + 4.6 * Math.max(0, t) ** 1.5;
    if (w > rad || z < 0.5) return 0;
    if (t > 0.05 && w < rad - 1.4) return GAP;
    return hsh(x * 0.7, y * 0.7, z * 0.7, 13) < 0.3 || t > 0.86 ? PATINA : BRONZE;
  });
  return m;
}

function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
