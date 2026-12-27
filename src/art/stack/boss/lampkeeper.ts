// 灯守り（灯の消えない礼拝堂）。五つの灯を絶やさないため、油が尽きてからは、人から絞った脂を燃やした司祭。背負った燭架に焼かれて足を失い、なお灯のまわりを巡る。
// 輪郭：足のない祭服と、頭の後ろに立つ三角の燭架。五つの灯が、夜は冠のように並ぶ。得物は、火を消すための長柄の蓋。目は自分の灯で潰れ、巻いた布の隙間から光が漏れる。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { Body, R, reel, rig, type BossArt, type Rig } from './body';

const ROBE = 32, ROBE2 = 33, TRIM = 34, COPE = 35, COPE2 = 36, SKIN = 37, BAND = 38, LEAK = 39, WAX = 40, FIRE = 41, CORE = 42, SOOT = 43, LINING = 44, JAR = 45, BRASS = 46;
const mats = ARM_MATS.slice();
mats[ROBE] = { r: R(0xe4dcc4, 0xb9ae94, 0x807762, 0x4f493e) }; mats[ROBE2] = { r: R(0xb5a88c, 0x887d68, 0x5c5447, 0x39342d) }; mats[TRIM] = { r: R(0xe8c069, 0xb08a42, 0x73582c, 0x46361d) }; mats[COPE] = { r: R(0x7d2f3a, 0x5a212b, 0x3c171f, 0x250f15) }; mats[COPE2] = { r: R(0x5e2430, 0x421a23, 0x2b1219, 0x1b0c11) };
mats[SKIN] = { r: R(0xb99c7a, 0x8b7156, 0x5c4a3a, 0x382d25) }; mats[BAND] = { r: R(0xd8cba6, 0xa89a78, 0x716751, 0x474034) }; mats[LEAK] = { r: R(0xfff2b0, 0xfff2b0, 0xfff2b0, 0xfff2b0), flat: 0xfff2b0, glow: true }; mats[WAX] = { r: R(0xf4e6bd, 0xcbb98d, 0x8e7f5e, 0x5a5040) }; mats[FIRE] = { r: R(0xffb347, 0xffb347, 0xffb347, 0xffb347), flat: 0xffb347, glow: true }; mats[CORE] = { r: R(0xfff6d0, 0xfff6d0, 0xfff6d0, 0xfff6d0), flat: 0xfff6d0, glow: true };
mats[SOOT] = { r: R(0x3b332d, 0x2a2521, 0x1c1917, 0x120f0e) }; mats[LINING] = { r: R(0x251c1c, 0x1a1414, 0x120e0e, 0x0c0909) }; mats[JAR] = { r: R(0xa86a48, 0x7c4d35, 0x523324, 0x332019) }; mats[BRASS] = { r: R(0xcf9f56, 0x94703b, 0x5e4727, 0x392b19) };

