// 主人公の得物。系統ごとの 4 つの型と、固有の武器を、色でなく輪郭から変える（設計書「武器」）。
// 形は、握った手を原点に、柄の向き t・刃の向き u・面の向き v で組む。装備の絵（ui/weapon-art.ts）は、小さくても読めるように別に描くので、形を変えたら合わせて直す。
import { Model, Part, add, hsh, ramp, type Mat, type Ramp, type V3 } from './kit';

export const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mul = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
/** 素材。番号は、体（warrior.ts）の素材と重ならないように 1..31 を使う。 */
export const S = { STEEL: 1, EDGE: 2, DARK: 3, RUST: 4, WOOD: 5, PALE: 6, GOLD: 7, HIDE: 8, RED: 9, BONE: 10, BRONZE: 11, FLAME: 12, HOLY: 13, STAR: 14, CORD: 15, FEATHER: 16, GREEN: 17, CLOTH: 18, HOT: 19, BLOOD: 20, PAPER: 21, STONE: 22, BLUE: 23 } as const;
export const ARM_MATS: Mat[] = [];
const M = (i: number, r: Ramp, o: Partial<Mat> = {}): void => { ARM_MATS[i] = { r, ...o }; };
M(S.STEEL, R(0xdfe4e6, 0xa8b0b6, 0x68717a, 0x3a4048)); M(S.EDGE, R(0xfbfaf2, 0xe4e6e2, 0xa6adb0, 0x6a7278)); M(S.DARK, R(0x7e858e, 0x555b64, 0x363a42, 0x212329));
M(S.RUST, R(0xa8805e, 0x7f5a42, 0x54392c, 0x33231d)); M(S.WOOD, R(0xa07a4c, 0x775735, 0x4e3823, 0x302216)); M(S.PALE, R(0xd6bd8c, 0xaf9464, 0x78623f, 0x4a3b27));
M(S.GOLD, R(0xf2d27c, 0xc79a44, 0x85622b, 0x503a1c)); M(S.HIDE, R(0x74543a, 0x543a28, 0x38261b, 0x231812)); M(S.RED, R(0xc4493c, 0x93302a, 0x5e1f1d, 0x3a1414));
M(S.BONE, R(0xf0e6cc, 0xcdbf9e, 0x8e8168, 0x574e40)); M(S.BRONZE, R(0xd8a566, 0xa3743f, 0x6c4a29, 0x412d1b)); M(S.FLAME, R(0xffe08a, 0xffb347, 0xe07a2a, 0x9c431b), { flat: 0xffc862, glow: true });
M(S.HOLY, R(0xfff6d8, 0xffe9ac, 0xe0bb6c, 0xa07c40), { flat: 0xffeebb, glow: true }); M(S.STAR, R(0xd6ecff, 0x9cc8f4, 0x5d8ac4, 0x35507e), { flat: 0xb8dcff, glow: true });
M(S.CORD, R(0xc9b48c, 0x9a835e, 0x67563d, 0x403526)); M(S.FEATHER, R(0x4a4c5c, 0x2c2d38, 0x1c1c24, 0x121217)); M(S.GREEN, R(0x8fa25a, 0x64763c, 0x424f29, 0x29321b)); M(S.CLOTH, R(0xe6dcc2, 0xc0b494, 0x857a62, 0x524a3c));
M(S.HOT, R(0xff9a4a, 0xe0622a, 0x9a3418, 0x5a1d10)); M(S.BLOOD, R(0x9c2c26, 0x6e1c1b, 0x451213, 0x2a0b0d)); M(S.PAPER, R(0xf4ead0, 0xdccca8, 0xa4936f, 0x6a5e47)); M(S.STONE, R(0xb8b4a8, 0x8c887e, 0x5d5a53, 0x3a3834)); M(S.BLUE, R(0x6f8fc0, 0x486697, 0x2f4469, 0x1d2b44));

