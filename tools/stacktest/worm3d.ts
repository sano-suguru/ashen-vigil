// 背骨の長虫を積み重ねで作り込む。見本は今のドット絵（pixels.ts の drawWormHead・wormSegSprite）。
//   古戦場の無数の背骨が数珠のようにつながった骨の虫。頭は獣の頭蓋（長い鼻面・鈍く光る眼窩・鼻の穴・上の歯）で、
//   顎が左右に開く（噛む時は大きく）。節ごとに肋骨が脚のように両脇へ出て、地を掻く。骨の色に古い血の黒ずみ。高さ 6 ほど。
// 頭の姿：歩き 4（脚が地を掻く）・攻撃 3（頭を持ち上げる → 低く突っ込んで噛む 2）・構え・よろめき 2・倒れ（崩れた頭蓋）。
// 節の絵：椎骨一つと肋骨の脚一対。脚は 2 コマ（節ごとに前後が入れ替わる）。三つに一つは黒ずむ。倒れは崩れた骨。
import { Model, Part, add, type Mat, type Ramp, type V3 } from '../../src/art/stack/kit';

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

export type WmPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export const WM_POSES: [WmPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

const cache = new Map<string, Model>();
export function wormHead(pose: WmPose, f: number, r = 1): Model {
  const key = `h:${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    const rear = pose === 'attack' && f === 0, bite = pose === 'attack' && f >= 1;
    m = pose === 'down' ? headDown(r) : head(rear ? 3 : bite ? -1 : 0, rear || bite ? 1 : 0, pose === 'walk' ? f % 2 : 0, pose === 'stagger' ? (f ? 0.3 : -0.3) : 0, r);
    cache.set(key, m);
  }
  return m;
}

/** 頭。lift は頭の持ち上げ、open は顎の開き（0..1）、scut は脚の掻き（0/1）、roll はよろめきの傾き。 */
function head(lift: number, open: number, scut: number, roll: number, r: number): Model {
  const m = new Model(r, MATS, 10, 14);
  const c: V3 = [roll * 2, 0, 4.4 + lift];
  // 頭頂の丸みと、長い鼻面（前は細い）。
  m.ell(Part.Head, c, 2.2, 2.3, 1.9, (_x, _y, z) => (z > c[2] + 0.6 ? BONE : BONE));
  const sn0 = add(c, [0, 1.4, -0.4]), sn1 = add(c, [0, 5.2, -0.9]);
  m.cap(Part.Head, sn0, sn1, 1.05, BONE);
  m.ell(Part.Head, add(c, [0.8, -0.8, 0.9]), 0.6, 0.6, 0.4, STAIN);
  // 眼窩（暗い穴の奥に鈍い光）と鼻の穴。
  for (const sd of [-1, 1]) {
    m.feature(add(c, [sd * 1.5, 1.4, 0.7]), [sd * 0.6, 0.8, 0], SLIT);
    m.feature(add(c, [sd * 1.4, 1.5, 1.2]), [sd * 0.5, 0.8, 0.3], GLOW);
  }
  m.feature(add(sn1, [0, 0.9, 0.2]), [0, 1, 0], SLIT);
  // 上の歯。
  for (const y of [2.4, 3.4, 4.4]) for (const sd of [-1, 1]) m.cap(Part.Head, add(c, [sd * 0.7, y, -1.3]), add(c, [sd * 0.7, y, -2.0]), 0.4, BONE, true);
  // 下顎：二本の骨が頭の後ろの下から前へ。開くと左右へ広がり、下へ落ちる。先に牙。
  for (const sd of [-1, 1]) {
    const hinge = add(c, [sd * 1.4, 0.4, -1.4]);
    const tip = add(c, [sd * (1.2 + open * 2.4), 4.4 - open * 0.6, -1.9 - open * 0.9]);
    m.cap(Part.ItemR, hinge, tip, 0.5, BONE_D);
    m.cap(Part.ItemR, tip, add(tip, [0, 0, 0.9]), 0.42, BONE, true); // 顎の先の牙
  }
  // 頭の下の肋骨の脚（二対）。地を掻く。
  ribLegs(m, [c[0], 0.6, c[2] - 1.4], scut, 3.4, Part.LegR);
  ribLegs(m, [c[0], -1.2, c[2] - 1.2], 1 - scut, 3.6, Part.LegL);
  return m;
}

/** 肋骨の脚一対：脇へ張り出してから曲がって地へ。s（0/1）で足先が前後へ。 */
function ribLegs(m: Model, base: V3, s: number, reach: number, part: Part): void {
  const k = s ? 1 : -1;
  for (const sd of [-1, 1]) {
    const elbow: V3 = [base[0] + sd * (reach * 0.65), base[1] + 0.2, base[2] + 0.6];
    const foot: V3 = [base[0] + sd * reach, base[1] + k * sd * 0.9, 0.5];
    m.cap(part, add(base, [sd * 0.8, 0, 0]), elbow, 0.45, BONE_D, true);
    m.cap(part, elbow, foot, 0.42, BONE_D, true);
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

// ---------------------------------------------------------------------------------------------
// 節の絵
// ---------------------------------------------------------------------------------------------

export const SEG_POSES: [string, number][] = [['seg', 2], ['stain', 2], ['segdown', 1]];
/** 節：椎骨（丸い椎体と上へ突き出た棘）と、脚のような肋骨一対。stain で古い血の黒ずみ、down で崩れた骨。 */
export function wormSeg(kind: string, f: number, r = 1): Model {
  const key = `s:${kind}:${f}:${r}`;
  let m = cache.get(key);
  if (m) return m;
  m = new Model(r, MATS, 8, 8);
  if (kind === 'segdown') {
    m.cap(Part.Body, [-1.2, 0, 0.7], [1.2, 0.4, 0.7], 0.7, BONE);
    m.cap(Part.LegR, [-1.4, 0.5, 0.5], [-3.6, 1.4, 0.4], 0.42, BONE_D);
    m.cap(Part.LegL, [1.4, -0.4, 0.5], [3.4, -1.2, 0.4], 0.42, BONE_D);
  } else {
    m.box(Part.Body, -1.3, -1.1, 2.0, 1.3, 1.1, 4.0, (_x, _y, z) => (z > 3.5 ? BONE : BONE)); // 椎体
    m.cap(Part.Body, [0, 0, 4.0], [0, -0.3, 5.4], 0.5, BONE); // 棘
    if (kind === 'stain') m.ell(Part.Body, [0.9, 0.6, 3.2], 0.6, 0.6, 0.6, STAIN);
    ribLegs(m, [0, 0, 3.0], f % 2, 4.0, Part.LegR);
  }
  cache.set(key, m);
  return m;
}
