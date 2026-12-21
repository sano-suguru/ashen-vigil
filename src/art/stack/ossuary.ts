// あふれた骨（墓所の主。設計書 §51）を積み重ねで作る。墓所の霊廟の戸口からあふれた骨が寄り集まった、大きな人の形。
//   胴・手足は、長い骨を束ねて重ねた塊（骨の間は暗い隙間で、骨が積もった物だと分かる）。胴の面にはあちこちに頭蓋が埋まり、
//   頭は大きな頭蓋のまわりに小さな頭蓋を寄せた塊。右の腕は太く長く、先は頭蓋を固めた拳になる（叩きつける腕）。
//   骨は晒されて白く、目は淡く青い（死霊の色）。背を丸め、長い腕を地へ垂らして歩く。
// 姿：歩き 4・叩きつけ 3（右の腕を高く振り上げる → 振り下ろす → 拳を地に着けたまま）・撒き散らし 2（身を縮めて骨を寄せる → 胸を開いて骨を撒く）・
//   よろめき 2・立ち上がり 3（骨の山から寄り集まって立つ）・倒れ 1（崩れた骨の山）。
import { Model, Part, ramp, hsh, add, lerp3, type Mat, type V3 } from './kit';

const BONE = 1, BONE_OLD = 2, GAP = 3, EYE = 4, SLIT = 5, SOIL = 6;
const MATS: Mat[] = [];
MATS[BONE] = { r: ramp(0xcbc6b4, 0.3, 0.4) };
MATS[BONE_OLD] = { r: ramp(0xa39c86, 0.26, 0.38) };
MATS[GAP] = { r: ramp(0x16120f), flat: 0x16120f };
MATS[EYE] = { r: ramp(0xa8d8e0), flat: 0xa8d8e0, glow: true };
MATS[SLIT] = { r: ramp(0x0c0908), flat: 0x0c0908 };
MATS[SOIL] = { r: ramp(0x4a3e30, 0.2, 0.3) };

export type OsPose = 'walk' | 'attack' | 'slam' | 'spill' | 'guard' | 'stagger' | 'rise' | 'down';
export const OS_POSES: [OsPose, number][] = [['walk', 4], ['attack', 3], ['slam', 3], ['spill', 2], ['guard', 1], ['stagger', 2], ['rise', 3], ['down', 1]];

/**
 * 姿のリグ。crouch は腰を落とす量、lean は胴を前へ倒す量（胸が前へ出る）、stride は右足・左足の前後、
 * handR・handL は手（拳）の位置、open は撒き散らしで胸を開く量（0〜1）、hug は身を縮めて骨を寄せる量（0〜1）。
 */
interface Rig { crouch: number; lean: number; stride: [number, number]; handR: V3; handL: V3; open: number; hug: number }

function rigOf(pose: OsPose, f: number): Rig {
  const base: Rig = { crouch: 0, lean: 5, stride: [0, 0], handR: [-15, 7, 6], handL: [13, 6, 9], open: 0, hug: 0 };
  switch (pose) {
    case 'walk': { const s = [1, 0, -1, 0][f]; return { ...base, stride: [s * 4, -s * 4], handR: [-15, 7 - s * 3, 6], handL: [13, 6 + s * 2, 9], crouch: f % 2 ? 0 : 1 }; }
    case 'attack':
    case 'slam':
      // 振り上げる → 振り下ろす → 拳を地に着けたまま。
      if (f === 0) return { ...base, lean: 1, crouch: 0, handR: [-10, -2, 50], handL: [12, 8, 16] };
      if (f === 1) return { ...base, lean: 9, crouch: 3, stride: [3, -2], handR: [-6, 22, 18], handL: [12, 10, 12] };
      return { ...base, lean: 11, crouch: 5, stride: [3, -2], handR: [-5, 24, 3], handL: [13, 9, 8] };
    case 'spill':
      // 身を縮めて骨を寄せる → 胸を開いて、両腕を外へ広げる。
      return f === 0 ? { ...base, crouch: 6, lean: 8, handR: [-7, 9, 16], handL: [7, 9, 16], hug: 1 } : { ...base, crouch: 1, lean: -1, handR: [-22, 3, 30], handL: [22, 3, 30], open: 1 };
    case 'guard': return { ...base, crouch: 4, lean: 8, handR: [-8, 11, 14], handL: [8, 11, 16] };
    case 'stagger': return f ? { ...base, crouch: 3, lean: -3, handR: [-18, 0, 18], handL: [16, -1, 20] } : { ...base, lean: -1, handR: [-17, 2, 12], handL: [15, 1, 14] };
    case 'rise': return f === 1 ? { ...base, crouch: 18, lean: 12, handR: [-14, 10, 1], handL: [13, 10, 1] } : { ...base, crouch: 9, lean: 9, handR: [-15, 9, 2], handL: [13, 9, 3] };
    default: return base;
  }
}

