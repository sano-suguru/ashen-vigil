// 星読み（星見の塔）。滅びの年を言い当て、そのまま空から目を離せなくなった者（story.ts の遺品の文）。
// 輪郭：後ろへ折れた長い首と、顔から生えた三段の筒。肩のまわりに割れた天球の輪が浮き、足はなく、星図の衣が裂けて途切れる。右手に星の杖、左手に開いたままの手帳。
import { Part, add, hsh, type V3 } from '../kit';
import { ARM_MATS, S, cross, mul, norm } from '../arms';
import { Body, R, reel, rig, type BossArt, type Rig } from './body';
import { disc, robe } from './highparts';

const NIGHT = 32, NIGHT2 = 33, LINING = 34, CHART = 35, SKIN = 36, SKIN2 = 37, BRASS = 38, BRASS2 = 39, GLASS = 40, STARM = 41, PAGE = 42, PAGE2 = 43, INK = 44, SASH = 45, HAIR = 46, STONE = 47, TUBE = 48;
const mats = ARM_MATS.slice();
mats[NIGHT] = { r: R(0x5c6ea0, 0x3b4a78, 0x252f52, 0x151a32) }; mats[NIGHT2] = { r: R(0x46547f, 0x2c375c, 0x1b223d, 0x101427) }; mats[LINING] = { r: R(0x8a6a94, 0x5f476a, 0x3d2d47, 0x231a2a) }; mats[CHART] = { r: R(0xe6dcb0, 0xbcae7c, 0x857850, 0x504832) };
mats[SKIN] = { r: R(0xd2c8bc, 0xa2978c, 0x6c635d, 0x413b39) }; mats[SKIN2] = { r: R(0xa89c92, 0x7a7069, 0x504945, 0x2f2b2a) }; mats[BRASS] = { r: R(0xffdf8c, 0xcf9e48, 0x876229, 0x4c3718) }; mats[BRASS2] = { r: R(0xc79c54, 0x8f6b32, 0x5b4320, 0x352713) };
mats[GLASS] = { r: R(0xd8f0ff, 0xd8f0ff, 0xd8f0ff, 0xd8f0ff), flat: 0xbfe4ff, glow: true }; mats[STARM] = { r: R(0xfff4cc, 0xfff4cc, 0xfff4cc, 0xfff4cc), flat: 0xffe9a8, glow: true }; mats[PAGE] = { r: R(0xf4ead0, 0xd0c29c, 0x958866, 0x5c5340) }; mats[PAGE2] = { r: R(0xd8c9a4, 0xad9e7a, 0x786c52, 0x4a4233) };
mats[INK] = { r: R(0x3c2a24, 0x2a1d19, 0x1b1310, 0x110c0a) }; mats[SASH] = { r: R(0xa44a3e, 0x76342d, 0x4c211e, 0x2c1312) }; mats[HAIR] = { r: R(0xe0dcd4, 0xaaa59e, 0x716d69, 0x434040) }; mats[TUBE] = { r: R(0x8a5a40, 0x623d2d, 0x40281f, 0x261814) }; mats[STONE] = { r: R(0x5a5666, 0x3b3846, 0x25232e, 0x16151c) };

