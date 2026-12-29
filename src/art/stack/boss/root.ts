// 首吊りの巨木（首吊りの森）。家ごとに一本ずつ太い枝を持ち、代々そこで吊った。木は縄を幹に呑み込み、吊られた者の重さで枝を垂れたまま、枝を伸ばし続けた。
// 輪郭：根の張った太い幹と、右へ張り出した一本の大枝。幹の洞は、縄の巻いた目と口になった。枝には、下ろされなかった者たち。
import { Part, add, hsh, lerp3, type Model, type V3 } from '../kit';
import { ARM_MATS } from '../arms';
import { R, type BossArt } from './body';

const BARK = 32, BARK2 = 33, BARK3 = 34, MOSS = 35, HOLE = 36, EYE = 37, ROPE = 38, ROPE2 = 39, BOARD = 40, INK = 41, SACK = 42, COAT = 43, COAT2 = 44, FLESH = 45, LEAF = 46, SAP = 47;
const mats = ARM_MATS.slice();
mats[BARK] = { r: R(0x7a6754, 0x54463a, 0x372e27, 0x211c19) }; mats[BARK2] = { r: R(0x5f5044, 0x41372f, 0x2a2420, 0x191614) }; mats[BARK3] = { r: R(0x9a8468, 0x6d5b48, 0x483c31, 0x2b2520) }; mats[MOSS] = { r: R(0x7b8a48, 0x556234, 0x374126, 0x22291a) }; mats[HOLE] = { r: R(0x120d0b, 0x120d0b, 0x0d0a09, 0x090707), flat: 0x100c0a }; mats[EYE] = { r: R(0xff9a3c, 0xff9a3c, 0xff9a3c, 0xff9a3c), flat: 0xff9a3c, glow: true };
mats[ROPE] = { r: R(0xcdb282, 0x9c8258, 0x695639, 0x423624) }; mats[ROPE2] = { r: R(0xa08a62, 0x766342, 0x4e412c, 0x31291d) }; mats[BOARD] = { r: R(0xc2ac84, 0x94805e, 0x64543d, 0x3f3528) }; mats[INK] = { r: R(0x2c2320, 0x2c2320, 0x211a18, 0x171211) }; mats[SACK] = { r: R(0xbca67c, 0x8d7a59, 0x5f513b, 0x3b3226) }; mats[COAT] = { r: R(0x6a5a62, 0x4a3f46, 0x302930, 0x1e1a1f) }; mats[COAT2] = { r: R(0x59675f, 0x3f4a44, 0x29302d, 0x1a1e1d) }; mats[FLESH] = { r: R(0x9b957c, 0x706b59, 0x48453a, 0x2c2a25) }; mats[LEAF] = { r: R(0x9b6a36, 0x704a26, 0x49301b, 0x2c1e13) }; mats[SAP] = { r: R(0xa03a26, 0x75261b, 0x4c1914, 0x2e110e) };

