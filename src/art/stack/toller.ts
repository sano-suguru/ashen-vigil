// 鳴り続ける鐘（主の系統の五つ目。設計書 §51）を積み重ねで作る。見捨てられた町で、鐘の下に集まって助けを待ったまま死んだ者たちの骸が、
// 台から落ちた鐘を甲羅にして這う姿。
//   鐘は口を下に宙に浮き、縁の内側から人の腕と脚が八本、蜘蛛の脚のように外へ折れて地に着く（腕の脚は指で地をつかむ）。
//   綱を握ったまま死んだ者の上半身は、鐘の口の前からヤドカリの頭のように垂れ下がり、綱を巻きつけた長い両腕を前へ垂らす。
//   鐘は大きな青銅で、緑青が吹き、横腹に一筋のひび。口の奥は暗く、錆びた舌（鐘を打つ玉）が垂れる。
// 姿：歩き 8（脚が波のように順に上がって前へ運ばれる）・攻撃 3（鐘を右へ傾ける・左へ振り打つ・振り抜く）・構え 1（脚をたたんで伏せる）・
//   鳴らす 4（脚を外へ踏ん張って鐘を沈める → 持ち上げる → 脚を伸ばしきって高く後ろへ反る → 叩きつけて鳴らす）・
//   横打ち 2（鐘を右へ傾けはじめる → 体ごと右へ寄せて、左の脚を伸ばし、右の脚を縮めて溜める）・よろめき 2・倒れ 1（鐘は横に転がり、脚が丸まる）。
import { Model, Part, ramp, hsh, add, lerp3, type Mat, type V3 } from './kit';

const SKIN = 1, BONE = 2, GAP = 3, BRONZE = 4, PATINA = 5, CRACK = 6, ROPE = 7, IRON = 8, EYE = 9, HAIR = 10, NAIL = 11;
const MATS: Mat[] = [];
MATS[SKIN] = { r: ramp(0x75695a, 0.22, 0.34) }; // 干からびた、灰がかった皮
MATS[BONE] = { r: ramp(0xa49a80, 0.28, 0.36) };
MATS[GAP] = { r: ramp(0x120e0c), flat: 0x120e0c };
MATS[BRONZE] = { r: ramp(0x7a5a32, 0.3, 0.36) };
MATS[PATINA] = { r: ramp(0x4e7a66, 0.24, 0.34) };
MATS[CRACK] = { r: ramp(0x0e0a08), flat: 0x0e0a08 };
MATS[ROPE] = { r: ramp(0x6a5a3c, 0.2, 0.3) };
MATS[IRON] = { r: ramp(0x4c4440, 0.22, 0.32) };
MATS[EYE] = { r: ramp(0xa8d8e0), flat: 0xa8d8e0, glow: true }; // 淡く青い、死霊の色の目
MATS[HAIR] = { r: ramp(0x8a8478, 0.2, 0.3) };
MATS[NAIL] = { r: ramp(0x3a3028) };

export type TlPose = 'walk' | 'attack' | 'bash' | 'guard' | 'heave' | 'stagger' | 'down';
export const TL_POSES: [TlPose, number][] = [['walk', 8], ['attack', 3], ['bash', 2], ['guard', 1], ['heave', 4], ['stagger', 2], ['down', 1]];

/**
 * 姿のリグ。lift は鐘の口の高さ、pitch は鐘を後ろ（+）・前（-）へ傾ける角度、roll は左（+）・右（-）へ傾ける角度、
 * gait は脚を運ぶ拍子（0〜1 の歩みの位置。-1 で運ばない）、spread は脚を外へ広げる量、hang は垂れた上半身の下がり具合、
 * sx は鐘を左（+）・右（-）へ寄せる量（足は地に着いたまま、脚が傾く）、yaw は鐘を上から見て回す角度（+ で左回り。垂れた上半身が口のまわりを回る）。
 */
interface Rig { lift: number; pitch: number; roll: number; gait: number; spread: number; hang: number; sx?: number; yaw?: number }

