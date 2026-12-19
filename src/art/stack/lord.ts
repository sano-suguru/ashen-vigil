// 祭壇の主を積み重ねで作り込む。見本は今のドット絵（src/art/lord.ts）。背丈 42（角の先まで）。
//   角の生えた小さめの兜が、張り出した棘つきの肩当ての間に沈む。胸は厚く、腰でくびれ、腰当てと破れた赤い垂れ布が広がり、
//   太い脚と広い鉄靴で立つ。背には地へ届く破れた暗い赤の外套。大剣は切っ先を地に引きずる。
//   暗い黒鉄の体に、明るいのは燠のような目と、刃の縁だけ。
// 姿：歩き 4・攻撃 4（振りかぶる → 横に大きく薙ぐ＋軌跡 → 振り下ろす。3 は振りかぶる前の構え：腰を落として大剣を右肩へ担ぐ）・構え（大剣を立てる）・よろめき 2・倒れ。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';
import { laid } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const PL = 1, PL_D = 2, RAG = 3, CAPE = 4, HORN = 5, EMBER = 6, SLIT = 7, BLADE = 8, BLADE_D = 9, GRIP = 10, RUST = 11, BAND = 12;
const MATS: Mat[] = [];
MATS[PL] = { r: rp(0x3c3a41, 0.26, 0.34) }; // 黒鉄の鎧
MATS[PL_D] = { r: rp(0x2e2c32, 0.2, 0.32) }; // 陰の板（脚）
MATS[BAND] = { r: R(rp(0x3c3a41)[3], rp(0x3c3a41)[3], 0x141317, 0x0e0d10) }; // 板の継ぎ目（深い陰）
MATS[RAG] = { r: rp(0x4c1f1b, 0.15, 0.3) }; // 褪せた赤の布
MATS[CAPE] = { r: rp(0x2a1715, 0.12, 0.3) }; // ほとんど黒い赤の外套
MATS[HORN] = { r: rp(0x6a5d4a, 0.3, 0.3) };
MATS[EMBER] = { r: R(0xf08a40, 0xf08a40, 0xf08a40, 0xf08a40), flat: 0xf08a40, glow: true };
MATS[SLIT] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[BLADE] = { r: R(0xa8a49a, 0xa8a49a, 0x6c6962, 0x46443f) }; // 刃の明るい縁と面
MATS[BLADE_D] = { r: R(0x6c6962, 0x6c6962, 0x46443f, 0x302e2a) };
MATS[GRIP] = { r: R(0x3e2e22, 0x2e2219, 0x201810, 0x140f0a) };
MATS[RUST] = { r: rp(0x6a3f2a, 0.18, 0.3) };

export type LdPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export const LD_POSES: [LdPose, number][] = [['walk', 4], ['attack', 4], ['guard', 1], ['stagger', 2], ['down', 1]];

interface Rig { dy: number; lean: number; stride: [number, number]; lift: [number, number]; handR: V3; handL: V3; blade: V3 }

function rigOf(pose: LdPose, f: number): Rig {
  const r: Rig = { dy: 0, lean: 0, stride: [0, 0], lift: [0, 0], handR: [-10.2, 1.6, 16], handL: [9.8, 0.8, 16], blade: [-0.32, 0.55, -0.77] };
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 3, -s * 3]; r.lift = [f === 3 ? 1.6 : 0, f === 1 ? 1.6 : 0]; r.dy = f % 2 ? -0.8 : 0;
      r.handR = add(r.handR, [0, -s * 0.8, 0]); r.handL = add(r.handL, [0, s * 1.4, 0]);
      break;
    }
    case 'attack':
      if (f === 0) { r.dy = -0.8; r.lean = -0.08; r.stride = [1, -1.5]; r.handR = [-6.8, -1.2, 37]; r.handL = [-5.2, -0.4, 36]; r.blade = [-0.22, -0.55, 0.8]; }
      if (f === 1) { r.dy = 2; r.lean = 0.12; r.stride = [3.5, -3]; r.handR = [-0.8, 7.2, 20]; r.handL = [1.0, 6.8, 20.4]; r.blade = [0.95, 0.3, -0.06]; }
      if (f === 2) { r.dy = 2; r.lean = 0.14; r.stride = [3.5, -3]; r.handR = [-1.6, 7.6, 15]; r.handL = [0.2, 7.2, 15.4]; r.blade = [0.12, 0.42, -0.9]; }
      // 振りかぶる前の構え：足を前後に開いて腰を落とし、大剣を右肩へ担いで切っ先を後ろへ向ける（ここから頭上へ振り上げる）。
      if (f === 3) { r.dy = 1.6; r.lean = 0.04; r.stride = [2.6, -3]; r.handR = [-7.8, -1.4, 27]; r.handL = [-4.6, -0.2, 26]; r.blade = [-0.3, -0.86, 0.42]; }
      break;
    case 'guard': r.dy = 1; r.stride = [1.8, -1.8]; r.handR = [-1.2, 5.6, 24]; r.handL = [0.4, 5.4, 24.4]; r.blade = [0, 0.12, 1]; break;
    case 'stagger': r.dy = 1 + f; r.lean = -0.14 - f * 0.06; r.stride = [-1.5, 1.5]; r.handR = [-14, 0.4, 23]; r.handL = [13, 0.6, 23]; r.blade = [-0.55, 0.25, -0.8]; break;
    default: break;
  }
  return r;
}

