// 主人公。骨組み（姿 × 武器の構え）は六つの出自で共通にし、体・頭・外套を出自ごとに作り分ける（設計書「主人公」）。
// 得物を替えても誰かが分かるように、出自の輪郭（頭と肩と裾）は武器にも鎧にも隠さず、鎧と兜の種類はその上へ足す。
import { STEP_DISTANCE, STRIDE_FRAMES } from '../../game/gait';
import { TECHNIQUES, technique, handFree, type Technique } from './techniques';
import { BACKSWING, backswing, type Backswing } from './backswing';
import { STROKES, stroke, type StrokePose } from './strokes';
import { Model, Part, add, hsh, laid, lerp3, type Mat, type Ramp, type V3 } from './kit';
import { ARM_MATS, ARMS, S, arm, cross, dot, mul, norm, shield, stringOf } from './arms';
import type { Family } from '../../game/types';
import type { OriginId } from '../../game/origins';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
/** 体の素材（32 から）。出自ごとに色を替えて使う。 */
const PLATE = 32, LIT = 33, MAIN = 34, MAIN2 = 35, CAPE = 36, ACC = 37, SKIN = 38, HAIR = 39, LEATHER = 40, MAILM = 41, VOID = 42, EYE = 43, TRIM = 44, FUR = 45, FUR2 = 46, GLASS1 = 47, GLASS2 = 48, GLASS3 = 49, STRING = 50, LAMP = 51, ARMOR = 52, ARMOR_HI = 53, GLOVE = 54, BOOT = 55;

export interface Gear { /** 武器の形（arms.ts の名）。 */ arm: string; fam: Family; tier: number; /** 頭と体の装備の種類と等級。 */ head: 'none' | 'helm' | 'hood'; headTier: number; body: 'none' | 'mail' | 'leather' | 'robe'; bodyTier: number; hands: number; feet: number; helm?: string; coat?: string; gloves?: string; boots?: string }
export type Pose = Technique | Backswing | StrokePose | 'regrip' | 'idle' | 'walk' | 'back' | 'left' | 'right' | 'attack' | 'attack2' | 'attack3' | 'chop' | 'cast' | 'cast2' | 'shoot' | 'block' | 'dodge' | 'charge' | 'drink' | 'hurt' | 'down' | 'kneel';
/** 姿ごとの枚数。打つ姿は 0 溜め・1 当たる瞬間・2 振り抜き・3 戻り。 */
export const POSE_N: Readonly<Record<Pose, number>> = { ...STROKES, ...TECHNIQUES, ...BACKSWING, regrip: 4, idle: 2, walk: STRIDE_FRAMES, back: STRIDE_FRAMES, left: STRIDE_FRAMES, right: STRIDE_FRAMES, attack: 4, attack2: 4, attack3: 4, chop: 4, cast: 4, cast2: 4, shoot: 4, block: 1, dodge: 2, charge: 6, drink: 1, hurt: 1, down: 1, kneel: 1 };

export interface Rig { drop: number; lean: number; twist: number; footR: V3; footL: V3; handR: V3; handL: V3; dir: V3; edge: V3; face: V3; sway: number; pull: number }

/** 構え。系統ごとに、手の位置と得物の向きから違える。 */
export function rigOf(fam: Family, pose: Pose, f: number): Rig {
  const two = fam === 'great' || fam === 'spear' || fam === 'mace';
  const g: Rig = { drop: 0.6, lean: 0.06, twist: 0, footR: [-2.4, -1.4, 0], footL: [2.4, 1.8, 0], handR: [-6, 2.4, 14], handL: [5.4, 3, 16], dir: [-0.25, 0.75, -0.55], edge: [0, 0.6, 0.8], face: [0.35, 0.94, 0], sway: 0.4, pull: 0 };
  if (fam === 'sword') { g.handR = [-6.4, 2.8, 14.6]; g.handL = [3.9, 5, 16.8]; g.face = [0.08, 1, 0.04]; g.dir = [-0.55, 0.42, 0.72]; g.edge = [-0.3, 0.8, 0]; }
  if (fam === 'great') { g.handR = [-3.4, 4.6, 15]; g.dir = [-0.55, 0.1, 0.83]; g.edge = [-0.5, 0.8, 0]; g.footR = [-3, -2, 0]; g.footL = [3, 2.4, 0]; }
  if (fam === 'mace') { g.handR = [-3.6, 4.4, 14.4]; g.dir = [-0.62, -0.2, 0.76]; g.edge = [-0.3, 0.9, 0.3]; }
  if (fam === 'spear') { g.handR = [-7.2, 1.8, 14.45]; g.dir = [-0.2, 0.16, 0.96]; g.edge = [0.8, 0.4, 0]; g.twist = -0.2; }
  if (fam === 'bow') { g.handL = [6, 4, 15.4]; g.handR = [-5, 1.4, 14]; g.dir = [0.3, 0.12, 0.95]; g.edge = [0.35, 0.94, 0]; g.twist = -0.15; }
  if (fam === 'rite') { g.handR = [-6.4, 3.4, 16]; g.dir = [-0.04, 0.1, 0.99]; g.edge = [0.5, 0.86, 0]; g.handL = [3.6, 4.8, 17.4]; }
  switch (pose) {
    case 'regrip': {
      // 新しい得物の重さを腰で受ける。槍は穂先から、槌は石突きから起こす。
      const k = [1, 0.74, 0.31, 0][f], weight = fam === 'great' || fam === 'mace';
      g.drop += k * (weight ? 1.9 : 0.9);
      g.lean += k * (weight ? 0.17 : 0.07);
      g.sway += [1.2, 1.7, 0.9, 0][f];
      switch (fam) {
        case 'sword':
          g.handR = lerp3(g.handR, [-4, 0, 12.4], k); g.dir = lerp3(g.dir, [-0.75, 0.55, -0.23], k);
          g.handL = lerp3(g.handL, [2, 6.8, 18], k); g.twist += 0.23 * k;
          break;
        case 'great':
          g.handR = lerp3(g.handR, [-1.7, 5.2, 12.9], k); g.dir = lerp3(g.dir, [-0.8, 0.56, 0.1], k);
          g.twist -= 0.46 * k;
          break;
        case 'spear':
          g.handR = lerp3(g.handR, [-5, -1.2, 13.8], k); g.dir = lerp3(g.dir, [0.49, 0.86, 0.14], k);
          g.twist += 0.63 * k;
          break;
        case 'mace':
          g.handR = lerp3(g.handR, [-4.2, 3.4, 12], k); g.dir = lerp3(g.dir, [0.22, 0.93, 0.33], k);
          g.twist += 0.25 * k;
          break;
        case 'bow':
          g.handL = lerp3(g.handL, [3.8, 7.1, 12.7], k); g.dir = lerp3(g.dir, [0.86, -0.13, 0.41], k);
          g.handR = lerp3(g.handR, [-6.6, -1.8, 17.6], k); g.twist += 0.5 * k;
          break;
        case 'rite':
          g.handR = lerp3(g.handR, [-5, 5.1, 19], k); g.dir = lerp3(g.dir, [0.23, 0.48, 0.84], k);
          g.handL = lerp3(g.handL, [0.7, 4, 16.8], k); g.twist -= 0.38 * k;
          break;
      }
      break;
    }
    case 'idle': g.drop += f % 2 ? 0.5 : 0; g.sway = f % 2 ? 0.7 : 0.3; break;
    case 'walk': case 'back': case 'left': case 'right': {
      running(g, fam, pose, f);
      break;
    }
    case 'attack': case 'attack2': case 'attack3': case 'chop': swing(g, fam, pose, f); break;
    case 'cast': // 左手を突き出して力を放つ。得物は脇に立てる
      if (f === 0) { g.handL = [2, 0.6, 20]; g.lean = -0.1; g.twist = 0.4; g.drop = 1.2; } else if (f === 1) { g.handL = [2.4, 10, 20]; g.lean = 0.2; g.twist = -0.3; g.footL = [2.6, 4.4, 0]; g.footR = [-2.6, -3, 0]; g.sway = 1.8; } else { g.handL = [3, 8, 18]; g.lean = 0.12; g.twist = -0.15; g.footL = [2.6, 3.6, 0]; }
      if (fam === 'rite') { const k = [[-5.4, 1, 22, 0.1, -0.35, 0.93], [-3, 8, 20, 0.2, 0.86, 0.46], [-4, 7, 18, 0.1, 0.7, 0.7], [-6, 4.6, 16.6, 0, 0.3, 0.95]][Math.min(3, f)]; g.handR = [k[0], k[1], k[2]]; g.dir = [k[3], k[4], k[5]]; g.handL = f === 1 ? [4, 6, 21] : g.handL; } else if (two) { g.handR = [-6, 1.4, 15.6]; g.dir = [-0.3, 0.05, 0.95]; }
      break;
    case 'cast2': // 両手で掲げ、地へ突き立てる
      if (f === 0) { g.handR = [-2.4, 3.4, 27]; g.handL = [2.4, 3.4, 27]; g.dir = [0, 0.1, 0.99]; g.lean = -0.16; g.drop = 0; } else { g.handR = [-2, 6, f === 1 ? 14 : 15]; g.handL = [2, 6, f === 1 ? 15.6 : 16.6]; g.dir = [0, 0.12, 0.99]; g.lean = 0.24; g.drop = f === 1 ? 3 : 2.2; g.footR = [-3.4, -2.6, 0]; g.footL = [3.4, 3, 0]; g.sway = 1.8; }
      break;
    case 'shoot': // 半身に構えて引き、放つ
      g.twist = -0.75; g.footL = [2, 4.4, 0]; g.footR = [-2.4, -3.6, 0]; g.handL = [1.4, 10.6, 21]; g.dir = [0.1, 0.04, 0.99]; g.edge = [0, 1, 0]; g.drop = 1.2;
      if (f === 0) { g.handR = [-1.8, -3.6, 21.4]; g.pull = 1; g.lean = -0.04; } else if (f === 1) { g.handR = [-4.6, -5.4, 22]; g.lean = 0.02; } else { g.handR = [-5, -2.4, 19]; g.handL = [2, 9.6, 19.6]; }
      break;
    case 'block': g.drop = 2; g.lean = 0.14; g.footL = [2.8, 3, 0]; g.footR = [-3, -2.4, 0]; if (fam === 'sword') { g.handL = [1.4, 5.6, 18]; g.face = [0, 1, 0.05]; } else if (fam === 'bow') { g.handL = [3, 6, 17]; } else { g.handR = [-5, 5.4, 18]; g.handL = [5, 5.4, 20]; g.dir = [0.96, 0, 0.26]; g.edge = [0, 1, 0]; } break;
    case 'charge': {
      // 鐙を踏むように身体を低くする。離地、前足が土を噛む瞬間、後ろ足の蹴りまで。
      const j = f % 3, front = f < 3;
      g.drop = [3.4, 1.7, 2.9][j]; g.lean = [0.52, 0.63, 0.56][j]; g.sway = [3.1, 4.6, 3.7][j];
      g.twist = front ? -0.2 : 0.15;
      const foot = (side: number, fore: boolean): V3 => [side * 2.9, fore ? [2.8, 5.5, 5.1][j] : [-4.4, -6.8, -4.2][j], fore ? [0, 2.6, 0][j] : [1.5, 3.2, 4.3][j]];
      g.footL = foot(1, front); g.footR = foot(-1, !front);
      g.handR = [-5.2, 3.6 + j, 12.6]; g.handL = [4.5, 9 - j * 0.35, 16.5];
      g.dir = [-0.29, 0.95, -0.09]; g.edge = [-0.1, 0.03, 1];
      break;
    }
    case 'dodge': g.lean = f ? 0.3 : 0.62; g.drop = f ? 4.4 : 2; g.footL = f ? [3.4, 5, 0] : [2.6, 5.6, 1.6]; g.footR = f ? [-3, -4, 0] : [-2.4, -6, 2.8]; g.handR = [-6.6, -3, 13.4]; g.dir = [-0.3, -0.75, 0.2]; g.handL = [5.4, 3.4, 15]; g.sway = 3.4; break;
    case 'drink': g.handL = [1.6, 4.2, 25.6]; g.lean = -0.14; g.face = [0.8, 0.5, 0.2]; if (two || fam === 'rite') { g.handR = [-6.4, 2.6, 15.6]; g.dir = [-0.05, 0.1, 0.99]; } break;
    case 'hurt': g.lean = -0.34; g.drop = 1.8; g.footR = [-3.2, -4, 0]; g.footL = [3, 2, 0]; g.handR = [-8, 0, 20]; g.dir = [-0.7, 0.3, 0.6]; g.handL = [7.4, 1, 20.4]; g.face = [0.8, 0.3, 0.5]; g.sway = -0.8; break;
    case 'kneel': g.drop = 6; g.lean = 0.3; g.footR = [-3, -4, 0]; g.footL = [3, 3.4, 0]; g.handR = [-3.4, 6, 12]; g.dir = [0, 0.05, -1]; g.handL = [3.6, 4.6, 11]; break;
    default:
      if (pose in TECHNIQUES) technique(g, pose as Technique, f, fam);
      else if (pose in BACKSWING) backswing(g, pose as Backswing, f);
      else if (pose in STROKES) stroke(g, pose as StrokePose, f);
  }
  const gripping = two && !handFree(pose) && (pose !== 'hurl' || f===5) && pose !== 'cast' && pose !== 'drink' && pose !== 'hurt' && pose !== 'cast2' && pose !== 'block';
  if (gripping) g.handL = add(g.handR, mul(norm(g.dir), fam === 'spear' ? 8.4 : fam === 'great' ? 4 : 4.2));
  if (two && (pose === 'cast2' || pose === 'kneel')) g.handL = add(g.handR, mul(norm(g.dir), 3.6));
  if (pose in TECHNIQUES || pose in BACKSWING || pose in STROKES || pose === 'regrip' || pose === 'shoot' || pose === 'chop' || pose.startsWith('attack')) {
    // 右手で弦を引くほど左肩を前へ出す。弓を構えたまま肩だけ逆を向かないようにする。
    if (fam === 'bow' && (pose === 'shoot' || pose in STROKES || g.pull || pose === 'longshot' || pose === 'volley' || pose === 'rain')) g.twist = Math.abs(g.twist);
    if (pose === 'vault') g.twist = -g.twist;
    reach(g, gripping);
  }
  return g;
}
/** 靴底が地面についている間は、胴が進むだけ踵を引く。横歩きでは先に出す脚と引き寄せる脚を分ける。 */
function running(g: Rig, fam: Family, pose: 'walk' | 'back' | 'left' | 'right', f: number): void {
  // 人物の格子は 1 マス = HERO_RES。カメラを回しても靴と地面が同じだけ動く。
  const step = STEP_DISTANCE * 2 / STRIDE_FRAMES / HERO_RES, back = pose === 'back', across = pose === 'left' || pose === 'right';
  const foot = (side: number, i: number): V3 => {
    if (across) {
      const lead = (side < 0) === (pose === 'left');
      const x = lead ? [7.6, 1.6 + step, 1.6, 1.3, 1.4, 2, 4.4, 6.5] : [1.8, 1.6, 1.6 + step, 8.25, 7.3, 5.2, 2.6, 1.5];
      return [side * x[i], side * 2, [0.64, 0, 0, 0.52, 1.35, 2.25, 2.65, 1.67][i]];
    }
    const y = [5.16, step, 0, -step, -7.2, -5.4, -2.1, 2.53][i];
    return [side * (back ? 2.5 : 1.92), back ? -y : y, [1.14, 0, 0, 0, 1.41, 3.6, 4.34, 2.85][i] * (back ? 0.8 : 1)];
  };
  g.footR = foot(-1, f); g.footL = foot(1, (f + 4) % STRIDE_FRAMES);
  const s = Math.sin((f + 1) * Math.PI / 4) * (back ? -1 : 1) * (across ? 0.45 : 1);
  g.drop = [0.18, 0.94, 1.78, 1.14][f % 4] + (across ? 1 : back ? 0.8 : 0);
  g.lean = back ? -0.04 : across ? 0.065 : 0.16;
  g.twist = (g.twist || 0) - s * 0.14 + (pose === 'left' ? -0.1 : pose === 'right' ? 0.15 : 0);
  g.sway = back ? -0.45 : across ? 0.5 : 1.65 + Math.abs(s) * 0.55;
  if (fam === 'sword') {
    g.handR = add(g.handR, [0, -s * 1.6, 0]); g.handL = add(g.handL, [0, s * 0.5, 0]);
  } else {
    g.handR = add(g.handR, [0, -s * 0.78, Math.abs(s) * 0.45]);
    if (fam === 'rite') g.handL = [4.8, 1 + s * 2, 14];
  }
}

