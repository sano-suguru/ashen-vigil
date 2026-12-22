// 首切り役人（処刑場の丘の主。設計書 §51）を積み重ねで作る。骨組みは祭壇の主（lord.ts）に倣う。背丈 44（角の先まで）。
//   最後に自分の首を刎ねられた役人が、首の代わりに山羊の頭蓋を、切り口の上へ少し傾けて載せている。角は後ろへ巻いて下がる。
//   上は裸で、盛り上がった肩と胸と腕の筋の、死んだ肌の灰色に乾いた血の筋。腰から膝の上へ厚い革の前掛け、太い腕に革の手甲。
//   脚は暗い毛に覆われて山羊のように逆に曲がり（膝が前、かかとが高く後ろ）、細く長い足の先の割れた蹄で立つ。
//   得物は処刑人の大斧：背丈ほどの長い柄の先に、三日月の大きな刃と、背の鉤。両手で振る。刃の縁に乾いた血。
//   明るいのは頭蓋の白と、眼窩の奥の青白い小さな光、刃の縁だけ。
// 姿：歩き 4（大斧を右肩に担ぐ）・薙ぐ 3（右肩の後ろへ引き絞る → 首の高さを横に薙ぐ＋軌跡 → 左へ振り抜く）・
//   振り下ろす 3（頭上へ振り上げる → 振り下ろす途中＋軌跡 → 地に打ち込む）・構え（大斧を斜めに立てる）・よろめき 2・
//   跪く 1（首切り台の前で、柄を地に立てて自分の番を待つ）・倒れ。
import { Model, Part, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';
import { laid } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const SKIN = 1, SKIN_D = 2, BLOOD = 3, APRON = 4, APRON_D = 5, CLOTH = 6, HOOF = 7, SKULL = 8, SKULL_D = 9, HORN = 10, SOCKET = 11, GLOW = 12, BLADE = 13, BLADE_D = 14, GRIP = 15, STUMP = 16, IRON = 17, FUR = 18;
const MATS: Mat[] = [];
MATS[SKIN] = { r: rp(0x6f6a60, 0.22, 0.34) }; // 死んだ肌の灰色
MATS[SKIN_D] = { r: rp(0x58534b, 0.18, 0.32) };
MATS[BLOOD] = { r: rp(0x4a1c17, 0.12, 0.3) }; // 乾いた血の筋
MATS[APRON] = { r: rp(0x4a3424, 0.2, 0.32) }; // 厚い革の前掛け
MATS[APRON_D] = { r: rp(0x352418, 0.14, 0.3) };
MATS[CLOTH] = { r: rp(0x2a2622, 0.14, 0.3) }; // 腰の布
MATS[HOOF] = { r: rp(0x1c1714, 0.16, 0.3) }; // 割れた蹄
MATS[FUR] = { r: rp(0x3a3129, 0.2, 0.3) }; // 膝から下の暗い毛
MATS[SKULL] = { r: R(0xe6ddc6, 0xd2c8ae, 0xa89c82, 0x7a6f5a) }; // 山羊の頭蓋
MATS[SKULL_D] = { r: R(0xb8ad94, 0xa0957c, 0x7a6f5a, 0x544b3c) };
MATS[HORN] = { r: rp(0x5c5043, 0.28, 0.3) };
MATS[SOCKET] = { r: R(0x0e0a08, 0x0e0a08, 0x0e0a08, 0x0e0a08), flat: 0x0e0a08 };
MATS[GLOW] = { r: R(0xb8d4e0, 0xb8d4e0, 0xb8d4e0, 0xb8d4e0), flat: 0xb8d4e0, glow: true };
MATS[BLADE] = { r: R(0xa8a49a, 0xa8a49a, 0x6c6962, 0x46443f) };
MATS[BLADE_D] = { r: R(0x6c6962, 0x6c6962, 0x46443f, 0x302e2a) };
MATS[GRIP] = { r: R(0x3e2e22, 0x2e2219, 0x201810, 0x140f0a) };
MATS[STUMP] = { r: rp(0x3a1713, 0.1, 0.3) }; // 首の切り口
MATS[IRON] = { r: rp(0x3a3a3e, 0.24, 0.34) };

export type HmPose = 'walk' | 'sweep' | 'chop' | 'guard' | 'stagger' | 'kneel' | 'down';
export const HM_POSES: [HmPose, number][] = [['walk', 4], ['sweep', 3], ['chop', 3], ['guard', 1], ['stagger', 2], ['kneel', 1], ['down', 1]];

/**
 * 骨組み。axe は手から刃の方への柄の向き、edge は刃の向く側（柄に直交させて使う。振る向きへ刃を向ける）。
 * 手は柄の上の手（handR）を基準に、もう一方の手を柄の下側に添える（oneHand なら handL を使う）。slide は柄を握る所をずらす（+ で刃が手から遠い）。
 */
interface Rig { dy: number; lean: number; stride: [number, number]; lift: [number, number]; handR: V3; handL: V3; axe: V3; edge: V3; slide?: number; oneHand?: boolean; kneel?: boolean }

function rigOf(pose: HmPose, f: number): Rig {
  // 歩き：大斧を右肩に担ぐ（柄は肩越しに後ろ上へ、刃は背の上）。
  const r: Rig = { dy: 0, lean: 0, stride: [0, 0], lift: [0, 0], handR: [-6.5, 5, 23], handL: [0, 0, 0], axe: [-0.15, -0.7, 0.7], edge: [-1, 0, 0.3] };
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 3, -s * 3]; r.lift = [f === 3 ? 1.6 : 0, f === 1 ? 1.6 : 0]; r.dy = f % 2 ? -0.8 : 0;
      r.handR = add(r.handR, [0, -s * 0.5, f % 2 ? -0.6 : 0]);
      break;
    }
    case 'sweep':
      // 0：右肩の後ろへ引き絞る（予兆）。1：首の高さを横に薙ぐ。2：左へ振り抜いた姿（隙）。刃は振る向き（上から見て右回り）へ向ける。
      if (f === 0) { r.dy = 1.2; r.lean = -0.04; r.stride = [2.6, -3]; r.handR = [-9, -2, 27]; r.axe = [-0.6, -0.8, 0.12]; }
      if (f === 1) { r.dy = 1.6; r.lean = 0.08; r.stride = [3.2, -3]; r.handR = [-2, 7, 26]; r.axe = [0.55, 0.83, 0.04]; }
      if (f === 2) { r.dy = 1.8; r.lean = 0.1; r.stride = [3.2, -3]; r.handR = [7, 4, 23]; r.axe = [0.75, -0.6, -0.25]; }
      r.edge = [r.axe[1], -r.axe[0], 0];
      break;
    case 'chop':
      // 0：頭上へ振り上げる（予兆。刃は背の後ろ）。1：振り下ろす途中。2：地に打ち込んだ姿（隙）。刃は振り下ろす向きへ。
      if (f === 0) { r.dy = -0.6; r.lean = -0.1; r.stride = [1.4, -2]; r.handR = [-1.4, 0, 36]; r.axe = [0, -0.55, 0.83]; }
      if (f === 1) { r.dy = 1.2; r.lean = 0.1; r.stride = [3, -3]; r.handR = [-0.8, 8, 26]; r.axe = [0, 0.85, 0.53]; }
      if (f === 2) { r.dy = 3; r.lean = 0.2; r.stride = [3.8, -3.4]; r.handR = [-0.8, 9, 13]; r.axe = [0, 0.82, -0.57]; }
      r.edge = [0, r.axe[2], -r.axe[1]];
      break;
    case 'guard': r.dy = 1; r.stride = [1.8, -1.8]; r.handR = [-3, 6, 21]; r.axe = [0.35, 0.15, 0.92]; r.edge = [0, 1, 0]; break;
    // よろめき：片手に大斧を垂らし、もう一方の腕を振り上げて踏みとどまる。
    case 'stagger': r.dy = 1 + f; r.lean = -0.14 - f * 0.06; r.stride = [-1.5, 1.5]; r.handR = [-13, 0.4, 22]; r.handL = [12, 0.6, 22]; r.oneHand = true; r.axe = [-0.5, 0.4, -0.77]; r.edge = [0, 1, 0]; break;
    // 跪く：両膝を地につけ、大斧の柄を前の地に立てて両手で握る（刃は顔の横に上がる）。背を少し丸めて首の切り口を台へ差し出す。
    case 'kneel': r.kneel = true; r.dy = 7; r.lean = 0.18; r.handR = [-0.6, 8, 17]; r.axe = [0, 0.04, 1]; r.edge = [-1, 0, 0]; r.slide = -9; break;
    default: break;
  }
  return r;
}

