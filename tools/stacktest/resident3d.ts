// 住民を積み重ねで作り込む。見本は今のドット絵（pixels.ts の lookGarb・residentPose・drawHuman）。
// 体（脚・上着・帯・腕・首・頭・髪・顔）は皆で同じ作りにし、務めごとの帽子・道具・前掛けなどを足していく。
// 姿：立つ 2（息で頭がわずかに沈む）・歩き 4・働く 2（振り上げる・打ち下ろす）・攻撃 3（振り上げる・突く・振り抜く）・倒れ 1（仰向け）。
//
// 一体目：大人の男の農夫（髪 1・肌 1・服 0）。麦わら帽子（広いつば・顔につばの影）・茶の上着・革の帯・暗いズボン・長靴。
//   鍬はふだん右手で杖のように立てて持ち（刃は頭の上）、働く時は振り上げて地面へ打ち下ろす。
import { Model, Part, laid, hsh, add, lerp3, ramp, mix, type Mat, type V3 } from './kit';

// 色は pixels.ts と同じ。
const SKINS = [0xd6b090, 0xbf8f6e, 0x98694b, 0x7a5540];
const HAIRS = [0x3a2c24, 0x4a3524, 0x6c4a2c, 0x92744a, 0x7a3a24, 0x5c5249];
const CLOTHS = [0x55443a, 0x3e4653, 0x474f36, 0x6a5838, 0x57322c, 0x6c6658];
const PANTS = [0x3a3029, 0x302e2c, 0x3a352b, 0x2c3038];

export interface Look { sex: 'm' | 'f'; age: 'adult'; job: 'farmer'; hair: number; skin: number; cloth: number }
export const FARMER: Look = { sex: 'm', age: 'adult', job: 'farmer', hair: 1, skin: 1, cloth: 0 };

const SKIN = 1, SKIN_SH = 2, HAIR = 3, CLOTH = 4, CLOTH_D = 5, PANTS_M = 6, BOOTS = 7, BELT = 8, STRAW = 9, STRAW_D = 10, WOOD = 11, IRON = 12, EYE = 13, BUCKLE = 14;

function matsOf(l: Look): Mat[] {
  const M: Mat[] = [];
  const skin = SKINS[l.skin % 4];
  M[SKIN] = { r: ramp(skin, 0.2, 0.3) };
  M[SKIN_SH] = { r: ramp(mix(skin, 0x1a120e, 0.3), 0.15, 0.3) }; // つばの影に入った顔
  M[HAIR] = { r: ramp(HAIRS[l.hair % 6], 0.2, 0.32) };
  M[CLOTH] = { r: ramp(CLOTHS[l.cloth % 6]) };
  M[CLOTH_D] = { r: ramp(mix(CLOTHS[l.cloth % 6], 0x1a120e, 0.18)) }; // 裾の縁・縫い目
  M[PANTS_M] = { r: ramp(PANTS[l.cloth % 4], 0.18, 0.3) };
  M[BOOTS] = { r: ramp(0x4a3727, 0.2, 0.3) };
  M[BELT] = { r: ramp(0x6a4a2f) };
  M[BUCKLE] = { r: ramp(0x8d8a80, 0.3, 0.3) };
  M[STRAW] = { r: ramp(0xae955c, 0.25, 0.3) };
  M[STRAW_D] = { r: ramp(0x8c7646, 0.2, 0.3) };
  M[WOOD] = { r: ramp(0x7a5a37) };
  M[IRON] = { r: ramp(0x686a70, 0.3, 0.36) };
  M[EYE] = { r: ramp(0x2a1a14), flat: 0x2a1a14 };
  return M;
}

export type ResPose = 'idle' | 'walk' | 'work' | 'attack' | 'down';
export const RES_POSES: [ResPose, number][] = [['idle', 2], ['walk', 4], ['work', 2], ['attack', 3], ['down', 1]];

interface Rig {
  crouch: number;
  bob: number; // 頭だけの沈み
  stride: [number, number];
  lift: [number, number];
  /** 胴を前へ倒す角度。 */
  lean: number;
  handR: V3; handL: V3;
  /** 道具の柄の向き（手から先へ）。 */
  tool: V3;
}

