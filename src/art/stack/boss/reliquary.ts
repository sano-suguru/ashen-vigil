// 積まれた聖者（地下墓所の宝物庫）。参拝の列を延ばすため、三人の聖者を十二人分に分け、混ぜた骨の山（story.ts の crypt-wing）。
// 黄金の聖遺物箱を胴に、束ねた大腿骨の四本脚で歩く。兜の聖者、灯の聖者、剣の聖者の頭と腕が屋根と脇から出て、開いた扉の奥に、どの名とも合わない一人が余っている。
// 輪郭：切妻の家の形の胴、屋根の上の三つの首、祝福の形に指を立てた巨大な黄金の腕が一対、灯と剣を持つ細い腕が一対。
import { Part, add, hsh, lerp3, type Model, type V3 } from '../kit';
import { ARM_MATS, Arm, S, norm } from '../arms';
import { R, type BossArt } from './body';

const GOLD = 32, GOLD2 = 33, ENAM = 34, ENAM2 = 35, BONE = 36, BONE2 = 37, VOID = 38, EYE = 39, EYE2 = 40, WOOD = 41, CLOTH = 42, CLOTH2 = 43, GEM = 44, IRON = 45, LAMP = 46, WAX = 47;
const mats = ARM_MATS.slice();
mats[GOLD] = { r: R(0xd2b266, 0x9c7a3a, 0x644b24, 0x3a2c16) }; mats[GOLD2] = { r: R(0x9a7c46, 0x6f552b, 0x48361c, 0x2b2012) }; mats[ENAM] = { r: R(0x4c7a9a, 0x315672, 0x1f394d, 0x13232f) }; mats[ENAM2] = { r: R(0x3a5c78, 0x264157, 0x182a3a, 0x0f1b25) };
mats[BONE] = { r: R(0xe4d6b0, 0xb3a37e, 0x776a52, 0x474033) }; mats[BONE2] = { r: R(0xb6a684, 0x887a60, 0x5a503f, 0x363027) }; mats[VOID] = { r: R(0x0b0907, 0x0b0907, 0x0b0907, 0x0b0907), flat: 0x0b0907 }; mats[EYE] = { r: R(0xffdf9a, 0xffdf9a, 0xffdf9a, 0xffdf9a), flat: 0xffd684, glow: true };
mats[EYE2] = { r: R(0xd6e8ff, 0xd6e8ff, 0xd6e8ff, 0xd6e8ff), flat: 0xc6deff, glow: true }; mats[WOOD] = { r: R(0x6e4e34, 0x4f3725, 0x342519, 0x20170f) }; mats[CLOTH] = { r: R(0x7e3440, 0x5a2430, 0x3b1820, 0x240f15) }; mats[CLOTH2] = { r: R(0x5e2832, 0x421b25, 0x2b1219, 0x1b0b10) };
mats[GEM] = { r: R(0xc04a48, 0x8c2e30, 0x5a1c20, 0x361114) }; mats[IRON] = { r: R(0x878c94, 0x5a5f68, 0x393c43, 0x222429) }; mats[LAMP] = { r: R(0xffd070, 0xf0a840, 0xc07828, 0x885018), flat: 0xf6b850, glow: true }; mats[WAX] = { r: R(0xeee2c2, 0xc6b694, 0x8a7d63, 0x554c3d) };

interface Look {
  /** 箱の位置と前への傾き、横の傾き。 */ y: number; z: number; tilt: number; roll: number;
  /** 四本の脚の、足の置き場（右前・左前・右後・左後）。 */ feet: V3[];
  /** 黄金の腕の先（右・左）と、細い腕の先（右の剣・左の灯）。 */ big: [V3, V3]; thin: [V3, V3]; sword: V3;
  /** 首の伸び（右・中・左）。 */ neck: [number, number, number]; /** 扉の開き。 */ open: number; /** こぼれる骨の数。 */ spill: number }