/** 系統ごとの三段。溜め・当たる・振り抜き・戻りで、手と刃の通る面を変える。 */
function swing(g: Rig, fam: Family, pose: Pose, f: number): void {
  const n = pose === 'attack' ? 0 : pose === 'attack2' ? 1 : 2, k = Math.min(3, f), hit = k === 1, thr = k === 2;
  g.drop = [1.4, 2, 2, 1][k] + (n === 2 ? 0.8 : 0); g.lean = [-0.1, 0.26, 0.22, 0.1][k] * (n === 2 ? 1.5 : 1); g.sway = [0.2, 2.2, 1.6, 0.6][k];
  g.footL = [2.6, [1, 5, 5, 3][k] + (n === 2 && k ? 1 : 0), 0]; g.footR = [-2.8, [-2, -4, -4, -2][k], 0];
  const set = (h: V3, d: V3, e: V3, tw: number): void => { g.handR = h; g.dir = d; g.edge = e; g.twist = tw; };
  if (fam === 'spear') { // 突き：腰から引いて、柄いっぱいに伸ばす
    const low = n === 1 ? -0.16 : n === 2 ? 0.02 : 0.05;
    if (k === 0) set([-5.6, -6.4 - n, 16 + n], [0.12, 0.99, low], [0, 0, 1], -0.7); else if (hit) { set([-2.6, 7 + n * 1.4, 18.4 - n * 0.6], [0.04, 1, low], [0, 0, 1], 0.45); g.lean = 0.34 + n * 0.06; } else if (thr) set([-3, 5, 17.6], [0.06, 0.99, low + 0.06], [0, 0, 1], 0.3); else set([-4.8, 1, 15.6], [0.2, 0.86, 0.42], [0, -0.6, 0.8], -0.1);
    return;
  }
  if (fam === 'mace') {
    // 槌は柄が短く重みが先端に寄る。肘を体の近くに置き、踏み込んだ膝で受ける。
    g.footR = [-3.8, [-2,-2.8,-2.8,-2][k], 0];
    g.footL = [3.3, [1.7,4.2,4.2,2.9][k], k === 0 && n === 2 ? 1.4 : 0];
    if (!n) {
      if (!k) set([-6,-2,21],[-0.92,-0.2,0.36],[-0.1,0.88,0.14],-0.82);
      else if (hit) set([-2,7,18],[0.12,0.99,-0.01],[0.8,-0.2,0.1],0.02);
      else if (thr) set([3,5,15],[0.9,0.21,-0.25],[0.29,-0.7,-0.26],0.79);
      else set([1,4,15],[0.94,-0.1,-0.26],[0.3,-0.6,-0.39],0.55);
    } else if (n === 1) {
      if (!k) set([4,2,16],[0.94,-0.17,-0.29],[-0.21,0.6,-0.2],0.85);
      else if (hit) set([-1,6,15],[0.07,1,0.11],[-0.91,0,0.29],0.11);
      else if (thr) set([-5,4,20],[-0.9,0.27,0.33],[-0.48,-0.8,0.23],-0.72);
      else set([-5,1,18],[-0.71,0.36,0.54],[-0.3,-0.76,0.39],-0.49);
    } else {
      g.lean = [-0.12,0.31,0.43,0.28][k]; g.drop = [0.4,3.6,4.5,2.6][k];
      if (!k) set([-5,2,26],[-0.42,-0.67,0.67],[0,0.71,0.71],-0.56);
      else if (hit) set([-2,5,14],[0.23,0.73,-0.64],[0,-0.62,-0.86],0.34);
      else if (thr) set([-1,5,14],[0.11,0.81,-0.58],[0,-0.71,-0.74],0.41);
      else set([-4,4,12],[-0.38,0.84,-0.36],[0,-0.62,0.77],-0.18);
    }
    return;
  }
  const heavy = fam === 'great';
  if (n === 0) { // 右上から左下へ
    if (k === 0) set(heavy ? [-3.4, -1.4, 26] : [-5.4, -2.4, 26], [-0.5, -0.68, 0.52], [-0.2, 0.7, 0.7], -0.6); else if (hit) set([-0.6, 8, 17.6], [0.3, 0.92, -0.2], [0.9, 0, -0.4], 0.25); else if (thr) set([4, 5.4, 12.6], [0.86, 0.36, -0.36], [0.3, -0.7, -0.6], 0.7); else set([1.6, 5, 13], [0.5, 0.66, -0.55], [0.3, -0.7, -0.6], 0.3);
  } else if (n === 1) { // 左下から右上へ返す
    if (k === 0) set([4.4, 3, 13], [0.86, -0.3, -0.4], [-0.3, 0.9, 0.2], 0.8); else if (hit) set([-0.4, 8.2, 18.4], [-0.16, 0.95, 0.26], [-0.9, 0, 0.4], 0); else if (thr) set([-6.6, 3.4, 23.4], [-0.86, 0.06, 0.5], [-0.3, -0.8, 0.4], -0.7); else set([-6, 2.8, 18], [-0.6, 0.4, 0.68], [-0.3, -0.8, 0.4], -0.3);
  } else if (heavy || pose === 'chop') { // 頭の上から叩き割る
    if (k === 0) { set([-1.4, -3.4, 29], [0, -0.92, 0.38], [0, 0.4, 0.9], 0); g.lean = -0.3; g.drop = 0.2; } else if (hit) { set([-1, 8.4, 13], [0.04, 0.93, -0.36], [0, -0.3, -0.95], 0); g.lean = 0.55; g.drop = 3.2; } else if (thr) { set([-1, 8, 12.6], [0.04, 0.91, -0.41], [0, -0.3, -0.95], 0); g.lean = 0.52; g.drop = 3.8; } else set([-3, 5, 14], [-0.3, 0.8, 0.2], [0, -0.3, 0.95], 0);
  } else { // 剣の三段目：背まで引いて、踏み込んで薙ぐ
    if (k === 0) set([-7, -3.6, 19], [-0.62, -0.78, 0.1], [-0.7, 0.7, 0], -1); else if (hit) set([-1, 9, 17], [0.1, 0.99, 0], [1, 0, 0], 0.2); else if (thr) set([6, 5, 16.6], [0.97, -0.2, 0.05], [0, -1, 0], 1); else set([3, 5, 14.4], [0.6, 0.66, -0.4], [0, -1, 0], 0.5);
  }
  if (fam === 'sword') { g.handL = [[3.5, 6, 19], [6.2, 2, 17], [6.1, 1.9, 16.4], [4.4, 4.6, 16.4]][k] as V3; g.face = [0.08 + Math.sin(k) * 0.2, 1, 0.04]; }
}

