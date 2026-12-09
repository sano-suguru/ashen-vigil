// これまでの早送り（設計書 §33 の 31・C3b）。子ども時代は、これから流す時間ではなく、もう過ぎた時間なので、
// 世界の時は進めない。今の集落の景色に季節だけを巡らせ、年ごとに思い出の行（birth.ts の memories）を重ねる。
// ここは画面を持たない進み方の決まりだけ（main.ts が毎フレーム進め、ui.ts が行を出す）。
import type { Game } from './game';
import type { Resident } from './types';
import { memories, type StoryLine } from './birth';
import { AGE_DAYS, dayLen, eraOf, nightLen, seasonEnd, seasonOf } from './time';

/** 一年の長さ（秒）・Space を押している間の速さ・思い出の行が出た年に止まる長さ（ユーザーと決めた：一年約 2 秒、行の年はゆっくり）。 */
export const MEMORY = { yearSec: 2, fast: 4, hold: 3.5, daysPerYear: 2 };

/** 5 歳の問いが開いてから、選べない間（ミリ秒）。取り消せない問いなので、速めたり飛ばしたりするために続けて押した手で答えないように。 */
export const ASK_GUARD_MS = 700;

/** 5 歳の問い（§26 K）を挟む年。 */
const ASK_AGE = 5;

export interface MemoryLapse {
  rid: number;
  lines: StoryLine[];
  /** 生まれた日（世界の一日目より前なら 0 以下。分からなければ memories と同じく今日）。景色の中の年齢を暦の日に直すため。 */
  bornDay: number;
  /** 終わる年（いまの年齢）。 */
  cap: number;
  /** 景色の中の年齢（小数で、年の中の進み）。 */
  age: number;
  /** 行が出た後、止まっている残りの秒。 */
  hold: number;
  /** 次に出す行。 */
  next: number;
  /** 5 歳の問いをまだ聞いていない（聞く年まで来たら止まる）。 */
  ask: boolean;
  /** 5 歳の問いの答えを待っている。 */
  waiting: boolean;
  /** 飛ばした時に問いを挟んだので、答えたら残りを飛ばす。 */
  skipping: boolean;
  done: boolean;
}

/** これまでの早送りを始める。見せる行がなければ null（流れ着いた誰か・一つになる前の人）。 */
export function start(g: Game, r: Resident): MemoryLapse | null {
  const lines = memories(g, r);
  if (!lines.length) return null;
  const cap = Math.floor(r.age);
  return {
    rid: r.id, lines, bornDay: r.bornDay ?? g.clock.day, cap, age: 0, hold: 0, next: 0,
    ask: cap >= ASK_AGE && !(r.answers ?? []).some((a) => a.age === ASK_AGE),
    waiting: false, skipping: false, done: false,
  };
}

/** 年 upto までの、まだ出していない行を出す。 */
function take(m: MemoryLapse, upto: number): StoryLine[] {
  const out: StoryLine[] = [];
  while (m.next < m.lines.length && m.lines[m.next].age <= upto) out.push(m.lines[m.next++]);
  return out;
}

/**
 * dt 秒（本当に過ぎた時間）進める。新しく出す行と、5 歳の問いを出す時かを返す。
 * 行が出た年は MEMORY.hold 秒止まり、Space の間は速く進む。
 */
export function step(m: MemoryLapse, dt: number, fast: boolean): { lines: StoryLine[]; ask: boolean } {
  if (m.waiting || m.done) return { lines: [], ask: false };
  if (m.skipping) return skip(m);
  if (m.hold > 0) {
    m.hold -= dt * (fast ? MEMORY.fast : 1);
    if (m.hold > 0) return { lines: [], ask: false };
  }
  if (m.age >= m.cap && m.next >= m.lines.length) {
    m.done = true;
    return { lines: [], ask: false };
  }
  m.age = Math.min(m.cap, m.age + (dt * (fast ? MEMORY.fast : 1)) / MEMORY.yearSec);
  if (m.ask && m.age >= ASK_AGE) {
    // 5 歳の前の行を出し切ってから、問いの答えを待つ（5 歳の行は答えた後に）。
    m.age = ASK_AGE;
    const before = take(m, ASK_AGE - 1);
    m.waiting = true;
    return { lines: before, ask: true };
  }
  const lines = take(m, Math.floor(m.age));
  if (lines.length) m.hold = MEMORY.hold;
  return { lines, ask: false };
}