interface Gaze extends Rig { /** 顔の筒が仰ぐ角。 */ up: number; ring: number; book?: boolean }
function pose(p: string, f: number): Gaze {
  const set = (hr: V3, d: V3, hl: V3, o: Partial<Gaze> = {}): Gaze => ({ ...rig({ handR: hr, dir: d, edge: [0, 1, 0], handL: hl, drop: -2, lean: 0.04, ...o }), up: o.up ?? 0.95, ring: o.ring ?? 0 });
  switch (p) {
    case 'chart': {
      // 眼の筒を星図に伏せる。杖が天球の輪を示し、星と一緒に左から右へ、もう一度左へ。
      if (f < 3) return [
        set([-10,1,21], [-0.4,0,0.91], [7,6,25], { up:0.47, lean:0.17 }),
        set([-12,2,27], [-0.64,0.28,0.7], [5,9,27], { up:-0.28, lean:0.35, twist:-0.2, ring:0.43 }),
        set([-13,5,33], [-0.81,0.49,0.27], [6,8,29], { up:0.09, twist:-0.34, ring:1.05 }),
      ][f];
      const a = (f-3)*Math.PI/4;
      return set([-7-6*Math.cos(a),11,29+5*Math.sin(a*2)],
        [-0.79*Math.cos(a),0.68,0.49*Math.sin(a*2)], [9,6,24+1.3*Math.cos(a)],
        { up:0.24+0.25*Math.sin(a*2), twist:-0.25*Math.cos(a), ring:1.3+a, sway:2*Math.cos(a) });
    }
    case 'reel': return [
      set([-10,3,24], [-0.33,0.44,0.82], [9,4,22], { up:0.5, drop:0.7 }),
      set([-8,10,24], [-0.22,0.9,-0.4], [11,5,24], { up:0.15, lean:0.25, ring:0.6, sway:-1.7 }),
      set([-7,12,21], [-0.05,0.93,-0.34], [13,4,30], { up:0, lean:0.34, ring:1.2, drop:-4, sway:-3.6 }),
      set([-5,9,28], [0.05,0.5,0.86], [12,5,25], { up:0.7, lean:-0.14, ring:1.9, sway:-1 }),
      set([-14,4,29], [-0.61,0.58,0.53], [8,4,22], { up:0.22, lean:-0.23, ring:2.52, sway:1.1 }),
      set([-11,3,25], [-0.26,0.45,0.85], [7,4,20], { up:0.31, ring:2.8 }),
    ][f];
    case 'attack': return [set([-9, -3, 28], [-0.5, -0.5, 0.7], [8, 5, 21], { twist: -0.4, up: 0.7 }), set([-9, -7, 31], [-0.45, -0.85, 0.3], [9, 6, 20], { twist: -0.8, up: 0.5, ring: 0.5 }), set([-2, 14, 25], [0.05, 0.98, 0.1], [9, 0, 20], { twist: 0.4, lean: 0.26, up: 0.15, ring: 1.3, sway: 2 }), set([0, 13, 23], [0.2, 0.95, -0.1], [9, -1, 19], { twist: 0.5, lean: 0.22, up: 0.3, ring: 1.5 })][f];
    case 'sweep': return [set([-10, 3, 27], [-0.8, 0.2, 0.56], [8, 5, 21], { twist: -0.5, up: 0.85 }), set([-11, 0, 30], [-0.9, -0.1, 0.4], [9, 5, 22], { twist: -0.8, up: 0.75, ring: 0.4 }), set([1, 13, 25], [0.3, 0.9, 0.3], [9, 1, 20], { twist: 0.4, lean: 0.16, up: 0.4, ring: 1, sway: 2 }), set([10, 7, 27], [0.86, 0.3, 0.4], [8, -2, 19], { twist: 0.9, lean: 0.1, up: 0.6, ring: 1.7 })][f];
    case 'heave': return [set([-10, 3, 31], [-0.2, 0, 0.98], [9, 4, 27], { up: 1.2 }), set([-9, 1, 38], [-0.12, -0.05, 0.99], [9, 2, 36], { lean: -0.16, up: 1.5, drop: -3.4, ring: 0.7 }), set([-8, 9, 27], [-0.1, 0.5, -0.86], [9, 9, 22], { lean: 0.24, up: 0.6, drop: -0.6, ring: 1.6, sway: 2 }), set([-8, 9, 25], [-0.1, 0.4, -0.9], [9, 8, 20], { lean: 0.26, up: 0.5, drop: -0.2, ring: 1.9 })][f];
    case 'horn': return [set([-9, 2, 24], [-0.3, -0.1, 0.94], [8, 4, 23], { up: 0.6 }), set([-9, -1, 23], [-0.35, -0.3, 0.88], [6, 6, 30], { lean: -0.14, up: 0.25, ring: 0.5 }), set([-10, -2, 22], [-0.4, -0.4, 0.82], [5, 8, 31], { lean: 0.3, up: -0.12, ring: 1.1, sway: 1.6 }), set([-10, -2, 22], [-0.4, -0.4, 0.82], [5, 8, 30], { lean: 0.34, up: -0.16, ring: 1.6, sway: 2 })][f];
    case 'guard': return set([-9, 5, 27], [0.05, 0.1, 0.99], [7, 7, 24], { up: 1.3 });
    case 'stagger': return { ...reel(f, { handR: [-12, 3, 20 - f * 3], dir: [-0.8, 0.3, -0.4], handL: [11, 3, 18], lean: 0.36 + f * 0.14, drop: 3 + f * 2 }), up: -0.5 - f * 0.2, ring: 2.4 + f * 0.5 };
    case 'down': return set([-11, 1, 18], [-0.3, 0.1, -0.95], [10, 1, 18], { up: 0.5 });
    default: { const s = Math.sin((f / 4) * 6.2832), c = Math.cos((f / 4) * 6.2832); return set([-9.4, 3 + c * 0.6, 24 + s * 0.8], [-0.12, 0.06, 0.99], [7.6, 6.4, 22 + c * 0.6], { drop: -2 - s * 0.6, sway: 1.2 + s * 0.6, ring: (f / 4) * 1.2566, up: 1.02 + s * 0.05 }); }
  }
}