const FEET: V3[] = [[-9, 8, 0], [9, 8, 0], [-8.6, -7.6, 0], [8.6, -7.6, 0]];
function pose(p: string, f: number): Look {
  const o: Look = { y: 0, z: 15, tilt: 0.04, roll: 0, feet: FEET.map((v) => [...v] as V3), big: [[-17, 10, 9], [17, 9, 9.6]], thin: [[-17, 3, 36], [17.4, 5, 34]], sword: [-0.3, 0.2, 0.94], neck: [4, 8, 4.6], open: 0.45, spill: 0 };
  switch (p) {
    case 'attack': // 右の黄金の腕を横へ引いて、薙ぐ
      o.big[0] = ([[-21, 1, 17], [-20, -8, 20], [-6, 20, 12], [8, 17, 10]] as V3[])[f]; o.tilt = [0, -0.08, 0.2, 0.16][f]; o.y = [0, -1.4, 3, 2.4][f]; o.roll = [0, 0.06, -0.05, -0.08][f]; o.sword = [-0.3, 0.6, 0.7]; o.neck = f === 2 ? [6, 9, 6] : [4, 8, 4.6]; break;
    case 'slam': // 二本の黄金の腕を、祈りの形に組み上げて打ち下ろす
      o.big = ([[[-15, 8, 27], [15, 8, 27]], [[-5.4, 3, 47], [5.4, 3, 47]], [[-5, 21, 5.6], [5, 21, 5.6]], [[-6.4, 20, 5.4], [6.4, 20, 5.4]]] as [V3, V3][])[f]; o.tilt = [-0.04, -0.2, 0.32, 0.26][f]; o.y = [0, -2.4, 3.4, 3][f]; o.z = [15.6, 17, 11.6, 12][f]; o.thin = f === 1 ? [[-19, -3, 41], [19, -3, 40]] : f > 1 ? [[-18, 8, 30], [18, 9, 28]] : o.thin; o.neck = f === 1 ? [6, 10, 6] : [4, 6, 4]; break;
    case 'spill': o.open = f ? 1 : 0.8; o.spill = f ? 14 : 5; o.tilt = f ? 0.3 : 0.12; o.y = f ? 2 : 0; o.z = f ? 13.6 : 16; o.big = [[-20, 6, 14], [20, 6, 14]]; break;
    case 'rise': o.z = f ? 19 : 17; o.tilt = -0.12; o.neck = f ? [9, 14, 9] : [6, 10, 6]; o.thin = f ? [[-15, 2, 49], [15, 3, 47]] : [[-17, 3, 42], [17, 4, 40]]; o.sword = [0.16, 0.1, 0.98]; o.big = [[-20, 8, 24], [20, 8, 24]]; o.open = f ? 0.9 : 0.6; break;
    case 'guard': o.open = 0; o.big = [[-5, 14, 17], [5.6, 14.6, 23]]; o.neck = [1.6, 3, 1.6]; o.thin = [[-16, 6, 30], [16, 7, 29]]; o.sword = [0.7, 0.3, 0.6]; o.z = 13; break;
    case 'stagger': o.tilt = -0.2 - f * 0.08; o.roll = 0.12 + f * 0.1; o.y = -3; o.z = 13.6 - f; o.big = [[-22, 4, 14], [20, 10, 6]]; o.thin = [[-20, -4, 30], [20, 2, 22]]; o.sword = [-0.8, -0.2, 0.5]; o.open = 1; o.spill = 4 + f * 3; o.neck = [6, 6, 7]; o.feet[1] = [12, 10, 0]; break;
    case 'down':
      if (f < 2) {
        o.z = f ? 6.8 : 10.2; o.roll = f ? 0.36 : 0.26; o.tilt = f ? 0.04 : -0.22;
        o.big = [[-20, 11, 9 - f * 6], [21, 16, 2]]; o.thin = [[-21, -4, 25 - f * 14], [22, 6, 14 - f * 10]];
        o.sword = [-0.6, 0.7, -0.48]; o.open = 1; o.spill = f ? 13 : 5; o.neck = [5, 6 - f * 3, 3];
        o.feet = [[-13 - f * 3, 9, 1], [16, 11, 1], [-12, -9, 1], [14, -8, 1]];
        break;
      }
      o.z = 3; o.tilt = 0.24; o.roll = 0.2; o.feet = [[-17, 9, 1], [16, 11, 1], [-15, -10, 1], [16, -8, 1]]; o.big = [[-20, 15, 2.4], [19, 16, 2.4]]; o.thin = [[-21, 0, 3], [22, 3, 3]]; o.sword = [-0.6, 0.8, 0]; o.open = 1; o.spill = 18; o.neck = [2, 3, 2]; break;
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a), c = Math.cos(a); for (const [i, k] of [[0, 1], [3, 1], [1, -1], [2, -1]]) { o.feet[i][1] += s * 3.4 * k; o.feet[i][2] = Math.max(0, c * k) * 2.6; } o.roll = s * 0.04; o.z = 15 + Math.abs(c) * 0.7; o.big = [[-17, 9 - s * 3, 9 + Math.max(0, c) * 2], [17, 9 + s * 3, 9 + Math.max(0, -c) * 2]]; }
  }
  return o;
}

