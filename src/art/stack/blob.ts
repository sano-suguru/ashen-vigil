// 疫病の塊（主の系統の二つ目。設計書 §51）を積み重ねで作る。疫病で落ちた町で、移るのを恐れて運び積まれた亡骸が、溶け合って一つになった塊。
//   布に包んで縄で縛った亡骸（疫病の町の穢れの元の前の山と同じ包み）が十数体、腐った肉でつながって丸く盛り上がる。
//   包みの間から、灰緑に腐った腕が垂れ、頭が突き出し、白く濁った目が光る。下の縁からは黒い水がにじむ。
//   腹の低い所から一本の長い腕が伸びて、近い者を掴む。
// 姿：歩き 4（塊がうねって這い寄る）・攻撃 3（膨らむ → 腹の腕を伸ばす → 伸び上がる）・構え・よろめき 2（0 はのしかかって崩れた姿）・倒れ（崩れた包みの山）と、二つの技の予兆。
//   掴む 2（grab）：膨らみながら腹の腕を胸元へ引き寄せる → 膨らみきって後ろへ反り、腕を高く振りかぶる。
//   のしかかる 3（slam）：低く押し潰れて溜める → 高く伸び上がり、垂れた腕も上へ掲げる → 上が前へ傾いて、落ちる先へ覆いかぶさる。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];

const CLOTH = 1, FOLD = 2, STAIN = 3, ROPE = 4, ROT1 = 5, ROT2 = 6, ROT3 = 7, SKIN = 8, SKULL = 9, HOLE = 10, EYE = 11, BLACK = 12, NAIL = 13;
const MATS: Mat[] = [];
MATS[CLOTH] = { r: rp(0x8a8270, 0.22, 0.38) }; // 包んだ灰色の布（間の肉より明るくして、一体ずつの包みを浮かせる）
MATS[FOLD] = { r: rp(0x6e6758, 0.18, 0.38) };
MATS[STAIN] = { r: rp(0x2a2419, 0.12, 0.3) }; // 布に染みた黒い汁
MATS[ROPE] = { r: rp(0x3a2e20, 0.16, 0.3) }; // 縛った縄（明るい布の上で、暗い縛り目にして包みと読ませる）
MATS[ROT1] = { r: rp(0x2e3228, 0.14, 0.34) }; // 包みの間の、溶けた暗い灰緑の肉
MATS[ROT2] = { r: rp(0x34262e, 0.14, 0.34) }; // 紫に腐った肉
MATS[ROT3] = { r: rp(0x3e3026, 0.14, 0.34) };
MATS[SKIN] = { r: rp(0x7c8068, 0.24, 0.34) }; // 垂れた腕の、灰緑の死んだ皮
MATS[SKULL] = { r: rp(0xb8ae94, 0.3, 0.34) };
MATS[HOLE] = { r: R(0x140f0c, 0x140f0c, 0x140f0c, 0x140f0c), flat: 0x140f0c };
MATS[EYE] = { r: R(0xe8f2d4, 0xe8f2d4, 0xe8f2d4, 0xe8f2d4), flat: 0xe8f2d4, glow: true };
MATS[BLACK] = { r: rp(0x141418, 0.3, 0.2) }; // にじむ黒い水（照りを強く）
MATS[NAIL] = { r: rp(0x2a2420, 0.2, 0.3) };

export type BlPose = 'walk' | 'attack' | 'grab' | 'slam' | 'guard' | 'stagger' | 'down';
export const BLOB_POSES: [BlPose, number][] = [['walk', 4], ['attack', 3], ['grab', 2], ['slam', 3], ['guard', 1], ['stagger', 2], ['down', 1]];

/**
 * sx・sy・sz は塊の広がりの倍率（膨らむ・伸び上がる・崩れる）、lean は前への傾き、arm は腹の腕の伸び（0..1。負は胸元へ引き寄せて振りかぶる）、
 * wob は這う時のうねり、raise は包みの間から垂れた腕を上へ掲げる度合い（0..1）。
 */