/** 得物の座標。t は柄に沿い、u は刃の側、v は面の側。 */
export class Arm {
  readonly d: V3; readonly e: V3; readonly n: V3;
  constructor(readonly m: Model, readonly part: Part, readonly o: V3, d: V3, edge: V3) {
    this.d = norm(d); let e = add(edge, mul(this.d, -dot(edge, this.d))); if (Math.hypot(e[0], e[1], e[2]) < 0.05) e = Math.abs(this.d[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1];
    e = add(e, mul(this.d, -dot(e, this.d))); this.e = norm(e); this.n = cross(this.d, this.e);
  }
  at(t: number, u = 0, v = 0): V3 { return add(add(add(this.o, mul(this.d, t)), mul(this.e, u)), mul(this.n, v)); }
  rod(t0: number, t1: number, rad: number, mat: number, u0 = 0, u1 = 0, v0 = 0, v1 = 0): void { this.m.cap(this.part, this.at(t0, u0, v0), this.at(t1, u1, v1), rad, mat, rad < 0.8); }
  ball(t: number, u: number, r: number, mat: number, v = 0): void { this.m.ell(this.part, this.at(t, u, v), r, r, r, mat); }
  /** 平たい刃や板。prof は t ごとの u の範囲。 */
  slab(t0: number, t1: number, half: number, prof: (t: number) => readonly [number, number] | null, col: number | ((t: number, u: number, v: number) => number)): void {
    half = Math.max(half, 0.52 / this.m.r); // 粗く焼く時も、薄い刃が升目の間に落ちて消えないようにする
    let u = 0; for (let i = 0; i <= 12; i++) { const p = prof(t0 + ((t1 - t0) * i) / 12); if (p) u = Math.max(u, Math.abs(p[0]), Math.abs(p[1])); }
    const c: V3[] = []; for (const t of [t0, t1]) for (const s of [-u, u]) for (const v of [-half, half]) c.push(this.at(t, s, v));
    const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9]; for (const p of c) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - 0.6); hi[k] = Math.max(hi[k], p[k] + 0.6); }
    this.m.fill(this.part, lo, hi, (x, y, z) => { const q: V3 = [x - this.o[0], y - this.o[1], z - this.o[2]], t = dot(q, this.d), s = dot(q, this.e), v = dot(q, this.n); if (t < t0 || t > t1 || Math.abs(v) > half) return 0; const p = prof(t); return p && s >= p[0] && s <= p[1] ? (typeof col === 'number' ? col : col(t, s, v)) : 0; }, true);
  }
  /** 両刃の刃。w は根元の半幅、taper から先が細る。 */
  blade(t0: number, t1: number, w: number, o: { mat?: number; edge?: number; mid?: number; taper?: number; w1?: number } = {}): void {
    const k = o.taper ?? 0.75;
    this.slab(t0, t1, 0.62, (t) => { const q = (t - t0) / (t1 - t0), h = q < k ? w + ((o.w1 ?? w * 0.8) - w) * (q / k) : (o.w1 ?? w * 0.8) * (1 - (q - k) / (1 - k)) + 0.25; return [-h, h]; }, (t, u) => (Math.abs(u) < w * 0.3 && t < t0 + (t1 - t0) * k ? (o.mid ?? o.mat ?? S.STEEL) : u > 0 ? (o.edge ?? S.EDGE) : (o.mat ?? S.STEEL)));
  }
}
type Make = (a: Arm) => void;
const hilt = (a: Arm, w: number, mat: number, back = 2.4): void => { a.rod(-back, 1, 0.75, S.HIDE); a.ball(-back - 0.4, 0, 1, mat); a.rod(1.4, 1.4, 0.8, mat, -w, w); };
const haft = (a: Arm, back: number, len: number, mat: number = S.WOOD, rad = 0.72): void => a.rod(-back, len, rad, mat);