function pose(p: string, f: number): Rig {
  switch (p) {
    case 'unveil': {
      // 布を指に掛けて引く。火を消す蓋だけは顔の反対側に伏せておく。
      const g=rig({ lean:[0.14,0.04,-0.1,-0.18,0.16][f], nod:[0.21,0.08,-0.05,-0.2,0.14][f], twist:[0.16,0.1,-0.04,-0.22,0.05][f], drop:[0,-1,-1.8,-1.8,0.8][f] });
      g.handL=([[6,8,27],[3,5.7,33],[9,5,35],[16,1,33],[10,6,29]] as V3[])[f];
      g.handR=[-11,3,18+f*0.5];
      g.dir=[-0.56,-0.31,0.76]; g.edge=[1,0,0];
      return g;
    }
    case 'attack': { // 蓋の口を前へ向け、光を絞る
      const g = rig({ drop: [0, -0.6, 0.8, 0.4][f], lean: [0, -0.14, 0.26, 0.18][f], twist: [-0.3, -0.7, 0.25, 0.15][f], nod: [0, -0.12, 0.2, 0.1][f], sway: [0.4, -1, 2.6, 1.6][f] });
      g.handR = ([[-10, 1, 21], [-11.4, -4, 25], [-5, 10, 22], [-5.4, 9, 21]] as V3[])[f]; g.dir = ([[-0.2, 0.5, 0.84], [-0.3, -0.36, 0.88], [0.06, 0.97, 0.12], [0.1, 0.98, 0]] as V3[])[f]; g.edge = [1, 0, 0]; g.handL = f === 1 ? [9, 6, 27] : add(g.handR, mul(norm(g.dir), -7)); return g; }
    case 'heave': { // 天へ掲げ、灯を呼び下ろす
      const g = rig({ drop: [0, -1.6, 1, 0.6][f], lean: [0, -0.2, 0.16, 0.1][f], nod: [-0.1, -0.4, 0.2, 0.1][f], sway: [0.4, -1.4, 3, 2][f] });
      g.handR = ([[-9, 4, 27], [-7, 1, 36], [-8, 8, 19], [-8.4, 7.6, 18]] as V3[])[f]; g.dir = ([[-0.1, 0.1, 0.99], [-0.12, -0.1, 0.99], [-0.05, 0.2, 0.98], [-0.05, 0.16, 0.98]] as V3[])[f]; g.handL = ([[9, 4, 27], [9.6, 2, 36], [10, 8, 17], [10, 7, 16]] as V3[])[f]; g.edge = [1, 0, 0]; return g; }
    case 'guard': return rig({ drop: 0, lean: 0.06, nod: 0.36, handR: [-2.4, 8, 22], dir: [0, 0.06, 1], edge: [1, 0, 0], handL: [2.4, 8, 20], sway: 0.6 });
    case 'stagger': return reel(f, { drop: 1 + f, handR: [-12, 2, 17], dir: [-0.7, 0.3, 0.64], handL: [7, 5, 31], nod: -0.36 });
    case 'down': return rig({ handR: [-13, 2, 14], dir: [-0.24, 0.04, 0.96], handL: [11, 2, 13], nod: 0.2 });
    default: { const a = (f / 4) * 6.2832, s = Math.sin(a); return rig({ drop: 0.6 + Math.cos(a) * 1.4, lean: 0.16 + s * 0.05, twist: s * 0.22, nod: 0.1, handR: [-9.6, 4 + s * 2, 19], dir: [-0.12 + s * 0.05, 0.16, 0.97], edge: [1, 0, 0], handL: [8.4, 4 - s * 2.4, 15.6], sway: 1.4 + s }); }
  }
}

