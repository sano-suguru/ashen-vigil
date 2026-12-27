// 首切り役人（処刑場の丘）。頭巾で顔を隠した若い大男。自分も列に並んだので、首には切れた縄が残る（story.ts の遺品の文）。
// 輪郭：床まで届く先の平らな処刑の大剣、左腕に巻いた鎖、腰に下げた首、肩を覆う黒い頭巾。
import { Part, hsh, type V3 } from '../kit';
import { ARM_MATS, S, mul, norm } from '../arms';
import { add } from '../kit';
import { Body, R, heavySwing, reel, rig, stride, type BossArt, type Rig } from './body';

const SKIN = 32, SKIN2 = 33, HOOD = 34, HOOD2 = 35, APRON = 36, APRON2 = 37, TROUS = 38, BOOT = 39, EYE = 40, VOID = 41, HAIR = 42, FACE = 43, WRAP = 44, SCAR = 45, STAIN = 46;
const mats = ARM_MATS.slice();
mats[SKIN] = { r: R(0xa9a69a, 0x827e73, 0x57534c, 0x35322f) }; mats[SKIN2] = { r: R(0x8a857a, 0x68635a, 0x443f3a, 0x2a2725) }; mats[HOOD] = { r: R(0x4e4650, 0x322d37, 0x201c24, 0x131116) }; mats[HOOD2] = { r: R(0x3a343e, 0x252129, 0x18151b, 0x0e0c10) };
mats[APRON] = { r: R(0x7c4a34, 0x5a3324, 0x3b2119, 0x241410) }; mats[APRON2] = { r: R(0x6e2620, 0x4c1a17, 0x311110, 0x1f0a0a) }; mats[TROUS] = { r: R(0x4c4740, 0x35312c, 0x23201d, 0x161412) }; mats[BOOT] = { r: R(0x4e3c2e, 0x35281f, 0x221a14, 0x15100c) };
mats[EYE] = { r: R(0xffd08a, 0xffd08a, 0xffd08a, 0xffd08a), flat: 0xffc070, glow: true }; mats[VOID] = { r: R(0x080708, 0x080708, 0x080708, 0x080708), flat: 0x080708 }; mats[HAIR] = { r: R(0x5a4634, 0x3e3024, 0x281f18, 0x1a1410) }; mats[FACE] = { r: R(0xc9bda2, 0xa19478, 0x6f6551, 0x453f33) };
mats[WRAP] = { r: R(0xb8a888, 0x8e7f62, 0x5f5441, 0x3c352a) }; mats[STAIN] = { r: R(0x6e3a32, 0x522623, 0x371818, 0x210f10) }; mats[SCAR] = { r: R(0x8a4a40, 0x6a342e, 0x46221f, 0x2c1514) };

/** 大剣を右脇の地に突き立て、左手を空けた立ち方。 */
const PLANT: Partial<Rig> = { footR: [-3.8, 0, 0], footL: [3.8, 0.8, 0], handR: [-9, 4.4, 21], dir: [-0.06, 0.05, -1], edge: [1, 0, 0] };

