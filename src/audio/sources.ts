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
