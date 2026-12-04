// 世界の中の、音の出どころを選ぶ（音の側。ゲームの状態を読むだけで、くじは Math.random でよい。CLAUDE.md）。
import type { Undead } from '../game/types';

/** 夜のうめき声の出どころ：左右（-1..1）と、主人公からの遠さ。 */
export interface GroanSource {
  pan: number;
  d: number;
}

/** うめく亡者（屍者とその変わり種・膨れ屍・吊られ屍・屍騎士）。骸骨・死霊・獣・鴉・荷車などはうめかない。 */
const GROANERS = new Set<string>(['zombie', 'bloated', 'hanged', 'deadknight']);
/** これより遠い亡者の声は届かない。 */
export const GROAN_FAR = 1400;
/** 灯りの縁からこれだけ外にいる亡者を「闇の中」とみなす。 */
const DARK_MARGIN = 30;
/** 選ぶ候補は近い順にこの数まで。 */
const MAX_SOURCES = 12;

/**
 * 夜のうめき声を鳴らせる亡者（灯りの外の闇にいて、うめく種類）の、左右と遠さ。近い順。
 * panOf は世界の位置を画面の左右（-1..1）に直す（main.ts の効果音と同じ向き）。
 */
export function groanSources(undead: readonly Undead[], x: number, y: number, light: number, panOf: (x: number, y: number) => number): GroanSource[] {
  const out: GroanSource[] = [];
  for (const u of undead) {
    // 潜む枝絡みと、枝に吊られて待つ吊られ屍は黙っている（待ち伏せを声で明かさない。予兆は縄のきしみ）。
    if (u.deadT > 0 || u.burnT > 0 || u.lurk || u.hang || !GROANERS.has(u.kind)) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d <= light + DARK_MARGIN || d > GROAN_FAR) continue;
    out.push({ pan: panOf(u.x, u.y), d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.length > MAX_SOURCES ? out.slice(0, MAX_SOURCES) : out;
}

/** 声を出す一体を選ぶ。近いほど選ばれやすい（遠さに反比例）。候補がなければ null（その時はうめき声を鳴らさない）。 */
export function pickGroan(list: readonly GroanSource[], rnd: () => number = Math.random): GroanSource | null {
  if (!list.length) return null;
  let sum = 0;
  for (const s of list) sum += 1 / s.d;
  let r = rnd() * sum;
  for (const s of list) { r -= 1 / s.d; if (r <= 0) return s; }
  return list[list.length - 1];
}

/** 近づいてくる亡者の足音の種類。 */
export type StepSound = 'shuffle' | 'bone_step' | 'armor_step';

/** 近づいてくる亡者の一体：足音の種類・拍子（秒）・音量と、左右・遠さ。 */
export interface Approacher {
  id: number;
  sound: StepSound;
  every: number;
  volume: number;
  pan: number;
  d: number;
}

/**
 * 足音を立てる亡者と、その足音（設計書 §37「近づく亡者の足音」）。屍者は足を引きずり、膨れ屍はもっと遅く重く、
 * 骸骨は骨が鳴り、屍騎士は鎧が鳴る。死霊は浮いているので音がない。獣・鴉・荷車などは今の音のまま。
 */
const STEPPERS: Partial<Record<string, { sound: StepSound; every: number; volume: number }>> = {
  zombie: { sound: 'shuffle', every: 1.1, volume: 0.28 },
  bloated: { sound: 'shuffle', every: 1.5, volume: 0.34 },
  skeleton: { sound: 'bone_step', every: 0.5, volume: 0.35 },
  banner: { sound: 'bone_step', every: 0.55, volume: 0.35 },
  deadknight: { sound: 'armor_step', every: 0.55, volume: 0.55 },
};
/** 足音を鳴らす遠さ。これより近いと攻撃の音に任せ、遠いと鳴らさない。 */
export const STEP_NEAR = 60, STEP_FAR = 350;
/** 足音を鳴らすのは、近い順にこの数まで（襲撃で何十体も歩く夜に、足音の塊にしない）。 */
export const MAX_STEPPERS = 2;

/** 主人公の方へ歩いてくる亡者のうち、近い MAX_STEPPERS 体の足音。 */
export function approachers(undead: readonly Undead[], x: number, y: number, panOf: (x: number, y: number) => number): Approacher[] {
  const out: Approacher[] = [];
  for (const u of undead) {
    const st = STEPPERS[u.kind];
    if (!st || !u.moving || u.deadT > 0 || u.burnT > 0 || u.lurk || u.hang || u.rising) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d < STEP_NEAR || d > STEP_FAR) continue;
    // こちらへ向かって歩いている（向きと、主人公への向きの差が 60 度より小さい）。
    if (Math.cos(u.heading - Math.atan2(y - u.y, x - u.x)) < 0.5) continue;
    out.push({ id: u.id, sound: st.sound, every: st.every, volume: st.volume, pan: panOf(u.x, u.y), d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.length > MAX_STEPPERS ? out.slice(0, MAX_STEPPERS) : out;
}