/**
 * 作りの縮め：形は下の数（騎士の倍より大きい人の形）で組み、K を掛けて置く（騎士の倍ほどの背丈になる）。
 * 骨一本ずつの細さを残すため、モデルの細かさ（figures.ts の解像度）は上げてある。
 */
const K = 0.5;
const k3 = (v: V3): V3 => [v[0] * K, v[1] * K, v[2] * K];
class S {
  constructor(readonly m: Model) {}
  cap(part: Part, a: V3, b: V3, rad: number, mat: number, thin = false): void { this.m.cap(part, k3(a), k3(b), rad * K, mat, thin); }
  ell(part: Part, c: V3, rx: number, ry: number, rz: number, mat: number): void { this.m.ell(part, k3(c), rx * K, ry * K, rz * K, mat); }
  feature(p: V3, n: V3, mat: number): void { this.m.feature(k3(p), n, mat); }
  fill(part: Part, lo: V3, hi: V3, test: (x: number, y: number, z: number) => number): void { this.m.fill(part, k3(lo), k3(hi), (x, y, z) => test(x / K, y / K, z / K)); }
}

const cache = new Map<string, Model>();
export function ossuary(pose: OsPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = pose === 'down' || (pose === 'rise' && f === 0) ? heap(r, pose === 'rise') : build(rigOf(pose, f), r)));
  return m;
}

const rnd = (i: number, n: number, s: number) => hsh(i * 1.7 + s * 0.31, n * 2.3, s * 0.7 + 0.5, 4421);

/** 長い骨一本（両端の節が太い）。 */
function longBone(m: S, part: Part, a: V3, b: V3, rad: number, mat: number): void {
  m.cap(part, a, b, rad, mat, true);
  for (const e of [a, b]) m.ell(part, e, rad * 1.45, rad * 1.45, rad * 1.2, mat);
}

/** 頭蓋（眼窩を out の向きへ）。big は顔の頭蓋。 */
function skull(m: S, part: Part, c: V3, out: V3, k: number, eye: number): void {
  m.ell(part, c, 1.6 * k, 1.5 * k, 1.45 * k, BONE);
  m.ell(part, add(c, [out[0] * 1.1 * k, out[1] * 1.1 * k, -1.0 * k]), 1.0 * k, 1.0 * k, 0.7 * k, BONE_OLD); // 顎
  const side: V3 = [-out[1], out[0], 0];
  for (const sd of [-1, 1]) m.feature(add(c, [out[0] * 1.3 * k + side[0] * sd * 0.6 * k, out[1] * 1.3 * k + side[1] * sd * 0.6 * k, 0.1 * k]), out, eye);
}

/** 骨を束ねた手足一本：a から b へ、暗い芯のまわりに n 本の長い骨を少しずつずらして重ねる。 */
function bundle(m: S, part: Part, a: V3, b: V3, n: number, rad: number, seed: number): void {
  m.cap(part, a, b, rad * 0.75, GAP);
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + rnd(i, 1, seed), off = rad * 0.7;
    // 束の軸に垂直な二つの向き（軸が縦に近くても横に近くても崩れないように）。
    const ax = Math.abs(d[2]) > Math.hypot(d[0], d[1]) ? [1, 0, 0] : [0, 0, 1];
    const u = norm(cross(d, ax as V3)), v = norm(cross(d, u));
    const o: V3 = [(u[0] * Math.cos(ang) + v[0] * Math.sin(ang)) * off, (u[1] * Math.cos(ang) + v[1] * Math.sin(ang)) * off, (u[2] * Math.cos(ang) + v[2] * Math.sin(ang)) * off];
    const t0 = -0.05 + rnd(i, 2, seed) * 0.25, t1 = 0.75 + rnd(i, 3, seed) * 0.3;
    longBone(m, part, add(lerp3(a, b, t0), o), add(lerp3(a, b, t1), o), 0.55, rnd(i, 4, seed) < 0.6 ? BONE : BONE_OLD);
  }
}

