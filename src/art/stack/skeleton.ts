// 骸骨兵を積み重ねで作り込む（すべての姿）。見本は前のドット絵（消した）。
//   錆びた鉄の円錐の兜（鼻当て）・赤く光る目・暗い隙間のある肋骨・暗いぼろの腰布・細い骨の手足。
//   右手に錆びた剣（刃は鉄の灰色に錆の点）、左腕に丸い木の盾（鉄の縁・中央の鋲・上が欠けている）。
//   背丈は兜の先まで 30。
// 姿：歩き 4・攻撃 3（振りかぶる・振り下ろす＋軌跡・振り抜く）・構え 1（盾を前へ）・よろめき 2・倒れ 1（骨の山）。
import { Model, Part, ramp, hsh, pitch, add, lerp3, type Mat, type V3 } from './kit';

// 素材（色は前のドット絵と同じ）。
const BONE = 1, GAP = 2, RAG = 3, HELM = 4, RUST = 5, EYE = 6, SLIT = 7, BLADE = 8, WOOD = 9, WOOD_D = 10, RIM = 11, LEATHER = 12, BOSS = 14, BONE_OLD = 15;
const MATS: Mat[] = [];

MATS[BONE] = { r: ramp(0xa59c82, 0.3, 0.38) };
MATS[BONE_OLD] = { r: ramp(0x8f8670, 0.25, 0.36) };
MATS[GAP] = { r: ramp(0x1f1b18), flat: 0x1f1b18 };
MATS[RAG] = { r: ramp(0x4a4136, 0.2, 0.3) };
MATS[HELM] = { r: ramp(0x4a4b51, 0.22, 0.3) };
MATS[RUST] = { r: ramp(0x7a5844, 0.18, 0.3) };
MATS[EYE] = { r: ramp(0xd0502e), flat: 0xd0502e, glow: true };
MATS[SLIT] = { r: ramp(0x0e0a08), flat: 0x0e0a08 };
MATS[BLADE] = { r: ramp(0x686a70, 0.3, 0.36) };
MATS[WOOD] = { r: ramp(0x7a5a37) };
MATS[WOOD_D] = { r: ramp(0x5e452a) };
MATS[RIM] = { r: ramp(0x4a4b51, 0.15, 0.3) };
MATS[BOSS] = { r: ramp(0x8d93a0, 0.3, 0.36) };
MATS[LEATHER] = { r: ramp(0x6a4a2f) };
// 守りを率いた者（設計書 §51）の装い：色の褪せた陣羽織と町の印、兜の飾り毛、角笛、裾の千切れた外套。
const CLOTH = 16, EMBLEM = 17, PLUME = 18, HORN = 19, CLOAK = 20;
MATS[CLOTH] = { r: ramp(0x5a4a3a, 0.2, 0.3) };
MATS[EMBLEM] = { r: ramp(0x7a2e26, 0.2, 0.3) };
MATS[PLUME] = { r: ramp(0x8a3428, 0.22, 0.3) };
MATS[HORN] = { r: ramp(0xc8b894, 0.25, 0.34) };
MATS[CLOAK] = { r: ramp(0x33302c, 0.18, 0.3) };

export type SkPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down' | 'emerge';
export const SK_POSES: [SkPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1], ['emerge', 6]];

/** 姿のリグ。手の位置と剣の向き・盾の向きで決める（右手は -x の側）。 */
interface Rig {
  stride: [number, number]; // 右足・左足の前後（+ が前）
  lift: [number, number];
  crouch: number;
  /** 胴を前へ倒す角度（- で後ろへ反る）。 */
  tilt: number;
  head: V3;
  handR: V3;
  sword: V3;
  handL: V3;
  /** 盾の面の向き（外側）。 */
  shieldN: V3;
}

