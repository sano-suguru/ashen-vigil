// 宿に沈んだ者たち（沈んだ宿場）。水が来た夜、満室の寝台ごと沈んだ泊まり客。敷布と綱が絡んでほどけず、寝台が、客の腕で這う。
// 輪郭：柱の折れた天蓋の寝台と、その上に盛り上がった人の塊。寝台の柱に宿の吊り看板、胸に十一本の鍵。打つのは、何人もの腕を撚り合わせた大腕。
import { Part, add, hsh, lerp3, type Model, type V3 } from '../kit';
import { ARM_MATS, S, norm } from '../arms';
import { R, type BossArt } from './body';
import { Frame } from './frame';

const SK = 32, SK2 = 33, SK3 = 34, SHEET = 35, SHEET2 = 36, FRAME = 37, FRAME2 = 38, DARK = 39, EYE = 40, HAIR = 41, SIGN = 42, SIGN2 = 43, KEY = 44, NAIL = 45, TICK = 46;
const mats = ARM_MATS.slice();
mats[SK] = { r: R(0xaeb394, 0x838b72, 0x575f50, 0x353b34) }; mats[SK2] = { r: R(0x9b9a86, 0x716f62, 0x4a4943, 0x2e2d2a) }; mats[SK3] = { r: R(0x8d9f92, 0x64756b, 0x424f4a, 0x29322f) }; mats[SHEET] = { r: R(0xd6cdb2, 0xaba186, 0x766d58, 0x49433a) }; mats[SHEET2] = { r: R(0xa9966f, 0x7f6d4f, 0x554836, 0x352d24) };
mats[FRAME] = { r: R(0x7d5a3c, 0x573d2a, 0x3a291e, 0x241a14) }; mats[FRAME2] = { r: R(0x5e4632, 0x413124, 0x2b2119, 0x1a1511) }; mats[DARK] = { r: R(0x1b1512, 0x1b1512, 0x120e0c, 0x0b0908), flat: 0x15100e }; mats[EYE] = { r: R(0xf0e070, 0xf0e070, 0xf0e070, 0xf0e070), flat: 0xf0e070, glow: true }; mats[HAIR] = { r: R(0x4e4a3c, 0x353229, 0x23211c, 0x151412) };
mats[SIGN] = { r: R(0x9c4a34, 0x743426, 0x4c231c, 0x2f1713) }; mats[SIGN2] = { r: R(0xe0c478, 0xb09650, 0x786436, 0x4b3f25) }; mats[KEY] = { r: R(0xf0cf78, 0xb8924a, 0x7a5e30, 0x4a3a20) }; mats[NAIL] = { r: R(0x57503f, 0x3d382d, 0x28251f, 0x181613) }; mats[TICK] = { r: R(0x8e8a94, 0x64616e, 0x43414c, 0x2a2931) };

