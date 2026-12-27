// 館の主（焼けた領主の館）。四十人の客を招いた晩餐の夜、戸を閉じて火をかけ、残った物を犬と食べ続けた領主（story.ts の館の話）。
// 輪郭：四つ足で這う、貴族の上着を着た飢えた体。前へ突き出した長い首と裂けた口、逆さに折れた長い腕、膨れた腹、背に立つ襟と裾。首と手から、空の犬の首輪が鎖で垂れる。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, cross, dot, mul, norm } from '../arms';
import { R, type BossArt } from './body';
import { disc } from './highparts';

const SKIN = 32, SKIN2 = 33, BURN = 34, COAT = 35, COAT2 = 36, TRIM = 37, LACE = 38, LACE2 = 39, MOUTH = 40, TOOTH = 41, EYE = 42, HAIR = 43, NAIL = 44, BLOODY = 45, SHIRT = 46, HOLLOW = 47, EMBER = 48;
const mats = ARM_MATS.slice();
mats[SKIN] = { r: R(0xd8c4ae, 0xa88f7c, 0x6f5a50, 0x423431) }; mats[SKIN2] = { r: R(0xb09783, 0x806a5d, 0x54433d, 0x322826) }; mats[BURN] = { r: R(0x8a4c3c, 0x5e3029, 0x3a1d1b, 0x211110) }; mats[COAT] = { r: R(0x7c3448, 0x582434, 0x391724, 0x210e16) }; mats[COAT2] = { r: R(0x55283a, 0x3b1b29, 0x27121c, 0x170b11) };
mats[TRIM] = { r: R(0xf0cc78, 0xb98f42, 0x785a28, 0x463417) }; mats[LACE] = { r: R(0xf4ecdc, 0xc9bda6, 0x8d826f, 0x575044) }; mats[LACE2] = { r: R(0xcbbda4, 0x9a8d77, 0x685e50, 0x403a32) }; mats[MOUTH] = { r: R(0x8c2c30, 0x5c1a20, 0x360e14, 0x1c070a) }; mats[TOOTH] = { r: R(0xf6ecd0, 0xcdbf9c, 0x8f8268, 0x584f40) };
mats[EYE] = { r: R(0xffd070, 0xffd070, 0xffd070, 0xffd070), flat: 0xffbe50, glow: true }; mats[HAIR] = { r: R(0xa89c90, 0x776d66, 0x4b4441, 0x2b2726) }; mats[NAIL] = { r: R(0x6a5a50, 0x46392f, 0x2c241f, 0x1a1512) }; mats[BLOODY] = { r: R(0x9a3a34, 0x6c2524, 0x431616, 0x270c0d) }; mats[SHIRT] = { r: R(0xd4c8b4, 0xa0947f, 0x6a6153, 0x403a32) }; mats[HOLLOW] = { r: R(0x140c0c, 0x140c0c, 0x140c0c, 0x140c0c), flat: 0x140c0c }; mats[EMBER] = { r: R(0xff8a3c, 0xff8a3c, 0xff8a3c, 0xff8a3c), flat: 0xf07a30, glow: true };

