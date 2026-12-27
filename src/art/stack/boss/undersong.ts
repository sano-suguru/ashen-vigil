// 水の下の聖歌隊（沈んだ堂の地下）。百二十人のうち、最後まで歌っていた三人。耳に蝋を詰め、互いの手を紐で結び、石を抱いて水へ入った。
// 輪郭：三人が一つの大きな外衣から生え、髪と襟布が、地の上でも水の中のように上へ流れる。裾に足はなく、抱いていた石が綱の先に下がる。前には息継ぎの印のない大きな楽譜。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { R, type BossArt } from './body';
import { Frame, limb } from './frame';

const COPE = 32, COPE2 = 33, HEM = 34, SURP = 35, SURP2 = 36, SK = 37, DARK = 38, EYE = 39, HAIR = 40, HAIR2 = 41, WAX = 42, PAGE = 43, INK = 44, RUBRIC = 45, ROCK = 46, ROCK2 = 47, NAIL = 48, WEED = 49, GOLD = 50, DEEP = 51, GREY = 52;
const mats = ARM_MATS.slice();
mats[COPE] = { r: R(0x4f7a78, 0x38595b, 0x263e43, 0x18282d) }; mats[COPE2] = { r: R(0x3c6164, 0x2a464a, 0x1d3136, 0x121f24) }; mats[HEM] = { r: R(0xc8b06a, 0x937c48, 0x5f5131, 0x3a3220) }; mats[SURP] = { r: R(0xe2e6d8, 0xb0b8ac, 0x79827b, 0x4a524f) }; mats[SURP2] = { r: R(0xb4bcae, 0x858e86, 0x596260, 0x373e3e) };
mats[SK] = { r: R(0xb6c2b4, 0x869588, 0x59675f, 0x36413e) }; mats[DARK] = { r: R(0x0c1114, 0x0c1114, 0x0a0e10, 0x070a0c), flat: 0x0b1013 }; mats[EYE] = { r: R(0xaef0e0, 0xaef0e0, 0xaef0e0, 0xaef0e0), flat: 0xaef0e0, glow: true }; mats[HAIR] = { r: R(0x7a5a3a, 0x553e2a, 0x38291d, 0x221913) }; mats[HAIR2] = { r: R(0x4b4a44, 0x33332f, 0x222220, 0x151514) };
mats[WAX] = { r: R(0xf2dfa0, 0xc6ae72, 0x89774c, 0x554a31) }; mats[PAGE] = { r: R(0xf2e8c8, 0xccbf9a, 0x8f8469, 0x5a5342) }; mats[INK] = { r: R(0x3a3128, 0x2c251f, 0x1f1a16, 0x14110f) }; mats[RUBRIC] = { r: R(0xb84436, 0x8a3028, 0x5a201c, 0x381513) }; mats[ROCK] = { r: R(0x9ca296, 0x737a70, 0x4c524c, 0x2f3331) }; mats[ROCK2] = { r: R(0x6f8058, 0x4f5c40, 0x353e2d, 0x21271d) };
mats[NAIL] = { r: R(0x5c6660, 0x424a46, 0x2c3230, 0x1c2020) }; mats[WEED] = { r: R(0x6f8c4c, 0x4c6236, 0x324225, 0x1f2a18) }; mats[GOLD] = { r: R(0xf0d078, 0xb89248, 0x7a602f, 0x4a3a1f) }; mats[GREY] = { r: R(0xa8a48e, 0x7b7868, 0x525146, 0x32322c) }; mats[DEEP] = { r: R(0x1b2b30, 0x142126, 0x0e181b, 0x091012) };

