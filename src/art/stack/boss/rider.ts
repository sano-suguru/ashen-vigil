// 橋を焼いた騎手（崩れた大橋）。渡し終えたら火をかけよという誓文を守り、最後に橋へ火を放って、その火に巻かれた（story.ts）。
// 輪郭：首を背けて手綱に逆らう葦毛と、鉄の籠に火を入れた長い竿。鞍の後ろには火薬の樽。馬の後ろ半分は焼けて、あばらに熾が残る。
// 手綱は騎手の手に縫い付けてあり、馬の口まで張り詰めている。
import { Part, add, hsh, lerp3, type Model, type V3 } from '../kit';
import { ARM_MATS, Arm, S } from '../arms';
import { R, type BossArt } from './body';

const COAT = 32, DAPPLE = 33, CHAR = 34, CHAR2 = 35, RIB = 36, EMBER = 37, MANE = 38, HOOF = 39, EYE = 40, VOID = 41, COAT2 = 42, CLOAK = 43, CLOAK2 = 44, MASK = 45, THREAD = 46, HAT = 47, STRAP = 48;
const mats = ARM_MATS.slice();
mats[COAT] = { r: R(0xb9b6b0, 0x8d8b89, 0x605f61, 0x3b3a3f) }; mats[DAPPLE] = { r: R(0x92908e, 0x6c6b6d, 0x49484c, 0x2e2d32) }; mats[CHAR] = { r: R(0x4a413b, 0x302a27, 0x1e1a19, 0x121011) }; mats[CHAR2] = { r: R(0x5e4638, 0x3f2f27, 0x281e1b, 0x181213) };
mats[RIB] = { r: R(0xc8b897, 0x9c8d70, 0x6a5f4c, 0x40392f) }; mats[EMBER] = { r: R(0xffa04a, 0xff7a2c, 0xe0541c, 0xa83412), flat: 0xff7e30, glow: true }; mats[MANE] = { r: R(0x57504c, 0x3a3533, 0x252223, 0x171517) }; mats[HOOF] = { r: R(0x3f3732, 0x2c2623, 0x1d1918, 0x110f0f) };
mats[EYE] = { r: R(0xffd08a, 0xffd08a, 0xffd08a, 0xffd08a), flat: 0xffc070, glow: true }; mats[VOID] = { r: R(0x0a0909, 0x0a0909, 0x0a0909, 0x0a0909), flat: 0x0a0909 }; mats[COAT2] = { r: R(0x3c4a4a, 0x2a3536, 0x1b2425, 0x111718) };
mats[CLOAK] = { r: R(0x6d3a26, 0x4e2a1d, 0x331c15, 0x1f120f) }; mats[CLOAK2] = { r: R(0x3a2822, 0x281c19, 0x1a1312, 0x100c0c) }; mats[MASK] = { r: R(0xc2b290, 0x94866a, 0x635947, 0x3d372d) }; mats[THREAD] = { r: R(0xb03a2c, 0x852a22, 0x561c19, 0x351212) }; mats[HAT] = { r: R(0x868a8c, 0x5f6468, 0x3f4349, 0x26292e) }; mats[STRAP] = { r: R(0x6a4a34, 0x4c3526, 0x32231a, 0x1f1611) };