function rigOf(pose: ResPose, f: number): Rig {
  const r: Rig = { crouch: 0, bob: 0, stride: [0, 0], lift: [0, 0], lean: 0, handR: [-4.4, 0.9, 12.2], handL: [4.3, 0.2, 11.4], tool: [0.06, 0.08, 1] };
  switch (pose) {
    case 'idle':
      r.bob = f ? 0.7 : 0;
      break;
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 2.8, -s * 2.8];
      r.lift = [f === 3 ? 1.2 : 0, f === 1 ? 1.2 : 0];
      r.crouch = f % 2 ? -0.4 : 0;
      r.handL = [4.3, 0.2 + s * 1.8, 11.6]; // 鍬を持たない左手は大きく振る
      r.handR = [-4.4, 0.9 - s * 0.5, 12.2];
      break;
    }
    case 'work':
      if (f === 0) { r.handR = [-3.2, -1.4, 24.5]; r.tool = [0.08, -0.55, 0.83]; r.lean = -0.08; }
      else { r.crouch = 1; r.lean = 0.16; r.handR = [-1.2, 4.6, 13.4]; r.tool = [0.06, 0.72, -0.69]; r.handL = [1, 4, 13.6]; }
      break;
    case 'attack':
      if (f === 0) { r.handR = [-3.2, -1.4, 24.5]; r.tool = [0.08, -0.55, 0.83]; r.lean = -0.08; r.stride = [0.8, -0.8]; }
      if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.4, -2]; r.handR = [-1.4, 5.6, 16]; r.tool = [0.05, 1, -0.05]; }
      if (f === 2) { r.lean = 0.12; r.stride = [1.8, -1.6]; r.handR = [1.4, 5, 12]; r.tool = [0.45, 0.55, -0.7]; }
      break;
  }
  return r;
}