interface Pose { pitch: number; roll: number; yaw: number; by: V3; hand: V3; open: number; gait: number; rear: number; gape: number; spread: number }
function pose(p: string, f: number): Pose {
  const b: Pose = { pitch: 0, roll: 0, yaw: 0, by: [0, 0, 0], hand: [-15, 9, 13], open: 0.4, gait: -1, rear: 0, gape: 0.2, spread: 1 };
  switch (p) {
    case 'slam': return { ...b, ...([{ pitch: -0.12, hand: [-14, 2, 36], rear: 0.2, open: 0.2 }, { pitch: -0.3, hand: [-7, -8, 47], rear: 0.35, open: 0, by: [0, -2, 1] }, { pitch: 0.2, hand: [-3, 27, 5], rear: -0.3, open: 0, by: [0, 3, -1], spread: 1.2 }, { pitch: 0.24, hand: [-3, 26, 3.6], rear: -0.36, open: 0.3, by: [0, 3, -2], spread: 1.25 }] as Partial<Pose>[])[f] };
    case 'grab': return { ...b, ...([{ yaw: -0.2, hand: [-20, -3, 22], open: 0.8, rear: 0.1 }, { yaw: -0.42, hand: [-22, -14, 24], open: 1, rear: 0.2, by: [0, -2, 0] }, { yaw: 0.16, pitch: 0.12, hand: [-2, 34, 15], open: 1, rear: -0.2, by: [0, 3, 0], gape: 0.8 }, { yaw: 0.2, pitch: 0.06, hand: [0, 23, 16], open: 0, rear: 0, by: [0, 1, 0], gape: 0.6 }] as Partial<Pose>[])[f] };
    case 'attack': return { ...b, ...([{ pitch: -0.1, rear: 0.25, gape: 0.4, hand: [-16, 0, 11] }, { pitch: -0.24, rear: 0.55, gape: 0.7, hand: [-18, -4, 9], by: [0, -2, 0] }, { pitch: 0.18, rear: -0.45, gape: 2, hand: [-17, 8, 7], by: [0, 3, 0], spread: 1.15 }, { pitch: 0.1, rear: -0.25, gape: 1.4, hand: [-17, 7, 8], by: [0, 2, 0], spread: 1.1 }] as Partial<Pose>[])[f] };
    case 'guard': return { ...b, by: [0, 0, -3], spread: 1.25, rear: -0.15, hand: [-9, 15, 14], open: 0.2 };
    case 'stagger': return { ...b, roll: f ? -0.34 : -0.2, pitch: -0.12, by: [2, -2, -2 - f], hand: [-19, 0, 24 - f * 5], open: 1, rear: 0.3, gape: 1, spread: 1.2, gait: 0.6 + f };
    case 'down': return { ...b, roll: 0.24, pitch: 0.06, by: [0, 0, -7.4], hand: [-24, 12, 2.2], open: 1, rear: -0.7, gape: 1, spread: 1.6 };
    default: { const a = (f / 4) * 6.2832; return { ...b, gait: f, pitch: Math.sin(a * 2) * 0.03, roll: Math.sin(a) * 0.07, by: [Math.sin(a) * 0.6, 0, Math.abs(Math.cos(a)) * 0.7], hand: [-16, 8 + Math.sin(a) * 3, 9.5], rear: Math.sin(a) * 0.05 }; }
  }
}
/** 痩せた腕と、指の開いた手。 */
function limb(m: Model, part: Part, a: V3, k: V3, h: V3, r: number, mat: number, palm: V3, open = 1): void {
  m.cap(part, a, k, r, mat); m.cap(part, k, h, r * 0.78, mat); m.ell(part, k, r * 1.12, r * 1.12, r * 1.12, mat); m.ell(part, h, r * 1.05, r * 1.05, r * 0.8, mat);
  const d = norm(palm), s = norm([-d[1], d[0], 0.001]); for (let i = -1.5; i <= 1.5; i++) { const e: V3 = [h[0] + d[0] * r * 2 + s[0] * i * r * 0.8 * open, h[1] + d[1] * r * 2 + s[1] * i * r * 0.8 * open, Math.max(0.5, h[2] + d[2] * r * 2 - 0.3)]; m.cap(part, h, e, r * 0.36, mat, true); m.ell(part, e, r * 0.36, r * 0.36, r * 0.36, NAIL); }
}

