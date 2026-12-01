// 屍烏を積み重ねで作り込む。見本は今のドット絵（pixels.ts の drawCrow・crowWing）。
//   黒紫の小さな鳥。丸い卵形の胴、羽の抜けた腹から腐れた地肌と骨。太い嘴、白く濁って光る目、後頭部の禿げた骨。
//   翼は前縁から風切り羽が垂れ、ところどころ抜けて隙間があり、羽の抜けた所に骨がのぞく。尾はぼろぼろの扇。
// 姿：歩き 4（飛んで羽ばたく：上・中・下・中）・攻撃 3（舞い上がって翼を高く上げ嘴を開く → 翼をすぼめて急降下 2）・
//   構え（地にとまる）・よろめき 2（とまる → ついばむ）・倒れ（仰向けに転がり、翼を地に投げ出す）。
import { Model, Part, hsh, add, type Mat, type Ramp, type V3 } from '../../src/art/stack/kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const FEA = 1, BEAK = 2, BONE = 3, EYE = 4, ROT = 5, FLESH = 6, FEA_D = 7;
const MATS: Mat[] = [];
MATS[FEA] = { r: rp(0x28252c, 0.22, 0.4) };
MATS[FEA_D] = { r: R(rp(0x28252c, 0.22, 0.4)[2], rp(0x28252c, 0.22, 0.4)[2], rp(0x28252c, 0.22, 0.4)[3], 0x0c0b0d) }; // 風切り羽の先
MATS[BEAK] = { r: rp(0x5a544a, 0.3, 0.36) };
MATS[BONE] = { r: rp(0xa59c82, 0.28, 0.34) };
MATS[EYE] = { r: R(0xe8f2d4, 0xe8f2d4, 0xe8f2d4, 0xe8f2d4), flat: 0xe8f2d4, glow: true };
MATS[ROT] = { r: rp(0x4a4b3c, 0.2, 0.3) };
MATS[FLESH] = { r: rp(0x6e2a24, 0.18, 0.32) };

export type CrPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export const CR_POSES: [CrPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

interface Rig { z: number; tilt: number; flap: number; span: number; sweep: number; perch: boolean; peck: boolean; open: boolean }

function rigOf(pose: CrPose, f: number): Rig {
  const fly = (flap: number): Rig => ({ z: 5.8, tilt: 0, flap, span: 5.6, sweep: 0.1, perch: false, peck: false, open: false });
  switch (pose) {
    case 'walk': return fly([4.2, 1.0, -2.2, 1.0][f]);
    case 'attack':
      if (f === 0) return { ...fly(5.4), z: 7.0, open: true };
      return { ...fly(0.6), z: f === 1 ? 5.0 : 3.8, tilt: 0.45 + f * 0.1, span: 3.4, sweep: 0.9 }; // すぼめて急降下
    case 'stagger': return { z: 0, tilt: -0.5, flap: 0, span: 0, sweep: 0, perch: true, peck: f === 1, open: false };
    default: return { z: 0, tilt: -0.5, flap: 0, span: 0, sweep: 0, perch: true, peck: false, open: false };
  }
}

const cache = new Map<string, Model>();
export function crow(pose: CrPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) { m = pose === 'down' ? fallen(r) : build(rigOf(pose, f), r); cache.set(key, m); }
  return m;
}