/** 骨の塊（胴）：暗い芯の楕円体の面に、向きばらばらの長い骨と肋の籠を重ね、頭蓋を埋める。 */
function mass(m: S, part: Part, c: V3, rx: number, ry: number, rz: number, seed: number, open: number): void {
  m.ell(part, c, rx * 0.86, ry * 0.86, rz * 0.86, GAP);
  const N = 70;
  for (let i = 0; i < N; i++) {
    const th = rnd(i, 0, seed) * Math.PI * 2, ph = Math.acos(1 - 2 * rnd(i, 1, seed));
    const n: V3 = [Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th), Math.cos(ph)];
    const p: V3 = [c[0] + n[0] * rx * 0.9, c[1] + n[1] * ry * 0.9, c[2] + n[2] * rz * 0.9];
    // 胸を開く姿では、前の面の骨が外へ飛び出す。
    const fly = open * Math.max(0, n[1]) * 5;
    const q: V3 = add(p, [n[0] * fly, n[1] * fly, n[2] * fly]);
    const t = rnd(i, 2, seed) * Math.PI, L = 2 + rnd(i, 3, seed) * 2.6;
    const tg = norm(cross(n, [Math.cos(t), Math.sin(t), 0.4]));
    longBone(m, part, add(q, [tg[0] * L, tg[1] * L, tg[2] * L]), add(q, [-tg[0] * L, -tg[1] * L, -tg[2] * L]), 0.5, rnd(i, 4, seed) < 0.55 ? BONE : BONE_OLD);
  }
  // 胸の前の肋の籠（人の胸だと読ませる）。
  for (let k = 0; k < 4; k++) {
    const z = c[2] + rz * (0.45 - k * 0.22), y = c[1] + ry * 0.92 + open * 3;
    for (const sd of [-1, 1]) m.cap(part, [c[0], y, z], [c[0] + sd * rx * 0.75, y - ry * 0.35, z - 0.8], 0.45, BONE, true);
  }
  m.cap(part, [c[0], c[1] + ry * 0.95 + open * 3, c[2] + rz * 0.6], [c[0], c[1] + ry * 0.95 + open * 3, c[2] - rz * 0.5], 0.55, BONE_OLD, true); // 胸骨
  // 面に埋まった頭蓋（数を絞って離す。くっつくと白い塊に見える）。
  const SK: [number, number][] = [[0.7, 0.35], [-0.55, 0.1], [0.25, -0.45], [-0.8, -0.35], [0.9, -0.2]];
  for (const [sx, sz] of SK) {
    const n = norm([sx, 0.75, sz * 0.8]);
    skull(m, part, [c[0] + n[0] * rx, c[1] + n[1] * ry + open * 2, c[2] + n[2] * rz], [n[0] * 0.5, 1, 0], 0.95, SLIT);
  }
}

