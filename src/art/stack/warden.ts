// 守りを率いた者（主の系統の四つ目。設計書 §51）を積み重ねで作る。夜の群れに立て籠もった町で、門を守り続けて破られた守備の長の骸。
//   死に方の歪み：破られた門の扉を、閂が食い込んで一本になった左腕で前に掲げ、死んでもなお門を閉ざしている。
//   扉は板を縦に並べて鉄の帯で留め、左の縁に蝶番、表に鉄の輪の取っ手。上の縁は割れている。表には正面から受けた矢と折れた槍が刺さったまま。
//   体は骸骨兵より大きな骨に、錆びた胸甲・肩当て・喉当て・鎖の腰垂れ・脛当て。面頬の細い隙間の奥に赤い目。兜の頂に千切れた赤い飾り毛。
//   右手に長柄斧（門の衛兵の長の得物）。号令は、斧を地に突き立てて、右手で胸の角笛を口へ当てて吹く。
// 姿：歩き 4・攻撃 3（扉を脇へ開いて振りかぶる・振り下ろす・振り抜く）・構え 1（扉を構えて立ち尽くす）・角笛 2（口へ当てる・吹く）・
//   よろめき 2・倒れ 1（崩れた骨の上に、扉が伏せて落ちる）。
import { Model, Part, ramp, hsh, pitch, add, lerp3, type Mat, type V3 } from './kit';

const BONE = 1, GAP = 2, IRON = 3, RUST = 4, MAIL = 5, EYE = 6, WOOD = 7, WOOD_D = 8, BAND = 9, SHAFT = 10, BLADE = 11, FEATHER = 12, PLUME = 13, HORN = 14, LEATHER = 15;
const MATS: Mat[] = [];
MATS[BONE] = { r: ramp(0x9e957c, 0.3, 0.38) };
MATS[GAP] = { r: ramp(0x1a1614), flat: 0x1a1614 };
MATS[IRON] = { r: ramp(0x4e4c4c, 0.26, 0.34) };
MATS[RUST] = { r: ramp(0x76503a, 0.18, 0.3) };
MATS[MAIL] = { r: ramp(0x45423e, 0.22, 0.32) };
MATS[EYE] = { r: ramp(0xd8482a), flat: 0xd8482a, glow: true };
MATS[WOOD] = { r: ramp(0x6a4e32, 0.2, 0.32) };
MATS[WOOD_D] = { r: ramp(0x4c3824, 0.2, 0.32) };
MATS[BAND] = { r: ramp(0x3a3836, 0.22, 0.3) };
MATS[SHAFT] = { r: ramp(0x5a4128) };
MATS[BLADE] = { r: ramp(0x6c6e72, 0.3, 0.36) };
MATS[FEATHER] = { r: ramp(0xbcb4a0, 0.2, 0.3) };
MATS[PLUME] = { r: ramp(0x86302a, 0.22, 0.3) };
MATS[HORN] = { r: ramp(0xc4b28c, 0.25, 0.34) };
MATS[LEATHER] = { r: ramp(0x4e3824) };
const CLOAK = 16;
MATS[CLOAK] = { r: ramp(0x3a2422, 0.18, 0.3) }; // 褪せた暗い赤の外套（町の色）

export type WdPose = 'walk' | 'attack' | 'guard' | 'horn' | 'stagger' | 'down';
export const WD_POSES: [WdPose, number][] = [['walk', 4], ['attack', 3], ['guard', 1], ['horn', 2], ['stagger', 2], ['down', 1]];

/** 姿のリグ。右手は斧の握り（pole は握りから斧頭への向き）、左手は扉を掲げる閂の腕の先。horn は角笛を口へ当てている（斧は地に突き立てる）。 */
interface Rig {
  stride: [number, number];
  lift: [number, number];
  crouch: number;
  tilt: number;
  /** 頭を後ろへ反らす角度（角笛を吹く時）。 */
  headUp: number;
  handR: V3;
  pole: V3;
  handL: V3;
  horn: number;
}

