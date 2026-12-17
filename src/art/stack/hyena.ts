// 飢えの獣（主の系統の一つ目。設計書 §51）を積み重ねで作る。旅の見世物か領主の檻にいた、この土地の誰も知らない異国の獣が、
// 飢えた町で檻を破り、骸を喰って肥えた姿。ハイエナに寄せ、人狼（後ろ足で立つ灰茶の狼）とも屍犬（痩せた犬）とも輪郭で見分ける。
//   肩が高く腰が低い、前へ傾いた体。太い首に大きな頭と厚い顎、丸い耳（片方は千切れている）。腹は骸を喰って重く垂れる。
//   赤茶の毛に黒い縞、背には首から腰まで黒いたてがみが逆立つ。尾は太く、先が黒い。
//   見世物だった印：首に鉄の首輪（引き綱の鎖の千切れた端）、右の後ろ脚に枷と、地に引きずる千切れた鎖。
//   アンデッドの印：白く濁って光る目、脇腹の裂けた皮から肉、むき出しの歯茎。
// 姿：歩き 4・攻撃 3（身を沈める → 跳ぶ → 噛みつく）・構え（頭を下げて骸を食らう）・よろめき 2・鎖 2（腰をよじる → 振り抜く）・倒れ（横倒し）。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];

const FUR = 1, STRIPE = 2, MANE = 3, BELLY = 4, BONE = 5, FLESH = 6, GUM = 7, EYE = 8, SLIT = 9, IRON = 10, CLAW = 11, MUZZLE = 12;
const MATS: Mat[] = [];
MATS[FUR] = { r: rp(0x7a4b2c, 0.22, 0.34) }; // 赤茶の毛
MATS[STRIPE] = { r: rp(0x2c1a12, 0.16, 0.3) }; // 黒い縞
MATS[MANE] = { r: rp(0x22150f, 0.18, 0.3) }; // 逆立つ黒いたてがみ
MATS[BELLY] = { r: rp(0x8e6a48, 0.2, 0.32) }; // 腹と喉の明るい毛
MATS[BONE] = { r: rp(0xb3a88c, 0.28, 0.34) };
MATS[FLESH] = { r: rp(0x6e2a24, 0.18, 0.32) };
MATS[GUM] = { r: rp(0x7a3a34, 0.18, 0.3) };
MATS[EYE] = { r: R(0xe8f2d4, 0xe8f2d4, 0xe8f2d4, 0xe8f2d4), flat: 0xe8f2d4, glow: true };
MATS[SLIT] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[IRON] = { r: rp(0x55504c, 0.3, 0.34) }; // 錆びた鉄の首輪・枷・鎖
MATS[CLAW] = { r: rp(0x2a2320, 0.2, 0.3) };
MATS[MUZZLE] = { r: rp(0x33241c, 0.18, 0.3) }; // 黒ずんだ鼻面

export type HyPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'chain' | 'down';
export const HY_POSES: [HyPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['stagger', 2], ['chain', 2], ['down', 1]];

/** by は体の上下、tilt は腰の高さの差（+ で腰が上がる）、twist は腰の横へのずれ（鎖を振る）、head は頭の中心、snout は鼻面の向き、mouth は顎の開き。 */
interface Rig { by: number; tilt: number; twist: number; feet: [V3, V3, V3, V3]; head: V3; snout: V3; mouth: number; tail: number }

