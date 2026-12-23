// 負荷の記録（開発者に送る記録の一つ）。重かったフレーム（HEAVY_MS 超え）の様子と、ふだんのフレームの時間の分布をメモリに溜める。
// 送るのは、描画の各段とゲームの各システムの時間・その時の状況（夜か・休む早送りか・直前にカメラを回したか…）・画面と GPU だけ。
// 名前や遊んだ内容（人物・世界の中身）は送らない。
// 毎フレーム走るので軽くする：重くないフレームは、分布の数を一つ足すだけ。重いフレームだけ、区切りの値をコピーする。
// ブラウザ API（document・navigator）にはアクセスしない（node のテストでも動かせる）。送るのは src/report が、take() で取り出して。

import { FrameMarks } from '../render/prof';

/** これより間の空いたフレームを「重い」として、中身を記録する（ms）。 */
export const HEAVY_MS = 40;
/** これより長い間は、タブを隠した・止めたなどで、負荷ではない。数えない（ms）。 */
const IGNORE_MS = 5000;
/** ふだんのフレームの時間の分布（たまのスパイクか、いつも重いかを見分ける）の区切り（ms。最後の区切りより長いものは、最後のバケット）。 */
export const BUCKETS = [12, 17, 20, 25, 33, 40, 50, 67, 100, 200] as const;
/** 一度に送る重いフレームの数の上限（多い時は、間の長いほうを残す）。Worker の受け付ける数と同じにしておく。 */
export const MAX_FRAMES = 40;
/** 区切りは重い順に、この数まで送る。 */
const MAX_SEGS = 12;

/** このフレームの状況（main.ts がフレームの終わりに入れる）。 */
export interface FrameCtx {
  /** 何をしている間か：title（題字）・memory（これまでの早送り）・play・rest（休む早送り）・lapse（時が流れる）・menu。 */
  phase: string;
  night: boolean;
  /** 最後にカメラを回してからの秒。 */
  sinceRotate: number;
  /** 最後に保存してからの秒。 */
  sinceSave: number;
  /** このフレームでカメラが動いたか（主人公が歩いた・走った）。 */
  moving: boolean;
}

export interface HeavyFrame extends FrameCtx {
  /** このフレームで進めたゲームの tick の数。 */
  updates: number;
  /** 前のフレームの始まりから、このフレームの始まりまで（ms）。 */
  gap: number;
  /** 前のフレームで、こちらの処理（ゲーム・描画・UI・音）にかかった時間（ms）。gap との差は、ブラウザ・GPU・GC の分。 */
  work: number;
  /** 開いてからの秒。 */
  t: number;
  render: [string, number][];
  game: [string, number][];
}

/** 一度に送るデータの形式（送る記録の perf フィールド）。Worker（worker/index.ts の writePerf）と合わせる。 */
export interface PerfPart {
  gpu: string;
  fx: string;
  w: number;
  h: number;
  dpr: number;
  /** BUCKETS のバケットごとの、フレームの数。 */
  hist: number[];
  frames: HeavyFrame[];
  /** 数の上限で捨てた重いフレームの数。 */
  dropped: number;
}

export interface PerfEnv {
  /** 取り出す時の画面と GPU（取り出すたびに読む。途中でエフェクトの段階やウィンドウの大きさが変わる）。 */
  screen(): { gpu: string; fx: string; w: number; h: number; dpr: number };
  now(): number;
}

export class PerfRecorder {
  readonly render = new FrameMarks();
  readonly game = new FrameMarks();
  private env: PerfEnv;
  private hist: number[] = new Array(BUCKETS.length + 1).fill(0);
  private frames: HeavyFrame[] = [];
  private dropped = 0;
  private prevStart = 0;
  private prevWork = 0;
  private prevCtx: FrameCtx | null = null;
  private start = 0;
  private t0: number;

  constructor(env: PerfEnv) {
    this.env = env;
    this.t0 = env.now();
  }

  /** フレームの初め（requestAnimationFrame の時刻）。前のフレームが重ければ、その中身をコピーする。 */
  frameStart(now: number): void {
    const gap = now - this.prevStart;
    if (this.prevStart && this.prevCtx && gap > 0 && gap < IGNORE_MS) {
      this.hist[bucketOf(gap)]++;
      if (gap > HEAVY_MS) this.keep(gap);
    }
    this.prevStart = now;
    this.prevCtx = null;
    this.render.reset();
    this.game.reset();
    this.start = this.env.now();
  }

  /** フレームの終わり。ctx が null のフレーム（隠れている間など）は数えない。 */
  frameEnd(ctx: FrameCtx | null): void {
    this.prevWork = this.env.now() - this.start;
    this.prevCtx = ctx;
  }

  /** 隠れていた・止まっていた後は、次のフレームとの間を数えない。 */
  skip(): void {
    this.prevStart = 0;
    this.prevCtx = null;
  }

  private keep(gap: number): void {
    const ctx = this.prevCtx!;
    const f: HeavyFrame = {
      ...ctx, sinceRotate: r1(ctx.sinceRotate), sinceSave: r1(ctx.sinceSave), updates: this.game.begins,
      gap: r1(gap), work: r1(this.prevWork), t: r1((this.env.now() - this.t0) / 1000), render: top(this.render.ms), game: top(this.game.ms),
    };
    if (this.frames.length < MAX_FRAMES) { this.frames.push(f); return; }
    // いっぱいなら、いちばん間の短いものと入れ替える（いちばん重いフレームを残す）。
    let mi = 0;
    for (let i = 1; i < this.frames.length; i++) if (this.frames[i].gap < this.frames[mi].gap) mi = i;
    this.dropped++;
    if (this.frames[mi].gap < gap) this.frames[mi] = f;
  }

  /** 溜めた分を取り出し、空にする。数えたフレームがなければ null。 */
  take(): PerfPart | null {
    if (!this.hist.some((n) => n > 0)) return null;
    const out: PerfPart = { ...this.env.screen(), hist: this.hist, frames: this.frames, dropped: this.dropped };
    this.hist = new Array(BUCKETS.length + 1).fill(0);
    this.frames = [];
    this.dropped = 0;
    return out;
  }
}

export function bucketOf(ms: number): number {
  for (let i = 0; i < BUCKETS.length; i++) if (ms < BUCKETS[i]) return i;
  return BUCKETS.length;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** 重い順に MAX_SEGS まで。0.1ms に丸め、それより短いものは落とす。 */
function top(m: Map<string, number>): [string, number][] {
  const out: [string, number][] = [];
  for (const [k, v] of m) if (v >= 0.1) out.push([k, r1(v)]);
  out.sort((a, b) => b[1] - a[1]);
  return out.length > MAX_SEGS ? out.slice(0, MAX_SEGS) : out;
}