function rigOf(pose: SkPose, f: number): Rig {
  const base: Rig = {
    stride: [0, 0], lift: [0, 0], crouch: 0, tilt: 0.05, head: [0, 0, 0],
    handR: [-4.6, 1, 13.5], sword: [0, 0.55, -0.83], handL: [4.4, 1.5, 15], shieldN: [0.45, 0.89, 0],
  };
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      base.stride = [s * 2.5, -s * 2.5];
      base.lift = [f === 3 ? 1.2 : 0, f === 1 ? 1.2 : 0];
      base.handR = [-4.6, 1 - s * 1.5, 13.5 + (f % 2) * 0.3];
      base.handL = [4.4, 1.5 + s * 0.8, 15];
      return base;
    }
    case 'attack':
      if (f === 0) return { ...base, tilt: -0.05, handR: [-3.6, -1.2, 27.5], sword: [0, -0.45, 0.89], handL: [4.2, 2.6, 16], shieldN: [0.5, 0.86, 0] };
      if (f === 1) return { ...base, crouch: 1, tilt: 0.22, stride: [2, -2], handR: [-1.2, 6, 15], sword: [0.4, 0.88, -0.25], handL: [4.2, 2, 15], shieldN: [0.6, 0.8, 0] };
      return { ...base, tilt: 0.12, stride: [1, -1], handR: [-2, 6.2, 11.5], sword: [0.15, 0.6, -0.78], handL: [4.3, 1.8, 15] };
    case 'guard':
      return { ...base, crouch: 1, stride: [1, -1], handL: [1.6, 4.2, 18], shieldN: [0.05, 1, 0], handR: [-4.6, 0.5, 13.5], sword: [0, 0.35, -0.94] };
    case 'stagger':
      if (f === 0) return { ...base, tilt: -0.14, head: [0.6, -0.8, 0], lift: [1, 0], handR: [-4.2, -1, 27], sword: [-0.15, -0.3, 0.94], handL: [7.2, 0, 19.5], shieldN: [0.3, 0.6, 0.74] };
      return { ...base, crouch: 1, tilt: -0.22, head: [-0.5, -0.6, -0.8], lift: [0, 1], stride: [0.6, -1.4], handR: [-7.6, 0.6, 19], sword: [-0.9, 0.1, -0.42], handL: [7.6, 0, 19], shieldN: [0.4, 0.4, 0.82] };
    case 'emerge':
      return emergeRig(base, f);
    default:
      return base;
  }
}

/**
 * 土の下から這い出す（屍者と同じ流れ。resgear.ts の emergeRisen）：0 錆びた剣が土を突き破って上へ・1 剣と盾を土の縁に突く・
 * 2 頭と肩が出る・3 剣にすがって身を乗り出し、腰まで出る・4 片膝を立て、剣を杖に脚を引き抜く・5 前かがみに立つ。
 */
function emergeRig(b: Rig, f: number): Rig {
  switch (f) {
    case 0: return { ...b, tilt: 0.1, head: [0, 0.4, -0.6], handR: [-3.2, 1.6, 29.5], sword: [0, 0.12, 0.99], handL: [4.4, 1.5, 15] };
    case 1: return { ...b, tilt: 0.12, head: [0, 0.5, -0.8], handR: [-5.4, 2.6, 25.6], sword: [-0.1, 0.35, -0.93], handL: [5.2, 2.6, 25.6], shieldN: [0.15, 0.3, 0.94] };
    case 2: return { ...b, tilt: 0.3, head: [0, 0.3, -0.5], handR: [-6.4, 2.6, 21.8], sword: [0.2, 0.6, -0.78], handL: [6.4, 2.4, 21.8], shieldN: [0.3, 0.3, 0.9] };
    case 3: return { ...b, tilt: 0.45, handR: [-4.2, 6.2, 13.8], sword: [0, 0.4, -0.92], handL: [4.6, 5.6, 13.8], shieldN: [0.5, 0.6, 0.62] };
    case 4: return { ...b, crouch: 4, tilt: 0.4, stride: [2.6, -2.4], lift: [2.4, 0], handR: [-3.4, 5.6, 11], sword: [0, 0.3, -0.95], handL: [4.4, 3.0, 12] };
    default: return { ...b, crouch: 1.5, tilt: 0.25, stride: [1, -1], handR: [-4.4, 2.4, 13.5], sword: [0, 0.5, -0.85], handL: [4.4, 1.8, 15] };
  }
}

/** 這い出す姿 f で、両手が土の縁に着いている高さ（resgear.ts の risenEmergeGrip と同じ）。 */
export function skEmergeGrip(f: number): number {
  const g = rigOf('emerge', f);
  return Math.min(g.handR[2], g.handL[2]) - 0.9;
}

/**
 * 振り下ろしの軌跡（半ば透ける三日月）。体ではなく動きの跡なので、立体には入れず画面の上に描く
 * （立体に入れると、剣の通った面が薄い板になり、多くの向きから線にしか見えない）。
 * 右肩の上から、体の前を斜めに左下へ。点ごとの太さつきの線で返す。
 */
export function skTrail(pose: SkPose, f: number): { p: V3; w: number }[] | null {
  if (pose !== 'attack' || f !== 1) return null;
  const g = rigOf(pose, f);
  const hip = 13 - g.crouch, top = hip + 9.5;
  const c = add(pitch([-3.8, 0, top - 0.6], [0, -0.2, hip], g.tilt), [0.6, 0.6, 0]);
  const e1 = norm([0, -0.3, 0.95]), end = norm([0.55, 0.8, -0.3]);
  const k = end[0] * e1[0] + end[1] * e1[1] + end[2] * e1[2];
  const e2 = norm([end[0] - e1[0] * k, end[1] - e1[1] * k, end[2] - e1[2] * k]);
  const span = Math.acos(k) + 0.35, out: { p: V3; w: number }[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, a = t * span, th = 0.8 + 3 * Math.sin(t * Math.PI), rr = 10.2 - th / 2;
    out.push({ p: add(c, add(scale(e1, Math.cos(a) * rr), scale(e2, Math.sin(a) * rr))), w: th });
  }
  return out;
}