/** 軌跡の一点（p）と、そこでの太さ（w）。 */
export type HmTrail = { p: V3; w: number }[];

/**
 * 振った刃の軌跡（薙ぐ 1・振り下ろす 1 のフレーム）。三つ重ねて描く：smear は刃の通った跡の暗い血煙（太い）、
 * streak はその外寄りの赤い筋、edge は刃の縁の白い筋（細く、いちばん外）。どれも振り抜く先ほど太く、振り始めは細い。
 * 薙ぐ：体の前を、首の高さで大きく横に（右の後ろから前を通って左へ）。振り下ろす：頭上から前の地面へ縦に。
 */
export type HmTrailPart = 'smear' | 'streak' | 'edge';
const TRAIL_SHAPE: Record<HmTrailPart, { r: number; w0: number; w: number }> = {
  smear: { r: 28.5, w0: 1.2, w: 9 },
  streak: { r: 30, w0: 0.8, w: 4.2 },
  edge: { r: 31.5, w0: 0.5, w: 1.5 },
};
export function hmTrail(pose: HmPose, f: number, part: HmTrailPart): HmTrail | null {
  const out: HmTrail = [], n = 32, sh = TRAIL_SHAPE[part];
  const at = (t: number) => {
    const swell = Math.sin(Math.min(1, t * 1.25) * (Math.PI / 2)) * (1 - Math.max(0, t - 0.85) * 3);
    const th = sh.w0 + sh.w * swell;
    return { th, rr: sh.r - th / 2 };
  };
  if (pose === 'sweep' && f === 1) {
    const c: V3 = [0, 1.5, 27];
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = -0.35 + t * 3.85, { th, rr } = at(t);
      out.push({ p: add(c, [-Math.cos(a) * rr, Math.sin(a) * rr * 0.85, -t * 2]), w: th });
    }
    return out;
  }
  if (pose === 'chop' && f === 1) {
    const c: V3 = [-0.8, 3, 26];
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = 2.2 - t * 2.75, { th, rr } = at(t);
      out.push({ p: add(c, [0, Math.cos(a) * rr, Math.sin(a) * rr]), w: th });
    }
    return out;
  }
  return null;
}