/** 束ねた骨。二本を並べ、節に関節の玉。 */
function bones(m: Model, part: Part, a: V3, b: V3, r: number, w: number, tie = false): void {
  const q: V3 = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) ? [w, 0, 0] : [0, w, 0];
  for (const s of [-1, 1]) m.cap(part, add(a, [q[0] * s, q[1] * s, 0]), add(b, [q[0] * s * 0.8, q[1] * s * 0.8, 0]), r, (_x, _y, _z, t) => (tie && Math.abs(t - 0.5) < 0.1 ? CLOTH : t < 0.12 || t > 0.88 ? BONE : s > 0 ? BONE2 : BONE), true);
  m.ell(part, a, w + r + 0.5, w + r + 0.4, r + 0.9, BONE); m.ell(part, b, w + r + 0.4, w + r + 0.4, r + 0.7, BONE);
}
/** 髑髏。c は頭の中心、d は顔の向く横のずれ。 */
function skull(m: Model, part: Part, c: V3, k: number, d: number, eye: number, tip = 0): void {
  m.ell(part, c, 3 * k, 3.3 * k, 3.1 * k, (x, y, z) => { const u = (x - c[0]) / k - d * 0.8, v = (z - c[2]) / k; return y > c[1] + 1.1 * k && Math.abs(Math.abs(u) - 1.25) < 0.75 && Math.abs(v + 0.2 + tip) < 0.8 ? VOID : y > c[1] + 2 * k && Math.abs(u) < 0.45 && v < -1 && v > -2 ? VOID : BONE; });
  m.box(part, c[0] - 1.9 * k + d, c[1] + 0.2 * k, c[2] - 4 * k, c[0] + 1.9 * k + d, c[1] + 3 * k, c[2] - 2.3 * k, (x) => (Math.abs((((x + 20) * 1.5) % 1.5) - 0.75) < 0.26 ? VOID : BONE2));
  for (const s of [-1, 1]) m.ell(part, [c[0] + (s * 1.25 + d * 0.8) * k, c[1] + 2.6 * k, c[2] - (0.2 + tip) * k], 0.55, 0.55, 0.55, eye);
}

