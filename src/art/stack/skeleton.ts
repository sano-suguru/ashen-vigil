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

export type SkPose = 'walk' | 'attack' | 'sweep' | 'guard' | 'stagger' | 'down' | 'emerge';
export const SK_POSES: [SkPose, number][] = [['walk', 4], ['attack', 3], ['sweep', 3], ['guard', 3], ['stagger', 2], ['down', 1], ['emerge', 6]];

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
  /** 膝の位置を決め打つ（蹴り上げる脚は、足首からの割り出しでは前へ出すぎる）。 */
  knee?: [V3 | null, V3 | null];
  /** 弓：左手で握り、弦を引く右手。arrow は矢をつがえているか。 */
  nock?: V3; arrow?: boolean;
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
      if (f === 0) return { ...base, tilt: -0.12, stride: [-1.8, 1.8], handR: [-3.8, -2.6, 27.5], sword: [0, -0.8, 0.6], handL: [2.8, 5.4, 18.5], shieldN: [0.2, 0.98, 0] }; // 盾を相手へ突き出し、剣を頭の後ろへ倒す。盾が斬る向きを指す
      if (f === 1) return { ...base, crouch: 1, tilt: 0.22, stride: [2, -2], handR: [-1.2, 6, 15], sword: [0.4, 0.88, -0.25], handL: [4.2, 2, 15], shieldN: [0.6, 0.8, 0] };
      return { ...base, tilt: 0.12, stride: [1, -1], handR: [-2, 6.2, 11.5], sword: [0.15, 0.6, -0.78], handL: [4.3, 1.8, 15] };
    case 'sweep': // 二段斬りの一打目：低く沈み、剣を腰の後ろへ寝かせて横へ薙ぐ。頭の上へ振りかぶる一打と、構えで見分ける
      if (f === 0) return { ...base, crouch: 2, tilt: 0.2, stride: [2.4, -2.2], handR: [-7, -3.4, 15.5], sword: [-0.66, -0.74, 0.1], handL: [3, 5.2, 16.5], shieldN: [0.2, 0.98, 0] };
      if (f === 1) return { ...base, crouch: 1.4, tilt: 0.24, stride: [2.4, -2], handR: [0.6, 7, 14.5], sword: [0.72, 0.69, 0.05], handL: [5.4, 0.6, 15], shieldN: [0.8, 0.6, 0] };
      return { ...base, crouch: 0.6, tilt: 0.1, stride: [1, -1], handR: [3.4, 5, 14.5], sword: [0.95, 0.2, 0.2], handL: [5.6, 0.2, 14], shieldN: [0.8, 0.6, 0] };
    case 'guard': {
      // 1・2 は盾を掲げたまま片足ずつ浮かせて踏み替える姿（その場で向き直る間。体ごと回ると、台に載せて回したように見える）。
      const g: Rig = { ...base, crouch: 1, stride: [1, -1], handL: [1.6, 4.2, 18], shieldN: [0.05, 1, 0], handR: [-4.6, 0.5, 13.5], sword: [0, 0.35, -0.94] };
      if (f === 1) return { ...g, stride: [1.8, -1], lift: [1.1, 0], handL: [1.6, 4.2, 18.3] };
      if (f === 2) return { ...g, stride: [1, -1.8], lift: [0, 1.1], handL: [1.6, 4.2, 18.3] };
      return g;
    }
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


// ---------------------------------------------------------------------------------------------
// 骸の射手：骸骨兵の体で、剣と盾の代わりに左手で長い弓を握り、背に矢筒を負う。剣士と同じ姿だと、射るのか斬るのかを構えから読めない。
// ---------------------------------------------------------------------------------------------

