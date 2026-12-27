// 名を消された番人（地下墓所の底）。門の番人の名は一枚の石に並び、どれも削られた。自分の名を彫っては削り、また彫った者（story.ts の遺品の文）。
// 名の石を背負い、石工の長い鑿と木槌を持つ。兜の面は、名と一緒に平らに削られ、覗き穴は鑿の跡の一筋だけ。
// 輪郭：頭より高く突き出す墓石を背にした深い猫背、細い脚、背丈ほどの鑿、短い槌。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, norm } from '../arms';
import { Body, R, reel, rig, stride, type BossArt, type Rig } from './body';

const SLAB = 32, SLAB2 = 33, CUT = 34, FRESH = 35, CLOAK = 36, CLOAK2 = 37, HELM = 38, SCRAPE = 39, EYE = 40, VOID = 41, WRAP = 42, SKIN = 43, IRON = 44, TIP = 45, HEAD = 46, LIN = 47;
const mats = ARM_MATS.slice();
mats[SLAB] = { r: R(0xc6c8ba, 0x989b90, 0x676a64, 0x40433f) }; mats[SLAB2] = { r: R(0x82887a, 0x5e6358, 0x3e423b, 0x272a26) }; mats[CUT] = { r: R(0x4c4e4c, 0x343635, 0x222424, 0x151617) }; mats[FRESH] = { r: R(0xeceade, 0xc2bfb0, 0x86837a, 0x504f4a) };
mats[CLOAK] = { r: R(0x5c7078, 0x3f5058, 0x293439, 0x181f23) }; mats[CLOAK2] = { r: R(0x42525a, 0x2d393f, 0x1d2529, 0x111619) }; mats[HELM] = { r: R(0x7c6c5c, 0x594c41, 0x3a322b, 0x241f1b) }; mats[SCRAPE] = { r: R(0xd6cec0, 0xa79f92, 0x6f6960, 0x45413c) };
mats[EYE] = { r: R(0xffd9a0, 0xffd9a0, 0xffd9a0, 0xffd9a0), flat: 0xffd08a, glow: true }; mats[VOID] = { r: R(0x0a0908, 0x0a0908, 0x0a0908, 0x0a0908), flat: 0x0a0908 }; mats[WRAP] = { r: R(0xb09a76, 0x836f53, 0x574937, 0x362d23) }; mats[SKIN] = { r: R(0xa89c86, 0x7c7262, 0x504a40, 0x312d28) };
mats[IRON] = { r: R(0x70747c, 0x4a4e56, 0x2e3137, 0x1b1d21) }; mats[TIP] = { r: R(0xf0f2f2, 0xbcc4c8, 0x7a8288, 0x484e54) }; mats[HEAD] = { r: R(0xa07c50, 0x755838, 0x4b3825, 0x2e2318) }; mats[LIN] = { r: R(0xd4c8aa, 0xa3967b, 0x6d6453, 0x443f35) };