function rigOf(pose: WdPose, f: number): Rig {
  const base: Rig = { stride: [0, 0], lift: [0, 0], crouch: 0, tilt: 0.16, headUp: 0, handR: [-6.4, 2, 14.5], pole: norm([0, 0.3, 1]), handL: [6, 2.2, 13.5], horn: 0 };
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      return { ...base, stride: [s * 2.6, -s * 2.6], lift: [f === 3 ? 1.3 : 0, f === 1 ? 1.3 : 0], handR: [-6.4, 2 - s, 14.5 + (f % 2) * 0.4], handL: [6, 2.2 + s * 0.8, 13.5] };
    }
    case 'guard': return { ...base, stride: [0.8, -0.8], tilt: 0.02, handR: [-6.6, 2.2, 16], pole: norm([0, 0.06, 1]), handL: [6, 2.6, 14] };
    case 'attack':
      if (f === 0) return { ...base, tilt: -0.1, stride: [1, -1.5], handR: [-4.2, -0.6, 27.5], pole: norm([0.1, -0.55, 0.83]), handL: [4.6, 3.2, 20] };
      if (f === 1) return { ...base, tilt: 0.26, crouch: 1.2, stride: [3.2, -2.2], handR: [-2.6, 8.6, 16.5], pole: norm([0.05, 0.86, -0.5]), handL: [3.6, 6.4, 16] };
      return { ...base, tilt: 0.32, crouch: 1.6, stride: [3.2, -2.4], handR: [-2.6, 8.2, 11], pole: norm([0.05, 0.45, -0.89]), handL: [3.6, 6, 13] };
    case 'horn':
      return f === 0
        ? { ...base, tilt: -0.04, headUp: 0.18, pole: norm([0, 0.06, 1]), handR: [-3.2, 5.2, 23], handL: [6, 2.6, 14], horn: 1 }
        : { ...base, tilt: -0.14, headUp: 0.5, pole: norm([0, 0.06, 1]), handR: [-2.6, 4.6, 26], handL: [6, 2.6, 14], horn: 2 };
    case 'stagger':
      return { ...base, tilt: -0.18 - f * 0.08, crouch: f, headUp: 0.2, stride: [0.8, -1.6], lift: [f ? 0 : 1, f ? 1 : 0], handR: [-8, 0.4, 18 - f * 2], pole: norm([-0.35, 0.25, 0.9]), handL: [7.6, 0.4, 17 - f * 2] };
    default: return base;
  }
}

const cache = new Map<string, Model>();
export function warden(pose: WdPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = pose === 'down' ? fallen(r) : build(rigOf(pose, f), r)));
  return m;
}