interface Beast { hip: V3; mid: V3; sho: V3; head: V3; face: V3; handR: V3; handL: V3; footR: V3; footL: V3; jaw: number; whip?: number; sway: number }
const B = (o: Partial<Beast> = {}): Beast => ({ hip: [0, -11, 17], mid: [0, -3, 20.5], sho: [0, 7, 21], head: [0, 15.5, 19.5], face: [0, 0.96, -0.24], handR: [-9, 13, 1.4], handL: [9, 11, 1.4], footR: [-6.6, -12, 0], footL: [6.6, -9, 0], jaw: 0.35, sway: 0.4, ...o });
function pose(p: string, f: number): Beast {
  switch (p) {
    case 'attack': case 'sweep': return [B({ hip: [0, -11, 15], sho: [0, 5, 26], head: [0, 11, 30], handR: [-13, 2, 30], handL: [10, 12, 6], jaw: 0.6 }), B({ hip: [0, -11, 13], sho: [0, 2, 28], head: [0, 7, 33.6], face: [0, 0.9, -0.4], handR: [-14, -6, 38], handL: [13, 3, 26], jaw: 1 }), B({ hip: [0, -8, 17], sho: [0, 11, 19], head: [-1, 19, 17], handR: [3, 25, 5], handL: [12, 15, 14], jaw: 0.8, sway: 2 }), B({ hip: [0, -8, 16], sho: [0, 11, 18], head: [1, 19, 15], handR: [12, 18, 3], handL: [-4, 21, 12], jaw: 0.4, sway: 1.4 })][f];
    // 振り抜いた右前脚を床につき、左の爪を胸の下から外へ払う。
    case 'backhand': return [
      B({ hip: [0,-9,14], sho: [-3,7,16], head: [-4,14,14], handR: [-10,15,1.5], handL: [-3,14,7], jaw: 0.63, sway: -1 }),
      B({ hip: [0,-8,17], mid: [-3,-1,20], sho: [-4,4,19], head: [-2,10,20], handR: [-10,15,1.5], handL: [-11,13,10], jaw: 0.82, sway: -2 }),
      B({ hip: [0,-8,16], mid: [2,-1,19], sho: [3,7,22], head: [4,15,22], handR: [-10,15,1.5], handL: [22,15,13], jaw: 1, sway: 2 }),
      B({ hip: [0,-10,16], mid: [2,-3,18], sho: [4,5,20], head: [4,13,15], handR: [-10,15,1.5], handL: [17,3,6], jaw: 0.5, sway: 1 }),
    ][f];
    case 'bite': return [
      B({ hip: [0,-9,16], sho: [0,4,18], head: [0,13,14], handR: [-9,14,1.5], handL: [12,7,1.5], jaw: 0.44 }),
      B({ hip: [0,-13,14], mid: [0,-8,16], sho: [0,1,12], head: [0,8,14], handR: [-9,14,1.5], handL: [12,10,1.5], jaw: 1, face: [0,0.98,0.16] }),
      B({ hip: [0,-8,15], mid: [0,0,16], sho: [0,10,12], head: [0,21,12], handR: [-11,9,1.5], handL: [13,7,1.5], jaw: 0.35, face: [0,1,0] }),
      B({ hip: [0,-6,14], mid: [0,1,18], sho: [0,9,16], head: [0,18,11], handR: [-8,18,1.5], handL: [10,9,1.5], jaw: 0.05 }),
    ][f];
    case 'feed': {
      const z = [12,8,6,14][f];
      return B({ hip: [0,-12,18], mid: [0,-5,17], sho: [0,4,10+0.38*z], head: [0,14,z],
        handR: [-9,18,1.4], handL: [8,17,1.4], jaw: [0.32,0.81,0.07,0.18][f], face: [0,0.85,-0.53], sway: -0.5 });
    }
    case 'crouch': return [B({ hip: [0, -11, 12], mid: [0, -4, 13], sho: [0, 5, 12], head: [0, 13, 11], face: [0, 0.97, 0.2], handR: [-11, 9, 1.4], handL: [11, 8, 1.4], jaw: 0.3 }), B({ hip: [0, -12, 12], mid: [0, -5, 10.6], sho: [0, 3, 8], head: [0, 11, 7.6], face: [0, 0.9, 0.42], handR: [-13, 5, 1.4], handL: [13, 4, 1.4], footR: [-7, -8, 0], footL: [7, -7, 0], jaw: 0.7 }), B({ hip: [0, -9, 18], sho: [0, 9, 13], head: [0, 17, 9], face: [0, 0.8, -0.6], handR: [-6, 19, 1.4], handL: [6, 19, 1.4], jaw: 1.05, sway: 2 }), B({ hip: [0, -10, 14], mid: [0, -3, 15], sho: [0, 7, 13], head: [0, 15, 9], face: [0, 0.8, -0.6], handR: [-9, 15, 1.4], handL: [9, 15, 1.4], jaw: 0.6 })][f];
    case 'chain': return [B({ hip: [0, -5, 17], mid: [0, -2, 24], sho: [0, 1, 32], head: [0, 7, 38], handR: [-13, 4, 32], handL: [10, 8, 22], footR: [-6, -8, 0], footL: [6, 0, 0], jaw: 0.4, whip: 0 }), B({ hip: [0, -5, 16], mid: [0, -4, 24], sho: [0, -2, 32], head: [0, 3, 39], handR: [-12, -9, 41], handL: [11, 7, 26], footR: [-6, -8, 0], footL: [6, 2, 0], jaw: 0.7, whip: 1 }), B({ hip: [0, -5, 16], mid: [0, 0, 22], sho: [0, 6, 28], head: [0, 13, 30], handR: [-1, 18, 23], handL: [12, 0, 20], footR: [-6, -9, 0], footL: [6, 4, 0], jaw: 1, whip: 2, sway: 2 }), B({ hip: [0, -6, 15], mid: [0, 0, 21], sho: [0, 6, 26], head: [0, 13, 27], handR: [6, 14, 15], handL: [12, 0, 18], footR: [-6, -9, 0], footL: [6, 4, 0], jaw: 0.6, whip: 3, sway: 1.6 })][f];
    case 'guard': return B({ hip: [0, -5, 17], mid: [0, -2, 25], sho: [0, 0, 33], head: [0, 5, 40], face: [0, 0.7, 0.7], handR: [-15, 3, 30], handL: [15, 3, 30], footR: [-6, -8, 0], footL: [6, -1, 0], jaw: 1.1 });
    case 'stagger': return B({ hip: [0, -11, 10 - f * 3], mid: [1, -4, 14 - f * 3], sho: [3, 4, 16 - f * 4], head: [6, 11, 14 - f * 6], face: [0.4, 0.8, -0.5], handR: [-10, 8, 1.4], handL: [14, 4, 1.4], footR: [-9, -7, 0], footL: [9, -13, 0], jaw: 0.9, sway: -1 });
    case 'down':
      if (f < 2) return B({
        hip: [-1, -11, 12 - f * 3], mid: [1, -6, 11 - f * 3], sho: [2, 4, 8 - f * 2],
        head: [3 + f, 14, 6 - f * 2], face: [0.24, 0.9, -0.2], handR: [-8 - f * 3, 13, 1.4],
        handL: [15, 6, 1.4], footR: [-6 - f * 3, -10 - f * 5, 0], footL: [9, -11 - f * 4, 0], jaw: 1.2, sway: 0.9,
      });
      return B({ hip: [0, -12, 6], mid: [1, -4, 6.6], sho: [2, 5, 5], head: [5, 13, 3.6], face: [0.4, 0.9, 0], handR: [-13, 12, 1.4], handL: [15, 9, 1.4], footR: [-10, -17, 0], footL: [10, -18, 0], jaw: 0.7 });
    default: { const run = p === 'run', a = (f / 4) * 6.2832, s = Math.sin(a), c = Math.cos(a), L = run ? 8 : 4.6, up = run ? 4 : 2.4; return B({ hip: [s * 0.6, -11, 17 + c * (run ? 2 : 0.6)], sho: [-s * 0.6, run ? 9 : 7, 20.6 - c * (run ? 2 : 0.6)], head: [-s * 0.4, run ? 18.5 : 15.6, 19 - c * (run ? 1.4 : 0.5)], handR: [-8.6, 12 + s * L, 1.4 + Math.max(0, c) * up], handL: [8.6, 12 - s * L, 1.4 + Math.max(0, -c) * up], footR: [-6.4, -11 - s * L * 0.8, Math.max(0, -c) * up], footL: [6.4, -11 + s * L * 0.8, Math.max(0, c) * up], jaw: run ? 0.8 : 0.3, sway: run ? 2.6 : 1 + s * 0.4 }); }
  }
}