// ───── 色

const BASE: Mat[] = ARM_MATS.slice();
const put = (m: Mat[], i: number, r: Ramp, o: Partial<Mat> = {}): void => { m[i] = { r, ...o }; };
put(BASE, SKIN, R(0xc9b39a, 0xa08872, 0x6e5a4c, 0x463a33)); put(BASE, HAIR, R(0xd8d8d2, 0xa8a8a4, 0x6e6e6e, 0x444446)); put(BASE, LEATHER, R(0x8a6644, 0x65492f, 0x443120, 0x2b1f16)); put(BASE, MAILM, R(0x9ea6ac, 0x747c84, 0x4c535b, 0x2f343a));
put(BASE, VOID, R(0x0a090b, 0x0a090b, 0x0a090b, 0x0a090b), { flat: 0x0a090b }); put(BASE, EYE, R(0xffd890, 0xffd890, 0xffd890, 0xffd890), { flat: 0xffd890, glow: true }); put(BASE, STRING, R(0xe8e0c8, 0xd4caae, 0xa49a80, 0x746c5a)); put(BASE, LAMP, R(0xffd27a, 0xffb850, 0xd98232, 0x9a5524), { flat: 0xffc25e, glow: true });
put(BASE, GLASS1, R(0xe08a4a, 0xb85f2e, 0x743819, 0x44220f)); put(BASE, GLASS2, R(0xa4d07a, 0x6fa24a, 0x41662c, 0x273d1b)); put(BASE, GLASS3, R(0x8ec4d8, 0x5790aa, 0x345a6e, 0x203844));
put(BASE, TRIM, R(0xeac878, 0xbc9148, 0x7e5e2e, 0x4a381d)); put(BASE, GLOVE, R(0x7d5c3f, 0x5a412c, 0x3c2b1d, 0x271c13)); put(BASE, BOOT, R(0x6f523a, 0x4e3928, 0x34261b, 0x221912));
/** 鉄の等級：鎖と鉄 → 鋼 → 磨いた鋼 → 金の縁を持つ白い鋼。 */
const IRONS: Ramp[] = [R(0x959ba0, 0x6c7278, 0x464b52, 0x2a2d33), R(0xaab2b8, 0x7d868e, 0x515961, 0x31363d), R(0xc6ced4, 0x949ea7, 0x606a74, 0x394048), R(0xe8e6da, 0xb9b8ae, 0x7f7e78, 0x4c4c4c)];
const HUES: Record<OriginId, { main: Ramp; main2: Ramp; cape: Ramp; acc: Ramp; fur?: Ramp; plate?: Ramp }> = {
  knight: { main: R(0xb5403a, 0x842c2a, 0x561d1e, 0x351314), main2: R(0x474c58, 0x333742, 0x23262e, 0x16181d), cape: R(0x4c5468, 0x343a4b, 0x232733, 0x171a22), acc: R(0xd65a4a, 0xa83a32, 0x6c2422, 0x401618), plate: R(0xb4bac4, 0x808793, 0x525864, 0x30343d) },
  watch: { main: R(0xe0bc6c, 0xb8924a, 0x7c6233, 0x4b3b21), main2: R(0x5f7da6, 0x415c86, 0x2b3e5e, 0x1b283d), cape: R(0x5b6f86, 0x42526a, 0x2c3749, 0x1c2430), acc: R(0xe6c26e, 0xb48f45, 0x74592b, 0x47371c) },
  cleanser: { main: R(0xb9ad92, 0x958a72, 0x676051, 0x423e36), main2: R(0xa63d38, 0x7c2b2a, 0x501c1d, 0x321315), cape: R(0x8a3330, 0x662524, 0x42191a, 0x2a1112), acc: R(0xf0cb70, 0xc4983f, 0x80602b, 0x4c391c) },
  sexton: { main: R(0x4a4a54, 0x33333c, 0x232329, 0x17171b), main2: R(0x5e5246, 0x443a32, 0x2e2722, 0x1e1a17), cape: R(0x3c3c46, 0x292931, 0x1c1c22, 0x131317), acc: R(0x8fae9c, 0x64806f, 0x415549, 0x28352e) },
  herbalist: { main: R(0x7f8a58, 0x5c6640, 0x3d442b, 0x272c1d), main2: R(0x9a7650, 0x6f5338, 0x493726, 0x2e2319), cape: R(0x5d6644, 0x434a32, 0x2d3222, 0x1d2017), acc: R(0xe8d9b4, 0xbfae88, 0x827658, 0x504938) },
  hunter: { main: R(0xa87c50, 0x7c5937, 0x523b26, 0x342619), main2: R(0x66784e, 0x4a5938, 0x313c27, 0x20271a), cape: R(0x6a7a52, 0x4c5a3a, 0x323c28, 0x20271b), acc: R(0xc96a3e, 0x974b2b, 0x60301d, 0x3a1e13), fur: R(0x9c9488, 0x757068, 0x4d4a47, 0x302f30) },
};
const matCache = new Map<string, Mat[]>();
function matsOf(o: OriginId, g: Gear): Mat[] {
  const iron = Math.min(3, g.body === 'mail' ? g.bodyTier : g.headTier);
  const key = `${o}:${iron}:${g.hands}:${g.feet}`; let m = matCache.get(key); if (m) return m;
  const h = HUES[o]; m = BASE.slice(); put(m, MAIN, h.main); put(m, MAIN2, h.main2); put(m, CAPE, h.cape); put(m, ACC, h.acc); const fur = h.fur ?? R(0x8f8374, 0x685e53, 0x463f38, 0x2c2824); put(m, FUR, fur); put(m, FUR2, [fur[1], fur[2], fur[3], fur[3]]);
  const pl = h.plate ?? IRONS[1]; put(m, PLATE, pl); put(m, LIT, [pl[0] + 0x101010, pl[0], pl[1], pl[2]]);
  const ir = IRONS[iron]; put(m, ARMOR, ir); put(m, ARMOR_HI, [Math.min(0xf4f4f0, ir[0]), ir[0], ir[1], ir[2]]);
  if (g.hands >= 1) put(m, GLOVE, IRONS[g.hands]); if (g.feet >= 1) put(m, BOOT, g.feet === 1 ? R(0x7a6048, 0x564334, 0x3a2e25, 0x261f19) : IRONS[g.feet - 1]);
  matCache.set(key, m); return m;
}

// ───── 体

const HIP = 14.8, WAIST = 17, SHO = 25, HEAD = 28.2;
/** 構えの手の高さは、肩を 23 として書いてある。 */
const REACH = 1.8;
interface Body { m: Model; g: Rig; f: number; gear: Gear; /** 胴の中の点を世界へ。 */ T(p: V3): V3; H(p: V3): V3; Hi(x: number, y: number, z: number): V3 }
const rotX = (p: V3, z0: number, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a), z = p[2] - z0; return [p[0], p[1] * c + z * s, z0 - p[1] * s + z * c]; };
const rotZ = (p: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };

const upper = (g: Rig, point: V3): V3 => {
  const [x,y,z] = rotX(rotZ(point, g.twist * Math.max(0, Math.min(1, (point[2] - HIP) / (SHO - HIP)))), HIP, g.lean);
  return [x,y,z-g.drop];
};

const ARM = 5.5;
// 肘を伸ばし切っても届かない手の位置は、左手だけ柄から離したり腕を引き伸ばしたりせず、
// 両手で握れる範囲へ柄ごと寄せる。片手ずつ肩を中心とした球の内側に収める。
function reach(g: Rig, gripping: boolean): void {
  const shoulder = (s: number) => add(upper(g, [s*4.7,0,SHO-1]), [0,0,g.drop*0.5-REACH]);
  const limit = (hand: V3, joint: V3): V3 => {
    const d = add(hand, mul(joint, -1)), d2 = dot(d,d);
    return d2 <= 4*ARM*ARM ? hand : add(joint, mul(d, 2*ARM/Math.sqrt(d2)));
  };
  const r = shoulder(-1), l = shoulder(1);
  if (!gripping) {
    g.handR = limit(g.handR,r); g.handL = limit(g.handL,l); return;
  }
  const hold = add(g.handL, mul(g.handR, -1)), left = add(l, mul(hold, -1));
  for (let i=0; i<8; i++) {
    const hand = limit(limit(g.handR,r),left);
    if (hand === g.handR) break;
    g.handR = hand;
  }
  g.handL = add(g.handR, hold);
}