function pose(p: string, f: number): Rig {
  switch (p) {
    case 'sweep': case 'attack': return heavySwing('sweep', f);
    case 'chop': case 'slam': return heavySwing('chop', f);
    // 連ね斬り：大剣の先を地に引きずって低く構え、掬い上げるように薙ぐ（薙ぎ払いは肩の高さで後ろへ引く）
    case 'trail': return heavySwing('rise', f);
    // 鎖：大剣を地に突き立て、左手の鎖を頭の上で回して、前へ投げる
    case 'chain': return { ...rig({ ...PLANT, lean: [0, -0.1, 0.34, -0.2][f], twist: [0.2, 0.5, -0.5, 0.3][f], footL: [3.8, [1, 0.4, 5.4, 3][f], 0], footR: [-3.8, [0, -1.4, -3.4, -4][f], 0], sway: [0.4, 0.8, 2.2, 1][f] }), handL: ([[8.4, 1.6, 30], [7, -2.4, 34], [4.4, 11, 22], [6.4, 1.4, 17]] as V3[])[f] };
    // 首を掲げて列の者を呼ぶ：左手で髪をつかみ、頭より高く差し上げる
    case 'call': return { ...rig({ ...PLANT, lean: [-0.14, -0.08][f], nod: [-0.2, -0.1][f], sway: 0.2 }), handL: ([[6.4, 4.6, 37], [7.4, 6.2, 34.6]] as V3[])[f] };
    // 跳んで断つ：深く沈んで大剣を背に負い、空では両手で逆手に掲げ、切っ先から落ちる
    case 'leap': {
      const g = rig(f === 0 ? { drop: 6.4, lean: 0.62, nod: -0.3, footR: [-4, -3.4, 0], footL: [4, 3, 0], handR: [-4.6, -3, 27], dir: [0.62, -0.5, -0.6], edge: [0.6, 0.8, 0], sway: -1 }
        : f === 1 ? { drop: 0, lean: 0.24, nod: 0.3, footR: [-4, -4.6, 5.4], footL: [4, 2.6, 7], handR: [-0.8, 7.4, 36], dir: [0, 0.34, -0.94], edge: [1, 0, 0], sway: -2 }
          : { drop: [0, 0, 5.4, 5][f], lean: [0, 0, 0.6, 0.5][f], nod: 0.2, footR: [-4.4, -4.4, 0], footL: [4.4, 4.4, 0], handR: [-0.8, 9.6, 22], dir: [0, 0.2, -0.98], edge: [1, 0, 0], sway: 2 });
      g.handL = f === 0 ? [7.6, 6.4, 8] : add(g.handR, mul(norm(g.dir), 4.4)); return g;
    }
    // 吊り縄を引く：頭の上から下りた縄を左手でつかみ、体ごと引き落とす
    case 'hang': return { ...rig({ ...PLANT, drop: [0.2, 0, 4.4, 4][f], lean: [0, -0.12, 0.3, 0.24][f], nod: [-0.2, -0.3, 0.3, 0.2][f], footL: [4.2, 2, 0], sway: [0, 0, 1.6, 0.8][f] }), handL: ([[5.4, 5.6, 34], [5, 5, 38.4], [5.4, 7.6, 13.6], [5.4, 7.6, 14.6]] as V3[])[f] };
    case 'guard': return rig({ drop: 0.4, lean: 0.02, footR: [-3.8, 0, 0], footL: [3.8, 0.6, 0], handR: [-0.7, 6.8, 21], handL: [0.8, 7, 22.8], dir: [0, 0.03, -1], edge: [1, 0, 0] });
    case 'kneel': return rig({ kneel: true, drop: 8.4, lean: 0.34, nod: 0.45, handR: [-0.7, 9, 15], handL: [0.8, 9, 16.8], dir: [0, 0.06, -1], edge: [1, 0, 0] });
    case 'stagger': return reel(f);
    case 'down':
      if (f < 2) return rig({ kneel: !f, drop: f ? 5 : 8.6, lean: f ? -0.02 : 0.19, nod: 0.06, handR: [-5, 4, 13], dir: [-0.51, 0.48, -0.71], handL: [8, 4, 11] });
      return rig({ handR: [-9.4, 0.6, 13], dir: [-0.2, 0.1, -0.97], handL: [9, 0.4, 13] });
    default: { // 歩き：大剣の先を引きずる
      const g = rig({ lean: 0.2, footR: [-3, 0, 0], footL: [3, 0, 0], nod: 0.1 }); stride(g, f); const s = Math.sin((f / 4) * 6.2832);
      g.handR = [-7.8, -1.4 - s, 13 - g.drop * 0.4]; g.dir = [-0.24, -0.86, -0.44]; g.edge = [0, -0.4, -0.9]; g.handL = [8.4, 1.6 + s * 2.4, 13]; return g;
    }
  }
}