interface Pose { lean: V3; hand: V3; elbow: V3; lift: number; sway: number; open: number; drop: number; left: V3 }
function pose(p: string, f: number): Pose {
  const b: Pose = { lean: [0, 0, 0], hand: [-36, 8, 46], elbow: [-26, 3, 66], lift: 0, sway: 0, open: 1, drop: 0, left: [28, 2, 62] };
  switch (p) {
    case 'attack': return { ...b, ...([{ lean: [2, -2, 0], elbow: [-26, -10, 66], hand: [-39, -12, 56], sway: -1.4 }, { lean: [4, -4, 0], elbow: [-22, -20, 66], hand: [-32, -34, 60], sway: -2.4, open: 1.3 }, { lean: [-1, 7, -2], elbow: [-20, 18, 48], hand: [-7, 39, 17], sway: 4, open: 0.7 }, { lean: [-4, 5, -2], elbow: [2, 24, 44], hand: [27, 31, 13], sway: 3, open: 0.8 }] as Partial<Pose>[])[f] };
    case 'slam': return { ...b, ...([{ lift: 3, lean: [0, -2, 1], left: [28, -2, 68], hand: [-37, 0, 60] }, { lift: 9, lean: [0, -5, 2], left: [25, -8, 74], hand: [-33, -8, 74], elbow: [-24, -5, 72], sway: -2, open: 1.4 }, { lift: -2, lean: [0, 6, -4], left: [29, 14, 48], hand: [-33, 20, 34], elbow: [-28, 12, 54], sway: 3.4, open: 1.5 }, { lift: -1.4, lean: [0, 4, -3], left: [29, 12, 50], hand: [-34, 18, 36], elbow: [-28, 10, 56], sway: 2.4, open: 1.2 }] as Partial<Pose>[])[f] };
    // 二本の枝が閉じ、房ごと開く。先にしなった枝の揺り戻しに縄が遅れて付いてくる。
    case 'hang': return { ...b, ...([
      { lean: [3, -2, -1], left: [19, 9, 65], elbow: [-21, 4, 63], hand: [-16, 19, 55], sway: -2, open: 0.5 },
      { lean: [2, -3, 1], left: [26, 7, 70], elbow: [-20, 8, 67], hand: [-14, 22, 73], sway: -1, open: 0.4 },
      { lean: [-3, 3, -1], left: [33, 5, 54], elbow: [-25, 5, 63], hand: [-41, 6, 58], sway: 5, open: 1.6 },
      { lean: [-1, 2, 0], left: [30, 3, 60], elbow: [-27, 4, 62], hand: [-37, 9, 45], sway: -3, open: 1.1 },
    ] as Partial<Pose>[])[f] };
    case 'guard': return { ...b, lean: [0, 2, -3], elbow: [-22, 16, 56], hand: [-4, 24, 34], left: [22, 18, 56], open: 0.6, sway: 0.6 };
    case 'stagger': return { ...b, lean: [f ? 8 : 5, -7, -2], elbow: [-24, -4, 58], hand: [-34, 2, 26 - f * 6], left: [32, -8, 54], sway: f ? -4 : 3, drop: 2 };
    case 'down':
      if (f < 2) return { ...b, lean: [8 - 3 * f, 10 * f, -4], elbow: [-26, 8, 55 - 9 * f], hand: [-39, 24, 13 - 9 * f], left: [31, 12, 57 - 8 * f], sway: -1.2 + 2 * f, drop: 1 + 3 * f, open: 0.77 };
      return { ...b, lean: [2, 9, -8], elbow: [-24, 16, 36], hand: [-35, 24, 4], left: [28, 18, 36], drop: 6, open: 1.4 };
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a); return { ...b, lean: [s * 0.8, 0, 0], hand: [-36 + s, 8, 46 + Math.cos(a) * 1.4], left: [28 + s, 2, 62 - Math.cos(a)], sway: s * 1.4 }; }
  }
}
/** 二次の曲がり。 */
const bend = (a: V3, b: V3, c: V3, t: number): V3 => lerp3(lerp3(a, b, t), lerp3(b, c, t), t);
/** 先へ細る枝。皮の筋が沿い、所々に瘤。 */
function limb(m: Model, part: Part, a: V3, b: V3, c: V3, r0: number, r1: number, seed: number): void { const n = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / 2.4) + 4; let o = a; for (let i = 1; i <= n; i++) { const t = i / n, e = add(bend(a, b, c, t), [Math.sin(i * 1.7 + seed) * 0.6, Math.cos(i * 1.3 + seed) * 0.6, Math.sin(i * 0.9 + seed) * 0.5]), r = r0 + (r1 - r0) * t; m.cap(part, o, e, r, (x, y, z) => { const v = Math.sin(x * 0.9 + z * 0.4 + seed) + Math.sin(y * 1.1 - z * 0.3); return v > 1.15 ? BARK3 : v < -0.9 ? BARK2 : hsh(Math.round(x * 0.5), Math.round(y * 0.5), Math.round(z * 0.4), 7) < 0.07 && z > 20 ? MOSS : BARK; }, r < 0.8); if (hsh(i, seed, 1) < 0.16) m.ell(part, e, r * 1.35, r * 1.35, r * 1.3, BARK2); o = e; } }
/** 吊られた者。袋を被せられ、手は後ろで縛られている。 */
function hanged(m: Model, top: V3, L: number, sw: V3, coat: number, small = 1): void {
  const n: V3 = [top[0] + sw[0] * L * 0.05, top[1] + sw[1] * L * 0.05, top[2] - L], P = (x: number, y: number, z: number): V3 => [n[0] + x * small + sw[0] * -z * 0.05, n[1] + y * small + sw[1] * -z * 0.05, n[2] + z * small]; m.cap(Part.Extra, top, n, 0.45, ROPE, true);
  m.ell(Part.Extra, P(0.7, 0.4, -1.4), 1.7 * small, 1.7 * small, 2 * small, SACK); m.cap(Part.Extra, P(0, 0, -3.4), P(0, 0, -3), 1.2 * small, ROPE); m.cap(Part.Extra, P(0, 0, -5), P(0, 0, -10), 2.1 * small, coat); m.cap(Part.Extra, P(-1.8, -0.6, -4.8), P(-1.4, -1.6, -10), 0.8 * small, coat); m.cap(Part.Extra, P(1.8, -0.6, -4.8), P(1.4, -1.6, -10), 0.8 * small, coat);
  for (const s of [-1, 1]) { m.cap(Part.Extra, P(s * 0.9, 0, -10), P(s * 0.8, 0.3, -15.4 - (s > 0 ? 0.6 : 0)), 0.9 * small, COAT); m.cap(Part.Extra, P(s * 0.8, 0.3, -16), P(s * 0.8, 1.3, -17.4), 0.75 * small, FLESH); }
}