const cache = new Map<string, Model>();
export function headsman(pose: HmPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    // 倒れ：大斧を体の脇に下げた姿を仰向けに寝かせる（頭蓋は切り口から外れて脇へ転がる）。
    m = pose === 'down' ? laid(build({ ...rigOf('walk', 1), axe: [-0.25, 0.1, -0.96], edge: [0, 1, 0], handR: [-9.5, 1.2, 24] }, r, true), 16) : build(rigOf(pose, f), r, false);
    cache.set(key, m);
  }
  return m;
}

function build(g: Rig, r: number, fallen: boolean): Model {
  // 箱は大斧の先まで入る大きさ（振り上げた先が高さ 64、振り下ろす途中の先が前へ 36、引き絞った刃が横へ 32）。地に打ち込んだ刃は地面の下で切れる。
  const m = new Model(r, MATS, 38, 66);
  const dy = -g.dy; // + で上がる
  const hip = 16 + dy, waist = hip + 4, ys = 31 + dy, sho = ys - 3;
  const pivot: V3 = [0, 0, hip];
  const T = (p: V3): V3 => rot(p, pivot, g.lean);
  const Ti = (x: number, y: number, z: number): V3 => rot([x, y, z], pivot, -g.lean);

  // 脚：山羊のように逆に曲がる。毛に覆われた太い腿が前の膝へ下り、そこから後ろの高いかかとへ、かかとから細く長い足で蹄へ。
  //  跪く時は膝を前の地につけ、すねを後ろへ寝かせて、蹄の先を後ろに立てる。
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL, x = side * 2.9;
    const top: V3 = [side * 2.7, 0, hip];
    const st = g.stride[i], lf = g.lift[i];
    const knee: V3 = g.kneel ? [x, 3.8, 1.8] : [x, st * 0.4 + 2.4, 11.4 + lf * 0.5];
    const hock: V3 = g.kneel ? [x, -3.6, 2.2] : [x, st - 3.8, 7.4 + lf];
    const hoof: V3 = g.kneel ? [x, -7.4, 3.6] : [x, st + 0.2, 1.0 + lf];
    m.cap(part, top, knee, 2.8, FUR); // 太い腿
    m.ell(part, lerp3(top, knee, 0.4), 3.2, 3.2, 2.6, FUR);
    m.cap(part, knee, hock, 1.7, FUR);
    m.ell(part, add(lerp3(knee, hock, 0.25), [0, -0.4, 0]), 2.1, 2.2, 1.6, FUR); // 毛の房
    m.cap(part, hock, hoof, 0.95, SKIN_D); // 細く長い、毛の薄い足
    for (const t of [-1, 1]) {
      const h = add(hoof, [t * 0.75, 0, 0]);
      if (g.kneel) m.box(part, h[0] - 0.6, h[1] - 1.6, h[2] - 0.6, h[0] + 0.6, h[1] + 0.2, h[2] + 0.8, HOOF);
      else m.box(part, h[0] - 0.6, h[1] - 0.6, h[2] - 1.0, h[0] + 0.6, h[1] + 1.8, h[2] + 0.4, HOOF);
    }
  }
  // 革の前掛け：胸の下から膝の上へ、前に一枚垂れる（縁は擦れて暗い、乾いた血の染みがある）。歩くと揺れる。
  m.fill(Part.Extra, [-7, 1, hip - 12], [7, 9, ys - 2], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > ys - 3 || lz < hip - (g.kneel ? 5 : 6.5)) return 0; // 膝の上まで（逆に曲がる脚が見えるように）
    const below = Math.max(0, hip - lz);
    const hw = lz > waist ? 5 : 5.8;
    const front = (lz > waist ? 3.2 : 3.6 + below * 0.12) + (g.kneel ? below * 0.6 : Math.max(0, g.stride[0], g.stride[1]) * below * 0.1);
    const sway = (g.stride[0] - g.stride[1]) * 0.04 * below;
    if (Math.abs(lx - sway) > hw || ly < front - 0.2 || ly > front + 0.9) return 0;
    if (Math.abs(Math.abs(lx - sway) - hw) < 0.7 || lz < hip - 5.8) return APRON_D;
    if (hsh(lx, 0, lz, 91) < 0.12 && lz < waist) return BLOOD;
    return APRON;
  });
  // 腰の帯：前掛けを締める革の帯と鉄の留め金。
  m.fill(Part.Body, [-8, -6, hip - 1], [8, 6, waist + 1], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > waist + 0.4 || lz < hip - 0.6) return 0;
    if ((lx / 5.6) ** 2 + (ly / 3.4) ** 2 > 1) return 0;
    return Math.abs(lz - (hip + 2)) < 0.7 ? APRON_D : CLOTH;
  });
  m.box(Part.Body, -0.9, 3.0, hip + 1.4, 0.9, 3.7, hip + 2.6, IRON);
  // 胴：裸の厚い胸から腰へ。死んだ肌の灰色に、胸の筋の陰と、肩から垂れた乾いた血の筋。
  m.fill(Part.Body, [-10, -6, waist - 1], [10, 7, ys + 1], (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > ys + 0.5 || lz < waist - 0.5) return 0;
    const k = ys - lz;
    // 肩から胸は厚く広く、腰へ細る。胸の筋は前へ張り出す。
    const hw = k <= 4.5 ? 8.2 : k <= 7.5 ? 7 : 5.8, pec = k > 0.8 && k < 5.5 ? 0.8 * Math.max(0, 1 - ((Math.abs(lx) - 3.2) / 3) ** 2) : 0;
    const hd = (k <= 4.5 ? 3.9 : k <= 7.5 ? 3.4 : 3.0) + (ly > 0 ? pec : 0);
    if ((lx / hw) ** 4 + (ly / hd) ** 4 > 1) return 0;
    if (ly > 2.2 && Math.abs(lx) < 0.5 && k > 1 && k < 6) return SKIN_D; // 胸の筋の間の陰
    if (ly > 2.2 && Math.abs(lx) > 1.5 && Math.abs(lx) < 6 && Math.abs(k - 5.3) < 0.45) return SKIN_D; // 胸の下の縁
    if (ly > 2.2 && k > 6.5 && (Math.abs(lx) < 0.4 || (Math.abs(lx) < 2.6 && Math.abs(((k - 6.5) % 2.2) - 1.1) < 0.35))) return SKIN_D; // 腹の筋の割れ目
    if (ly > 2 && k > 0 && k < 8 && Math.abs(lx - 2.2 - Math.sin(lz) * 0.4) < 0.45) return BLOOD; // 切り口から垂れた血の筋
    return k > 7.5 ? SKIN_D : SKIN;
  });
  // 首の付け根から肩へ盛り上がる筋（首がないので、切り口が筋の間に沈んで見える）。
  for (const sd of [-1, 1]) m.cap(Part.Body, T([sd * 1.6, -0.4, ys + 0.6]), T([sd * 6.6, -0.6, ys - 1.2]), 1.9, SKIN);
  // 首の切り口：肩の間の短い首の、平らに断たれた暗い赤の面。
  const nc = T([0, 0.4, ys + 1.2]);
  m.cap(Part.Head, T([0, 0.2, ys - 0.4]), nc, 2.1, SKIN_D);
  m.ell(Part.Head, add(nc, [0, 0, 0.4]), 2.1, 2.1, 0.5, STUMP);
  // 山羊の頭蓋：切り口の上に、少し右へ傾けて載せる（倒れた姿では、外れて脇へ転がる）。長い鼻面が前へ、角は後ろへ巻いて下がる。
  const hc: V3 = fallen ? [6.5, 3.5, ys - 6] : add(nc, [0.5, 1.0, 3.0]);
  const tilt = fallen ? 1.2 : 0.18;
  const sk = (p: V3): V3 => add(hc, [p[0] * Math.cos(tilt) - p[2] * Math.sin(tilt), p[1], p[0] * Math.sin(tilt) + p[2] * Math.cos(tilt)]);
  m.ell(Part.Head, sk([0, -0.4, 0.4]), 2.6, 2.8, 2.4, SKULL); // 脳頭蓋
  m.cap(Part.Head, sk([0, 1.2, 0.2]), sk([0, 5.2, -1.4]), 1.5, SKULL); // 鼻面
  m.cap(Part.Head, sk([0, 4.6, -1.2]), sk([0, 5.6, -2.0]), 1.1, SKULL_D); // 鼻先
  m.cap(Part.Head, sk([0, 3.0, 0.6]), sk([0, 4.8, -0.3]), 0.6, SKULL_D); // 鼻筋
  for (const sd of [-1, 1]) {
    // 眼窩は横へ向く（山羊の目）。奥に青白い小さな光。
    m.ell(Part.Head, sk([sd * 2.0, 1.0, 0.6]), 0.8, 0.9, 0.8, SOCKET);
    m.feature(sk([sd * 2.45, 1.0, 0.6]), [sd, 0.3, 0], GLOW);
    // 角：額から後ろへ巻き、耳の横へ下がる（悪魔に見える。設計書 §51）。
    const pts: V3[] = [[sd * 1.4, 0.2, 2.2], [sd * 2.4, -1.2, 3.6], [sd * 3.6, -3.2, 3.8], [sd * 4.4, -4.6, 2.4], [sd * 4.4, -4.2, 0.4], [sd * 3.8, -2.8, -0.8]];
    for (let i = 0; i + 1 < pts.length; i++) m.cap(Part.Head, sk(pts[i]), sk(pts[i + 1]), 1.0 - i * 0.12, HORN);
  }
  // 大斧の向き：ad は手から刃の方への柄、ed は刃の向く側（柄に直交）、nd は刃の面の厚みの向き。
  const ad = norm(g.axe), hd = g.handR, sl = g.slide ?? 0;
  let ed = sub(g.edge, scale(ad, dot(g.edge, ad)));
  if (Math.hypot(...ed) < 0.2) ed = norm(cross(ad, [0, 0, 1]));
  ed = norm(ed);
  const nd = norm(cross(ad, ed));
  const at = (u: number, e = 0): V3 => add(hd, add(scale(ad, u + sl), scale(ed, e)));
  // もう一方の手は、柄の下側に添える（両手で振る）。
  const handL = g.oneHand ? g.handL : add(hd, scale(ad, -5.5));
  // 腕：太い裸の腕に、肘から先は革の手甲。
  for (const [i, sd] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.ArmR : Part.ArmL;
    const sh = T([sd * 8.8, 0, sho]), hand = i === 0 ? hd : handL;
    const elbow = add(lerp3(sh, hand, 0.5), [sd * 0.9, -0.8, 0]);
    m.ell(part, sh, 3.4, 3.0, 3.0, SKIN); // 盛り上がった肩
    m.cap(part, sh, elbow, 2.3, i === 0 ? SKIN : SKIN_D);
    m.ell(part, lerp3(sh, elbow, 0.55), 2.8, 2.8, 2.6, i === 0 ? SKIN : SKIN_D); // 力こぶ
    m.cap(part, elbow, hand, 2.0, APRON_D);
    m.box(part, hand[0] - 1.5, hand[1] - 1.5, hand[2] - 1.5, hand[0] + 1.5, hand[1] + 1.5, hand[2] + 1.5, SKIN_D);
  }
  // 処刑人の大斧：柄の尻（u -8、鉄の石突き）から先の鉄の突起（u 33）まで。刃は u 15〜29.5 に、刃の向く側へ三日月に張り出す
  //   （真ん中で 11.5、上下の角は柄に沿って尖る。柄に付く首は細い）。背には鉤。刃の縁は明るく、乾いた血がこびりつく。
  m.cap(Part.ItemR, at(-8), at(31), 0.8, GRIP);
  m.ell(Part.ItemR, at(-8), 1.1, 1.1, 1.1, IRON); // 石突き
  for (const u of [-2.5, 15, 28.5]) m.cap(Part.ItemR, at(u - 0.5), at(u + 0.5), 1.05, IRON); // 鉄の帯
  m.cap(Part.ItemR, at(31), at(33.5), 0.7, IRON); // 先の突起
  const ac = at(22.5);
  const eOut = (u: number) => (u < 15 || u > 29.5 ? -1 : 3 + 8.5 * Math.pow(Math.sin((Math.PI * (u - 15)) / 14.5), 0.6));
  m.fill(Part.ItemR, add(ac, [-15, -15, -15]), add(ac, [15, 15, 15]), (x, y, z) => {
    const d = sub([x, y, z], at(0)), u = dot(d, ad), e = dot(d, ed), n = Math.abs(dot(d, nd));
    // 背の鉤：柄の反対側へ、先細りに尖る。
    if (e < -0.9) {
      const k = (-e - 0.9) / 4.5;
      return k < 1 && Math.abs(u - 22.8) < 1.7 * (1 - k) && n < 0.6 ? IRON : 0;
    }
    const out = eOut(u);
    if (out < 0 || e > out) return 0;
    const neck = u >= 19 && u <= 26.5; // 柄に付く首（刃の内の縁は、首の上下でえぐれる）
    if (e < 4.2 && !neck) return 0;
    const rim = out - e; // 刃の縁からの深さ
    if (n > (rim < 1.6 ? 0.42 : 0.78)) return 0; // 縁へ向けて薄く
    if (rim < 0.5 && hsh(u, 9, 0, 61) < 0.06) return 0; // 刃こぼれ
    if (e < 1.6) return IRON; // 柄を通す目
    if (rim < 3.2 && hsh(u, e, 0, 83) < 0.3) return BLOOD; // 縁にこびりついた血
    return rim < 1.4 ? BLADE : BLADE_D;
  });
  return m;
}

function rot(p: V3, c: V3, a: number): V3 {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
