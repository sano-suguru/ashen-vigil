// 騎士を積み重ねで作り込む（すべての姿・盾と松明）。見本は前のドット絵（消した。既定の武具：剣 1・鎧 0。武具の段は geared で替える）。
//   黒に近い鉄の鎧・細く縦長の兜（目の切れ込み一本）・兜の頂から背へ流れる暗い赤の飾り布。
//   胸から脚の間へ垂れる細い陣羽織・足首まである暗いマント（裾は斜めに切れる）・細い帯と短い草摺り。
//   長く明るい剣（金の鍔）・凧形の盾（明るい縁・暗い赤の面・金の十字）。夜は盾の代わりに松明。
//   背丈は飾り布まで 30（兜 24..28・肩 22・腰 15・帯 14・脚 0..12）。
// 姿：立つ 2・歩き 4・攻撃 3（振りかぶる・横に薙ぐ＋軌跡・振り抜く）・受ける・回避 4（後ろへ跳び退く 宙・着地、前へ踏み込む 宙・着地）・怯む（赤み）・倒れ（仰向け）。
import { Model, Part, laid, hsh, add, lerp3, mix, ramp, swingTrail, type Mat, type Ramp, type V3 } from './kit';
import { axeTool, pickTool, hammerTool, hoeTool, tongsTool, knifeTool, herbTool, sheafTool, ropeTool, type ToolMats } from './resgear';
import { workRig } from './resident';
import type { Hold } from './resmats';
import { PLANTED_Z } from '../../game/constants';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const IRON = 1, IRON_HI = 2, TAB = 3, CAPE = 4, PLUME = 5, GOLD = 6, BLADE = 7, BLADE_TIP = 8, SLIT = 9, RIM = 10, FIELD = 11, WOOD = 12, LEATHER = 13, RIVET = 14, BELT = 15;
// 16 は鎖帷子（geared）。17 からは高い所で手にする物（§36）：石・弦・明るい弓の木。
const STONE = 17, STRING = 18, BOW_WOOD = 19;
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
MATS[STONE] = { r: R(0x9a958a, 0x77736a, 0x58554e, 0x3c3a35) };
MATS[STRING] = { r: R(0xd8d0bc, 0xd8d0bc, 0xa8a090, 0x807868) };
MATS[BOW_WOOD] = { r: R(0xa47c4c, 0x7e5e38, 0x5c4428, 0x3e2e1c) };

export type KnPose = 'idle' | 'walk' | 'attack' | 'attack2' | 'attack3' | 'block' | 'dodge' | 'hurt' | 'down' | 'climb' | 'bowIdle' | 'bowWalk' | 'aim' | 'stoneIdle' | 'heave' | 'bowHurt' | 'stoneHurt';
// 見張り台・石壁の上（§36）：梯子を登る 4・弓を下げて立つ・弓を射る 4（つがえる → 引き絞る → 放つ → 下ろす）・
// 石を抱えて立つ・石を落とす 4（持ち上げる → 投げ下ろす → 振り下ろし切る → 戻る）・弓・石を持ったままのけぞる。剣は腰に下げ、盾・松明は持たない。
export const KN_POSES: [KnPose, number][] = [['idle', 2], ['walk', 4], ['attack', 3], ['attack2', 3], ['attack3', 3], ['block', 1], ['dodge', 4], ['hurt', 1], ['down', 1], ['climb', 4], ['bowIdle', 1], ['bowWalk', 4], ['aim', 4], ['stoneIdle', 1], ['heave', 4], ['bowHurt', 1], ['stoneHurt', 1]];
/** 高い所の姿か（剣を腰に下げ、盾・松明を持たない）。 */
export function aloftPose(pose: KnPose): boolean {
  return pose === 'climb' || pose === 'bowIdle' || pose === 'bowWalk' || pose === 'aim' || pose === 'stoneIdle' || pose === 'heave' || pose === 'bowHurt' || pose === 'stoneHurt';
}
/** 打たれてのけぞる姿か（地面の剣と盾の姿と、高い所の弓・石を持つ姿）。 */
export function hurtPose(pose: KnPose): boolean {
  return pose === 'hurt' || pose === 'bowHurt' || pose === 'stoneHurt';
}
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
  /** 手にする物（高い所。§36）：なし（梯子）・弓・石。決めなければ剣と盾（松明）。 */
  item?: 'none' | 'bow' | 'stone';
  /** 弓の腹の向き（弦から弓の背へ。弓の上の端への向きは toolL）。弓を引いているか。 */
  belly?: V3; drawn?: boolean;
  /** 両手で抱えた石の真ん中。 */
  stone?: V3;
  /** 振る道具（木を伐る斧・石を割るつるはし・建てる槌）。持つ間、剣は左の腰に下げ、盾・松明は持たない。 */
  hold?: KnWork;
  /** 道具の柄の向き（手から先へ）と、斧の刃の向き。左手の道具の向き（火ばさみ・弓）。 */
  tool?: V3; blade?: V3; toolL?: V3;
  /** 手にした薬草・穂の束、鐘の綱を握る所（住民の Rig と同じ）。 */
  herb?: V3; sheaf?: V3; rope?: V3;
  /** 肘の位置（決めなければ肩と手の間から求める。祈りで手を合わせる時など）。 */
  elbowR?: V3; elbowL?: V3;
  /** 胴を前へ倒す角度と、ひねる角度（住民の Rig と同じ。帯から下と兜は回さない）。 */
  lean?: number; twist?: number;
}