const cache = new Map<string, Model>();
export function resident(l: Look, pose: ResPose, f: number, r = 1): Model {
  const key = `${l.sex}${l.job}${l.hair}${l.skin}${l.cloth}:${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    // 倒れ：鍬を体に沿わせた立ち姿を、仰向けに寝かせる。
    m = pose === 'down' ? laid(build(l, { ...rigOf('idle', 0), handR: [-4.4, 0.6, 12], tool: [0, 0.06, -1] }, r), 12) : build(l, rigOf(pose, f), r);
    cache.set(key, m);
  }
  return m;
}

function build(l: Look, g: Rig, r: number): Model {
  const m = new Model(r, matsOf(l), 15, 32);
  const hip = 11 - g.crouch, belt = hip + 1, sho = hip + 8.2;
  const pivot: V3 = [0, 0, hip];
  // 胴の傾き（前へ倒す）。胴の中の点を世界へ・世界の点を胴の中へ。
  const T = (p: V3): V3 => rot(p, pivot, g.lean);
  const Ti = (x: number, y: number, z: number): V3 => rot([x, y, z], pivot, -g.lean);

  // 脚：ズボンと長靴。膝は前へ曲がる。
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const top: V3 = [side * 1.0, 0, hip];
    const foot: V3 = [side * 1.2, g.stride[i], 1 + g.lift[i]];
    const knee = add(lerp3(top, foot, 0.5), [0, 0.6 + g.crouch * 1.2 + g.lift[i] * 1.2, 0]);
    m.cap(part, top, knee, 1.0, PANTS_M);
    m.cap(part, knee, foot, 0.95, (_x, _y, z) => (z < foot[2] + 2.2 ? BOOTS : PANTS_M));
    m.box(part, foot[0] - 1, foot[1] - 0.9, foot[2] - 1, foot[0] + 1, foot[1] + 1.9, foot[2] + 0.2, BOOTS);
  }
  // 上着：肩から腰まで。帯の下は短い裾が少し広がり、縁は暗い。
  m.fill(Part.Body, [-5, -4, hip - 4], [5, 5, sho + 1.5], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > sho + 0.6 || lz < hip - 3) return 0;
    let hw: number, hd = 1.6;
    if (lz < belt) { const t = (belt - lz) / 3; hw = 3.2 + t * 0.7; hd = 1.8 + t * 0.5; }
    else if (lz > sho - 1.2) hw = 3.6 - (lz - (sho - 1.2)) * 0.8; // 肩は丸い
    else hw = 3.1 + (lz - belt) * 0.07;
    if (Math.abs(lx) > hw || Math.abs(ly) > hd) return 0;
    if (lz < hip - 2.2) return hsh(lx, 0, 0, 9) < 0.3 ? 0 : CLOTH_D; // 裾の縁（少し不揃い）
    if (Math.abs(lx) < 0.5 && ly > 1 && lz > belt + 3) return CLOTH_D; // 胸の合わせ目
    return CLOTH;
  });
  // 革の帯と留め金。
  m.fill(Part.Body, [-5, -4, belt - 1], [5, 5, belt + 1.5], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (Math.abs(lz - belt - 0.4) > 0.5) return 0;
    return (lx / 3.45) ** 2 + (ly / 1.95) ** 2 <= 1 ? BELT : 0;
  });
  m.feature(T([-1.5, 2, belt + 0.4]), T2n([0, 1, 0], g.lean), BUCKLE);

  // 腕：袖は上着の色、手は肌。肘は外へ少し張る。
  const shR = T([-3.9, 0, sho - 0.8]), shL = T([3.9, 0, sho - 0.8]);
  const arm = (part: Part, sh: V3, hand: V3, side: number) => {
    const elbow = add(lerp3(sh, hand, 0.5), [side * 0.5, -0.6, 0]);
    m.cap(part, sh, elbow, 1.0, CLOTH);
    m.cap(part, elbow, hand, 0.9, (_x, _y, _z, t) => (t > 0.78 ? SKIN : CLOTH));
    m.ell(part, hand, 0.95, 0.95, 0.95, SKIN);
  };
  arm(Part.ArmR, shR, g.handR, -1);
  arm(Part.ArmL, shL, g.handL, 1);

  // 首・頭。髪は後ろと横（帽子の下からのぞく）。
  const neck = T([0, 0.1, sho + 0.4]);
  const hc = add(T([0, 0.3, sho + 3.2]), [0, 0, -g.bob]);
  m.cap(Part.Head, neck, add(neck, [0, 0, 1.2]), 0.85, SKIN);
  m.ell(Part.Head, hc, 2.45, 2.45, 2.6, (x, y, z) => {
    const back = y < hc[1] - 0.7, side = Math.abs(x - hc[0]) > 1.9 && y < hc[1] + 0.6;
    if ((back || side) && z > hc[2] - 1.4) return HAIR;
    if (z > hc[2] + 0.5 && y > hc[1] - 0.2) return SKIN_SH; // つばの影
    return SKIN;
  });
  const fy = hc[1] + 2.4;
  m.feature([hc[0] - 1.5, fy, hc[2] - 0.2], [0, 1, 0], EYE);
  m.feature([hc[0] + 1.5, fy, hc[2] - 0.2], [0, 1, 0], EYE);

  // 麦わら帽子：低い山と、広くて縁の少し垂れるつば。編み目は明るさの斑。山の付け根は暗い。
  // 見下ろしの角度だと、水平なつばは顔を隠してしまう（ドット絵はほぼ真横から描くので、つばは一本の線）。
  // そこで帽子を少し後ろへ傾け（つばの前を上げ）、顔がつばの下からのぞくようにする。
  const hb = hc[2] + 1.7, tilt = 0.32;
  m.fill(Part.Head, [hc[0] - 6, hc[1] - 6, hb - 2], [hc[0] + 6, hc[1] + 6, hb + 4], (x, y, z) => {
    const dy = y - hc[1], rr = Math.hypot(x - hc[0], dy);
    const zz = z - dy * tilt; // 傾けた帽子の中の高さ
    const droop = Math.max(0, rr - 2.6) * 0.36;
    // つば：縁の一回りは暗く（形が読めるように）、編み目は明るさの斑。
    if (rr <= 4.2 && zz >= hb - droop - 0.62 && zz <= hb - droop + 0.62) return rr > 3.5 ? STRAW_D : hsh(x, y, 0, 4) < 0.25 ? STRAW_D : STRAW;
    // 山：高めで頂は丸い。付け根に暗い帯。
    const top = hb + 3 - Math.max(0, rr - 1.2) * 0.9;
    if (rr <= 2.1 && zz > hb && zz <= top) return zz < hb + 0.9 ? STRAW_D : hsh(x, y, z, 6) < 0.15 ? STRAW_D : STRAW;
    return 0;
  });

  // 鍬：長い木の柄。先の鉄の刃は柄と直角に、刃先を前（使う人の側）へ向ける。
  const td = norm(g.tool);
  const a = add(g.handR, scale(td, -5)), b = add(g.handR, scale(td, 8.2));
  m.cap(Part.ItemR, a, b, 0.6, WOOD, true);
  const bladeDir = norm(sub(rotTo(td), scale(td, dot(rotTo(td), td))));
  const across = norm(cross(td, bladeDir));
  m.fill(Part.ItemR, add(b, [-5, -5, -5]), add(b, [5, 5, 5]), (x, y, z) => {
    const d: V3 = [x - b[0], y - b[1], z - b[2]];
    const s1 = dot(d, bladeDir), s2 = dot(d, across), s3 = dot(d, td);
    return s1 > -0.3 && s1 < 3.2 && Math.abs(s2) <= 1.1 && Math.abs(s3) <= 0.55 ? IRON : 0;
  });
  return m;
}

/** 刃の向きの元：柄に対して「前（+y）寄り、少し下」。柄がほぼ前を向く時は下。 */
function rotTo(td: V3): V3 {
  return Math.abs(td[1]) > 0.8 ? [0, 0, -1] : [0, 1, -0.3];
}
/** x 軸まわりに、中心 c で角度 a だけ前へ倒す。 */
function rot(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
function T2n(n: V3, a: number): V3 { return rot(n, [0, 0, 0], a); }
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