export const STARGAZER: BossArt = {
  r: 1.95, half: 34, height: 66, span: { attack: 35 }, mats, n: { walk: 4, chart: 11, reel: 6, attack: 4, sweep: 4, heave: 4, horn: 4, guard: 1, stagger: 2, down: 3 }, laid: 18,
  make(m, p, f) {
    const g = pose(p, f), b = new Body(m, g, { hip: 17, waist: 20, sho: 30, head: 34, wide: 6.6 }), lie = p === 'down';
    // 衣：夜の青に、星と線の図。裾は裂けて、足のないまま途切れる。
    const hip = b.T([0, 0, 21]); robe(m, hip, 17 + Math.min(0, g.drop) * -0.5, (k) => [4.6 + k * 4.6, 3.8 + k * 4], [g.sway * 0.4, -g.sway * 2.4], (an, k, z) => {
      const c = Math.floor((an + 3.15) * 2.4), u = hsh(c, Math.floor(z * 0.42), 3, 5), fx = ((an + 3.15) * 2.4) % 1, fz = (z * 0.42) % 1; if (k > 0.1 && u < 0.3 && Math.abs(fx - 0.5) < 0.13 && Math.abs(fz - 0.5) < 0.3) return u < 0.1 ? STARM : CHART; if (Math.abs(k - 0.55 - Math.sin(an * 2) * 0.13) < 0.016 || Math.abs(k - 0.8 - Math.cos(an * 3) * 0.06) < 0.014) return CHART; if (Math.abs(an) < 0.16) return LINING; return Math.sin(an * 9 + k) < -0.45 ? NIGHT2 : NIGHT;
    }, { jag: 0.42, folds: 9 });
    robe(m, add(hip, [0, 0, -1]), 11.5, (k) => [3.8 + k * 3, 3.2 + k * 2.4], [0, -g.sway * 1.6], () => LINING, { jag: 0.5, folds: 6, seed: 2 });
    // 裾から剥がれて舞う星図の切れ端。
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + g.ring, q = 5 + (i % 3) * 2.2, c: V3 = [hip[0] + Math.sin(a) * q, hip[1] + Math.cos(a) * q - g.sway * 2, Math.max(1.6, 2 + (i * 1.7) % 6)]; m.fill(Part.Extra, add(c, [-1.6, -1.6, -1]), add(c, [1.6, 1.6, 1]), (x, y, z) => (Math.abs(x - c[0]) + Math.abs(y - c[1]) * 0.8 < 1.5 && Math.abs(z - c[2] - (x - c[0]) * 0.4) < 0.42 ? (i % 2 ? PAGE2 : CHART) : 0), true); }
    // 胴：痩せた胸に、肩から斜めの帯と、鎖で下げた小さな計りの板。
    b.barrel(19.4, 31, (k) => [4.4 + k * 1.9, 3.5 + Math.sin(k * 2.6) * 0.9], (x, y, z) => (y > 0 && Math.abs(x * 0.8 + (z - 26)) < 1.2 ? SASH : y > 1 && Math.abs(x) < 0.5 ? LINING : hsh(Math.round(x), Math.round(z), 1, 6) < 0.05 ? CHART : Math.sin(x * 2.2) < -0.6 ? NIGHT2 : NIGHT)); b.barrel(19.6, 21.6, () => [5.1, 4.3], BRASS2);
    disc(m, Part.Extra, b.T([-1.6, 5.2, 23.4]), [0, 1, 0.1], 2.2, 0.7, (q) => (q > 0.72 ? BRASS : q < 0.25 ? STONE : BRASS2)); b.line([b.T([-4, 3.6, 30]), b.T([-1.6, 5.4, 25.4])], 0.4, BRASS);
    // 広い襟：背へ立つ、縁に真鍮を打った扇の襟。
    b.torso([-9, -7, 28.4], [9, 4, 38], (x, y, z) => { const k = (z - 28.4) / 9.6, a = Math.atan2(x, -y), R0 = 4.6 + k * 3.4; if (Math.abs(a) > 1.9 - k * 0.5) return 0; const q = Math.hypot(x, y); if (Math.abs(q - R0) > 0.75) return 0; const top = 0.94 - Math.abs(a) * 0.2; if (k > top) return 0; return k > top - 0.13 ? BRASS : q < R0 ? LINING : NIGHT2; }, Part.Extra);
    for (const s of [-1, 1]) m.ell(s < 0 ? Part.ArmR : Part.ArmL, b.T([s * 6.6, 0, 29.2]), 3.3, 3.2, 2.9, NIGHT);
    // 首と顔：長い首が後ろへ折れ、眼のあった所から三段の筒が空を向く。
    const n0 = b.T([0, -0.4, 30.4]), u = g.up, H: V3 = norm([0, Math.cos(u), Math.sin(u)]), back = Math.max(0, u) * 1.5, hc = add(n0, [0, 1.6 - back, 6.4 - Math.abs(u) * 0.4]); m.cap(Part.Head, n0, add(n0, [0, 1.4, 3.2]), 1.5, SKIN2); m.cap(Part.Head, add(n0, [0, 1.4, 3.2]), hc, 1.45, SKIN);
    m.ell(Part.Head, hc, 3.1, 3.4, 3.3, (x, y, z) => { const d = (y - hc[1]) * H[1] + (z - hc[2]) * H[2]; return d < -1 ? HAIR : hsh(x, y, z, 2) < 0.16 ? SKIN2 : SKIN; });
    const jaw = add(hc, add(mul(H, 1.6), mul(norm(cross(H, [1, 0, 0])), 2.2))); m.ell(Part.Head, jaw, 1.7, 1.6, 1.4, SKIN2); for (let i = 0; i < 9; i++) { const a = i * 0.38 - 1.5; m.cap(Part.Head, add(jaw, [Math.sin(a) * 1.4, 0, -0.6]), add(jaw, [Math.sin(a) * 2.2 + g.sway * 0.2, 1 - Math.abs(a) * 0.6 - g.sway * 0.5, -5 - Math.cos(a) * 2.4]), 0.55, HAIR, true); }
    for (let i = 0; i < 10; i++) { const a = i * 0.36 - 1.6, o = add(hc, add(mul(H, -2.2), [Math.sin(a) * 2, 0, Math.cos(a) * 1])); m.cap(Part.Head, o, add(o, [Math.sin(a) * 2.6, -2.4 - g.sway, -5 - hsh(i, 1, 1, 2) * 3]), 0.6, HAIR, true); }
    const o = add(hc, mul(H, 1.8)); disc(m, Part.Extra, o, H, 3.5, 1.4, (q) => (q > 0.8 ? BRASS : BRASS2)); for (const [t0, t1, r] of [[0.6, 5, 2.5], [5, 8.6, 1.95], [8.6, 11.6, 1.45]] as const) { m.cap(Part.Extra, add(o, mul(H, t0)), add(o, mul(H, t1)), r, r > 1.6 && r < 2 ? BRASS2 : TUBE); disc(m, Part.Extra, add(o, mul(H, t1)), H, r + 0.65, 1, () => BRASS); } disc(m, Part.Extra, add(o, mul(H, 12.4)), H, 2.1, 0.9, () => BRASS); disc(m, Part.Extra, add(o, mul(H, 13)), H, 1.5, 0.6, () => GLASS); m.feature(add(o, mul(H, 13.4)), H, GLASS, false);
    m.cap(Part.Extra, add(hc, [-3.2, 0, 0.4]), add(o, [-2.8, 0, 0]), 0.6, S.HIDE); m.cap(Part.Extra, add(hc, [3.2, 0, 0.4]), add(o, [2.8, 0, 0]), 0.6, S.HIDE);
    // 割れた天球の輪：肩のまわりを、傾いて巡る。落ちた星の石が一つ、輪に刺さっている。
    if (!lie) { const c = b.T([0, 0, 28]), tl = 0.34; for (const [r, k0, k1, tx, w] of [[13.6, 0.3, 5.4, tl, 0.85], [11, 2, 7.4, -tl, 0.65]] as const) { const N = 58; for (let i = 0; i < N; i++) { const a = k0 + ((k1 - k0) * i) / N + g.ring * (tx > 0 ? 1 : -1), q: V3 = [c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2] + Math.sin(a + 0.6) * r * tx]; m.ell(Part.Extra, q, w, w, w * 1.1, i % 6 === 0 ? BRASS2 : BRASS); if (r > 12 && i % 14 === 7) { m.ell(Part.Extra, add(q, [0, 0, 1.6]), 1.4, 1.4, 1.4, i % 28 === 7 ? STONE : BRASS2); m.feature(add(q, [0, 0, 3]), [0, 0, 1], GLASS, false); } } } }
    // 腕：広い袖。右は杖、左は開いた手帳。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.ArmR : Part.ArmL, h = s < 0 ? g.handR : g.handL, el = b.arm(s, { up: 2, fore: 1.6, mat: NIGHT, low: SKIN, hand: SKIN, fist: 1.4, out: 2.2 }); const c = add(el, mul([h[0] - el[0], h[1] - el[1], h[2] - el[2]], 0.5)); m.cap(part, el, c, 2.5, NIGHT); disc(m, part, c, norm([h[0] - el[0], h[1] - el[1], h[2] - el[2]]), 3.1, 1, (q) => (q > 0.6 ? BRASS2 : LINING)); for (let i = 0; i < 4; i++) m.cap(part, add(c, [0, -0.6 + i * 0.3, -1]), add(c, [s * 0.4, -1 - g.sway * 0.7, -4.4 - i * 0.8]), 1.1 - i * 0.12, i % 2 ? NIGHT2 : NIGHT); }
    { const h = g.handL, c = add(h, [0.4, 1.6, 1.4]); m.fill(Part.ItemL, add(c, [-4.4, -3, -2.4]), add(c, [4.4, 3, 3.4]), (x, y, z) => { const X = x - c[0], Y = y - c[1], Z = z - c[2] - Math.abs(X) * 0.34 - Y * -0.3; if (Math.abs(X) > 4 || Math.abs(Y) > 2.8) return 0; if (Z < -0.5 || Z > 0.8) return 0; return Z < 0.1 ? SASH : Math.abs(X) < 0.4 ? PAGE2 : Math.abs(((Y + 3) % 1.3) - 0.65) < 0.24 && Math.abs(X) > 0.9 && Math.abs(X) < 3.4 && !(X > 0 && Y > 0) ? INK : X > 1 && Y > 0.4 && Math.hypot(X - 2.2, Y - 1.3) < 0.8 ? SASH : PAGE; }); }
    const a = b.hold(g.handR, g.dir, g.edge); a.rod(-15, 11, 0.8, BRASS2); for (const t of [-14, -6, 4, 10]) a.ball(t, 0, 1.15, BRASS); if (!lie) { for (let i = 0; i < 40; i++) { const q = (i / 40) * 6.2832; a.ball(15 + Math.cos(q) * 3.9, Math.sin(q) * 3.9, 0.62, BRASS); } a.ball(15, 0, 1.9, STONE); a.ball(15, 0.8, 1.2, STARM); for (let i = 0; i < 6; i++) { const q = i * 1.047; a.ball(15 + Math.cos(q) * 5, Math.sin(q) * 5, 0.8, BRASS); } }
  },
};