export const HEADSMAN: BossArt = {
  r: 2.05, half: 34, height: 62, span: { sweep: 39, chop: 38 }, mats, n: { walk: 4, sweep: 4, chop: 4, trail: 4, chain: 4, call: 2, leap: 4, hang: 4, guard: 1, kneel: 1, stagger: 2, down: 3 }, laid: 18,
  make(m, p0, f) {
    const p: string = p0;
    const g = pose(p, f), b = new Body(m, g, { hip: 14.6, waist: 17, sho: 26, head: 28.4, wide: 8.4 });
    b.legs({ thigh: 2.9, shin: 2.1, mat: TROUS, low: WRAP, boot: BOOT, foot: 2.4, hipX: 3 });
    // 胴：痩せずに膨れた、灰色の大きな胴。胸を斜めに縫った跡。
    b.barrel(14, 27.4, (k) => (k < 0.45 ? [6.6 + k * 1.2, 4.6 + k * 1.6] : [7.2 + Math.sin((k - 0.45) * 2.6) * 1.8, 5.3 - (k - 0.45) * 2.4]), (x, y, z) => {
      if (y > 1) { const seam = Math.abs(x * 0.55 + (z - 21.4)); if (seam < 0.42 && x > -5 && x < 5.4) return SCAR; if (seam < 1.3 && Math.abs(((x * 2.2) % 3) - 1.5) < 0.4 && x > -5 && x < 5.4) return S.DARK; if (Math.abs(x) < 0.4 && z > 21) return SKIN2; if (Math.abs(z - 21) < 0.45 && Math.abs(x) > 1 && Math.abs(x) < 6) return SKIN2; }
      return (hsh(x * 0.35, y * 0.35, z * 0.35, 5) < 0.16 ? SKIN2 : SKIN);
    });
    // 革の前掛け：胸当てから膝の下へ。血の筋が下ほど濃い。
    b.torso([-5.6, 2, 13.6], [5.6, 7.2, 21.4], (x, y, z) => { const front = 5.4 + (z < 19 ? 0.3 : 0) - (Math.abs(x) / 5.6) ** 3 * 1.6; if (y < front - 0.2 || y > front + 1 || Math.abs(x) > (z > 19 ? 3.4 : 5.2)) return 0; return z > 20.6 || Math.abs(Math.abs(x) - (z > 19 ? 3.2 : 5)) < 0.5 ? BOOT : hsh(x, 0, z * 0.6, 9) < 0.25 ? APRON2 : APRON; }, Part.Extra);
    { const hz = b.T([0, 5.6, 14.4]), sw = (g.footL[1] + g.footR[1]) * 0.1, knee = g.kneel ? 3 : 0, z0 = Math.max(1, hz[2] - 9.4);
      m.fill(Part.Extra, [-6.4, hz[1] - 3, z0 - 1], [6.4, hz[1] + 7, hz[2] + 0.6], (x, y, z) => { const q = (hz[2] - z) / 9.4; if (q < -0.1 || q > 1.02) return 0; const w = 5.2 + q * 0.7, fr = hz[1] + q * (0.6 + sw + g.sway * 0.7) + knee * q; if (Math.abs(x) > w || y < fr - 0.6 || y > fr + 0.6) return 0; const jag = hsh(x * 0.7, 0, 1, 3) * 0.24; if (q > 0.98 - jag) return 0; return hsh(x, 0, z * 0.5, 4) < 0.12 + q * 0.55 ? APRON2 : Math.abs(x) > w - 0.6 ? BOOT : APRON; }, true); }
    b.barrel(14.2, 16.6, () => [7.3, 5.6], S.HIDE); m.ell(Part.Body, b.T([0, 5.9, 15.4]), 1.5, 0.9, 1.5, S.DARK);
    // 腰に下げた三つの首。髪で縛ってある。
    for (const [x, y, dz] of [[-7.2, 2.4, 0], [6.4, 3.8, 0.6], [7.6, -0.6, -0.4]] as const) { const t = b.T([x, y, 15]), c: V3 = [t[0] * 1.04, t[1] - g.sway * 0.4, t[2] - 4 + dz]; m.cap(Part.Extra, t, c, 0.55, HAIR, true); m.ell(Part.Extra, c, 1.5, 1.6, 1.8, (_x, yy, z) => (z > c[2] + 0.6 || yy < c[1] - 0.7 ? HAIR : FACE)); m.feature([c[0] - 0.6, c[1] + 1.5, c[2] + 0.1], [0, 1, 0], VOID); m.feature([c[0] + 0.7, c[1] + 1.5, c[2] + 0.1], [0, 1, 0], VOID); m.ell(Part.Extra, add(c, [0, 0, -1.9]), 0.8, 0.8, 0.5, S.BLOOD); }
    // 腕。左の前腕に鎖を幾重にも巻き、余りを垂らす。
    b.arm(-1, { up: 2.7, fore: 2.2, mat: SKIN, low: SKIN2, hand: BOOT, fist: 1.9 }); const el = b.arm(1, { up: 2.7, fore: 2.2, mat: SKIN, low: SKIN2, hand: BOOT, fist: 1.9 });
    const hl = g.handL; for (let i = 0; i < 5; i++) { const k = 0.2 + i * 0.16, c: V3 = [el[0] + (hl[0] - el[0]) * k, el[1] + (hl[1] - el[1]) * k, el[2] + (hl[2] - el[2]) * k]; m.ell(Part.ItemL, c, 2.6, 2.6, 0.8, (x, y, z) => (hsh(x, y, z, 6) < 0.3 ? S.RUST : S.DARK)); }
    if (p === 'walk' || p === 'stagger' || p === 'down') b.line([hl, add(hl, [0.8, -1 - g.sway, -5]), add(hl, [1.6, -2 - g.sway * 1.6, -Math.min(10, hl[2] - 1.5)])], 0.62, (i) => (i % 2 ? S.DARK : S.RUST), Part.ItemL);
    // 頭巾：頭から肩まで垂れる黒い革。目の穴は二つだけ、縫い目が額を縦に走る。
    b.hball([0, 0, 29.8], 3.5, 3.7, 4.2, (x, y, z) => (y > 1.8 && Math.abs(x) < 0.35 && z > 30.4 ? HOOD2 : hsh(x, y, z, 2) < 0.12 ? HOOD2 : HOOD)); b.hcap([0, -0.6, 33], [0.6, -2.4, 34.8], 1.2, HOOD);
    b.torso([-10, -6.6, 24.4], [10, 6.6, 29], (x, y, z) => { const k = (29 - z) / 4.4, w = 3.4 + k * 6.4, d = 3.8 + k * 2.6; if ((x / w) ** 2 + (y / d) ** 2 > 1 || z < 24.4 + hsh(x * 0.8, y * 0.8, 1, 7) * 2) return 0; return hsh(x, y, z, 8) < 0.14 ? HOOD2 : HOOD; }, Part.Head);
    for (const s of [-1, 1]) b.hball([s * 1.35, 3.1, 30.2], 0.9, 0.9, 0.62, VOID); b.eyes(1.35, 3.7, 30.2, EYE);
    // 首の縄。切れた端が胸へ下がる。
    b.torso([-4.6, -4.6, 26.2], [4.6, 4.8, 27.8], (x, y) => { const q = Math.hypot(x / 1, y / 1); return q > 3.5 && q < 4.5 ? S.CORD : 0; }, Part.Extra); b.line([b.T([1.6, 4.4, 26.6]), b.T([2, 5.8, 23.4]), b.T([1.8 + g.sway * 0.2, 6.2, 19.6])], 0.72, S.CORD);
    // 処刑の大剣：先が平らで、切っ先に三つの孔。血溝に古い血。
    const a = b.hold(g.handR, g.dir, g.edge), tip = p === 'walk' ? 26 : 30;
    a.rod(-3.4, 6.4, 0.95, S.HIDE); a.ball(-4.2, 0, 1.5, S.DARK); a.rod(7, 7, 1, S.DARK, -4.4, 4.4); a.slab(7.4, tip, 0.62, (t) => { const q = (t - 7.4) / (tip - 7.4), h = 2.7 + q * 0.7; return q > 0.97 ? [-h + 0.8, h - 0.8] : [-h, h]; }, (t, u) => { const q = (t - 7.4) / (tip - 7.4); if (q > 0.86 && Math.abs(Math.abs(u) - 1.5) < 0.5 && Math.abs(q - 0.91) < 0.018) return VOID; if (Math.abs(u) < 0.7 && q < 0.7) return S.DARK; if (Math.abs(u) > 2.5 + q * 0.6) return hsh(t, u, 0, 4) < 0.12 ? S.DARK : S.EDGE; return hsh(t * 0.5, u * 0.5, 0, 5) < q * q * 0.5 ? STAIN : S.STEEL; });
    // 左手の物：回す鎖・掲げた首・引き縄
    const links = (pts: V3[]): void => b.line(pts, 0.85, (i) => (i % 2 ? S.STEEL : S.DARK), Part.ItemL);
    if (p === 'chain') {
      if (f < 2) { const n = 13; links([hl, ...Array.from({ length: n }, (_, i): V3 => { const a = f * 2.1 + 0.4 + (i / n) * 5.2, q = 5 + i * 0.75; return [hl[0] - 3 + Math.cos(a) * q, hl[1] + 2 + Math.sin(a) * q, hl[2] + 3 + i * 0.12]; })]); }
      else links(f === 2 ? [hl, add(hl, [0, 4, 0.6]), add(hl, [0, 8, 0])] : [hl, add(hl, [-0.6, 5, 1.6]), add(hl, [-0.6, 10, 1])]);
    }
    if (p === 'call') { const c = add(hl, [0, 0.6, -5.4]); b.line([hl, add(hl, [0, 0.4, -3])], 1.2, HAIR, Part.ItemL); m.ell(Part.ItemL, c, 2.7, 2.8, 3.2, (_x, y, z) => (z > c[2] + 1.2 || y < c[1] - 1.2 ? HAIR : FACE)); for (const x of [-1, 1]) m.feature([c[0] + x, c[1] + 2.7, c[2] + 0.3], [0, 1, 0], VOID); m.feature([c[0], c[1] + 2.7, c[2] - 1.5], [0, 1, 0], VOID); m.ell(Part.ItemL, add(c, [0, 0, -3.4]), 1.4, 1.4, 0.8, S.BLOOD); b.line([add(c, [0, 0, -3.6]), add(c, [0.2, 0, -7.4])], 0.55, S.BLOOD, Part.ItemL); }
    if (p === 'hang') { const z0 = Math.max(1.4, hl[2] - 11), n = Math.round((58 - z0) / 1.5); b.line(Array.from({ length: n + 1 }, (_, i): V3 => { const z = 58 - (i / n) * (58 - z0), k = Math.max(0, hl[2] - z); return [hl[0] + k * 0.12 + (i % 2 ? 0.25 : -0.25), hl[1] + Math.sin(k * 0.3) * 0.8, z]; }), 0.95, (i) => (i % 2 ? S.CORD : S.HIDE), Part.ItemL); }
    if (['sweep', 'trail', 'chop', 'attack', 'slam', 'guard', 'kneel'].includes(p) || (p === 'leap' && f > 0)) { const q = add(g.handR, mul(norm(g.dir), 4.4)); m.ell(Part.ArmL, q, 1.9, 1.9, 1.9, BOOT); }
  },
};