interface Pose { pitch: number; roll: number; yaw: number; by: V3; /** 三人の上体の傾き（前が正）と、外への開き。 */ bow: number; fan: number; gape: number; look: number; book: V3; open: number; stone: V3; flow: number; armR: V3; armL: V3 }
function pose(p: string, f: number): Pose {
  const b: Pose = { pitch: 0, roll: 0, yaw: 0, by: [0, 0, 0], bow: 0.08, fan: 0.22, gape: 0.35, look: 0, book: [0, 11, 25], open: 0.5, stone: [-7, 8, 8], flow: 0, armR: [-13, 5, 19], armL: [13, 5, 19] };
  const at = (l: Partial<Pose>[]): Pose => ({ ...b, ...l[f] });
  switch (p) {
    case 'horn': return at([{ bow: 0.24, fan: 0.1, gape: 0.1, look: 0.3, armR: [-11, 7, 17], armL: [11, 7, 17], open: 0.35, flow: 0.3 }, { bow: -0.18, fan: 0.3, gape: 0.5, look: -0.3, armR: [-18, 2, 33], armL: [18, 2, 33], book: [0, 9, 28], open: 0.6, flow: 0.6, by: [0, -1, 2] }, { bow: -0.1, fan: 0.46, gape: 1.5, look: -0.36, armR: [-21, 6, 27], armL: [21, 6, 27], book: [0, 11, 27], open: 0.8, flow: 1.4, by: [0, 1, 3] }, { bow: 0, fan: 0.4, gape: 1.1, look: -0.2, armR: [-20, 7, 22], armL: [20, 7, 22], book: [0, 11, 26], open: 0.7, flow: 1, by: [0, 1, 2] }]);
    case 'slam': return at([{ yaw: -0.12, pitch: -0.08, armR: [-13, 1, 30], stone: [-15, -3, 24] }, { yaw: -0.2, pitch: -0.22, bow: -0.1, armR: [-10, -4, 42], stone: [-9, -14, 47], gape: 0.7, by: [0, -2, 1] }, { yaw: 0.1, pitch: 0.24, bow: 0.3, armR: [-4, 15, 21], stone: [-2, 27, 5], gape: 1.2, by: [0, 3, 0], flow: 1 }, { yaw: 0.12, pitch: 0.28, bow: 0.34, armR: [-4, 14, 18], stone: [-2, 26, 4.4], gape: 0.7, by: [0, 3, -1], flow: 0.7 }]);
    case 'attack': return at([{ bow: 0.1, look: 0.1, book: [0, 9, 23], armR: [-9, 8, 22], armL: [9, 8, 22], open: 0.2 }, { bow: -0.2, pitch: -0.1, look: -0.2, gape: 0.6, book: [0, 7, 25], armR: [-9, 6, 25], armL: [9, 6, 25], open: 0.1, by: [0, -2, 0] }, { bow: 0.36, pitch: 0.12, look: -0.1, gape: 1.5, book: [0, 17, 24], armR: [-11, 14, 23], armL: [11, 14, 23], open: 1, by: [0, 3, 0], flow: 1.1 }, { bow: 0.28, pitch: 0.08, look: -0.05, gape: 1, book: [0, 15, 23], armR: [-11, 12, 21], armL: [11, 12, 21], open: 0.8, by: [0, 2, 0], flow: 0.8 }]);
    case 'guard': return { ...b, bow: 0.4, fan: 0.02, look: 0.4, gape: 0, armR: [-5, 10, 27], armL: [5, 10, 27], book: [0, 11, 22], open: 0.06, by: [0, 0, -1] };
    case 'stagger': return { ...b, pitch: -0.2, roll: f ? 0.26 : 0.14, bow: -0.36, fan: 0.6, look: -0.4, gape: 1.2, armR: [-19, -2, 25 - f * 4], armL: [16, 4, 34 - f * 5], book: [5, 12, 13 - f * 4], open: 1, stone: [-14, 6, 3.4], flow: -0.5, by: [0, -2, -1 - f] };
    case 'down':
      if (f < 2) return {
        ...b, roll: 0.12, pitch: 0.05, bow: 0.17 + 0.5 * f, fan: 1.25, gape: f ? 0.6 : 1.2,
        armR: [-18, 6, 16 - f * 7], armL: [18, 13, 22 - f * 11], book: [4, 18, 9 - f * 5], open: f ? 1.32 : 1,
        stone: [-17, 13, 3.4], flow: -0.9, by: [0, 0, -2 - f * 3],
      };
      return { ...b, pitch: 0.1, bow: 1.1, fan: 0.9, look: 0.3, gape: 0.7, armR: [-19, 9, 2], armL: [18, 11, 2], book: [0, 23, 2.4], open: 1.2, stone: [-15, 17, 3.4], flow: -1.6, by: [0, -3, -8] };
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a); return { ...b, roll: s * 0.05, pitch: 0.06, by: [s, 0, 1.4 + Math.cos(a) * 1.3], bow: 0.1 + Math.cos(a) * 0.05, flow: 0.3 + s * 0.4, stone: [-7 - s * 1.4, 9 - Math.abs(s), 8 + Math.cos(a)], gape: 0.3 + 0.2 * Math.abs(s), armR: [-13 - s, 5, 19 + s], armL: [13 - s, 5, 19 - s] }; }
  }
}