function build(g: Rig, r: number): Model {
  const m = new Model(r, MATS, 30, 58);
  const hip = 14 - g.crouch, top = hip + 11.5;
  const pelvis: V3 = [0, -0.2, hip];
  const T = (p: V3) => pitch(p, pelvis, g.tilt);
  const L = (x: number, y: number, z: number): V3 => pitch([x, y, z], pelvis, -g.tilt); // 世界の点を体の座標へ
  const rust = (x: number, y: number, z: number) => (hsh(x, y, z, 31) < 0.16 ? RUST : IRON);

  // 脚：太い腿の骨、膝当て、脛当て、鉄靴。
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const hx = side * 2.7;
    const hipJ: V3 = [hx, -0.2, hip - 0.6];
    const foot: V3 = [hx * 1.05, g.stride[i], 1.2 + g.lift[i]];
    const knee: V3 = add(lerp3(hipJ, foot, 0.5), [0, 0.9 + g.crouch * 1.1 + g.lift[i], 0]);
    m.cap(part, hipJ, knee, 1.25, BONE);
    m.cap(part, knee, foot, 1.35, rust);
    m.ell(part, knee, 1.6, 1.5, 1.3, IRON);
    m.box(part, foot[0] - 1.1, foot[1] - 0.8, foot[2] - 1.2, foot[0] + 1.1, foot[1] + 2.6, foot[2] + 0.2, IRON);
  }

  // 鎖の腰垂れ（裾は千切れて不揃い）。
  m.fill(Part.Body, [-6, -6, hip - 6], [6, 6, hip + 3], (x, y, z) => {
    const [lx, ly, lz] = L(x, y, z);
    if (lz < hip - 5 || lz > hip + 2) return 0;
    if ((lx / 4.3) ** 2 + ((ly + 0.1) / 3.1) ** 2 > 1) return 0;
    if (lz < hip - 2.5 && hsh(lx, 0, 0, 33) < (hip - 2.5 - lz) / 2.5) return 0;
    return MAIL;
  });
  // 胴：広い胸甲。左の胸は割れて、暗い隙間に肋がのぞく。
  m.fill(Part.Body, [-8, -7, hip], [8, 8, top + 2], (x, y, z) => {
    const [lx, ly, lz] = L(x, y, z);
    if (lz < hip + 1.5 || lz > top) return 0;
    const rx = 5.8 - Math.max(0, hip + 5 - lz) * 0.45, e = (lx / rx) ** 2 + ((ly - 0.2) / 3.6) ** 2; // 胸から肩へ大きく張る
    if (e > 1) return 0;
    const hole = ((lx - 2.2) / 1.6) ** 2 + ((lz - (hip + 7.5)) / 2.2) ** 2 < 1 && ly > 0.5;
    if (hole) return e < 0.7 ? GAP : Math.floor(lz) % 2 ? BONE : GAP;
    if (e < 0.75) return GAP;
    return rust(lx, ly, lz);
  });
  // 喉当てと、大きな肩当て。
  const shR = T([-6.6, 0, top - 0.4]), shL = T([6.6, 0, top - 0.4]);
  m.cap(Part.Body, T([0, 0, top - 0.2]), T([0, 0.2, top + 1.6]), 2.4, IRON);
  // 肩当ては大きく重ね、上へ反った鉄の突起を立てる（輪郭を肩で広げる）。
  for (const [sh, sd] of [[shR, -1], [shL, 1]] as const) {
    m.ell(Part.Body, sh, 3.4, 3.0, 2.2, rust);
    m.ell(Part.Body, add(sh, [sd * 0.6, 0, -1.6]), 3.0, 2.8, 1.4, IRON);
    m.cap(Part.Body, add(sh, [sd * 0.4, 0, 1.6]), add(sh, [sd * 2.2, -0.6, 5.2]), 0.75, IRON);
    m.cap(Part.Body, add(sh, [sd * 2.0, 0.8, 1.0]), add(sh, [sd * 4.0, 0.4, 3.6]), 0.6, IRON);
  }
  // 千切れた外套：両肩の後ろから地面まで垂れ、裾は広がって不揃い（足元の輪郭を広げる）。
  for (let i = 0; i < 7; i++) {
    const sx = -5 + i * (10 / 6), a = T([sx, -2.6, top - 0.6]);
    const end: V3 = [sx * 1.35, -5.2 - Math.abs(sx) * 0.15, 0.8 + hsh(i, 0, 0, 39) * 3.5];
    m.cap(Part.Extra, a, end, 0.95, hsh(i, 1, 0, 39) < 0.25 ? MAIL : CLOAK);
  }

  // 腕：右は骨と籠手、左は閂が前腕に食い込んで一本の棍になっている。
  const arm = (part: Part, sh: V3, hand: V3, side: number): V3 => {
    const elbow = add(lerp3(sh, hand, 0.5), [side * 0.9, -0.8, 0]);
    m.cap(part, sh, elbow, 1.05, BONE);
    m.cap(part, elbow, hand, 1.15, rust);
    m.ell(part, hand, 1.3, 1.3, 1.3, IRON);
    return elbow;
  };
  arm(Part.ArmR, shR, g.handR, -1);
  const elL = arm(Part.ArmL, shL, g.handL, 1);
  const barDir = norm([g.handL[0] - elL[0], g.handL[1] - elL[1], g.handL[2] - elL[2]]);
  m.cap(Part.ArmL, add(elL, scale(barDir, -2.5)), add(g.handL, scale(barDir, 3.5)), 1.15, WOOD_D);
  m.cap(Part.ArmL, add(elL, scale(barDir, 0.3)), add(elL, scale(barDir, 1.3)), 1.4, BAND); // 閂を腕に留めた鉄の金具
  // 扉：閂の腕で体の前に掲げる。板を縦に並べ、鉄の帯で留め、左の縁に蝶番、表に鉄の輪の取っ手。上の縁は割れて不揃い。
  const D: V3 = add(g.handL, [-4.6, 3.0, 0]);
  const dw = 7, dz0 = D[2] - 11, dz1 = D[2] + 11;
  m.fill(Part.ItemL, [D[0] - 8, D[1] - 2, dz0 - 1], [D[0] + 8, D[1] + 4, dz1 + 1], (x, y, z) => {
    const lx = x - D[0], ly = y - D[1];
    if (Math.abs(lx) > dw || ly < 0 || ly > 1.6 || z < dz0) return 0;
    const topEdge = dz1 - hsh(Math.floor((lx + dw) / 1.7), 0, 0, 35) * 2.8;
    if (z > topEdge) return 0;
    if (Math.abs(z - (dz0 + 3)) < 0.6 || Math.abs(z - (dz0 + 11)) < 0.6 || Math.abs(z - (dz1 - 4)) < 0.6) return BAND;
    if (lx > dw - 1.3 && ly > 1 && (Math.abs(z - (dz0 + 3)) < 1.2 || Math.abs(z - (dz1 - 4)) < 1.2)) return BAND; // 蝶番
    return Math.floor((lx + dw) / 1.7) % 2 ? WOOD : WOOD_D;
  });
  // 上の縁に、門の鉄の忍び返し（とげ）が並ぶ。
  for (let i = 0; i < 6; i++) {
    const x = D[0] - dw + 1 + i * ((dw * 2 - 2) / 5), h = dz1 - hsh(Math.floor((x - D[0] + dw) / 1.7), 0, 0, 35) * 2.8;
    m.cap(Part.ItemL, [x, D[1] + 0.8, h - 0.6], [x + (hsh(i, 0, 0, 37) - 0.5) * 0.8, D[1] + 0.8, h + 2.6 + hsh(i, 1, 0, 37) * 1.6], 0.5, BAND, true);
  }
  const ring: V3 = [D[0] - 0.6, D[1] + 1.9, D[2] + 1];
  m.disk(Part.ItemL, ring, [0, 1, 0], 1.3, 0.5, (_x, _y, _z, rr) => (rr > 0.55 ? RUST : 0));

  // 長柄斧：右手で握る。斧頭は柄の先、刃は前へ、反対に鉤、頂に穂先。
  const grip: V3 = g.horn ? [-7.4, 3, 16] : g.handR; // 角笛を吹く間は、斧を脇に突き立てる
  const p = g.horn ? norm([0, 0.04, 1]) : g.pole, L0 = 40, head = add(grip, scale(p, L0 * 0.58)), butt = add(grip, scale(p, -L0 * 0.42));
  m.cap(Part.ItemR, butt, head, 0.6, SHAFT, true);
  const side = norm(cross(p, [1, 0, 0]));
  const edge = side[1] >= 0 ? side : scale(side, -1); // 刃は前（+y）の側へ
  m.fill(Part.ItemR, add(head, [-6, -6, -6]), add(head, [6, 6, 6]), (x, y, z) => {
    const d: V3 = [x - head[0], y - head[1], z - head[2]];
    const a = -dot(d, p), s = dot(d, edge), w = Math.abs(dot(d, cross(p, edge)));
    if (w > 0.5 || a < -0.8 || a > 6.4 || s < 0 || s > 4.8) return 0;
    if (s > 3 && (a < 0.6 - (s - 3) * 0.9 || a > 5.2 + (s - 3) * 0.7)) return 0; // 刃は弧を描いて広がる
    return s > 4 ? BLADE : IRON;
  }, true);
  m.cap(Part.ItemR, head, add(head, scale(p, 3.6)), 0.42, BLADE, true);
  m.cap(Part.ItemR, add(head, scale(p, -1)), add(add(head, scale(p, -1.6)), scale(edge, -2.2)), 0.4, BLADE, true);

  // 首・頭蓋・面頬の兜。細い縦の隙間の奥に赤い目。頂に千切れた飾り毛。
  const neck = T([0, 0.2, top + 1.6]);
  const hc = add(T([0, 0.7, top + 4.4]), [0, -g.headUp * 0.8, 0]);
  const look = norm([0, Math.cos(g.tilt + g.headUp), Math.sin(g.headUp - g.tilt)]);
  m.cap(Part.Head, T([0, 0, top]), neck, 0.8, BONE);
  m.fill(Part.Head, add(hc, [-4, -4, -4]), add(hc, [4, 4, 5]), (x, y, z) => {
    const d: V3 = [x - hc[0], y - hc[1], z - hc[2]];
    const e = (d[0] / 3.0) ** 2 + (d[1] / 3.2) ** 2 + (d[2] / 3.4) ** 2;
    if (e > 1) return 0;
    const f = dot(d, look);
    if (f > 1.6 && Math.abs(d[0]) < 0.5 && d[2] > -1.6 && d[2] < 1.6) return GAP; // 面頬の縦の隙間
    if (f > 1.6 && Math.abs(d[2] - 0.6) < 0.4 && Math.abs(d[0]) < 2) return GAP; // 目の横の隙間
    return e < 0.7 ? GAP : rust(x, y, z);
  });
  for (const sd of [-1, 1]) m.feature(add(hc, add(scale(look, 2.2), [sd * 1.1, 0, 0.6])), look, EYE);
  const c0 = add(hc, [0, 1.6, 3.2]), c1 = add(hc, [0, -2.2, 6.0]);
  m.cap(Part.Head, c0, c1, 0.95, PLUME);
  m.cap(Part.Head, c1, add(c1, [0.4, -3.2, -6.4]), 0.8, PLUME);

  // 角笛：吹く時は右手で口へ当てる。ふだんは胸に吊る。
  if (g.horn) {
    // 口元から前上へ反り、先ほど太る大きな角笛。閂の腕で中ほどを支える。
    const mouth = add(hc, add(scale(look, 2.6), [0, 0, -1.2]));
    const bell = add(mouth, add(scale(look, 6.5), [-1.2, 0, 2.2 + g.horn * 1.2]));
    const mid = add(lerp3(mouth, bell, 0.5), [-0.8, 0, -0.6]);
    m.cap(Part.ItemL, mouth, mid, 0.6, HORN);
    m.cap(Part.ItemL, mid, bell, 1.0, HORN);
    m.ell(Part.ItemL, bell, 1.7, 1.7, 1.7, HORN);
    m.cap(Part.ArmR, g.handR, mid, 1.0, IRON); // 支える籠手
  } else {
    const h0 = T([1.8, 3.4, top - 2.6]), h1 = T([3.6, 3.4, top - 4.8]);
    m.cap(Part.Body, T([-3.2, 2.6, top - 0.8]), h0, 0.3, LEATHER); // 吊り紐
    m.cap(Part.Body, h0, h1, 0.5, HORN);
    m.ell(Part.Body, h1, 0.9, 0.9, 0.9, HORN);
  }

  // 扉の表に刺さったままの矢と折れた槍（正面から受け続けた）。
  const stuck: [number, number, V3, number][] = [
    [-3.2, 6, [-0.3, 1, 0.4], 5.5], [1.8, 2, [0.3, 1, 0.2], 6], [3.6, 7.5, [0.4, 1, 0.5], 5], [-1.4, -4, [-0.2, 1, -0.2], 4.5],
    [0.6, 4.5, [0.1, 1, 0.3], 4.5], [-4.2, -1, [-0.6, 1, 0.1], 9], [2.8, -6.5, [0.3, 1, -0.3], 5],
  ];
  for (const [ox, oz, dir, len] of stuck) {
    const a = add(D, [ox, 1.4, oz]), d = norm(dir), e = add(a, scale(d, len));
    m.cap(Part.Extra, a, e, len > 8 ? 0.5 : 0.32, SHAFT, true);
    if (len > 8) m.cap(Part.Extra, e, add(e, scale(d, 0.6)), 0.6, WOOD_D); // 折れた槍の端
    else m.cap(Part.Extra, add(e, scale(d, -1.3)), e, 0.6, FEATHER); // 矢羽
  }
  return m;
}

