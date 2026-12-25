// 骨の谷の王。名のあった一人の王ではなく、谷で掘り起こされた者を束ね、王の冠を載せて立たせた物（story.ts の遺品の文）。
// 輪郭：首がなく、肩の間に名札の束。その上で傾く冠。幾つもの胸の籠を重ねた山のような背、地に着くほど長い束ねた腕、頭蓋を束ねた右の拳。
import { Part, add, hsh, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { Body, R, reel, rig, stride, type BossArt, type Rig } from './body';
import { bundle, skull } from './highparts';

const BONE = 32, BONE2 = 33, BONE3 = 34, TAG = 35, TAG2 = 36, INK = 37, HOLE = 38, MARROW = 39, ROBE = 40, ROBE2 = 41, FUR = 42, CORD = 43, CROWN = 44, GEM = 45, EYE = 46;
const mats = ARM_MATS.slice();
mats[BONE] = { r: R(0xe8dcc0, 0xb9ab8e, 0x7d715b, 0x4a4236) }; mats[BONE2] = { r: R(0xcbbb98, 0x98896b, 0x655a45, 0x3b342a) }; mats[BONE3] = { r: R(0xa89a80, 0x7b6f59, 0x51483a, 0x302a23) }; mats[TAG] = { r: R(0xf0dcaa, 0xcdb27c, 0x917a50, 0x5a4a31) }; mats[TAG2] = { r: R(0xd8bc84, 0xa98c5a, 0x735d3c, 0x463926) };
mats[INK] = { r: R(0x3a2418, 0x2a1a12, 0x1c110c, 0x120b08) }; mats[HOLE] = { r: R(0x0e0b0a, 0x0e0b0a, 0x0e0b0a, 0x0e0b0a), flat: 0x0e0b0a }; mats[MARROW] = { r: R(0x4a3a34, 0x322723, 0x201917, 0x130f0e) }; mats[ROBE] = { r: R(0x8a3238, 0x64242a, 0x42191d, 0x281012) }; mats[ROBE2] = { r: R(0x5c2228, 0x43191d, 0x2c1214, 0x1b0b0d) };
mats[FUR] = { r: R(0xd6d0c4, 0xa49e94, 0x6e6a64, 0x423f3c) }; mats[CORD] = { r: R(0x9c7c4c, 0x74593a, 0x4c3a27, 0x2d2318) }; mats[CROWN] = { r: R(0xffdc7c, 0xc8973c, 0x835d24, 0x4c3516) }; mats[GEM] = { r: R(0xd04a48, 0x942c30, 0x5a1a1e, 0x320e10) }; mats[EYE] = { r: R(0xffb45a, 0xffb45a, 0xffb45a, 0xffb45a), flat: 0xffa040, glow: true };
const pickB = (i: number): number => [BONE, BONE2, BONE, BONE3][i % 4];

function pose(p: string, f: number): Rig {
  const set = (hr: V3, hl: V3, o: Partial<Rig>): Rig => rig({ handR: hr, handL: hl, footR: [-5, -2, 0], footL: [5, 2.4, 0], ...o });
  switch (p) {
    case 'sweep': case 'attack': return [set([-17, -6, 22], [12, 4, 10], { twist: -0.7, lean: 0.1, drop: 1.4 }), set([-16, -11, 25], [13, 7, 12], { twist: -1.05, lean: 0.04, drop: 2.2 }), set([-1, 19, 13], [12, -3, 15], { twist: 0.4, lean: 0.44, drop: 3, footL: [5, 7, 0], sway: 2.6 }), set([14, 13, 10], [11, -9, 17], { twist: 1, lean: 0.4, drop: 3.2, footL: [5, 7, 0], sway: 1.6 })][f];
    case 'slam': return [set([-9, 2, 34], [10, 5, 20], { lean: -0.06, drop: 0.6 }), set([-5, -4, 45], [9, 4, 25], { lean: -0.3, drop: 0.2, footL: [5, 5, 0] }), set([-2.5, 17, 7], [10, 6, 10], { lean: 0.62, drop: 4, footL: [5, 7, 0], sway: 2.6 }), set([-2.5, 17, 5], [10, 7, 7], { lean: 0.7, drop: 5, footL: [5, 7, 0], sway: 1.4 })][f];
    case 'heave': return [set([-14, 4, 26], [14, 4, 26], { lean: 0 }), set([-13, -2, 42], [13, -2, 42], { lean: -0.24, drop: 0.2 }), set([-9, 13, 5], [9, 13, 5], { lean: 0.7, drop: 5.4, sway: 2.4 }), set([-10, 13, 4], [10, 13, 4], { lean: 0.76, drop: 6, sway: 1.2 })][f];
    case 'guard': return set([-19, 2, 34], [19, 2, 34], { lean: -0.12, drop: 0.4 });
    case 'stagger': return reel(f, { handR: [-15, 5, 7 - f * 2], handL: [13, 9, 6], lean: 0.5 + f * 0.16, drop: 5 + f * 2.4, twist: -0.3, footR: [-5, -4, 0], footL: [5, 3, 0], nod: 0.5 });
    case 'down': return set([-15, 2, 10], [15, 2, 10], { lean: 0 });
    default: { const g = set([-14.6, 5, 5.4], [13.6, 5, 9], { lean: 0.3, drop: 1.6 }); stride(g, f, 4.2, 2); const s = Math.sin((f / 4) * 6.2832); g.handR = [-14.6, 5 - s * 4.4, 5.6 + Math.max(0, s) * 1.6]; g.handL = [13.4, 5 + s * 4.4, 9 + Math.max(0, -s)]; return g; }
  }
}

export const VALLEY_KING: BossArt = {
  r: 1.95, half: 36, height: 64, mats, n: { walk: 4, sweep: 4, slam: 4, heave: 4, guard: 1, stagger: 2, down: 1 }, laid: 20,
  make(m, p, f) {
    const g = pose(p, f), b = new Body(m, g, { hip: 15.6, waist: 18.6, sho: 30, head: 33, wide: 11.4 });
    // 脚：短く太い、何人分もの腿の骨の束。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.LegR : Part.LegL, ft = s < 0 ? g.footR : g.footL, top: V3 = [s * 4.4, 0, 15 - g.drop], knee: V3 = [ft[0] + s * 1.2, (ft[1] + 1) * 0.5 + 2.6 + g.drop * 0.5, ft[2] + 8.6 - g.drop * 0.4], ank: V3 = [ft[0], ft[1], ft[2] + 2]; bundle(m, part, top, knee, 3, 6, pickB, CORD, s); bundle(m, part, knee, ank, 2.5, 5, pickB, CORD, s + 2); m.ell(part, knee, 2.7, 2.7, 2.4, BONE); for (let i = -1; i <= 1; i++) m.cap(part, [ft[0] + i * 1.3, ft[1], 1.4], [ft[0] + i * 2, ft[1] + 5, 1], 0.95, pickB(i + 1)); }
    // 骨盤と背骨。
    b.barrel(14, 18.4, (k) => [6.4 - k * 1.8, 4 - k], (x, y, z) => (hsh(x * 0.6, y * 0.6, z * 0.6, 2) < 0.2 ? BONE3 : BONE2)); for (let i = 0; i < 8; i++) m.ell(Part.Body, b.T([0, -1.4 - i * 0.32, 17 + i * 2]), 2.2, 2.2, 1.1, i % 2 ? BONE : BONE3);
    // 胴：前後左右に四つ重ねた、別々の人の胸の籠。隙間から暗がりが見える。
    const cage = (cx: number, cy: number, z0: number, n: number, rx: number, ry: number, mt: number): void => { for (let i = 0; i < n; i++) { const z = z0 + i * 1.95, k = 1 - Math.abs(i / (n - 1) - 0.42) * 0.5; for (let q = 0; q < 14; q++) { const A = -2.75 + (q / 14) * 5.5, B = -2.75 + ((q + 1) / 14) * 5.5, pt = (an: number): V3 => b.T([cx + Math.sin(an) * rx * k, cy + Math.cos(an) * ry * k, z - Math.cos(an) * 1.1]); m.cap(Part.Body, pt(A), pt(B), 0.86, i % 3 === 2 ? BONE2 : mt); } } };
    b.barrel(18, 30, (k) => [6.6 + Math.sin(k * 2.4) * 2.6, 3.8 + Math.sin(k * 2.4) * 1.4], MARROW); cage(0, 0.4, 18.4, 7, 9.4, 6.2, BONE); cage(-6.4, -2.6, 24.6, 4, 6, 5, BONE2); cage(6.4, -2.6, 24.6, 4, 6, 5, BONE2);
    for (const s of [-1, 1]) { b.tcap([0, 5.4, 29.6], [s * 10.6, 1.2, 31], 1.5, BONE); m.ell(s < 0 ? Part.ArmR : Part.ArmL, b.T([s * 11.4, -0.6, 30.4]), 4.1, 3.9, 3.6, (x, y, z) => (hsh(x * 0.8, y * 0.8, z * 0.8, 3) < 0.25 ? BONE3 : BONE2)); }
    // 肩と背に埋まった頭蓋。顔はそれぞれ違う方を向く。
    for (const [x, y, z, r, nx, ny] of [[-12.6, 2.4, 32.6, 2.5, -0.5, 0.85], [-8, -5, 33.4, 2.3, -0.4, -0.9], [12.8, 2, 32.2, 2.5, 0.5, 0.85], [8.6, -5, 33, 2.3, 0.5, -0.85], [0.4, -7.6, 29.4, 2.4, 0, -1], [4.4, 6, 20.6, 1.9, 0.3, 0.95]] as const) skull(m, Part.Extra, b.T([x, y, z]), r, [nx, ny, 0], BONE, HOLE);
    // 王の衣：破れた緋の外套。毛皮の縁だけが残る。
    { const t = b.T([0, -5.6, 31]), hem = 2.6 + g.drop * 0.2; m.fill(Part.Extra, [-15, t[1] - 13, hem], [15, t[1] + 5, t[2] + 1], (x, y, z) => { const k = (t[2] - z) / (t[2] - hem), w = 10 + k * 3.6, back = t[1] - 1.4 - Math.sin(Math.min(1, k * 1.5) * 1.57) * 3.4 - g.sway * k * k * 2.6 + (x / w) ** 2 * 5.4 + Math.sin(x * 0.9) * 0.8 * k; if (k < 0 || Math.abs(x) > w || Math.abs(y - back) > 0.85) return 0; if (k > 0.98 - hsh(Math.round(x * 0.5), 3, 1, 4) * 0.42) return 0; if (k > 0.35 && hsh(Math.round(x * 0.45), Math.round(z * 0.3), 2, 9) < 0.1) return 0; return k < 0.09 ? FUR : Math.sin(x * 0.9) < -0.5 ? ROBE2 : ROBE; }); }
    // 腕：地に着くほど長い。右の先は頭蓋を束ねた拳、左は指の一本ずつが腕の骨。
    for (const s of [-1, 1] as const) {
      const part = s < 0 ? Part.ArmR : Part.ArmL, sh = b.T([s * 12, 0, 29.4]), h = s < 0 ? g.handR : g.handL, el: V3 = [(sh[0] + h[0]) / 2 + s * 3.4, (sh[1] + h[1]) / 2 - 2.4, (sh[2] + h[2]) / 2 + 0.6]; bundle(m, part, sh, el, 2.8, 6, pickB, CORD, s * 2); bundle(m, part, el, h, 2.5, 5, pickB, CORD, s * 3); m.ell(part, el, 2.5, 2.5, 2.5, BONE3);
      if (s < 0) { const d = norm([h[0] - el[0], h[1] - el[1], h[2] - el[2]]), c = add(h, mul(d, 2.6)); m.ell(Part.ItemR, c, 4.6, 4.6, 4.4, BONE3); for (let i = 0; i < 7; i++) { const a = i * 0.9, n: V3 = norm([Math.cos(a) * 0.9 + d[0] * 0.4, Math.sin(a) * 0.9 + d[1] * 0.4 + 0.2, (i % 2 ? 0.55 : -0.2) + d[2] * 0.3]); skull(m, Part.ItemR, add(c, mul(n, 3.5)), 2.3, n, i % 3 ? BONE : BONE2, HOLE); } m.disk(Part.ItemR, add(h, mul(d, 0.2)), d, 3.4, 0.9, () => CORD); }
      else { const d = norm([h[0] - el[0], h[1] - el[1], h[2] - el[2]]); m.ell(part, h, 2.6, 2.6, 2, BONE2); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.45, k1 = add(h, add(mul(d, 3), [Math.sin(a) * 3.4, Math.cos(a) * 1.4, 0])), k2 = add(k1, add(mul(d, 2.2), [Math.sin(a) * 1.2, 2.2, -0.6])); k2[2] = Math.max(0.8, k2[2]); m.cap(part, h, k1, 0.85, BONE); m.cap(part, k1, k2, 0.7, BONE2); } }
    }
    // 頭の所：名札の束。表の札には、消えかけた名。胸へも札の紐が下がる。
    b.head([-6, -5, 30.4], [6, 6, 41], (x, y, z) => { const k = (z - 30.4) / 10.6, w = 3.2 + Math.sin(k * 3.1) * 2.1 + (hsh(Math.round(Math.atan2(x, y) * 3), Math.floor(z / 2.6), 7, 2) - 0.5) * 1.2; if (Math.hypot(x, y * 1.05) > w) return 0; const c = Math.round((Math.atan2(x, y) + 3.2) * 3.2), row = Math.floor(z / 2.6 + hsh(c, 1, 1, 2)); const u = hsh(c, row, 2, 3); if (Math.hypot(x, y * 1.05) > w - 0.8 && u < 0.24) return HOLE; if (y > 0 && Math.abs(((z + u * 3) % 2.6) - 1.3) < 0.32 && Math.abs(x) < 3.6 && u > 0.4) return INK; return u < 0.55 ? TAG : TAG2; });
    for (const [x, z, l] of [[-5.6, 30.6, 8], [-1.7, 31, 13], [2.2, 30.4, 8], [6, 31, 11]] as const) { let q = b.T([x, 6.4, z]); for (let i = 0; i < l / 3.4; i++) { const n: V3 = [q[0] + g.sway * 0.1 + (hsh(i, x, 1, 4) - 0.5) * 1.1, q[1] + (i === 0 ? 0.8 : -0.1), q[2] - 3.5]; if (n[2] < 1) break; m.cap(Part.Extra, q, n, 0.4, CORD, true); m.fill(Part.Extra, [n[0] - 1.15, n[1] - 0.2, n[2] - 1], [n[0] + 1.15, n[1] + 1, n[2] + 1.2], (X, _Y, Z) => (Math.abs(Z - n[2] - 0.3) < 0.3 && Math.abs(X - n[0]) < 0.8 ? INK : i % 2 ? TAG : TAG2), true); q = n; } }
    for (const s of [-1, 1]) b.hball([s * 1.9, 4.6, 36], 1.3, 1.4, 1.2, HOLE); b.eyes(1.9, 5.4, 36, EYE);
    // 冠：大きすぎて傾いている。
    b.head([-7.4, -7.4, 37.8], [7.4, 7.4, 48], (x, y, z) => { const Z = z - 1.4 - x * 0.3, q = Math.hypot(x, y), a = Math.atan2(x, y); if (q < 4.3 || q > 5.5 || Z < 38) return 0; const sp = Math.abs(((a * 7) / 6.2832 + 7.5) % 1 - 0.5) * 2, top = 40.6 + Math.max(0, 1 - sp * 1.7) * 3.6; if (Z > top || (a > 2.1 && a < 2.7 && Z > 40)) return 0; return Z < 40 && q > 4.9 && Math.abs(sp) < 0.24 ? GEM : Z < 38.8 || Math.abs(Z - 40.4) < 0.4 ? S.GOLD : CROWN; }, Part.Extra);
  },
};