export const RELIQUARY: BossArt = {
  r: 1.85, half: 33, height: 62, mats, n: { walk: 4, attack: 4, slam: 4, spill: 2, rise: 2, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const o = pose(p, f), ct = Math.cos(o.tilt), st = Math.sin(o.tilt), cr = Math.cos(o.roll), sr = Math.sin(o.roll);
    // 箱の中の座標（z は箱の底から）と、置いた後の座標の行き来。
    const T = (v: V3): V3 => { const x = v[0] * cr + v[2] * sr, z0 = v[2] * cr - v[0] * sr; return [x, v[1] * ct + z0 * st + o.y, z0 * ct - v[1] * st + o.z]; };
    const box = (part: Part, lo: V3, hi: V3, fn: (x: number, y: number, z: number) => number, thin = false): void => {
      const a: V3 = [99, 99, 99], b: V3 = [-99, -99, -99]; for (let i = 0; i < 8; i++) { const q = T([i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]); for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], q[k]); b[k] = Math.max(b[k], q[k]); } }
      m.fill(part, a, b, (X, Y, Z) => { const yy = Y - o.y, zz = Z - o.z, y = yy * ct - zz * st, z0 = yy * st + zz * ct, x = X * cr - z0 * sr, z = X * sr + z0 * cr; return x < lo[0] || x > hi[0] || y < lo[1] || y > hi[1] || z < lo[2] || z > hi[2] ? 0 : fn(x, y, z); }, thin);
    };
    // 脚：束ねた大腿骨。膝が外へ張る。
    o.feet.forEach((ft, i) => { const s = i % 2 ? 1 : -1, fr = i < 2 ? 1 : -1, hip = T([s * 8, fr * 4.6, 0.6]), knee: V3 = [(hip[0] + ft[0]) / 2 + s * 3.4, (hip[1] + ft[1]) / 2 + fr * 2.4, Math.max(2.4, (hip[2] + ft[2]) * 0.56)], part = s < 0 ? Part.LegR : Part.LegL; bones(m, part, hip, knee, 1.15, 1, true); bones(m, part, knee, [ft[0], ft[1], ft[2] + 1.8], 0.95, 0.8); for (let k = -1; k < 2; k++) m.cap(part, [ft[0], ft[1], ft[2] + 1.4], [ft[0] + k * 1.5 + s * 0.4, ft[1] + 3.6, ft[2] + 0.8], 0.75, BONE, true); });
    // 箱：金の板に青い釉の帯。角の板は剥がれ、詰めた骨が見える。
    const W = 11, D = 6.6, H = 14.6, niche = (x: number): number => (Math.abs(x) < 3.7 ? 0 : x < 0 ? -1 : 1);
    box(Part.Body, [-12, -8, -1], [12, 8, H + 1], (x, y, z) => {
      const ax = Math.abs(x), ay = Math.abs(y); if (z < 1.2) return ax < 12 && ay < 7.6 ? (z < 0.2 && hsh(x, y, 0, 1) < 0.3 ? 0 : Math.abs((((x + y) % 3) + 3) % 3 - 1.5) < 0.6 ? GOLD2 : GOLD) : 0; if (ax > W || ay > D) return 0;
      if (z > H - 1.4) return Math.abs((((x - y) % 2.4) + 2.4) % 2.4 - 1.2) < 0.5 ? GEM : GOLD;
      if (ax < W - 1.4 && ay < D - 1.4 && !(y > 0 && Math.abs(x) < 3.7)) return z < H - 1.4 ? VOID : 0; // 空洞は影で埋める
      if (y > D - 1.5) { const n = niche(x); if (n === 0) return o.open > 0.05 ? (ay < D - 0.6 && ax < 3.3 ? 0 : ax > 3 ? GOLD : 0) : y > D - 0.8 ? (ax < 0.3 ? VOID : Math.abs(z - 7) < 0.6 ? ENAM : GOLD) : GOLD2; const u = ax - 7.3, v = z - 6.6; if (Math.hypot(u / 2.6, Math.max(0, v - 2) / 2.6) < 1 && v > -4) { if (y > D - 0.7) return 0; const fig = Math.hypot(u / 1.1, (v - 2.6) / 1.2) < 1 || (Math.abs(u) < 1.5 - Math.max(0, v) * 0.3 && v < 1.6); return fig ? (x > 0 ? GOLD2 : 0) || BONE2 : ENAM; } return ax > W - 0.9 || Math.abs(ax - 4.2) < 0.6 ? GOLD2 : GOLD; }
      if (ax > W - 1.5 && z < 10 && z > 3 && hsh(Math.round(y * 0.3), 0, Math.round(z * 0.3), 5) < 0.4) return ax > W - 0.7 ? 0 : hsh(y, x, z, 2) < 0.5 ? BONE : BONE2;
      const g = (((ax > W - 1.5 ? y : x) % 4.4) + 4.4) % 4.4; return g < 0.8 ? GOLD2 : z > 3 && z < H - 3 && Math.abs(g - 2.6) < 1.1 ? (hsh(Math.floor(x / 4.4), Math.floor(y / 4.4), Math.floor(z / 3), 3) < 0.3 ? WOOD : ENAM2) : GOLD;
    });
    // 扉の奥の、余った一人。
    if (o.open > 0.05) { box(Part.Body, [-3.6, 0, 1], [3.6, D - 1.4, H - 1.2], (x, y, z) => (y < 1 ? VOID : z < 6.4 && Math.abs(y - 3 + Math.abs(x) * 0.3) < 0.7 && Math.abs((z % 1.7) - 0.85) < 0.45 ? BONE2 : z < 6.4 && Math.abs(x) < 0.7 && y < 4 ? BONE : 0)); skull(m, Part.Head, T([0, D - 3, 9]), 0.86, 0, EYE2); for (const s of [-1, 1]) { const a = s * (3.4 + o.open * 2.6), y1 = D + 0.6 + Math.sin(o.open * 1.4) * 3.6; box(Part.Extra, [Math.min(s * 3.4, a) - 0.8, D - 0.6, 1.4], [Math.max(s * 3.4, a) + 0.8, y1 + 1, H - 1.6], (x, y, z) => { const k = (Math.abs(x) - 3.4) / Math.max(0.1, o.open * 2.6), at = D + k * (y1 - D); return k < -0.2 || k > 1.1 || Math.abs(y - at) > 0.75 ? 0 : z < 2.2 || z > H - 2.4 || k > 0.85 ? GOLD2 : Math.abs(z - 7) < 0.6 ? ENAM : GOLD; }, true); } }
    // 切妻の屋根。鱗の板、棟の透かし。右の端は抜けている。
    box(Part.Body, [-13, -9, H], [13, 9, H + 10.6], (x, y, z) => { const v = z - H, w = 8.4 * (1 - v / 8.6); if (v > 8) return Math.abs(y) < 0.8 && Math.abs(x) < 12 && (v < 8.9 || Math.abs(((x + 24) % 2.6) - 1.3) < 0.7) ? GOLD : 0; if (Math.abs(x) > 12.2 || Math.abs(y) > w) return 0; if (x > 5 && y > 0 && v > 2 && hsh(Math.round(x * 0.35), Math.round(v * 0.4), 0, 6) < 0.42 && Math.abs(y) > w - 1.4) return 0; if (Math.abs(y) < w - 1.5 && Math.abs(x) < 11) return VOID; if (Math.abs(x) > 11.2) return v < 5 && Math.hypot(y / 1.8, (v - 2.6) / 1.8) < 1 ? GEM : GOLD2; const r = Math.floor(v / 1.7), e = Math.abs((((x + r * 1.1) % 2.2) + 2.2) % 2.2 - 1.1); return (v % 1.7) < 0.5 || e < 0.25 ? GOLD2 : r % 3 === 1 ? ENAM : GOLD; });
    for (const s of [-1, 1]) for (const y of [-6.6, 6.6]) { const q = T([s * 11, y, H + 1]); m.cap(Part.Body, q, add(q, [0, 0, 4]), 0.9, GOLD); m.ell(Part.Body, add(q, [0, 0, 5]), 1.2, 1.2, 1.2, GEM); }
    // 箱に掛けた、参拝の者の寄進の布。
    box(Part.Extra, [-12.4, -8.6, 2], [12.4, 8.4, H + 3], (x, y, z) => { if (Math.abs(Math.abs(x) - 9) > 1.7 && !(y < 0 && Math.abs(x) < 6)) return 0; const at = y > 0 ? D + 0.9 : -D - 0.9, lo = 3 + hsh(x * 0.7, 0, y > 0 ? 1 : 2, 4) * 4 + (y < 0 && Math.abs(x) < 6 ? 1 : 3); return z < lo || z > H - 0.4 || Math.abs(y - at) > 0.6 ? 0 : z < lo + 1.4 ? GOLD2 : Math.sin(x * 2.2) < -0.3 ? CLOTH2 : CLOTH; }, true);
    // 三つの首。右は兜の聖者、中は灯の聖者、左は剣の聖者（額に、剣の折れた先が刺さったまま）。
    const neck = (x: number, y: number, len: number, bx: number, by: number): V3 => { const a = T([x, y, H + 4]), c = add(T([x + bx, y + by, H + 4 + len]), [0, 0, 3]); for (let i = 0; i <= 6; i++) { const q = lerp3(a, c, i / 6); m.ell(Part.Head, [q[0], q[1] - Math.sin((i / 6) * 3.1) * 1, q[2]], 1.3, 1.3, 0.85, i % 2 ? BONE2 : BONE); } return add(c, [0, 1, 2.4]); };
    { const c = neck(-8, 2, o.neck[0], -2.6, 2.4); skull(m, Part.Head, c, 1, -0.3, EYE); m.fill(Part.Head, add(c, [-4.4, -4.6, -1.4]), add(c, [4.4, 5, 5.4]), (x, y, z) => { const dx = x - c[0], dy = y - c[1], dz = z - c[2], e = Math.hypot(dx / 3.8, dy / 4.1, dz / 4.6); if (Math.abs(dz - 0.9) < 0.6 && Math.hypot(dx / 4.4, dy / 4.8) < 1) return GOLD2; return e > 1 || dz < 0.6 ? (dy > 3 && dy < 4.4 && Math.abs(dx) < 0.7 && dz > -2 && dz < 1 ? IRON : 0) : Math.abs(dx) < 0.7 ? GOLD : hsh(dx, dy, dz, 3) < 0.14 ? S.RUST : IRON; }); }
    { const c = neck(0, 1, o.neck[1], 0, 1.6); skull(m, Part.Head, c, 1.1, 0, EYE); m.disk(Part.Head, add(c, [0, 0, 2.4]), [0, 0, 1], 4.6, 1.4, (_x, _y, _z, rr) => (rr > 0.72 ? GOLD : 0)); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5, q = add(c, [Math.cos(a) * 4, Math.sin(a) * 4, 3]), h = 2 + hsh(i, 0, 0, 2) * 2; m.cap(Part.Head, q, add(q, [0, 0, h]), 0.85, WAX); if (i % 3 === 0 && p !== 'down') m.ell(Part.Head, add(q, [0, 0, h + 1.3]), 0.6, 0.6, 1.1, LAMP); } }
    { const c = neck(8, 2, o.neck[2], 2.8, 2); skull(m, Part.Head, c, 0.95, 0.3, EYE, 0.2); m.fill(Part.Head, add(c, [-1.6, -4, 1]), add(c, [3, 4, 9]), (x, y, z) => { const dz = z - c[2] - 2, dx = x - c[0] - 0.4 - dz * 0.2; return dz > -0.6 && dz < 6.4 - Math.abs(dx) && Math.abs(dx) < 1.2 && Math.abs(y - c[1]) < 0.7 ? (Math.abs(dx) < 0.4 ? IRON : S.EDGE) : 0; }, true); m.cap(Part.Extra, add(c, [-1.6, -2.8, -1.8]), add(c, [-2, -4.6, -8]), 1.1, CLOTH2, true); }
    // 黄金の腕：腕の形の聖遺物箱。袖口に釉の帯、手は二本の指を立てた祝福の形。
    for (const s of [-1, 1] as const) {
      const part = s < 0 ? Part.ArmR : Part.ArmL, h = o.big[s < 0 ? 0 : 1], sh = T([s * 11.4, 1.6, 10]), mid = lerp3(sh, h, 0.42), el: V3 = [mid[0] + s * 4.4, mid[1] - 2.4, mid[2] + (h[2] > sh[2] ? -1 : 3)], u = norm([h[0] - el[0], h[1] - el[1], h[2] - el[2]]);
      m.ell(part, sh, 3.2, 3.2, 3.2, BONE); bones(m, part, sh, el, 1.3, 1.1); const w = lerp3(el, h, 0.94);
      m.cap(part, el, lerp3(el, h, 0.5), 3, (x, _y, z, t) => (t > 0.3 && t < 0.46 ? ENAM : t > 0.8 ? GOLD2 : Math.sin(Math.atan2(z - el[2], x - el[0]) * 7) < -0.7 ? GOLD2 : GOLD)); m.cap(part, lerp3(el, h, 0.45), w, 3.6, (_x, _y, _z, t) => (t > 0.86 ? GEM : t > 0.66 ? GOLD2 : t > 0.5 ? ENAM : GOLD));
      const A = new Arm(m, s < 0 ? Part.ItemR : part, w, u, Math.abs(u[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1]);
      A.slab(0.6, 6, 1.5, () => [-2.7, 2.7], GOLD_FN); A.rod(5, 11.6, 1.05, BONE, 1.6, 1.7); A.rod(5, 11, 1.05, BONE, -0.4, -0.5); A.rod(4.6, 7, 1.1, BONE2, -2.3, -1.9, 0.4, 1.8); A.rod(2, 6.4, 1, BONE2, 3, 4.4); A.ball(5.4, 0, 1.2, BONE2);
    }
    // 細い腕：右は剣、左は鎖の灯。
    { const h = o.thin[0], sh = T([-10.6, -2.6, 13]), el = add(lerp3(sh, h, 0.5), [-3.6, -2.6, -1.4]); bones(m, Part.ArmR, sh, el, 0.75, 0.6); bones(m, Part.ArmR, el, h, 0.65, 0.55); m.ell(Part.ArmR, h, 1.4, 1.4, 1.4, BONE); const a = new Arm(m, Part.Extra, h, norm(o.sword), [1, 0, 0]); a.rod(-3, 1, 0.75, S.HIDE); a.ball(-3.6, 0, 1.2, GOLD); a.rod(1.4, 1.4, 0.9, GOLD, -3.4, 3.4); a.slab(2, 14.6, 0.65, (t) => [-1.5, 1.5 - (t > 12.6 ? (t - 12.6) * 1.3 : 0)], (_t, u) => (Math.abs(u) < 0.4 ? S.DARK : u > 0 ? S.EDGE : S.STEEL)); }
    { const h = o.thin[1], sh = T([10.6, -2.6, 13]), el = add(lerp3(sh, h, 0.5), [3.6, -2.6, -1.4]); bones(m, Part.ArmL, sh, el, 0.75, 0.6); bones(m, Part.ArmL, el, h, 0.65, 0.55); m.ell(Part.ArmL, h, 1.4, 1.4, 1.4, BONE); const q: V3 = p === 'down' ? add(h, [1.6, 1, -0.4]) : add(h, [0, 0.6, -6.6]); for (let i = 1; i < 6; i++) m.ell(Part.Extra, lerp3(h, q, i / 6), 0.6, 0.6, 0.7, i % 2 ? GOLD : IRON); m.ell(Part.Extra, q, 2.2, 2.2, 2.4, (x, y, z) => (z > q[2] + 1.3 || z < q[2] - 1.5 ? GOLD2 : Math.abs(Math.sin(Math.atan2(y - q[1], x - q[0]) * 2)) > 0.86 ? GOLD : p === 'down' ? VOID : LAMP)); }
    // 扉からこぼれる骨。
    for (let i = 0; i < o.spill; i++) { const a = (hsh(i, 1, 0) - 0.5) * 12, k = hsh(i, 2, 0), q: V3 = [a, o.y + 9 + k * 10, Math.max(1, (1 - k) * (o.z + 2) - 1)], r = hsh(i, 3, 0) * 6.28; if (i % 5 === 2) skull(m, Part.Extra, [q[0], q[1], Math.max(2.4, q[2])], 0.66, 0, VOID); else m.cap(Part.Extra, q, add(q, [Math.cos(r) * 3.4, Math.sin(r) * 2.4, i % 2]), 0.75, i % 2 ? BONE : BONE2, true); }
  },
};
function GOLD_FN(t: number, u: number): number { return t < 1.6 ? GOLD2 : Math.abs(((u + 6) % 1.8) - 0.9) < 0.25 ? BONE2 : BONE; }