const FX = 2.8, FY = 8.6, HX = 2.6, HY = -9.4;
function rigOf(pose: HyPose, f: number): Rig {
  const st = (o: [number, number, number, number], up: [number, number, number, number] = [0, 0, 0, 0], sx = 0): [V3, V3, V3, V3] => [
    [-FX, FY + o[0], 1 + up[0]], [FX, FY + o[1], 1 + up[1]], [-HX + sx, HY + o[2], 1 + up[2]], [HX + sx, HY + o[3], 1 + up[3]],
  ];
  const head: V3 = [0, 15.6, 15.4], snout: V3 = [0, 0.86, -0.5];
  switch (pose) {
    case 'walk': {
      const k = (i: number) => (f + [0, 2, 1, 3][i]) % 4, sw = (i: number) => [-3, 0, 3, 0][k(i)], up = (i: number) => (k(i) === 1 ? 1.6 : 0);
      return { by: f % 2 ? -0.4 : 0, tilt: 0, twist: 0, feet: st([sw(0), sw(1), sw(2), sw(3)], [up(0), up(1), up(2), up(3)]), head: add(head, [0, 0, f % 2 ? -0.4 : 0]), snout, mouth: 0, tail: f % 2 ? 1 : -1 };
    }
    case 'attack':
      // 身を沈める：前を低く、後ろ脚を引き寄せて溜める。跳ぶ：前脚を前へ、後ろ脚を後ろへ伸ばし、顎を開く。噛む：頭を下げて顎を開く。
      if (f === 0) return { by: -3.2, tilt: 1.6, twist: 0, feet: st([2, 2, 3, 3]), head: [0, 15.8, 10.4], snout: [0, 0.95, -0.3], mouth: 0, tail: -1 };
      if (f === 1) return { by: 3.2, tilt: -1.4, twist: 0, feet: st([6, 6, -6, -5], [5, 4.4, 3, 3.4]), head: [0, 19.6, 18.4], snout: [0, 0.96, -0.28], mouth: 1, tail: 0 };
      return { by: -1.6, tilt: 1.2, twist: 0, feet: st([2.6, 1.4, 0.6, -0.6]), head: [0, 16.4, 9.2], snout: [0, 0.6, -0.8], mouth: 1, tail: 0 };
    case 'guard': // 頭を地に下げ、骸を食らう
      return { by: -1.2, tilt: 1.4, twist: 0, feet: st([1.2, 0.4, 0, 0]), head: [0, 16.6, 7.4], snout: [0, 0.42, -0.9], mouth: 0.6, tail: 0 };
    case 'stagger':
      return { by: -0.8, tilt: -0.6, twist: 0, feet: st([-1, 0.8, 1, -0.8]), head: [0, 13.8, 18.6 + f * 0.8], snout: [0, 0.7, 0.7], mouth: 1, tail: 0 };
    case 'chain': // 腰をよじって、枷の鎖を横へ振る（0 は溜め、1 は振り抜いた所）
      return { by: -0.6, tilt: 0.4, twist: f === 0 ? -3.4 : 4.2, feet: st([0, 0, 0, 0], [0, 0, f === 0 ? 0 : 1.6, f === 0 ? 1.6 : 0], f === 0 ? -1.6 : 2), head: [f === 0 ? 1.4 : -1.6, 15.2, 14.2], snout: [f === 0 ? 0.3 : -0.3, 0.86, -0.4], mouth: 1, tail: f === 0 ? 1 : -1 };
    default:
      return { by: 0, tilt: 0, twist: 0, feet: st([0, 0, 0, 0]), head, snout, mouth: 0, tail: 0 };
  }
}

const cache = new Map<string, Model>();
/** fed は食べた骸の数（腹が重く垂れる）。 */
export function hyena(pose: HyPose, f: number, fed = 0, r = 1): Model {
  const key = `${pose}:${f}:${fed}:${r}`;
  let m = cache.get(key);
  if (!m) {
    if (pose === 'down') {
      const lie: Rig = { by: 0, tilt: 0, twist: 0, feet: [[-FX - 1, FY + 3, 2], [FX, FY + 1.6, 2.6], [-HX - 1, HY - 3, 2], [HX, HY - 1.6, 2.6]], head: [0, 17.4, 12.4], snout: [0, 0.96, -0.28], mouth: 1, tail: 0 };
      m = onSide(build(lie, fed, r), 14);
    } else m = build(rigOf(pose, f), fed, r);
    cache.set(key, m);
  }
  return m;
}

