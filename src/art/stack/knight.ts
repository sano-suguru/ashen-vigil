// 騎士を積み重ねで作り込む（すべての姿・盾と松明）。見本は前のドット絵（消した。既定の武具：剣 1・鎧 0。武具の段は geared で替える）。
//   黒に近い鉄の鎧・細く縦長の兜（目の切れ込み一本）・兜の頂から背へ流れる暗い赤の飾り布。
//   胸から脚の間へ垂れる細い陣羽織・足首まである暗いマント（裾は斜めに切れる）・細い帯と短い草摺り。
//   長く明るい剣（金の鍔）・凧形の盾（明るい縁・暗い赤の面・金の十字）。夜は盾の代わりに松明。
//   背丈は飾り布まで 30（兜 24..28・肩 22・腰 15・帯 14・脚 0..12）。
// 姿：立つ 2・歩き 4・攻撃 3（振りかぶる・横に薙ぐ＋軌跡・振り抜く）・受ける・回避 4（後ろへ跳び退く 宙・着地、前へ踏み込む 宙・着地）・怯む（赤み）・倒れ（仰向け）。
import { Model, Part, laid, hsh, add, lerp3, type Mat, type Ramp, type V3 } from './kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const IRON = 1, IRON_HI = 2, TAB = 3, CAPE = 4, PLUME = 5, GOLD = 6, BLADE = 7, BLADE_TIP = 8, SLIT = 9, RIM = 10, FIELD = 11, WOOD = 12, LEATHER = 13, RIVET = 14, BELT = 15;
const MATS: Mat[] = [];
MATS[IRON] = { r: R(0x5d626e, 0x363944, 0x25272e, 0x17181d) };
MATS[IRON_HI] = { r: R(0x6a707c, 0x464b56, 0x2c2f37, 0x1b1c22) };
MATS[TAB] = { r: R(0x5e2a24, 0x43201d, 0x2e1716, 0x1e1010) };
MATS[CAPE] = { r: R(0x2c2a31, 0x1f1d23, 0x151418, 0x0f0e11) };
MATS[PLUME] = { r: R(0xa4463b, 0x74302a, 0x4c1e1b, 0x331412) };
MATS[GOLD] = { r: R(0xc9a85e, 0x8f7440, 0x5c4a2a, 0x3e3220) };
MATS[BLADE] = { r: R(0xf6f3e8, 0xf6f3e8, 0xbdbab0, 0x7d7a72) };
MATS[BLADE_TIP] = { r: R(0xbdbab0, 0xbdbab0, 0x7d7a72, 0x615e57) };
MATS[SLIT] = { r: R(0x060507, 0x060507, 0x060507, 0x060507), flat: 0x060507 };
MATS[RIM] = { r: R(0xcfcabd, 0xcfcabd, 0x8a867c, 0x6a675f) };
MATS[FIELD] = { r: R(0x5e2a24, 0x43201d, 0x2e1716, 0x1e1010) };
MATS[WOOD] = { r: R(0x7a5a37, 0x5e452a, 0x45321f, 0x2e2215) };
MATS[LEATHER] = { r: R(0x7a5a37, 0x5e452a, 0x45321f, 0x2e2215) };
MATS[RIVET] = { r: R(0x8d93a0, 0x8d93a0, 0x6a707c, 0x4a4e58) };
MATS[BELT] = { r: R(0x25272e, 0x1b1c22, 0x17181d, 0x101114) };

export type KnPose = 'idle' | 'walk' | 'attack' | 'attack2' | 'attack3' | 'thrust' | 'block' | 'dodge' | 'hurt' | 'down';
export type Off = 'shield' | 'torch' | 'both';

interface Rig {
  bob: number; // 体の沈み（+ で下がる）
  stride: [number, number]; // 右足・左足の前後（+ が前）
  lift: [number, number];
  handR: V3; sword: V3;
  handL: V3;
  /** 盾の面の向き（外側）。 */
  shieldN: V3;
  /** 盾を体の前に構える。 */
  block: boolean;
  /** マントの裾が後ろへなびく量。 */
  sway: number;
  /** 肘の位置（決めなければ肩と手の間から求める。祈りで手を合わせる時など）。 */
  elbowR?: V3; elbowL?: V3;
  /** 胴を前へ倒す角度と、ひねる角度（住民の Rig と同じ。帯から下と兜は回さない）。 */
  lean?: number; twist?: number;
}

