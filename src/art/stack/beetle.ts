// 墓虫を積み重ねで作り込む。見本は前のドット絵（消した）。
//   屍肉を食って肥えた、手のひらより大きな甲虫（長さ 6 ほど）。黒く艶のある殻に、骨のような白い筋（割れた羽の筋）。
//   脚は左右に三本ずつ、顎は鋏のように大きい（噛む時に左右へ開く）。鈍く光る目、後ろへ反る触角。
// 姿：歩き 4（脚が互い違いに動く）・攻撃 3（顎を開いて噛む・かじる）・構え・よろめき 2・倒れ（仰向けに転がり、脚を天へ縮める）。
import { Model, Part, add, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const SHELL = 1, BONE = 2, GLOW = 3, LEG = 4;
const MATS: Mat[] = [];
MATS[SHELL] = { r: rp(0x2c2a33, 0.34, 0.45) }; // 黒く艶のある殻（明るい段が強い＝艶）
MATS[LEG] = { r: (() => { const r = rp(0x2c2a33, 0.34, 0.45); return [r[1], r[2], r[3], 0x0c0b0e] as Ramp; })() };
MATS[BONE] = { r: rp(0xa59c82, 0.3, 0.38) };
MATS[GLOW] = { r: R(0xd8eec0, 0xd8eec0, 0xd8eec0, 0xd8eec0), flat: 0xc8dcb0, glow: true };

export type BtPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export const BT_POSES: [BtPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function beetle(pose: BtPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    m = pose === 'down' ? flipped(r) : build(pose === 'walk' ? f % 2 : 0, pose === 'attack' ? (f === 0 ? 'rear' : 'bite') : '', r);
    cache.set(key, m);
  }
  return m;
}

/** rear は噛む前の構え：前を持ち上げ、顎を体より広く開く。 */
function build(step: number, jaw: '' | 'rear' | 'bite', r: number): Model {
  const m = new Model(r, MATS, jaw ? 11 : 8, jaw ? 12 : 8), up = jaw === 'rear' ? 3 : 0;
  // 脚：左右に三本ずつ。脇から張り出して曲がり、地に着く。互い違いに前後へ。
  ([-1.4, 0.2, 1.8] as number[]).forEach((y, i) => {
    for (const sd of [-1, 1]) {
      const k = ((i + (sd > 0 ? 1 : 0) + step) % 2 ? 1 : -1) * 0.7;
      // 殻の縁より外へ張り出させる（殻の下に入ると脚が見えない）。
      const knee: V3 = [sd * 3.7, y + k * 0.4, 2.0], foot: V3 = [sd * 4.8, y + k * 1.3, 0.5];
      m.cap(sd < 0 ? Part.LegR : Part.LegL, [sd * 1.6, y, 1.6], knee, 0.5, LEG, true);
      m.cap(sd < 0 ? Part.LegR : Part.LegL, knee, foot, 0.42, LEG, true);
    }
  });
  // 殻：丸く盛り上がる。背の真ん中に割れた羽の白い筋、脇にも筋。
  if (up) m.ell(Part.Body, [0, 1.2, 3.9], 2.1, 2.2, 1.7, SHELL);
  m.ell(Part.Body, [0, -0.4, 2.4], 2.4, 3.0, 1.8, (x, y, z) => {
    if (Math.abs(x) < 0.4 && z > 2.6 && y < 1.8) return BONE;
    if (Math.abs(x - 1.3) < 0.35 && y > -1.6 && y < 0.6 && z > 2.8) return BONE;
    return SHELL;
  });
  // 頭と、鋏のような顎（噛む時は左右へ開く）、鈍く光る目、触角。
  const hc: V3 = [0, 2.8 - up * 0.1, 2.0 + up];
  m.ell(Part.Head, hc, 1.2, 1.0, 0.9, SHELL);
  for (const sd of [-1, 1]) {
    const open = up ? 2.6 : jaw ? 0.2 : 0.4;
    const a = add(hc, [sd * 0.7, 0.8, -0.3]), tip = add(hc, [sd * (0.6 + open), 2.6, -0.4]), hook = add(hc, [sd * (0.1 + open * 0.4), 3.0, -0.4]);
    m.cap(Part.ItemR, a, tip, 0.45, BONE, true);
    m.cap(Part.ItemR, tip, hook, 0.4, BONE, true);
    m.feature(add(hc, [sd * 0.7, 0.8, 0.5]), [sd * 0.4, 0.9, 0.2], GLOW);
    m.cap(Part.Extra, add(hc, [sd * 0.5, 0.4, 0.7]), add(hc, [sd * 1.4, -0.6, 2.2]), 0.35, LEG, true); // 触角
  }
  return m;
}

/** 倒れ：仰向けに転がり、脚を天へ縮める。 */
function flipped(r: number): Model {
  const m = new Model(r, MATS, 8, 6);
  m.ell(Part.Body, [0, 0, 1.4], 2.4, 3.0, 1.3, SHELL);
  for (const y of [-1.4, 0.2, 1.8]) for (const sd of [-1, 1]) m.cap(Part.LegR, [sd * 1.2, y, 2.4], [sd * 1.6, y + 0.4, 3.6], 0.42, LEG, true);
  m.ell(Part.Head, [0, 3.0, 1.2], 1.1, 0.9, 0.8, SHELL);
  return m;
}