/**
 * 高い所の姿（§36）。手の高さは住民の弓・石の姿（resgear.ts の rigHold）に、騎士の肩の高さ（住民より 2.8 高い）を足した物。
 * 梯子は台の方を向き、両手で梯子を握って手と反対の足を代わる代わる上げる（住民の rigClimb と同じ考え）。
 */
function rigAloft(pose: KnPose, f: number): Rig {
  // のけぞる：弓・石を持って立つ姿から、上体を後ろへ反らし、体を沈めて両手を後ろ上へ跳ね上げる（住民ののけぞりと同じ）。
  if (pose === 'bowHurt' || pose === 'stoneHurt') {
    const g = rigAloft(pose === 'bowHurt' ? 'bowIdle' : 'stoneIdle', 0);
    // 石は両手で抱えているので、手を左右へ開かずに石ごと跳ね上げる（開くと石が宙に浮く）。
    const spread = g.stone ? 0 : 1.6;
    const back = (h: V3, side: number): V3 => [h[0] + side * spread, h[1] - 1.8, h[2] + 2.4];
    return {
      ...g, bob: 1, lean: (g.lean ?? 0) - 0.24, stride: [-1.2, 0.8], sway: -0.4,
      handR: back(g.handR, -1), handL: back(g.handL, 1), ...(g.stone ? { stone: back(g.stone, 0) } : {}),
    };
  }
  const Z = 2.8;
  const up = (v: V3): V3 => [v[0], v[1], v[2] + Z];
  const r: Rig = {
    bob: 0, stride: [0, 0], lift: [0, 0], handR: [-4.6, 1, 13.5], sword: [0, 0, -1], handL: [4.6, 0.6, 15],
    shieldN: [1, 0, 0], block: false, sway: 0.2, item: 'none',
  };
  if (pose === 'climb') {
    const s = [1, 0, -1, 0][f], shz = 22 - 0.8;
    const hand = (k: number, side: number): V3 => [side * 4.4, 2.8, shz + 3.6 + k * 2];
    const elbow = (k: number, side: number): V3 => lerp3([side * 5.6, 1.4, shz - 1.4], [side * 4.8, 1.3, shz + 2.8], (k + 1) / 2);
    r.bob = 0.4; r.stride = [1.6, 1.6]; r.lift = [s < 0 ? 3.6 : s ? 0 : 1.8, s > 0 ? 3.6 : s ? 0 : 1.8];
    r.handR = hand(s, -1); r.handL = hand(-s, 1); r.elbowR = elbow(s, -1); r.elbowL = elbow(-s, 1);
    return r;
  }
  if (pose === 'bowIdle' || pose === 'bowWalk' || pose === 'aim') {
    r.item = 'bow';
    r.handL = up([4.6, 0.4, 12.2]); r.toolL = [0, 0, 1]; r.belly = [1, 0.3, 0];
    if (pose === 'bowWalk') {
      const walk = rigOf('shield', 'walk', f);
      r.stride = walk.stride; r.lift = walk.lift; r.bob = walk.bob; r.sway = walk.sway;
      r.handR = walk.handR; r.handL = walk.handL;
    }
    const aim = () => { r.handL = up([2.4, 6.7, 17.3]); r.toolL = norm([0.5, 0, 1]); r.belly = [0.45, 1, 0]; r.handR = up([-0.6, 1.9, 17.8]); r.elbowR = up([-4.5, -0.3, 18.2]); };
    if (pose === 'aim') {
      if (f === 0) { r.handL = up([3.0, 5.2, 16.4]); r.toolL = norm([0.4, 0.05, 1]); r.belly = [0.45, 1, 0]; r.handR = up([0.2, 5.0, 16.6]); }
      if (f === 1) { aim(); r.drawn = true; }
      if (f === 2) { aim(); r.handR = up([-3.0, -2.2, 18.4]); r.elbowR = up([-4.8, 0.4, 16.8]); }
      if (f === 3) { r.handL = up([3.4, 4.0, 15.0]); r.toolL = norm([0.1, 0.2, 1]); r.belly = [0.5, 1, 0]; r.handR = up([-4.0, 0.6, 13.6]); }
    }
    return r;
  }
  r.item = 'stone';
  const hold = () => { r.handR = up([-2.2, 3.4, 14.4]); r.handL = up([2.2, 3.4, 14.4]); r.stone = up([0, 3.8, 15.0]); };
  if (pose === 'stoneIdle') { hold(); return r; }
  if (f === 0) { r.handR = up([-1.9, 0.2, 24.3]); r.handL = up([1.9, 0.2, 24.3]); r.stone = up([0, 0.2, 25.9]); r.elbowR = up([-4.2, 0.2, 21.4]); r.elbowL = up([4.2, 0.2, 21.4]); }
  if (f === 1) { r.handR = up([-1.7, 5.8, 16.5]); r.handL = up([1.7, 5.8, 16.5]); r.bob = 0.5; }
  if (f === 2) { r.handR = up([-1.9, 5.2, 13.5]); r.handL = up([1.9, 5.2, 13.5]); r.bob = 0.8; }
  if (f === 3) { r.handR = up([-3.2, 2.6, 14.3]); r.handL = up([3.2, 2.6, 14.3]); }
  return r;
}