function frame(m: Model, g: Rig, f: number, gear: Gear): Body {
  const T = (p: V3): V3 => upper(g,p);
  // 頭は胴のひねりに付いて行かず、前を見る。
  const neck = rotX([0, 0, HEAD - 1.4], HIP, g.lean); const hl = g.lean * 0.35;
  const H = (p: V3): V3 => { const q = rotX([p[0], p[1], p[2] - (HEAD - 1.4)], 0, hl); return [q[0] + neck[0], q[1] + neck[1], q[2] + neck[2] - g.drop]; };
  const Hi = (x: number, y: number, z: number): V3 => { const q = rotX([x - neck[0], y - neck[1], z - neck[2] + g.drop], 0, -hl); return [q[0], q[1], q[2] + HEAD - 1.4]; };
  return { m, g, f, gear, T, H, Hi };
}
type At = (x: number, y: number, z: number) => number;
/** 胴の座標で塗る。範囲は傾きの分だけ広げる。 */
function torso(b: Body, part: Part, lo: V3, hi: V3, f: At, thin = false): void {
  const e = 3 + Math.abs(b.g.lean)*9;
  b.m.trunk(part,lo,hi,f,b.g,HIP,SHO,[lo[0]-3,lo[1]-e,lo[2]-3-b.g.drop],[hi[0]+3,hi[1]+e,hi[2]+2],thin);
}
function head(b: Body, lo: V3, hi: V3, f: At, part: Part = Part.Head): void {
  const a = b.H([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2]);
  const r = Math.hypot(hi[1]-lo[1],hi[2]-lo[2])/2 + 0.6;
  let p: V3;
  b.m.fill(part, [lo[0],a[1]-r,a[2]-r], [hi[0],a[1]+r,a[2]+r],
    x => x<lo[0] || x>hi[0] ? 0 : f(x,p[1],p[2]),false,(y,z) => {
      p = b.Hi(0,y,z);
      return p[1]>=lo[1] && p[1]<=hi[1] && p[2]>=lo[2] && p[2]<=hi[2];
    });
}
const hball = (b: Body, c: V3, rx: number, ry: number, rz: number, mat: number | At, part: Part = Part.Head): void => head(b, [c[0] - rx, c[1] - ry, c[2] - rz], [c[0] + rx, c[1] + ry, c[2] + rz], (x, y, z) => (((x - c[0]) / rx) ** 2 + ((y - c[1]) / ry) ** 2 + ((z - c[2]) / rz) ** 2 <= 1 ? (typeof mat === 'number' ? mat : mat(x, y, z)) : 0), part);
const hcap = (b: Body, p: V3, q: V3, r: number, mat: number, part: Part = Part.Head): void => b.m.cap(part, b.H(p), b.H(q), r, mat, r < 0.8);
const tcap = (b: Body, p: V3, q: V3, r: number, mat: number, part: Part = Part.Body): void => b.m.cap(part, b.T(p), b.T(q), r, mat, r < 0.8);
const eyes = (b: Body, x: number, y: number, z: number, mat = EYE): void => { for (const s of [-1, 1]) { const p = b.H([s * x, y, z]); b.m.feature(p, [0, 1, 0], mat, false); } };