/** 攻撃 2 フレーム目の軌跡：体の前を、腰の高さで大きく横に薙ぐ（ドット絵の大きな弧）。 */
export function ldTrail(pose: LdPose, f: number): { p: V3; w: number }[] | null {
  if (pose !== 'attack' || f !== 1) return null;
  const c: V3 = [0, 1.5, 18.5], out: { p: V3; w: number }[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, a = -0.35 + t * 3.85, th = 0.8 + 3.2 * Math.sin(t * Math.PI), rr = 19.5 - th / 2;
    out.push({ p: add(c, [-Math.cos(a) * rr, Math.sin(a) * rr * 0.85, -t * 2.5]), w: th });
  }
  return out;
}

const cache = new Map<string, Model>();
export function lord(pose: LdPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    // 倒れ：ドット絵と同じく歩き 2 フレーム目の姿（大剣を下げた姿）を仰向けに寝かせる。
    m = pose === 'down' ? laid(build({ ...rigOf('walk', 1), blade: [0, 0.1, -1], handR: [-9.5, 1.2, 16] }, r, 0), 16) : build(rigOf(pose, f), r, f);
    cache.set(key, m);
  }
  return m;
}

function build(g: Rig, r: number, f: number): Model {
  const m = new Model(r, MATS, 22, 48);
  const dy = -g.dy; // + で上がる
  const hip = 16 + dy, waist = hip + 4, ys = 31 + dy, sho = ys - 3;
  const pivot: V3 = [0, 0, hip];
  const T = (p: V3): V3 => rot(p, pivot, g.lean);
  const Ti = (x: number, y: number, z: number): V3 => rot([x, y, z], pivot, -g.lean);

  // 脚：太い脛当て・前へ張る膝当て・前へ長い広い鉄靴。
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const top: V3 = [side * 2.4, 0, hip], foot: V3 = [side * 2.8, g.stride[i], 1.4 + g.lift[i]];
    const knee = add(lerp3(top, foot, 0.5), [0, 0.8 + g.lift[i], 0]);
    m.cap(part, top, knee, 2.0, PL_D);
    m.cap(part, knee, foot, 1.8, PL_D);
    m.ell(part, add(knee, [0, 0.7, 0]), 2.2, 1.6, 1.4, PL);
    m.box(part, foot[0] - 2.1, foot[1] - 1.6, foot[2] - 1.4, foot[0] + 2.1, foot[1] + 3.6, foot[2] + 0.8, (_x, y, z) => (z > foot[2] + 0.2 && y > foot[1] + 2 ? 0 : PL_D));
  }
  // 外套：肩の後ろから地面へ広がり、裾は裂ける。両脇は体に沿って前へ少し回る。歩くと揺れる。
  m.fill(Part.Extra, [-14, -9, 0], [14, 2, sho + 3], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > sho + 1.6 || z < 0.5) return 0;
    const t = Math.min(1, (sho + 1.6 - lz) / (sho + 1.6)); // 0 肩 … 1 地面
    const hw = 8 + t * 4.5;
    if (Math.abs(lx) > hw) return 0;
    if (z < 6 && hsh(lx, 0, 0, 51 + f) < (6 - z) / 6) return 0;
    const back = -3.6 - t * 2.2 - Math.sin(lx * 1.1) * 0.35 - (f % 2) * t * 0.6;
    const wrap = Math.max(0, Math.abs(lx) - (hw - 2)) * 1.1;
    if (ly > back + 1.0 + wrap || ly < back - 0.4) return 0;
    return (((lx + 20) / 1.4) | 0) % 3 === 0 ? BAND : CAPE;
  });
  // 腰当て：腰から腿へ広がる二段の板（段の継ぎ目は深い陰）。
  m.fill(Part.Body, [-10, -6, hip - 4], [10, 6, waist + 1], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > waist - 0.2 || lz < hip - 2.6) return 0;
    const e = Math.max(0, (waist - lz) * 0.42);
    const hw = 6 + e, hd = 3.4 + e * 0.5;
    if ((lx / hw) ** 2 + (ly / hd) ** 2 > 1) return 0;
    if (Math.abs(lz - (hip + 0.9)) < 0.45 || lz < hip - 2.1) return BAND;
    return PL;
  });
  // 垂れ布：腰の前から膝下へ、裂けた赤（縦の襞は暗い）。歩くと揺れる。
  m.fill(Part.Extra, [-4, 2, hip - 11], [4, 9, waist + 1], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > waist - 0.4 || lz < hip - 9.5) return 0;
    const below = Math.max(0, hip - lz);
    const front = (lz > hip ? 3.6 : 3.9 + below * 0.15) + Math.max(0, g.stride[0], g.stride[1]) * below * 0.12;
    const sway = (g.stride[0] - g.stride[1]) * 0.05 * below;
    if (Math.abs(lx - sway) > 3 || ly < front - 0.2 || ly > front + 0.9) return 0;
    if (lz < hip - 6 && hsh(lx, 0, lz, 61) < (hip - 6 - lz) * 0.25) return 0;
    return Math.abs(lx - sway) < 0.6 && lz < hip ? CAPE : RAG;
  });
  // 胴：厚い胸から腰へ絞る。胸の稜線は明るく、胸当ての下端と帯は深い陰、帯の留め金は錆。
  m.fill(Part.Body, [-9, -6, waist - 1], [9, 6, ys + 1], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > ys + 0.5 || lz < waist - 0.5) return 0;
    const k = ys - lz; // 0 胸の上 … 11 腰
    const hw = k <= 4.5 ? 7 : k <= 7.5 ? 6.2 : 5.2, hd = k <= 4.5 ? 3.6 : k <= 7.5 ? 3.2 : 2.7;
    if ((lx / hw) ** 4 + (ly / hd) ** 4 > 1) return 0;
    if (Math.abs(k - 8.3) < 0.45 || lz < waist + 0.6) return BAND;
    return PL;
  });
  m.ell(Part.Body, T([0, 3.0, ys - 4]), 0.7, 0.8, 3.4, PL); // 胸の稜線
  m.box(Part.Body, -1, 2.4, waist - 0.2, 1, 3.1, waist + 0.8, RUST); // 帯の留め金
  // 兜と角：小さめの兜が肩の間に沈む。目の切れ込みに燠の両目。角は外へ張り、上で内へ反る。
  const hc = T([0, 0.2, ys + 4.6]);
  m.box(Part.Head, hc[0] - 2.4, hc[1] - 2.2, ys - 0.2, hc[0] + 2.4, hc[1] + 2.4, ys + 1.6, PL); // 喉当て
  m.fill(Part.Head, add(hc, [-4, -4, -4]), add(hc, [4, 4, 4]), (x, y, z) => {
    const dx = x - hc[0], dy2 = y - hc[1], dz = z - hc[2];
    const top = dz > 1.8 ? 1 - ((dz - 1.8) / 1.9) ** 2 : 1;
    if (dz < -3.4 || dz > 3.7 || top <= 0) return 0;
    if ((dx / (3.0 * Math.sqrt(top))) ** 4 + (dy2 / (3.0 * Math.sqrt(top))) ** 4 > 1) return 0;
    if (dy2 > 2.1 && Math.abs(dz - 0.2) < 0.45) return SLIT; // 目の切れ込み
    if (dy2 > 2.1 && Math.abs(dx + 0.2) < 0.45 && dz > 0.6) return PL; // 鼻筋
    return PL;
  });
  const nrm = rot([0, 1, 0], [0, 0, 0], g.lean);
  m.feature(add(hc, [-1.3, 3.0, 0.25]), nrm, EMBER);
  m.feature(add(hc, [1.1, 3.0, 0.25]), nrm, EMBER);
  for (const sd of [-1, 1]) {
    const pts: V3[] = [[sd * 2.7, 0, 1.4], [sd * 4.0, -0.2, 2.6], [sd * 4.8, -0.4, 4.4], [sd * 4.8, -0.4, 6.0], [sd * 4.1, -0.2, 7.4], [sd * 3.2, 0, 8.2]];
    for (let i = 0; i + 1 < pts.length; i++) m.cap(Part.Head, add(hc, pts[i]), add(hc, pts[i + 1]), 0.95 - i * 0.12, HORN);
  }
  // 腕・籠手と、張り出した肩当て（継ぎ目が二本、上に棘）。
  for (const [i, sd] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.ArmR : Part.ArmL;
    const sh = T([sd * 8.4, 0, sho]), hand = i === 0 ? g.handR : g.handL;
    const elbow = add(lerp3(sh, hand, 0.5), [sd * 0.8, -0.8, 0]);
    m.cap(part, sh, elbow, 1.6, i === 0 ? PL : PL_D);
    m.cap(part, elbow, hand, 1.5, i === 0 ? PL : PL_D);
    m.box(part, hand[0] - 1.5, hand[1] - 1.5, hand[2] - 1.5, hand[0] + 1.5, hand[1] + 1.5, hand[2] + 1.5, PL); // 籠手
    const pc = T([sd * 8.6, 0, sho + 1.4]);
    m.ell(part, pc, 4.2, 3.6, 3.2, (_x, _y, z) => (Math.abs(z - (pc[2] - 0.4)) < 0.4 || Math.abs(z - (pc[2] - 2.0)) < 0.4 ? BAND : PL));
    m.cap(part, add(pc, [sd * 0.8, 0, 2.6]), add(pc, [sd * 1.2, -0.2, 5.0]), 0.75, PL); // 棘
  }
  // 大剣：長い刃（幅 3・刃こぼれ・錆の点）・広い鍔・暗い握り・柄頭。刃の面は柄と水平な向きに寝かせる。
  const bd = norm(g.blade), hd = g.handR;
  let wd = cross(bd, [0, 0, 1]);
  if (Math.hypot(...wd) < 0.3) wd = [1, 0, 0];
  wd = norm(wd);
  const nd = norm(cross(bd, wd));
  m.cap(Part.ItemR, add(hd, scale(bd, -3.6)), add(hd, scale(bd, 0.4)), 0.7, GRIP);
  m.ell(Part.ItemR, add(hd, scale(bd, -4.2)), 0.9, 0.9, 0.9, PL);
  m.cap(Part.ItemR, add(hd, add(scale(bd, 1.2), scale(wd, -3.2))), add(hd, add(scale(bd, 1.2), scale(wd, 3.2))), 0.75, PL); // 鍔
  const b0 = add(hd, scale(bd, 1.8));
  m.fill(Part.ItemR, add(b0, [-21, -21, -21]), add(b0, [21, 21, 21]), (x, y, z) => {
    const d = sub([x, y, z], b0), u = dot(d, bd), w = dot(d, wd), a = dot(d, nd);
    if (u < 0 || u > 17.5 || Math.abs(a) > 0.62) return 0;
    const hw = u > 15.5 ? 1.5 * (17.5 - u) / 2 : 1.5;
    if (Math.abs(w) > Math.max(0.5, hw)) return 0;
    if (w > 0.6 && hsh(u, 3, 0, 77) < 0.18) return 0; // 刃こぼれ
    if (Math.abs(w) < 0.6 && hsh(u, 1, 0, 78) < 0.15) return RUST;
    return w < -0.4 ? BLADE : BLADE_D;
  });
  return m;
}

function rot(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