export const UNDERSONG: BossArt = {
  r: 2.1, half: 34, height: 66, span: { slam: 35 }, mats, n: { walk: 4, attack: 4, horn: 4, slam: 4, guard: 1, stagger: 2, down: 3 },
  make(m, p, f) {
    const g = pose(p, f), F = new Frame(m, [0, 0, 12], g.pitch, g.roll, g.yaw, g.by), dead = p === 'down' && f === 2, t = f * 1.6 + (p === 'walk' ? 0 : 4), top = 25;
    // 一つの外衣：三人分の肩から広がる鐘の形。裾は水に揺れる帯になって切れ、内は暗い。
    F.fill(Part.Body, [-21, -17, dead ? 8 : 1], [21, 17, top + 2], (x, y, z) => {
      const q = (top - z) / (top - 2), an = Math.atan2(y, x), lob = Math.cos(an * 2) * 0.5 + 0.5, fold = Math.sin(an * 9 + q * 1.6 + Math.sin(t) * 0.3) * (0.4 + q), cx = Math.sin(t + q * 2.6) * Math.max(0, q) * 1.2, w = q < 0 ? 11.4 + q * 30 : 11.4 + Math.sin(Math.min(1, q * 1.1) * 1.9) * 5 + fold, d = q < 0 ? 7 + q * 20 : 7 + Math.sin(Math.min(1, q * 1.1) * 2) * 6 + fold + lob * 0;
      if (w < 1 || d < 1) return 0; const e = Math.abs((x - cx) / w) ** 2.3 + Math.abs(y / d) ** 2.3; if (e > 1) return 0; const cut = 1 - hsh(Math.round(an * 4), 2, 1) * 0.34 - (Math.sin(an * 13) > 0.4 ? 0.12 : 0); if (q > cut) return 0; if (e < 0.7 && q > 0.2) return q > cut - 0.06 || e > 0.58 ? DEEP : 0;
      if (q > cut - 0.05) return WEED; if (Math.abs(q - 0.62) < 0.035 || Math.abs(q - 0.7) < 0.016) return HEM; if (y > 0 && Math.abs(Math.abs(x) - 2.2 - q * 2) < 0.7) return HEM; if (y > 0 && Math.abs(x) < 1.6 + q * 2) return q < 0.5 ? SURP2 : DEEP; const hv = Math.hypot(((an * 6 + 40) % 1.5) - 0.75, (q - 0.45) * 5); if (hv < 0.3) return HEM; return Math.sin(an * 9 + q * 1.6 + Math.sin(t) * 0.3) < -0.35 ? COPE2 : COPE; });
    // 裾の先に流れる帯と藻。
    if (!dead) for (let i = 0; i < 13; i++) { const a = i * 0.483 + 0.2, r0 = 12 + hsh(i, 1, 1) * 2; let c: V3 = F.P([Math.cos(a) * r0 * 1.12, Math.sin(a) * r0 * 0.86, 7]); for (let k = 0; k < 5; k++) { const e: V3 = [c[0] + Math.cos(a) * 1 + Math.sin(t + k + i) * 0.9, c[1] + Math.sin(a) * 1 - 0.7, Math.max(0.6, c[2] - 1.5)]; m.cap(Part.Extra, c, e, 0.75 - k * 0.09, i % 3 ? COPE2 : WEED, true); c = e; } }
    // 肩の襟布：三人を一つに留める。
    F.fill(Part.Body, [-14, -9, 20], [14, 9.6, 29], (x, y, z) => { const k = (28 - z) / 7, w = 10 + k * 3, d = 5.6 + k * 2.4, e = Math.abs(x / w) ** 2.4 + Math.abs(y / d) ** 2.4; if (e > 1 || k < 0 || (e < 0.6 && k > 0.2)) return 0; const an = Math.atan2(y, x), low = 0.8 + Math.sin(an * 7) * 0.12; return k > low ? 0 : k > low - 0.14 ? HEM : Math.sin(an * 14) > 0.5 ? SURP2 : SURP; });
    // 三人。真ん中は高く、右の者は若く、左の者は年を取っている。
    const who = [{ x: 0, y: 1, z: 25, h: 10.5, s: 1.42, hair: HAIR2, lock: NAIL, fan: 0, n: 13 }, { x: -7.6, y: 1.6, z: 23.6, h: 7, s: 1.22, hair: HAIR, lock: HAIR2, fan: 1, n: 11 }, { x: 7.8, y: 0.8, z: 24, h: 8.2, s: 1.28, hair: GREY, lock: HAIR2, fan: -1, n: 9 }] as const;
    who.forEach((w, i) => {
      const B = F.sub([w.x, w.y, w.z], g.bow + (i === 1 ? 0.06 : 0) + Math.sin(t + i * 2) * 0.03, g.roll + w.fan * g.fan, g.yaw), n = w.z + w.h;
      B.fill(Part.Body, [w.x - 6, w.y - 5, w.z - 3], [w.x + 6, w.y + 5, n + 0.6], (x, y, z) => { const q = (z - w.z) / w.h, a = q > 0.7 ? 4.8 * w.s * (1 - (q - 0.7) * 1.9) : 4.4 * w.s + q * 0.5, b = 3.4 * w.s * (q > 0.8 ? 1 - (q - 0.8) * 2 : 1); if (a < 0.6 || b < 0.6 || ((x - w.x) / a) ** 2 + ((y - w.y) / b) ** 2 > 1) return 0; return y > w.y && Math.abs(x - w.x) < 0.7 ? HEM : Math.sin((x - w.x) * 2.1 + z * 0.2) < -0.5 ? SURP2 : SURP; });
      const hx = w.x, hz = n + 3.4 * w.s, H = B.sub([hx, w.y, n], g.bow * 0.2 + g.look, g.roll + w.fan * g.fan * 0.7, g.yaw + w.fan * -0.24);
      H.cap(Part.Body, [hx, w.y, n - 1.6], [hx, w.y + 0.2, hz - 1.5], 1.5 * w.s, SK); H.face(Part.Head, [hx, w.y + 0.5, hz], w.s, { skin: SK, dark: DARK, eye: dead ? 0 : EYE, hair: w.hair, gape: g.gape * 0.75 });
      for (const s of [-1, 1]) { H.ell(Part.Head, [hx + s * 2.6 * w.s, w.y + 0.3, hz + 0.1], 0.9 * w.s, 1 * w.s, 1.1 * w.s, WAX); H.cap(Part.Extra, [hx + s * 2.9 * w.s, w.y + 0.4, hz - 0.3], [hx + s * 3 * w.s, w.y + 0.6, hz - 2.6], 0.5, WAX); }
      // 上へ流れる髪：根元はひと塊で、流れに引かれてうねりながら細り、先は一本ずつほどける。
      { const L = 17 * w.s * (dead ? 0.6 : 1) * (1 - Math.max(0, -g.flow) * 0.35), mid = (q: number): V3 => (dead ? [Math.sin(q * 5 + i) * 3 + w.fan * -7 * q, q * L * 0.9, -q * 2] : [Math.sin(t + q * 5.4 + i * 1.3) * 3.6 * q + w.fan * -3.4 * q, -q * (2.6 + g.flow * 2.4) + Math.cos(t + q * 4) * q, L * q]);
        for (let k = 0; k < w.n * 2; k++) { const a = k * 2.39996, rr = Math.sqrt((k + 0.5) / (w.n * 2)) * 2.5 * w.s, end = 1.05 - (rr / w.s) * 0.16 - hsh(k, i, 3) * 0.55, o = H.P([hx, w.y - 0.6, hz + 1.5 * w.s]); let c: V3 | null = null; for (let j = 0; j <= 9; j++) { const q = (j / 9) * end, v = mid(q), sp = rr * (1 - q * 0.2) + q * q * (hsh(k, i, 5) - 0.2) * 4.4, e: V3 = [o[0] + v[0] + Math.cos(a) * sp, o[1] + v[1] + Math.sin(a) * sp * 0.8, Math.max(0.8, o[2] + v[2])]; if (c) m.cap(Part.Extra, c, e, 0.9 - q * 0.64, k % 4 === 1 ? w.lock : w.hair, j > 3); c = e; } } }
      // 襟布の端も流れる。
      { let c = H.P([hx + (w.fan || 1) * 2, w.y - 2.4, hz - 2]); for (let j = 0; j < 8; j++) { const e: V3 = [c[0] + (w.fan ? -w.fan : 0.3) * 0.9 + Math.sin(t + j * 0.9) * 0.6, c[1] - 0.8, dead ? Math.max(0.8, c[2] - 1.4) : c[2] + 0.9 + g.flow * 0.3]; m.cap(Part.Extra, c, e, 1.1 - j * 0.07, j % 3 === 2 ? HEM : SURP, true); c = e; } }
    });
    // 外の二人の腕は前へ伸び、手首を結ぶ紐が、楽譜の下でつながる。
    const aR = F.P([-11, 1.6, 27]), aL = F.P([11.4, 1.4, 27.6]), hR = add(g.armR, g.by), hL = add(g.armL, g.by), sleeve = (s: number, a: V3, h: V3): void => { const k = add(lerp3(a, h, 0.5), [s * 2, -1, -1.6]); limb(m, s < 0 ? Part.ArmR : Part.ArmL, a, k, h, 1.5, SK, NAIL, norm(add(h, mul(k, -1)))); for (let i = 0; i <= 7; i++) { const q = i / 7, c = q < 0.5 ? lerp3(a, k, q * 2) : lerp3(k, h, (q - 0.5) * 1.3); m.ell(s < 0 ? Part.ArmR : Part.ArmL, [c[0], c[1], c[2] - q * 1.4], 2.1 + q * 1.3, 2.1 + q * 1.3, 2.2 + q * 2.2, Math.sin(i * 2.4) > 0.2 ? SURP2 : SURP); } { const n = norm(add(h, mul(k, -1))), c = lerp3(k, h, 0.8); m.disk(s < 0 ? Part.ArmR : Part.ArmL, [c[0], c[1], c[2] - 1.4], n, 4, 1.1, (_x, _y, _z, q) => (q > 0.72 ? HEM : DEEP)); } for (let i = 0; i < 3; i++) m.ell(Part.Extra, lerp3(k, h, 0.8 + i * 0.07), 1.6, 1.6, 0.6, S.CORD); };
    sleeve(-1, aR, hR); sleeve(1, aL, hL);
    if (!dead) { const a = lerp3(hR, hL, 0), n = 12; let c = a; for (let i = 1; i <= n; i++) { const q = i / n, e: V3 = add(lerp3(hR, hL, q), [0, Math.sin(q * 3.14) * 2, -Math.sin(q * 3.14) * 6]); m.cap(Part.Extra, c, e, 0.5, S.CORD, true); c = e; } }
    // 楽譜：開いた大きな本。真ん中の者の手が下から支える。
    { const o = add(g.book, g.by), B = new Frame(m, o, dead ? -1.4 : -0.6 + g.bow * 0.2, g.roll, g.yaw), sp = 0.24 + (1 - Math.min(1, g.open)) * 1.1; for (const s of [-1, 1]) { const Q = new Frame(m, o, dead ? -1.4 : -0.6 + g.bow * 0.2, g.roll, g.yaw - s * sp * 0.5); Q.fill(Part.Extra, [o[0] + (s < 0 ? -9.4 : 0), o[1] - 1.4, o[2] - 5.6], [o[0] + (s < 0 ? 0 : 9.4), o[1] + 0.6, o[2] + 5.6], (x, y, z) => { const u = Math.abs(x - o[0]), v = z - o[2], fr = o[1] - y; if (fr > 0.7) return u > 8.6 || Math.abs(v) > 5 ? S.HIDE : Math.hypot(u - 8, Math.abs(v) - 4.4) < 1.4 ? GOLD : S.HIDE; if (u > 8.8 || Math.abs(v) > 5.1) return 0; if (u > 1 && u < 8 && Math.abs(v) < 4.3) { const l = (v + 20) % 2.2; if (l < 0.5) return RUBRIC; if (hsh(Math.round(u * 1.1), Math.round(v / 1.1), s + 3) < 0.42 && l > 0.9 && l < 1.8) return INK; } return PAGE; }); }
      const c = B.P([o[0], o[1] + 1.6, o[2] - 3.4]); if (!dead) { limb(m, Part.ArmL, F.P([2.4, 3, 30]), add(c, [4.4, -5, -1]), add(c, [3, 0, 0]), 1.25, SK, NAIL, [-1, 0.2, 0.2], 0.8); limb(m, Part.ArmL, F.P([-2.4, 3, 30]), add(c, [-4.4, -5, -1]), add(c, [-3, 0, 0]), 1.25, SK, NAIL, [1, 0.2, 0.2], 0.8); }
      // 剥がれて漂う頁。
      if (!dead) for (let i = 0; i < 5; i++) { const a = t * 0.7 + i * 1.257, r = 13 + (i % 2) * 3, P: V3 = [o[0] + Math.cos(a) * r, 1 + Math.sin(a) * r * 0.8, 36 + i * 3.4 + g.flow], q = new Frame(m, P, Math.sin(a) * 0.8, Math.cos(a * 1.3) * 0.7, a); q.fill(Part.Extra, [P[0] - 1.9, P[1] - 2.5, P[2] - 0.35], [P[0] + 1.9, P[1] + 2.5, P[2] + 0.35], (x, y) => (Math.abs((y - P[1]) % 1.4) < 0.3 && Math.abs(x - P[0]) < 1.3 ? INK : PAGE), true); } }
    // 得物：抱いていた石。綱で手首につながり、振り回して落とす。
    { const c = add(g.stone, g.by), h = hR, r = 4.4; let o = h; for (let i = 1; i <= 7; i++) { const q = i / 7, e = add(lerp3(h, [c[0], c[1], c[2] + 3.4], q), [0, 0, -Math.sin(q * 3.14) * (p === 'slam' ? 0.4 : 2)]); m.cap(Part.ItemR, o, e, 0.7, S.CORD, true); o = e; } m.fill(Part.ItemR, [c[0] - r - 1, c[1] - r - 1, Math.max(0, c[2] - r)], [c[0] + r + 1, c[1] + r + 1, c[2] + r], (x, y, z) => { const a = x - c[0], b = y - c[1], e = z - c[2], d = Math.hypot(a, b, e * 1.15) + Math.sin(a * 1.1 + 1) * 0.5 + Math.sin(b * 1.3) * 0.4; if (d > r) return 0; if (d > r - 1 && (Math.abs(a + b * 0.2) < 0.7 || Math.abs(e - a * 0.15) < 0.7)) return S.CORD; return e < -1 + Math.sin(a) * 0.8 ? ROCK2 : ROCK; }); }
    for (const [x, y, z] of [[8, -7, 5.4], [11, 6, 4.6], [-9, -8, 4]] as const) { const c = dead ? ([x * 1.6, y * 1.4, 2.4] as V3) : add(F.P([x, y, z]), [Math.sin(t + x) * 0.6, 0, 0]); m.cap(Part.Extra, F.P([x * 0.9, y * 0.9, 17]), c, 0.5, S.CORD, true); m.ell(Part.Extra, c, 2.7, 2.4, 2.3, (u, v) => (Math.abs(u - c[0]) < 0.5 ? S.CORD : v > c[1] ? ROCK : ROCK2)); }
  },
};
