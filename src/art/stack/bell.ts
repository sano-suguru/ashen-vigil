// 呪われた鐘を積み重ねで作り込む。見本は前のドット絵（消した）。
//   腐れて黒ずんだ木の櫓：外へ開いた四本の柱と梁、柱の間の貫き。梁から緑青に錆びた鐘が吊られる。
//   鐘は丸い頭・まっすぐな胴・口で広がる形。錆の斑、胴の明るい帯、一本のひび、口の縁の欠け、緑がかった鈍い照り。
//   口の下に鉄の舌。足元に散る骨。
// 姿：歩き 4（動かない）・攻撃 3（吊り元を軸に左右へ揺れる。舌は遅れて揺れる）・構え・よろめき 2・
//   倒れ（崩れ落ちた櫓と、割れて横倒しの鐘）。
import { Model, Part, hsh, add, type Mat, type Ramp, type V3 } from './kit';

const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const WOOD = 1, WOOD_D = 2, METAL = 3, RUST = 4, IRON = 5, SLIT = 6, BONE = 7, GLOW = 8, BAND = 9, MOUTH = 10;
const MATS: Mat[] = [];
MATS[WOOD] = { r: rp(0x4c3b2a, 0.22, 0.36) };
MATS[WOOD_D] = { r: rp(0x3a2c1f, 0.18, 0.34) };
MATS[METAL] = { r: rp(0x55634f, 0.26, 0.4) };
MATS[BAND] = { r: (() => { const r = rp(0x55634f, 0.26, 0.4); return [r[0], r[0], r[1], r[2]] as Ramp; })() }; // 胴の明るい帯
MATS[MOUTH] = { r: (() => { const r = rp(0x55634f, 0.26, 0.4); return [r[2], r[2], r[3], r[3]] as Ramp; })() }; // 口の縁
MATS[RUST] = { r: rp(0x6a4630, 0.2, 0.34) };
MATS[IRON] = { r: rp(0x4a4b51, 0.22, 0.3) };
MATS[SLIT] = { r: [0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08], flat: 0x0e0a08 };
MATS[BONE] = { r: rp(0xa59c82, 0.3, 0.38) };
MATS[GLOW] = { r: [0xd8eec0, 0xd8eec0, 0xd8eec0, 0xd8eec0], flat: 0xb8d0a0, glow: true }; // 緑がかった鈍い照り

export type BePose = 'rollcall' | 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export const BE_POSES: [BePose, number][] = [['walk', 4], ['attack', 3], ['rollcall', 9], ['guard', 1], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function bell(pose: BePose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) { m = pose === 'down' ? fallen(r) : build(pose==='rollcall' ? [0,0.18,0.27,0.37,0.36,0.19,-0.13,-0.24,-0.09][f] : pose === 'attack' ? [-0.28, 0, 0.28][f] : 0, r); cache.set(key, m); }
  return m;
}

