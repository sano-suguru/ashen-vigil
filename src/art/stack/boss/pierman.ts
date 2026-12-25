// 橋脚の人柱（崩れた大橋の橋脚の内）。生きたまま石に積まれ、上を渡る荷車を数え続けた（story.ts：柱に入れる者一人、払いなし）。
// 輪郭：歩く橋脚そのもの。両の肩から迫石の起こりが弧を描いて張り出し、頭の代わりに、壊れた橋の路面と荷車の輪を載せている。
// 足は橋脚を支えていた杭の束。水切りの角が縦に割れ、その奥に中の男がいる。細い腕だけが外へ出て、弁当の包みを離さない。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, Arm, S, norm } from '../arms';
import { Body, R, reel, rig, type BossArt, type Rig } from './body';

const ST = 32, ST2 = 33, ST3 = 34, JOINT = 35, MOSS = 36, MOSS2 = 37, MUD = 38, PILE = 39, PILE2 = 40, SKIN = 41, SKIN2 = 42, VOID = 43, EYE = 44, CLOTH = 45, CLOTH2 = 46, SHELL = 47, WET = 48, PAVE = 49, WATER = 50, WATER2 = 51, FOAM = 52;
const mats = ARM_MATS.slice();
mats[ST] = { r: R(0xb0ab9c, 0x86827a, 0x5a5857, 0x37373a) }; mats[ST2] = { r: R(0x98958c, 0x726f6b, 0x4c4b4c, 0x2f2f33) }; mats[ST3] = { r: R(0xc2b9a2, 0x968e7e, 0x656059, 0x3f3d3b) }; mats[JOINT] = { r: R(0x4c4843, 0x393633, 0x272626, 0x19191a) };
mats[MOSS] = { r: R(0x7d9150, 0x5a6c3c, 0x3b482b, 0x242c1d) }; mats[MOSS2] = { r: R(0x4f6b52, 0x3a503f, 0x27362d, 0x18211d) }; mats[MUD] = { r: R(0x6a5a48, 0x4d4236, 0x342d27, 0x201d1a) }; mats[PILE] = { r: R(0x6f5a45, 0x514233, 0x372e26, 0x221d1a) }; mats[PILE2] = { r: R(0x574939, 0x40362b, 0x2b2520, 0x1a1715) };
mats[SKIN] = { r: R(0xd8cdb6, 0xaea390, 0x787066, 0x494543) }; mats[SKIN2] = { r: R(0xa59b88, 0x7d7568, 0x55504a, 0x343231) }; mats[VOID] = { r: R(0x0b0c0e, 0x0b0c0e, 0x0b0c0e, 0x0b0c0e), flat: 0x0b0c0e }; mats[EYE] = { r: R(0x9fe4e8, 0x9fe4e8, 0x9fe4e8, 0x9fe4e8), flat: 0xa8eef0, glow: true };
mats[CLOTH] = { r: R(0xb8563e, 0x883c2d, 0x592821, 0x351a18) }; mats[CLOTH2] = { r: R(0xe6d8b4, 0xb8aa8a, 0x7d735f, 0x4b463c) }; mats[SHELL] = { r: R(0x7c86a0, 0x555e78, 0x373d50, 0x222633) }; mats[WET] = { r: R(0x6b7478, 0x4d5559, 0x343a3e, 0x202427) }; mats[PAVE] = { r: R(0xa39a86, 0x7a7365, 0x514c45, 0x31302e) };
mats[WATER] = { r: R(0x7fa4ae, 0x587d89, 0x3b5862, 0x24383f) }; mats[WATER2] = { r: R(0x628894, 0x436570, 0x2d4750, 0x1b2d34) }; mats[FOAM] = { r: R(0xe2ecec, 0xb2c6c8, 0x7c9296, 0x4c5c60) };

