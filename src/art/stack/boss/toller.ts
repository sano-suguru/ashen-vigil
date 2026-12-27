// 鐘守り（鐘の沈んだ修道院）。鳴らさなければ忘れられると言いながら、鐘の舌に布を巻いて黙らせた修道士。落ちた鐘を頭から被ったまま、水から上がった。
// 輪郭：肩まで覆う割れた大鐘と、鐘を吊っていた梁。手には、布で巻いた鐘の舌。背に引く綱には、綱を引いた者たちの手が残る。
import { Part, add, hsh, lerp3, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { Body, R, heavySwing, reel, rig, stride, type BossArt, type Rig } from './body';

const SKIN = 32, SKIN2 = 33, HABIT = 34, HABIT2 = 35, BRONZE = 36, PATINA = 37, WEED = 38, VOID = 39, EYE = 40, WRAP = 41, WRAP2 = 42, BEAM = 43, BEAM2 = 44, LIP = 45, BEARD = 46;
const mats = ARM_MATS.slice();
mats[SKIN] = { r: R(0xaab39f, 0x7f8a78, 0x545d52, 0x333a34) }; mats[SKIN2] = { r: R(0x8b8f86, 0x666b66, 0x434844, 0x2a2e2c) }; mats[HABIT] = { r: R(0x4b4438, 0x342f29, 0x221f1d, 0x151314) }; mats[HABIT2] = { r: R(0x3c3b33, 0x292825, 0x1b1a1a, 0x100f11) };
mats[BRONZE] = { r: R(0xb98a4e, 0x7f5a32, 0x4f3820, 0x2f2115) }; mats[PATINA] = { r: R(0x7fae96, 0x517b69, 0x335247, 0x1f342f) }; mats[LIP] = { r: R(0xe2b672, 0xa67a42, 0x6c4c28, 0x402c19) }; mats[WEED] = { r: R(0x74894a, 0x4e6236, 0x324126, 0x1f2a1a) };
mats[VOID] = { r: R(0x070808, 0x070808, 0x070808, 0x070808), flat: 0x070808 }; mats[EYE] = { r: R(0xbfeee0, 0xbfeee0, 0xbfeee0, 0xbfeee0), flat: 0xbfeee0, glow: true }; mats[WRAP] = { r: R(0xd3c9ae, 0xa79c80, 0x716852, 0x474034) }; mats[WRAP2] = { r: R(0xa8997a, 0x7d7058, 0x544a3b, 0x362f27) };
mats[BEAM] = { r: R(0x8a6a48, 0x64492f, 0x422f20, 0x2a1e16) }; mats[BEAM2] = { r: R(0x6b5540, 0x4b3a2b, 0x32271e, 0x201914) }; mats[BEARD] = { r: R(0xb9b7a6, 0x8a897b, 0x5b5b53, 0x3a3a36) };

function pose(p: string, f: number): Rig {
  switch (p) {
    case 'bash': { const g = heavySwing('sweep', f); if (f < 2) { g.handR = f ? [-14, -1.4, 21] : [-12, 1.4, 18]; g.dir = f ? [-0.66, -0.36, 0.66] : [-0.84, 0.1, 0.5]; g.twist *= 0.7; g.handL = add(g.handR, mul(norm(g.dir), -3.6)); } return g; }
    case 'heave': return heavySwing('chop', f);
    case 'attack': { // 独楽のように低く回して薙ぐ
      const g = heavySwing('sweep', f); g.handR = f < 2 ? [-10.4, f ? -2 : 2, 13.4] : [g.handR[0] * 1.2, g.handR[1] + 1.4, g.handR[2] - 5]; g.dir = f < 2 ? [-0.94, f ? -0.4 : 0.2, 0.04] : [g.dir[0], g.dir[1], -0.14]; g.handL = add(g.handR, mul(norm(g.dir), 4.6)); g.drop += 1.4; return g; }
    case 'horn': { // 自分の被った鐘を、舌で打つ
      const g = rig({ footR: [-4.2, -1.6, 0], footL: [4.2, 1.8, 0], drop: [1, 0.4, 2.2, 1.6][f], lean: [0.1, -0.06, 0.16, 0.06][f], nod: [0.1, -0.1, 0.34, 0.2][f], twist: [-0.3, -0.8, 0.25, 0.1][f], sway: [0.4, 0, 2.4, 1.4][f] });
      g.handR = ([[-11, 2, 15], [-15, -1, 21], [-10.4, 6.6, 18.6], [-13, 6, 17]] as V3[])[f]; g.dir = ([[-0.86, 0.1, 0.3], [-0.72, -0.4, 0.62], [0.3, -0.1, 0.94], [-0.3, 0.3, 0.9]] as V3[])[f]; g.edge = [0, 1, 0]; g.handL = ([[9.4, 3.6, 15], [10, 3, 14], [9.8, 5, 19], [9.6, 5, 18]] as V3[])[f]; return g; }
    case 'stagger': return reel(f, { handR: [-12, 1, 15], handL: [11, 4, 24], nod: -0.42 });
    case 'guard': return rig({ drop: 1.4, lean: 0.12, nod: 0.3, footR: [-4, 0, 0], footL: [4, 0.8, 0], handR: [-1, 9, 20], handL: [1.2, 9.2, 15.4], dir: [0.04, 0, -1], edge: [1, 0, 0] });
    case 'down': return rig({ handR: [-12, 0.6, 13], dir: [-0.3, 0.1, -0.96], handL: [11.4, 0.6, 12] });
    default: { const g = rig({ lean: 0.24, nod: 0.12, footR: [-4.4, 0, 0], footL: [4.4, 0, 0] }); stride(g, f, 4, 1.6); const s = Math.sin((f / 4) * 6.2832); g.handR = [-11, -2 - s, 12.6]; g.dir = [-0.3, -0.86, -0.42]; g.edge = [1, 0, 0]; g.handL = [10.4, 3 + s * 2, 12]; return g; }
  }
}
/** 鐘の外側の半径（z は頭の座標）。 */
const Z0 = 22.4, Z1 = 39.4;
const bellR = (z: number): number => { const k = (z - Z0) / (Z1 - Z0); return k < 0.12 ? 10.2 - (k / 0.12) * 1.1 : k < 0.72 ? 9.1 - ((k - 0.12) / 0.6) * 2 : 7.1 * Math.sqrt(Math.max(0, 1 - ((k - 0.72) / 0.3) ** 2)); };

export const TOLLER: BossArt = {
  r: 2.05, half: 38, height: 63, span: { bash: 40, attack: 41, heave: 39, horn: 40 }, mats, n: { walk: 4, bash: 4, attack: 4, heave: 4, horn: 4, guard: 1, stagger: 2, down: 3 }, laid: 24,
  make(m, p, f) {
    const g = pose(p, f), b = new Body(m, g, { hip: 14.6, waist: 16.6, sho: 25.2, head: 28.6, wide: 9.8 });
    b.legs({ thigh: 3.2, shin: 2.5, mat: SKIN2, low: SKIN, boot: SKIN2, foot: 2.8, hipX: 3.6 });
    for (const s of [-1, 1]) { const ft = s < 0 ? g.footR : g.footL; m.cap(s < 0 ? Part.LegR : Part.LegL, [ft[0], ft[1], ft[2] + 3], [ft[0], ft[1], ft[2] + 5.6], 2.35, WRAP2); }
    // 濡れて張り付いた修道衣。裾は裂け、水草が混じる。
    b.barrel(13.6, 26.6, (k) => [7.4 + Math.sin(k * 3) * 1, 5.6 + Math.sin(k * 2.6) * 0.8], (x, y, z) => (Math.abs(Math.sin(x * 1.1 + Math.sin(z * 0.4))) < 0.24 ? HABIT2 : hsh(x * 0.5, y * 0.5, z * 0.3, 5) < 0.1 ? HABIT2 : HABIT));
    { const hip = b.T([0, 0, 15]), z0 = 4.4; m.fill(Part.Extra, [-11, hip[1] - 9, z0 - 1.5], [11, hip[1] + 10, hip[2] + 0.4], (x, y, z) => { const q = (hip[2] - z) / (hip[2] - z0); if (q < 0) return 0; const an = Math.atan2(y - hip[1], x), fold = Math.sin(an * 9) * 0.5 * q, w = 7 + q * 2.6 + fold, d = 5.4 + q * 2.4 + fold, sw = -q * q * g.sway * 0.9, e = (x / w) ** 2 + ((y - hip[1] - sw) / d) ** 2; if (e > 1 || e < 0.7) return 0; const jag = hsh(an * 4, 0, 1, 3); if (q > 1.06 - jag * 0.42) return 0; if (Math.abs(an - 1.57) < 0.2 + q * 0.16) return 0; return q > 0.78 - jag * 0.4 && hsh(an * 7, 2, z * 0.2, 6) < 0.24 ? WEED : Math.sin(an * 9) < -0.4 ? HABIT2 : HABIT; }, true); }
    // 腰の綱と、抱いて沈んだ石。
    b.barrel(14.6, 16.4, () => [8.2, 6.4], (x, y, z) => (Math.sin(x * 1.6 + z * 3 + y) > 0.2 ? S.CORD : WRAP2)); { const t = b.T([4.4, 6, 14.8]), e: V3 = [t[0] + 0.6, t[1] + 1.4 - g.sway * 0.5, Math.max(4, t[2] - 6)]; b.line([t, e], 0.75, S.CORD); m.ell(Part.Extra, add(e, [0, 0, -1.8]), 2.7, 2.2, 2.6, (x, y, z) => (Math.abs(x - e[0]) < 0.5 || Math.abs(z - e[2] + 1.6) < 0.5 ? S.CORD : hsh(x, y, z, 3) < 0.2 ? WEED : S.STONE)); }
    b.arm(-1, { up: 3, fore: 2.5, mat: HABIT, low: SKIN, hand: SKIN, fist: 2.3 }); b.arm(1, { up: 3, fore: 2.5, mat: HABIT, low: SKIN, hand: SKIN, fist: 2.3 });
    for (const s of [-1, 1] as const) { const h = s < 0 ? g.handR : g.handL, sh = b.T([s * 9.8, 0, 24.2]), el = add(lerp3(sh, h, 0.5), [s * 1.4, -1, -1.2]); m.cap(s < 0 ? Part.ArmR : Part.ArmL, lerp3(el, h, 0.02), lerp3(el, h, 0.3), 2.9, HABIT2); for (let i = 0; i < 3; i++) m.cap(Part.Extra, add(el, [(i - 1) * 1.6, -0.6, -1.6]), add(el, [(i - 1) * 1.9, -1 - g.sway * 0.4, -5 - i % 2 * 2]), 0.55, i === 1 ? WEED : HABIT2, true); }
    // 大鐘。前に大きく欠けた口があり、奥から目が覗く。緑青が流れ、縁には貝と藻。
    b.head([-10.6, -10.6, Z0], [10.6, 10.6, Z1], (x, y, z) => {
      const q = Math.hypot(x, y), w = bellR(z); if (q > w) return 0; const inner = w - 1.5; if (q < inner && z < Z1 - 2) return z > Z0 + 0.6 && q > inner - 1.6 ? VOID : 0;
      const an = Math.atan2(y, x) - 1.57, k = (z - Z0) / (Z1 - Z0), cu = an * w; // 正面からの、鐘の肌に沿った幅
      const cx = Math.sin(z * 1.3) * 0.9 + (z - 30) * 0.12, open = z < 33 ? (z > 25.4 ? 3.4 - Math.abs(z - 29.4) * 0.36 + (hsh(z * 2, 0, 0, 8) - 0.5) * 1.2 : 1.6) : Math.max(0, (37.4 - z) * 0.17);
      if (Math.abs(an) < 1.2 && Math.abs(cu - cx) < open) return 0; if (Math.abs(an) < 1.2 && Math.abs(cu - cx) < open + 0.7) return LIP;
      if (z < Z0 + 1.4) return hsh(an * 6, 1, 0, 9) < 0.24 ? WEED : LIP; if (Math.abs(k - 0.2) < 0.03 || Math.abs(k - 0.68) < 0.03 || Math.abs(k - 0.74) < 0.022) return LIP;
      if (k > 0.24 && k < 0.31 && hsh(an * 9, 0, z * 0.9, 2) < 0.5) return S.DARK; // 銘
      // 緑青は、頂と帯の下に溜まり、そこから筋になって流れる。面は滑らかに残す。
      const run = Math.sin(an * 7 + 2) * 0.5 + Math.sin(an * 13 + 1) * 0.35, from = k > 0.74 ? (k - 0.74) * 5 : k > 0.31 ? 0.5 - (0.68 - k) * 1.7 : (k - 0.06) * 1.6; return run + from > 0.42 ? PATINA : BRONZE;
    });
    b.hball([0, 0.4, 29], 4.2, 4.4, 5, (_x, y, z) => (y > 1.4 && z < 27.4 ? BEARD : VOID)); for (const s of [-1, 1]) b.hball([s * 1.35, 4.6, 29.7], 0.72, 0.8, 0.62, EYE); for (const s of [-1, 1]) for (const d of [-0.3, 0.3]) m.feature(b.H([s * 1.35 + d, 6.6, 29.7]), [0, 1, 0], EYE, false);
    for (let i = 0; i < 5; i++) b.hcap([(i - 2) * 0.9, 5, 26], [(i - 2) * 1.2, 7.4, 21.4 - (i % 2) * 1.6], 0.75, BEARD, Part.Extra);
    // 縁から垂れる水草。
    for (let i = 0; i < 11; i++) { const an = i * 0.571 + 0.3; if (Math.abs(Math.atan2(Math.sin(an - 1.57), Math.cos(an - 1.57))) < 0.4) continue; const c: V3 = [Math.cos(an) * 9.8, Math.sin(an) * 9.8, Z0 + 0.8]; m.cap(Part.Extra, b.H(c), add(b.H([c[0] * 1.03, c[1] * 1.03, Z0 - 2 - hsh(i, 0, 0, 7) * 4]), [0, -g.sway * 0.5, 0]), 0.5, WEED, true); }
    // 鐘を吊っていた梁。鉄の帯と、折れた端。
    for (const y of [-1.6, 1.6]) b.hcap([-2.2, y, 38.6], [2.2, y, 41.4], 0.9, S.DARK); b.head([-15, -2.4, 40.4], [14, 2.4, 45], (x, y, z) => { if (Math.abs(y) > 2.1 || z > 44.6) return 0; if (x > 11.4 + Math.sin(z * 2 + y) * 1.4 || x < -14.4 + (z > 43 ? 0.6 : 0)) return 0; return Math.abs(Math.abs(x) - 5.4) < 0.9 ? S.RUST : Math.sin(z * 2.6 + Math.sin(x * 0.4)) > 0.55 ? BEAM2 : BEAM; }, Part.Extra);
    // 背へ引く切れた綱と、綱を握ったままの手（七人分の右手）。
    { const t = b.H([-9, -1, 40.4]), low = Math.max(1, 1), e: V3 = [-9 - g.sway * 0.5, -13 - g.sway, 9], u: V3 = [-6, -19 - g.sway, low]; const ps = [t, add(lerp3(t, e, 0.5), [-2, -4, 0]), e, u] as V3[]; b.line(ps, 0.8, (i) => (i % 3 ? S.CORD : WRAP2)); for (let i = 0; i < 4; i++) { const c = i < 2 ? lerp3(ps[1], ps[2], 0.1 + i * 0.5) : lerp3(ps[2], ps[3], 0.1 + (i - 2) * 0.5); m.ell(Part.Extra, c, 1.6, 1.6, 1.4, SKIN); m.cap(Part.Extra, c, add(c, [i % 2 ? 2 : -2, 0.6, -1.4]), 1.1, i % 2 ? WRAP : WRAP2); } }
    // 得物：布で巻いて黙らせた鐘の舌。
    const a = b.hold(g.handR, g.dir, g.edge), L = p === 'walk' ? 22 : 24; a.rod(-5, L - 5, 1, S.DARK); a.m.disk(a.part, a.at(-6.4), a.n, 2, 1.2, (_x, _y, _z, rr) => (rr > 0.4 ? S.DARK : 0)); a.rod(-1.4, 1.6, 1.3, S.HIDE);
    const c = a.at(L); m.ell(Part.ItemR, c, 4.5, 4.5, 4.5, (x, y, z) => { const t = (x - c[0]) * a.d[0] + (y - c[1]) * a.d[1] + (z - c[2]) * a.d[2], u = (x - c[0]) * a.e[0] + (y - c[1]) * a.e[1] + (z - c[2]) * a.e[2]; return t > 3.5 ? S.BRONZE : Math.abs(((t * 0.9 + u * 0.5 + 40) % 2.2) - 1.1) < 0.28 ? WRAP2 : Math.abs(u - t * 0.4) < 0.5 ? S.CORD : WRAP; }); a.rod(L - 6.4, L - 4, 1.8, S.CORD); a.rod(L + 4, L + 5.6, 1.4, S.DARK); a.rod(L - 5, L - 9, 0.7, WRAP, 1.4, 3.2); a.rod(L - 5, L - 8, 0.7, WRAP, -1, -3);
  },
};