/** 前足・後足の先（右・左）、体の傾き（前が上がると正）、首と竿。 */
interface Ride { pitch: number; sink: number; fr: V3; fl: V3; hr: V3; hl: V3; neck: number; head: number; turn: number; lean: number; hand: V3; dir: V3; left: V3; blow: number }
const feet = { fr: [-3.2, 9.6, 0], fl: [3.2, 10.6, 0], hr: [-3.4, -10.4, 0], hl: [3.4, -9.2, 0] } as const;
// 竿立ち。手綱を絞って腰を落とし、前脚を交互に掻く。体を戻すより一拍遅れて竿が下がる。
const rear: Partial<Ride>[] = [
  { pitch: 0.04, sink: 2.1, neck: 0.19, head: -0.18, lean: -0.11, left: [3.4, 4, 30], hand: [-7.8, 1, 31], dir: [-0.42, 0.27, 0.88] },
  { pitch: 0.28, sink: 1.5, fr: [-3.2, 12, 6], fl: [3.2, 15.6, 8.6], hr: [-4, -7.6, 0], hl: [4, -10, 0],
    neck: 0.08, head: 0.12, turn: 0.71, lean: 0.26, hand: [-8.6, 1.7, 35], dir: [-0.41, -0.04, 0.91], left: [4, 3.8, 34] },
  { pitch: 0.54, sink: 0.3, fr: [-3.2, 12.2, 18.5], fl: [3.2, 14.9, 13.1], hr: [-4, -7.6, 0], hl: [4, -10, 0],
    neck: 0.09, head: 0.33, turn: 0.85, lean: 0.43, hand: [-8.6, 1.1, 39], dir: [-0.36, -0.23, 0.92], left: [3.4, 3.2, 36.8] },
  { pitch: 0.72, fr: [-3.2, 13.9, 21], fl: [3.2, 12.6, 25], hr: [-4, -7.6, 0], hl: [4, -10, 0],
    neck: 0.1, head: 0.5, turn: 0.9, lean: 0.5, hand: [-8.6, -1, 42], dir: [-0.3, -0.4, 0.95], left: [3.4, 1.2, 38] },
  { pitch: 0.65, fr: [-3.6, 12.3, 22.5], fl: [3.4, 15.6, 17.7], hr: [-4, -7.6, 0], hl: [4, -10, 0],
    neck: 0.18, head: 0.16, turn: 0.64, lean: 0.55, hand: [-9.5, -0.3, 39], dir: [-0.52, 0.08, 0.85], left: [3.5, 3.7, 36.3], blow: 1.6 },
  { pitch: 0.31, sink: 0.8, fr: [-3.6, 15.9, 8.3], fl: [3.4, 15, 5.3], hr: [-4, -7.6, 0], hl: [4, -10, 0],
    neck: 0.34, head: -0.03, turn: 0.51, lean: 0.54, hand: [-9.1, 4, 34], dir: [-0.42, 0.68, 0.54], left: [3.9, 6, 32], blow: 2.3 },
  { pitch: -0.09, sink: 1.4, fr: [-3.4, 12.6, 0], fl: [3.4, 13.6, 0], neck: 0.46, head: -0.16, turn: 0.3, lean: 0.46,
    hand: [-8, 7, 28.3], dir: [-0.21, 0.97, -0.17], left: [3.6, 7, 26], blow: 3 },
  { pitch: -0.18, sink: 2.9, fr: [-3.4, 12.6, 0], fl: [3.4, 13.6, 0], neck: 0.51, head: -0.4, turn: 0.2, lean: 0.69,
    hand: [-6, 8, 25], dir: [-0.19, 0.84, -0.47], left: [3.7, 8.9, 24.6], blow: 2.1 },
  { pitch: -0.05, sink: 0.7, fr: [-3.4, 12.6, 0], fl: [3.4, 13.6, 0], neck: 0.24, head: -0.24, turn: 0.47, lean: 0.25,
    hand: [-8, 6, 30.6], dir: [-0.4, 0.86, 0.34], left: [3.4, 7, 29.4], blow: 1.25 },
];
function pose(p: string, f: number): Ride {
  const g: Ride = { pitch: 0, sink: 0, fr: [...feet.fr], fl: [...feet.fl], hr: [...feet.hr], hl: [...feet.hl], neck: 0, head: 0, turn: 0.5, lean: 0.05, hand: [-8, 2, 32], dir: [-0.24, 0.36, 0.9], left: [3.4, 6.4, 31], blow: 1 };
  const set = (q: Partial<Ride>): Ride => Object.assign(g, q);
  const gait = (len: number, lift: number, off: readonly number[]): void => { (['fr', 'fl', 'hr', 'hl'] as const).forEach((k, i) => { const a = ((f / 4) + off[i]) * 6.2832; g[k] = [feet[k][0], feet[k][1] + Math.sin(a) * len, Math.max(0, Math.cos(a)) * lift]; }); };
  switch (p) {
    case 'run': { gait(8.6, 5.4, [0, 0.12, 0.5, 0.62]); const s = Math.sin((f / 4) * 6.2832); return set({ pitch: s * 0.13, sink: -Math.abs(s) * 1.4, neck: 0.42, head: -0.3, turn: 0.18, lean: 0.55, hand: [-7.4, 6, 29], dir: [-0.1, 0.99, -0.06], left: [2.6, 9.6, 30], blow: 3 }); }
    // 竿を後ろへ引き、火の籠で大きく薙ぐ。
    case 'attack': return set([{ turn: 0.6, lean: -0.1, hand: [-9, -1, 33], dir: [-0.8, -0.44, 0.4] }, { turn: 0.8, lean: -0.2, hand: [-8.4, -4.6, 34], dir: [-0.5, -0.8, 0.34], sink: 1 }, { turn: 0.2, lean: 0.4, hand: [-4, 9, 28], dir: [0.12, 0.96, -0.24], blow: 3 }, { turn: -0.2, lean: 0.3, hand: [5, 7.4, 28], dir: [0.9, 0.34, -0.28], blow: 2 }][f] as Partial<Ride>);
    case 'rear': return set(rear[f]);
    // 高く立って、両の前足を踏み下ろす。
    case 'stomp': return f < 2 ? set({ pitch: [0.5, 0.92][f], fr: [-2.6, 9 + f * 2, 17 + f * 9], fl: [2.6, 9.6 + f * 2, 18 + f * 9], hr: [-4.6, -7, 0], hl: [4.6, -7.6, 0], neck: -0.1, head: 0.7, turn: 0.3, lean: 0.74, hand: [-9, 3, 38 + f * 5], dir: [-0.95, 0.1, 0.3] }) : set({ pitch: -0.3, sink: 2.6 + (f - 2) * 0.6, fr: [-4.6, 10.6, 0], fl: [4.6, 10.6, 0], neck: 0.5, head: -0.5, turn: 0, lean: 0.2, hand: [-10, 3, 29], dir: [-0.9, 0.3, 0.32], blow: 3 });
    case 'guard': return set({ turn: 0.9, hand: [-7, 4, 31], dir: [0.5, 0.5, 0.72] });
    // 前脚が折れ、鞍から左へずり落ちる。手綱だけ離れない。
    case 'down': return set(f
      ? { pitch: -0.25, sink: 8, neck: -0.5, head: -0.2, lean: 0.71, hand: [-18, 9, 6], left: [-6, 14, 10], fr: [-6, 14, 0], fl: [13, 9, 0], hr: [-1, -12, 0], hl: [10, -13, 0], dir: [-0.26, 0.93, -0.2] }
      : { pitch: -0.18, sink: 4, neck: -0.23, head: -0.87, lean: 0.42, hand: [-13, 4, 24], left: [2, 10, 24], fr: [-6, 13, 0], fl: [8, 14, 0], hr: [-3, -14, 0], hl: [5, -13, 0] });
    case 'stagger': return set({ pitch: 0.12 - f * 0.18, sink: 3 + f * 1.6, fr: [-6, 8, 0], fl: [6.4, 9.4, 0], hr: [-6, -9, 0], hl: [5.6, -10.6, 0], neck: 0.5, head: -0.7, turn: 1.1, lean: -0.5 - f * 0.1, hand: [-11, -4, 28], dir: [-0.7, -0.3, -0.6], left: [4, 5, 32] });
    default: gait(4.2, 2.6, [0, 0.5, 0.75, 0.25]); return set({ sink: Math.abs(Math.sin((f / 4) * 6.2832)) * 0.5, head: Math.sin((f / 4) * 6.2832) * 0.08 });
  }
}
const mid = (a: V3, b: V3, o: V3): V3 => add(lerp3(a, b, 0.5), o);
/** 竿の先の、火を入れた鉄の籠。 */
function fire(a: Arm, t: number, blow: number, lit: boolean): void {
  a.ball(t, 0, 2.5, S.DARK); for (let i = 0; i < 6; i++) { const q = i * 1.0472, u = Math.cos(q), v = Math.sin(q); a.rod(t - 2.4, t + 3.4, 0.5, S.RUST, u * 1.6, u * 3.2, v * 1.6, v * 3.2); } a.ball(t + 1, 0, 2, EMBER); if (!lit) return;
  const p = a.at(t + 2); for (let i = 0; i < 6; i++) { const q = i * 1.9, k = 1 - i / 7; a.m.ell(a.part, [p[0] + Math.sin(q) * 1 - a.d[0] * i * blow * 0.7, p[1] - a.d[1] * i * blow * 0.7 + Math.cos(q) * 0.8, p[2] + i * 1.5], 1.9 * k, 1.9 * k, 2 * k, i < 3 ? S.FLAME : S.HOT); }
}
/** 騎手。q は鞍の上の点、up は背骨の向き。 */
function man(m: Model, g: Ride, seat: V3, bit: V3 | null, lying = false): void {
  const L = g.lean, at = (x: number, y: number, z: number): V3 => (lying ? [seat[0] + z, seat[1] + x * 0.9, seat[2] + 2.2 + y * 0.5] : [seat[0] + x, seat[1] + y * Math.cos(L) + z * Math.sin(L), seat[2] - y * Math.sin(L) + z * Math.cos(L)]);
  // 焦げた外套。裾は後ろへ流れる。
  m.cap(Part.Body, at(0, 0, 0.6), at(0, 0.4, 6.4), 3.3, (_x, y, z) => (hsh(y, z, 0, 3) < 0.2 ? CLOAK2 : COAT2)); for (const s of [-1, 1]) { m.ell(Part.Body, at(s * 3.2, 0, 8), 2.3, 2.2, 2.2, CLOAK); }
  m.cap(Part.Body, at(0, 0.2, 7.2), at(0, 0.3, 8.8), 3, CLOAK); if (!lying) for (let i = 0; i < 9; i++) { const w = i / 8, c = at(0, -2.4 - w * 2.6 * g.blow, 7.6 - w * 11); m.fill(Part.Extra, [c[0] - 5, c[1] - 1.2, c[2] - 1.4], [c[0] + 5, c[1] + 1.2, c[2] + 1.4], (x, y, z) => { if (Math.abs(x - c[0]) > 3 + w * 1.8 || Math.abs(y - c[1] - Math.abs(x) * 0.16) > 0.8 || w > 0.7 && hsh(x, 0, 0, 5) < (w - 0.6) * 1.8) return 0; return w > 0.82 && hsh(x, y, z, 6) < 0.25 ? EMBER : hsh(x, 0, z, 4) < 0.15 + w * 0.5 ? CLOAK2 : CLOAK; }, true); }
  // 帯に火薬庫の鍵。
  m.cap(Part.Extra, at(1.8, 3.2, 1.6), at(2, 3.7, -1.4), 0.5, S.GOLD); m.ell(Part.Extra, at(1.8, 3.3, 2), 1, 0.6, 1, S.GOLD);
  // 頭：煤除けの布を巻いた顔と、つばの広い鉄の帽子。
  const h = at(0, 1, 12.5); m.ell(Part.Head, h, 2.4, 2.4, 2.7, (_x, _y, z) => (z < h[2] - 0.3 ? (Math.floor(z * 1.2) % 2 ? MASK : STRAP) : z > h[2] + 1.6 ? HAT : VOID)); m.fill(Part.Head, [h[0] - 5, h[1] - 5, h[2] + 1], [h[0] + 5, h[1] + 5, h[2] + 5], (x, y, z) => { const r = Math.hypot(x - h[0], y - h[1]), q = z - h[2]; return q < 2.5 && q > 1.7 - r * 0.08 && r < 3.7 && r > 2 ? HAT : q >= 1.9 && r * r + (q - 1.9) ** 2 < 6.6 ? (Math.abs(x - h[0]) < 0.4 ? S.DARK : HAT) : 0; }); for (const s of [-1, 1]) m.feature([h[0] + s * 0.95, h[1] + 2.4, h[2] + 0.7], [0, 1, 0], EYE, false);
  // 腕と、手綱を縫い付けた手。
  for (const s of [-1, 1] as const) { const sh = at(s * 3.8, 0.4, 7.8), hd = lying ? at(s * 6.4, 3, 6 + s * 5) : s < 0 ? g.hand : g.left, part = s < 0 ? Part.ArmR : Part.ArmL, el = mid(sh, hd, [s * 1.8, -1.2, -1.6]); m.cap(part, sh, el, 1.7, COAT2); m.cap(part, el, hd, 1.5, CHAR2); m.ell(part, hd, 1.6, 1.6, 1.6, MASK); for (let i = 0; i < 3; i++) m.ell(Part.Extra, add(hd, [s * (i - 1) * 0.9, 1.3, 0.7 - i * 0.5]), 0.5, 0.5, 0.5, THREAD);
    if (bit) for (let i = 0; i < 10; i++) m.cap(Part.Extra, lerp3(hd, add(bit, [s * 1.4, 0, 0]), i / 10), lerp3(hd, add(bit, [s * 1.4, 0, 0]), (i + 1) / 10), 0.55, i < 2 ? THREAD : STRAP, true); }
}
/** 胴の色：前は葦毛の斑、腰から後ろは焼けて、割れ目に熾が残る。 */
const hide = (y: number, x: number, z: number): number => { const b = y + (hsh(x * 0.4, 0, z * 0.4, 8) - 0.5) * 6; if (b < -4) return hsh(x, y, z, 9) < 0.07 ? EMBER : hsh(x * 0.5, y * 0.5, z * 0.5, 2) < 0.3 ? CHAR2 : CHAR; if (b < -2.4) return CHAR2; return hsh(x * 0.55, y * 0.55, z * 0.55, 4) < 0.3 ? DAPPLE : COAT; };