const mod = (v: number, n: number): number => ((v % n) + n) % n;
/** 切石積み。u は面に沿った横、z は高さ。濡れた裾ほど苔と貝が付く。 */
function ashlar(u: number, z: number, s: number, x = u, y = 0): number {
  const c = Math.floor(z / 4), w = 5.6, q = u + (mod(c, 2) ? 2.8 : 0) + s, i = Math.floor(q / w); if (mod(z, 4) < 0.55 || mod(q, w) < 0.5) return z < 20 && hsh(i, c, s, 4) < 0.5 ? MOSS2 : JOINT;
  const low = Math.max(0, (22 - z) / 16), h = hsh(x * 0.5, y * 0.5 + s, z * 0.5, 3); if (h < low * 0.42) return h < low * 0.2 ? MOSS2 : MOSS; if (z < 15 && hsh(x, y, z, 8) < 0.1) return SHELL; const k = hsh(i, c, s, 6); return z < 13 ? WET : k < 0.3 ? ST2 : k > 0.78 ? ST3 : ST;
}
interface Pull { g: Rig; /** 割れ目の開き。 */ gape: number; /** 中の男の腕の伸び。 */ reach: V3; /** 路面の持ち上がり。 */ lift: number; tilt: number }
function pose(p: string, f: number): Pull {
  const o = (g: Rig, gape = 1, reach: V3 = [3.4, 12, 19.4], lift = 0, tilt = 0): Pull => ({ g, gape, reach, lift, tilt });
  switch (p) {
    // 右の石の腕を振り上げ、地を打つ。
    case 'attack': { const g = rig({ drop: [0, -0.6, 1.6, 1.8][f], twist: [-0.16, -0.3, 0.24, 0.2][f], lean: [-0.06, -0.18, 0.24, 0.2][f], footL: [6, [1, 1.6, 3, 3][f], 0], footR: [-6, -1, 0], handR: ([[-20, 0, 26], [-17, -3, 41], [-9, 17, 6], [-9.6, 16, 5]] as V3[])[f], handL: ([[19, 5, 15], [19, 6, 18], [18, -2, 13], [18, 0, 13]] as V3[])[f] }); return o(g, [1, 1.2, 1, 1][f]); }
    // 両腕を合わせ、体ごと前へのし掛かる。
    case 'slam': { const g = rig({ drop: [0, -1, 3, 3.4][f], lean: [-0.12, -0.26, 0.42, 0.44][f], footL: [6.4, 3, 0], footR: [-6.4, -2, 0], handR: ([[-15, 3, 34], [-9, -1, 46], [-6, 19, 5], [-7, 18.4, 4.6]] as V3[])[f], handL: ([[15, 3, 34], [9, -1, 46], [6, 19, 5], [7, 18.4, 4.6]] as V3[])[f] }); return o(g, [1, 1.3, 1, 1][f], [3, 10, 20]); }
    // 頭上の路面を両手で押し上げ、また肩へ落とす。石が降る。
    case 'heave': { const g = rig({ drop: [1.4, -0.8, 2.6, 2.2][f], lean: [0.04, -0.06, 0.08, 0.06][f], footL: [7, 1, 0], footR: [-7, 0, 0], handR: ([[-15, 3, 38], [-14, 2, 50], [-16, 5, 37], [-17, 5, 33]] as V3[])[f], handL: ([[15, 3, 38], [14, 2, 50], [16, 5, 37], [17, 5, 33]] as V3[])[f] }); return o(g, [1, 1.5, 0.9, 1][f], [3.4, 11, 18], [0, 7, 0, 0][f], [0, 0.05, -0.05, 0][f]); }
    // 両手で割れ目を押し開く。溜まった川の水が吐き出される。
    case 'guard': return o(rig({ drop: 0.6, lean: -0.1, footL: [6.6, 1, 0], footR: [-6.6, 0, 0], handR: [-8.4, 12, 24], handL: [8.4, 12, 22] }), 2, [2, 13, 25]);
    case 'rise': return o(rig({ drop: 0.6, lean: -0.1, footL: [6.6, 1, 0], footR: [-6.6, 0, 0], handR: [-8.4, 12, 24], handL: [8.4, 12, 22] }), 1.7, [2, 13, 25]); // 水は出さない（川の水は guard だけ）
    case 'stagger': return o(reel(f, { handR: [-21, 0, 13], handL: [20, 1, 17], footL: [6.6, 2, 0], footR: [-6.6, -2, 0] }), 1.6, [4, 13, 13], 0, 0.1);
    case 'down': return o(rig({ handR: [-20, 2, 14], handL: [20, 1, 12], footL: [6, 0, 0], footR: [-6, 0, 0] }), 2.2, [4, 13, 24], 0, 0.16);
    default: { const s = Math.sin((f / 4) * 6.2832), c = Math.cos((f / 4) * 6.2832), g = rig({ drop: -Math.abs(s) * 0.7, twist: s * 0.12, lean: 0.05, footL: [6, s * 2.6, Math.max(0, c) * 1.6], footR: [-6, -s * 2.6, Math.max(0, -c) * 1.6], handR: [-19.4, 3 + s * 2.4, 12], handL: [19.4, 3 - s * 2.4, 12.6] }); return o(g, 1, [3.4 + s * 0.4, 12, 19.4 + c * 0.5], 0, s * 0.025); }
  }
}

