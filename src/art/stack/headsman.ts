// 首切り役人（処刑場の丘の主。設計書 §51）を積み重ねで作る。骨組みは祭壇の主（lord.ts）に倣う。背丈 44（角の先まで）。
//   最後に自分の首を刎ねられた役人が、首の代わりに山羊の頭蓋を、切り口の上へ少し傾けて載せている。角は後ろへ巻いて下がる。
//   上は裸で、盛り上がった肩と胸と腕の筋の、死んだ肌の灰色に乾いた血の筋。腰から膝の上へ厚い革の前掛け、太い腕に革の手甲。
//   脚は暗い毛に覆われて山羊のように逆に曲がり（膝が前、かかとが高く後ろ）、細く長い足の先の割れた蹄で立つ。
//   処刑人の大剣は切っ先がなく（突かずに刎ねるだけの剣）、幅広の刃の先が四角い。
//   明るいのは頭蓋の白と、眼窩の奥の青白い小さな光、刃の縁だけ。
// 姿：歩き 4・薙ぐ 3（右肩の後ろへ引き絞る → 首の高さを横に薙ぐ＋軌跡 → 左へ振り抜く）・振り下ろす 3（頭上へ振り上げる → 振り下ろす途中 → 地に打ち込む）・
//   構え（大剣を斜めに立てる）・よろめき 2・跪く 1（首切り台の前で、自分の番を待つ）・倒れ。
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

interface Rig { dy: number; lean: number; stride: [number, number]; lift: [number, number]; handR: V3; handL: V3; blade: V3; kneel?: boolean }

function rigOf(pose: HmPose, f: number): Rig {
  const r: Rig = { dy: 0, lean: 0, stride: [0, 0], lift: [0, 0], handR: [-9.6, 2.2, 17], handL: [-6.2, 3.2, 17.6], blade: [-0.2, 0.5, -0.84] };
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 3, -s * 3]; r.lift = [f === 3 ? 1.6 : 0, f === 1 ? 1.6 : 0]; r.dy = f % 2 ? -0.8 : 0;
      r.handR = add(r.handR, [0, -s * 0.6, 0]); r.handL = add(r.handL, [0, -s * 0.6, 0]);
      break;
    }
    case 'sweep':
      // 0：右肩の後ろへ引き絞る（予兆）。1：首の高さを横に薙ぐ。2：左へ振り抜いた姿（隙）。
      if (f === 0) { r.dy = 1.2; r.lean = -0.04; r.stride = [2.6, -3]; r.handR = [-10.5, -3.6, 27]; r.handL = [-8, -2.4, 26.4]; r.blade = [-0.55, -0.82, 0.1]; }
      if (f === 1) { r.dy = 1.6; r.lean = 0.08; r.stride = [3.2, -3]; r.handR = [-1.2, 8.4, 26]; r.handL = [0.8, 7.8, 26.4]; r.blade = [0.98, 0.18, 0]; }
      if (f === 2) { r.dy = 1.8; r.lean = 0.1; r.stride = [3.2, -3]; r.handR = [8.6, 4.6, 24]; r.handL = [7.4, 6, 24.2]; r.blade = [0.62, -0.74, -0.2]; }
      break;
    case 'chop':
      // 0：頭上へ振り上げる（予兆）。1：振り下ろす途中。2：地に打ち込んだ姿（隙）。
      if (f === 0) { r.dy = -0.6; r.lean = -0.1; r.stride = [1.4, -2]; r.handR = [-1.4, -1, 38]; r.handL = [0.6, -0.6, 37.6]; r.blade = [0, -0.6, 0.8]; }
      if (f === 1) { r.dy = 1.2; r.lean = 0.1; r.stride = [3, -3]; r.handR = [-0.8, 8.2, 26]; r.handL = [1, 8, 26.4]; r.blade = [0, 0.96, 0.28]; }
      if (f === 2) { r.dy = 3; r.lean = 0.2; r.stride = [3.8, -3.4]; r.handR = [-0.8, 8.6, 14]; r.handL = [1, 8.4, 14.4]; r.blade = [0, 0.5, -0.86]; }
      break;
    case 'guard': r.dy = 1; r.stride = [1.8, -1.8]; r.handR = [-1.4, 5.6, 22]; r.handL = [0.4, 5.4, 22.4]; r.blade = [0.3, 0.2, 0.93]; break;
    case 'stagger': r.dy = 1 + f; r.lean = -0.14 - f * 0.06; r.stride = [-1.5, 1.5]; r.handR = [-13, 0.4, 22]; r.handL = [12, 0.6, 22]; r.blade = [-0.55, 0.25, -0.8]; break;
    // 跪く：両膝を地につけ、大剣は切っ先（四角い先）を地に突き、柄頭に両手を重ねる。背を少し丸めて首の切り口を台へ差し出す。
    case 'kneel': r.kneel = true; r.dy = 7; r.lean = 0.18; r.handR = [-0.6, 7.2, 17]; r.handL = [0.8, 7, 17.4]; r.blade = [0, 0.12, -1]; break;
    default: break;
  }
  return r;
}