interface Rig { sx: number; sy: number; sz: number; lean: number; arm: number; wob: number; raise?: number }

function rigOf(pose: BlPose, f: number): Rig {
  switch (pose) {
    case 'walk': return { sx: 1, sy: 1, sz: 1, lean: 0.4, arm: 0.1, wob: f };
    case 'attack':
      if (f === 0) return { sx: 1.16, sy: 1.12, sz: 1.12, lean: 0.2, arm: 0.05, wob: 0 }; // 膨らむ（腕を伸ばす予兆）
      if (f === 1) return { sx: 1.02, sy: 1.04, sz: 0.96, lean: 1.2, arm: 1, wob: 1 }; // 腹の腕を伸ばす
      return { sx: 0.86, sy: 0.88, sz: 1.3, lean: -0.6, arm: 0.2, wob: 2 }; // 伸び上がる（のしかかる予兆）
    case 'grab':
      if (f === 0) return { sx: 1.1, sy: 1.07, sz: 1.06, lean: 0.15, arm: -0.5, wob: 0 }; // 膨らみはじめ、腹の腕を胸元へ引き寄せる
      return { sx: 1.22, sy: 1.16, sz: 1.14, lean: -0.6, arm: -1, wob: 0 }; // 膨らみきって後ろへ反り、腕を高く振りかぶる
    case 'slam':
      if (f === 0) return { sx: 1.2, sy: 1.18, sz: 0.76, lean: 0.25, arm: 0, wob: 1, raise: 0 }; // 低く押し潰れて溜める
      if (f === 1) return { sx: 0.86, sy: 0.88, sz: 1.34, lean: -0.55, arm: 0.1, wob: 2, raise: 0.7 }; // 高く伸び上がる
      return { sx: 0.9, sy: 0.96, sz: 1.42, lean: 3.2, arm: 0.1, wob: 2, raise: 1 }; // 上が前へ傾いて覆いかぶさる
    case 'stagger':
      if (f === 0) return { sx: 1.28, sy: 1.26, sz: 0.62, lean: 0.6, arm: 0.3, wob: 3 }; // のしかかって崩れ、広がる
      return { sx: 1.05, sy: 1, sz: 0.92, lean: -0.8, arm: 0.1, wob: 1 };
    default: return { sx: 1, sy: 1, sz: 1, lean: 0, arm: 0.1, wob: 0 };
  }
}

const cache = new Map<string, Model>();
export function blob(pose: BlPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    m = pose === 'down' ? build({ sx: 1.4, sy: 1.35, sz: 0.45, lean: 0, arm: 0, wob: 3 }, r, true) : build(rigOf(pose, f), r, false);
    cache.set(key, m);
  }
  return m;
}

/** 塊の表面に積まれた包み（向きと位置は決まった並び。毎回同じ塊になる）：表面の緯度・経度・向き・長さ。 */
const BODIES = Array.from({ length: 11 }, (_, i) => ({
  lat: 0.12 + (i % 4) * 0.3 + hsh(i, 1, 2, 81) * 0.16,
  lon: i * 2.39996 + hsh(i, 3, 4, 82) * 0.4,
  tilt: (hsh(i, 5, 6, 83) - 0.5) * 2.2,
  len: 10 + hsh(i, 7, 8, 84) * 3,
  head: true, // どの包みも一方の端から頭がのぞく（頭がないと、布の筒が岩の縞に見えた）
}));
/** 包みの間から突き出る腕（数を少なく、向きをばらつかせる。等しく並べると脚に見え、蜘蛛になった）。 */
const ARMS = [{ lat: 0.35, lon: 0.9, up: 0.2 }, { lat: 0.7, lon: 2.6, up: 1.1 }, { lat: 0.2, lon: 4.1, up: -0.2 }, { lat: 0.95, lon: 5.3, up: 1.4 }];