function rigOf(pose: TlPose, f: number): Rig {
  const base: Rig = { lift: 14, pitch: 0.05, roll: 0, gait: -1, spread: 1, hang: 0 };
  switch (pose) {
    case 'walk': { const t = f / 8; return { ...base, lift: 14 + Math.sin(t * Math.PI * 4) * 0.5, roll: Math.sin(t * Math.PI * 2) * 0.05, gait: t, hang: 0.3 + Math.sin(t * Math.PI * 4) * 0.3 }; }
    case 'guard': return { ...base, lift: 9, spread: 1.15, hang: 1.2 };
    case 'attack':
      if (f === 0) return { ...base, lift: 15, roll: -0.35, spread: 1.05 };
      // 打つ・振り抜く：溜めで右へ回した鐘を左へ振り戻し、垂れた上半身は前を越えて左へ流れる。
      return f === 1 ? { ...base, lift: 13, roll: 0.4, spread: 1.1, hang: 0.6, sx: 1.2, yaw: -0.45 } : { ...base, lift: 12.5, roll: 0.5, spread: 1.15, hang: 1, sx: 1.8, yaw: -0.8 };
    case 'bash':
      // 鐘を右へ傾けはじめ、溜めきると体ごと右へ寄って低く沈む（左から右へ振る向きの逆へ引く）。
      // 振る向きの逆へ鐘を回して、垂れた上半身を右の脇へ引く（横からも、上半身が前から消えて溜めていると分かる）。
      return f === 0 ? { ...base, lift: 14.5, roll: -0.28, spread: 1.05, hang: 0.3, sx: -1.2, yaw: 0.5 } : { ...base, lift: 13.2, roll: -0.6, pitch: 0.12, spread: 1.12, hang: -0.4, sx: -3.0, yaw: 1.15 };
    case 'heave':
      // 踏ん張る（鐘を沈めて脚を外へ開く）→ 持ち上げる → 反る（脚を伸ばしきって高く、後ろへ傾ける）→ 叩きつけて鳴らす。
      if (f === 0) return { ...base, lift: 9.4, pitch: -0.1, spread: 1.32, hang: 1.3 };
      if (f === 1) return { ...base, lift: 16, pitch: 0.24, spread: 1.0, hang: 0.1 };
      if (f === 2) return { ...base, lift: 21.5, pitch: 0.56, spread: 0.8, hang: -1.0 };
      return { ...base, lift: 8, pitch: -0.15, spread: 1.3, hang: 1.6 };
    case 'stagger': return { ...base, lift: 11 - f, roll: f ? -0.3 : 0.3, pitch: 0.25, spread: 1.2, gait: f ? 0.6 : 0.1, hang: 1 };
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

const BL = 17; // 鐘の頂から口までの長さ
/** 鐘の半径（頂 0 から口 1 へ。口の縁は外へ反る）。 */
const bellRad = (t: number) => 3.2 + 6.2 * Math.max(0, t) ** 1.5 + (t > 0.9 ? (t - 0.9) * 10 : 0);

/** 鐘の面（甲羅）を、口の中心 mouth・頂への向き up で置く。 */
function bell(m: Model, mouth: V3, up: V3): void {
  const crown = add(mouth, scale(up, BL)), axis = scale(up, -1); // 頂から口へ
  const mid = lerp3(crown, mouth, 0.5);
  const side = norm(cross(up, [0, 1, 0]));
  m.fill(Part.Body, add(mid, [-15, -15, -15]), add(mid, [15, 15, 15]), (x, y, z) => {
    const d: V3 = [x - crown[0], y - crown[1], z - crown[2]];
    const t = dot(d, axis) / BL;
    if (t < -0.06 || t > 1.02) return 0;
    const w = Math.hypot(...sub(d, scale(axis, t * BL))), rad = bellRad(t);
    if (w > rad) return 0;
    if (t > 0.05 && w < rad - 1.5) return t > 0.95 ? 0 : GAP; // 中は暗い空洞、口は開く
    const ang = Math.atan2(dot(d, side), d[1] + 0.001);
    if (Math.abs(ang - 2.2) < 0.1 && t > 0.12 && t < 0.92) return CRACK; // 横腹のひび
    if (t > 0.86 || hsh(x * 0.6, y * 0.6, z * 0.6, 13) < 0.34) return PATINA;
    return BRONZE;
  });
  m.cap(Part.Body, crown, add(crown, scale(up, 1.8)), 1.4, BRONZE); // 頂の吊り手
  m.cap(Part.Body, add(crown, scale(up, 1.8)), add(crown, add(scale(up, 0.8), [1.6, 0, 0])), 0.6, BRONZE);
  const tongue = add(mouth, scale(up, 2.5));
  m.cap(Part.Body, add(crown, scale(axis, 2)), tongue, 0.5, IRON);
  m.ell(Part.Body, add(tongue, scale(axis, 0.8)), 1.4, 1.4, 1.4, IRON); // 鐘の舌
}

/** 人の手足の脚一本：縁の付け根 root から、外へ上がって膝で折れ、外の地面へ下りる。arm なら先は指を広げた手、でなければ足。 */
function limb(m: Model, part: Part, root: V3, out: V3, reach: number, kneeUp: number, lift: number, arm: boolean, seed: number, step = 0, plant = 0): void {
  const foot: V3 = [root[0] + out[0] * reach - plant, root[1] + out[1] * reach + step, 0.6 + lift]; // step は前後へ運んだ量、plant は鐘を横へ寄せても足を残す量
  const knee: V3 = add(lerp3(root, foot, 0.45), [out[0] * 1.5, out[1] * 1.5, kneeUp]);
  m.cap(part, root, knee, arm ? 1.0 : 1.25, SKIN);
  m.cap(part, knee, foot, arm ? 0.85 : 1.05, SKIN);
  m.ell(part, knee, arm ? 1.15 : 1.4, arm ? 1.15 : 1.4, arm ? 1.1 : 1.3, BONE); // 肘・膝の骨が浮く
  if (arm) {
    // 指を広げて地をつかむ手。
    for (let i = -2; i <= 2; i++) {
      const a = Math.atan2(out[1], out[0]) + i * 0.36, tip: V3 = [foot[0] + Math.cos(a) * 3.2, foot[1] + Math.sin(a) * 3.2, 0.4];
      m.ell(part, foot, 1.3, 1.3, 0.8, SKIN); // 掌
      m.cap(part, foot, tip, 0.45, SKIN);
      m.cap(part, tip, add(tip, [Math.cos(a) * 0.6, Math.sin(a) * 0.6, -0.2]), 0.4, NAIL);
    }
  } else {
    const toe: V3 = [foot[0] + out[0] * 2.8, foot[1] + out[1] * 2.8, 0.5];
    m.cap(part, foot, toe, 0.95, SKIN); // 足の甲
    m.ell(part, foot, 1.1, 1.1, 0.9, BONE); // 踵の骨
  }
  if (hsh(seed, 0, 0, 17) < 0.5) m.cap(part, lerp3(knee, foot, 0.3), lerp3(knee, foot, 0.7), 0.85, ROPE); // 巻きついた綱の切れ端
}

function build(g: Rig, r: number): Model {
  const m = new Model(r, MATS, 31, 44); // 脚を広げて前後へ運んだ足先も収まる幅
  // 鐘の口の中心と、頂への向き（傾き）。
  const up = norm([Math.sin(g.roll), -Math.sin(g.pitch), Math.cos(g.pitch) * Math.cos(g.roll)]);
  const sx = g.sx ?? 0, yaw = g.yaw ?? 0, mouth: V3 = [sx, -1, g.lift];
  bell(m, mouth, up);
  // 縁の内側から生える八本の脚。前の左右は腕、後ろは脚と腕を混ぜる。gait の組の脚は上げる。
  const rim = bellRad(1) - 1.2;
  const parts = [Part.LegR, Part.LegL, Part.ArmR, Part.ArmL, Part.LegR, Part.LegL, Part.ArmR, Part.ArmL];
  for (let i = 0; i < 8; i++) {
    const a0 = -Math.PI / 2 + ((i + 0.5) / 8) * Math.PI * 2 + (i % 2 ? 0.08 : -0.08); // 前（+y）を少し避けて、まわりへ
    if (Math.sin(a0) > 0.85) continue; // 真ん前は垂れた上半身のために空ける
    const a = a0 + yaw * 0.5, out: V3 = [Math.cos(a), Math.sin(a), 0]; // 回す姿では、脚は鐘ほどには回らずに付け根からねじれる
    const root: V3 = add(mouth, [out[0] * rim, out[1] * rim, 1.5]);
    // 脚運び：互い違いの二組が半歩ずれ、組の中でも少しずつ遅れて、波のように順に上がる。
    // 上がった脚（歩みの 35%）は前へ運ばれ、地に着いた脚は後ろへ送られる。
    let up2 = 0, step = 0;
    if (g.gait >= 0) {
      const ph = (g.gait + (i % 2) * 0.5 + Math.floor(i / 2) * 0.125) % 1;
      if (ph < 0.35) { const k = ph / 0.35; up2 = Math.sin(k * Math.PI) * 2.6; step = -2.2 + k * 4.4; }
      else step = 2.2 - ((ph - 0.35) / 0.65) * 4.4;
    }
    const arm = i % 3 !== 1;
    const v = hsh(i, 3, 0, 19); // 一本ずつ長さも膝の高さも違う（死んだ者の手足を寄せ集めた）
    // 寄せた側の脚は縮んで膝が上がり、反対の脚は伸びて突っ張る。
    const lean = -sx * out[0] * 0.9;
    limb(m, parts[i], root, out, (arm ? 10.5 : 11.5) * (0.88 + v * 0.24) * g.spread, 6 + v * 3 + (arm ? 0 : 1) + up2 * 0.5 - (g.spread - 1) * 6 - lean, up2, arm, i, step, sx);
  }
  // 垂れた上半身：口の前の縁から垂れ下がる。痩せた胸と肋、低く垂れた頭、綱を巻いた長い両腕を前へ垂らす。
  // 鐘を横へ回す姿（yaw）では、縁ごと上半身も口のまわりを回る（Y で回す）。
  const yc = Math.cos(yaw), ys = Math.sin(yaw);
  const Y = (p: V3): V3 => { const dx = p[0] - mouth[0], dy = p[1] - mouth[1]; return [mouth[0] + dx * yc - dy * ys, mouth[1] + dx * ys + dy * yc, p[2]]; };
  const D = (v: V3): V3 => [v[0] * yc - v[1] * ys, v[0] * ys + v[1] * yc, v[2]];
  const rimF: V3 = add(mouth, [0, rim + 0.4, 1]);
  const chest: V3 = add(rimF, [0, 2.6, -3.2 - g.hang]);
  m.cap(Part.Body, Y(rimF), Y(chest), 2.0, SKIN);
  for (let i = 0; i < 3; i++) m.cap(Part.Body, Y(add(lerp3(rimF, chest, 0.3 + i * 0.25), [-1.8, 1.3, 0])), Y(add(lerp3(rimF, chest, 0.3 + i * 0.25), [1.8, 1.3, 0])), 0.32, BONE); // 肋
  const head: V3 = add(chest, [0, 2.2, -2.6]);
  m.cap(Part.Head, Y(chest), Y(head), 0.9, SKIN);
  m.ell(Part.Head, Y(head), 1.9, 2.1, 2.1, SKIN);
  m.ell(Part.Head, Y(add(head, [0, 1.3, -1.3])), 1.1, 1.0, 1.4, GAP); // 開いた口
  m.cap(Part.Head, Y(add(head, [0, 1.4, -1.8])), Y(add(head, [0, 2.0, -3.4])), 0.55, BONE); // 外れた顎
  for (const sd of [-1, 1]) m.feature(Y(add(head, [sd * 0.8, 1.9, 0.4])), D([0, 1, 0]), EYE);
  for (let i = 0; i < 6; i++) {
    const a = add(head, [(i - 2.5) * 0.6, -0.4, 1.6]);
    m.cap(Part.Head, Y(a), Y(add(a, [(i - 2.5) * 0.2, 0.6, -4.2 - (i % 3)])), 0.3, HAIR);
  }
  for (const sd of [-1, 1]) {
    const sh: V3 = add(chest, [sd * 2.2, 0.4, 0.8]), el: V3 = add(sh, [sd * 1.2, 3, -4 - g.hang * 0.5]);
    const hand: V3 = [el[0] + sd * 0.5, el[1] + 3.5, 0.8];
    m.cap(Part.Extra, Y(sh), Y(el), 0.6, SKIN);
    m.cap(Part.Extra, Y(el), Y(hand), 0.55, SKIN);
    for (let k = 0; k < 4; k++) { const p = lerp3(el, hand, k / 4 + 0.05), q = lerp3(el, hand, (k + 0.7) / 4); m.cap(Part.Extra, Y(add(p, [0.4, 0, 0.4])), Y(add(q, [-0.4, 0, -0.4])), 0.42, ROPE); }
    m.cap(Part.Extra, Y(hand), Y([hand[0] + sd, hand[1] + 2.5, 0.4]), 0.4, ROPE); // 手から地へ垂れる綱
  }
  return m;
}

/** 倒れた姿：横に転がった鐘と、丸まった人の手足。 */
function fallen(r: number): Model {
  const m = new Model(r, MATS, 28, 20);
  bell(m, [8, -1, 8], norm([-1, 0, 0.15]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, root: V3 = [7, -1 + Math.cos(a) * 6, 8 + Math.sin(a) * 6];
    const knee: V3 = [11 + (i % 2) * 2, root[1] + Math.cos(a) * 3, Math.max(1, root[2] - 4)];
    m.cap(Part.LegR, root, knee, 0.8, SKIN);
    m.cap(Part.LegR, knee, [knee[0] - 2, knee[1] + Math.cos(a) * 2, 0.8], 0.7, SKIN);
  }
  m.ell(Part.Head, [12, 6, 1.6], 1.9, 2.1, 1.6, SKIN);
  m.cap(Part.Body, [8, 3, 2], [12, 6, 1.6], 1.6, SKIN);
  return m;
}

function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