/** 騎士の手作業で手にする物（住民の Hold のうち、主人公の手作業で使う物）。 */
export type KnWork = Exclude<Hold, 'bow' | 'stone' | 'knife'>;

/** 深手の騎士（§40）：体を沈め、剣先を地へ垂らし、盾を下げる。 */
function sagged(off: Off, g: Rig): Rig {
  if (off === 'both') return { ...g, bob: g.bob + 1.1, handR: add(g.handR, [0, 0, -1.6]), handL: add(g.handL, [0, 0, -1.6]) };
  return {
    ...g, bob: g.bob + 1.1,
    handR: [g.handR[0], g.handR[1] - 0.4, g.handR[2] - 1.6], sword: [-0.15, 0.25, -0.96],
    // 松明は炎の位置（knFlame）と合わせるため下げない。
    handL: off === 'torch' ? g.handL : [g.handL[0] - 0.4, g.handL[1] - 0.6, g.handL[2] - 2.2],
  };
}

export function rigOf(off: Off, pose: KnPose, f: number): Rig {
  if (aloftPose(pose)) return rigAloft(pose, f);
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
    // 連撃の二段目（§44）：振り下ろした低い所から、手首を返して左下から右上へ斬り上げる。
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
    case 'block':
      r.bob = 1;
      r.stride = [1.2, -1.2];
      if (off === 'shield') { r.block = true; r.handL = [1.2, 3.6, 17.5]; r.shieldN = [0.05, 1, 0]; }
      else { r.handR = [-3, 3, 17]; r.sword = [0.55, 0.2, 0.81]; }
      break;
    case 'dodge':
      // 回避（騎士でない主人公と同じ型）。体は敵を向いたまま動くので、跳ぶ向きで姿を分ける（設計書 §5）。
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

/**
 * 攻撃 2 フレーム目の軌跡：振りかぶった姿（1 フレーム目）から打つ姿（2 フレーム目）まで、剣先が通った跡。
 * 前は体の前を水平に薙ぐ決まった形で、剣の動き（頭の上から前へ振り下ろす）と合っていなかった（設計書 §38）。
 */
export function knTrail(pose: KnPose, f: number, gear: KnGear = DEFAULT_GEAR, off: Off = 'shield'): { p: V3; w: number }[] | null {
  if (!pose.startsWith('attack') || f !== 1) return null;
  const a = rigOf(off, pose, 0), b = rigOf(off, pose, 1);
  return swingTrail(a.handR, a.sword, b.handR, b.sword, bladeLen(gear, off) + 0.6, pose === 'attack3' ? 6.6 : 3.8); // 剣先（刃の長さの少し先）。三段目の薙ぎは太く（§44）
}

/** 剣の段ごとの刃の長さ（ドット絵と同じく段ごとに 2 ずつ。既定の剣 1 で 12）。 */
function bladeLen(gear: KnGear, off: Off = 'shield'): number {
  if (off === 'both') return 14;
  return 10 + Math.max(0, Math.min(2, gear.sword)) * 2;
}

/**
 * 手作業の姿（住民と同じ 4 フレーム・同じ拍子）：住民の大人の男の働く姿（resident.ts の workRig）を、騎士の体の大きさへリターゲットする。
 * 手の位置は、肩からの隔たりを腕の長さの比で伸ばす（騎士は背が高く腕が長い）。しゃがみは体の沈みに、前への倒れとひねりはそのまま。
 */
export function rigWork(hold: KnWork, f: number): Rig {
  const rr = workRig({ ...WORKER, hold }, f);
  const bob = rr.crouch * 1.15, lean = rr.lean, tw = rr.twist ?? 0;
  // 住民の肩（resident.ts の build：腰 11・肩の付け根 18.4）と、騎士の肩（腰 12・肩の付け根 21.2）。
  const resSh = (side: number) => yawRot([side * 3.9, 0, 18.4 - rr.crouch], [0, 0, 11 - rr.crouch], lean, tw);
  const knSh = (side: number) => yawRot([side * 3.9, 0, 21.2 - bob], [0, 0, 12 - bob], lean, tw);
  // 右手（柄の頭の側）を右肩を基準にリターゲットし、両手で握る道具の左手は柄に沿って同じ比で下げる（左肩を基準にリターゲットすると、肩幅の差だけ柄から外れる）。
  // ほかの物（片手で振る槌・鍬・小刀、手を合わせる・かざす、綱を握る）は、左手も左肩を基準にリターゲットする。
  // 手に付いた物（薬草・穂の束・綱）は、握る手からの隔たりを同じ比で伸ばす。
  const map = (h: V3, side: number): V3 => add(knSh(side), scale(sub(h, resSh(side)), ARM_K));
  const handR = map(rr.handR, -1);
  const gap = Math.hypot(...sub(rr.handR, rr.handL)) * ARM_K;
  const handL = hold === 'axe' || hold === 'pick' ? add(handR, scale(norm(rr.tool), -gap)) : map(rr.handL, 1);
  const near = (p: V3 | undefined, from: V3, to: V3): V3 | undefined => (p ? add(to, scale(sub(p, from), ARM_K)) : undefined);
  return {
    bob, stride: [rr.stride[0] * 1.15, rr.stride[1] * 1.15], lift: [0, 0],
    handR, handL, sword: [0, 0, -1], shieldN: [0.45, 0.89, 0], block: false, sway: 0.2,
    hold, tool: rr.tool, blade: rr.blade, toolL: rr.toolL, lean, twist: tw,
    herb: near(rr.herb, rr.handR, handR), sheaf: near(rr.sheaf, rr.handL, handL),
    rope: rr.rope ? lerp3(handR, handL, 0.5) : undefined,
    elbowR: rr.elbowR && map(rr.elbowR, -1), elbowL: rr.elbowL && map(rr.elbowL, 1),
  };
}
const WORKER = { sex: 'm', age: 'adult', job: 'gatherer', hair: 0, skin: 0, cloth: 0 } as const;
const ARM_K = 1.2; // 騎士の腕の長さ ÷ 住民の腕の長さ

/** 働く姿の「打つ」フレームの軌跡：振り上げ切った姿から打つ姿まで、道具の頭が通った跡。 */
export function knWorkTrail(hold: KnWork, f: number): { p: V3; w: number }[] | null {
  if (f !== 2 || !(hold in TOOL_TIP)) return null;
  const a = rigWork(hold, 1), b = rigWork(hold, 2);
  return swingTrail(a.handR, a.tool!, b.handR, b.tool!, TOOL_TIP[hold]!, 3.2);
}
/** 手から道具の頭の先までの長さ（resgear の axeTool・pickTool・hammerTool）。 */
/** 振る道具だけ（祈る・手当て・摘む・刈る・綱・小刀には軌跡を描かない。住民と同じ）。 */
const TOOL_TIP: Partial<Record<KnWork, number>> = { axe: 7.6, pick: 7.2, hammer: 5.4, hoe: 8.2, smith: 5.8 };

/** 松明の炎の根元（立体の座標）。 */
export function knFlame(off: Off, pose: KnPose, f: number): V3 | null {
  if (off !== 'torch' || pose === 'down' || aloftPose(pose)) return null;
  const g = rigOf(off, pose, f);
  return add(g.handL, [0, 0.2, 4.6]);
}

const cache = new Map<string, Model>();
/** 武具の段（ドット絵の KnightGearLook と同じ。剣 0..2・鎧 0..2）。 */
export interface KnGear { sword: number; armor: number }
const DEFAULT_GEAR: KnGear = { sword: 1, armor: 0 };

export function knight(off: Off, pose: KnPose, f: number, r = 1, gear: KnGear = DEFAULT_GEAR, hurt = false): Model {
  const s = Math.max(0, Math.min(2, gear.sword)), a = Math.max(0, Math.min(2, gear.armor));
  const key = `${off}:${pose}:${f}:${r}:${s}${a}${hurt ? 'w' : ''}`;
  let m = cache.get(key);
  if (!m) {
    const bl = bladeLen(gear, off);
    // 倒れ：剣を脚に沿わせ、盾の面を前へ向けた立ち姿を、仰向けに寝かせる（剣が体から突き出さないように）。
    m = pose === 'down' ? laid(build('shield', { ...rigOf('shield', 'idle', 0), handR: [-4.6, 0.6, 13.5], sword: [0, 0.08, -1], handL: [4.6, 1.8, 15], shieldN: [0.15, 1, 0] }, r, 0, bl), 14) : build(off, hurt ? sagged(off, rigOf(off, pose, f)) : rigOf(off, pose, f), r, f, bl);
    // 遺物は鍛冶の段が 0 でも、大剣の刃は鋼の色で描く。
    const blade = off === 'both' && !aloftPose(pose) ? 2 : s;
    if (blade !== 1 || a !== 0) m = geared(m, blade, a);
    cache.set(key, m);
  }
  return m;
}

/** 木を伐る・石を割る・建てる騎士（f は住民と同じ働く姿の 4 フレーム）。 */
export function knightWork(hold: KnWork, f: number, gear: KnGear = DEFAULT_GEAR, r = 1): Model {
  const s = Math.max(0, Math.min(2, gear.sword)), a = Math.max(0, Math.min(2, gear.armor));
  const key = `work:${hold}:${f}:${r}:${s}${a}`;
  let m = cache.get(key);
  if (!m) {
    m = build('shield', rigWork(hold, f), r, f, bladeLen(gear));
    if (s !== 1 || a !== 0) m = geared(m, s, a);
    cache.set(key, m);
  }
  return m;
}

/**
 * 地面に立てた松明（木を伐る・石を割る間。game/body.ts の plantedTorch）：手に持つ松明と同じ柄と焦げた頭を、少し傾けて地に挿す。
 * 炎の根元は PLANTED_FLAME（灯りの高さ PLANTED_Z と同じ。game/constants.ts）。
 */
export function plantedTorch(r = 1): Model {
  const key = `planted:${r}`;
  let m = cache.get(key);
  if (!m) {
    m = new Model(r, MATS, 3, 14);
    const top: V3 = [0.5, 0.2, PLANTED_FLAME[2] - 0.6];
    m.cap(Part.ItemL, [0, 0, 0], top, 0.7, (_x, _y, z) => (z > top[2] - 1.6 ? 0x10 : WOOD));
    cache.set(key, m);
  }
  return m;
}
export const PLANTED_FLAME: V3 = [0.55, 0.2, PLANTED_Z];

// 武具の段の色（ドット絵の IRONS・TABS・BLADES）。
const IRONS: Ramp[] = [R(0x5d626e, 0x363944, 0x25272e, 0x17181d), R(0x76818f, 0x46505e, 0x2a313c, 0x181c23), R(0xb0b6c0, 0x6a707c, 0x3c414a, 0x22252b)];
const TABS: Ramp[] = [R(0x5e2a24, 0x43201d, 0x2e1716, 0x1e1010), R(0x5e2a24, 0x43201d, 0x2e1716, 0x1e1010), R(0x8a3027, 0x64221d, 0x431815, 0x2a0f0d)];
const BLADES: [number, number, number][] = [[0xb4b1a6, 0x8a877e, 0x615e57], [0xf6f3e8, 0xbdbab0, 0x7d7a72], [0xfffdf4, 0xdcd9cf, 0x9a978e]];
const MAIL = 16;
const lighter = (c: Ramp): Ramp => c.map((v) => mix(v, 0xefe6d0, 0.08)) as Ramp;

/** 武具の段に合わせて色を替える。鎖帷子（鎧 1）は胴の鉄に細かな目（ドット絵と同じ市松の暗い目）。 */
function geared(src: Model, s: number, a: number): Model {
  const mats = MATS.slice();
  mats[IRON] = { r: IRONS[a] };
  mats[IRON_HI] = { r: lighter(IRONS[a]) };
  mats[TAB] = mats[FIELD] = { r: TABS[a] };
  const [b0, b1, b2] = BLADES[s];
  mats[BLADE] = { r: R(b0, b0, b1, b2) };
  mats[BLADE_TIP] = { r: R(b1, b1, b2, mix(b2, 0x1a120e, 0.3)) };
  const I = IRONS[a];
  mats[MAIL] = { r: R(I[1], I[2], I[3], I[3]) };
  const m = new Model(src.r, mats, src.w / 2 / src.r, src.h / src.r);
  m.mat.set(src.mat); m.thin.set(src.thin); m.part.set(src.part);
  m.features.push(...src.features);
  if (a === 1) {
    for (let i = 0; i < m.mat.length; i++) {
      if (m.mat[i] !== IRON || m.part[i] !== Part.Body) continue;
      const x = i % m.w, y = Math.floor(i / m.w) % m.d, z = Math.floor(i / (m.w * m.d));
      if ((x + y + z) % 2 === 0) m.mat[i] = MAIL;
    }
  }
  return m;
}

function build(off: Off, g: Rig, r: number, f: number, bl = 12): Model {
  const m = new Model(r, MATS, 15, 36);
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

  if (g.item) {
    aloftItems(m, g, waist, bl);
  } else if (g.hold) {
    // 手作業の物（住民と同じ形）。剣は鞘に納めて左の腰に下げ、盾・松明は持たない（松明は地面に立てる。描画側が別に描く）。
    const t = g.tool!;
    switch (g.hold) {
      case 'axe': axeTool(m, g.handR, t, g.blade, KN_TOOL); break;
      case 'pick': pickTool(m, g.handR, t, KN_TOOL); break;
      case 'hammer': hammerTool(m, g.handR, t, false, KN_TOOL); break;
      case 'hoe': hoeTool(m, g.handR, t, KN_TOOL); break;
      case 'smith': hammerTool(m, g.handR, t, true, KN_TOOL); tongsTool(m, g.handL, g.toolL ?? [0, 0, -1], KN_TOOL); break;
      case 'butcher': knifeTool(m, g.handR, t, KN_TOOL); break;
      case 'pluck': if (g.herb) herbTool(m, g.herb, KN_TOOL); break;
      case 'reap': if (g.herb) sheafTool(m, g.herb, 0.8, KN_TOOL); if (g.sheaf) sheafTool(m, g.sheaf, 1.2, KN_TOOL); break;
      case 'rope': if (g.rope) ropeTool(m, g.rope, KN_TOOL); break;
      default: break; // 手当て・祈りは素手
    }
    const hilt = T([2.9, 0.4, waist + 0.6]), down = norm(sub(T([3.3, -1.4, waist - 9]), hilt));
    m.cap(Part.Extra, add(hilt, scale(down, -1.6)), hilt, 0.5, IRON);
    m.ell(Part.Extra, add(hilt, scale(down, -1.9)), 0.65, 0.65, 0.65, GOLD);
    const ac = norm(cross(down, [0, 1, 0]));
    m.cap(Part.Extra, add(hilt, scale(ac, -1.6)), add(hilt, scale(ac, 1.6)), 0.5, GOLD);
    m.cap(Part.Extra, add(hilt, scale(down, 0.5)), add(hilt, scale(down, bl * 0.9)), 0.7, LEATHER, true);
  } else {
  // 剣：金の柄頭・鉄の握り・金の鍔・長く明るい刃（先は一段暗い）。
  const sd = norm(g.sword), grip = off === 'both' ? 3.6 : 1.7;
  m.cap(Part.ItemR, add(g.handR, scale(sd, -grip)), g.handR, 0.55, IRON);
  m.ell(Part.ItemR, add(g.handR, scale(sd, -grip - 0.3)), 0.7, 0.7, 0.7, GOLD);
  const gc = add(g.handR, scale(sd, 1.1));
  const across = norm(cross(sd, Math.abs(sd[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
  m.cap(Part.ItemR, add(gc, scale(across, -2.1)), add(gc, scale(across, 2.1)), 0.55, GOLD);
  m.cap(Part.ItemR, add(gc, scale(sd, 0.6)), add(gc, scale(sd, bl)), off === 'both' ? 1.05 : 0.72, (_x, _y, _z, t) => (t > 0.62 ? BLADE_TIP : BLADE), true);

  }

  if (g.item || g.hold) {
    // 高い所の物や、道具を両手で握る間は、盾も松明も持たない。
  } else if (off === 'shield') {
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

/**
 * 高い所で手にする物（§36）：剣は鞘に納めて左の腰に下げ、盾・松明は持たない。弓は左手で握り（引けば弦を右手まで引いて矢をつがえる）、
 * 石は両手で抱える。弓の形は住民の弓（resgear.ts）と同じ。
 */
function aloftItems(m: Model, g: Rig, waist: number, bl: number): void {
  // 鞘の剣：左の腰から斜め後ろへ下がる。
  const hilt: V3 = [3.0, 0.6, waist + 0.6], dn = norm([0.25, -0.45, -1]);
  m.ell(Part.Extra, add(hilt, [0, 0, 1.6]), 0.6, 0.6, 0.6, GOLD);
  m.cap(Part.Extra, add(hilt, [0, 0, 1.2]), hilt, 0.5, IRON);
  m.cap(Part.Extra, hilt, add(hilt, scale(dn, bl * 0.8)), 0.65, LEATHER);
  if (g.item === 'stone' && g.stone) {
    m.ell(Part.ItemR, g.stone, 1.9, 1.7, 1.5, STONE);
    return;
  }
  if (g.item !== 'bow') return;
  const up = norm(g.toolL ?? [0, 0, 1]);
  let b = g.belly ?? [0, 1, 0];
  b = norm(add(b, scale(up, -dot(b, up))));
  const grip = add(g.handL, scale(b, g.drawn || dot(b, [0, 1, 0]) > 0.9 ? 0 : 0.95)), L = 7.2, B = 1.5;
  const at = (t: number): V3 => add(grip, add(scale(up, t * L), scale(b, -B * t * t)));
  const N = 12;
  for (let i = 0; i < N; i++) {
    const t0 = -1 + (2 * i) / N, t1 = -1 + (2 * (i + 1)) / N;
    m.cap(Part.ItemL, at(t0), at(t1), 0.74 - Math.abs((t0 + t1) / 2) * 0.2, BOW_WOOD, true);
  }
  const lo = at(-1), hi = at(1);
  if (g.drawn) {
    const nock = add(g.handR, [0.2, 0.3, 0]);
    m.cap(Part.ItemL, lo, nock, 0.32, STRING, true);
    m.cap(Part.ItemL, hi, nock, 0.32, STRING, true);
    const dir = norm(add(grip, scale(nock, -1))), tip = add(grip, scale(dir, 2.0));
    m.cap(Part.ItemR, nock, tip, 0.4, WOOD, true);
    m.ell(Part.ItemR, tip, 0.55, 0.55, 0.55, BLADE_TIP);
    m.cap(Part.ItemR, add(nock, scale(dir, 0.3)), add(nock, scale(dir, 1.5)), 0.55, PLUME);
  } else m.cap(Part.ItemL, lo, hi, 0.32, STRING, true);
}

MATS[0x10] = { r: R(0x45321f, 0x2e2215, 0x2e2215, 0x1e160e) }; // 松明の焦げた頭
// 斧・つるはしの鉄（住民の道具と同じ色。resmats.ts）。騎士の鎧の鉄とは別の番号に置き、武具の段で色が替わらないようにする。
const TOOL_IRON = 0x13, TOOL_IRON_D = 0x14, TOOL_STEEL = 0x15;
MATS[TOOL_IRON] = { r: ramp(0x686a70, 0.3, 0.36) };
MATS[TOOL_IRON_D] = { r: ramp(0x4a4b51, 0.22, 0.3) };
MATS[TOOL_STEEL] = { r: [0xe4e0d4, 0xb2aea4, 0x807c74, 0x58544e] };
// 小刀の握り・薬草・綱・穂・焼けた鉄（これも住民と同じ色）。
const TOOL_LEATHER_D = 0x16, TOOL_HERB = 0x17, TOOL_ROPE = 0x18, TOOL_ROPE_D = 0x19, TOOL_STRAW = 0x1a, TOOL_STRAW_D = 0x1b, TOOL_HOT = 0x1c;
MATS[TOOL_LEATHER_D] = { r: ramp(mix(0x6a4a2f, 0x1a120e, 0.3)) };
MATS[TOOL_HERB] = { r: ramp(mix(0x5b6e40, 0xc8d890, 0.25), 0.2, 0.3) };
MATS[TOOL_ROPE] = { r: ramp(0x8c8064) };
MATS[TOOL_ROPE_D] = { r: ramp(mix(0x8c8064, 0x1a120e, 0.3)) };
MATS[TOOL_STRAW] = { r: ramp(0xae955c, 0.25, 0.3) };
MATS[TOOL_STRAW_D] = { r: ramp(0x8c7646, 0.2, 0.3) };
MATS[TOOL_HOT] = { r: ramp(0xd8662c), flat: 0xd8662c, glow: true };
const KN_TOOL: ToolMats = {
  wood: WOOD, iron: TOOL_IRON, ironD: TOOL_IRON_D, steel: TOOL_STEEL,
  leatherD: TOOL_LEATHER_D, herb: TOOL_HERB, rope: TOOL_ROPE, ropeD: TOOL_ROPE_D, straw: TOOL_STRAW, strawD: TOOL_STRAW_D, hot: TOOL_HOT,
};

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
/** 腰より上の点を、ひねって（肩でいっぱいに）から倒す（rigWork で肩の位置を求める）。 */
function yawRot(p: V3, pivot: V3, lean: number, tw: number): V3 { return rotX(yaw(p, tw), pivot, lean); }

/**
 * 騎士の亡骸（ドット絵の knightCorpseSprite）：倒れの姿の立体を、亡骸の色（錆びた茶の鎧・色の抜けた陣羽織と飾り布・
 * 茶ばんだ刃。前のドット絵の CORPSE_PAL）に替える。色の灰への寄せ（#6c6a64 へ 2 割 2 分）は焼く時の tint。
 */
export function knightCorpse(r = 1): Model {
  const key = `corpse:${r}`;
  let m = cache.get(key);
  if (!m) {
    const src = knight('shield', 'down', 0, r);
    const mats = MATS.slice();
    mats[IRON] = { r: R(0x6c5a4c, 0x4a3c33, 0x352b25, 0x221c18) };
    mats[IRON_HI] = { r: R(0x7a6656, 0x5a4a3e, 0x3e3229, 0x28201a) };
    mats[TAB] = { r: R(0x4a3a34, 0x3a2e2a, 0x2a2220, 0x1c1715) }; // 盾の面・縁・十字は替えない（ドット絵も盾は騎士のまま）
    mats[PLUME] = { r: R(0x6a5a50, 0x544840, 0x3e3530, 0x2a2420) };
    mats[BLADE] = { r: R(0x8c7a66, 0x8c7a66, 0x6e5e4e, 0x4e4238) };
    mats[BLADE_TIP] = { r: R(0x6e5e4e, 0x6e5e4e, 0x4e4238, 0x3a3029) };
    m = new Model(src.r, mats, src.w / 2 / src.r, src.h / src.r);
    m.mat.set(src.mat); m.thin.set(src.thin); m.part.set(src.part);
    m.features.push(...src.features);
    cache.set(key, m);
  }
  return m;
}

/**
 * 死せる騎士（行方知れずの騎士の成れの果て。ドット絵の deadKnightSprite・DEAD_PAL）：騎士の立体を、黒ずんだ鉄・色の抜けた
 * 陣羽織・暗い外套の色に替え、鎧に錆の斑、外套と陣羽織に破れ、羽根飾りは根元だけ残して折り、目の切れ込みの両端に
 * 緑に灯る目を置く。盾の縁は鉄、印は褪せる。姿は騎士と同じ（構え＝受ける・よろめき＝怯む）。
 * gear は集落の騎士が弔われずに起き上がった時に、亡骸と共にあった剣と鎧の段：段の色と鎖帷子の目を残したまま黒ずませ、
 * 錆と破れを重ねる（行方知れずの騎士と見分けられ、自分たちの騎士だと分かる。強さは変えない）。
 */
export type DkPose = 'walk' | 'attack' | 'guard' | 'stagger' | 'down';
export function deadKnight(pose: DkPose, f: number, r = 1, gear?: KnGear): Model {
  const s = gear ? Math.max(0, Math.min(2, gear.sword)) : 1, a = gear ? Math.max(0, Math.min(2, gear.armor)) : 0;
  const key = `dead:${pose}:${f}:${r}:${gear ? `${s}${a}` : ''}`;
  let m = cache.get(key);
  if (m) return m;
  const kp: KnPose = pose === 'guard' ? 'block' : pose === 'stagger' ? 'hurt' : pose;
  const g = kp === 'down' ? { ...rigOf('shield', 'idle', 0), handR: [-4.6, 0.6, 13.5] as V3, sword: [0, 0.08, -1] as V3, handL: [4.6, 1.8, 15] as V3, shieldN: [0.15, 1, 0] as V3 } : rigOf('shield', kp, f);
  const src = gear ? geared(build('shield', g, r, f, bladeLen(gear)), s, a) : build('shield', g, r, f);
  const helmB = 23.6 - g.bob;
  const mats = src.mats.slice();
  if (gear) {
    // 段の色のまま、土に汚れて黒ずむ。
    const dull = (k: number, to: number, t: number) => { mats[k] = { r: mats[k].r.map((v) => mix(v, to, t)) as Ramp }; };
    for (const k of [IRON, IRON_HI, MAIL]) dull(k, 0x2a2622, 0.35);
    dull(TAB, 0x1e1614, 0.35); mats[FIELD] = mats[TAB];
    dull(BLADE, 0x4c4943, 0.35); dull(BLADE_TIP, 0x34322e, 0.35);
  } else {
    mats[IRON] = { r: R(0x5e5a55, 0x3b3835, 0x282624, 0x191817) };
    mats[IRON_HI] = { r: R(0x6c6862, 0x4a4743, 0x302e2b, 0x1e1d1b) };
    mats[TAB] = mats[FIELD] = { r: R(0x4a2e29, 0x36231f, 0x261917, 0x191110) };
    mats[BLADE] = { r: R(0x8e8a80, 0x8e8a80, 0x6a665e, 0x4c4943) };
    mats[BLADE_TIP] = { r: R(0x6a665e, 0x6a665e, 0x4c4943, 0x34322e) };
  }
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
    if (mt === PLUME && (y < -1.4 || z < helmB + 4.6)) m.mat[i] = 0; // 折れた羽根飾り：根元だけ
  }
  m.features.push(...src.features);
  if (kp !== 'down') {
    m.cap(Part.Extra, [0, -1.3, helmB + 5.5], [0.4, -1.9, helmB + 4.2], 0.6, PLUME); // 一房だけ垂れた残り
    // 目の光は焼く時の 1 ピクセルだけ（兜に塗ると、向きの判定を通らず、斜め後ろから兜の後ろに光って見えた）。
    for (const x of [-1.5, 1.5]) m.feature([x, 2.3, helmB + 3], [0, 1, 0], DK_EYE, false);
  }
  if (kp === 'down') { const d = laid(m, 14); cache.set(key, d); return d; }
  cache.set(key, m);
  return m;
}
const DK_RUST = 0x11, DK_EYE = 0x12;