/** 鐘の形：上から一段ごとの半幅（ドット絵と同じ）。 */
const HW = [2, 3, 4, 4, 4, 4, 4, 4, 5, 5, 6, 7, 7];
function build(ang: number, r: number): Model {
  const m = new Model(r, MATS, 18, 36);
  // 櫓：外へ開いた四本の柱（正面から見て下が広い・横から見て狭い）、梁、貫き。
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    m.cap(Part.Body, [sx * 14.5, sy * 6.0, 0.6], [sx * 5.0, sy * 2.6, 31.0], 0.85, sy < 0 ? WOOD_D : WOOD, true);
  }
  m.box(Part.Body, -8.5, -3.4, 31, 8.5, 3.4, 32.6, (_x, y, z) => (z > 32.0 || Math.abs(y) > 2.8 ? WOOD : WOOD_D)); // 梁
  for (const sy of [-1, 1]) m.cap(Part.Body, [-11.6, sy * 4.9, 10], [11.6, sy * 4.9, 10], 0.65, WOOD_D, true); // 貫き
  for (const sx of [-1, 1]) m.cap(Part.Body, [sx * 11.6, -4.9, 10], [sx * 11.6, 4.9, 10], 0.6, WOOD_D, true);
  // 足元に散る骨。
  for (const [x, y, a] of [[-10, 3, 0.4], [-6, -4, 1.2], [7, 5, 2.0], [11, -2, 0.8], [3, 7, 2.6]] as [number, number, number][]) {
    m.cap(Part.Extra, [x, y, 0.5], [x + Math.cos(a) * 1.6, y + Math.sin(a) * 1.6, 0.5], 0.45, BONE);
  }
  // 鐘：吊り元（0, 0, 30）を軸に、x の向きへ揺れる。
  const piv: V3 = [0, 0, 30];
  const W = (p: V3): V3 => swing(p, piv, ang); // 鐘の中の点を世界へ
  const Wi = (x: number, y: number, z: number): V3 => swing([x, y, z], piv, -ang);
  m.fill(Part.ItemR, [-10, -9, 14], [10, 9, 31], (x, y, z) => {
    const [lx, ly, lz] = Wi(x, y, z);
    const i = 29.5 - lz;
    if (i < 0 || i > HW.length) return 0;
    const k = Math.min(HW.length - 1, Math.floor(i)), t = i - k;
    const hw = HW[k] + (k + 1 < HW.length ? (HW[k + 1] - HW[k]) * t : 0);
    const rr = Math.hypot(lx, ly * 1.0);
    if (rr > hw) return 0;
    if (k === HW.length - 1) return lx > 1.5 && lx < 2.5 && ly > 0 ? 0 : MOUTH; // 口の縁（一か所欠ける）
    if (k >= HW.length - 3 && rr < hw - 1.4) return SLIT; // 口の中の暗がり
    if (k === 8) return BAND;
    if (hsh(lx, ly, lz, 195) < 0.12) return RUST;
    return METAL;
  });
  // 一本のひび（前の面）と、鈍い照り。
  for (let z = 27; z >= 21; z -= 0.5) {
    const p = W([(27 - z) * 0.4 - 1, 0, z]);
    const yy = Math.sqrt(Math.max(0, (HW[Math.floor(29.5 - z)] + 0.1) ** 2 - ((27 - z) * 0.4 - 1) ** 2));
    m.feature([p[0], yy, p[2]], [0, 1, 0], SLIT);
  }
  m.feature(W([-2, 2.8, 26]), [0, 1, 0], GLOW);
  m.box(Part.ItemR, -1, -0.8, 29.4, 1, 0.8, 31, IRON); // 吊り金具
  // 舌：口の下にのぞき、鐘より遅れて揺れる。
  const tx = Math.sin(-ang * 1.6) * 3;
  m.cap(Part.ItemL, W([0, 0, 22]), [tx, 0, 16.2], 0.5, IRON);
  m.ell(Part.ItemL, [tx, 0, 15.6], 0.9, 0.9, 0.9, IRON);
  void add;
  return m;
}

/** 倒れ：崩れ落ちた櫓（柱が地に重なる）と、割れて横倒しの鐘、散る骨。 */
function fallen(r: number): Model {
  const m = new Model(r, MATS, 18, 15);
  for (const [a, b, mat] of [[[-14, 2, 0.8], [6, 4, 0.8], WOOD_D], [[-6, -1, 0.8], [13, -3, 0.8], WOOD], [[-10, 3, 0.8], [-2, 9, 1.6], WOOD_D], [[4, -8, 0.8], [12, -6, 0.8], WOOD]] as [V3, V3, number][]) {
    m.cap(Part.Body, a, b, 0.85, mat, true);
  }
  // 横倒しの鐘：軸は x の向き。口は +x。割れ目。
  m.fill(Part.ItemR, [-6, -9, 0], [12, 9, 16], (x, y, z) => {
    const i = x + 4.5; // 頭（-x）から口（+x）へ
    if (i < 0 || i > HW.length) return 0;
    const k = Math.min(HW.length - 1, Math.floor(i));
    const rr = Math.hypot(y, z - 7);
    if (rr > HW[k] || z < 0.3) return 0;
    if (Math.abs(y - 1) < 0.5 && z > 7) return SLIT; // 割れ目
    if (k === HW.length - 1) return MOUTH;
    if (k >= HW.length - 3 && rr < HW[k] - 1.4) return SLIT;
    return hsh(x, y, z, 191) < 0.25 ? RUST : METAL;
  });
  for (const [x, y] of [[-12, 6], [-8, -7], [10, 8], [12, -8], [-3, 10]]) m.cap(Part.Extra, [x, y, 0.5], [x + 1.4, y + 0.6, 0.5], 0.45, BONE);
  return m;
}

/** 鐘の揺れ：y 軸まわりに、吊り元 c を中心に回す（+ で口が +x へ振れる）。 */
function swing(p: V3, c: V3, a: number): V3 {
  const dx = p[0] - c[0], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [c[0] + dx * co - dz * si, p[1], c[2] + dx * si + dz * co];
}