export function rigOf(off: Off, pose: KnPose, f: number): Rig {
  const r: Rig = {
    bob: 0, stride: [0, 0], lift: [0, 0],
    handR: [-4.8, 1, 13.5], sword: [-0.3, 0.42, -0.86],
    handL: [4.8, 1.6, 15.2], shieldN: [0.45, 0.89, 0], block: false, sway: 0,
  };
  if (off === 'torch') r.handL = [3.6, 3, 18.5]; // 松明は胸の高さに掲げる
  switch (pose) {
    case 'idle':
      r.bob = f % 2 ? 0.6 : 0;
      break;
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 2.7, -s * 2.7];
      r.lift = [f === 3 ? 1.2 : 0, f === 1 ? 1.2 : 0];
      r.bob = f % 2 ? -0.6 : 0;
      r.handR = [-4.8, 1 - s * 1.4, 13.5];
      if (off === 'shield') r.handL = [4.8, 1.6 + s * 0.9, 15.2];
      r.sway = 0.6 + Math.abs(s) * 0.4;
      break;
    }
    case 'attack':
      if (f === 0) { r.handR = [-3.4, -1.6, 27.5]; r.sword = [0.1, -0.35, 0.93]; r.stride = [0.8, -0.8]; }
      if (f === 1) { r.handR = [-0.6, 6.4, 16]; r.sword = [0.62, 0.78, -0.08]; r.stride = [2.6, -2]; r.bob = 1; r.sway = 1; }
      if (f === 2) { r.handR = [2.4, 5.2, 13.5]; r.sword = [0.75, 0.25, -0.6]; r.stride = [2, -2]; r.sway = 0.6; }
      break;
    // 連撃の二段目：振り下ろした低い所から、手首を返して左下から右上へ斬り上げる。
    case 'attack2':
      if (f === 0) { r.handR = [3.0, 2.0, 12.5]; r.sword = [0.7, -0.2, -0.68]; r.stride = [2, -1.8]; r.bob = 1; r.lean = 0.12; }
      if (f === 1) { r.handR = [-2.6, 6.0, 21]; r.sword = [-0.55, 0.6, 0.58]; r.stride = [2.6, -2.2]; r.sway = 1; r.lean = -0.04; }
      if (f === 2) { r.handR = [-4.0, 3.0, 24]; r.sword = [-0.5, -0.1, 0.86]; r.stride = [2, -2]; r.sway = 0.6; r.lean = -0.06; }
      break;
    // 三段目：剣を右の後ろへ大きく引いて体をひねり、深く踏み込んで体の前を水平に薙ぎ払う。
    case 'attack3':
      if (f === 0) { r.handR = [-6.0, -2.5, 17]; r.sword = [-0.85, -0.45, 0.1]; r.stride = [1.6, -1.6]; r.bob = 0.8; r.twist = -0.35; }
      if (f === 1) { r.handR = [1.0, 7.0, 15.5]; r.sword = [0.6, 0.8, -0.05]; r.stride = [3.4, -2.6]; r.bob = 1.4; r.sway = 1.2; r.lean = 0.14; }
      if (f === 2) { r.handR = [4.6, 4.2, 15]; r.sword = [0.9, -0.2, -0.1]; r.stride = [3.2, -2.6]; r.bob = 1.2; r.sway = 0.6; r.lean = 0.1; r.twist = 0.3; }
      break;
    // 突き：切っ先を相手へ向けたまま、柄を腰の後ろまで引いて沈み、体ごと伸びる。振りかぶる斬りと、構えで見分けられる。
    case 'thrust':
      if (f === 0) { r.handR = [-6.4, -6.5, 14]; r.sword = [0.16, 0.98, 0.1]; r.stride = [2.4, -3]; r.bob = 2.4; r.twist = -0.5; r.lean = 0.1; }
      if (f === 1) { r.handR = [-0.4, 9.5, 16.5]; r.sword = [0.05, 1, -0.02]; r.stride = [4.6, -3.8]; r.bob = 2; r.sway = 1.6; r.twist = 0.35; r.lean = 0.26; }
      if (f === 2) { r.handR = [-1.6, 7, 15]; r.sword = [0.12, 0.96, -0.24]; r.stride = [3.8, -3.2]; r.bob = 1.6; r.sway = 0.8; r.lean = 0.16; }
      break;
    case 'block':
      r.bob = 1;
      r.stride = [1.2, -1.2];
      if (off === 'shield') { r.block = true; r.handL = [1.2, 3.6, 17.5]; r.shieldN = [0.05, 1, 0]; }
      else { r.handR = [-3, 3, 17]; r.sword = [0.55, 0.2, 0.81]; }
      break;
    case 'dodge':
      // 回避（騎士でない主人公と同じ型）。体は敵を向いたまま動くので、跳ぶ向きで姿を分ける。
      if (f < 2) {
        // 0・1：後ろと横へ跳び退く。盾を前に上げたまま、0 は両足が浮いて後ろ足を伸ばし、1 は低く着地して踏ん張る。
        if (f === 0) { r.bob = -0.8; r.stride = [2, -3.8]; r.lift = [2.2, 3.4]; r.sway = -1; }
        else { r.bob = 3; r.stride = [2.8, -4]; r.sway = 0.5; }
        r.handR = [-4.6, 2.2, 14.6 - r.bob * 0.5]; r.sword = [-0.15, 0.62, -0.77];
        if (off === 'shield') { r.handL = [2.8, 3.0, 16.4 - r.bob * 0.5]; r.shieldN = [0.3, 0.95, 0]; }
        else r.handL = [3.6, 3.2, 18.2 - r.bob * 0.5];
      } else {
        // 2・3：前へ低く踏み込む。2 は前足を大きく出して後ろ足で蹴り（マントは後ろへなびく）、3 は前へ低く着地する。
        // 剣は後ろへ引いて下げ、盾は体の正面に構える。
        if (f === 2) { r.bob = 1.2; r.stride = [3.6, -3.4]; r.lift = [0, 2]; r.sway = 1.4; }
        else { r.bob = 2.6; r.stride = [3.8, -3.6]; r.sway = 0.9; }
        r.handR = [-4.6, -1.4, 13.4 - r.bob * 0.5]; r.sword = [-0.2, -0.55, -0.81];
        if (off === 'shield') { r.handL = [2.2, 4.2, 15.6 - r.bob * 0.5]; r.shieldN = [0.15, 0.99, 0]; }
        else r.handL = [3.6, 3.6, 17.6 - r.bob * 0.5];
      }
      break;
    case 'hurt':
      r.bob = 1;
      r.handR = [-7.2, 0.4, 18]; r.sword = [-0.85, 0.1, -0.5];
      if (off === 'shield') { r.handL = [6.4, 0, 18]; r.shieldN = [0.7, 0.3, 0.65]; }
      r.sway = -0.4;
      break;
  }
  if (off === 'both') {
    if (pose === 'idle' || pose === 'walk' || pose === 'block') {
      r.handR = [-0.9, 5.6, 17.4 - r.bob];
      r.sword = [-0.53, 0.64, 0.55];
    }
    r.handL = add(r.handR, scale(norm(r.sword), -2.5));
  }
  return r;
}