const cache = new Map<string, Model>();
export function skeleton(pose: SkPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = pose === 'down' ? pile(r) : build(rigOf(pose, f), r)));
  return m;
}

function build(g: Rig, r: number, banner = false, captain = false): Model {
  const m = new Model(r, MATS, 16, banner || captain ? 48 : 40);
  const hip = 13 - g.crouch, top = hip + 9.5;
  const pelvis: V3 = [0, -0.2, hip];
  const T = (p: V3) => pitch(p, pelvis, g.tilt);
  const bone = (x: number, y: number, z: number) => (hsh(x, y, z, 3) < 0.12 ? BONE_OLD : BONE);

  // 脚：腰・膝・足首。膝は前へ曲がる（屈む・持ち上げた足ほど深く）。足は前へ少し伸びる。
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const hx = side * 1.8;
    const hipJ: V3 = [hx, -0.2, hip - 0.4];
    const foot: V3 = [hx, g.stride[i], 1 + g.lift[i]];
    const knee: V3 = add(lerp3(hipJ, foot, 0.5), [0, 0.8 + g.crouch * 1.2 + g.lift[i] * 1.2, 0]);
    m.cap(part, hipJ, knee, 0.9, bone);
    m.cap(part, knee, foot, 0.85, bone);
    m.ell(part, knee, 1.05, 1.05, 0.9, BONE);
    m.box(part, hx - 0.7, foot[1] - 0.5, foot[2] - 1, hx + 0.7, foot[1] + 1.8, foot[2] - 0.1, bone);
  }

  // 腰布（暗いぼろ。裾は千切れて、脚の付け根を隠す）。
  m.fill(Part.Body, [-4, -4, hip - 4], [4, 4, hip + 2], (x, y, z) => {
    const [lx, ly, lz] = T2(x, y, z, pelvis, g.tilt);
    if (lz < hip - 3.2 || lz > hip + 1.2) return 0;
    if ((lx / 3) ** 2 + ((ly + 0.2) / 1.9) ** 2 > 1) return 0;
    if (lz < hip - 1.8 && hsh(lx, 0, 0, 7) < (hip - 1.8 - lz) / 1.6) return 0;
    return RAG;
  });
  // 骨盤の上の背骨と肋骨（肋骨の間は暗く埋める。抜けて背景が見えると細かくなりすぎる）。
  m.fill(Part.Body, [-4, -4, hip], [4, 6, top + 2], (x, y, z) => {
    const [lx, ly, lz] = T2(x, y, z, pelvis, g.tilt);
    if (lz < hip + 1.2 || lz > top) return 0;
    if (Math.abs(lx) <= 0.6 && Math.abs(ly + 0.6) <= 0.6) return BONE; // 背骨
    if (lz < hip + 3.3) return 0;
    const rx = 3 - Math.max(0, hip + 4.5 - lz) * 0.4, e = (lx / rx) ** 2 + ((ly - 0.1) / 1.9) ** 2;
    if (e > 1) return 0;
    if (Math.abs(lx) <= 0.6 && ly > 0.9) return BONE; // 胸骨
    if (e < 0.45) return GAP;
    return Math.floor(lz) % 2 === 0 ? bone(lx, ly, lz) : GAP;
  });
  // 鎖骨。
  const shR = T([-3.8, 0, top - 0.6]), shL = T([3.8, 0, top - 0.6]);
  m.cap(Part.Body, shR, shL, 0.6, BONE);

  // 腕：肩・肘・手。肘は外へ少し張り、後ろへ引く。
  const arm = (part: Part, sh: V3, hand: V3, side: number) => {
    const elbow = add(lerp3(sh, hand, 0.5), [side * 0.7, -0.7, 0]);
    m.cap(part, sh, elbow, 0.85, bone);
    m.cap(part, elbow, hand, 0.8, bone);
    m.ell(part, hand, 0.9, 0.9, 0.9, BONE);
  };
  arm(Part.ArmR, shR, g.handR, -1);
  arm(Part.ArmL, shL, g.handL, 1);

  if (banner) { pole(m, g); } else {
  // 剣：握り（革）・鍔（錆）・刃（鉄の灰色に錆の点）。刃は細い物として拾う。
  const sd = g.sword;
  m.cap(Part.ItemR, add(g.handR, [-sd[0] * 1.6, -sd[1] * 1.6, -sd[2] * 1.6]), g.handR, 0.5, LEATHER);
  const gc = add(g.handR, [sd[0] * 0.9, sd[1] * 0.9, sd[2] * 0.9]);
  const across = norm(cross(sd, Math.abs(sd[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
  m.cap(Part.ItemR, add(gc, scale(across, -1.6)), add(gc, scale(across, 1.6)), 0.5, RUST);
  m.cap(Part.ItemR, add(gc, scale(sd, 0.6)), add(gc, scale(sd, 8)), 0.72, (x, y, z, t) => (t > 0.2 && hsh(x, y, z, 11) < 0.22 ? RUST : BLADE), true);

  // 盾：丸い木の盾（板目の縞・鉄の縁・中央の鋲・上の縁が欠けている）。左手の外側に構える。
  const n = norm(g.shieldN);
  const sc = add(g.handL, scale(n, 0.9));
  const up = norm(cross(cross(n, [0, 0, 1]), n));
  const chip = add(sc, scale(norm(add(up, scale(cross(n, up), -1))), 3.9));
  m.disk(Part.ItemL, sc, n, 4.1, 1.8, (x, y, z, rr) => {
    if (Math.hypot(x - chip[0], y - chip[1], z - chip[2]) < 1.5) return 0;
    if (rr > 0.78) return RIM;
    if (rr < 0.2) return BOSS;
    const along = (x - sc[0]) * up[0] + (y - sc[1]) * up[1] + (z - sc[2]) * up[2];
    const side = (x - sc[0]) * (n[1] * up[2] - n[2] * up[1]) + (y - sc[1]) * (n[2] * up[0] - n[0] * up[2]) + (z - sc[2]) * (n[0] * up[1] - n[1] * up[0]);
    void along;
    return Math.floor(side + 8) % 2 ? WOOD : WOOD_D;
  });
  }

  // 首・頭蓋・顎・兜。
  const neck = T([0, 0, top + 0.2]);
  const sc2 = add(T([0, 0.4, top + 3.6]), g.head);
  m.cap(Part.Body, T([0, -0.2, top - 0.8]), neck, 0.6, BONE);
  m.ell(Part.Head, sc2, 2.3, 2.5, 2.4, BONE);
  m.box(Part.Head, sc2[0] - 1.5, sc2[1] + 0.2, sc2[2] - 3.1, sc2[0] + 1.5, sc2[1] + 2.2, sc2[2] - 1.7, BONE);
  const zb = sc2[2] + 0.5;
  m.fill(Part.Head, [sc2[0] - 3.2, sc2[1] - 3.2, zb], [sc2[0] + 3.2, sc2[1] + 3.2, zb + 4.4], (x, y, z) => {
    const h = z - zb, rad = h < 0.9 ? 2.95 : 2.8 * (1 - (h - 0.9) / 3.5);
    if (rad <= 0 || Math.hypot(x - sc2[0], y - sc2[1] + 0.1) > rad) return 0;
    if (h < 0.9) return hsh(x, y, z, 5) < 0.18 ? RUST : RIM;
    return HELM;
  });
  m.box(Part.Head, sc2[0] - 0.5, sc2[1] + 2.0, sc2[2] - 1.4, sc2[0] + 0.5, sc2[1] + 2.9, zb + 0.9, HELM); // 鼻当て
  // 目（赤く光る）・鼻の穴・口の隙間。
  const fy = sc2[1] + 2.2;
  m.feature([sc2[0] - 1.5, fy, sc2[2] - 0.1], [0, 1, 0], EYE);
  m.feature([sc2[0] + 1.5, fy, sc2[2] - 0.1], [0, 1, 0], EYE);
  m.feature([sc2[0] - 0.5, fy, sc2[2] - 2.4], [0, 1, 0], SLIT);
  m.feature([sc2[0] + 0.5, fy, sc2[2] - 2.4], [0, 1, 0], SLIT);
  if (captain) captainGear(m, g, hip, top, pelvis, sc2, zb);
  return m;
}

/**
 * 守りの長の装い：肋骨を覆う陣羽織（破れ目から肋がのぞき、胸に町の印の赤い帯）、肩から背へ垂れる外套、兜の頂から後ろへ流れる飾り毛、
 * 左の腰の角笛（列に号令をかけた物）。
 */
function captainGear(m: Model, g: Rig, hip: number, top: number, pelvis: V3, head: V3, zb: number): void {
  const T = (p: V3) => pitch(p, pelvis, g.tilt);
  m.fill(Part.Body, [-5, -5, hip - 3], [5, 6, top + 1], (x, y, z) => {
    const [lx, ly, lz] = T2(x, y, z, pelvis, g.tilt);
    if (lz < hip - 2.6 || lz > top - 0.4) return 0;
    const e = (lx / 3.4) ** 2 + ((ly - 0.1) / 2.3) ** 2;
    if (e > 1 || e < 0.6) return 0;
    if (lz < hip && hsh(lx, 0, 0, 21) < (hip - lz) / 2.6) return 0; // 裾は千切れている
    if (hsh(lx * 0.8, ly * 0.8, lz * 0.8, 23) < 0.1) return 0; // 破れ目（肋がのぞく）
    return ly > 1.2 && Math.abs(lx) < 0.9 ? EMBLEM : CLOTH;
  });
  // 外套：両肩から背へ、地面近くまで垂れる。裾は不揃い。
  for (let i = 0; i < 5; i++) {
    const sx = -2.4 + i * 1.2, a = T([sx, -1.6, top - 0.2]), len = top - 3 - hsh(i, 0, 0, 25) * 4;
    m.cap(Part.Extra, a, add(a, [sx * 0.3, -2.4, -len]), 0.75, CLOAK);
  }
  // 兜の飾り毛：頂の前から後ろへ、後ろでは垂れる。
  const crest0: V3 = [head[0], head[1] + 1.6, zb + 4.0], crest1: V3 = [head[0], head[1] - 2.2, zb + 4.3];
  m.cap(Part.Head, crest0, crest1, 0.75, PLUME);
  m.cap(Part.Head, crest1, add(crest1, [0, -1.2, -4.2]), 0.6, PLUME);
  // 角笛：左の腰に吊る。
  const h0 = T([3.4, -0.6, hip + 0.6]), h1 = T([3.9, 1.6, hip - 1.2]);
  m.cap(Part.Body, h0, h1, 0.55, HORN);
  m.cap(Part.Body, h1, add(h1, [0.2, 0.9, 0.5]), 0.75, HORN);
}

/** 守りを率いた者（設計書 §51）。倒れた姿は骨の山。 */
export function captainSkel(pose: SkPose, f: number, r = 1): Model {
  const key = `captain:${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = pose === 'down' ? pile(r) : build(rigOf(pose, f), r, false, true)));
  return m;
}

/** 倒れた姿：骨の山に、錆びた剣・割れた盾・転がった兜。 */
function pile(r: number): Model {
  const m = new Model(r, MATS, 16, 12);
  const bone = (x: number, y: number, z: number) => (hsh(x, y, z, 3) < 0.15 ? BONE_OLD : BONE);
  // 長い骨が重なる。
  const longs: [V3, V3][] = [
    [[-5, 1, 0.6], [3, 3, 0.6]], [[-3, -2, 0.6], [4, 0, 1.2]], [[-1, 4, 0.6], [1, -3, 1.6]], [[2, 3, 0.6], [7, -1, 0.6]], [[-7, -1, 0.6], [-2, -4, 0.6]],
  ];
  for (const [a, b] of longs) { m.cap(Part.Body, a, b, 0.7, bone); m.ell(Part.Body, a, 0.95, 0.95, 0.8, BONE); m.ell(Part.Body, b, 0.95, 0.95, 0.8, BONE); }
  // 肋骨のかけら（曲がった短い骨）。
  for (let i = 0; i < 5; i++) {
    const cx = -1 + i * 1.2, cy = -0.5 + (i % 2) * 1.4;
    m.cap(Part.Body, [cx, cy, 1.8], [cx + 1.5, cy + 1.2, 0.6], 0.55, bone);
  }
  // 頭蓋（目の穴は暗い。もう光らない）。
  const sk: V3 = [3.5, -3, 1.9];
  m.ell(Part.Head, sk, 2.2, 2.3, 2.0, BONE);
  m.feature([sk[0] - 1.2, sk[1] + 2.1, sk[2] + 0.3], [0, 1, 0], SLIT);
  m.feature([sk[0] + 1.2, sk[1] + 2.1, sk[2] + 0.3], [0, 1, 0], SLIT);
  // 横倒しの兜。
  m.fill(Part.Extra, [-12, -6, 0], [-4, 0, 4], (x, y, z) => {
    const t = (-x - 5) / 3.8; // 口が x=-5、先が x=-8.8
    if (t < 0 || t > 1) return 0;
    const rad = 2.6 * (1 - t);
    return Math.hypot(y + 3, z - 2.2) <= rad && z >= 0 ? (t < 0.2 ? RIM : HELM) : 0;
  });
  // 割れた盾（地面に寝ている）。
  m.disk(Part.ItemL, [7, 3.5, 0.6], [0, 0, 1], 3.5, 1.1, (x, y, _z, rr) => {
    if (Math.hypot(x - 9.6, y - 1.5) < 1.6) return 0;
    if (rr > 0.78) return RIM;
    if (rr < 0.2) return BOSS;
    return Math.floor(x + 8) % 2 ? WOOD : WOOD_D;
  });
  // 錆びた剣。
  m.cap(Part.ItemR, [-10, 4, 0.5], [-8.4, 4.6, 0.5], 0.5, LEATHER);
  m.cap(Part.ItemR, [-8, 3.2, 0.5], [-8.6, 5.6, 0.5], 0.5, RUST);
  m.cap(Part.ItemR, [-7.6, 4.8, 0.5], [-0.5, 7.4, 0.5], 0.55, (x, y, z, t) => (t > 0.2 && hsh(x, y, z, 11) < 0.25 ? RUST : BLADE), true);
  return m;
}

// ---------------------------------------------------------------------------------------------
// 旗持ち（ドット絵の undeadPose('banner')・drawItem の banner）：骸骨兵の体で、剣と盾の代わりに右手で長い竿を立てる。
// 竿の先に横木、色の抜けた赤い軍旗が後ろ（右の後ろ）へ破れて垂れ、歩くとはためく。紋は褪せる。攻撃は左手で掴みかかる。
// ---------------------------------------------------------------------------------------------

const RAG_RED = 16, MARK = 17;
MATS[RAG_RED] = { r: ramp(0x5c2a22, 0.16, 0.3) }; // 色の抜けた軍旗
MATS[MARK] = { r: ramp(0x8a7a5e, 0.15, 0.3) }; // 何の軍だったかも分からない紋

function bannerRig(pose: SkPose, f: number): Rig & { wave: number } {
  const b = { ...rigOf('walk', 1), handR: [-4.4, 1.3, 14] as V3, handL: [4.4, 1.0, 13.5] as V3, sword: [0, 0, 1] as V3, wave: 0 };
  switch (pose) {
    case 'walk': {
      const w = rigOf('walk', f);
      return { ...b, stride: w.stride, lift: w.lift, handL: [4.4, 1.0 + [1, 0, -1, 0][f] * 1.4, 13.5], wave: [0, 1, 0, -1][f] };
    }
    case 'attack':
      if (f === 0) return { ...b, tilt: -0.05, handL: [3.6, -1.0, 27] };
      if (f === 1) return { ...b, crouch: 1, tilt: 0.2, stride: [2, -2], handL: [1.2, 6.2, 16], wave: 1 };
      return { ...b, tilt: 0.1, stride: [1, -1], handL: [-1.2, 5.6, 12.5] };
    case 'stagger':
      return { ...b, tilt: -0.14 - f * 0.08, crouch: f, head: f ? [-0.5, -0.6, -0.8] : [0.6, -0.8, 0], handL: [7.6, 0, 19.5], wave: f ? -1 : 1 };
    default: return b;
  }
}

/** 竿・横木・軍旗。sword を竿の向き（上）として使う。 */
function pole(m: Model, g: Rig & { wave?: number }): void {
  const up = norm(g.sword), hd = g.handR, wave = g.wave ?? 0;
  const top = add(hd, scale(up, 27));
  m.cap(Part.ItemR, add(hd, scale(up, -6)), top, 0.75, WOOD_D, true);
  m.ell(Part.ItemR, add(top, scale(up, 0.6)), 0.7, 0.7, 0.8, RUST); // 竿の先の金具
  const back = norm([-0.62, -0.78, 0]); // 旗がなびく向き（右の後ろ）
  const bar0 = add(top, scale(up, -0.6)), bar1 = add(bar0, scale(back, 8.4));
  m.cap(Part.ItemR, bar0, bar1, 0.6, WOOD, true); // 横木
  const nrm = norm(cross(back, [0, 0, 1]));
  m.fill(Part.Extra, add(bar0, [-9, -9, -11]), add(bar0, [9, 9, 1]), (x, y, z) => {
    const d = [x - bar0[0], y - bar0[1], z - bar0[2]];
    const u = d[0] * back[0] + d[1] * back[1]; // 横木に沿って
    const dz = -d[2]; // 横木から下へ
    if (u < 0.4 || u > 8.4 || dz < 0.3) return 0;
    const i = Math.floor(u);
    const len = 10 - (hsh(i, 0, 0, 91) < 0.35 ? 2 + Math.floor(hsh(i, 1, 0, 91) * 3) : 0); // 破れて長さが不揃い
    if (dz > len) return 0;
    const off = Math.sin(u * 0.9 + wave * 1.3) * 0.8 * Math.min(1, dz / 3); // はためき
    const a = d[0] * nrm[0] + d[1] * nrm[1] - off;
    if (Math.abs(a) > 0.65) return 0;
    if (Math.abs(u - 3.2) < 0.6 && dz > 2.4 && dz < 4.6) return MARK; // 褪せた紋（縦）
    if (Math.abs(dz - 3.2) < 0.55 && u > 2.4 && u < 4.4) return MARK; // （横）
    return RAG_RED;
  });
}

const bcache = new Map<string, Model>();
export function bannerSkel(pose: SkPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = bcache.get(key);
  if (m) return m;
  if (pose === 'down') {
    // 倒れ：骨の山の脇に、倒れた竿と、地面に寝た軍旗（ドット絵：骨と横倒しの竿、旗の切れ端）。
    m = pile(r);
    m.cap(Part.Extra, [-12, -5, 0.6], [12, -6.5, 0.6], 0.7, WOOD_D, true);
    m.fill(Part.Extra, [3, -14, 0], [12, -6, 1.6], (x, y, z) => (z < 1.0 && x > 4 && x < 11 && y > -6.6 - (6 - hsh(Math.floor(x), 0, 0, 91) * 2.5) && y < -6.6 ? (Math.abs(x - 7) < 0.6 ? MARK : RAG_RED) : 0));
  } else m = build(bannerRig(pose, f), r, true);
  bcache.set(key, m);
  return m;
}

/** 世界の点を、胴の傾きを戻した点（胴の中の座標）へ。 */
function T2(x: number, y: number, z: number, c: V3, tilt: number): V3 {
  return pitch([x, y, z], c, -tilt);
}
function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function scale(v: V3, k: number): V3 {
  return [v[0] * k, v[1] * k, v[2] * k];
}

/**
 * 骨（起き上がって討たれた者・弔われなかった者。設計書 §19。ドット絵の drawBones）：地面に散らばる骨だけ（武具はない）。
 * 長い骨が二本交わり（両端の節は太い）、背骨と反った肋骨、骨盤のかけら、顎のない頭蓋（眼窩が二つ）。
 */
export function bones(r = 1): Model {
  const key = `bones:${r}`;
  let m = cache.get(key);
  if (m) return m;
  m = new Model(r, MATS, 10, 6);
  const long = (a: V3, b: V3, mat: number) => {
    m!.cap(Part.Body, a, b, 0.55, mat, true);
    for (const p of [a, b]) m!.ell(Part.Body, p, 0.75, 0.75, 0.6, mat); // 両端の節
  };
  long([-7, 1.0, 0.6], [0, 2.4, 0.6], BONE);
  long([-3, -1.6, 0.6], [3.6, 1.8, 1.1], BONE_OLD);
  m.cap(Part.Extra, [1.2, -2.2, 0.6], [6.2, -1.4, 0.6], 0.6, BONE_OLD, true); // 背骨
  for (const x of [2, 3.8, 5.6]) for (const sd of [-1, 1]) m.cap(Part.Extra, [x, -1.9, 0.9], [x - 0.6, -1.9 + sd * 2.2, 1.5], 0.42, BONE, true); // 反った肋骨
  m.ell(Part.Extra, [7.2, -1.2, 0.8], 1.1, 0.9, 0.7, BONE_OLD); // 骨盤のかけら
  // 頭蓋：上が丸く、眼窩が二つ。
  const sk: V3 = [-5.2, -2.6, 1.4];
  m.ell(Part.Head, sk, 1.7, 1.5, 1.3, BONE);
  for (const sd of [-1, 1]) m.feature(add(sk, [sd * 0.65, 1.3, 0.1]), [0, 1, 0.2], SLIT);
  cache.set(key, m);
  return m;
}

/**
 * 骨の山（死者の群れで落ちた町の穢れの元の前。設計書 §51）：立て籠もった人々の骨が、低い塚のように折り重なる。場面の飾りで弔えない。
 * 弔える骨（bones）とは山の形で見分ける。骨は白く晒した色にする（疫病の暗い布の亡骸の山と、明るさで分かれるように）。
 * 人の骨だと読ませる決め手は頭蓋なので、大きめの頭蓋を山の面に散らし、眼窩をこちらへ向ける（描く時はカメラを回しても正面で描く）。
 * 骨の間は暗い隙間にして、骨が一つの塊でなく積もった物に見えるようにする。
 */
export function boneHeap(r = 1): Model {
  const key = `boneheap:${r}`;
  let m = cache.get(key);
  if (m) return m;
  // 骨の色だけを、雨と日に晒されて白く褪せた骨にする（起き上がる骸骨兵より白い）。ほかの素材は骸骨兵と同じ並び（作る時にコピーする）。
  const mats = MATS.slice();
  mats[BONE] = { r: ramp(0xcfccc0, 0.3, 0.4) };
  mats[BONE_OLD] = { r: ramp(0xb2aea0, 0.26, 0.38) };
  m = new Model(r, mats, 15, 12);
  const RX = 13, RY = 9, TOP = 6.5;
  const surf = (x: number, y: number) => TOP * Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2);
  const rnd = (i: number, n: number) => hsh(i * 1.7, n * 2.3, 0.5, 9301);
  // 土台：骨の間の暗い隙間。
  m.fill(Part.Body, [-RX, -RY, 0], [RX, RY, TOP], (x, y, z) => (z < surf(x, y) - 1.2 ? GAP : 0));
  // 長い骨を、山の面に沿って向きばらばらに重ねる（両端の節は太い）。
  for (let i = 0; i < 46; i++) {
    const a = rnd(i, 0) * Math.PI * 2, d = Math.sqrt(rnd(i, 1)) * 0.95;
    const x = Math.cos(a) * RX * d, y = Math.sin(a) * RY * d, t = rnd(i, 2) * Math.PI, L = 2.2 + rnd(i, 3) * 2.6;
    const p: V3 = [x + Math.cos(t) * L, y + Math.sin(t) * L, 0], q: V3 = [x - Math.cos(t) * L, y - Math.sin(t) * L, 0];
    p[2] = Math.max(0.5, surf(p[0], p[1]) - 0.4); q[2] = Math.max(0.5, surf(q[0], q[1]) - 0.4);
    const mat = rnd(i, 4) < 0.55 ? BONE : BONE_OLD;
    m.cap(Part.Body, p, q, 0.5, mat, true);
    for (const e of [p, q]) m.ell(Part.Body, e, 0.7, 0.7, 0.55, mat);
  }
  // あばらの籠（背骨と反った肋骨）。
  for (let i = 0; i < 4; i++) {
    const a = rnd(i, 5) * Math.PI * 2, d = 0.25 + rnd(i, 6) * 0.5, x = Math.cos(a) * RX * d, y = Math.sin(a) * RY * d, z = surf(x, y);
    m.cap(Part.Extra, [x - 2.6, y, z], [x + 2.6, y, z], 0.55, BONE_OLD, true);
    for (const rx of [-1.6, 0, 1.6]) for (const sd of [-1, 1]) m.cap(Part.Extra, [x + rx, y, z + 0.3], [x + rx - 0.4, y + sd * 2, z + 1.2], 0.4, BONE, true);
  }
  // 頭蓋：面に散らし、眼窩を外（山の中心から離れる向き）へ向ける。この画面の細かさでは本当の大きさの頭蓋は 3〜4 ピクセルで、
  // 眼窩が 1 ピクセルになり読めないので、本当より大きく作る（ドット絵の誇張。頭蓋が人の骨だと分かる決め手）。
  // 数を絞り、互いに離す（いくつも並べると頭蓋どうしがくっついて、白い塊に見える）：手前の左右の裾と、山の上の奥。
  const SKULLS: [number, number, number][] = [[-6.5, 4.5, 0.6], [6, 5.5, -0.5], [0.5, -2.5, 0.2]];
  for (const [x, y, sw0] of SKULLS) {
    const z = surf(x, y) + 1.6, sk: V3 = [x, y, z];
    // 山はどこから見ても同じ形なので、こちら（+y。renderer はいつも正面で描く）へ顔を向け、少し左右へ振る。
    const n = Math.hypot(sw0, 1), out: V3 = [sw0 / n * 0.6, 1 / n, 0.25];
    const side: V3 = [-out[1], out[0], 0];
    // 頭蓋の下と横を暗い隙間で縁取る（白い骨の上に置くと、輪郭が骨に溶ける）。
    m.ell(Part.Head, add(sk, [0, 0, -0.4]), 3.6, 3.6, 2.8, GAP);
    m.ell(Part.Head, sk, 2.9, 2.9, 2.5, BONE);
    m.ell(Part.Head, add(sk, [out[0] * 1.6, out[1] * 1.6, -1.6]), 1.8, 1.8, 0.9, BONE_OLD); // 上顎と歯の並び
    for (const sd of [-1, 1]) m.ell(Part.Head, add(sk, [out[0] * 2.4 + side[0] * sd * 1.1, out[1] * 2.4 + side[1] * sd * 1.1, 0.2]), 0.85, 0.85, 0.8, GAP); // 眼窩
    m.ell(Part.Head, add(sk, [out[0] * 2.6, out[1] * 2.6, -0.9]), 0.45, 0.45, 0.5, GAP); // 鼻の穴
  }
  cache.set(key, m);
  return m;
}