export const PLAGUE: BossArt = {
  r: 1.9, half: 42, height: 60, mats, n: { walk: 4, slam: 4, grab: 4, attack: 4, guard: 1, stagger: 2, down: 1 },
  make(m, p, f) {
    const g = pose(p, f), F = new Frame(m, [0, 0, 11], g.pitch, g.roll, g.yaw, g.by), dead = p === 'down';
    // 寝台の枠と、藁の敷物。
    F.fill(Part.Body, [-9.4, -14, 9], [9.4, 14, 11.6], (x, y, z) => (Math.abs(x) > 8 || Math.abs(y) > 12.6 ? (Math.sin(y * 1.7 + x) > 0.7 ? FRAME2 : FRAME) : z < 10 ? FRAME2 : TICK));
    F.fill(Part.Body, [-8.6, -13, 11.4], [8.6, 13.2, 14.4], (x, y, z) => ((Math.abs(x) / 8.6) ** 6 + (Math.abs(y) / 13.2) ** 8 > 1 ? 0 : z < 12.4 && Math.sin(x * 1.2) > 0 ? SHEET : TICK));
    // 頭板：丸い山形。真ん中に掘った杯の印。
    F.fill(Part.Body, [-9.4, -15.4, 9], [9.4, -13.6, 28], (x, y, z) => { const t = 21 + 5 * Math.cos(x * 0.2) - (x > 5 ? 3 * hsh(x, 1, 1) : 0); if (z > t) return 0; return z > t - 1.4 ? FRAME : y < -14.4 && Math.abs(Math.hypot(x, z - 19) - 3.2) < 0.7 ? SIGN2 : Math.sin(x * 1.5) > 0.6 ? FRAME2 : FRAME; });
    F.fill(Part.Body, [-9.4, 13, 9], [9.4, 14.6, 16], (x, _y, z) => (z > 14.6 + Math.cos(x * 0.3) * 1.2 ? 0 : Math.sin(x * 1.5) > 0.6 ? FRAME2 : FRAME));
    // 天蓋の柱。一本は折れ、二本に梁と裂けた垂れ幕が残る。
    const posts: [number, number, number][] = [[-9, -14.4, 41], [9, -14.4, 39], [9, 13.8, 34], [-9, 13.8, 19]];
    for (const [x, y, z] of posts) { F.cap(Part.Body, [x, y, 7], [x, y, z], 1.15, FRAME); for (let k = 12; k < z; k += 7) F.ell(Part.Body, [x, y, k], 1.7, 1.7, 1, FRAME2); F.ell(Part.Body, [x, y, z], z > 30 ? 1.8 : 0.9, z > 30 ? 1.8 : 0.9, z > 30 ? 2 : 1.4, FRAME2); }
    F.cap(Part.Body, [-10.4, -14.4, 39], [10.4, -14.4, 37.4], 0.95, FRAME); F.cap(Part.Body, [9, -16, 37], [9, 16.4, 32.6], 0.95, FRAME); F.cap(Part.Body, [7, 13.8, 33.4], [19.4, 13.8, 33.4], 0.95, FRAME);
    F.fill(Part.Extra, [8.2, -13.6, 14], [9.6, 12, 37], (_x, y, z) => { const top = 36.6 - (y + 14.4) * 0.15; if (z > top) return 0; const low = 21 + Math.sin(y * 0.7) * 3 + hsh(Math.round(y * 0.7), 2, 3) * 9 + Math.max(0, 4 - y) * 0.3; return z < low ? 0 : Math.sin(y * 1.4) > 0.2 ? SHEET2 : SHEET; }, true);
    // 吊り看板：天蓋の梁の先に下がった、宿の杯。
    { const s = F.P([14.4, 13.8, 33.4]), w = p === 'walk' ? Math.sin(f * 1.57) * 0.8 : 0; for (const k of [-2.6, 2.6]) m.cap(Part.Extra, [s[0] + k, s[1], s[2]], [s[0] + k + w, s[1], s[2] - 3], 0.35, S.DARK, true); m.cap(Part.Extra, [s[0] - 3.4, s[1], s[2]], [s[0] + 3.4, s[1], s[2]], 0.6, S.DARK); m.fill(Part.Extra, [s[0] - 5, s[1] - 0.8, s[2] - 11.4], [s[0] + 5 + w, s[1] + 0.8, s[2] - 3], (x, _y, z) => { const u = x - s[0] - w, v = z - s[2] + 7.2; if (Math.abs(u) > 4.6 || Math.abs(v) > 4 || (u > 3 && v < -2.4)) return 0; if (Math.abs(u) > 3.9 || Math.abs(v) > 3.3) return FRAME2; const cup = (v > -0.6 && v < 2.2 && Math.abs(u) < 1.9 - (2.2 - v) * 0.2) || (Math.abs(u) < 0.5 && v <= -0.6 && v > -2) || (Math.abs(v + 2.2) < 0.45 && Math.abs(u) < 1.5); return cup ? SIGN2 : SIGN; }); }
    // 這う腕：寝台の下から左右に四本ずつ。折れた肘が枠より高く張り出す。
    for (let i = 0; i < 8; i++) {
      const s = i % 2 ? 1 : -1, j = i >> 1, y0 = -11 + j * 7.4, ph = g.gait < 0 ? 0 : ((g.gait / 4) * 6.2832) + (j % 2 ? 0 : 3.14) + (s > 0 ? 1.6 : 0), st = g.gait < 0 ? 0 : Math.sin(ph) * 2.6, up = g.gait < 0 ? 0 : Math.max(0, Math.cos(ph)) * 2.4, a = F.P([s * 7.6, y0, 9.4]), k0 = F.P([s * (13 + (j % 2)) * (0.6 + g.spread * 0.4), y0 + (j - 1.5) * 1.4, 13.6]);
      const h: V3 = [s * (14.4 + hsh(i, 1, 1) * 2.4) * g.spread, y0 * 1.12 + st + (j - 1.5) * 1.6, 0.9 + up], k: V3 = dead ? [k0[0] + s * 2, k0[1], 3] : k0;
      limb(m, s < 0 ? Part.LegR : Part.LegL, a, k, h, 1.55, [SK, SK2, SK3][i % 3], [s * 0.7, 0.7, -0.4]); if (i % 3 === 0) m.cap(s < 0 ? Part.LegR : Part.LegL, lerp3(a, k, 0.3), lerp3(a, k, 0.8), 1.9, SHEET2);
    }
    // 客の塊：敷布にくるまれた胴が三つ、寄り合って起き上がる。
    const B = new Frame(m, [0, -2, 13], g.pitch * 0.6 - g.rear * 0.9, g.roll, g.yaw, g.by), wrap = (x: number, y: number, z: number): number => { const w = Math.sin(z * 1.5 + x * 0.5 + Math.sin(y * 0.6) * 1.4); return w > 0.72 ? S.CORD : w < -0.55 ? SHEET2 : SHEET; };
    B.ell(Part.Body, [0, -1.6, 17], 7.6, 8.6, 7.4, wrap); B.ell(Part.Body, [-0.6, -3, 25], 6, 5.8, 8.4, wrap); B.ell(Part.Body, [4.4, 1, 21], 3.8, 4.4, 6, wrap); B.ell(Part.Body, [-4.6, 1.4, 20.4], 3.6, 4.2, 5.6, wrap);
    for (let i = 0; i < 4; i++) B.cap(Part.Body, [-6 + i * 3.4, 6.4 - Math.abs(i - 1.5) * 0.8, 13.6], [-6.4 + i * 3.6, 12.4 + (i % 2) * 1.6, 14.4], 1.6, i % 2 ? SHEET : SHEET2);
    // 顔：ひとつは大きく前へ、残りは敷布の間から。
    B.face(Part.Head, [-0.4, 1.8, 33.4], 1.25, { skin: SK, dark: DARK, eye: EYE, hair: HAIR, gape: g.gape }); B.cap(Part.Body, [-0.4, -1, 28], [-0.4, 0.8, 31], 2, SK);
    B.face(Part.Head, [5.4, 3, 27.4], 0.98, { skin: SK3, dark: DARK, eye: EYE, gape: g.gape * 0.8 }); B.face(Part.Head, [-5.8, 3.4, 26], 0.95, { skin: SK2, dark: DARK, eye: EYE, hair: HAIR, gape: g.gape * 0.6 }); B.face(Part.Head, [2.2, 6, 20.6], 0.9, { skin: SK, dark: DARK, eye: EYE, gape: g.gape * 0.5 + 0.2 }); B.face(Part.Head, [-3, 6.6, 18.4], 0.8, { skin: SK3, dark: DARK, hair: HAIR }); B.face(Part.Head, [-3.4, -5, 34.4], 0.9, { skin: SK2, dark: DARK, eye: EYE, gape: g.gape * 0.6 });
    // 空へ伸ばした腕と、隣の者を抱えたままの腕。
    { const a = B.P([5.4, -3, 27]), k = B.P([10, -2, 33]), h = B.P([9.4 + g.open, 2.4, 40]); limb(m, Part.ArmL, a, k, h, 1.35, SK2, B.D([0.2, 0.5, 0.9])); const c = B.P([-3, -6, 30]), d = B.P([-8, -6.6, 37]), e = B.P([-6.4, -3.4, 43]); limb(m, Part.ArmL, c, d, e, 1.2, SK3, B.D([0.3, 0.4, 0.9])); const u = B.P([6.6, 2, 21]), v = B.P([5, 8, 24]), w = B.P([0, 7.4, 26.4]); limb(m, Part.ArmL, u, v, w, 1.2, SK, B.D([-1, 0, 0.1]), 0.8); }
    // 鍵の束。
    { const c = B.P([1.8, 7.6, 25]); for (let i = 0; i < 11; i++) { const a = i * 0.42 - 2.1, L = 2.6 + (i % 3) * 0.7, e: V3 = [c[0] + Math.sin(a) * L * 0.8, c[1] + 0.4, c[2] - 1 - Math.cos(a * 0.6) * L]; m.cap(Part.Extra, c, e, 0.42, KEY, true); m.ell(Part.Extra, e, 0.7, 0.5, 0.7, KEY); } m.disk(Part.Extra, c, [0, 1, 0], 1.5, 0.5, (_x, _y, _z, q) => (q < 0.5 ? 0 : KEY)); }
    // 撚り合わせた大腕：肩から手まで、三人分の腕が縄のように巻く。先は手の塊。
    { const a = B.P([-6, 0, 25]), h: V3 = g.hand, mid = add(lerp3(a, h, 0.48), [-3.4, -1.4, p === 'slam' && f < 2 ? 0 : 5]), at = (t: number): V3 => { const u = lerp3(a, mid, t), v = lerp3(mid, h, t); return lerp3(u, v, t); }, n = 26;
      for (let q = 0; q < 3; q++) { let o: V3 | null = null; for (let i = 0; i <= n; i++) { const t = i / n, c = at(t), w = t * 9 + q * 2.094, rr = 1.9 + t * 0.5, e: V3 = [c[0] + Math.cos(w) * rr, c[1] + Math.sin(w) * rr * 0.6, c[2] + Math.sin(w) * rr * 0.8]; if (o) m.cap(Part.ItemR, o, e, 1.75, i % 9 === 4 ? S.CORD : i % 9 === 5 ? SHEET : [SK, SK3, SK2][q]); o = e; } }
      const d = norm(add(h, [-mid[0], -mid[1], -mid[2]])); m.ell(Part.ItemR, h, 3.4, 3.4, 3.2, (x, y, z) => (hsh(Math.round(x * 0.6), Math.round(y * 0.6), Math.round(z * 0.6), 2) < 0.4 ? SK3 : SK));
      const s = norm([-d[1], d[0], 0.001]); for (let i = 0; i < 7; i++) { const w = (i - 3) * 0.4 * (0.5 + g.open), l = 5.4 - Math.abs(i - 3) * 0.5, up = (i % 2 ? 0.45 : -0.25) * (0.4 + g.open), e: V3 = [h[0] + (d[0] * Math.cos(w) + s[0] * Math.sin(w)) * l, h[1] + (d[1] * Math.cos(w) + s[1] * Math.sin(w)) * l, Math.max(0.8, h[2] + (d[2] * Math.cos(w) + up) * l)]; const k = add(lerp3(h, e, 0.55), [0, 0, 1.2 * (1 - g.open)]); m.cap(Part.ItemR, h, k, 1.1, [SK, SK2, SK3][i % 3]); m.cap(Part.ItemR, k, e, 0.8, [SK, SK2, SK3][i % 3]); m.ell(Part.ItemR, e, 0.9, 0.9, 0.8, NAIL); } }
  },
};