interface Look { g: Rig; /** 槌を持つ左手の、槌の向き。 */ mal: V3; /** 石を前へ下ろして、盾にしているか。 */ wall: boolean }
function pose(p: string, f: number): Look {
  const o = (g: Rig, mal: V3 = [0.2, 0.5, -0.84], wall = false): Look => ({ g, mal, wall }), low = { lean: 0.42, nod: -0.24 };
  switch (p) {
    case 'attack': // 鑿の突き
      if (f < 2) return o(rig({ ...low, drop: 2 + f, twist: -0.4 - f * 0.4, footR: [-3.6, -4 - f, 0], footL: [3.4, 3, 0], handR: [-8.6, -1 - f * 3.4, 17], handL: [4, 9 - f, 18], dir: [0.12 + f * 0.05, 0.99, 0.04], edge: [1, 0, 0], sway: -0.3 }), [0.3, -0.4, 0.86]);
      return o(rig({ ...low, lean: 0.62, drop: f === 2 ? 4 : 3.6, twist: 0.5, footR: [-3, -6, 0], footL: [3.4, 7, 0], handR: [-1.4, f === 2 ? 14 : 12, 17], handL: [9, -1, 17], dir: [0.02, 1, -0.04], edge: [1, 0, 0], sway: f === 2 ? 3 : 1.6 }), [0.6, -0.5, 0.6]);
    case 'sweep': { // 鑿の柄を長く持ち、低く刈る
      const A: V3[] = [[-0.86, 0.1, 0.5], [-0.6, -0.78, 0.2], [0.06, 1, -0.16], [0.95, 0.2, -0.24]], H: V3[] = [[-9.4, 1, 18], [-9, -4.6, 18], [-1.6, 11.4, 14.6], [6.4, 7.4, 14]];
      return o(rig({ ...low, lean: [0.34, 0.3, 0.6, 0.52][f], drop: [1.4, 2.4, 4, 3.6][f], twist: [-0.5, -1, 0.3, 0.95][f], footR: [-3.6, -4, 0], footL: [3.6, f < 2 ? 2 : 6, 0], handR: H[f], handL: [[8, 4, 18], [6, 6, 19], [10, 0, 18], [11, -4, 19]][f] as V3, dir: A[f], edge: [0, 0, 1], sway: [0.2, 0, 3, 1.6][f] }), [0.5, -0.3, 0.8]); }
    case 'slam': { // 鑿を床に立て、槌で打ち込む
      const h: V3[] = [[9, 3, 24], [9.6, -1.6, 35], [0.4, 9.6, 24.6], [1.4, 9.6, 26]];
      return o(rig({ lean: [0.24, 0, 0.56, 0.5][f], nod: 0.2, drop: [1, 0, 3.6, 3.2][f], twist: [0.2, 0.5, -0.3, -0.2][f], footR: [-3.8, -2, 0], footL: [4, 3, 0], handR: [-0.6, 11, 15.4], handL: h[f], dir: [0, 0.04, -1], edge: [1, 0, 0], sway: [0.2, 0, 2.6, 1.2][f] }), ([[0.3, 0.2, 0.93], [0.1, -0.7, 0.7], [-0.72, 0.68, 0.06], [-0.6, 0.72, 0.3]] as V3[])[f]); }
    case 'crouch': return o(rig({ lean: 0.72, nod: -0.5, drop: 5, twist: -0.5, footR: [-4, -6, 0], footL: [3.6, 4.6, 0], handR: [-8.4, -5, 12], handL: [6.4, 9.6, 6], dir: [0.1, 0.98, 0.16], edge: [1, 0, 0], sway: -0.6 }), [0.7, 0.4, -0.5]);
    case 'run': return o(rig({ lean: 0.86, nod: -0.6, drop: 4.4, twist: 0.3, footR: [-3, f ? 6 : -7, f ? 0 : 2], footL: [3, f ? -7 : 6, f ? 2 : 0], handR: [-3.4, 12.4, 14.6], handL: [9.6, -6, 17], dir: [0.03, 1, -0.02], edge: [1, 0, 0], sway: 3.6 }), [0.3, -0.9, 0.3]);
    case 'guard': return o(rig({ lean: 0.2, nod: 0.1, drop: 3.6, footR: [-4, -4, 0], footL: [4, -1, 0], handR: [-7.6, 7.4, 21], handL: [7.8, 7.4, 22], dir: [-0.24, -0.1, 0.96], edge: [1, 0, 0] }), [0.2, 0.1, 0.95], true);
    case 'heave': return o(rig({ lean: f ? -0.1 : 0.5, nod: -0.4, drop: f ? 0 : 4.6, footR: [-4, -3, f ? 3 : 0], footL: [4, 2, f ? 1.4 : 0], handR: [-6, f ? 0 : 6, f ? 34 : 18], handL: [9, f ? -2 : 4, f ? 28 : 16], dir: [0.1, f ? 0.36 : 0.7, f ? -0.93 : -0.7], edge: [1, 0, 0], sway: f ? 3 : 0 }), [0.3, -0.3, 0.9]);
    case 'kneel': return o(rig({ kneel: true, drop: 8.4, lean: 0.5, nod: 0.5, handR: [-3, 9.6, 10], handL: [6, 9, 14], dir: [0.1, 0.36, -0.93], edge: [1, 0, 0] }), [-0.7, 0.5, 0.4]);
    case 'stagger': return o({ ...reel(f), lean: -0.3 - f * 0.12, handR: [-11, 1, 16], dir: [-0.7, 0.3, -0.6], handL: [11, 0, 21] }, [0.7, -0.2, 0.6]);
    case 'down':
      if (f < 2) return o(rig({ kneel: !f, drop: f ? 6.1 : 9.8, lean: f ? 0.05 : 0.27, nod: 0.24, twist: 0.19,
        handR: [-7, 5, 9], dir: [-0.36, 0.22, -0.92], handL: [9, 4, 13] }), [0.57, 0.34, -0.84]);
      return o(rig({ handR: [-9, 0.6, 12], dir: [-0.14, 0.1, -0.98], handL: [8.6, 0.6, 13] }), [0.2, 0.1, -0.95]);
    default: { const g = rig({ ...low, footR: [-2.6, 0, 0], footL: [2.6, 0, 0], drop: 1.4 }); stride(g, f, 4, 1.6); const s = Math.sin((f / 4) * 6.2832); g.lean = 0.42; g.nod = -0.24; g.handR = [-8.6, 5.6 + s, 17]; g.dir = [-0.08, 0.12, 0.99]; g.edge = [1, 0, 0]; g.handL = [7.6, 2 - s * 2, 11]; return o(g); }
  }
}

