// 古戦場で埋まった骨が頭胴を組んだ墓蟲。肋骨で身を支え、前歯で土を掘る。
// 打ち上げる瞬間は顎を左右に割って背骨を晒し、しばらく地に縫われたまま歯を抜く。
import { Model, Part, add, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const BONE = 1, BONE_D = 2, STAIN = 3, SLIT = 4, GLOW = 5;
const MATS: Mat[] = [];
MATS[BONE] = { r: rp(0xa59c82, 0.3, 0.38) };
MATS[BONE_D] = { r: rp(0x8f8670, 0.25, 0.36) }; // 古い骨（脚・顎）
MATS[STAIN] = { r: rp(0x4a2a22, 0.15, 0.3) }; // 古い血の黒ずみ
MATS[SLIT] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[GLOW] = { r: R(0xd8eec0, 0xd8eec0, 0xd8eec0, 0xd8eec0), flat: 0xc8dcb0, glow: true }; // 眼窩の鈍い光

export type WmPose = 'walk' | 'dig' | 'attack' | 'stagger' | 'down';
export const WM_POSES: [WmPose, number][] = [['walk', 4], ['dig', 4], ['attack', 9], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function wormHead(pose: WmPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (m) return m;
  if (pose === 'down') m = headDown(r);
  else {
    const dive = pose === 'dig', leap = pose === 'attack', crawl = pose === 'walk';
    const height = dive ? [4.4, 5.3, 3.3, 1.6][f] : leap ? [11.5, 13, 10, 6, 3.7, 3.4, 3.8, 5.1, 4.4][f]
      : crawl ? [4.6, 4.1, 4.6, 4.1][f] : f ? 3.1 : 5.6;
    const yaw = dive ? [0, -0.7, 0.6, 0][f] : leap ? [0, 0.2, 0, -0.6, -0.7, 0.9, -0.8, 0.6, 0][f]
      : crawl ? [0, 0.54, 0, -0.54][f] : f ? 1.3 : -1.3;
    const nose = dive ? [-0.5, -2, -3.6, -5][f] : leap ? [3.8, 2.4, 0.3, -1.7, -3.8, -4.4, -3.5, -0.6, -1][f]
      : crawl ? -0.85 : f ? -2.1 : 0.4;
    const jaw = dive ? [0.36, 0.75, 0.15, 0][f] : leap ? [1.4, 1.2, 0.8, 0.39, 0, 0, 0.18, 0.67, 0.1][f]
      : crawl ? 0 : f ? 0.3 : 0.9;
    const stride = crawl ? [1, 0, -1, 0][f] : dive ? [-0.7, 0.45, 1, 0.2][f] : yaw;
    m = head(r, [yaw, Math.max(-1.8, 1.1 - height * 0.27), height], nose, jaw, stride);
  }
  cache.set(key, m);
  return m;
}

function head(r: number, c: V3, nose: number, open: number, stride: number): Model {
  const m = new Model(r, MATS, 10, 20);
  const long = Math.sqrt(5.6 ** 2 - nose * nose);
  const snout: V3 = [c[0] * 0.5, long, nose];
  const tip = add(c, snout);
  // 飛び出しても胴は土に埋まっている。椎骨を三つ、脚の根元から伸ばす。
  const root: V3 = [0, -1.7, 1.4];
  m.cap(Part.Body, root, c, 1.35, STAIN);
  for (let i = 1; i <= 3; i++) {
    const joint: V3 = [c[0] * i / 4, root[1] + (c[1] - root[1]) * i / 4, 1.4 + (c[2] - 1.4) * i / 4];
    m.ell(Part.Body, joint, 2, 1.9, 0.88, BONE_D);
    if (i < 3) legs(m, joint, i === 1 ? -stride : stride, i === 1 ? -1 : 1);
  }
  m.ell(Part.Head, c, 2.6, 2.6, 2.1, BONE);
  m.cap(Part.Head, c, tip, 1.24, BONE);
  m.ell(Part.Head, add(c, [0.8, -0.8, 1.36]), 0.9, 0.9, 0.67, STAIN);
  for (const sd of [-1, 1]) {
    m.feature(add(c, [sd * 1.6, 1.5, 0.7]), [sd * 0.6, 0.8, 0], SLIT);
    m.feature(add(c, [sd * 1.6, 1.6, 1.1]), [sd * 0.5, 0.8, 0.3], GLOW);
    for (const k of [0.5, 0.72, 0.92]) {
      const tooth = add(c, [snout[0] * k + sd * 0.8, long * k, nose * k - 0.5]);
      m.cap(Part.Head, tooth, add(tooth, [0, nose * 0.25, -1.43]), 0.43, BONE, true);
    }
    const hinge = add(c, [sd * 1.6, 0.4, -1.4]);
    const jaw = add(tip, [sd * (1.4 + open * 3.4), -0.8 + nose * 0.23, -1.4 - open * 2]);
    m.cap(Part.ItemR, hinge, jaw, 0.77, BONE_D);
    m.cap(Part.ItemR, jaw, add(jaw, [-sd * open, -nose * 0.2, 1.56]), 0.53, BONE, true);
  }
  if (tip[2] > 0) m.feature(add(tip, [0, 0.9, 0.2]), [0, 1, 0], SLIT);
  return m;
}

// 肋骨が交互に土を押す。高く出たときは脇に開いて支え、潜るときは頭上に残る。
function legs(m: Model, root: V3, stride: number, pair: number): void {
  for (const sd of [-1, 1]) {
    const part = sd < 0 ? Part.LegR : Part.LegL;
    const reach = 3.6 + root[2] * 0.51;
    const elbow: V3 = [root[0] + sd * reach * 0.63, root[1] + pair * 1.7, root[2] + 0.76];
    const foot: V3 = [sd * reach, root[1] + pair * 2.8 + stride * sd * 1.6, 0.46];
    m.cap(part, root, elbow, 0.58, BONE_D, true);
    m.cap(part, elbow, foot, 0.51, BONE_D, true);
  }
}

function headDown(r: number): Model {
  const m = new Model(r, MATS, 10, 8);
  m.ell(Part.Head, [0, 0, 1.6], 3.0, 2.2, 1.5, BONE);
  m.cap(Part.Head, [-1.5, 0.6, 1.2], [-5, 1.2, 0.8], 0.8, BONE);
  m.feature([-0.8, 1.6, 2.4], [0, 0.6, 0.8], SLIT);
  m.cap(Part.ItemR, [1, 1.6, 0.6], [-3, 3, 0.5], 0.45, BONE_D);
  return m;
}