/** 二つの骨の肘・膝。out の側へ曲げる。 */
function joint(a: V3, b: V3, l: number, out: V3): V3 { const d = add(b, mul(a, -1)), k = Math.hypot(d[0], d[1], d[2]), m = lerp3(a, b, 0.5), h = Math.sqrt(Math.max(0, l * l - (k * k) / 4)), n = mul(d, 1 / (k || 1)), o = norm(add(out, mul(n, -dot(out, n)))); return add(m, mul(o, h)); }
function legs(b: Body, up: number, low: number, r = 1.65): void {
  const { m, g } = b;
  for (const [s, foot, part] of [[-1, g.footR, Part.LegR], [1, g.footL, Part.LegL]] as const) {
    const hip = b.T([s * 1.9, 0, HIP]), an = add(foot, [0, -0.4, 1.8]), knee = joint(hip, an, 7.2, [s * 0.25, 1, 0]);
    m.cap(part, hip, knee, r, up); m.cap(part, knee, an, r * 0.86, low); if (low === PLATE || low === ARMOR) m.ell(part, add(knee, [0, 0.5, 0]), 1.6, 1.4, 1.5, low === PLATE ? LIT : ARMOR_HI);
    m.box(part, foot[0] - 1.35, foot[1] - 1.6, foot[2], foot[0] + 1.35, foot[1] + 2.9, foot[2] + 1.7, (x, y, z) => (y > foot[1] + 2 && (Math.abs(x - foot[0]) > 0.9 || z > foot[2] + 1.1) ? 0 : BOOT)); m.cap(part, add(foot, [0, -0.5, 1]), add(foot, [0, -0.4, 3.6]), r * 0.95, BOOT);
  }
}
function arms(b: Body, up: number, low: number, r = 1.35): void {
  const { m, g } = b;
  for (const [s, hand, part] of [[-1, g.handR, Part.ArmR], [1, g.handL, Part.ArmL]] as const) {
    const sh = b.T([s * 4.7, 0, SHO - 1]), h = add(hand, [0, 0, REACH - g.drop * 0.5]), el = joint(sh, h, ARM, [s * 0.9, -0.6, -0.5]);
    m.cap(part, sh, el, r, up); m.cap(part, el, h, r * 0.9, low); m.cap(part, lerp3(el, h, 0.55), h, r * 1.12, GLOVE); m.ell(part, h, 1.4, 1.4, 1.4, GLOVE);
  }
}
/** 胴：腰でくびれ、肩へ広がる。 */
function trunk(b: Body, mat: number | At, w0 = 3, w1 = 4.6, d0 = 2.1, d1 = 2.7): void { torso(b, Part.Body, [-6, -4, HIP - 1], [6, 4, SHO + 0.8], (x, y, z) => { const t = Math.max(0, Math.min(1, (z - WAIST) / (SHO - WAIST))), top = z > SHO - 0.6 ? 0.82 : 1, hw = (w0 + (w1 - w0) * t) * top, hd = d0 + (d1 - d0) * Math.sin(t * 2.2); return (Math.abs(x) / hw) ** 2.6 + (Math.abs(y) / hd) ** 2.4 <= 1 ? (typeof mat === 'number' ? mat : mat(x, y, z)) : 0; }); }
/** 裾：腰から広がる衣や鎖。open は前の切れ込みの広さ。 */
function skirt(b: Body, bottom: number, flare: number, mat: number | At, o: { open?: number; from?: number; ragged?: number } = {}): void {
  const { g, m } = b, top = o.from ?? WAIST, e = flare + 6;
  m.fill(Part.Extra, [-e, -e, bottom - 1], [e, e, top + 1], (x, y, z) => {
    const zz = z + g.drop * Math.min(1, z / HIP); if (zz > top || zz < bottom) return 0; const k = (top - zz) / (top - bottom), hip = b.T([0, 0, HIP]), cx = hip[0] * (1 - k) + ((g.footR[0] + g.footL[0]) / 2) * k * 0.6, cy = hip[1] * (1 - k) + ((g.footR[1] + g.footL[1]) / 2) * k * 0.7 - g.sway * k * k * 1.6;
    const st = Math.abs(g.footR[1] - g.footL[1]) * 0.3 * k, an = Math.atan2(y - cy, x - cx), rx = 3 + flare * k + 0.35 * Math.sin(an * 7) * k, ry = 2.3 + flare * 0.8 * k + st + 0.35 * Math.sin(an * 7) * k, d = Math.hypot((x - cx) / rx, (y - cy) / ry);
    if (d > 1 || d < 0.62) return 0; if (o.open && y > cy && Math.abs(x - cx) < o.open * k) return 0; if (o.ragged && zz < bottom + o.ragged && hsh(an * 3, 0, 0, 5) < 0.45) return 0;
    return typeof mat === 'number' ? mat : mat(x - cx, y - cy, zz);
  });
}
/** 外套：肩から背へ。 */
function cape(b: Body, bottom: number, w: number, mat: number, o: { ragged?: number; edge?: number; side?: number } = {}): void {
  const { g, m } = b;
  m.fill(Part.Extra, [-w - 5, -16, 0], [w + 5, 6, SHO + 2], (x, y, z) => {
    const zz = z + g.drop * Math.min(1, z / SHO), t = (SHO + 0.6 - zz) / (SHO + 0.6 - bottom); if (t < 0 || t > 1) return 0;
    const sh = b.T([0, 0, SHO]), hw = 4.6 + (w - 4.6) * Math.sqrt(t), fold = Math.sin(x * 1.5 + t * 1.5) * 0.45 * (0.4 + t), back = sh[1] * (1 - t) - 2.6 - t * 1.2 - g.sway * t * t * 2.4 + fold; if (Math.abs(x) > hw) return 0;
    const wrap = Math.max(0, Math.abs(x) - (hw - 1.8)) * (o.side ?? 1.1) * (1 - t * 0.5); if (y > back + 0.9 + wrap || y < back - 0.45) return 0; if (o.ragged && t > 1 - o.ragged && hsh(x * 0.9, 0, 0, 8) < 0.5 * ((t - 1 + o.ragged) / o.ragged) + 0.12) return 0; return o.edge && t > 0.92 ? o.edge : mat;
  });
}
function pauldron(b: Body, s: number, r: V3, mat: number, o: { dy?: number; up?: number; rim?: number } = {}): void { const c: V3 = [s * 5, o.dy ?? 0, SHO - 0.2 + (o.up ?? 0)]; torso(b, s < 0 ? Part.ArmR : Part.ArmL, [c[0] - r[0], c[1] - r[1], c[2] - r[2]], [c[0] + r[0], c[1] + r[1], c[2] + r[2]], (x, y, z) => { const d = ((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2; return d <= 1 && z > c[2] - r[2] * 0.55 ? (o.rim && z < c[2] - r[2] * 0.2 ? o.rim : mat) : 0; }); }
const belt = (b: Body, mat = LEATHER, buckle = TRIM): void => { torso(b, Part.Extra, [-4, -3.2, WAIST - 1.5], [4, 3.4, WAIST + 0.2], (x, y) => ((x / 3.5) ** 2 + (y / 2.8) ** 2 <= 1 ? (y > 1.6 && Math.abs(x) < 1 ? buckle : mat) : 0)); };

/** 頭と顔。 */
function face(b: Body, o: { beard?: boolean; mask?: number } = {}): void { hball(b, [0, 0.2, HEAD + 1.8], 2.3, 2.5, 2.9, (_x, y, z) => (z > HEAD + 3 || y < -0.6 ? HAIR : SKIN)); if (o.beard) hball(b, [0, 1.6, HEAD - 0.2], 1.7, 1.4, 1.6, HAIR); eyes(b, 1, 2.7, HEAD + 2.1, VOID); }

// ───── 出自

const BODIES: Record<OriginId, (b: Body) => void> = {
  // 亡国騎士：板金と縦溝の兜、赤い羽根飾り、短い外套と陣羽織
  knight(b) {
    legs(b, PLATE, PLATE, 1.75); cape(b, 4, 7.4, CAPE, { ragged: 0.16 }); trunk(b, PLATE, 3.1, 4.9, 2.2, 3); skirt(b, 10.6, 1.4, PLATE);
    torso(b, Part.Extra, [-2.2, 1.4, 7], [2.2, 4.4, SHO - 2.4], (x, y, z) => { const fr = z > WAIST ? 2.9 : 3; return y > fr - 0.5 && y < fr + 0.6 && Math.abs(x) < (z < WAIST ? 2.1 : 1.6) && !(z < 9 && Math.abs(x) > (z - 7) * 1.1) ? (Math.abs(x) > 1.5 && z < WAIST ? TRIM : MAIN) : 0; }); belt(b);
    arms(b, MAIN2, PLATE); for (const s of [-1, 1]) pauldron(b, s, [2.9, 2.9, 2.2], LIT, { up: 0.4, rim: PLATE });
    head(b, [-3, -3, HEAD - 1.4], [3, 3.6, HEAD + 5.6], (x, y, z) => { const h = z - HEAD + 1.4, top = h > 4.6 ? Math.sqrt(Math.max(0, 1 - ((h - 4.6) / 2.4) ** 2)) : 1, ry = (y > 0 ? 3 - Math.abs(x) * 0.24 : 2.6) * top, rx = 2.5 * top; return (x / rx) ** 2 + (y / ry) ** 2 <= 1 ? (y > 0.6 && h > 3 && h < 4 ? VOID : Math.abs(x) < 0.5 && y > 0 ? LIT : PLATE) : 0; });
    const w = b.f % 2 ? 0.8 : 0, sw = b.g.sway, pl: V3[] = [[0, 1.4, HEAD + 5.6], [0, -0.6, HEAD + 7], [0, -3, HEAD + 6.4], [0, -5 - sw * 0.5, HEAD + 4 - w], [0, -6 - sw, HEAD + 0.6 - w]]; for (let i = 0; i < 4; i++) hcap(b, pl[i], pl[i + 1], i < 2 ? 1.3 : 1.1, ACC, Part.Extra);
  },
  // 近衛兵：膝まで届く鎖帷子に細い紋章衣、つばの広い鉄の兜、腰の灯
  watch(b) {
    const links = (x: number, y: number, z: number): number => ((Math.floor(z * 1.15) + Math.floor((Math.atan2(x, y) + 9) * 3.2)) % 3 === 0 && Math.floor(z * 1.15) % 2 ? S.DARK : MAILM);
    const tabard = (x: number, y: number, z: number): number => (Math.abs(x) > (y > 0 ? 1.9 : 2.2) ? links(x, y, z) : Math.abs(x) > 1.4 ? MAIN : Math.abs(z - WAIST - 4) + Math.abs(x) * 1.2 < 1.7 && y > 0 ? MAIN : MAIN2);
    legs(b, LEATHER, ARMOR, 1.6); cape(b, 11, 5.4, CAPE, { ragged: 0.12, side: 0.8 }); trunk(b, tabard, 3.3, 4.8, 2.3, 2.9); skirt(b, 7, 1.8, (x, y, z) => (Math.abs(x) < 2.1 ? (z < 8 ? MAIN : tabard(x, y, z)) : z < 7.8 && Math.floor((Math.atan2(x, y) + 9) * 4) % 2 ? 0 : links(x, y, z)), { open: 0.5 }); belt(b);
    arms(b, MAILM, LEATHER, 1.5); for (const s of [-1, 1]) pauldron(b, s, [2.7, 2.8, 1.8], ARMOR_HI, { up: 0.3, rim: ARMOR });
    hball(b, [0, -0.2, HEAD + 0.2], 2.9, 2.8, 3.2, (x, y, z) => (y > 1.2 && Math.abs(x) < 1.7 && z > HEAD - 0.6 ? 0 : MAIN2)); face(b, {}); // 頭巾まで鎖の灰色にすると、兜と溶けて白髪の頭に見える
    head(b, [-6, -6, HEAD + 2], [6, 6, HEAD + 8.4], (x, y, z) => { const r = Math.hypot(x, y * 0.94), h = z - HEAD - 3.6, droop = h + Math.max(0, r - 2.6) * 0.28; if (droop > -0.5 && droop < 0.7 && r < 5.5 && r > 1.6) return droop < 0.05 ? S.DARK : ARMOR_HI; return h >= 0 && r < 2.75 * Math.sqrt(Math.max(0, 1 - (h / 4.4) ** 2)) ? (h < 1 ? S.HIDE : Math.abs(x) < 0.7 ? ARMOR_HI : ARMOR) : 0; });
    const p = b.T([4.2, 0.8, WAIST - 1]); b.m.box(Part.Extra, p[0] - 1.3, p[1] - 1.3, p[2] - 4, p[0] + 1.3, p[1] + 1.3, p[2], (_x, _y, z) => (z > p[2] - 0.9 || z < p[2] - 3.4 ? S.DARK : LAMP));
  },
  // 異端審問官：麻の祭服に鉄の胸甲と肩当て、赤い襟帯と短い肩衣、額に鉄の輪を締めた低い頭巾
  cleanser(b) {
    legs(b, MAIN, BOOT, 1.5); skirt(b, 3, 3, (x, y, z) => (z < 4.4 ? MAIN2 : y > 0 && Math.abs(x) < 0.8 ? MAIN2 : MAIN)); trunk(b, MAIN, 2.8, 4.2);
    torso(b, Part.Body, [-5, -3.8, WAIST + 0.4], [5, 4.6, SHO - 0.2], (x, y, z) => { const hw = 3.5 + (z - WAIST) * 0.2, hd = 3.1 + Math.sin(((z - WAIST) / 7) * 3) * 0.9, d = (Math.abs(x) / hw) ** 2.6 + (Math.abs(y) / hd) ** 2.4; return d <= 1 && d > 0.42 ? y > 0 && (Math.abs(x) < 0.7 ? z > WAIST + 1.6 : Math.abs(x) < 2.3 && Math.abs(z - WAIST - 5.4) < 0.7) ? TRIM : z < WAIST + 1.2 ? ARMOR : ARMOR_HI : 0; });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = WAIST - 1 - i * 2.7; tcap(b, [s * 1.9, 3.4 + i * 0.2, z], [s * 2, 3.6 + i * 0.2, z - 2.7], 0.95, i === 3 ? ACC : MAIN2, Part.Extra); }
    belt(b, LEATHER); arms(b, MAIN, ARMOR, 1.6); for (const s of [-1, 1]) pauldron(b, s, [2.7, 2.9, 2], ARMOR_HI, { up: 0.3, rim: ARMOR }); cape(b, 12, 5.8, CAPE, { side: 0.9, edge: ACC });
    torso(b, Part.Extra, [-5, -4.4, SHO - 1.6], [5, 3.6, SHO + 2.6], (x, y, z) => { const d = (x / 4) ** 2 + ((y + 0.6) / 3.5) ** 2; return d <= 1 && d > 0.34 && z < SHO + 1.8 - y * 0.3 ? CAPE : 0; });
    face(b, { beard: true }); hball(b, [0, -0.7, HEAD + 2], 3.1, 3.2, 3.7, (x, y, z) => (y > 0.9 && Math.abs(x) < 2.1 && z < HEAD + 3.6 ? 0 : z > HEAD + 3.2 && z < HEAD + 4.3 ? ARMOR_HI : CAPE)); const t = b.H([0, 2.6, HEAD + 4.4]); b.m.box(Part.Head, t[0] - 0.6, t[1] - 0.6, t[2] - 0.8, t[0] + 0.6, t[1] + 0.6, t[2] + 1.4, TRIM);
  },
  // 墓守：黒い長外套の大きな背中、つばの垂れた帽子と鉄の面、鎖と鍵
  sexton(b) {
    legs(b, MAIN, BOOT, 1.8); skirt(b, 2.8, 4.2, MAIN, { open: 2.2, ragged: 1.6 }); trunk(b, (x, y) => (y > 1.6 && Math.abs(x) < 0.8 ? MAIN2 : MAIN), 3.7, 5.4, 2.6, 3.4); cape(b, 11, 7, CAPE, { ragged: 0.25, side: 1.6 }); arms(b, MAIN, MAIN2, 1.75);
    for (const s of [-1, 1]) pauldron(b, s, [3.3, 3.3, 2.2], MAIN2, { up: 0.3, rim: S.DARK }); belt(b, LEATHER, ARMOR);
    for (let i = 0; i < 9; i++) { const q = i / 8; tcap(b, [-4.6 + q * 8.4, 3.3 + Math.sin(q * 3.14) * 0.6, SHO - 1 - q * 7], [-4.6 + q * 8.4 + 0.5, 3.3 + Math.sin(q * 3.14) * 0.6, SHO - 1.4 - q * 7], 0.65, i % 2 ? ARMOR_HI : ARMOR, Part.Extra); }
    const k = b.T([-3.8, 2.4, WAIST - 1.4]); b.m.disk(Part.Extra, add(k, [0, 0, -1.6]), [0, 1, 0], 1.8, 0.9, (_x, _y, _z, rr) => (rr > 0.5 ? TRIM : 0)); for (const x of [-0.8, 0.6]) b.m.cap(Part.Extra, add(k, [x, 0, -3]), add(k, [x * 1.4, 0, -6]), 0.55, TRIM, true);
    head(b, [-2.8, -3, HEAD - 2], [2.8, 3.2, HEAD + 5], (x, y, z) => { const h = z - HEAD; return (x / 2.6) ** 2 + ((y - 0.2) / 2.8) ** 2 <= 1 ? (y > 0.8 ? (h > 1.6 && h < 2.7 && Math.abs(x) > 0.5 && Math.abs(x) < 2 ? VOID : ACC) : MAIN) : 0; });
    head(b, [-6.4, -6.4, HEAD + 2.4], [6.4, 6.4, HEAD + 9], (x, y, z) => { const r = Math.hypot(x, y), h = z - HEAD - 3.4 + (r > 3 ? Math.max(0, Math.abs(x) - 2.6) * 0.5 : 0); if (r < 6.2 && h > -0.1 && h < 1) return MAIN; return h >= 1 && h < 4.8 && r < 3.1 - h * 0.12 ? (h < 2 ? MAIN2 : MAIN) : 0; });
    eyes(b, 1.1, 3, HEAD + 2.1);
  },
  // 疫病医：嘴の面と丸い目玉、苔色の長衣、たすきに並ぶ薬瓶、背の籠
  herbalist(b) {
    legs(b, MAIN2, BOOT, 1.5); skirt(b, 4, 2.8, MAIN, { open: 1.6 }); trunk(b, MAIN, 2.9, 4.2); torso(b, Part.Body, [-3, 1.2, 6], [3, 4, SHO - 3], (x, y, z) => (y > 2 && y < 3.4 && Math.abs(x) < (z > WAIST ? 2 : 2.6) ? MAIN2 : 0)); belt(b); arms(b, MAIN, MAIN2, 1.45);
    for (let i = 0; i < 5; i++) { const q = i / 4, x = 4 - q * 7.6, z = SHO - 1.6 - q * 6.4, y = 3.2 + Math.sin(q * 3.1) * 0.6; tcap(b, [x + 1, y - 0.5, z + 0.8], [x - 1, y - 0.5, z - 0.8], 0.9, LEATHER, Part.Extra); tcap(b, [x, y + 0.6, z - 0.7], [x, y + 0.6, z + 0.7], 1.05, [GLASS1, GLASS2, GLASS3][i % 3], Part.Extra); tcap(b, [x, y + 0.6, z + 1.7], [x, y + 0.6, z + 1.8], 0.6, ACC, Part.Extra); }
    torso(b, Part.Extra, [-4, -7.4, WAIST], [4, -2.4, SHO + 2.4], (x, y, z) => { const r = Math.hypot(x / 3.6, (y + 4.8) / 2.6); return r <= 1 ? (z > SHO + 1.2 ? (hsh(x, y, z, 3) < 0.5 ? GLASS2 : 0) : (Math.floor(z) + Math.floor(x + 20)) % 2 ? S.PALE : S.WOOD) : 0; });
    hball(b, [0, -0.3, HEAD + 1.6], 3.1, 3.2, 3.7, (x, y, z) => (y > 1.2 && Math.abs(x) < 2.2 && z < HEAD + 3.4 ? ACC : MAIN)); head(b, [-5.2, -6.4, HEAD + 3.6], [5.2, 4.2, HEAD + 7.4], (x, y, z) => { const r = Math.hypot(x, y + 1.1); return z < HEAD + 4.7 ? (r < 5 && r > 2 ? S.HIDE : 0) : r < 2.7 ? (z < HEAD + 5.6 ? GLASS2 : S.HIDE) : 0; });
    for (let i = 0; i < 8; i++) hcap(b, [0, 2 + i * 0.85, HEAD + 1.2 - i * i * 0.05], [0, 2.8 + i * 0.85, HEAD + 1.1 - i * i * 0.06], 1.45 - i * 0.12, i > 5 ? S.BRONZE : i ? S.HIDE : ACC); for (const s of [-1, 1]) hball(b, [s * 1.5, 2.8, HEAD + 2.5], 0.95, 0.8, 0.95, S.DARK); eyes(b, 1.5, 3.5, HEAD + 2.5, LAMP);
  },
  // 密猟者：狼の頭を被った毛皮、革の軽装、背の矢筒
  hunter(b) {
    legs(b, MAIN2, MAIN, 1.5); trunk(b, (x, _y, z) => (Math.abs(x + (z - WAIST) * 0.7 - 2) < 0.8 ? LEATHER : MAIN), 2.8, 4.3); skirt(b, 10.4, 1.4, (x, y) => (Math.floor((Math.atan2(x, y) + 9) * 2.6) % 2 ? MAIN : LEATHER), { open: 0.8 }); belt(b, LEATHER, S.BONE); arms(b, MAIN2, MAIN, 1.3);
    cape(b, 9, 6.6, FUR, { ragged: 0.3, side: 1.2 });
    torso(b, Part.Extra, [-7.6, -4.6, SHO - 3.4], [7.6, 4.2, SHO + 2.4], (x, y, z) => { const d = (x / 7) ** 2 + (y / 4) ** 2 + ((z - SHO + 0.2) / 2.5) ** 2, n = hsh(x * 0.8, y * 0.8, z * 0.8, 6); return d <= 0.72 + n * 0.5 && !(y > 1.4 && Math.abs(x) < 1.6) ? (n < 0.35 ? FUR2 : FUR) : 0; });
    face(b, { beard: true }); hball(b, [0, -0.6, HEAD + 2.6], 3.3, 3.3, 3.8, (x, y, z) => (y > 0.9 && z < HEAD + 3.6 && Math.abs(x) < 2.3 ? 0 : hsh(x * 0.8, y * 0.8, z * 0.8, 7) < 0.3 ? FUR2 : FUR)); head(b, [-2, 0, HEAD + 3.2], [2, 5.6, HEAD + 6], (x, y, z) => { const k = y / 5.6; return Math.abs(x) < 1.9 - k * 0.8 && Math.abs(z - HEAD - 4.6 + k * 0.6) < 1.2 - k * 0.5 ? (k > 0.86 ? VOID : FUR) : 0; });
    for (const s of [-1, 1]) { hcap(b, [s * 1.9, -1, HEAD + 5], [s * 2.6, -2.2, HEAD + 7.2], 0.95, FUR2); hcap(b, [s * 1, 4.4, HEAD + 3.4], [s * 1, 4.6, HEAD + 2.4], 0.5, S.BONE); }
    for (const s of [-1, 1]) b.m.feature(b.H([s * 1.7, 2.2, HEAD + 5]), [s * 0.4, 0.9, 0], EYE, false);
    tcap(b, [-3.4, -5, WAIST + 1], [3.4, -5.4, SHO + 2.4], 1.7, LEATHER, Part.Extra); for (let i = 0; i < 4; i++) { const o = (i - 1.5) * 0.9; tcap(b, [3.4 + o * 0.6, -5.4 + o * 0.4, SHO + 2.4], [4.8 + o, -5.6 + o * 0.4, SHO + 6], 0.55, i % 2 ? S.BONE : ACC, Part.Extra); }
  },
};

// ───── 鎧と兜（出自の体の上に足す）

function overlay(b: Body, o: OriginId): void {
  const { gear } = b, t = gear.bodyTier;
  if (gear.body === 'mail') {
    if (t >= 1 && o !== 'knight') torso(b, Part.Body, [-5.6, -3.8, WAIST + 2], [5.6, 4.2, SHO - 0.6], (x, y, z) => { const hw = (o === 'sexton' ? 4.2 : 3.4) + (z - WAIST) * 0.2, hd = (o === 'sexton' ? 3.2 : 2.8) + Math.sin(((z - WAIST) / 7) * 3) * 0.6, d = (Math.abs(x) / hw) ** 2.6 + (Math.abs(y) / hd) ** 2.4; return d <= 1 && d > 0.5 ? (Math.abs(x) < 0.6 ? ARMOR_HI : t === 3 && (z > SHO - 1.8 || Math.abs(z - WAIST - 4) < 0.6) ? TRIM : ARMOR) : 0; });
    if (t >= 0) for (const s of [-1, 1]) pauldron(b, s, [2.4 + t * 0.5, 2.7 + t * 0.35, 1.7 + t * 0.35], t === 0 ? MAILM : ARMOR_HI, { up: 0.5 + t * 0.2, rim: t === 3 ? TRIM : ARMOR });
    if (t >= 2) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) torso(b, Part.Extra, [s * 3 - 2, -2, WAIST - 2.6 - i * 1.9], [s * 3 + 2, 3.8, WAIST - 0.8 - i * 1.9], (x, y) => { const d = (x / (4 + i * 0.5)) ** 2 + (y / (3.3 + i * 0.4)) ** 2; return d <= 1 && d > 0.55 && Math.abs(x) > 1.2 ? (t === 3 && i === 2 ? TRIM : ARMOR) : 0; });
  } else if (gear.body === 'leather') {
    tcap(b, [-4, 3, SHO - 1], [3, 3.2, WAIST + 0.6], 0.8, LEATHER, Part.Extra); if (t >= 1) for (const s of [-1, 1]) pauldron(b, s, [2.6, 2.8, 1.7], LEATHER, { up: 0.4, rim: t >= 2 ? S.STEEL : LEATHER });
    if (t >= 2) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) tcap(b, [s * (1.2 + (i % 2)), 3.4, WAIST + 1.4 + i * 1.3], [s * (1.2 + (i % 2)), 3.5, WAIST + 1.4 + i * 1.3], 0.55, t === 3 ? TRIM : S.STEEL, Part.Extra); if (t === 3) cape(b, 13, 5.4, S.FEATHER, { ragged: 0.4 });
  } else if (gear.body === 'robe') {
    torso(b, Part.Extra, [-1.9, 1.4, 5 - t * 0.6], [1.9, 4.8, SHO - 1.6], (x, y, z) => { const fr = z > WAIST ? 3.3 : 3.7; return y > fr - 0.4 && y < fr + 0.7 ? (Math.abs(x) > 1.2 ? (t >= 2 ? TRIM : S.CORD) : t >= 1 && Math.floor(z / 2.6) % 2 === 0 && Math.abs(x) < 0.7 ? TRIM : t === 3 ? S.CLOTH : MAIN2) : 0; });
    if (t >= 2) torso(b, Part.Extra, [-6.4, -4, SHO - 1.4], [6.4, 4, SHO + 1.2], (x, y, z) => { const d = (x / 6) ** 2 + (y / 3.8) ** 2; return d <= 1 && d > 0.3 ? (z > SHO + 0.4 || d > 0.86 ? TRIM : S.CLOTH) : 0; });
  }
  const h = gear.headTier;
  if (gear.head === 'helm' && h >= 1) {
    if (o === 'knight') { if (h >= 2) for (const s of [-1, 1]) hcap(b, [s * 2.6, 0, HEAD + 2.4], [s * (h === 3 ? 5.4 : 3.6), -1.6, HEAD + (h === 3 ? 7.4 : 5)], 0.85, h === 3 ? TRIM : LIT); }
    else { const w = o === 'sexton' || o === 'watch' || o === 'herbalist' ? 3.3 : 3.6; head(b, [-w - 0.4, -w - 0.4, HEAD + 2.4], [w + 0.4, w + 0.4, HEAD + 4], (x, y) => { const d = Math.hypot(x / w, y / w); return d <= 1.06 && d > 0.72 ? (h === 3 ? TRIM : ARMOR_HI) : 0; }); if (h >= 2) for (const s of [-1, 1]) head(b, [s * 2.7 - 0.7, -1.4, HEAD - 1.6], [s * 2.7 + 0.7, 2.6, HEAD + 2.6], () => ARMOR); if (h === 3) for (let i = -2; i <= 2; i++) hcap(b, [i * 1.4, 3 - Math.abs(i) * 0.7, HEAD + 3.6], [i * 1.7, 3.2 - Math.abs(i) * 0.7, HEAD + 6.4 - Math.abs(i) * 0.7], 0.6, TRIM); }
  } else if (gear.head === 'hood' && h >= 1) { head(b, [-4.4, -4.6, HEAD - 2.6], [4.4, 2.6, HEAD + 0.8], (x, y, z) => { const d = Math.hypot(x / 4.2, (y + 0.6) / 3.8); return d <= 1 && d > 0.66 ? (z < HEAD - 1.6 && h >= 2 ? TRIM : h === 3 ? S.CLOTH : MAIN2) : 0; }); }
}