export const PIERMAN: BossArt = {
  r: 1.82, half: 38, height: 66, mats, n: { walk: 4, attack: 4, slam: 4, heave: 4, guard: 1, rise: 1, stagger: 2, down: 1 }, laid: 30,
  make(m, p, f) {
    const { g, gape, reach, lift, tilt } = pose(p, f), b = new Body(m, g, { hip: 11, waist: 15, sho: 34, head: 40, wide: 13 });
    const bx = (part: Part, o: V3, d: V3, mat: number): void => m.box(part, o[0], o[1], o[2], o[0] + d[0], o[1] + d[1], o[2] + d[2], mat);
    // 杭の束の脚。鉄の沓と、絡んだ水草。
    for (const s of [-1, 1] as const) { const ft = s < 0 ? g.footR : g.footL, part = s < 0 ? Part.LegR : Part.LegL; for (const [i, [dx, dy]] of ([[-2.6, 2], [2.4, 2.4], [0, -2.8]] as const).entries()) { const a = b.T([s * 5 + dx, dy - 0.4, 12]), z: V3 = [ft[0] + dx * 1.15, ft[1] + dy * 1.15, ft[2] + 0.4]; m.cap(part, a, add(z, [0, 0, 2.6]), 2.05, (x, y, w) => (hsh(x * 1.2, y * 1.2, Math.floor(w * 0.2), i) < 0.3 ? PILE2 : hsh(x, y, w * 0.5, 5) < 0.1 ? MOSS2 : PILE)); m.cap(part, add(z, [0, 0, 3]), z, 2.25, S.DARK); } m.cap(part, [ft[0] - 4.4, ft[1] + 3.8, ft[2] + 6], [ft[0] + 4.4, ft[1] + 3.8, ft[2] + 6.6], 0.8, S.RUST, true); }
    // 橋脚の胴：前へ尖った水切り。中は空で、男の場所だけがある。
    const prow = (y: number): number => (y > 1 ? 9.6 - (y - 1) * 0.98 : 9.6), crack = (z: number): number => { const k = (z - 24) / 11.6; return k * k > 1 ? -1 : (1 - k * k) * 3.5 * gape + Math.sin(z * 1.3) * 0.5; };
    b.torso([-10.4, -7.6, 8], [10.4, 11.4, 40], (x, y, z) => {
      const foot = z < 12 ? (12 - z) * 0.34 : 0, w = prow(y - foot * 0.8) + foot, ax = Math.abs(x); if (ax > w || y < -7 - foot || y > 10.4 + foot) return 0;
      const wide = crack(z); if (y > -2 && ax < wide) return y < 1.4 ? VOID : -1; if (y > 0 && ax < wide + 1.1) return hsh(x, y, z, 2) < 0.4 ? JOINT : ST2;
      if (ax < w - 1.8 && y > -5.4 && y < 8 && z > 10 && z < 38 && !(y > -0.6 && ax < wide + 2)) return 0; // 見えない芯は空けておく
      if (z > 36.4 && z < 38 && (ax > w - 1.4 || y < -6)) return ST3; const u = y > 1 ? y * 1.35 + (x > 0 ? 0 : 33) : y < -5.6 ? x + 60 : y + (x > 0 ? 0 : 33); return ashlar(u, z, 1, x, y);
    });
    // 割れ目を留めていた鉄の鎹。どれも千切れている。
    for (const [z, l] of [[31.6, 1], [26, -1], [17, 1]] as const) { const a = crack(z) + 0.6; b.tcap([l * a, 9.6 - a * 0.9, z], [l * (a + 4.4), 6 - a * 0.9, z + 0.4], 0.85, S.RUST, Part.Extra); b.tcap([l * a, 9.6 - a * 0.9, z], [l * (a - 1.6), 12 - a * 0.8, z - 0.8], 0.7, S.DARK, Part.Extra); }
    // 中の男：石の粉で白い顔と、折り曲げた肩。
    { const h = b.T([-0.4, 5.6, 27.6]); m.ell(Part.Head, h, 2.7, 2.6, 3.1, (x, y, z) => (z > h[2] + 1.5 || Math.abs(x - h[0]) > 2.3 ? SKIN2 : y > h[1] + 1 && z < h[2] - 1.2 && Math.abs(x - h[0]) < 0.9 ? VOID : SKIN)); for (const s of [-1, 1]) { m.ell(Part.Head, add(h, [s * 1.1, 2.1, 0.5]), 0.8, 0.8, 0.8, VOID); m.feature(add(h, [s * 1.1, 2.8, 0.5]), [0, 1, 0], EYE, false); } m.cap(Part.Head, add(h, [0, 1.6, -2.2]), add(h, [0.3, 2, -5.2]), 1.2, SKIN2, true); m.cap(Part.Head, b.T([-2.6, 3.4, 22]), b.T([2.6, 3.6, 21.6]), 2, CLOTH2); m.cap(Part.Head, b.T([0, 3.2, 21]), b.T([0, 3, 15]), 1.8, SKIN2);
      const sh = b.T([1.8, 4.6, 22]), hd = b.T(reach), el = add(lerp3(sh, hd, 0.5), [1, 0, -1.6]); m.cap(Part.Head, sh, el, 1.05, SKIN, true); m.cap(Part.Head, el, hd, 0.95, SKIN, true); const w = add(hd, [0, 1.4, -2]); m.ell(Part.Head, w, 2.9, 2.4, 2.1, (x, y, z) => (Math.abs(mod(x - w[0] + z - w[2], 2.4) - 1.2) < 0.4 || Math.abs(y - w[1]) < 0.3 ? CLOTH2 : CLOTH)); m.cap(Part.Head, add(w, [-1.4, 0, 1.8]), add(w, [-2.4, 0, 3.4]), 0.7, CLOTH, true); m.cap(Part.Head, add(w, [1.4, 0, 1.8]), add(w, [2.4, 0, 3.4]), 0.7, CLOTH, true); }
    // 迫石の起こり：両脇へ弧を描いて張り出し、壊れて途切れる。その上に橋の路面。
    const Q = (z: number): number => 38 + lift + (z - 38);
    for (const s of [-1, 1]) b.torso([s < 0 ? -21 : 8, -7, 22], [s < 0 ? -8 : 21, 6, 38.4], (x, y, z) => {
      const ax = Math.abs(x), k = (20.6 - ax) / 11.4, cut = 19.4 - hsh(Math.floor(z / 3.4), Math.floor(y / 5), s, 4) * 4.4; if (k < 0 || k > 1 || ax > cut) return 0; const lo = 23 + 13 * Math.sqrt(1 - k * k); if (z < lo) return 0; if (ax < cut - 2 && z < 36.8 && y > -5.4 && y < 4.4 && z > lo + 1.8) return 0;
      const ring = z - lo < 3.6, q = Math.atan2(z - 23, 20.6 - ax); return ring ? (mod(q * 12, 3) < 0.36 || z - lo > 3.2 ? JOINT : ((Math.floor(q * 4) & 1) === 0 ? ST3 : ST)) : ashlar(x, z, 2, x, y);
    }, Part.Extra);
    const deck = (lo: V3, hi: V3, fn: (x: number, y: number, z: number) => number, thin = false): void => { const ct = Math.cos(tilt), st = Math.sin(tilt); b.torso([lo[0] - 2, lo[1], Q(lo[2]) - 3], [hi[0] + 2, hi[1], Q(hi[2]) + 3], (x, y, z) => { const x0 = x * ct + (z - 40 - lift) * st, z0 = -x * st + (z - 40 - lift) * ct + 40; return x0 < lo[0] || x0 > hi[0] || y < lo[1] || y > hi[1] || z0 < lo[2] || z0 > hi[2] ? 0 : fn(x0, y, z0); }, Part.Extra, thin); };
    deck([-20.5, -8, 38], [20.5, 7, 42], (x, y, z) => { const end = 19.6 - hsh(Math.floor((y + 9) / 3), Math.floor(z / 2), x > 0 ? 1 : 2, 6) * 5; if (Math.abs(x) > end) return 0; if (Math.abs(x) < end - 2 && y > -6.4 && y < 5.4 && z < 40.2 && z > (Math.abs(x) < 8 ? 0 : 39.2)) return 0; if (z > 40.8) return mod(x + (mod(Math.floor(y / 2.6), 2) ? 1.6 : 0), 3.2) < 0.45 || mod(y, 2.6) < 0.4 ? JOINT : Math.abs(Math.abs(y + 0.5) - 3) < 0.7 ? WET : PAVE; return ashlar(x, z, 3, x, y); });
    // 欄干の残り。前は低く、後ろは高い。
    for (const [y0, h, x0, x1] of [[-8, 5, -17, 4], [-8, 3, 7, 15], [5.4, 2.4, -14, -6], [5.4, 3, 8, 17]] as const) deck([x0, y0, 41.6], [x1, y0 + 1.7, 42 + h], (x, y, z) => (z > 42 + h - hsh(Math.floor(x / 2.6), y0, 0, 3) * 2.6 ? 0 : z > 42 + h - 0.9 ? ST3 : ashlar(x, z, 4, x, y)));
    // 渡りかけの荷車：傾いた輪と、折れた轅。
    { const c = b.T([-5.4 + tilt * 20, -1.6, 49 + lift]), a = new Arm(m, Part.Extra, c, norm([0.86, 0.5, 0.05]), norm([-0.12, 0.1, 0.98])); for (let i = 0; i < 26; i++) { const q = i * 0.2417; a.rod(Math.cos(q) * 7, Math.cos(q + 0.25) * 7, 0.95, i % 9 === 4 ? S.RUST : S.WOOD, Math.sin(q) * 7, Math.sin(q + 0.25) * 7); } for (let i = 0; i < 7; i++) { const q = i * 0.8976; if (i !== 3) a.rod(0, Math.cos(q) * 6.6, 0.65, PILE, 0, Math.sin(q) * 6.6); } a.ball(0, 0, 1.7, S.DARK); b.line([c, b.T([9, -2.4, 45 + lift]), b.T([15, -1, 43.6 + lift])], 1.1, (i) => (i % 4 ? PILE : PILE2)); bx(Part.Extra, b.T([5, -5.4, 42 + lift]), [6, 4.6, 4], S.HIDE); }
    // 迫石を鉄で継いだ腕。右は、杭を打つ重い塊。
    for (const s of [-1, 1] as const) {
      const part = s < 0 ? Part.ArmR : Part.ArmL, h = s < 0 ? g.handR : g.handL, sh = b.T([s * 14, 1.4, 31]), el = add(lerp3(sh, h, 0.5), [s * 3.6, -2.4, 1]);
      const seg = (p0: V3, p1: V3, n: number, w: number, sd: number): void => { const v: V3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], L = Math.hypot(...v), d = norm(v), a = new Arm(m, part, p0, d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]); for (let i = 0; i < n; i++) { const t0 = (i / n) * L, t1 = ((i + 1) / n) * L - 0.5, k = w * (1 + (i % 2) * 0.12); a.slab(t0, t1, k * 0.95, () => [-k, k], (t, u, v0) => (Math.min(t - t0, t1 - t) < 0.4 ? ST2 : hsh(t * 0.6, u * 0.6, v0 * 0.6, sd + i) < 0.12 ? MOSS2 : [ST, ST3, ST2][(i + sd) % 3])); } a.rod(-0.4, L, 0.9, S.RUST, w * 0.96, w * 0.96); };
      m.ell(part, sh, 3.6, 3.6, 3.6, ST2); seg(sh, el, 3, 2.7, 1); seg(el, h, 3, 2.5, 4);
      if (s < 0) { m.fill(part, add(h, [-5, -4.4, -5]), add(h, [5, 4.4, 4.4]), (x, y, z) => { const q: V3 = [x - h[0], y - h[1], z - h[2]]; if (Math.abs(q[0]) > 4.5 || Math.abs(q[1]) > 4 || q[2] < -4.4 || q[2] > 3.8 || Math.abs(q[0]) + Math.abs(q[1]) > 7.6) return 0; if (Math.abs(q[0]) < 2 && Math.abs(q[1]) < 2) return 0; return Math.abs(q[2] - 2) < 0.8 || Math.abs(q[2] + 2.6) < 0.8 ? S.DARK : hsh(x * 0.5, y * 0.5, z * 0.5, 7) < 0.3 ? ST2 : ST3; }); }
      else { m.ell(part, h, 3, 2.7, 2.7, ST); for (let i = 0; i < 3; i++) { const o = add(h, [(i - 1) * 2.1, 1.6, -1.8]); bx(part, add(o, [-0.9, -1, -3]), [1.8, 2.2, 3.8], i % 2 ? ST2 : ST3); } bx(part, add(h, [-3.8, 0.6, -2.4]), [1.6, 2, 3], ST2); }
    }
    // 吐き出される川の水と、裾から垂れる水草。
    for (let i = 0; i < 9; i++) { const q = -2.2 + i * 0.55, a = b.T([Math.sin(q) * 9.6, 1 + Math.cos(q) * 8 * (Math.cos(q) > 0 ? 1.1 : 0.9), 14 + (i % 3) * 3]); m.cap(Part.Extra, a, add(a, [Math.sin(q) * 0.8, Math.cos(q) * 0.6, -4 - (i % 4) * 1.4]), 0.6, i % 2 ? MOSS : MOSS2, true); }
    if (gape > 1.8) for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.9, a = b.T([x, 8, 19 - (i % 2)]); b.line([a, add(a, [x * 0.4, 5, -4]), [a[0] + x * 1.2, a[1] + 8, 1]], 0.85, (k) => (hsh(k, i, 0, 5) < 0.2 ? FOAM : k > 9 && hsh(k, i, 1, 5) < 0.5 ? FOAM : i % 2 ? WATER : WATER2)); }
  },
};