export const ARMS: Readonly<Record<string, { /** 後ろへ伸びる長さと、先の長さ。 */ back: number; len: number; make: Make }>> = {
  // 剣：短く欠けた物 → まっすぐな物 → 幅広の物 → 翼の鍔と木の葉の刃
  sword0: { back: 3, len: 11, make(a) { hilt(a, 1.7, S.RUST); a.slab(2, 11, 0.62, (t) => { const n = t > 5 && t < 6.6 ? 0.9 : t > 8 && t < 9 ? 0.5 : 0; return t > 10 ? [-1.5, 0.2] : [-1.5, 1.5 - n]; }, (t, u) => (u > 0.5 ? S.EDGE : hsh(t, u, 0, 4) < 0.4 ? S.RUST : S.STEEL)); } }, // 欠けていても刃先は光る。暗いだけだと、遠目に木の棒に見える
  sword1: { back: 3.4, len: 17.5, make(a) { hilt(a, 2, S.DARK); a.rod(1.4, -2, 0.7, S.DARK, 2.4, 2.6); a.slab(2, 18, 0.62, (t) => { const q = (t - 2) / 16, c = -1.6 * q * q; return [c - 0.9, c + (q < 0.72 ? 0.9 + q * 2.6 : 2.8 * (1 - (q - 0.72) / 0.28) - 0.4)]; }, (t, u) => (u > -1.6 * ((t - 2) / 16) ** 2 + 0.7 ? S.EDGE : S.STEEL)); } },
  sword2: { back: 3.6, len: 21, make(a) { hilt(a, 2.4, S.BRONZE); a.rod(1.4, 3.6, 0.75, S.BRONZE, -2.6, -3.2); a.rod(1.4, 3.6, 0.75, S.BRONZE, 2.6, 3.2); a.blade(2, 21, 1.9, { mid: S.DARK, taper: 0.8, w1: 1.6 }); } },
  sword3: { back: 3.6, len: 21, make(a) { a.rod(-2.6, 1, 0.75, S.CLOTH); a.ball(-3.2, 0, 1.3, S.GOLD); for (const s of [-1, 1]) { a.rod(1.2, 2.6, 0.95, S.GOLD, 0, 3 * s); a.rod(2.6, 5.4, 0.75, S.GOLD, 3 * s, 4.2 * s); } a.slab(2, 22, 0.62, (t) => { const q = (t - 2) / 20, h = q < 0.25 ? 1.3 - q * 1.6 : q < 0.62 ? 0.9 + (q - 0.25) * 4 : 2.4 * (1 - (q - 0.62) / 0.38) + 0.2; return [-h, h]; }, (t, u) => (Math.abs(u) < 0.5 && t < 17 ? S.GOLD : S.EDGE)); } },
  // 両手武器：薪割りの斧 → 鉤のある大剣 → ハルバード → 両刃の大斧
  great0: { back: 7, len: 19, make(a) { haft(a, 7, 17, S.WOOD, 0.8); a.slab(9, 21, 0.9, (t) => { const q = (t - 15) / 6; return Math.abs(q) > 0.98 ? null : [Math.abs(q) < 0.3 ? -1.4 : 0.6 + Math.abs(q) * 3.4, 6.6 - q * q * 1.6]; }, (_t, u) => (u > 4 ? S.EDGE : S.DARK)); } }, // 上下に長く張った刃。頭が丸いと、遠目に鈍器と紛れる
  great1: { back: 7, len: 25, make(a) { a.rod(-6, 1, 0.8, S.HIDE); a.ball(-6.6, 0, 1.2, S.STEEL); a.rod(1.4, 1.4, 0.85, S.STEEL, -4.4, 4.4); a.ball(1.4, 4.6, 1, S.STEEL); a.ball(1.4, -4.6, 1, S.STEEL); a.rod(2, 7, 0.9, S.HIDE); a.rod(7.4, 9, 0.7, S.STEEL, 0.8, 3); a.rod(7.4, 9, 0.7, S.STEEL, -0.8, -3); a.blade(7, 25, 1.7, { taper: 0.86 }); } },
  great2: { back: 12, len: 25, make(a) { haft(a, 12, 18, S.WOOD, 0.8); a.rod(12, 19, 1.05, S.DARK); a.slab(13, 20, 0.7, (t) => { const q = (t - 16.5) / 3.5; return [0.4, 5.2 - q * q * 1.4]; }, (_t, u) => (u > 4 ? S.EDGE : S.STEEL)); a.slab(14, 18.6, 0.7, (t) => [-1 - (18.6 - t) * 0.95, -0.3], S.STEEL); a.blade(18, 26, 1.1, { taper: 0.4 }); a.rod(11, 9, 0.8, S.RED, 0, 1.4); a.rod(11, 8.4, 0.7, S.RED, 0, -1.2); } },
  great3: { back: 10, len: 22, make(a) { haft(a, 10, 21, S.HIDE, 0.85); a.ball(-10, 0, 1.4, S.GOLD); a.rod(13, 20, 1.3, S.GOLD); for (const s of [-1, 1]) a.slab(11, 22, 0.8, (t) => { const q = Math.abs(t - 16.5) / 5.5, h = 3.6 + 3 * q * q; return q > 0.97 ? null : s > 0 ? [0.6, h] : [-h, -0.6]; }, (_t, u) => (Math.abs(u) > 4.2 ? S.EDGE : Math.abs(u) > 3.2 ? S.GOLD : S.STEEL)); a.blade(20, 25, 1, { taper: 0.2 }); } },
  // 槍：干し草のフォーク → 素の槍 → 翼のある広い穂 → 金の輪を貫く長い穂
  spear0: { back: 14, len: 20, make(a) { haft(a, 14, 14, S.PALE); a.rod(14, 14, 0.8, S.DARK, -3, 3); for (const u of [-3, 0, 3]) a.rod(14, 21, 0.62, S.DARK, u, u * 1.15); } },
  spear1: { back: 15, len: 23, make(a) { haft(a, 15, 17, S.WOOD); a.rod(15, 17.4, 1, S.DARK); a.slab(17, 23.5, 0.62, (t) => { const q = (t - 17) / 6.5, h = Math.sin(Math.min(1, q * 1.25 + 0.16) * 3.14) * 1.7 + 0.3; return [-h, h]; }, (_t, u) => (u > 0.2 ? S.EDGE : S.STEEL)); } },
  spear2: { back: 15, len: 26, make(a) { haft(a, 15, 17, S.HIDE, 0.8); for (const s of [-1, 1]) { a.rod(16, 17.4, 0.75, S.STEEL, 0, 3.8 * s); a.rod(17.4, 19, 0.65, S.EDGE, 3.8 * s, 4 * s); } a.slab(17, 28, 0.62, (t) => { const q = (t - 17) / 11, h = q < 0.16 ? 1.4 + q * 14 : 3.6 * Math.max(0, 1 - (q - 0.16) / 0.84) ** 0.8 + 0.25; return [-h, h]; }, (t, u) => (Math.abs(u) < 0.5 && t < 25 ? S.DARK : u > 0 ? S.EDGE : S.STEEL)); a.slab(9, 15, 0.6, (t) => [0.6, 5.6 - Math.abs(t - 12) * 0.5 - (t < 10.4 ? 1.8 : 0)], S.RED); } },
  spear3: { back: 15, len: 29, make(a) { haft(a, 15, 15, S.CLOTH, 0.8); a.ball(-15, 0, 1.2, S.GOLD); for (let i = 0; i < 16; i++) { const p = (i / 16) * 6.283, q = ((i + 1) / 16) * 6.283; a.rod(19 + Math.cos(p) * 4.4, 19 + Math.cos(q) * 4.4, 0.85, S.GOLD, Math.sin(p) * 4.4, Math.sin(q) * 4.4); } a.blade(14, 31, 1.35, { taper: 0.6, mid: S.GOLD }); for (const s of [-1, 0, 1]) a.rod(14, 9, 0.7, S.BLUE, s * 0.6, s * 2, 0, s); } },
  // 鈍器：杭打ちの木槌 → ウォーピック → 棘の鉄球 → 先へ窄まる板のメイス
  mace0: { back: 5, len: 14, make(a) { haft(a, 5, 13, S.PALE, 0.8); a.m.cap(a.part, a.at(12.6, -3.6), a.at(12.6, 3.6), 2.6, S.WOOD); for (const u of [-3, 3]) a.m.cap(a.part, a.at(12.6, u), a.at(12.6, u * 1.25), 2.8, S.DARK); } },
  mace1: { back: 6, len: 16, make(a) { haft(a, 6, 15, S.WOOD, 0.8); a.rod(11, 15, 1.1, S.DARK); a.m.cap(a.part, a.at(14, 1), a.at(14, 4), 1.7, S.STEEL); a.slab(12.4, 15.8, 0.8, (t) => [-7 + Math.abs(t - 14.6) * 3.4, -0.6], S.EDGE); a.blade(15, 19, 0.8, { taper: 0.2 }); } },
  mace2: { back: 6, len: 17, make(a) { haft(a, 6, 13, S.HIDE, 0.9); a.ball(15, 0, 3.2, S.DARK); for (const [t, u, v] of [[1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [0.7, -0.7, 0], [-0.6, 0.8, 0], [-0.6, -0.8, 0]]) a.rod(15 + t * 2.6, 15 + t * 5.2, 0.65, S.EDGE, u * 2.6, u * 5.2, v * 2.6, v * 5.2); } },
  mace3: { back: 6, len: 22, make(a) { haft(a, 6, 17, S.DARK, 0.9); a.ball(-6, 0, 1.4, S.GOLD); a.ball(8.4, 0, 1.5, S.GOLD); a.rod(19, 23, 0.8, S.GOLD); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let t = 9.6; t <= 20; t += 0.7) { const q = (t - 9.6) / 10.4, h = q < 0.28 ? 1.4 + q * 16 : 5.9 * (1 - (q - 0.28) / 0.72) + 0.9; a.rod(t, t, 0.62, h > 4 ? S.EDGE : S.STEEL, 0, u * h, 0, v * h); } } }, // 先へ窄まる板。丸いと、棘の鉄球と同じ輪郭になる
  // 弓：短い弓 → 長弓 → 角を継いだ反り返る弓 → 刃と金の弓
  bow0: { back: 10, len: 10, make(a) { bow(a, 10, 4.4, 0, { mat: S.WOOD, rad: 1 }); a.rod(4, 7, 0.62, S.WOOD, 0, 2.6); a.rod(-6, -8.4, 0.62, S.WOOD, -1, 1.6); for (const t of [-4, 3.4]) a.rod(t, t + 1, 1.3, S.CORD, -0.4, -0.4); } },
  bow1: { back: 15, len: 15, make: (a) => bow(a, 15, 6.4, 0, { mat: S.PALE, tip: S.BONE }) },
  bow2: { back: 12, len: 12, make: (a) => bow(a, 12, 9, 3.6, { mat: S.HIDE, tip: S.BONE, rad: 1 }) },
  bow3: { back: 14, len: 14, make(a) { bow(a, 14, 8.4, 2.6, { mat: S.GOLD, tip: S.EDGE, rad: 0.95 }); for (const s of [-1, 1]) a.slab(Math.min(3 * s, 11 * s), Math.max(3 * s, 11 * s), 0.6, (t) => { const q = Math.abs(t) / 14, c = 8.4 * (1 - q * q); return [c - 7.8, c - 7.8 + 2.6 * Math.sin(((Math.abs(t) - 3) / 8) * 3.14)]; }, S.EDGE); a.ball(0, 0.8, 1.6, S.BLUE); } },
  // 杖：曲がった木の杖 → 吊り灯の杖 → 香炉 → 司教杖
  rite0: { back: 13, len: 15, make(a) { haft(a, 13, 10, S.WOOD, 0.85); a.rod(10, 14, 0.9, S.WOOD, 0, -1.4); a.rod(14, 16.4, 0.85, S.WOOD, -1.4, 1); a.rod(16.4, 14.6, 0.8, S.WOOD, 1, 3.6); a.rod(14.6, 12.4, 0.7, S.WOOD, 3.6, 3.2); a.rod(9, 6, 0.7, S.CLOTH, 0.6, 1.8); a.rod(9.4, 9.4, 1.15, S.CORD); } },
  rite1: { back: 13, len: 17, make(a) { haft(a, 13, 15.6, S.WOOD, 0.85); a.rod(15.6, 16.4, 0.75, S.DARK, 0, 5.2); hang(a, 16, 5.2, (p) => { const m = a.m; m.cap(a.part, p, add(p, [0, 0, -1.6]), 0.5, S.DARK, true); m.box(a.part, p[0] - 1.8, p[1] - 1.8, p[2] - 6.6, p[0] + 1.8, p[1] + 1.8, p[2] - 1.6, (x, y, z) => (z > p[2] - 2.4 || z < p[2] - 5.9 || (Math.abs(x - p[0]) > 1.1 && Math.abs(y - p[1]) > 1.1) ? S.DARK : S.FLAME)); }); } },
  rite2: { back: 13, len: 18, make(a) { haft(a, 13, 17, S.HIDE, 0.85); a.ball(17.6, 0, 1.2, S.BRONZE); a.rod(16.6, 17, 0.75, S.BRONZE, 0, 6); hang(a, 17, 6, (p) => { const m = a.m; for (const o of [-1, 1]) m.cap(a.part, add(p, [o * 0.3, 0, 0]), add(p, [o * 1.6, 0, -6]), 0.45, S.GOLD, true); m.ell(a.part, add(p, [0, 0, -7.6]), 2.6, 2.6, 2.2, (_x, _y, z) => (z > p[2] - 7.4 ? S.BRONZE : S.GOLD)); m.ell(a.part, add(p, [0, 0, -5.6]), 1, 1, 0.8, S.HOT); }); } },
  rite3: { back: 14, len: 19, make(a) { haft(a, 14, 11, S.CLOTH, 0.9); a.ball(-14, 0, 1.2, S.GOLD); a.ball(11, 0, 1.6, S.GOLD); let p: [number, number] = [11, 0]; for (let i = 1; i <= 12; i++) { const q = i / 12, an = -1.57 + q * 7.6, r = 4 * (1 - q * 0.62), n: [number, number] = [16 - Math.sin(-an) * r * 1, 1 + Math.cos(an) * r * -1]; if (i > 1) a.rod(p[0], n[0], 0.85, S.GOLD, p[1], n[1]); else a.rod(11, n[0], 0.85, S.GOLD, 0, n[1]); p = n; } a.ball(16, 1, 1.3, S.HOLY); } },

  // ───── 固有
  wellchain: { back: 4, len: 16, make(a) {
    hilt(a, 2.8, S.BRONZE);
    a.slab(2, 16, 0.86, t => [-1.2, t >= 13 ? 2.5 - (t - 13) * 0.8 : 0.8],
      (_t, u) => u < -0.2 ? S.STEEL : u > 0.52 ? S.EDGE : S.DARK);
    a.rod(15, 12.4, 0.92, S.EDGE, 1.1, 3.8);
    a.rod(12.4, 10.6, 0.72, S.EDGE, 3.8, 3.7);
  } },
  thousand: { back: 4, len: 19, make(a) { hilt(a, 2.2, S.DARK); a.rod(1, 18, 1, S.DARK); for (let i = 0; i < 6; i++) { const t = 4 + i * 2.6, w = 3.6 - i * 0.3, k = i % 2 ? 1 : -1; a.rod(t, t + 0.7 * k, 0.62, i % 3 === 0 ? S.GOLD : i % 3 === 1 ? S.RUST : S.STEEL, -w, w); a.ball(t + 0.7 * k, w, 0.8, S.BRONZE); a.rod(t, t + 2.2, 0.6, S.HIDE, k * w * 0.5, k * (w * 0.5 + 1)); } a.blade(17, 20, 1, { taper: 0.1 }); } },
  headsman: { back: 7, len: 24, make(a) { a.rod(-6, 2, 0.85, S.HIDE); a.ball(-6.6, 0, 1.3, S.DARK); a.rod(2, 2, 1, S.DARK, -2.4, 3); a.slab(2.6, 24, 0.8, (t) => [-1.8, 3.6 + (t - 2.6) * 0.09], (t, u) => (u > 3.6 ? S.EDGE : t > 21 && u < -0.4 ? S.DARK : hsh(t * 0.7, u, 0, 9) < 0.16 ? S.BLOOD : S.DARK)); a.slab(19.6, 21.4, 0.95, () => [-0.4, 1], S.BLOOD); } },
  furrow: { back: 8, len: 21, make(a) { haft(a, 8, 12, S.WOOD, 1); a.rod(0, 8, 0.8, S.WOOD, -3, 0); a.slab(9, 21, 0.9, (t) => { const q = (t - 9) / 12; return [q * 5 - 1, 5.6 - q * 0.4 - (q > 0.8 ? (q - 0.8) * 4 : 0)]; }, (t, u) => (u > 4 - (t - 9) * 0.04 ? S.EDGE : hsh(t, u, 0, 2) < 0.2 ? S.RUST : S.DARK)); a.rod(10, 14, 0.8, S.DARK, 0, 1.6); } },
  hedge: { back: 14, len: 24, make(a) { haft(a, 14, 24, S.GREEN, 0.8); for (let i = 0; i < 7; i++) { const t = 5 + i * 2.6, k = i % 2 ? 1 : -1, w = 4.6 - i * 0.35; a.rod(t, t + 3, 0.62, S.GREEN, 0, k * w); a.rod(t + 3, t + 4.6, 0.55, S.BONE, k * w, k * (w + 0.6)); a.rod(t + 1.4, t + 2.8, 0.5, S.BONE, 0, k * -1.8, 0, 1.4); } a.blade(23, 27, 0.9, { mat: S.BONE, edge: S.BONE, taper: 0.1 }); } },
  longnail: { back: 9, len: 26, make(a) { a.slab(-9, -7.6, 3, () => [-3, 3], (_t, u, v) => (Math.abs(u) > 2 || Math.abs(v) > 2 ? S.RUST : S.DARK)); a.slab(-8, 26, 1.2, (t) => { const h = t < 14 ? 1.2 : 1.2 * (1 - (t - 14) / 12) + 0.35; return [-h, h]; }, (t, u) => (hsh(t * 0.6, u, 1, 3) < 0.4 ? S.RUST : S.DARK)); a.rod(-1.5, 2, 1.5, S.CORD); } },
  pestle: { back: 9, len: 18, make(a) {
    haft(a, 9, 15.3, S.WOOD, 1.09);
    a.rod(4, 8, 1.22, S.RED); a.rod(7.5, 11, 1.42, S.BRONZE);
    a.m.disk(a.part, a.at(13.5), a.n, 5.37, 5.12, (x,y,z,r) => {
      if (r > 0.8) return r > 0.95 ? S.RUST : S.DARK;
      return hsh(x,y,z) < 0.24 ? S.DARK : S.STONE;
    });
    a.rod(13.5, 13.5, 1.65, S.DARK, 0, 0, -3.1, 3.1);
    for (const k of [-1,1]) {
      a.ball(13.5, 0, 1.27, S.BRONZE, k * 3.46);
      a.rod(13.5, 16.6, 0.55, S.DARK, 0, 1.25 * k, k * 2.66, k * 2.66);
    }
  } },
  clapper: { back: 6, len: 18, make(a) { a.rod(-6, 13, 0.95, S.DARK); a.m.disk(a.part, a.at(-7), a.n, 1.8, 1.2, (_x, _y, _z, rr) => (rr > 0.45 ? S.DARK : 0)); a.ball(12, 0, 2, S.BRONZE); a.ball(14, 0, 3.4, S.BRONZE); a.ball(16, 0, 3.9, S.BRONZE); a.ball(20, 0, 1.6, S.GOLD); } },
  judge: { back: 7, len: 17, make(a) { haft(a, 7, 14, S.DARK, 0.95); a.ball(-7, 0, 1.4, S.GOLD); a.slab(11, 18, 2.6, () => [-5.4, 5.4], (_t, u) => (Math.abs(u) > 4.3 ? S.GOLD : Math.abs(u) < 0.9 ? S.GOLD : S.STONE)); } },
  murder: { back: 13, len: 13, make(a) { bow(a, 13, 4.6, 2, { mat: S.FEATHER, tip: S.BONE, rad: 0.9 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const t = (3 + i * 1.7) * s, c = 4.6 * (1 - (t / 13) ** 2); a.rod(t, t + 2.6 * s, 0.75, S.FEATHER, c - 3.6, c + 0.6 + (i % 2) * 1.2); } a.ball(0, 1.6, 1.7, S.FEATHER); a.rod(0, -0.4, 0.7, S.BONE, 2.6, 5); } },
  starfall: { back: 17, len: 17, make(a) { bow(a, 17, 5, 2.4, { mat: S.BLUE, tip: S.STAR, rad: 1 }); for (const an of [0, 1.57, 3.14, 4.71]) a.rod(0, Math.cos(an) * 3.8, 0.7, S.STAR, 0.8, 0.8 + Math.sin(an) * 3.8); a.ball(0, 0.8, 1.4, S.STAR); for (const s of [-1, 1]) a.ball(10 * s, 3.6, 1, S.STAR); } },
  winter: { back: 13, len: 21, make(a) {
    haft(a, 13, 12, S.WOOD, 0.92);
    for (let i = 0; i < 5; i++) {
      a.m.disk(a.part, a.at(10 + 1.92 * i), a.d, 4.58 - i * i * 0.16, 2.09,
        (_x, _y, _z, rr) => rr > 0.81 ? (i % 2 ? S.PALE : S.BRONZE) : S.GOLD);
    }
    for (const k of [1, -1]) a.ball(12, 1.84 * k, 1.05, S.DARK, 4 * k);
    a.rod(18, 21, 1.26, S.WOOD);
    a.ball(20.7, 0, 1.52, S.GOLD);
    a.rod(8, 3.7, 0.58, S.RED, 1, 3.8); a.rod(3.7, 2.4, 0.86, S.RED, 3.8, 3.4);
  } },
  vigil: { back: 13, len: 19, make(a) { haft(a, 13, 14, S.DARK, 0.85); for (const [u, h] of [[-4.6, 0], [-2.4, 1], [0, 2], [2.4, 1], [4.6, 0]]) { a.rod(13.6, 14.2, 0.75, S.DARK, 0, u); a.rod(14.2, 16.4 + h, 0.85, S.CLOTH, u, u); a.rod(17 + h, 18.6 + h, 0.65, S.FLAME, u, u); } } },
  handbell: { back: 13, len: 19, make(a) { haft(a, 13, 12, S.WOOD, 0.85); a.rod(11, 12.4, 1.2, S.GOLD); for (let t = 12; t < 19; t += 0.55) { const q = (t - 12) / 7, r = 1.4 + q * q * 3.4 + (q > 0.9 ? 0.6 : 0); a.m.disk(a.part, a.at(t), a.d, r, 0.9, (_x, _y, _z, rr) => (rr > 0.62 || t < 13 ? (q > 0.85 ? S.GOLD : S.BRONZE) : 0)); } a.rod(13, 20.6, 0.7, S.DARK); a.ball(21, 0, 1.4, S.DARK); } },
  thirdswing: { back: 9, len: 20, make(a) { haft(a, 9, 18, S.WOOD, 0.85); a.rod(15, 18.6, 1.4, S.DARK); a.slab(13, 19, 0.75, (t) => { const q = 19 - t; return [q < 0.4 ? -2 : -2 - Math.sqrt(q) * 3, -1]; }, (_t, u) => (u < -6 ? S.EDGE : S.STEEL)); a.slab(13, 19, 0.75, (t) => { const q = 19 - t; return [1, q < 0.4 ? 2 : 2 + Math.sqrt(q) * 3]; }, (_t, u) => (u > 6 ? S.EDGE : S.STEEL)); a.blade(18, 25, 1, { taper: 0.1 }); } },
  pricetag: { back: 4, len: 20, make(a) { a.rod(-3, 1, 0.75, S.RED); a.ball(-3.4, 0, 1.3, S.GOLD); a.rod(1.4, 1.4, 0.9, S.GOLD, -3, 3); a.m.disk(a.part, a.at(-0.6, 2.4), a.n, 2.4, 1, (_x, _y, _z, rr) => (rr > 0.6 ? S.GOLD : 0)); a.blade(2, 21, 1, { edge: S.EDGE, taper: 0.5, w1: 0.8 }); hang(a, 1.2, -3, (p) => { a.m.cap(a.part, p, add(p, [0, 0, -3]), 0.45, S.CORD, true); a.m.box(a.part, p[0] - 1.6, p[1] - 0.8, p[2] - 7, p[0] + 1.6, p[1] + 0.8, p[2] - 3, S.PAPER); }); } },
  ballast: { back: 6, len: 20, make(a) { a.rod(-5, 18, 1.05, S.DARK); a.m.disk(a.part, a.at(-6.4), a.n, 2, 1.2, (_x, _y, _z, rr) => (rr > 0.5 ? S.RUST : 0)); a.rod(4, 4, 0.9, S.WOOD, -3.6, 3.6); for (const s of [-1, 1]) { a.rod(19, 17, 1.15, S.DARK, 0, 3.4 * s); a.rod(17, 12.6, 1.05, S.DARK, 3.4 * s, 6 * s); a.slab(11, 14.6, 0.8, (t) => [s > 0 ? 6 - (t - 11) * 0.9 : -7.4, s > 0 ? 7.4 : -6 + (t - 11) * 0.9], S.RUST); } a.rod(-1, 9, 0.6, S.GREEN, -1.4, 1.4, 1, 1); } },
};
/** 柄の先から、まっすぐ下へ吊る物。 */
function hang(a: Arm, t: number, u: number, f: (p: V3) => void): void { f(a.at(t, u)); }
/** 弓。half は上下の長さ、deep は反り、recurve は先が外へ反り返る量。弦は warrior.ts が引いた手まで張る。 */
function bow(a: Arm, half: number, deep: number, recurve: number, o: { mat: number; tip?: number; rad?: number }): void {
  for (const s of [-1, 1]) { let p = [0, 0.4]; for (let i = 1; i <= 12; i++) { const q = i / 12, n = [q * half * s, 0.4 - deep * q * q + (q > 0.7 ? ((q - 0.7) / 0.3) ** 2 * recurve : 0)]; a.rod(p[0], n[0], (o.rad ?? 0.8) * (q > 0.8 ? 0.75 : 1), q > 0.8 ? (o.tip ?? o.mat) : o.mat, p[1], n[1]); p = n; } }
  a.rod(-1.8, 1.8, 1.15, S.HIDE, 0.4, 0.4);
}
/** 弦の両端（弓の座標）。 */
export function stringOf(id: string, o: V3, d: V3, edge: V3): [V3, V3] { const A = ARMS[id] ?? ARMS.bow0, a = new Arm(null as unknown as Model, Part.ItemL, o, d, edge), half = A.len, dip = { bow0: 3, bow1: 6, bow2: 5, bow3: 5.4, murder: 2.2, starfall: 2.2 }[id] ?? 3; return [a.at(half, -dip), a.at(-half, -dip)]; }

export function arm(m: Model, id: string, part: Part, o: V3, d: V3, edge: V3): void { (ARMS[id] ?? ARMS.sword1).make(new Arm(m, part, o, d, edge)); }

/** 剣に添える盾。等級ごとに、丸い板 → 鉄の丸盾 → 凧盾 → 角ばった大盾。 */
export function shield(m: Model, tier: number, part: Part, at: V3, facing: V3, field: number, arm?: string): void {
  const n = norm(facing), up = norm(cross(cross(n, [0, 0, 1]), n)), side = cross(up, n), c = add(at, mul(n, 1));
  if (arm === 'wellchain') {
    m.disk(part, c, n, 5.62, 1.85, (x, y, z, rr) => {
      const p: V3 = [x - c[0], y - c[1], z - c[2]], u = dot(p, side), v = dot(p, up);
      if (rr > 0.8) return rr > 0.91 ? S.STEEL : S.DARK;
      if (Math.abs(v) < 0.92) return Math.abs(u) > 2.7 ? S.BRONZE : S.DARK;
      return Math.abs(u) < 0.6 ? S.HIDE : Math.abs(u) > 2.36 ? S.WOOD : S.PALE;
    });
    const pin = add(c, mul(n, 1.24));
    m.disk(part, pin, n, 2.12, 1.53, (_x, _y, _z, rr) => rr < 0.39 ? S.DARK : S.BRONZE);
    for (let i = 0; i < 4; i++) {
      const link = add(pin, mul(up, -1.52 * i - 1.1));
      m.ell(part, link, i % 2 ? 0.73 : 1.19, 0.91, 1.21, i % 2 ? S.DARK : S.STEEL);
    }
    return;
  }
  if (tier === 0) { m.disk(part, c, n, 4.4, 1.7, (x, y, z, rr) => { const u = dot([x - c[0], y - c[1], z - c[2]], side); return rr > 0.86 ? S.CORD : rr < 0.24 ? S.DARK : Math.floor(u + 20) % 3 === 0 ? S.HIDE : S.WOOD; }); return; }
  const spec = tier === 1 ? { hw: 3.6, top: 4, bot: 5, pt: 0.5 } : tier === 2 ? { hw: 4, top: 4.6, bot: 7.4, pt: 0.8 } : { hw: 4.6, top: 6.4, bot: 6.6, pt: 0.22 };
  m.fill(part, add(c, [-9, -9, -9]), add(c, [9, 9, 9]), (x, y, z) => {
    const d: V3 = [x - c[0], y - c[1], z - c[2]], v = dot(d, up), u = dot(d, side), k = dot(d, n) + (u * u) * 0.04;
    if (Math.abs(k) > 1 || v > spec.top || v < -spec.bot) return 0;
    const q = v < 0 ? -v / spec.bot : 0, hw = spec.hw * (1 - (tier === 3 ? (q > 0.8 ? (q - 0.8) * 4 : 0) : q ** (1 / spec.pt) * 0.94)) - (tier === 3 && v > spec.top - 1.4 ? 1.2 : 0); if (Math.abs(u) > hw) return 0;
    if (k < -0.2) return S.HIDE;
    if (Math.abs(u) > hw - 1 || v > spec.top - 1 || v < -spec.bot + 1.2) return tier === 3 ? S.GOLD : S.STEEL;
    if (tier === 1) return Math.hypot(u, v) < 1.5 ? S.EDGE : Math.abs(u) < 0.6 ? S.DARK : field;
    if (tier === 2) return Math.abs(u) < 0.7 || Math.abs(v - 1) < 0.7 ? S.BONE : field;
    const r = Math.hypot(u, v), an = Math.atan2(v, u); return r < 1.6 ? S.EDGE : r < 4 && Math.cos(an * 8) > 0.3 ? S.GOLD : S.CLOTH;
  });
}
export { ramp };