export const RIDER: BossArt = {
  r: 1.95, half: 36, height: 72, mats, n: { walk: 4, attack: 4, rear: rear.length, stomp: 4, run: 4, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const lying = p === 'down' && f === 2, g = pose(lying ? 'guard' : p, f);
    if (lying) { // 馬は横倒しに。騎手は手綱でつながれたまま、その脇に落ちている。
      m.fill(Part.Body, [-7, -13, 0], [7, 11, 10], (x, y, z) => (x / 6.4) ** 2 + ((y + 1) / 11.6) ** 2 + ((z - 4) / 5) ** 2 < 1 ? hide(y, x, z) : 0); m.cap(Part.Head, [-1, 9, 4], [-6, 15.6, 3], 2.7, COAT); m.cap(Part.Head, [-6, 15.6, 3], [-11, 19, 2.2], 1.9, (x, y, z) => (hsh(x, y, z) < 0.2 ? DAPPLE : COAT)); m.ell(Part.Head, [-11.6, 19.4, 2.2], 1.6, 1.6, 1.6, DAPPLE); m.cap(Part.Extra, [2, 10, 5], [-5, 17.4, 4.4], 1.1, MANE);
      for (const [y, k] of [[7, 0], [4.6, 1], [-8, 2], [-10.6, 3]] as const) { const part = k % 2 ? Part.LegL : Part.LegR, a: V3 = [4, y, 3 + (k % 2) * 2.4], b: V3 = [12, y + (k < 2 ? 3 : -2), 2 + (k % 2) * 2], c: V3 = [18, y + (k < 2 ? -0.6 : 2.6), 1.4]; m.cap(part, a, b, 1.9, k < 2 ? COAT : CHAR); m.cap(part, b, c, 1.2, k < 2 ? DAPPLE : CHAR); m.ell(part, c, 1.6, 1.6, 1.4, HOOF); } for (let i = 0; i < 4; i++) m.cap(Part.Extra, [-2 + i * 0.3, -3 - i * 2, 9], [4.4, -3 - i * 2, 6.4], 0.6, RIB, true);
      man(m, g, [-16, 2, 0], null, true); for (let i = 0; i < 8; i++) m.cap(Part.Extra, lerp3([-8, 6, 1], [-10, 17, 2], i / 8), lerp3([-8, 6, 1], [-10, 17, 2], (i + 1) / 8), 0.55, STRAP, true); const a = new Arm(m, Part.ItemR, [-20, -9, 1.6], [1, -0.24, 0], [0, 0, 1]); a.rod(-6, 20, 0.8, S.WOOD); fire(a, 23, 0, false); return;
    }
    const c = Math.cos(g.pitch), s = Math.sin(g.pitch), piv: V3 = [0, -8, 18], T = (q: V3): V3 => { const y = q[1] - piv[1], z = q[2] - piv[2]; return [q[0], piv[1] + y * c - z * s, piv[2] + y * s + z * c - g.sink]; }, Ti = (x: number, y: number, z: number): V3 => { const Y = y - piv[1], Z = z + g.sink - piv[2]; return [x, piv[1] + Y * c + Z * s, piv[2] - Y * s + Z * c]; };
    // 胴。あばらの浮いた脇腹。
    m.fill(Part.Body, [-9, -20, 4], [9, 18, 58], (x, y, z) => { const q = Ti(x, y, z), k = (q[1] + 12) / 23; if (k < 0 || k > 1) return 0; const w = 4.9 + Math.sin(k * 3.1) * 0.7 - (Math.abs(k - 0.45) < 0.16 ? 0.7 : 0), h = 5.2 + Math.sin(k * 3.1) * 0.9, zc = 20.6 + (k > 0.7 ? (k - 0.7) * 5 : 0), e = Math.min(1, Math.min(k, 1 - k) * 5 + 0.34); const d = (q[0] / (w * e ** 0.5)) ** 2 + ((q[2] - zc) / (h * e ** 0.5)) ** 2; if (d > 1) return 0; const rib = Math.abs(((q[1] + 40) % 2.1) - 1.05) < 0.5 && q[1] < 2 && q[1] > -7 && Math.abs(q[0]) > 3.2 && q[2] < 22.6 && q[2] > 16.6; return rib ? (q[1] < -2 ? RIB : COAT) : q[1] < -2 && q[1] > -7 && Math.abs(q[0]) > 3.4 && q[2] < 22 && q[2] > 17 ? (hsh(x, y, z, 1) < 0.34 ? EMBER : VOID) : hide(q[1], q[0], q[2]); });
    // 脚。前は葦毛、後ろは焼けて細い。
    for (const [k, sx, ft] of [[0, -1, g.fr], [1, 1, g.fl], [2, -1, g.hr], [3, 1, g.hl]] as const) {
      const fore = k < 2, part = sx < 0 ? Part.LegR : Part.LegL, top = T([sx * 3.4, fore ? 8.4 : -9, 19]), kn = mid(top, ft, fore ? [0, 1.8 + ft[2] * 0.12, 0.6 + ft[2] * 0.1] : [0, 1.6, 1]), hock: V3 = fore ? add(ft, [0, 0.2, 3]) : [ft[0], ft[1] - 1.6, ft[2] + 6.6], a = fore ? COAT : CHAR, b = fore ? DAPPLE : CHAR2;
      m.ell(part, top, 2.7, 3.2, 4, a); m.cap(part, top, kn, fore ? 2.1 : 2.4, a); m.cap(part, kn, hock, 1.4, b); m.cap(part, hock, add(ft, [0, 0, 1.6]), 1.2, fore ? b : CHAR); m.cap(part, add(ft, [0, 0.2, 2]), add(ft, [0, 0.6, 0.6]), 1.7, HOOF); if (!fore) m.feature([ft[0], ft[1] + 1.4, ft[2] + 4], [0, 1, 0], EMBER, false);
    }
    // 首と頭。手綱に逆らって、横へ背ける。
    const n0 = T([0, 9.6, 23]), sw = Math.sin(g.turn), up: V3 = [sw * 2.4, 5.4 + g.neck * 6, 9.6 - g.neck * 8], n1 = add(n0, [up[0], up[1] * c - up[2] * s * 0.6, up[2] * c + up[1] * s * 0.6]), hd: V3 = [sw * 5.6, 5.4 * Math.cos(g.turn) + 1, -3.6 + g.head * 6], mz = add(n1, hd);
    m.cap(Part.Head, n0, n1, 3.2, (x, y, z) => (hsh(x * 0.55, y * 0.55, z * 0.55, 4) < 0.26 ? DAPPLE : COAT)); m.ell(Part.Head, n0, 3.6, 3.4, 4.4, COAT); m.ell(Part.Head, n1, 2.7, 2.9, 2.9, COAT); m.cap(Part.Head, n1, lerp3(n1, mz, 0.6), 2.3, COAT); m.cap(Part.Head, lerp3(n1, mz, 0.6), mz, 1.8, DAPPLE); m.ell(Part.Head, mz, 1.9, 1.9, 1.8, MANE);
    const fd = Math.hypot(hd[0], hd[1]) || 1, side: V3 = [hd[1] / fd, -hd[0] / fd, 0]; for (const e of [-1, 1]) { const o = add(lerp3(n1, mz, 0.24), [side[0] * e * 2.2, side[1] * e * 2.2, 0.9]); m.ell(Part.Head, o, 0.8, 0.8, 0.8, VOID); m.feature(add(o, [side[0] * e * 0.5, side[1] * e * 0.5, 0]), [side[0] * e * 0.8 + (hd[0] / fd) * 0.6, side[1] * e * 0.8 + (hd[1] / fd) * 0.6, 0], EYE, false); m.cap(Part.Head, add(n1, [side[0] * e * 1.4, side[1] * e * 1.4, 2]), add(n1, [side[0] * e * 2.4 - hd[0] * 0.24, side[1] * e * 2.4 - hd[1] * 0.24, 4]), 0.7, DAPPLE, true); }
    for (const t of [0.42, 0.78]) { const q = lerp3(n1, mz, t), r = t < 0.5 ? 2.6 : 2.1; m.fill(Part.Extra, [q[0] - 3, q[1] - 3, q[2] - 3], [q[0] + 3, q[1] + 3, q[2] + 3], (x, y, z) => { const a = ((x - q[0]) * hd[0] + (y - q[1]) * hd[1] + (z - q[2]) * hd[2]) / Math.hypot(...hd); return Math.abs(a) < 0.5 && Math.hypot(x - q[0], y - q[1], z - q[2]) < r + 0.1 ? STRAP : 0; }, true); }
    // たてがみは焼け縮れ、先に火が残る。
    for (let i = 0; i < 9; i++) { const q = lerp3(n0, n1, i / 8), h = 2.2 + hsh(i, 0, 0, 3) * 2.4; m.cap(Part.Extra, add(q, [-sw * 0.6, -2.6, 1]), add(q, [-sw * 1.4, -3.4 - h * 0.7 * g.blow * 0.6, 1.4 + h]), 0.9, i % 4 === 1 ? EMBER : MANE, true); }
    for (let i = 0; i < 6; i++) { const b = T([0, -12.6, 23]); m.cap(Part.Extra, add(b, [0, -i * (0.6 + g.blow * 0.6), 0.6 - i * 1.9 + i * g.blow * 0.36]), add(b, [Math.sin(i) * 0.6, -(i + 1) * (0.6 + g.blow * 0.6), 0.6 - (i + 1) * 1.9 + i * g.blow * 0.36]), 1.3 - i * 0.12, i > 3 ? EMBER : MANE); }
    // 鞍、焦げた馬衣、火薬の樽。
    { m.fill(Part.Extra, [-8, -14, 8], [8, 14, 54], (x, y, z) => { const q = Ti(x, y, z); if (q[1] < -6 || q[1] > 5 || q[2] < 14.6 + hsh(q[1], 0, 0, 3) * 2.4) return 0; const d = (q[0] / 5.9) ** 2 + ((q[2] - 20.8) / 6.6) ** 2; return d > 1 || d < 0.74 ? 0 : Math.abs(q[2] - 17.4) < 0.5 ? S.PALE : q[1] < -4 ? CLOAK2 : CLOAK; }); m.cap(Part.Extra, T([0, -4.6, 27.4]), T([0, 2.6, 26.8]), 2.6, S.HIDE); }
    for (const e of [-1, 1]) { const a = T([e * 6.4, -11.4, 23.4]), b = T([e * 6.4, -4.6, 23.4]); m.cap(Part.Extra, a, b, 2.7, (_x, _y, _z, t) => (Math.abs(t - 0.2) < 0.08 || Math.abs(t - 0.8) < 0.08 ? S.DARK : t < 0.02 ? S.HIDE : hsh(t * 3, e, 0, 2) < 0.3 ? S.HIDE : S.WOOD)); m.cap(Part.Extra, add(a, [0, -2.6, 0]), add(a, [e * 0.6, -5, 1.6]), 0.55, S.CORD, true); m.feature(add(a, [e * 0.6, -5.4, 1.8]), [0, -1, 0], EMBER, false); }
    // 騎手の脚と体。
    const seat = p === 'down' ? T(f ? [-11, 2.5, 23] : [-4, -0.3, 28]) : T([0, -1.4, 28.4]); for (const e of [-1, 1] as const) { const a = add(seat, [e * 2.4, 0.4, 0]), k = T([e * 6.6, 3.8, 24]), t = T([e * 6.8, 1.6, 16.4]); m.cap(e < 0 ? Part.LegR : Part.LegL, a, k, 2, COAT2); m.cap(e < 0 ? Part.LegR : Part.LegL, k, t, 1.6, STRAP); m.cap(e < 0 ? Part.LegR : Part.LegL, t, add(t, [0, 2.6, 0]), 1.4, HOOF); }
    man(m, g, seat, mz);
    // 竿の火。
    const a = new Arm(m, Part.ItemR, g.hand, g.dir, [0, 0, 1]); a.rod(-9, 20, 0.85, S.WOOD); a.rod(12, 20, 1.05, S.DARK); a.ball(-9, 0, 1.2, S.RUST); fire(a, 22, p === 'run' ? 1.3 : g.blow > 2 ? 0.9 : 0.3, true); if (p === 'attack' && f > 1) m.ell(Part.ArmL, a.at(-6), 1.6, 1.6, 1.6, MASK);
  },
};