/** 薙ぐ 1 フレーム目の軌跡：体の前を、首の高さで大きく横に薙ぐ。 */
export function hmTrail(pose: HmPose, f: number): { p: V3; w: number }[] | null {
  if (pose !== 'sweep' || f !== 1) return null;
  const c: V3 = [0, 1.5, 26], out: { p: V3; w: number }[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, a = -0.35 + t * 3.85, th = 0.8 + 3.2 * Math.sin(t * Math.PI), rr = 20.5 - th / 2;
    out.push({ p: add(c, [-Math.cos(a) * rr, Math.sin(a) * rr * 0.85, -t * 1.5]), w: th });
  }
  return out;
}

const cache = new Map<string, Model>();
export function headsman(pose: HmPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    // 倒れ：大剣を下げた歩きの姿を仰向けに寝かせる（頭蓋は切り口から外れて脇へ転がる）。
    m = pose === 'down' ? laid(build({ ...rigOf('walk', 1), blade: [0, 0.1, -1], handR: [-9.5, 1.2, 16] }, r, true), 16) : build(rigOf(pose, f), r, false);
    cache.set(key, m);
  }
  return m;
}

function build(g: Rig, r: number, fallen: boolean): Model {
  // 箱は大剣の先まで入る大きさ（振り上げた先が高さ 53、振り下ろす途中の先が前へ 26、よろめいて垂らした先が横へ 23）。地に打ち込んだ先は地面の下で切れる。
  const m = new Model(r, MATS, 28, 56);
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
  // 腕：太い裸の腕に、肘から先は革の手甲。
  for (const [i, sd] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.ArmR : Part.ArmL;
    const sh = T([sd * 8.8, 0, sho]), hand = i === 0 ? g.handR : g.handL;
    const elbow = add(lerp3(sh, hand, 0.5), [sd * 0.9, -0.8, 0]);
    m.ell(part, sh, 3.4, 3.0, 3.0, SKIN); // 盛り上がった肩
    m.cap(part, sh, elbow, 2.3, i === 0 ? SKIN : SKIN_D);
    m.ell(part, lerp3(sh, elbow, 0.55), 2.8, 2.8, 2.6, i === 0 ? SKIN : SKIN_D); // 力こぶ
    m.cap(part, elbow, hand, 2.0, APRON_D);
    m.box(part, hand[0] - 1.5, hand[1] - 1.5, hand[2] - 1.5, hand[0] + 1.5, hand[1] + 1.5, hand[2] + 1.5, SKIN_D);
  }
  // 処刑人の大剣：幅広の刃（幅 3.6）、先は四角く断つ（切っ先がない）、まっすぐな鍔、長い握り。刃の面は柄と水平に寝かせる。
  const bd = norm(g.blade), hd = g.handR;
  let wd = cross(bd, [0, 0, 1]);
  if (Math.hypot(...wd) < 0.3) wd = [1, 0, 0];
  wd = norm(wd);
  const nd = norm(cross(bd, wd));
  m.cap(Part.ItemR, add(hd, scale(bd, -4.4)), add(hd, scale(bd, 0.4)), 0.7, GRIP);
  m.ell(Part.ItemR, add(hd, scale(bd, -5.0)), 0.9, 0.9, 0.9, IRON);
  m.cap(Part.ItemR, add(hd, add(scale(bd, 1.2), scale(wd, -3.0))), add(hd, add(scale(bd, 1.2), scale(wd, 3.0))), 0.7, IRON); // 鍔
  const b0 = add(hd, scale(bd, 1.8));
  m.fill(Part.ItemR, add(b0, [-21, -21, -21]), add(b0, [21, 21, 21]), (x, y, z) => {
    const d = sub([x, y, z], b0), u = dot(d, bd), w = dot(d, wd), a = dot(d, nd);
    if (u < 0 || u > 17 || Math.abs(a) > 0.62) return 0;
    if (Math.abs(w) > 1.8) return 0;
    if (u > 16.2) return BLADE_D; // 四角く断った先
    if (Math.abs(w) < 0.5 && u < 11) return BLADE_D; // 血溝
    if (w > 0.8 && hsh(u, 3, 0, 79) < 0.12) return 0; // 刃こぼれ
    return w < -0.6 ? BLADE : BLADE_D;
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