export const LAMPKEEPER: BossArt = {
  r: 2, half: 34, height: 67, span: { attack: 37 }, mats, n: { walk: 4, attack: 4, heave: 4, unveil: 5, guard: 1, stagger: 2, down: 3 }, laid: 15,
  make(m, p, f) {
    const g = pose(p, f), b = new Body(m, g, { hip: 15, waist: 17.4, sho: 26.4, head: 30, wide: 7.6 }), dead = p === 'down', t = f * 1.7 + (p === 'walk' ? 0 : 5);
    // 足のない祭服。裾は焼けて裂け、先へ行くほど煤になって消える。
    { const c = b.T([0, 0, 17]), z0 = 2.2; m.fill(Part.Body, [-13, -20, z0], [13, 12, c[2]], (x, y, z) => {
      const q = (c[2] - z) / (c[2] - z0), cx = Math.sin(t + q * 3) * q * 1.1, cy = c[1] - q * q * (4 + g.sway * 1.3), an = Math.atan2(y - cy, x - cx), fold = Math.sin(an * 8 + q * 1.4) * 0.8 * q, w = 5.8 + Math.sin(Math.min(1, q * 1.3) * 2.2) * 4.6 + fold, d = 4.8 + Math.sin(Math.min(1, q * 1.3) * 2.2) * 3.6 + fold, e = ((x - cx) / w) ** 2 + ((y - cy) / d) ** 2; if (e > 1) return 0;
      const jag = hsh(Math.round(an * 5), 1, 0, 4) * 0.5 + Math.sin(an * 11) * 0.06; if (q > 1.02 - jag) return 0; if (e < 0.66 && q > 0.12) return q > 0.2 && e > 0.55 ? LINING : 0;
      if (q > 0.86 - jag) return SOOT; if (Math.abs(an - 1.57) < 0.2) return Math.abs(an - 1.57) > 0.13 || Math.sin(z * 1.5) > 0.7 ? TRIM : COPE; return Math.abs(q - (0.66 - jag * 0.5)) < 0.03 ? TRIM : Math.sin(an * 8 + q * 1.4) < -0.5 ? ROBE2 : ROBE; }); }
    b.barrel(15.4, 27.4, (k) => [5.6 + k * 1.5, 4.7 - k * 0.2], (x, y, z) => (y > 0 && Math.abs(x) < 1.5 ? (Math.abs(x) > 0.9 ? TRIM : COPE) : Math.sin(x * 1.3 + z * 0.2) < -0.6 ? ROBE2 : ROBE)); b.barrel(16.6, 18, () => [6.2, 5.1], (x, _y, z) => (Math.sin(x * 2 + z * 4) > 0 ? S.CORD : TRIM));
    // 肩に掛けた祭壇布。前は留め金で合わせ、背は短い外套になる。
    b.torso([-12, -9, 17], [12, 8, 30], (x, y, z) => { const k = (29.6 - z) / 12, w = 5 + k * 5.6, d = 4.8 + k * 1.8; if (k < 0) return 0; const e = (x / w) ** 2 + (y / d) ** 2, an = Math.atan2(y, x), low = y > 0 ? 0.42 + Math.abs(x) * 0.026 : 0.95 - hsh(Math.round(an * 5), 3, 3) * 0.2; if (e > 1 || e < 0.6 || k > low) return 0; if (y > 2 && Math.abs(x) < 1.4) return 0; return k > low - 0.09 ? TRIM : (Math.abs(((an * 5 + k * 3 + 40) % 1.6) - 0.8) < 0.2 ? TRIM : Math.sin(an * 10) < -0.4 ? COPE2 : COPE); });
    b.torso([-1.8, 3.6, 26], [1.8, 7, 29.2], (x, y, z) => (Math.hypot(x, z - 27.6) < 1.7 && y > 4.4 ? (Math.hypot(x, z - 27.6) < 0.8 ? CORE : TRIM) : 0), Part.Extra);
    // 広い袖。焼け焦げた細い手。
    for (const s of [-1, 1] as const) { const h = s < 0 ? g.handR : g.handL, el = b.arm(s, { up: 2.3, fore: 1.7, mat: ROBE, low: SKIN, hand: SKIN, fist: 1.5 }), part = s < 0 ? Part.ArmR : Part.ArmL; for (let i = 0; i <= 6; i++) { const q = i / 6, c = lerp3(el, h, q * 0.72); m.ell(part, [c[0], c[1], c[2] - q * 1.7], 2 + q * 1.4, 2 + q * 1.3, 2.2 + q * 2.4, Math.sin(i * 2) > 0.3 ? ROBE2 : ROBE); } { const c = lerp3(el, h, 0.72), n = norm(add(h, mul(el, -1))); m.disk(part, [c[0] + n[0] * 1.2, c[1] + n[1] * 1.2, c[2] + n[2] * 1.2 - 1.7], n, 3.9, 1, (_x, _y, _z, q) => (q > 0.6 ? TRIM : LINING)); } const e = lerp3(el, h, 0.76); m.ell(part, [e[0], e[1], e[2] - 1.6], 2.4, 2.4, 3, LINING); m.cap(part, lerp3(el, h, 0.6), h, 1.35, SKIN); }
    // 頭：剃った頭に、目を巻いた布。布の下から光が筋になって落ちる。
    b.hball([0, 0.4, 32.6], 3.1, 3.4, 3.9, (x, y, z) => (y > 2 && z < 30.6 && Math.abs(x) < 1.1 ? S.DARK : !dead && y > 1.6 && z < 32 && z > 29.4 + (x > 0 ? 0.9 : 0) && Math.abs(Math.abs(x) - 1.5) < 0.42 ? LEAK : z > 35 - Math.abs(x) * 0.2 ? SOOT : SKIN)); b.hcap([0, 0, 27], [0, 0.3, 30], 1.8, SKIN);
    if (p==='unveil' && f>=2 && f<=3) {
      m.cap(Part.Extra,b.H([-2,3.6,33]),b.H([2,3.6,33]),0.76,CORE);
      m.cap(Part.Extra,b.H([2.1,2.9,33]),g.handL,1.2,BAND);
      m.cap(Part.Extra,g.handL,add(g.handL,[1,-2, -8]),0.9,BAND);
    } else {
      b.head([-3.7, -3.6, 31.8], [3.7, 4.4, 34.6], (x, y, z) => { const e = (x / 3.5) ** 2 + ((y - 0.4) / 3.9) ** 2; return e > 1 || e < 0.6 ? 0 : !dead && y > 0.8 && Math.abs(Math.abs(x) - 1.5) < 0.95 && Math.abs(z - 32.9) < 0.6 ? LEAK : Math.abs(z - 34 - x * 0.12) < 0.3 ? S.CORD : BAND; });
      b.hcap([2.4, -2.6, 33], [4, -5.4, 29.4], 0.7, BAND, Part.Extra); b.hcap([2, -3, 33], [2.4, -6.4 - g.sway * 0.4, 30.4], 0.65, BAND, Part.Extra);
    }
    if (!dead) for (const s of [-1, 1]) m.feature(b.H([s * 1.4, 4.4, 33]), [0, 1, 0], LEAK, false);
    // 背の燭架：三角に組んだ鉄に、五つの灯。蝋が枝を伝って氷柱になる。
    const top: V3 = [0, -5.4, 55], wing = (s: number, z: number, x: number): V3 => [s * x, -5.4, z], base = b.T([0, -5, 20]); const P = (v: V3): V3 => b.H([v[0], v[1] - g.nod * 4, v[2]]);
    m.cap(Part.Extra, base, P([0, -5.4, 31]), 1, S.DARK); m.cap(Part.Extra, P([0, -5.4, 31]), P([0, -5.4, 52]), 0.9, S.DARK); b.torso([-6, -6.4, 19], [6, -4, 27], (x, _y, z) => (Math.abs(Math.abs(x) - (z - 18) * 0.5) < 0.7 ? S.HIDE : 0), Part.Extra);
    const lamps: V3[] = [top, wing(-1, 48, 7), wing(1, 48, 7), wing(-1, 41, 13.4), wing(1, 41, 13.4)];
    for (const s of [-1, 1]) { m.cap(Part.Extra, P([0, -5.4, 53]), P(wing(s, 39, 15)), 0.85, S.DARK); m.cap(Part.Extra, P([0, -5.4, 38]), P(wing(s, 39, 14.4)), 0.8, S.DARK); m.cap(Part.Extra, P(wing(s, 39, 7)), P(wing(s, 47, 7)), 0.55, S.DARK); }
    m.disk(Part.Extra, P([0, -5.4, 44.6]), [0, 1, 0], 3.2, 0.9, (_x, _y, _z, q) => (q > 0.72 ? TRIM : Math.abs(q - 0.3) < 0.12 ? TRIM : 0));
    lamps.forEach((l, i) => { const big = i === 0 ? 1.25 : 1; m.ell(Part.Extra, P([l[0], l[1], l[2] - 0.6]), 2.3 * big, 2.3 * big, 0.9, BRASS); m.cap(Part.Extra, P(l), P([l[0], l[1], l[2] + 3 * big]), 1.35 * big, WAX); for (let k = 0; k < 3; k++) { const a = k * 2.1 + i, w: V3 = [l[0] + Math.cos(a) * 1.9, l[1] + Math.sin(a) * 1.9, l[2] - 0.6]; m.cap(Part.Extra, P(w), P([w[0], w[1], w[2] - 2 - hsh(i, k, 1) * 4]), 0.5, WAX, true); } if (!dead) { const u = Math.sin(t * 2 + i * 1.7) * 0.5; m.ell(Part.Extra, P([l[0] + u * 0.4, l[1], l[2] + 4.6 * big]), 1.3 * big, 1.3 * big, 1.7 * big, FIRE); m.cap(Part.Extra, P([l[0] + u * 0.6, l[1], l[2] + 5.4 * big]), P([l[0] + u * 1.6, l[1] - 0.4, l[2] + 7.6 * big]), 0.6, FIRE); m.ell(Part.Extra, P([l[0], l[1] + 0.7, l[2] + 4.1 * big]), 0.8 * big, 0.9 * big, 1 * big, CORE); } else m.cap(Part.Extra, P([l[0], l[1], l[2] + 3]), P([l[0], l[1], l[2] + 4.4]), 0.4, SOOT, true); });
    // 腰に下げた脂の壺と、五本の鍵のような芯切り鋏。
    { const c = b.T([5.6, 3.2, 15.4]), e = add(c, [0.8, 0.8 - g.sway * 0.3, -4]); m.cap(Part.Extra, c, e, 0.4, S.CORD, true); m.ell(Part.Extra, add(e, [0, 0, -2.2]), 2.1, 2.1, 2.5, JAR); m.ell(Part.Extra, add(e, [0, 0, 0.2]), 1.2, 1.2, 0.6, WAX); }
    // 得物：火を消す長柄の蓋。鉤には、まだ燃えている火種。
    const a = b.hold(g.handR, g.dir, g.edge), L = 21; a.rod(-15, L, 0.75, S.WOOD); for (const q of [-14, -4, 4, 13]) a.rod(q, q + 1.4, 1.1, BRASS); a.rod(L, L + 1.4, 1.2, BRASS);
    a.rod(L, L + 1, 0.8, BRASS, 0, 4.2); for (let i = 0; i <= 6; i++) a.m.ell(a.part, a.at(L + 1.6 - i * 0.95, 4.4), 0.9 + i * 0.36, 0.9 + i * 0.36, 0.9, i === 6 ? LINING : i === 5 ? TRIM : BRASS); a.rod(L + 0.4, L + 4, 0.7, S.DARK, -0.4, -2.8); if (!dead) { a.ball(L + 5, -2.8, 1.25, FIRE); a.ball(L + 4.6, -2.8, 0.8, CORE); }
  },
};