function build(g: Rig, r: number): Model {
  const out = new Model(r, MATS, 27 * K, 56 * K), m = new S(out);
  const hip = 18 - g.crouch, chestC: V3 = [0, g.lean * 0.6, hip + 13 - g.hug * 2];
  // 脚：腰から足へ、太い骨の束。
  for (const [sd, i] of [[-1, 0], [1, 1]] as const) {
    const h: V3 = [sd * 6, 0, hip], foot: V3 = [sd * 7.5, g.stride[i], 1.2];
    const knee: V3 = [sd * 7.5, (g.stride[i] + 0) * 0.5 + 3, hip * 0.5 + 1];
    bundle(m, i ? Part.LegL : Part.LegR, h, knee, 5, 2.4, 11 + i);
    bundle(m, i ? Part.LegL : Part.LegR, knee, foot, 4, 2.0, 13 + i);
    m.ell(i ? Part.LegL : Part.LegR, knee, 2.4, 2.4, 2.2, BONE_OLD);
    m.ell(i ? Part.LegL : Part.LegR, [foot[0], foot[1] + 1.5, 1.2], 2.6, 3.4, 1.3, BONE); // 足の骨の平たい寄せ集め
  }
  // 骨盤：背骨の根の、横に張った骨。
  m.ell(Part.Body, [0, 0, hip + 1], 8, 4.5, 3.4, GAP);
  longBone(m, Part.Body, [-8, 0.5, hip + 1.5], [8, 0.5, hip + 1.5], 0.8, BONE_OLD);
  // 胴：前へ傾いた骨の塊。背骨が腰から突き抜ける。
  mass(m, Part.Body, chestC, 11 + g.open * 2 - g.hug * 1.5, 8, 10 - g.hug, 31, g.open);
  longBone(m, Part.Body, [0, -1, hip], [0, chestC[1] - 7, chestC[2] + 9], 0.9, BONE_OLD);
  // 肩と腕：右は太く長い束で、先に頭蓋を固めた拳。左は細い束で、骨の指。
  const shR: V3 = [-11, chestC[1] + 1, chestC[2] + 6], shL: V3 = [10, chestC[1] + 1, chestC[2] + 5];
  for (const [sh, hand, part, big] of [[shR, g.handR, Part.ArmR, true], [shL, g.handL, Part.ArmL, false]] as const) {
    const out = sh[0] < 0 ? -1 : 1;
    const el: V3 = add(lerp3(sh, hand, 0.5), [out * 4, -2, 3]);
    m.ell(part, sh, big ? 4 : 3, 3.5, 3.5, BONE_OLD);
    bundle(m, part, sh, el, big ? 6 : 4, big ? 2.6 : 1.8, big ? 21 : 23);
    bundle(m, part, el, hand, big ? 6 : 4, big ? 2.6 : 1.6, big ? 25 : 27);
    if (big) {
      // 拳：頭蓋を固めた塊。
      m.ell(part, hand, 4.2, 4.2, 4, GAP);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4, n = norm([Math.cos(a), Math.sin(a), i % 2 ? 0.6 : -0.3]);
        skull(m, part, add(hand, [n[0] * 3.6, n[1] * 3.6, n[2] * 3.4]), [n[0], n[1] + 0.6, 0], 0.85, SLIT);
      }
    } else {
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.4 + Math.PI / 2;
        longBone(m, part, hand, add(hand, [Math.cos(a) * 3.5, Math.sin(a) * 3.5, -2]), 0.4, BONE);
      }
    }
  }
  // 頭：大きな頭蓋のまわりに小さな頭蓋を寄せる。肩の間に低く据わる。
  const head: V3 = [0, chestC[1] + 7 + g.lean * 0.2, chestC[2] + 10 - g.hug * 2];
  m.cap(Part.Head, add(chestC, [0, 4, 6]), head, 2.2, GAP);
  for (const [dx, dz] of [[-3.4, 0.8], [3.4, 0.6], [0, 3]] as const) skull(m, Part.Head, add(head, [dx, -1.6, dz]), [dx * 0.15, 1, 0], 0.9, SLIT);
  skull(m, Part.Head, head, [0, 1, 0], 2.0, EYE);
  return out;
}

/** 崩れた骨の山（倒れた姿。立ち上がりの初めにも使う：rising では山の上に骨が少し立ちかける）。 */
function heap(r: number, rising: boolean): Model {
  const out = new Model(r, MATS, 27 * K, (rising ? 20 : 14) * K), m = new S(out);
  const RX = 22, RY = 15, TOP = rising ? 11 : 8;
  const surf = (x: number, y: number) => TOP * Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2);
  m.fill(Part.Body, [-RX, -RY, 0], [RX, RY, TOP], (x, y, z) => (z < surf(x, y) - 1.4 ? (z < 1 ? SOIL : GAP) : 0));
  for (let i = 0; i < 90; i++) {
    const a = rnd(i, 0, 5) * Math.PI * 2, d = Math.sqrt(rnd(i, 1, 5)) * 0.97;
    const x = Math.cos(a) * RX * d, y = Math.sin(a) * RY * d, t = rnd(i, 2, 5) * Math.PI, L = 2.2 + rnd(i, 3, 5) * 3;
    const p: V3 = [x + Math.cos(t) * L, y + Math.sin(t) * L, 0], q: V3 = [x - Math.cos(t) * L, y - Math.sin(t) * L, 0];
    p[2] = Math.max(0.5, surf(p[0], p[1]) - 0.4); q[2] = Math.max(0.5, surf(q[0], q[1]) - 0.4);
    longBone(m, Part.Body, p, q, 0.5, rnd(i, 4, 5) < 0.55 ? BONE : BONE_OLD);
  }
  // 立ちかける骨：山の真ん中から、束ねかけた骨が上へ伸びる。
  if (rising) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, b: V3 = [Math.cos(a) * 4, Math.sin(a) * 3, TOP - 1];
    longBone(m, Part.Extra, b, add(b, [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 6 + (i % 3) * 1.5]), 0.6, BONE);
  }
  // 頭蓋：手前の面に散らし、こちらへ眼窩を向ける。顔の大きな頭蓋は、倒れた姿では光らない。
  const SK: [number, number][] = [[-11, 6], [9, 8], [0, -3], [15, -2], [-16, -4], [3, 10]];
  for (const [x, y] of SK) skull(m, Part.Head, [x, y, surf(x, y) + 1.2], [x * 0.03, 1, 0], 1, SLIT);
  skull(m, Part.Head, [-2, 4, surf(-2, 4) + 2], [0, 1, 0], 1.9, rising ? EYE : SLIT);
  return out;
}

function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