export const ROOT: BossArt = {
  r: 1.9, half: 44, height: 90, span: { attack: 47, slam: 46, hang: 52 }, mats, n: { walk: 4, attack: 4, slam: 4, hang: 4, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const g = pose(p, f), top = 44 - g.drop * 1.6, L = (x: number, y: number, z: number): V3 => { const k = Math.max(0, z / top) ** 1.6; return [x + g.lean[0] * k, y + g.lean[1] * k, z + g.lean[2] * k]; };
    // 根。前の三本は、地を突く時に持ち上がる。
    for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2 + hsh(i, 1, 2) * 0.3, len = 20 + hsh(i, 2, 2) * 9, front = Math.sin(a) > 0.3, up = front ? g.lift : 0, c = Math.cos(a), s = Math.sin(a); limb(m, i % 2 ? Part.LegR : Part.LegL, [c * 7, s * 7, 8], [c * 13, s * 13, 7 + Math.max(0, up)], [c * len, s * len * (up < 0 ? 1.12 : 1), Math.max(0.4, up > 0 ? up * 1.5 : 0)], 3.8, 0.9, i); if (i % 2) limb(m, Part.LegL, [c * 13, s * 13, 5 + Math.max(0, up)], [c * 17 - s * 4, s * 17 + c * 4, 5 + up], [c * 21 - s * 9, s * 21 + c * 9, Math.max(0.4, up)], 1.6, 0.6, i + 9); }
    // 幹。縄を呑んだ所は皮が盛り上がり、くびれる。洞は二つの目と、縦に裂けた口。
    const rings = [16.5, 30, 36.4];
    // 木の外にある点についてまで節のくびれを計算しない。三つの縄と樹皮が最も膨らんだ時の太さを上限にする。
    let y=0, zz=0, dx=0, core=0, bound=0, dy2=0;
    m.fill(Part.Body, [-22,-22,0], [22,22,top+4], x0 => {
      const x=x0-dx;
      if (x*x + dy2 > bound) return 0;
      const an = Math.atan2(y,x), d = Math.hypot(x,y*1.08);
      let rad = core + Math.sin(an*5+zz*0.06) + Math.sin(an*9-zz*0.1)*0.45;
      for (const q of rings) {
        const u = zz-q-Math.sin(an+q)*1.2;
        rad += Math.exp(-((Math.abs(u)-2.2)**2))*1.1 - Math.exp(-u*u*1.4)*0.8;
      }
      if (d > rad) return 0;
      if (y > 0) { const ex = Math.abs(x - Math.sin(zz) * 0.3), eye = ((ex - 3.8) / 2) ** 2 + ((zz - 27.4 + (ex - 3.8) * (x > 0 ? 0.5 : 0.3)) / 1.7) ** 2, mw = 3.4 * Math.sqrt(Math.max(0, 1 - ((zz - 15.4) / 7.6) ** 2)) * (0.8 + hsh(Math.round(zz * 0.9), 1, 1) * 0.5); if (eye < 1) return d > rad - 2.6 ? 0 : HOLE; if (Math.abs(x) < mw && zz < 23) return d > rad - 4 ? 0 : HOLE; if (Math.abs(x) < mw + 1.1 && zz < 24) return BARK3; if (eye < 2) return BARK3; }
      for (const q of rings) { const u = zz - q - Math.sin(an + q) * 1.2; if (Math.abs(u) < 0.75) return Math.sin(an * 22 + u * 3) > 0 ? ROPE : ROPE2; }
      if (y > 0 && Math.abs(x + 1) < 1 + Math.sin(zz) * 0.4 && zz < 8.4 && d > rad - 1.6) return SAP;
      const v = Math.sin(an * 14 + Math.sin(zz * 0.3) * 1.4); return v > 0.62 ? BARK3 : v < -0.5 ? BARK2 : y < 0 && hsh(Math.round(an * 5), 0, Math.round(zz * 0.3), 5) < 0.2 ? MOSS : BARK;
    },false,(y0,z) => {
      const k = Math.max(0,z/top)**1.6;
      zz = z-g.lean[2]*k;
      if (zz>top) return false;
      dx = g.lean[0]*k; y = y0-g.lean[1]*k;
      core = 9.4 + 7*Math.exp(-zz/5) + Math.max(0,zz-34)*0.18;
      bound = (core+1.46+1.1*rings.length)**2;
      dy2 = (y*1.08)**2;
      return dy2<=bound;
    });
    for (const s of [-1, 1]) { const e = L(s * 3.8, 7.6, 27.2); if (p === 'down') continue; m.ell(Part.Body, e, 0.9, 1.2, 0.8, EYE); for (const d of [-0.4, 0.4]) m.feature([e[0] + d, e[1] + 1.4, e[2]], [0, 1, 0], EYE, false); }
    // 口の中に残った、いちばん古い、子どもの丈の縄。
    m.cap(Part.Extra, L(0.6, 6.6, 21.6), L(0.8, 7.4, 13), 0.45, ROPE, true); for (let i = 0; i < 9; i++) { const a = i * 0.7, b = a + 0.7; m.cap(Part.Extra, L(0.8 + Math.cos(a) * 1.5, 7.6, 11.4 + Math.sin(a) * 1.7), L(0.8 + Math.cos(b) * 1.5, 7.6, 11.4 + Math.sin(b) * 1.7), 0.42, ROPE, true); }
    // 罪の札。
    for (const [x, z, t, w] of [[-10, 12.6, -0.2, 3.4], [10.4, 13.4, 0.15, 3.2], [5.6, 34, -0.12, 3.2]] as const) { const y = Math.sqrt(Math.max(0, 121 - x * x)) + 0.6, c = L(x, y, z); m.fill(Part.Extra, [c[0] - w, c[1] - 1.6, c[2] - 2], [c[0] + w, c[1] + 1.6, c[2] + 2], (q, u, z1) => { const zz = z1 - c[2] + (q - c[0]) * t, yy = u - c[1] + Math.abs(q - c[0]) * 0.18; return Math.abs(zz) > 1.7 || Math.abs(yy) > 0.6 ? 0 : Math.abs(zz) < 0.9 && Math.sin(q * 3.1) > 0.1 && Math.abs(q - c[0]) < w - 0.8 ? INK : BOARD; }); }
    // 枝。右の大枝は打つ腕、左は高く、奥にもう二本。
    const sh = L(-6, 0, 41), sl = L(6, 0, 42); limb(m, Part.ItemR, sh, g.elbow, g.hand, 5, 1.9, 3);
    for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.42 * g.open, d = add(g.hand, [-g.elbow[0], -g.elbow[1], -g.elbow[2]]), q = Math.hypot(...d) || 1, u: V3 = [d[0] / q, d[1] / q, d[2] / q], e: V3 = [g.hand[0] + (u[0] * Math.cos(a) - u[1] * Math.sin(a)) * 9, g.hand[1] + (u[1] * Math.cos(a) + u[0] * Math.sin(a)) * 9, Math.max(0.6, g.hand[2] + u[2] * 8 + (i % 2 ? 3 : -2) * g.open)]; limb(m, Part.ItemR, g.hand, add(lerp3(g.hand, e, 0.5), [0, 0, 1.4]), e, 1.4, 0.5, i + 20); }
    limb(m, Part.ArmL, sl, [18, -2, 62], g.left, 4.6, 1.6, 5); limb(m, Part.ArmL, lerp3(sl, g.left, 0.6), add(g.left, [-2, 6, 12]), add(g.left, [2, 10, 16]), 1.6, 0.5, 8); limb(m, Part.ArmL, g.left, add(g.left, [6, -2, 4]), add(g.left, [9, -6, 12]), 1.4, 0.5, 9); limb(m, Part.ArmL, g.left, add(g.left, [5, 3, -1]), add(g.left, [10, 6, -5]), 1.3, 0.5, 10);
    const hi = L(-1, -4, 43); limb(m, Part.Body, hi, [-8, -12, 60], add([-12, -16, 80 - g.drop * 2], g.lean), 4, 1, 11); limb(m, Part.Body, hi, [6, -8, 62], add([9, -10, 85 - g.drop * 2], g.lean), 3.6, 0.8, 13); const q = (x: number, y: number, z: number): V3 => add([x, y, z], [g.lean[0], g.lean[1], g.lean[2] - g.drop * 1.2]); limb(m, Part.Body, q(-9, -13, 66), q(-18, -16, 74), q(-26, -14, 78), 1.8, 0.5, 14); limb(m, Part.Body, q(7, -9, 70), q(14, -14, 76), q(21, -14, 80), 1.6, 0.5, 15); limb(m, Part.Body, q(-10, -14, 72), q(-6, -4, 80), q(-2, 2, 84), 1.3, 0.5, 16);
    for (let i = 0; i < 26; i++) { const c = [q(-26, -14, 78), q(21, -14, 80), q(-12, -16, 80), q(9, -10, 84), add(g.left, [9, -6, 12 + g.drop]), q(-2, 2, 84)][i % 6], e = add(c, [(hsh(i, 1, 9) - 0.5) * 9, (hsh(i, 2, 9) - 0.5) * 9, (hsh(i, 3, 9) - 0.6) * 7 - g.drop]); m.ell(Part.Extra, e, 1.2, 1.2, 0.7, LEAF); }
    // 吊られた者たちと、空いた縄。
    const sw: V3 = [g.sway, g.sway * 0.7, 0], bo = bend(sh, g.elbow, g.hand, 0.56), b1 = bend(sl, [18, -2, 62], g.left, 0.72);
    if (p !== 'down') { if (!(p === 'attack' && f > 1)) hanged(m, bo, 14, sw, COAT2); hanged(m, b1, 15, sw, COAT); hanged(m, lerp3(sl, g.left, 0.98), 20, [sw[0] * 1.3, sw[1], 0], COAT2, 0.72); }
    for (const [q, l] of [[bend(sh, g.elbow, g.hand, 0.8), 9], [bend(sh, g.elbow, g.hand, 0.34), 12], [bend(sl, [18, -2, 62], g.left, 0.4), 17]] as [V3, number][]) { const e: V3 = [q[0] + sw[0] * 0.6, q[1] + sw[1] * 0.6, Math.max(2, q[2] - l)]; m.cap(Part.Extra, q, e, 0.45, ROPE, true); for (let i = 0; i < 8; i++) { const a = i * 0.8, b = a + 0.8; m.cap(Part.Extra, [e[0] + Math.cos(a) * 1.6, e[1], e[2] - 1.8 + Math.sin(a) * 1.8], [e[0] + Math.cos(b) * 1.6, e[1], e[2] - 1.8 + Math.sin(b) * 1.8], 0.42, ROPE2, true); } }
  },
};