function build(g: Rig, r: number, fallen: boolean): Model {
  const m = new Model(r, MATS, 26, 34);
  // 底の広い山：半分に切った丸い盛り上がり（真ん中が地面の高さ）。上はでこぼこに崩れる。
  const RX = 14 * g.sx, RY = 15 * g.sy, RZ = 18 * g.sz;
  const cz = 0;
  const lumpy = (x: number, y: number, z: number) => 0.8 + (hsh(x * 0.22 + g.wob * 0.7, y * 0.22, z * 0.22, 80) - 0.5) * 0.4;
  // 前（+y）へ傾ける：上ほど前へずれる。
  const shift = (z: number) => (g.lean * z) / RZ * 2.6;
  // 塊の芯：腐った肉が溶けてつながった、でこぼこの丸い盛り上がり。
  m.fill(Part.Body, [-RX - 2, -RY - 2, 0], [RX + 2, RY + 4, cz + RZ + 2], (x, y, z) => {
    const yy = y - shift(z);
    const e = (x / RX) ** 2 + (yy / RY) ** 2 + ((z - cz) / RZ) ** 2;
    if (z < 0.6 || e > lumpy(x, yy, z)) return 0;
    const h = hsh(x * 0.5, yy * 0.5, z * 0.5, 88);
    return h < 0.4 ? ROT1 : h < 0.7 ? ROT2 : ROT3;
  });
  const surf = (lat: number, lon: number, out = 0.84): V3 => {
    const z = cz + Math.sin(lat) * RZ * out, rr = Math.cos(lat) * out;
    return [Math.cos(lon) * RX * rr, Math.sin(lon) * RY * rr + shift(z), Math.max(1, z)];
  };
  // 積まれた包み：表面に沿って横たわり、半ば塊に埋もれる。三か所を縄で縛り、一方の端から頭がのぞくものもある。
  for (const b of BODIES) {
    const c = surf(b.lat, b.lon);
    const tx = -Math.sin(b.lon), ty = Math.cos(b.lon); // 表面に沿う向き（経線と緯線の間で傾ける）
    const dir: V3 = [tx * Math.cos(b.tilt), ty * Math.cos(b.tilt), Math.sin(b.tilt) * 0.8];
    const a = add(c, scale(dir, -b.len / 2)), e = add(c, scale(dir, b.len / 2));
    m.cap(Part.Body, a, e, 2.4, (_x, _y, _z, t) => (Math.abs(t - 0.25) < 0.035 || Math.abs(t - 0.55) < 0.035 || Math.abs(t - 0.82) < 0.035 ? ROPE : hsh(_x * 0.35, _y * 0.35, _z * 0.35, 89) < 0.2 ? STAIN : t * 5 % 2 < 1 ? CLOTH : FOLD));
    if (b.head && !fallen) {
      const hc = add(e, scale(dir, 1.6));
      m.ell(Part.Head, hc, 1.6, 1.6, 1.6, SKULL);
      const out = norm(sub(hc, [0, shift(cz), cz]));
      for (const k of [-1, 1]) {
        const side = norm(cross(out, [0, 0, 1]));
        const ep = add(add(hc, scale(out, 1.35)), scale(side, k * 0.6));
        m.ell(Part.Head, ep, 0.45, 0.45, 0.45, hsh(b.lat, b.lon, k, 90) < 0.5 ? EYE : HOLE); // 白く濁って光る目か、空の眼窩
      }
    }
  }
  // 正面に埋もれた、口を開けて叫ぶ顔（溶け合った人々の顔。塊の正面がどちらかも、この顔で分かる）。
  if (!fallen) {
    for (const [lat, lon, sz] of [[0.38, Math.PI / 2, 2.8], [0.7, Math.PI / 2 + 0.45, 2.1], [0.55, Math.PI / 2 - 0.6, 2.2], [0.18, Math.PI / 2 + 0.9, 1.8], [0.2, Math.PI / 2 - 1.0, 1.7]] as const) {
      const c = surf(lat, lon, 0.93);
      const out = norm(sub(c, [0, shift(c[2]), 0]));
      const side = norm(cross(out, [0, 0, 1]));
      m.ell(Part.Head, c, sz, sz, sz * 1.1, SKULL);
      for (const k of [-1, 1]) m.ell(Part.Head, add(add(add(c, scale(out, sz * 0.85)), scale(side, k * sz * 0.4)), [0, 0, sz * 0.25]), sz * 0.26, sz * 0.26, sz * 0.26, EYE);
      m.ell(Part.Head, add(add(c, scale(out, sz * 0.85)), [0, 0, -sz * 0.4]), sz * 0.32, sz * 0.32, sz * 0.5, HOLE); // 叫ぶ口
    }
  }
  // 垂れた腕：包みの間から、灰緑の腕が力なく垂れ、指が地を探る。
  for (const a of ARMS) {
    const s = surf(a.lat, a.lon, 0.95);
    const out = norm([s[0], s[1] - shift(s[2]), 0]);
    // 掲げる時（raise）は、垂れた腕も肘から上へ伸び、指を天へ広げる。
    const up = a.up + (g.raise ?? 0) * (2.4 - a.up);
    const elbow = add(s, add(scale(out, 3.4 - (g.raise ?? 0) * 1.2), [0, 0, up * 1.6]));
    const hand: V3 = add(elbow, add(scale(out, 2.2 - (g.raise ?? 0) * 1.0), [0, 0, up > 0.5 ? up * 1.8 : -Math.min(elbow[2] - 0.8, 3.6)]));
    m.cap(Part.Extra, s, elbow, 0.6, SKIN);
    m.cap(Part.Extra, elbow, hand, 0.5, SKIN);
    for (const k of [-0.4, 0, 0.4]) m.cap(Part.Extra, hand, add(hand, [k, 0.6, -0.5]), 0.22, NAIL, true);
  }
  // 腹の腕：塊の正面の低い所から、一本の長い腕が伸びて掴む（伸びるほど前へ）。
  if (!fallen) {
    const base: V3 = [0, RY * 0.72 + shift(RZ * 0.3), RZ * 0.3];
    const reach = 3 + Math.max(0, g.arm) * 14, coil = Math.max(0, -g.arm);
    // 振りかぶる時（arm が負）は、肘を前へ張り出して、手を塊の前の高い所へ引き上げる。
    // 塊の前の面に沿って腕を立て、手を塊の頂より高く掲げる（前の面に埋もれず、輪郭から突き出て見える）。
    const mid: V3 = coil ? add(base, [1.8 * coil, 4.6, 7 * coil]) : add(base, [0.6, reach * 0.55, -1.2 + g.arm * 1.5]);
    const hand: V3 = coil ? add(base, [2.4 * coil, 3.2, 3 + 14 * coil]) : add(base, [0, reach, Math.max(1.2, -2 + g.arm * 1.6)]);
    m.cap(Part.Extra, base, mid, coil ? 1.3 : 1.0, SKIN);
    m.cap(Part.Extra, mid, hand, coil ? 1.1 : 0.85, SKIN);
    m.ell(Part.Extra, hand, 1.1, 0.9, 0.7, SKIN);
    for (const k of [-1, -0.35, 0.35, 1]) m.cap(Part.Extra, add(hand, [k * 0.7, 0.6, 0]), add(hand, [k * 1.1, 1.8 + g.arm * 0.6, -0.3]), 0.26, SKIN, true); // 開いた指
  }
  // 下の縁からにじむ黒い水。
  // 底のまわりにひとつながりで広がる溜まり（離れた丸をいくつも置くと、影の染みに見えた）。
  m.fill(Part.Extra, [-RX - 4, -RY - 4, 0], [RX + 4, RY + 4, 0.8], (x, y) => {
    const e = (x / (RX + 2.5)) ** 2 + (y / (RY + 2.5)) ** 2;
    return e < 1 + (hsh(x * 0.3, y * 0.3, 0, 92) - 0.5) * 0.3 ? BLACK : 0;
  });
  return m;
}

function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
void lerp3;