export const MANOR_LORD: BossArt = {
  r: 1.9, half: 36, height: 58, mats, n: { walk: 4, run: 4, attack: 4, backhand: 4, bite: 4, feed: 4, crouch: 4, chain: 4, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const g = pose(p, f), spine = (t: number): V3 => { const a = lerp3(g.hip, g.mid, t), b = lerp3(g.mid, g.sho, t); return lerp3(a, b, t); }, lie = p === 'down' && f === 2;
    const fr = (t: number): { c: V3; T: V3; X: V3; U: V3 } => { const a = spine(Math.max(0, t - 0.05)), b = spine(Math.min(1, t + 0.05)), T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), X = norm(cross(T, [0, -T[2], Math.abs(T[1]) + 0.001])); return { c: spine(t), T, X: norm([Math.abs(T[2]) > 0.95 ? 1 : X[0], X[1], X[2]]), U: cross(X, T) }; };
    // 胴：背は上着、腹は破れたシャツから膨れた生身。背骨の節が布を突き上げる。
    for (let i = 0; i < 20; i++) {
      const t = i / 19, { c, T, X, U } = fr(t), up = U[2] < -0.2 || (Math.abs(U[2]) < 0.2 && U[1] > 0) ? mul(U, -1) : U, w = 4.6 + Math.sin(t * 3.1) * 0.8 + t * 1.5, h = 4 + Math.sin(t * 3.1) * 1.4, belly = Math.max(0, 1 - Math.abs(t - 0.36) * 2.6) * 3.4;
      m.fill(Part.Body, add(c, [-10, -10, -10]), add(c, [10, 10, 10]), (x, y, z) => { const d: V3 = [x - c[0], y - c[1], z - c[2]], v = dot(d, T); if (Math.abs(v) > 0.95) return 0; const a = dot(d, X), q = dot(d, up), H = q > 0 ? h : h + belly; if ((a / w) ** 2 + (q / H) ** 2 > 1) return 0; if (q > h - 1.1 && Math.abs(a) < 0.7 && i % 3 === 0) return SKIN2; if (q < -1.4) return Math.abs(a) < 0.7 && i % 4 < 2 ? TRIM : Math.abs(a) < w * 0.62 ? (hsh(a * 0.7, i * 0.7, 1, 4) < 0.16 ? BURN : hsh(Math.round(a), i, 2, 5) < 0.14 ? SHIRT : SKIN) : COAT2; if (Math.abs(q + 1.4) < 0.7) return TRIM; return hsh(a * 0.45, i * 0.4, q * 0.4, 6) < 0.16 ? COAT2 : COAT; });
      if (i % 3 === 1) m.ell(Part.Body, add(c, mul(up, h + 0.1)), 1.1, 1.1, 1, COAT2);
    }
    // 上着の裾：腰から後ろへ裂けて流れ、縁がまだ燻っている。
    if (!lie) { const { c } = fr(0.05); for (let q = -3; q <= 3; q++) { const L = 11 + hsh(q, 1, 2, 3) * 6, a = add(c, [q * 1.5, -1.6, 2.8 - Math.abs(q) * 0.7]); let k = a; for (let i = 1; i <= 5; i++) { const t = i / 5, n: V3 = [a[0] + q * t * 1.4, a[1] - t * 6 - g.sway * t * 2.4, a[2] - t * t * L * 0.8]; if (n[2] < 0.8) break; m.cap(Part.Extra, k, n, 1.5 - t * 0.5, i === 5 && q % 2 ? BURN : Math.abs(q) === 3 ? TRIM : q % 2 ? COAT2 : COAT); if (i === 5 && q % 2 === 0) m.feature(add(n, [0, -1, 0]), [0, -1, 0], EMBER); k = n; } } }
    // 脚：犬のように逆へ折れる。靴の片方だけが残る。
    for (const s of [-1, 1] as const) { const part = s < 0 ? Part.LegR : Part.LegL, ft = s < 0 ? g.footR : g.footL, h0 = add(g.hip, [s * 3.6, 0, -1]), kn: V3 = [ft[0] + s * 1.6, h0[1] * 0.4 + ft[1] * 0.6 + 6.4, (h0[2] + ft[2]) * 0.5 + 1.6], hk: V3 = [ft[0], ft[1] - 3.4, ft[2] + 5.4]; if (lie) { m.cap(part, h0, [ft[0], (h0[1] + ft[1]) / 2, 3], 2.6, COAT2); m.cap(part, [ft[0], (h0[1] + ft[1]) / 2, 3], [ft[0] * 1.1, ft[1], 1.6], 1.7, SKIN); continue; } m.cap(part, h0, kn, 2.9, COAT2); m.cap(part, kn, hk, 1.9, SHIRT); m.cap(part, hk, add(ft, [0, 0, 1.4]), 1.4, SKIN); if (s < 0) { m.cap(part, add(ft, [0, -0.6, 1.4]), add(ft, [0, 4, 1.2]), 1.7, S.DARK); m.ell(part, add(ft, [0, 2.6, 2.8]), 1.2, 1, 0.7, TRIM); } else for (const q of [-1, 0, 1]) m.cap(part, add(ft, [0, 0, 1.4]), add(ft, [q * 1.4, 4, 0.9]), 0.75, SKIN); }
    // 腕：肘が背より高く立つほど長い。袖口のレースから、焼けた指と伸びた爪。
    for (const s of [-1, 1] as const) {
      const part = s < 0 ? Part.ArmR : Part.ArmL, h = s < 0 ? g.handR : g.handL, sh = add(g.sho, [s * 5.4, -0.4, 0.6]), md = lerp3(sh, h, 0.45), low = h[2] < 10, el: V3 = [md[0] + s * 5, md[1] - (low ? 4 : 2.4), Math.max(md[2] + (low ? 6.4 : 1.4), 5)], d = norm([h[0] - el[0], h[1] - el[1], h[2] - el[2]]), wr = add(h, mul(d, -2.2));
      m.ell(part, sh, 3.7, 3.6, 3.7, COAT); m.ell(part, add(sh, [s * 1, 0, 2.2]), 3, 3, 1.4, TRIM); m.cap(part, sh, el, 2.5, COAT); m.cap(part, el, lerp3(el, wr, 0.5), 2.1, COAT2); m.cap(part, lerp3(el, wr, 0.5), wr, 1.55, s < 0 ? SKIN : BURN); disc(m, part, lerp3(el, wr, 0.52), d, 3.2, 1.6, (q) => (q > 0.75 ? LACE2 : LACE)); m.ell(part, h, 2.2, 2.2, 1.7, SKIN);
      const fw: V3 = low ? [0, 1, -0.1] : norm([d[0] * 0.5, d[1] + 0.5, d[2]]), sd = norm(cross(fw, [0, 0, 1])); for (let i = -2; i <= 2; i++) { const k = add(h, add(mul(fw, 2.6 - Math.abs(i) * 0.3), add(mul(sd, i * 1.35), [0, 0, low ? 1.1 : 0.4]))), e = add(k, add(mul(fw, 2.2), [0, 0, low ? -1.1 : -1.4])); m.cap(part, h, k, 0.85, i % 2 ? SKIN2 : SKIN); m.cap(part, k, [e[0], e[1], Math.max(0.9, e[2])], 0.7, SKIN2); const pt = s < 0 && !(p === 'chain') ? Part.ItemR : part; m.cap(pt, [e[0], e[1], Math.max(0.9, e[2])], add([e[0], e[1], Math.max(0.9, e[2])], add(mul(fw, 1.9), [0, 0, low ? 0 : -0.9])), 0.5, i % 2 ? NAIL : BLOODY, true); if (i === (s < 0 ? 1 : -1)) m.ell(part, lerp3(h, k, 0.7), 1.15, 1.15, 1.15, TRIM); }
      if (s > 0 && !lie) { let q = wr; for (let i = 0; i < 9; i++) { const n: V3 = [q[0] + 0.5 + g.sway * 0.1, q[1] - 0.4, q[2] - 1.8]; if (n[2] < 1.2) break; m.cap(Part.ItemL, q, n, 0.62, i % 2 ? S.DARK : S.STEEL, true); q = n; } disc(m, Part.ItemL, [q[0], q[1], Math.max(1.6, q[2])], [0.3, 0.2, 1], 2.2, 1.2, (k) => (k < 0.62 ? 0 : S.HIDE)); }
    }
    // 首：長く伸び、レースの襞襟と、その下に食い込んだ犬の首輪。
    const n0 = add(g.sho, [0, 2, 1.4]), hd = g.head, nk = lerp3(n0, hd, 0.62), nd = norm([hd[0] - n0[0], hd[1] - n0[1], hd[2] - n0[2]]); m.cap(Part.Head, n0, nk, 2.4, SKIN); m.cap(Part.Head, nk, hd, 2.2, SKIN2); disc(m, Part.Extra, lerp3(n0, hd, 0.2), nd, 5.6, 1.5, (q, a) => (q > 0.5 ? (Math.sin(a * 9) > -0.1 ? LACE : LACE2) : LACE2)); disc(m, Part.Extra, lerp3(n0, hd, 0.52), nd, 3.1, 1.6, () => S.HIDE); m.ell(Part.Extra, add(lerp3(n0, hd, 0.52), [0, 1, -3.2]), 1.1, 1.1, 1.3, TRIM);
    // 背へ立つ襟。
    if (!lie) for (let i = -3; i <= 3; i++) { const o = add(g.sho, [i * 1.6, -1.6 - Math.abs(i) * -0.5, 3]); m.cap(Part.Extra, o, add(o, [i * 0.7, -2.6, 5.4 - Math.abs(i) * 0.9]), 1.1, i % 2 ? COAT2 : COAT); m.ell(Part.Extra, add(o, [i * 0.7, -2.6, 6 - Math.abs(i) * 0.9]), 0.9, 0.9, 0.9, TRIM); }
    // 顔：痩けた頬、裂けて開いた顎、口から胸まで濡れた血。頭の上に、曲がった小さな冠の輪。
    const F = norm(g.face), Rt = norm(cross(F, [0, 0, 1])), Up = cross(Rt, F), at = (a: number, b: number, c: number): V3 => add(hd, add(mul(F, a), add(mul(Rt, b), mul(Up, c))));
    m.ell(Part.Head, at(0, 0, 0.8), 3.4, 3.6, 3.4, (x, y, z) => (hsh(x, y, z, 3) < 0.14 ? SKIN2 : SKIN)); m.cap(Part.Head, at(1.4, 0, -0.2), at(5, 0, -0.5), 2.2, SKIN); m.ell(Part.Head, at(3.2, 0, 1.2), 0.9, 2.4, 0.9, SKIN2); m.cap(Part.Head, at(3, 0, 0.8), at(6.4, 0, 0.2), 0.9, SKIN);
    const ja = g.jaw, j = (t: number, w: number): V3 => add(hd, add(mul(Rt, w), add(mul(F, 0.6 + Math.cos(ja) * t), mul(Up, -2 - Math.sin(ja) * t)))); m.cap(Part.Head, j(0, -1.4), j(5.6, -0.8), 1.15, SKIN2); m.cap(Part.Head, j(0, 1.4), j(5.6, 0.8), 1.15, SKIN2); m.cap(Part.Head, j(0.6, 0), j(5, 0), 1.1, MOUTH); m.cap(Part.Head, at(1.2, 0, -1.9), at(4.8, 0, -1.9), 1.2, MOUTH);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { m.cap(Part.Head, at(2.4 + i * 1.1, s * 1.35, -1.6), at(2.6 + i * 1.1, s * 1.3, -3.1 - (i === 3 ? 0.9 : 0)), 0.45, TOOTH, true); m.cap(Part.Head, add(j(2 + i * 1.1, s * 1.2), mul(Up, 0.7)), add(j(2.2 + i * 1.1, s * 1.1), mul(Up, 2.1 + (i === 3 ? 0.8 : 0))), 0.45, TOOTH, true); }
    for (const s of [-1, 1]) { m.ell(Part.Head, at(2.3, s * 1.7, 1.4), 1, 1, 0.9, HOLLOW); m.feature(at(3.1, s * 1.75, 1.4), norm(add(F, mul(Rt, s * 0.4))), EYE, false); for (let i = 0; i < 5; i++) m.cap(Part.Head, at(-0.6 - i * 0.5, s * 2.2, 2.6), at(-3.4 - i * 0.6 - g.sway * 0.6, s * (3 + i * 0.2), -1.2 - i * 0.8), 0.6, HAIR, true); }
    for (let i = 0; i < 3; i++) m.cap(Part.Extra, j(4.6, (i - 1) * 0.9), add(j(4.6, (i - 1) * 0.9), [0, -0.4, -2.4 - i]), 0.4, S.BLOOD, true); { const o = at(-0.9, 0, 3.1), n = norm(add(Up, mul(F, -0.35))); disc(m, Part.Extra, o, n, 3.5, 1.5, (q, a) => (q < 0.7 || (a > 0.4 && a < 1.1) ? 0 : TRIM)); for (const q of [-2.4, -1.2, 0, 2, 3.1]) { const k = add(o, add(mul(Rt, Math.sin(q) * 3), mul(cross(Rt, n), Math.cos(q) * 3))); m.cap(Part.Extra, k, add(k, mul(n, 2.4)), 0.6, TRIM, true); } }
    // 右手の鎖：四つの犬の首輪が連なる鞭。
    if (p === 'chain') { const w = g.whip ?? 0, h = g.handR, ps: V3[] = w === 0 ? [h, add(h, [-1, -4, -6]), add(h, [0, -7, -16]), add(h, [1, -11, -28])] : w === 1 ? [h, add(h, [-2, -9, 1]), add(h, [-1, -17, -7]), add(h, [2, -22, -18])] : w === 2 ? [h, add(h, [0, 5, 1.6]), add(h, [0, 9, -1]), add(h, [0, 13, -7])] : [h, add(h, [2, 5, -5]), add(h, [4, 8, -11]), add(h, [8, 9, -13.4])]; let n = 0; for (let i = 0; i + 1 < ps.length; i++) for (let k = 0; k < 7; k++) { const a = lerp3(ps[i], ps[i + 1], k / 7), b = lerp3(ps[i], ps[i + 1], (k + 0.8) / 7); if (a[2] < 1) continue; m.cap(Part.ItemR, a, b, 0.75, n++ % 2 ? S.DARK : S.STEEL); if (n % 7 === 5) disc(m, Part.ItemR, b, norm([ps[i + 1][0] - ps[i][0], ps[i + 1][1] - ps[i][1], ps[i + 1][2] - ps[i][2]]), 2.4, 1.5, (q) => (q > 0.8 ? TRIM : S.HIDE)); } }
  },
};