// 右手の道具と指先。放した後は空中・地面の実物だけが残る。
function inHand(m: Model, hand: V3, pose: Pose, f: number): void {
  const part = Part.ItemR, at = (dx: number, dy: number, dz: number) => add(hand,[dx,dy,dz]);
  if (pose === 'smite' && f < 4) {
    // 二本の指先。光が落ちる寸前だけ指輪に光が入る。
    m.cap(part, at(0,0,1), f < 2 ? at(0,1,4) : at(0,4,1), 0.86, f === 1 ? S.HOLY : S.EDGE);
    m.ell(part, at(0,1,1.5), 1.3,1,1.1,S.GOLD);
  } else if (pose === 'aegis' && f < 5) {
    m.cap(part,at(0,1,-2),at(0,1,3),0.96,S.GOLD);
    m.cap(part,at(-2,1,1),at(2,1,1),0.91,f === 2 ? S.HOLY : S.BRONZE);
  } else if (pose === 'hammers' && f < 5) {
    // 紐は上で細く途切れ、引いた先から真鍮の玉が揺れる。
    const tip = at(-1,2,-6+2*Math.cos(f*2));
    m.cap(part,tip,hand,0.77,S.CORD,true);
    m.cap(part,hand,at(-0.7,-0.8,7+f),0.66,S.GOLD,true);
    m.ell(part,tip,1.6,1.6,2.1,S.BRONZE);
  } else if (pose === 'warden' && f < 5) {
    m.ell(part,at(0,0,1.4),2.1,2.2,1.2,S.BRONZE);
    m.cap(part,at(-1,0,2.4),at(1,0,2.4),0.81,f === 2 ? S.HOLY : S.GOLD,true);
    m.cap(part,at(1,1,0),at(1,2,-4),0.85,S.RED);
  } else if (pose === 'lance' && f < 2) {
    const end=f ? 11 : 4;
    m.cap(part,at(0,-end,0),at(0,end,0),1.19,S.BLOOD);
    m.cap(part,at(0,end-2,0),at(0,end+4,0),0.86,S.RED,true);
    m.cap(part,at(0,-end,0),at(0,-end-2,-3),0.86,S.BLOOD,true);
  } else if (pose === 'bones' && f < 2) {
    for (const j of [-1,1]) {
      m.cap(part,hand,at(-4,j,1+j),1.1,S.PALE);
      m.cap(part,at(-4,j,1+j),at(-7,j*2,1+j*2.5),0.85,S.BONE,true);
    }
  } else if (pose === 'shroud' && f < 5) {
    for (let i=0;i<4;i++) {
      const dx=-Math.min(3,f)*1.3;
      m.cap(part,at(0,0,1-i),at(-2+dx,-4-i*1.8,2-i*1.9),1.4,i ? S.FEATHER : S.DARK);
    }
  } else if ((pose === 'corpseburst' && f < 2) || (pose === 'raise' && f >= 2 && f < 5)) {
    for (let i=-1;i<=1;i++) m.cap(part,hand,at(i*2,2,2.8-i*i),0.77,S.BONE,true);
  } else if (pose === 'firewalk') {
    m.cap(part, hand, at(-1,-4,-4), 1.1, S.WOOD);
    m.cap(part, at(-1,-4,-4), at(-1,-6,-3), 1.8, S.HOT);
    m.ell(part, at(-1,-6,-1), 1.4,1.7,2.1+(f%2), S.FLAME);
  } else if (f < 2 && pose === 'smoke') {
    for (let i=-1;i<=1;i++) m.cap(part, hand, at(i*1.7,2,3.5-i*i), 1, i===0?S.HOT:S.GREEN);
    m.cap(part, at(-1,1,1), at(1,1,1), 1.2, S.CORD);
  } else if (f < 2 && pose === 'keg') {
    const p = at(5,1,1.5);
    m.ell(part,p,4.7,4.7,6,(x,y,z)=>Math.abs(z-p[2])>3.2?S.STEEL:Math.floor(Math.atan2(x-p[0],y-p[1])*2)%2?S.WOOD:S.HIDE);
    m.cap(part, add(p,[0,0,5]),add(p,[1,0,7]),0.8,S.CORD);
  } else if (f < 2 && (pose === 'oil' || pose === 'torch')) {
    const flame = pose === 'torch';
    m.ell(part, at(0,1,0), 2.6,2.6,2.9, flame?S.RED:S.PALE);
    m.cap(part, at(0,1,2), at(0,1,4), 1.4, S.WOOD);
    if (flame) m.cap(part, at(0,1,4), at(-1,1,7), 1.1, S.FLAME);
    else m.cap(part, at(0,1,4), at(1.7,1,5), 0.7,S.CORD);
  }
}