function build(g: Rig, fed: number, r: number): Model {
  const m = new Model(r, MATS, 26, 30);
  const by = g.by;
  // 胴の上の線：肩（y 6 あたり）が高く、腰へ下がる。下の線：胸は深く、腹は骸で重く垂れ、腰で上がる。
  const topAt = (y: number) => 18.4 - Math.max(0, 5 - y) * 0.36 + Math.max(0, 1 - ((y - 5) / 4) ** 2) * 1.2 + (y < 0 ? g.tilt * (-y / 12) : 0) + by;
  const gut = 1 + Math.min(4, fed) * 0.14;
  const botAt = (y: number) => (y > 5 ? 9.6 + (y - 5) * 0.2 : y > -6 ? 9.6 - Math.sin(((y + 6) / 11) * Math.PI) * 2.2 * gut : 10.4 + (-6 - y) * 0.2) + by + (y < 0 ? g.tilt * (-y / 12) : 0);
  const half = (y: number) => (y > 4 ? 4.4 : y > -6 ? 3.8 + (gut - 1) * 2 : 3.4);
  const sx = (y: number) => (y < 0 ? g.twist * (-y / 12) : 0); // 腰を横へよじる
  m.fill(Part.Body, [-9, -13, 4 + by - 3], [9, 12, 22 + by], (x, y, z) => {
    if (y > 11 || y < -12.4) return 0;
    const t = topAt(y), b = botAt(y), xx = x - sx(y);
    if (z > t || z < b) return 0;
    const ez = ((z - (t + b) / 2) / ((t - b) / 2)) ** 2, ey = y > 9 ? ((y - 9) / 2) ** 2 : y < -10.6 ? ((y + 10.6) / 1.8) ** 2 : 0;
    if ((xx / half(y)) ** 2 + ez + ey > 1.08) return 0;
    if (z < b + (t - b) * 0.3 && Math.abs(xx) < half(y) * 0.7) return BELLY; // 腹は明るい
    // 黒い縞：脇腹に縦の帯が並び、腰の方ほど濃い。
    if (Math.abs(xx) > half(y) * 0.45 && Math.sin(y * 1.05 + z * 0.3) > (y < 0 ? 0.45 : 0.7)) return STRIPE;
    return FUR;
  });
  // 背のたてがみ：首の付け根から腰まで、黒い毛が逆立つ（肩で高い）。
  for (let y = -8; y <= 9; y += 0.8) {
    const t = topAt(y), h = 1 + Math.max(0, 1 - ((y - 5) / 6) ** 2) * 1.6 + hsh(y, 3, 1, 71) * 0.5;
    m.cap(Part.Body, [sx(y), y, t - 0.6], [sx(y), y - 0.4, t + h], 0.55, MANE);
  }
  // 脇腹の裂けた皮から肉、むき出しの肋。
  m.ell(Part.Body, [-half(-2) + 0.3 + sx(-2), -2, (topAt(-2) + botAt(-2)) / 2 + 0.6], 0.8, 2.0, 1.4, FLESH);
  for (const y of [-2.8, -1.6, -0.4]) m.cap(Part.Body, [-half(y) + 0.2 + sx(y), y, (topAt(y) + botAt(y)) / 2 + 1.8], [-half(y) + 0.3 + sx(y), y, (topAt(y) + botAt(y)) / 2 - 0.6], 0.3, BONE);
  // 尾：腰から下がる太い尾、先は黒い。
  const tb: V3 = [sx(-11), -11.6, topAt(-11) - 1.2];
  const tt: V3 = add(tb, [g.tail * 1.4, -3.6, -4.6]);
  m.cap(Part.Extra, tb, tt, 1.0, (_x, _y, _z, t) => (t > 0.65 ? MANE : FUR));
  // 脚。前脚は長くまっすぐ、後ろ脚は短く、飛節で後ろへ折れる。足先に黒い爪。
  const tops: V3[] = [[-FX, FY - 0.4, botAt(FY) + 2.4], [FX, FY - 0.4, botAt(FY) + 2.4], [-HX + sx(HY), HY + 0.6, botAt(HY) + 2.6], [HX + sx(HY), HY + 0.6, botAt(HY) + 2.6]];
  g.feet.forEach((foot, i) => {
    const part = [Part.LegR, Part.LegL, Part.ItemR, Part.ItemL][i];
    const top = tops[i];
    if (i < 2) {
      const knee = add(lerp3(top, foot, 0.5), [0, 0.4, 0]);
      m.cap(part, top, knee, 1.5, FUR);
      m.cap(part, knee, foot, 1.05, (_x, _y, z) => (Math.sin(z * 1.6) > 0.6 ? STRIPE : FUR));
    } else {
      const hock: V3 = [lerp3(top, foot, 0.5)[0], Math.min(top[1], foot[1]) - 2.0, (top[2] + foot[2]) * 0.42];
      m.cap(part, top, hock, 1.8, (_x, y, z) => (Math.sin(z * 1.4 + y) > 0.55 ? STRIPE : FUR));
      m.cap(part, hock, foot, 0.95, FUR);
    }
    m.box(part, foot[0] - 1.1, foot[1] - 0.8, foot[2] - 1, foot[0] + 1.1, foot[1] + 1.4, foot[2] + 0.3, FUR);
    for (const k of [-0.6, 0, 0.6]) m.cap(part, [foot[0] + k, foot[1] + 1.2, foot[2] - 0.6], [foot[0] + k, foot[1] + 1.9, foot[2] - 0.9], 0.3, CLAW);
    // 右の後ろ脚の枷と、千切れて地に引きずる鎖（振ると横へ払う）。
    if (i === 2) {
      const ank: V3 = add(foot, [0, 0.2, 1.6]);
      m.disk(part, ank, [0, 0, 1], 1.5, 1.2, (_x, _y, _z, rr) => (rr > 0.45 ? IRON : 0));
      const swing = g.twist > 2 ? -1 : g.twist < -2 ? 1 : 0; // 振り抜いた向きと逆へ鎖が流れる
      let p: V3 = add(ank, [-0.8, -0.6, -0.6]);
      for (let n = 0; n < 6; n++) {
        const q: V3 = add(p, swing ? [swing * -2.2, -0.6, n < 2 ? -0.2 : 0] : [-0.5, -1.7, n < 2 ? -0.4 : 0]);
        q[2] = Math.max(0.5, q[2]);
        m.cap(Part.Extra, p, q, 0.42, IRON, true);
        p = q;
      }
    }
  });
  // 首：太く、肩から前上へ。喉は明るい。鉄の首輪と、千切れた引き綱の端。
  const sh: V3 = [0, 8.4, topAt(8) - 2.4], hc: V3 = add(g.head, [0, 0, by]);
  m.cap(Part.Head, sh, add(hc, [0, -1.6, -0.6]), 2.9, (_x, _y, z, t) => (z < sh[2] + (hc[2] - sh[2]) * t - 1.4 ? BELLY : FUR));
  const col = lerp3(sh, hc, 0.62);
  m.disk(Part.Head, col, [0, hc[1] - sh[1], hc[2] - sh[2]], 3.2, 1.0, (_x, _y, _z, rr) => (rr > 0.78 ? IRON : 0));
  let lp: V3 = add(col, [0, 0, -3.1]);
  for (let n = 0; n < 2; n++) { const q = add(lp, [0.3, 0.4, -1.4]); m.cap(Part.Head, lp, q, 0.4, IRON, true); lp = q; }
  // 頭：幅のある額と、短く太い鼻面。厚い下顎。丸い耳（片方は千切れて欠けている）。白く濁って光る目。
  const sd = norm(g.snout);
  m.ell(Part.Head, hc, 2.9, 3.2, 2.7, FUR);
  const tip = add(hc, scale(sd, 5.6));
  m.cap(Part.Head, add(hc, scale(sd, 1.6)), tip, 1.7, (_x, _y, z, t) => (t > 0.25 && z < hc[2] + (tip[2] - hc[2]) * t - 0.7 ? GUM : t > 0.55 ? MUZZLE : FUR));
  const down: V3 = norm(cross(sd, [1, 0, 0])).map((v) => -v) as V3;
  const open = g.mouth * 1.8;
  m.cap(Part.Head, add(add(hc, scale(sd, 1.4)), scale(down, 1.8)), add(add(tip, scale(sd, -0.6)), scale(down, 1.8 + open)), 1.25, BELLY); // 厚い下顎
  for (const k of [-0.8, 0.8]) {
    m.cap(Part.Head, add(add(tip, scale(sd, -0.6)), [k, 0, 0]), add(add(tip, scale(sd, -0.6)), add([k, 0, 0], scale(down, 1.6))), 0.45, BONE, true); // 上の牙
    m.cap(Part.Head, add(add(tip, scale(sd, -1.0)), add([k * 0.9, 0, 0], scale(down, 2.0 + open))), add(add(tip, scale(sd, -1.0)), add([k * 0.9, 0, 0], scale(down, 0.9 + open))), 0.4, BONE, true); // 下の牙
  }
  m.feature(add(tip, scale(sd, 0.4)), sd, SLIT); // 鼻先
  m.feature(add(hc, [-1.9, 1.9, 0.9]), [-0.6, 0.8, 0], EYE);
  m.feature(add(hc, [1.9, 1.9, 0.9]), [0.6, 0.8, 0], EYE);
  m.ell(Part.Head, add(hc, [-2.0, -0.6, 2.6]), 1.1, 0.6, 1.4, MANE); // 丸い耳
  m.ell(Part.Head, add(hc, [2.1, -0.6, 2.0]), 0.8, 0.5, 0.7, FLESH); // 千切れた耳の根
  // 毛のむら（同じ色が平たく塗られて見えないように）。
  for (let i = 0; i < m.mat.length; i++) {
    if (m.mat[i] !== FUR) continue;
    const x = (i % m.w) / m.r, y = (Math.floor(i / m.w) % m.d) / m.r, z = Math.floor(i / (m.w * m.d)) / m.r;
    if (hsh(x * 0.7, y * 0.7, z * 0.7, 72) < 0.12) m.mat[i] = STRIPE;
  }
  return m;
}

/** 横倒し：右の脇腹（-x）を上へ、左を地に。zc は胴の中ほどの高さ。 */
function onSide(src: Model, zc0: number): Model {
  const out = new Model(src.r, src.mats, src.w / 2 / src.r, 18);
  let xmax = -1;
  for (let k = 0; k < src.h; k++) for (let j = 0; j < src.d; j++) for (let i = 0; i < src.w; i++) if (src.mat[src.idx(i, j, k)]) xmax = Math.max(xmax, i);
  const zc = Math.round(zc0 * src.r);
  for (let k = 0; k < src.h; k++)
    for (let j = 0; j < src.d; j++)
      for (let i = 0; i < src.w; i++) {
        const at = src.idx(i, j, k);
        if (!src.mat[at]) continue;
        const ni = out.w / 2 + (k - zc), nk = xmax - i;
        if (ni < 0 || ni >= out.w || nk < 0 || nk >= out.h) continue;
        const to = out.idx(ni, j, nk);
        out.mat[to] = src.mat[at]; out.thin[to] = src.thin[at]; out.part[to] = src.part[at];
      }
  return out;
}

function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