const YEW = 18, CORD = 19;
MATS[YEW] = { r: ramp(0x9a4e2c, 0.2, 0.34) }; // 赤みのある弓の木。骨と同じ色だと、離れた所から弓が見えない
MATS[CORD] = { r: ramp(0xe8dcc0), flat: 0xe8dcc0 };
export type ArPose = SkPose | 'shoot' | 'kick';
export const ARCHER_POSES: [ArPose, number][] = [...SK_POSES, ['shoot', 4], ['kick', 3]];
function archerRig(pose: ArPose, f: number): Rig {
  const b: Rig = { ...rigOf(pose === 'shoot' || pose === 'kick' || pose === 'attack' ? 'guard' : pose, f), crouch: 0, handL: [5, 3.4, 14.5], handR: [-4.6, 1, 13.5] };
  switch (pose) {
    // 0 矢をつがえて弓を起こす・1 頬まで引き絞る・2 放つ（右手が後ろへ跳ねる）・3 弓を下ろし、次の矢へ手を回す
    case 'shoot': case 'attack':
      if (f === 0) return { ...b, tilt: 0.12, stride: [-1.6, 2], handL: [1.6, 6.4, 15.5], handR: [-1.4, 3.4, 16.4], nock: [-1.4, 3.4, 16.4], arrow: true };
      if (f === 1) return { ...b, tilt: -0.1, stride: [-2.6, 2.8], handL: [1.2, 8.4, 21.5], handR: [-2.6, -2.6, 22.2], nock: [-2.4, -1.9, 22], arrow: true, head: [0.4, 0.3, 0] };
      if (f === 2) return { ...b, tilt: -0.04, stride: [-2.6, 2.8], handL: [1.4, 8.6, 21], handR: [-6, -4.2, 23] };
      return { ...b, tilt: 0.06, stride: [-1.6, 1.8], handL: [3.4, 6, 16.5], handR: [-3.4, -2.6, 26] };
    // 0 体を反らして膝を胸まで上げる・1 蹴り出す・2 足を下ろす
    case 'kick':
      if (f === 0) return { ...b, tilt: -0.2, handL: [7, -1.5, 18.5], handR: [-6.4, -1, 19], lift: [9, 0], stride: [2.6, -0.6], knee: [[-1.8, 5.2, 17.4], null] };
      if (f === 1) return { ...b, tilt: -0.34, handL: [7, -2.6, 17], handR: [-6.6, -2, 18], lift: [11, 0], stride: [10, -1], knee: [[-1.8, 5, 13.6], null] };
      return { ...b, tilt: 0.08, handL: [6, 0.6, 16], stride: [3.4, -1.6], lift: [0.6, 0] };
    case 'walk': return { ...b, handL: [4.8, 3 + [0.8, 0, -0.8, 0][f], 14.5], handR: [-4.6, 1 - [1, 0, -1, 0][f] * 1.5, 13.5] };
    default: return b;
  }
}
/** 弓・弦・つがえた矢・矢筒。 */
function bow(m: Model, g: Rig, T: (p: V3) => V3): void {
  const c = g.handL, up: V3 = norm([-0.12, g.nock ? 0.05 : 0.3, 1]), out: V3 = norm(cross([1, 0, 0], up)), pull = g.nock ? 1 : 0.4, P = (u: number, o: number): V3 => add(c, add(scale(up, u), scale(out, o)));
  for (const k of [-1, 1]) { m.cap(Part.ItemL, P(0, 0), P(k * 5, 0.9), 0.95, YEW); m.cap(Part.ItemL, P(k * 5, 0.9), P(k * 9, -0.8 - pull * 1.4), 0.85, YEW); m.cap(Part.ItemL, P(k * 9, -0.8 - pull * 1.4), P(k * 11.4, -1.8 - pull * 2.6), 0.75, YEW, true); }
  m.cap(Part.ItemL, P(-1.2, 0), P(1.2, 0), 1, LEATHER);
  const n = g.nock ?? P(0, -2.6); for (const k of [-1, 1]) m.cap(Part.ItemR, n, P(k * 11, -1.7 - pull * 2.5), 0.45, CORD, true);
  if (g.arrow && g.nock) { const d = norm([c[0] - 0.9 - g.nock[0], c[1] - g.nock[1], c[2] + 0.8 - g.nock[2]]), tip = add(c, add(scale(d, 3.4), [-0.9, 0, 0.8])); m.cap(Part.ItemR, g.nock, tip, 0.5, BONE_OLD, true); m.cap(Part.ItemR, tip, add(tip, scale(d, 2)), 0.85, BLADE); m.cap(Part.ItemR, g.nock, add(g.nock, scale(d, 1.6)), 0.85, RAG); }
  const q0 = T([-1.6, -2.8, 15.4]), q1 = T([2.6, -3.4, 23]); m.cap(Part.Extra, q0, q1, 1.5, LEATHER); m.cap(Part.Extra, add(q1, [0, 0, -0.6]), q1, 1.65, WOOD_D); for (const [x, y] of [[-0.7, 0], [0.6, 0.5], [0.4, -0.8]] as const) m.cap(Part.Extra, add(q1, [x, y, 0]), add(q1, [x + 0.7, y, 2.6]), 0.55, BONE_OLD);
}
const acache = new Map<string, Model>();
export function archer(pose: ArPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`; let m = acache.get(key);
  if (!m) acache.set(key, (m = pose === 'down' ? pile(r) : build(archerRig(pose, f), r, 'bow')));
  return m;
}

const cache = new Map<string, Model>();
export function skeleton(pose: SkPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = pose === 'down' ? pile(r) : build(rigOf(pose, f), r)));
  return m;
}

function build(g: Rig, r: number, held: 'sword' | 'banner' | 'bow' = 'sword'): Model {
  const m = new Model(r, MATS, held === 'banner' ? (g.sword[2] < 0.9 ? 36 : 20) : 16, held === 'banner' ? 51 : 40); // 寝かせた竿は、体よりずっと外へ出る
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
    const knee: V3 = g.knee?.[i] ?? add(lerp3(hipJ, foot, 0.5), [0, 0.8 + g.crouch * 1.2 + g.lift[i] * 1.2, 0]);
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

  if (held === 'banner') pole(m, g); else if (held === 'bow') bow(m, g, T); else {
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
// 旗持ちは骸骨兵の体で、剣と盾の代わりに右手で長い竿を立てる。
// 竿の先に横木、色の抜けた赤い軍旗が後ろ（右の後ろ）へ破れて垂れ、歩くとはためく。紋は褪せる。両手で横に払う。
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
      // 竿を両手で後ろへ寝かせて溜め、前へ振り抜く。立てたままだと、ただ立っている姿と見分けられない
      if (f === 0) return { ...b, tilt: -0.16, crouch: 1.4, stride: [-3, 3], handR: [-5, -2.4, 20], handL: [-1.6, 2.6, 18], sword: norm([-0.42, -0.8, 0.42]), wave: 1 };
      if (f === 1) return { ...b, crouch: 2, tilt: 0.3, stride: [3.4, -3], handR: [-1.6, 6, 13], handL: [2.4, 3, 14], sword: norm([0.3, 0.95, -0.08]), wave: -1 };
      return { ...b, crouch: 1, tilt: 0.16, stride: [2, -2], handR: [-0.6, 5.6, 12], handL: [3.4, 3, 12.5], sword: norm([0.7, 0.7, -0.12]) };
    // 号令：旗を真上へ突き上げ、空いた手も上げる。竿で打つ構えとは竿の向きで見分ける
    case 'guard': return {
      ...b, tilt: [0.02, 0.12, 0.08, -0.09, -0.16, 0.04, 0][f], stride: [1.4, -1.4],
      crouch: [0.6, 2.3, 0.7, 0.2, 0, 0.6, 0.4][f],
      handR: [-3.6, [1, 3, 5, 3, 1, 2.2, 1.5][f], [14, 11, 14.5, 17.4, 20, 18.2, 15][f]],
      handL: [[5, 4, 5, 7, 6.4, 8, 6][f], [1, 3, 5, 3, 2, 4, 2][f], [13, 18, 21, 24, 28, 22, 16][f]],
      sword: norm([[-0.04, -0.16, -0.24, -0.13, 0, 0.08, 0.02][f], [0, 0.23, 0.1, 0, -0.12, 0, 0.06][f], 1]),
      wave: [0, -0.57, -1, -0.26, 1.4, -0.83, 0.57][f],
    };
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
    // 旗を真横から見ても、竿の後ろに隠れないよう、裂けた裾を手前と奥に巻く。
    const off = Math.sin(u * 0.8 + wave * 1.3 + dz * 0.28) * 2.2 * Math.min(1, dz / 4);
    const a = d[0] * nrm[0] + d[1] * nrm[1] - off;
    if (Math.abs(a) > 0.85) return 0;
    if (Math.abs(u - 3.2) < 0.6 && dz > 2.4 && dz < 4.6) return MARK; // 褪せた紋（縦）
    if (Math.abs(dz - 3.2) < 0.55 && u > 2.4 && u < 4.4) return MARK; // （横）
    return RAG_RED;
  });
}

export const BANNER_POSES: [SkPose, number][] = [
  ['walk', 4], ['attack', 3], ['guard', 7], ['stagger', 2], ['down', 1],
];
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
  } else m = build(bannerRig(pose, f), r, 'banner');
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
 * 骨（起き上がって討たれた者・弔われなかった者。ドット絵の drawBones）：地面に散らばる骨だけ（武具はない）。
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