export const HERO_RES = 1.15;
export const gearKey = (g: Gear): string =>
  `${g.fam}:${g.arm}:${g.tier}:${g.head}:${g.headTier}:${g.body}:${g.bodyTier}:${g.hands}:${g.feet}:${g.helm ?? ''}:${g.coat ?? ''}:${g.gloves ?? ''}:${g.boots ?? ''}`;
export function warrior(o: OriginId, pose: Pose, f: number, gear: Gear, r = HERO_RES): Model {
  const down = pose === 'down', g = rigOf(gear.fam, down ? 'idle' : pose, f);
  if (down) { g.handR = [-6.4, 0.6, 13]; g.dir = [-0.1, 0.05, -1]; g.handL = [6.4, 0.6, 13]; g.lean = 0; g.drop = 0; g.sway = 0; if (gear.fam === 'bow') { g.dir = [0, 0, 1]; g.edge = [1, 0, 0]; } }
  const hr = add(g.handR, [0, 0, REACH - g.drop * 0.5]), hl = add(g.handL, [0, 0, REACH - g.drop * 0.5]);
  const free = handFree(pose);
  const { len, back } = ARMS[gear.arm] ?? ARMS.sword1;
  if (free && gear.fam !== 'sword') {
    // 祈りなどで片膝をつく時は、石突や弓の下端を地面につけたまま長柄を倒す。
    const rise = Math.max(0, (hl[2] - 1) / back);
    if (g.dir[2] > rise) {
      const lean = Math.sqrt(1 - rise * rise);
      g.dir = [lean * 0.28, -lean * 0.96, rise];
      // 弓は弦が下を向かないよう握りも少し回す。
      g.edge = gear.fam === 'bow' ? [0.96,0.28,0] : [0,1,0];
    }
  }
  // 一番長い突きだけ広い箱を使う。投影の表を共有できるよう三段階に丸める。
  const grip = free || gear.fam === 'bow' ? hl : hr;
  const d = norm(g.dir);
  const reachAt = (i: number) => Math.max(Math.abs(grip[i] + len*d[i]),Math.abs(grip[i] - back*d[i]));
  // 柄から張り出した斧の刃、槌頭、弓の反りも含める。
  const wide = gear.fam === 'great' || gear.fam === 'mace' || gear.fam === 'bow';
  const span = Math.max(reachAt(0),reachAt(1)) + (wide ? 6 : 4);
  const half = span > 32 ? 40 : span > 25 || down ? 32 : 25;
  let m = new Model(r, matsOf(o, gear), half, 58);
  const b = frame(m, g, f, gear);
  BODIES[o](b); evidence(b, o); overlay(b, o); regalia(b);
  if (free) inHand(m,hr,pose,f);
  if (gear.fam === 'bow') {
    arm(m, gear.arm, Part.ItemL, hl, g.dir, g.edge); const [p, q] = stringOf(gear.arm, hl, g.dir, g.edge);
    if (g.pull) { m.cap(Part.ItemL, p, hr, 0.5, STRING, true); m.cap(Part.ItemL, q, hr, 0.5, STRING, true); const d = norm(add(hl, mul(hr, -1))); m.cap(Part.ItemR, hr, add(hl, mul(d, 4)), 0.55, S.PALE, true); m.cap(Part.ItemR, add(hl, mul(d, 4)), add(hl, mul(d, 6)), 0.8, S.EDGE, true); } else m.cap(Part.ItemL, p, q, 0.45, STRING, true);
    if (o !== 'hunter') { tcap(b, [-3, -4.4, WAIST + 1], [2.6, -4.8, SHO + 1.6], 1.5, LEATHER, Part.Extra); for (let i = 0; i < 3; i++) tcap(b, [2.6 + (i - 1) * 0.8, -4.8, SHO + 1.6], [3.8 + (i - 1), -5, SHO + 5], 0.5, S.BONE, Part.Extra); }
  } else {
    if (free) {
      if (gear.fam === 'sword') {
        const belt = b.T([-5,-1,WAIST]);
        const tilt = Math.min(0.74, Math.max(0, (belt[2] - 1.1) / len));
        arm(m,gear.arm,Part.ItemR,belt,[-0.18,-Math.sqrt(1-0.18**2-tilt**2),-tilt],[1,0,-0.2]);
      } else arm(m,gear.arm,Part.ItemL,hl,g.dir,g.edge);
    } else if (pose !== 'hurl' || f < 2 || f === 5) arm(m, gear.arm, Part.ItemR, hr, g.dir, g.edge);
    if (gear.fam === 'sword') shield(m, gear.tier, Part.ItemL, hl, g.face, o === 'knight' ? MAIN : o === 'cleanser' ? MAIN2 : ACC, gear.arm);
  }
  if (down) m = laid(m, 24);
  return m;
}
export { cross };
/** 死んだ時に身につけていた物。鎧や武器を替えても、顔や背中でその人がわかる。 */
function evidence(b: Body, o: OriginId): void {
  const { m, g } = b, breeze = g.sway * 0.55;
  switch (o) {
    case 'knight': {
      // 外套の破れから見える裏地と、焼け残った獅子の脚。
      for (let i = 0; i < 5; i++) {
        const x = -5 + i * 1.26, z = 6.5 + (i === 1 ? 2 : 0);
        tcap(b, [x, -4.7, 16], [x - breeze, -6.2 - breeze, z], 0.94, i === 4 ? S.RUST : MAIN, Part.Extra);
      }
      tcap(b, [-1, -6, 14], [-3.8 - breeze, -6.5 - breeze, 10.8], 0.88, TRIM, Part.Extra);
      tcap(b, [-4 - breeze, -6.2 - breeze, 10.6], [-1 - breeze, -6.3 - breeze, 8], 0.79, TRIM, Part.Extra);
      // 左の肩だけ、鋲留めの応急処置。
      tcap(b, [-6.5, 2.3, SHO - 2.2], [-4, 3.5, SHO + 0.7], 0.97, S.HIDE, Part.Extra);
      tcap(b, [-4.8, 3.4, SHO], [-4.7, 3.4, SHO], 0.95, S.GOLD, Part.Extra);
      break;
    }
    case 'watch': {
      // 近衛の兜に渡した弧状の稜。拾った青い絹を右肩から垂らす。
      for (let i = -2; i <= 2; i++) hcap(b, [i, -2.6, HEAD + 5], [i * 1.25, -1.2, HEAD + 8.4 - Math.abs(i) * 0.94], 0.85, i ? ARMOR_HI : TRIM);
      hcap(b, [0, 2.2, HEAD + 5.1], [0, 3, HEAD + 1], 0.72, TRIM);
      for (const i of [-1, 0, 1]) tcap(b, [-5, 2, SHO + 0.3], [-6.7 + i, 2.8 - breeze, SHO - 5 - Math.abs(i)], 0.9, i === 0 ? S.BLUE : MAIN2, Part.Extra);
      tcap(b, [-6.3, 2, SHO], [-3.8, 2.8, SHO + 0.3], 0.97, TRIM, Part.Extra);
      break;
    }
    case 'cleanser': {
      // 暗赤色の肩衣、黒鉄の幅広い襟と一冊の判決録。
      for (const s of [-1, 1]) {
        tcap(b, [s * 5.7, -1.8, SHO - 1], [s * 4.2, -3.3, SHO + 5.7], 1.42, S.FEATHER, Part.Extra);
        tcap(b, [s * 4.4, -3.2, SHO + 5.9], [0, -4, SHO + 4.9], 0.68, TRIM, Part.Extra);
      }
      torso(b, Part.Extra, [2.7, 1.1, 8], [6.3, 4.5, 15], (x,y,z) => y < 2 ? 0 : y > 3.5 || z < 9 || z > 14.4 || x > 5.7 ? S.HIDE : S.PAPER);
      tcap(b, [4.5, 4.3, 10], [4.6, 4.5, 12], 1.15, S.RED, Part.Extra);
      break;
    }
    case 'sexton': {
      // 肩に括った棺の鈴は、歩くたび揺れる。
      tcap(b, [-5.3, -2.4, SHO - 6], [-8.8, -3, SHO + 4.8], 0.84, S.WOOD);
      tcap(b, [-8.6, -3, SHO + 4.8], [-11, -3, SHO + 4.8], 0.75, S.STEEL);
      tcap(b, [-11, -3, SHO + 4.8], [-10.8, -3 + breeze, SHO + 2.6], 0.45, S.CORD);
      const bell = b.T([-10.7, -3 + breeze, SHO + 1.6]);
      m.ell(Part.Extra, bell, 1.45, 1.45, 1.95, S.BRONZE);
      m.disk(Part.Extra, add(bell, [0,0,-1]), [0,0,1], 1.9, 0.85, () => S.GOLD);
      break;
    }
    case 'herbalist': {
      // 革紐で縫った厚い嘴と曇ったレンズ。燃え残りの包帯が籠から覗く。
      for (const s of [-1, 1]) {
        const p = b.H([s * 1.85, 2.7, HEAD + 2.7]), u: V3 = [s * 0.42, 0.95, 0.1];
        m.disk(Part.Head, p, u, 1.48, 0.84, () => S.BRONZE);
        m.disk(Part.Head, add(p, mul(u, 0.46)), u, 1.09, 0.79, () => S.FEATHER);
        m.feature(add(p, mul(u, 0.98)), u, GLASS2, false);
        tcap(b, [s * 2.3, -5.6, SHO], [s * 2, -5.7, SHO + 3.8], 1.35, s === 1 ? S.CORD : S.BLOOD, Part.Extra);
      }
      break;
    }
    case 'hunter': {
      // 罠の輪と、尾を垂らした革の首輪。矢筒の反対側に提げる。
      const loop = b.T([-5, -2.5 - breeze, WAIST - 3]);
      m.disk(Part.Extra, loop, [-0.3, 1, 0.2], 3.9, 1.42, (_x,_y,_z,r) => r > 0.7 ? S.CORD : 0);
      tcap(b, [-6, 0, WAIST + 1], [-6.9, 0.4, WAIST - 6], 0.95, S.HIDE, Part.Extra);
      tcap(b, [-6.9, 0.4, WAIST - 6], [-6.2, 0.9, WAIST - 7], 1, S.GOLD, Part.Extra);
      break;
    }
  }
}