function build(g: Rig, r: number): Model {
  const m = new Model(r, MATS, 10, 16);
  const c: V3 = [0, 0, g.perch ? 3.4 : g.z];
  const T = (p: V3): V3 => pitchDown(add(p, c), c, g.tilt); // 胴の中の点（原点＝胴の中心）を世界へ
  // 胴：丸い卵形。上は明るく、腹は羽の抜けた暗いまだら、腐れた地肌と骨がのぞく。
  m.fill(Part.Body, add(c, [-3, -4, -3.5]), add(c, [3, 4, 3.5]), (x, y, z) => {
    const [lx, ly, lz] = pitchDown([x, y, z], c, -g.tilt).map((v, i) => v - c[i]) as V3;
    if ((lx / 1.6) ** 2 + (ly / 2.6) ** 2 + (lz / 1.5) ** 2 > 1) return 0;
    if (lz < -0.6 && hsh(x, y, z, 153) < 0.2) return FEA_D;
    return FEA;
  });
  m.ell(Part.Body, T([0.6, 0.2, -1.2]), 0.6, 0.7, 0.4, ROT);
  m.ell(Part.Body, T([-0.6, -0.4, -1.3]), 0.5, 0.6, 0.35, FLESH);
  // 尾：ぼろぼろの扇（とまっている時は後ろ下へ）。
  for (const [dx, len] of [[-0.6, 2.4], [0, 2.9], [0.6, 2.2]] as [number, number][]) {
    m.cap(Part.Extra, T([dx * 0.6, -2.2, 0.1]), T([dx, -2.2 - len, g.perch ? -1.0 : 0.2]), 0.55, len > 2.6 ? FEA_D : FEA);
  }
  // 頭と太い嘴。ついばむ時は地面へ下がる。後頭部の禿げた骨。
  const hc: V3 = g.peck ? add(c, [0, 2.6, -2.4]) : g.perch ? add(c, [0, 1.4, 2.6]) : T([0, 2.8, 0.5]);
  if (g.perch) m.cap(Part.Head, T([0, 1.6, 1.0]), hc, 0.8, FEA); // 首
  m.ell(Part.Head, hc, 1.1, 1.2, 1.05, FEA);
  m.ell(Part.Head, add(hc, [0, -0.9, 0.5]), 0.45, 0.45, 0.4, BONE);
  const bdir: V3 = g.peck ? norm([0, 0.6, -0.8]) : [0, 1, -0.12];
  m.cap(Part.Head, add(hc, scale(bdir, 0.8)), add(hc, scale(bdir, 2.4)), 0.5, BEAK);
  if (g.open) m.cap(Part.Head, add(hc, add(scale(bdir, 0.9), [0, 0, -0.6])), add(hc, add(scale(bdir, 2.1), [0, 0, -1.1])), 0.4, BEAK); // 開いた嘴
  for (const sd of [-1, 1]) m.feature(add(hc, [sd * 0.95, 0.5, 0.3]), [sd, 0.4, 0], EYE); // 白く濁って光る目
  if (g.perch) {
    // たたんだ翼（羽が抜けて骨がのぞく）と、細い脚。
    for (const sd of [-1, 1]) {
      m.cap(Part.Extra, T([sd * 1.4, 1.0, 0.6]), T([sd * 1.3, -2.4, -0.2]), 0.65, FEA);
      m.ell(Part.Extra, T([sd * 1.7, -0.4, 0.4]), 0.35, 0.4, 0.35, BONE);
      m.cap(Part.LegR, add(c, [sd * 0.6, 0.2, -1.4]), [sd * 0.6, 0.4, 0.4], 0.42, BEAK, true);
      m.cap(Part.LegR, [sd * 0.6, 0.4, 0.4], [sd * 0.6, 1.3, 0.3], 0.38, BEAK, true);
    }
    return m;
  }
  // 翼：肩から外へ。前縁から風切り羽が垂れ、ところどころ抜ける。羽ばたきで先が上下する。すぼめると後ろへ流れる。
  for (const sd of [-1, 1]) {
    const part = sd < 0 ? Part.ArmR : Part.ArmL;
    const sh = T([sd * 1.2, 0.6, 0.6]);
    m.fill(part, add(sh, [-8, -8, -7]), add(sh, [8, 8, 7]), (x, y, z) => {
      const dx = (x - sh[0]) * sd; // 外へ
      if (dx < 0 || dx > g.span) return 0;
      const t = dx / Math.max(1, g.span);
      const lead = -g.sweep * dx; // 前縁の前後（すぼめると後ろへ）
      const lz = sh[2] + g.flap * t * t * 1.0 + g.flap * t * 0.3; // 先ほど大きく上下
      const chord = 2.4 * (1 - t * 0.5);
      const dy = lead - (y - sh[1]); // 前縁から後ろへの距離
      if (dy < 0 || dy > chord || Math.abs(z - lz) > 0.62) return 0;
      if (dy > chord * 0.55 && hsh(Math.floor(dx * 1.4), sd, 0, 161) < 0.28) return 0; // 抜けた風切り羽
      if (Math.abs(dx - 2) < 0.5 && dy < 0.8) return BONE; // 羽の抜けた所にのぞく骨
      return dy > chord * 0.6 ? FEA_D : FEA;
    });
  }
  return m;
}

/** 倒れ：仰向けに転がり、翼を地に投げ出し、足が天を向く。 */
function fallen(r: number): Model {
  const m = new Model(r, MATS, 10, 8);
  m.ell(Part.Body, [0, 0, 1.4], 1.6, 2.5, 1.3, (_x, _y, z) => (z > 1.8 ? FEA_D : FEA));
  m.ell(Part.Body, [0.4, 0.4, 2.5], 0.6, 0.7, 0.3, FLESH);
  for (const sd of [-1, 1]) m.fill(Part.ArmR, [-8, -3, 0], [8, 3, 1.4], (x, y, z) => (Math.sign(x) === sd && Math.abs(x) > 1.2 && Math.abs(x) < 6 && y > -1.6 + Math.abs(x) * 0.1 && y < 1.0 && z < 1.2 && hsh(Math.floor(x), 0, 0, 7) > 0.2 ? (Math.abs(x) > 4 ? FEA_D : FEA) : 0));
  m.ell(Part.Head, [0, 3.0, 1.0], 1.0, 1.1, 0.9, FEA);
  m.cap(Part.Head, [0, 3.8, 0.9], [-0.6, 5.0, 0.7], 0.45, BEAK);
  m.ell(Part.Head, [-1.6, -0.6, 0.8], 0.4, 0.4, 0.4, BONE);
  for (const sd of [-1, 1]) m.cap(Part.LegR, [sd * 0.5, 0.3, 2.4], [sd * 0.6, 0.6, 3.8], 0.4, BEAK, true); // 天を向いた足
  return m;
}

function pitchDown(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