const cache = new Map<string, Model>();

const MAIL = 16;


function build(off: Off, g: Rig, r: number, f: number, bl = 12, hammer = false): Model {
  const m = new Model(r, MATS, hammer ? 27 : 24, hammer ? 49 : 41);
  const hip = 12 - g.bob, waist = 15 - g.bob, sho = 22 - g.bob, helmB = 23.6 - g.bob;
  // 胴の傾きとひねり（働く姿だけ。住民の build と同じ形）：ひねりは帯から上で肩へ向けて増し、肩でいっぱい、首から上は戻す。
  // T は胴の中の点を世界へ、Ti は世界の点を胴の中へ。どちらもない姿では何も変えない（前の姿のまま）。
  const tw = g.twist ?? 0, lean = g.lean ?? 0, pivot: V3 = [0, 0, hip];
  const twAt = (lz: number): number => {
    if (!tw || lz <= waist) return 0;
    if (lz < sho - 1) return tw * (lz - waist) / (sho - 1 - waist);
    if (lz < sho + 0.5) return tw;
    if (lz < sho + 2) return tw * (sho + 2 - lz) / 1.5;
    return 0;
  };
  const T = (p: V3): V3 => rotX(yaw(p, twAt(p[2])), pivot, lean);
  const Ti = (x: number, y: number, z: number): V3 => { const q = rotX([x, y, z], pivot, -lean); return yaw(q, -twAt(q[2])); };
  const bent = tw !== 0 || lean !== 0;
  const W = (lo: V3, hi: V3): [V3, V3] => (bent ? [[lo[0] - 3, lo[1] - 4, lo[2]], [hi[0] + 3, hi[1] + 4, hi[2] + 2]] : [lo, hi]);
  // 兜と首は回さず、傾けた胴の上へずらすだけ。
  const hd = sub(T([0, 0, helmB]), [0, 0, helmB]);

  // 脚：細く長い鉄の脚。膝は前へ曲がり、膝当てが明るい。尖ったつま先。
  for (const [i, side] of [[0, -1], [1, 1]] as const) {
    const part = i === 0 ? Part.LegR : Part.LegL;
    const hx = side * 1.1;
    const top: V3 = [hx, -0.1, hip];
    const foot: V3 = [side * 1.6, g.stride[i], 1 + g.lift[i]];
    const knee = add(lerp3(top, foot, 0.5), [0, 0.7 + g.bob * 0.8 + g.lift[i] * 1.2, 0]);
    m.cap(part, top, knee, 1.0, IRON);
    m.cap(part, knee, foot, 0.9, IRON);
    m.ell(part, add(knee, [0, 0.3, 0]), 1.1, 1.0, 0.9, IRON_HI);
    m.feature(add(foot, [0, 0.8, 2.2]), [0, 1, 0], RIVET);
    m.box(part, foot[0] - 0.9, foot[1] - 0.8, foot[2] - 1, foot[0] + 0.9, foot[1] + 2.4, foot[2] - 0.2, (x, y) => (y > foot[1] + 1.6 && Math.abs(x - foot[0]) > 0.45 ? 0 : IRON));
  }
  // 草摺り（短い腰の板）と細い帯（金の留め具）。
  m.fill(Part.Body, ...W([-4, -3, hip - 0.5], [4, 3, waist]), (x0, y0, z0) => { const [x, y, z] = Ti(x0, y0, z0); return z >= hip - 0.4 && z <= waist - 1 && (x / 3.2) ** 2 + (y / 2) ** 2 <= 1 ? IRON : 0; });
  m.fill(Part.Body, ...W([-4, -3, waist - 1], [4, 3, waist]), (x0, y0, z0) => { const [x, y, z] = Ti(x0, y0, z0); return z >= waist - 1 && z <= waist && (x / 2.7) ** 2 + (y / 1.8) ** 2 <= 1 ? BELT : 0; });
  m.feature(T([0, 1.8, waist - 0.5]), [0, 1, 0], GOLD);
  // 胴：肩から腰へ絞る逆三角形。
  m.fill(Part.Body, ...W([-5, -3, waist], [5, 3, sho + 1]), (x0, y0, z0) => {
    const [x, y, z] = Ti(x0, y0, z0);
    if (z < waist || z > sho + 0.6) return 0;
    const t = (z - waist) / (sho - waist), hw = 2.3 + 1.7 * t, hd = 1.5 + 0.4 * t;
    if (Math.abs(x) > hw || Math.abs(y) > hd) return 0;
    if (z > sho - 0.4 && Math.abs(x) > hw - 0.8) return 0;
    return IRON;
  });
  // 肩当て。
  m.ell(Part.Body, T([-3.7, 0, sho - 0.4]), 1.8, 2.0, 1.3, IRON_HI);
  m.ell(Part.Body, T([3.7, 0, sho - 0.4]), 1.8, 2.0, 1.3, IRON_HI);
  // 陣羽織：胸から脚の間へ垂れる細い布（帯の下で少し広がり、裾は尖る）。歩くと裾が揺れる。
  const tabBot = hip - 6;
  m.fill(Part.Extra, ...W([-3, 1, tabBot - 1], [3, 4, sho - 1]), (x0, y0, z0) => {
    const [x, y, z] = Ti(x0, y0, z0);
    if (z < tabBot || z > sho - 2.4) return 0;
    const below = z < waist - 1;
    const hw = z < tabBot + 1.5 ? 0.6 : below ? 1.6 : 1.1;
    const front = (z > waist ? 1.5 + 0.4 * (z - waist) / (sho - waist) : 1.9) + 0.1;
    const sway = below ? (g.stride[0] - g.stride[1]) * 0.08 * (waist - 1 - z) : 0;
    if (Math.abs(x - sway) > hw || y < front || y > front + 0.9) return 0;
    return TAB;
  });
  // マント：肩から足首へ。背で広がり、ひだが寄り、裾は右ほど短く斜めに切れて千切れる。歩くとなびく。
  m.fill(Part.Extra, ...W([-8, -8, 2], [8, 0, sho + 1]), (x0, y0, z0) => {
    const [x, y, z] = Ti(x0, y0, z0);
    if (z > sho + 0.3) return 0;
    const k = (sho - z) / (sho - 3), hw = 3.6 + 2.2 * k;
    if (Math.abs(x) > hw) return 0;
    const bot = 3.2 + Math.max(0, x + 1) * 0.35;
    if (z < bot) return 0;
    if (z < bot + 1.6 && hsh(x, 0, 0, 3 + f) < 0.35) return 0;
    const fold = 0.35 * Math.sin(x * 1.7);
    const back = -1.9 - 0.4 * k - g.sway * k * k * 2.2 + fold;
    // 両脇は体に沿って少し前へ回り込む。
    const wrap = Math.max(0, Math.abs(x) - (hw - 1.2)) * 0.9;
    if (y > back + 0.9 + wrap || y < back - 0.4) return 0;
    return CAPE;
  });

  // 腕：肩・肘・籠手。
  const shR: V3 = T([-3.9, 0, sho - 0.8]), shL: V3 = T([3.9, 0, sho - 0.8]);
  const arm = (part: Part, sh: V3, hand: V3, side: number, at?: V3) => {
    const elbow = at ?? add(lerp3(sh, hand, 0.5), [side * 0.6, -0.8, 0]);
    m.cap(part, sh, elbow, 1.0, IRON);
    m.cap(part, elbow, hand, 0.95, IRON);
    m.ell(part, elbow, 1.05, 1.05, 1.0, IRON_HI);
    m.box(part, hand[0] - 0.9, hand[1] - 0.9, hand[2] - 0.9, hand[0] + 0.9, hand[1] + 0.9, hand[2] + 0.9, IRON);
  };
  arm(Part.ArmR, shR, g.handR, -1, g.elbowR);
  arm(Part.ArmL, shL, g.handL, 1, g.elbowL);

  // 剣：金の柄頭・鉄の握り・金の鍔・長く明るい刃（先は一段暗い）。
  const sd = norm(g.sword), grip = off === 'both' ? 3.6 : 1.7;
  m.cap(Part.ItemR, add(g.handR, scale(sd, -grip)), g.handR, 0.55, IRON);
  m.ell(Part.ItemR, add(g.handR, scale(sd, -grip - 0.3)), 0.7, 0.7, 0.7, GOLD);
  const gc = add(g.handR, scale(sd, 1.1));
  const across = norm(cross(sd, Math.abs(sd[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
  if (hammer) {
    // 厚い角槌。柄の延長ではなく、手首の曲げに沿った頭の端を下ろす。
    const at = add(gc,scale(sd,10.2)), face = norm(cross(sd,across));
    m.cap(Part.ItemR,g.handR,at,0.89,MAIL);
    for (let i=-3;i<=3;i++) {
      const a=add(at,scale(face,i));
      m.cap(Part.ItemR,add(a,scale(across,-1)),add(a,scale(across,1)),Math.abs(i)===3?1.57:1.39,
        Math.abs(i)===3?BLADE_TIP:i===0?GOLD:IRON_HI);
    }
    m.cap(Part.ItemR,add(gc,scale(sd,6)),add(gc,scale(sd,7)),1.2,GOLD);
  } else {
    m.cap(Part.ItemR, add(gc, scale(across, -2.1)), add(gc, scale(across, 2.1)), 0.55, GOLD);
    m.cap(Part.ItemR, add(gc, scale(sd, 0.6)), add(gc, scale(sd, bl)), off === 'both' ? 1.05 : 0.72, (_x, _y, _z, t) => (t > 0.62 ? BLADE_TIP : BLADE), true);
  }

  if (off === 'shield') {
    // 凧形の盾：上が平らで下が尖る。面は暗い赤に明るい縁と金の十字、裏は鉄と革の帯。
    const n = norm(g.shieldN);
    const up = norm(cross(cross(n, [0, 0, 1]), n));
    const side = cross(up, n);
    const sc = add(g.handL, add(scale(n, 1.0), scale(up, g.block ? 0 : -0.5)));
    m.fill(Part.ItemL, add(sc, [-6, -6, -6]), add(sc, [6, 6, 6]), (x, y, z) => {
      const d: V3 = [x - sc[0], y - sc[1], z - sc[2]];
      const along = dot(d, n), u = dot(d, side), v = dot(d, up);
      if (Math.abs(along) > 0.9 || v > 3.6 || v < -4.4) return 0;
      const hw = v > -0.6 ? 2.7 : 2.7 * (1 - (-0.6 - v) / 4.1) + 0.25;
      if (Math.abs(u) > hw) return 0;
      if (along < -0.1) return Math.abs(v - 1.5) < 0.5 || Math.abs(v + 1.5) < 0.5 ? LEATHER : IRON;
      if (Math.abs(u) > hw - 0.75 || v > 2.9) return RIM;
      if ((Math.abs(u) < 0.5 && v > -2.2 && v < 2.4) || (Math.abs(v - 1.2) < 0.5 && Math.abs(u) < 1.5)) return GOLD;
      return FIELD;
    });
  } else if (off === 'torch') {
    // 松明の柄（炎は画面の上に描く）。
    m.cap(Part.ItemL, add(g.handL, [0, 0.2, -1.6]), add(g.handL, [0, 0.2, 4]), 0.7, (_x, _y, z) => (z > g.handL[2] + 3.2 ? 0x10 : WOOD));
  }

  // 首当てと兜：細く縦長、上は丸い。正面に目の切れ込み一本と、その下に息の穴。
  m.box(Part.Head, hd[0] - 1.2, hd[1] - 1.2, sho - 0.2 + hd[2], hd[0] + 1.2, hd[1] + 1.2, helmB + hd[2], IRON);
  m.fill(Part.Head, add([-3, -3, helmB], hd), add([3, 3, helmB + 5.4], hd), (x0, y0, z0) => {
    const x = x0 - hd[0], y = y0 - hd[1], z = z0 - hd[2];
    const h = z - helmB;
    if (h < 0 || h > 5) return 0;
    const rx = 2.1, ry = 2.2, top = h > 3.6 ? 1 - ((h - 3.6) / 1.5) ** 2 : 1;
    if ((x / (rx * Math.sqrt(Math.max(0, top)))) ** 2 + ((y - 0.15) / (ry * Math.sqrt(Math.max(0, top)))) ** 2 > 1) return 0;
    return h > 3.9 ? IRON_HI : IRON;
  });
  for (const x of [-1.5, -0.5, 0.5, 1.5]) m.feature(add([x, 2.3, helmB + 3], hd), [0, 1, 0], SLIT);
  m.feature(add([-0.5, 2.3, helmB + 1.2], hd), [0, 1, 0], SLIT);
  // 飾り布：兜の頂から後ろへ流れ、背へ垂れる（歩くと揺れる）。
  const w = f % 2 ? 0.4 : 0;
  const pl: V3[] = [[0, 1.0, helmB + 5.4], [0, -0.6, helmB + 5.9], [0, -2.2, helmB + 5.0], [0, -3.2 - g.sway * 0.6, helmB + 3.2 - w], [0, -3.6 - g.sway, helmB + 1.4 - w]];
  for (let i = 0; i + 1 < pl.length; i++) m.cap(Part.Extra, add(pl[i], hd), add(pl[i + 1], hd), i < 2 ? 0.9 : 0.75, PLUME);
  return m;
}

MATS[0x10] = { r: R(0x45321f, 0x2e2215, 0x2e2215, 0x1e160e) }; // 松明の焦げた頭

function dot(a: V3, b: V3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
/** x 軸まわりに、中心 c で角度 a だけ前へ倒す（住民の rot と同じ）。 */
function rotX(p: V3, c: V3, a: number): V3 {
  if (!a) return p;
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
}
/** z 軸まわりに角度 a だけ回す（胴のひねり）。 */
function yaw(p: V3, a: number): V3 {
  if (!a) return p;
  const co = Math.cos(a), si = Math.sin(a);
  return [p[0] * co - p[1] * si, p[0] * si + p[1] * co, p[2]];
}

/** 盾から一歩出るまでの足と両腕。最後に踏み切る所までは右足に体重を残す。 */
function revenant(g: Rig, pose: DkPose, f: number): void {
  // 右手、剣の向き、盾の握り、盾の向き、踏み幅、沈み、前傾、ひねり。
  type Beat = [V3, V3, V3, V3, number, number, number, number];
  const set = ([handR, sword, handL, shieldN, foot, bob, lean, twist]: Beat) => {
    Object.assign(g, { handR, sword, handL, shieldN, stride: [foot, -foot * 0.76], bob, lean, twist,
      sway: Math.max(0, foot * 0.4), block: pose === 'guard' });
  };
  if (pose === 'guard') {
    // 盾を眉まで上げ、二拍目で剣を外側に抜く。盾を開き切るまでは正面を守る。
    const cover: Beat[] = [
      [[-5, 0, 14], [-0.4, 0.53, -0.74], [3.2, 3, 17], [0.39, 0.91, 0.26], -0.9, 0.9, 0.03, -0.09],
      [[-5, 1, 14], [-0.47, 0.72, -0.43], [1.2, 4.7, 21], [0.02, 1, 0.14], -2, 1.8, 0.18, -0.22],
      [[-5, 0, 14], [-0.55, 0.72, -0.4], [0.6, 5.2, 20], [-0.08, 1, 0.04], -2.5, 1.2, 0.15, -0.28],
      [[-7, -1, 17], [-0.9, 0.26, 0.36], [0.8, 5.6, 20], [-0.1, 1, 0.01], -2.5, 2.1, 0.2, -0.48],
      [[-6, -2, 20], [-0.88, -0.38, 0.31], [1.9, 5.6, 19], [0.17, 1, -0.04], -2.6, 2.5, 0.13, -0.52],
    ];
    set(cover[f]);
  } else if (pose === 'attack3') {
    const sweep: Beat[] = [
      [[-6, -3, 20], [-0.81, -0.59, 0.14], [4.8, 4.1, 17], [0.75, 0.65, 0.13], -1.8, 2, 0.09, -0.61],
      [[-7, -2, 19], [-1, -0.1, 0.04], [6.5, 2.6, 17], [0.9, 0.36, 0.23], 0.1, 0.6, 0.05, -0.44],
      [[-7, 4, 17], [-0.7, 0.71, -0.04], [7, 1.4, 17], [1, 0.23, 0.17], 2.9, 1, 0.14, -0.15],
      [[-1, 8, 15], [0.24, 1, -0.08], [7, -1, 15], [1, -0.15, 0.1], 3.9, 2.3, 0.25, 0.26],
      [[3, 6, 15], [1, 0.35, -0.06], [6, -2, 15], [0.77, -0.55, 0.19], 3.9, 2, 0.2, 0.53],
      [[3, 5, 14], [1, -0.02, -0.43], [6, -1, 15], [0.87, -0.41, 0.2], 3.5, 1.8, 0.16, 0.43],
      [[-3, 4, 14], [0.3, 0.48, -0.86], [5, 1, 16], [0.58, 0.77, 0.1], 1.8, 0.9, 0.1, 0.09],
    ];
    set(sweep[f]);
    g.lift[0] = [0.3, 2, 1, 0, 0, 0, 0][f];
  } else if (pose === 'thrust') {
    const thrust: Beat[] = [
      [[-5, 1, 16], [-0.11, 1, -0.19], [3, 4, 17], [0.3, 1, 0.2], -1.1, 1.3, 0.03, -0.12],
      [[-5, -4, 16], [0.05, 1, 0.03], [2, 5, 18], [0.15, 1, 0.1], -3, 2.8, 0.14, -0.36],
      [[-4.5, -1, 16], [0.09, 1, 0.03], [4, 4, 17], [0.6, 0.8, 0.1], 0.2, 1.4, 0.18, -0.18],
      [[-1, 9, 16], [0.03, 1, 0.04], [6, -1, 15], [1, 0.18, 0.12], 4, 2.2, 0.28, 0.47],
      [[-2, 7, 15], [0.12, 1, -0.13], [6, 0, 15], [1, 0.12, 0.21], 3, 2.1, 0.23, 0.26],
      [[-5, 1.5, 15], [-0.2, 0.8, -0.52], [3.8, 3, 17], [0.37, 1, 0.07], 1.3, 1.1, 0.07, 0.06],
    ];
    set(thrust[f]);
    if (f === 2) g.lift[0] = 1.7;
  } else if (pose === 'attack') {
    const cut: Beat[] = [
      [[-6, 2, 19], [-0.65, 0.6, 0.47], [4, 2, 16], [0.5, 0.8, 0.2], -1.2, 0.9, 0.05, -0.09],
      [[-4, -2, 26], [-0.28, -0.6, 0.74], [3, 4, 17], [0.67, 0.68, -0.2], -2, 0, -0.09, -0.29],
      [[-3.5, 1.5, 26], [0.08, 0.17, 0.98], [5, 3, 16], [0.86, 0.56, 0.08], 0, 0.2, -0.01, -0.07],
      [[-2.4, 7.2, 17], [0.26, 1, -0.24], [6, 0, 15], [1, 0.22, 0.1], 3.2, 2, 0.25, 0.18],
      [[-2, 6, 12], [0.61, 0.4, -0.69], [6, 0.4, 15], [0.98, -0.1, 0.22], 3.2, 2.6, 0.24, 0.24],
      [[-4, 3, 14], [0.28, 0.6, -0.77], [5, 2, 16], [0.73, 0.45, 0.13], 1.7, 1, 0.13, 0.08],
    ];
    set(cut[f]);
    if (f === 2) g.lift[0] = 1.2;
  }
}

// 朽ちた鉄と裂けた外套。兜の根元に折れた飾り羽を残す。
export type DkPose = 'walk' | 'attack' | 'attack3' | 'thrust' | 'guard' | 'forge' | 'knock' | 'stagger' | 'down';
export function deadKnight(pose: DkPose, f: number, r = 1, hammer=false): Model {
  const key = `${hammer?'smith':'dead'}:${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (m) return m;
  const kp: KnPose = pose === 'guard' ? 'block' : pose === 'stagger' ? 'hurt' : pose==='forge'||pose==='knock' ? 'idle' : pose;
  const g = kp === 'down' ? { ...rigOf('shield', 'idle', 0), handR: [-4.6, 0.6, 13.5] as V3, sword: [0, 0.08, -1] as V3, handL: [4.6, 1.8, 15] as V3, shieldN: [0.15, 1, 0] as V3 } : rigOf('shield', kp, f);
  if (!hammer) revenant(g, pose, f);
  if(pose==='knock'){
    // 門を叩く騎士。剣の柄頭を引いてから盾の内側に二度打ち付ける。
    const hand:V3[]=[[-5,7,12],[-8,4,17],[-11,0,21],[-8,7,21],[1,9,17],[-5,7,14]];
    const shaft:V3[]=[[-0.3,1,-0.46],[-0.37,0.6,0.87],[-0.62,0,0.87],[-0.7,0.5,0.6],[-0.87,0.18,0.49],[-0.6,0.6,0.3]];
    Object.assign(g,{handR:hand[f],sword:shaft[f],handL:[f===4?5:4,8,16],shieldN:[0.97,0.12,0.2],
      stride:[-1.7,1.4],bob:[0,1,1.4,1.1,2,1.6][f],lean:[0.17,0.1,0.02,0.08,0.28,0.19][f],
      twist:[-0.09,-0.36,-0.6,-0.47,0.4,0.14][f]});
  }
  if(pose==='forge'){
    // 足を踏み出す前に、利き腕で槌を引く。振り下ろす時は盾の側で体を支える。
    const hand: V3[]=[[-5,4,14],[-6,1,19],[-4,-1,25],[-4,5,24],[-3,9,13],[-4,6,16]];
    const shaft: V3[]=[[-0.25,1,0.15],[-0.3,0.35,1],[0,-0.56,1],[0,0.8,0.68],[0,1,-0.44],[0,1,-0.05]];
    Object.assign(g,{handR:hand[f],sword:shaft[f],handL:[6,0,14],shieldN:[0.9,0.35,0.12],
      stride:[-2,2.7],bob:[1,0,0,1,3,1.5][f],lean:[0.07,-0.08,-0.17,0.04,0.31,0.22][f],
      twist:[-0.18,0.18,0.27,0.08,-0.2,-0.04][f]});
  }
  const src = build('shield', g, r, f, 12, hammer);
  const helmB = 23.6 - g.bob;
  const hd = sub(rotX([0, 0, helmB], [0, 0, 12 - g.bob], g.lean ?? 0), [0, 0, helmB]);
  const mats = src.mats.slice();
  mats[IRON] = { r: R(0x5e5a55, 0x3b3835, 0x282624, 0x191817) };
  mats[IRON_HI] = { r: R(0x6c6862, 0x4a4743, 0x302e2b, 0x1e1d1b) };
  mats[TAB] = mats[FIELD] = { r: R(0x4a2e29, 0x36231f, 0x261917, 0x191110) };
  mats[BLADE] = { r: R(0x8e8a80, 0x8e8a80, 0x6a665e, 0x4c4943) };
  mats[BLADE_TIP] = { r: R(0x6a665e, 0x6a665e, 0x4c4943, 0x34322e) };
  mats[CAPE] = { r: R(0x2e2a26, 0x221f1c, 0x181614, 0x100e0d) };
  mats[PLUME] = { r: R(0x5a4440, 0x45332f, 0x332623, 0x221a18) };
  mats[RIM] = mats[IRON_HI];
  mats[GOLD] = { r: R(0x5c4a2a, 0x4a3c22, 0x3e3220, 0x2a2216) }; // 褪せた金
  mats[DK_RUST] = { r: R(0x7a4c34, 0x6a3f2a, 0x4e2e1f, 0x331e14) };
  mats[DK_EYE] = { r: R(0xb8e0a0, 0xb8e0a0, 0xb8e0a0, 0xb8e0a0), flat: 0xb8e0a0, glow: true };
  m = new Model(src.r, mats, src.w / 2 / src.r, src.h / src.r);
  m.mat.set(src.mat); m.thin.set(src.thin); m.part.set(src.part);
  const rr = src.r;
  for (let i = 0; i < m.mat.length; i++) {
    const mt = m.mat[i];
    if (!mt) continue;
    const x = (i % m.w + 0.5 - m.c) / rr, y = (Math.floor(i / m.w) % m.d + 0.5 - m.c) / rr, z = (Math.floor(i / (m.w * m.d)) + 0.5) / rr;
    const h = hsh(x, y, z, 91);
    if ((mt === IRON || mt === IRON_HI || mt === MAIL) && h < 0.1) m.mat[i] = DK_RUST; // 錆の斑
    if (mt === CAPE && (h < 0.12 || (z < 8 && hsh(x, 0, 0, 92) < (8 - z) / 7))) m.mat[i] = 0; // 外套の破れと、裾の長い裂け目
    if (mt === TAB && h < 0.14) m.mat[i] = 0; // 陣羽織の破れ
    if (mt === PLUME && (y < hd[1] - 1.4 || z < helmB + hd[2] + 4.6)) m.mat[i] = 0; // 折れた羽根飾り：根元だけ
  }
  m.features.push(...src.features);
  if (kp !== 'down') {
    m.cap(Part.Extra, add([0, -1.3, helmB + 5.5], hd), add([0.4, -1.9, helmB + 4.2], hd), 0.6, PLUME); // 一房だけ垂れた残り
    // 目の光は焼く時の 1 ピクセルだけ（兜に塗ると、向きの判定を通らず、斜め後ろから兜の後ろに光って見えた）。
    for (const x of [-1.5, 1.5]) m.feature(add([x, 2.3, helmB + 3], hd), [0, 1, 0], DK_EYE, false);
  }
  if (kp === 'down') { const d = laid(m, 14); cache.set(key, d); return d; }
  cache.set(key, m);
  return m;
}
const DK_RUST = 0x11, DK_EYE = 0x12;