/** 固有の鎧、兜、手甲、靴は、元の姿の上に残る部品で表す。指輪と首飾りは持ち物の絵で細部を見せる。 */
function regalia(b: Body): void {
  const { m, gear, g } = b;
  const crest = (p: V3, q: V3, mat: number, r = 0.9) => hcap(b, add(p, [0, 0, HEAD]), add(q, [0, 0, HEAD]), r, mat, Part.Extra);
  const sides = [-1, 1] as const;
  switch (gear.helm) {
    case 'birdcage':
      for (let i = 0; i < 7; i++) {
        const a = i * 6.283 / 7;
        crest([4.8 * Math.cos(a), 4.8 * Math.sin(a), 0], [3 * Math.cos(a), 3 * Math.sin(a), 7], S.BRONZE, 0.56);
        crest([3 * Math.cos(a), 3 * Math.sin(a), 7], [0, 0, 9], S.BRONZE, 0.55);
      }
      crest([0,0,9], [0,0,10.8], S.GOLD); break;
    case 'censer':
      for (const s of sides) {
        crest([s * 1.6, 3, 3.1], [s * 2.9, 2.4, 2.6], GLASS2, 1.4);
        crest([s * 3.2, 1, 0], [s * 4.4, 2.4, -3.5], S.BRONZE, 1.32);
      }
      crest([0, 2, 1.7], [0, 6.8, 0.5], S.PALE, 1.9); crest([0, 6.8, 0.5], [0, 8.8, -1.4], S.DARK, 1.15);
      break;
    case 'roll':
      hball(b, [0, -2, HEAD + 5.3], 4.1, 2.8, 3.7, S.STONE, Part.Extra);
      for (const s of sides) crest([s * 2.4, 2.5, 5], [s * 2.4, 2.9, -0.4], S.PAPER);
      crest([0, 3.5, 4], [0, 3.5, 7.2], S.PAPER, 1.2);
      break;
    case 'lastbreath':
      for (const s of sides) {
        crest([s * 2, -1, 5], [0, -4.5, 10.3], S.CLOTH, 2);
        crest([s * 3, 2, 3.6], [s * 3.7, 2, -3.4], S.PALE, 1.33);
        crest([s * 3.7, 2, -3.4], [s * 2.8, 2.1, -4.4], S.BRONZE);
      }
      break;
    case 'crown':
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, x = Math.cos(a), y = Math.sin(a);
        crest([x * 3.3, y * 3.3, 4.2], [x * 4.5, y * 4.5, 9 - (i % 2) * 2], S.BONE);
        crest([x * 3.4, y * 3.4, 4.2], [Math.cos(a + 0.8) * 3.4, Math.sin(a + 0.8) * 3.4, 4.2], S.BLOOD);
      }
      break;
    case 'firstwatch':
      for (const s of sides) {
        crest([s * 3.2, 0, 2.3], [s * 6.6, -4, 8.5], S.EDGE, 1.1);
        crest([s * 2.3, 2, 4.8], [0, 3.3, 3], S.GOLD);
      }
      crest([0,3.6,4.5], [0,3.9,0.3], S.BRONZE);
      break;
  }
  for (const s of sides) {
    const hand = add(s > 0 ? g.handL : g.handR, [0, 0, REACH - g.drop * 0.5]), boot = s > 0 ? g.footL : g.footR;
    const glove = (p: V3, q: V3, c: number, r: number) => m.cap(Part.Extra, add(hand,p), add(hand,q), r, c, r < 0.9);
    const spur = (p: V3, q: V3, c: number, r: number) => m.cap(Part.Extra, add(boot,p), add(boot,q), r, c, r < 0.9);
    switch (gear.coat) {
      case 'broodshell':
        for (let n = 0; n < 3; n++) m.ell(Part.Extra, b.T([s * (4.2 - n * 0.9), -3 - n, 24 - n * 3.4]), 4.3, 3, 2.7, n % 2 ? S.DARK : S.GREEN);
        tcap(b, [s*6, -3, 23], [s*9, -6, 30], 1.5, S.PALE, Part.Extra); break;
      case 'ribcage':
        for (let i = 0; i < 4; i++) {
          const z = 25 - i * 2.2;
          tcap(b, [s*5, 0, z], [s*3.8, 3.3, z-1], 0.86, S.BONE, Part.Extra);
          tcap(b, [s*3.8, 3.3, z-1], [s*0.3, 4.7, z], 0.76, S.BONE, Part.Extra);
        }
        break;
      case 'pall':
        if (s === -1) cape(b, 1.2, 9, S.FEATHER, { ragged: 0.36, edge: S.PAPER, side: 0.6 });
        tcap(b, [s*6, -3, SHO+2], [s*2, 4.5, SHO-1], 1.52, S.FEATHER, Part.Extra); break;
      case 'keystone':
        pauldron(b, s, [3.6,3.9,3.2], S.STONE, { up: 1.2, rim: S.BRONZE });
        tcap(b, [s*4.4, 3, SHO+0.6], [0, 4.7, WAIST], 1.1, S.DARK, Part.Extra); break;
      case 'thorncoat':
        for (let n = 0; n < 3; n++) {
          tcap(b, [s*3.6, 2, SHO-2], [s*(5+n), -n, SHO+n*2], 1.02, S.WOOD, Part.Extra);
          tcap(b, [s*(5+n), -n, SHO+n*2], [s*(7+n), -n, SHO+n*2+1.4], 0.74, S.BLOOD, Part.Extra);
        }
        break;
      case 'twin':
        tcap(b, [s*4.5, -4, 25], [s*7, -7-g.sway, 6], 1.9, s > 0 ? S.FEATHER : S.CLOTH, Part.Extra);
        tcap(b, [s*4, 2.9, 25], [-s*3.4, 4, WAIST], 0.9, s > 0 ? S.CLOTH : S.FEATHER, Part.Extra); break;
    }
    switch (gear.gloves) {
      case 'gatekeeper':
        glove([0,-1,0], [s,0,0], S.STONE, 2.52);
        for (const y of [-1.4, 1.4]) glove([s, y, 1], [s, y, 3], S.DARK, 0.93); break;
      case 'mirror':
        m.disk(Part.Extra, add(hand, [1.7*s,0,0]), [s,0.4,0.2], 2.7, 0.9, (_x,_y,_z,r)=>r>0.72 ? S.GOLD : S.EDGE); break;
      case 'kiln': glove([s,0,-1], [s,0,2], S.BLOOD, 1.8); glove([2*s,-1,1], [2*s,1,1], S.HOT, 0.86); break;
      case 'marrow': for (const z of [-1, 1]) glove([s,-3,z], [s*2,1.6,z], S.BONE, 0.85); break;
      case 'nightlight': glove([s,-1,1], [s,-1,3.6], S.PALE, 1.26); glove([s,-1,3.6], [s,-1,5], S.FLAME, 0.73); break;
      case 'poacher': for (const y of [-1,1]) glove([s*1.4,y,0], [s*3.7,y,1.8], S.EDGE, 0.66); break;
      case 'ringer': glove([s*1.2,0,0], [s*2,0,-3.3], S.CORD, 0.72); glove([s*2,0,-3], [s*2,0,-4.2], S.BRONZE, 1.53); break;
      case 'tether': glove([s*2,0,1], [s*2,-1,-3.6], S.RED, 1.16); glove([s*2,-1,-3.4], [s,-2.6,-5], S.CORD, 0.77); break;
    }
    switch (gear.boots) {
      case 'anvil': spur([-1.1,1.7,1.2], [1.1,1.7,1.2], S.STEEL, 1.6); spur([s*1.4,-1,1], [s*2,-2,4.5], S.RUST, 1.02); break;
      case 'heel': for (let n = 0; n < 3; n++) spur([s*1.3,0,1.9], [s*(2.5+n),-4-n,6-n], S.EDGE, 0.8); break;
      case 'noknot': for (let n = 0; n < 3; n++) spur([-1.9,1,1.7+n*1.3], [1.9,1,2.4+n*1.3], S.CORD, 0.68); break;
      case 'procession': spur([s*1.7,-1,4.2], [s*2,-4,0.9], S.CLOTH, 1.04); spur([s,-4,0.9], [s,-5,1], S.GOLD, 0.8); break;
      case 'pyrewalk': spur([s,0,1], [s*2,-1,6], S.BLOOD, 1.44); spur([s*1.6,-2,2], [s*2,-3,4], S.HOT, 0.92); break;
      case 'riderboot': spur([0,-1.7,1.4], [0,-4.4,1.8], S.GOLD, 0.82); m.disk(Part.Extra, add(boot,[0,-4.3,1.8]), [1,0,0], 1.6, 0.88, () => S.BRONZE); break;
    }
  }
}