/** 5 歳の問いに答えた。 */
export function answered(m: MemoryLapse): void {
  m.ask = false;
  m.waiting = false;
}

/**
 * 飛ばす：残りの行をまとめて出し、読めるように少し止まってから終わる（止まっている間にもう一度飛ばせば、すぐ終わる）。
 * 5 歳の問いをまだ聞いていなければ、5 歳より前の行だけを出して問い、答えた後に残りを出す（問いは 5 歳の年のものなので、その後の年の行より先に）。
 */
export function skip(m: MemoryLapse): { lines: StoryLine[]; ask: boolean } {
  m.hold = 0;
  if (m.ask) {
    if (m.waiting) return { lines: [], ask: false };
    m.age = ASK_AGE;
    m.waiting = true;
    m.skipping = true;
    return { lines: take(m, ASK_AGE - 1), ask: true };
  }
  m.skipping = false;
  if (m.age >= m.cap && m.next >= m.lines.length) {
    m.done = true;
    return { lines: [], ask: false };
  }
  m.age = m.cap;
  const lines = take(m, Infinity);
  if (lines.length) m.hold = MEMORY.hold;
  else m.done = true;
  return { lines, ask: false };
}

/**
 * 景色の中の年齢に当たる暦の日（生まれた季節から巡り、紀年も本当の暦の年で変わる）。
 * 年齢の一年は思い出の行の年（birth.ts の memories）と同じ AGE_DAYS で数え、見出しの年と行の出来事の年をそろえる。
 */
export function dayAt(g: Game, m: MemoryLapse): number {
  return Math.min(g.clock.day, Math.floor(m.bornDay + m.age * AGE_DAYS));
}

/** 景色の季節（0 春〜3 冬）。 */
export function seasonAt(g: Game, m: MemoryLapse): number {
  return seasonOf(g.cal, dayAt(g, m));
}

/** 景色の紀年。 */
export function eraAt(g: Game, m: MemoryLapse): number {
  return eraOf(g.cal, dayAt(g, m));
}

/** 季節 season の色で描くための日（いまの日より前の、いちばん近いその季節の日。世界の時は進めず、描く間だけ使う）。 */
export function dayOfSeason(g: Game, season: number): number {
  // 過ぎた日だけから探す（まだ来ていない日を描かない）。世界の一日目より前の日でもよい。
  const d0 = g.clock.day;
  // 季節の最後の日は大群の日なので避ける（その夜を描くと、大群の夜の空と門の篝火が出る）。
  for (let k = 0; k <= g.cal.yearLen; k++) if (seasonOf(g.cal, d0 - k) === season && !seasonEnd(g.cal, d0 - k)) return d0 - k;
  return d0;
}

/**
 * 景色の時刻（描く日 day の、夜明けからの秒）。年齢の一年に MEMORY.daysPerYear 回、昼と夜がゆるやかに巡る（ユーザーと決めた）。
 * 早送りで明暗がちらつかないよう、昼を長く、夕暮れと夜明けをなだらかに、夜は短くする。
 */
export function clockT(g: Game, m: MemoryLapse, day: number): number {
  const p = m.age * MEMORY.daysPerYear;
  const f = p - Math.floor(p);
  const dl = dayLen(g.cal, day), nl = nightLen(g.cal, day);
  // [進み, 時刻]：朝 → 昼 → 夕暮れ → 宵（夜の入り） → 明け方 → 朝。
  const keys: [number, number][] = [[0, 30], [0.55, dl - 40], [0.72, dl], [0.8, dl + 12], [0.88, dl + nl - 12], [1, dl + nl + 30]];
  for (let i = 1; i < keys.length; i++) {
    const [f0, t0] = keys[i - 1], [f1, t1] = keys[i];
    if (f <= f1) {
      const t = t0 + ((f - f0) / (f1 - f0)) * (t1 - t0);
      return t >= dl + nl ? t - dl - nl : t;
    }
  }
  return 30;
}