export const NAMELESS: BossArt = {
  r: 1.9, half: 31, height: 60, span: { attack: 39, sweep: 37, run: 38 }, mats, n: { walk: 4, attack: 4, sweep: 4, slam: 4, crouch: 1, run: 2, guard: 1, heave: 2, kneel: 1, stagger: 2, down: 3 }, laid: 18,
  make(m, p, f) {
    const { g, mal, wall } = pose(p, f), b = new Body(m, g, { hip: 14.6, waist: 16.6, sho: 24.6, head: 26.6, wide: 5.4 }), kneel = !!g.kneel;
    b.legs({ thigh: 1.7, shin: 1.3, mat: CLOAK2, low: WRAP, boot: S.HIDE, foot: 1.7, hipX: 2.2 });
    b.barrel(13.6, 25.6, (k) => [3.6 + Math.sin(k * 2.7) * 1.9, 3 + Math.sin(k * 2.4) * 1], (x, y, z) => (y > 0 && z < 23 && Math.abs((((z + Math.abs(x) * 0.4) % 2.2) + 2.2) % 2.2 - 1.1) < 0.35 ? LIN : Math.abs(((x + 9) % 2.2) - 1.1) < 0.3 ? S.BRONZE : HELM));
    // 腰から前へ垂れる石工の前掛け。石の粉で白い。差してあるのは、削りつぶした短い鑿。
    { const top = 15.6 - g.drop; m.fill(Part.Body, [-5, -3, 1], [5, 14, top + 1.4], (x, y, z) => { const q = (top - z) / 13, ff = Math.max(g.footL[1], g.footR[1]) * Math.max(0, q) * 0.5, at = 3.6 + q * 1.2 + ff + (kneel ? q * 4 : 0) + Math.sin(x * 1.4) * 0.35; if (Math.abs(x) > 3.4 + q || Math.abs(y - at) > 0.9 || z < 3.4 + hsh(x * 0.8, 0, 0, 3) * 2) return 0; return hsh(x * 0.6, 0, z * 0.6, 5) < 0.3 ? FRESH : WRAP; }, true); }
    b.barrel(13.8, 15.4, () => [4.6, 4], S.HIDE); for (let i = -1; i < 2; i++) { const q = b.T([i * 1.8 - 1, 4.4, 15]); m.cap(Part.Extra, q, add(q, [0, 0.2, 3]), 0.5, i ? IRON : S.RUST, true); }
    // 頭巾付きの短い外套。肩で裂け、背の石の下へ潜る。
    m.fill(Part.Extra, [-12, -16, 2], [12, 6, 27], (x, y, z) => { const sh = b.T([0, -1.4, 24.6]), q = (sh[2] - z) / (sh[2] - 4); if (q < 0 || q > 1) return 0; const w = 5.6 + q * 2.4, at = sh[1] - 2.4 - q * 1.6 - g.sway * q * q * 3 + Math.sin(x * 1.5 + q * 2) * (0.3 + q * 0.6); if (Math.abs(x) > w || Math.abs(y - at) > 0.9 || (q > 0.55 && hsh(x * 0.5, 0, z * 0.2, 7) < (q - 0.5) * 1.3)) return 0; return Math.sin(x * 1.5 + q * 2) < -0.5 ? CLOAK2 : CLOAK; }, true);
    b.torso([-7.6, -5.4, 19.8], [7.6, 5.4, 27.4], (x, y, z) => { const k = (27.4 - z) / 7.6, w = 2.6 + k * 5, d = 3.2 + k * 1.8, e = Math.hypot(x / w, y / d); if (e > 1 || e < 0.66 || z < 20.6 + hsh(x * 0.7, y * 0.7, 0, 9) * 2.6 || (y > 2 && Math.abs(x) < k * 2.4)) return 0; return Math.sin(Math.atan2(y, x) * 9 + z * 0.8) < -0.45 ? CLOAK2 : CLOAK; }, Part.Extra);
    // 名の石：上の丸い墓石。名の列は、どれも鑿で潰してある。下の端の一行だけ、まだ字の形が残る。
    const stone = (x: number, y: number, z: number): number => {
      const h = 27, w = 8, arch = z > h - w ? Math.hypot(x, z - (h - w)) > w : false; if (Math.abs(x) > w || z < 0 || z > h || arch || Math.abs(y) > 1.6) return 0;
      if (z > h - 5 && x > 2.6 && x + z - h > hsh(x * 0.8, 0, 0, 2) * 1.4 - 0.4) return 0; // 欠けた肩
      if (Math.abs(y) > 0.7) { const rim = z > h - w ? w - Math.hypot(x, z - (h - w)) : w - Math.abs(x); if (rim < 1) return SLAB2; if (rim < 1.6) return CUT; const row = Math.floor(z / 3), v = z - row * 3; if (z < 3.2 && z > 1) return Math.abs(((x + 9) % 1.7) - 0.85) < 0.36 || (v > 1.4 && v < 2 && hsh(Math.floor(x / 1.7), 0, 1) < 0.5) ? CUT : SLAB; if (z > 3.4 && v > 0.8 && v < 2.5 && Math.abs(x) < 5.6 - hsh(row, 0, 0, 3) * 2.4) return hsh(x * 0.7 + z * 0.9, 0, x * 0.4 - z * 0.3, 4) < 0.42 ? FRESH : hsh(x, 0, z, 6) < 0.3 ? CUT : SLAB2; }
      return hsh(x * 0.5, y, z * 0.5, 8) < 0.22 ? SLAB2 : SLAB;
    };
    if (wall) m.fill(Part.ItemL, [-9, 8, 0], [9, 14, 28], (x, y, z) => stone(x, y - 10.6, z), true);
    else {
      b.torso([-9, -8, 12], [9, -3.6, 41], (x, y, z) => stone(x, y + 5.8, z - 13), Part.ItemL);
      for (const s of [-1, 1]) { b.line([b.T([s * 4.6, -4, 27]), b.T([s * 4.2, 0, 26.4]), b.T([s * 3.8, 3.8, 23]), b.T([s * 4.4, 3.4, 18]), b.T([s * 5, -3.8, 16])], 0.62, (i) => (i % 2 ? IRON : S.RUST), Part.Extra); }
    }
    // 腕：長く細い。前腕の布は、石の粉で白い。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.ArmR : Part.ArmL, h = s < 0 ? g.handR : g.handL, el = b.arm(s, { up: 1.5, fore: 1.2, mat: CLOAK2, low: SKIN, hand: SKIN, fist: 1.5, out: 2 }); m.cap(part, lerp3(el, h, 0.1), lerp3(el, h, 0.7), 1.45, (_x, _y, _z, t) => (((t * 6) | 0) % 2 ? LIN : FRESH)); m.ell(part, b.T([s * 5.8, 0, 24.4]), 2.3, 2.3, 1.9, HELM); }
    // 兜：面だけが、平らに削り落とされている。覗き穴は、斜めに走る鑿の跡。
    b.head([-4, -4.4, 24.8], [4, 4.6, 36], (x, y, z) => { const k = (z - 24.8) / 8, w = k < 0.7 ? 3.1 : 3.1 * Math.sqrt(Math.max(0, 1 - ((k - 0.7) / 0.66) ** 2)); if (y > 2.7) return 0; if (Math.hypot(x / w, (y + 0.1) / (w * 1.16)) > 1) return 0; if (y > 1.5) { const sl = z - 29.4 - x * 0.5; if (Math.abs(sl) < 0.62 && Math.abs(x) < 2.5) return VOID; return hsh(x * 0.8 - z * 0.5, 0, x * 0.6 + z * 0.7, 3) < 0.34 ? FRESH : SCRAPE; } return Math.abs(x) < 0.6 && k > 0.7 ? S.BRONZE : HELM; });
    { const q = b.H([-1.2, 2.5, 28.8]), r = b.H([1.2, 2.5, 30]); for (const e of [q, r]) m.ell(Part.Head, e, 0.62, 0.62, 0.55, EYE); }
    b.head([-4.6, -5.4, 24.4], [4.6, 2.4, 35], (x, y, z) => { const e = Math.hypot(x / 4.1, (y + 0.4) / 4.5, (z - 29) / 5.4); return e > 1 || e < 0.84 || y > 1.2 - Math.abs(z - 29) * 0.1 ? 0 : hsh(x * 0.5, y * 0.5, z * 0.3, 2) < 0.3 ? CLOAK2 : CLOAK; }, Part.Extra);
    // 鑿：八角の鉄の棒。先は平たく広がり、頭は叩かれて潰れている。
    if (wall) { const a = b.hold(g.handR, g.dir, g.edge, Part.ItemR); a.rod(-9, 14, 0.8, IRON); a.slab(13, 21, 0.7, (t) => { const h = 1 + (t - 13) * 0.14; return [-h, h]; }, (t) => (t > 18.4 ? TIP : IRON)); }
    else { const a = b.hold(g.handR, g.dir, g.edge), up = p === 'slam' ? 9 : 14; a.rod(-up, 17, 0.85, IRON); a.rod(-up - 1, -up + 0.8, 1.7, S.RUST); a.rod(-3, 3, 1.05, WRAP); a.slab(p === 'slam' ? 8 : 16, p === 'slam' ? 15.4 : 25, 0.85, (t) => { const h = 1 + Math.max(0, t - (p === 'slam' ? 8 : 16)) * 0.14; return [-h, h]; }, (t) => (t > (p === 'slam' ? 12.6 : 21.4) ? TIP : IRON)); }
    // 木槌。
    { const d = norm(mal), a = b.hold(g.handL, d, Math.abs(d[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1], Part.Extra); a.rod(-2.4, 8, 0.7, S.WOOD); a.slab(6, 11.4, 2.1, () => [-3.4, 3.4], (_t, u) => (Math.abs(u) > 2.6 ? S.PALE : Math.abs(Math.abs(u) - 1.9) < 0.4 ? IRON : HEAD)); }
  },
};