/** 倒れた姿：崩れた骨と鎧の上に、背負っていた扉が伏せて落ち、長柄斧が脇に転がる。 */
function fallen(r: number): Model {
  const m = new Model(r, MATS, 28, 12);
  for (let i = 0; i < 26; i++) {
    const a = hsh(i, 0, 0, 41) * Math.PI * 2, d = hsh(i, 1, 0, 41) * 8, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.8;
    m.cap(Part.Body, [x, y, 0.8], [x + Math.cos(a + 1) * 3, y + Math.sin(a + 1) * 3, 0.8 + hsh(i, 2, 0, 41)], 0.7, i % 5 ? BONE : IRON);
  }
  m.ell(Part.Body, [5.4, 2.6, 1.8], 2.4, 2.2, 1.6, IRON); // 肩当て
  m.ell(Part.Head, [-5.6, 4.2, 2.4], 2.8, 3, 2.4, IRON); // 転がった兜
  m.cap(Part.Head, [-5.6, 4.2, 4.6], [-5.6, 1, 4], 0.6, PLUME);
  m.fill(Part.Extra, [-7, -9, 2], [7, 5, 5], (x, y, z) => {
    if (Math.abs(x) > 6.6 || y < -8.5 || y > 4 || z < 2.8 || z > 4.2) return 0;
    if (hsh(Math.floor((x + 7) / 1.7), 0, 0, 43) * 3 + y > 3.4) return 0; // 割れた端
    if (Math.abs(y + 6) < 0.6 || Math.abs(y - 0.5) < 0.6) return BAND;
    return Math.floor((x + 7) / 1.7) % 2 ? WOOD : WOOD_D;
  });
  m.cap(Part.Extra, [1, -3, 4.2], [3, -6, 9], 0.32, SHAFT, true);
  m.cap(Part.Extra, [-3, 1, 4.2], [-4, 3, 8.5], 0.32, SHAFT, true);
  m.cap(Part.ItemR, [-9, -6, 1], [9, 10, 1], 0.5, SHAFT, true);
  m.box(Part.ItemR, 8, 8.5, 0.4, 11, 11, 1.6, BLADE);
  return m;
}

function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
