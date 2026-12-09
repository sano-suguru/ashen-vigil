// 開発時だけの、1 フレームの描画の内訳（?prof）。負荷を直す前に、実機で何に時間がかかっているかを見るための道具。
// ?prof       区切りで待たずに測る。各段の主スレッドの時間（命令を出す時間）と、フレームの間隔。
//             GPU が描き終えるのを待つ時間は、待たされた所（多くは仕上げへの受け渡し）に出る。
// ?prof=0・?prof=off は測らない。
// ?prof=sync  区切りごとに、2D の絵と WebGL が描き終えるのを待ってから測る。GPU の塗りも各段に分けて出る。
//             待つ分だけ全体は普段より遅くなる。2D の絵を読み返すので、ブラウザがその絵を GPU から外すこともある。

export type ProfMode = 'off' | 'cpu' | 'sync';

export function profMode(): ProfMode {
  if (!import.meta.env.DEV || typeof location === 'undefined') return 'off';
  const m = /[?&]prof(?:=(\w*))?(?:&|$)/.exec(location.search);
  if (!m || m[1] === '0' || m[1] === 'off') return 'off';
  return m[1] === 'sync' ? 'sync' : 'cpu';
}

/** 見せる間隔（秒）。この間の平均を出す。 */
const WINDOW = 1;

export class FrameProf {
  readonly mode: ProfMode;
  private sync: () => void;
  private acc = new Map<string, number>();
  private frames = 0;
  private renderSum = 0;
  private gapSum = 0;
  private gaps = 0;
  private last = 0;
  private start = 0;
  private prevStart = 0;
  /** 直近の窓の平均（ms）。重い順。 */
  rows: [string, number][] = [];
  renderMs = 0;
  /** フレームの始まりから次の始まりまで（ms）。 */
  intervalMs = 0;

  constructor(mode: ProfMode, sync: () => void) {
    this.mode = mode;
    this.sync = sync;
  }

  begin(): void {
    if (this.mode === 'sync') this.sync();
    const t = performance.now();
    if (this.prevStart) { this.gapSum += t - this.prevStart; this.gaps++; }
    this.prevStart = t;
    this.start = this.last = t;
  }

  /** 前の区切りからここまでを name に足す。 */
  mark(name: string): void {
    if (this.mode === 'sync') this.sync();
    const t = performance.now();
    this.acc.set(name, (this.acc.get(name) ?? 0) + t - this.last);
    this.last = t;
  }

  end(): void {
    this.renderSum += this.last - this.start;
    this.frames++;
    if (this.gapSum / 1000 >= WINDOW) {
      const n = this.frames;
      this.rows = [...this.acc].map(([k, v]) => [k, v / n] as [string, number]).sort((a, b) => b[1] - a[1]);
      this.renderMs = this.renderSum / n;
      this.intervalMs = this.gapSum / this.gaps;
      this.acc.clear();
      this.frames = 0;
      this.renderSum = 0;
      this.gapSum = 0;
      this.gaps = 0;
    }
  }

  /** 書き写せる形の文字。 */
  text(head: string): string {
    const lines = [head, `描画 ${this.renderMs.toFixed(2)}ms　フレーム間隔 ${this.intervalMs.toFixed(1)}ms（${this.intervalMs > 0 ? Math.round(1000 / this.intervalMs) : 0} fps）`];
    for (const [k, v] of this.rows) lines.push(`${v.toFixed(2).padStart(6)}ms  ${k}`);
    return lines.join('\n');
  }
}

/**
 * 1 フレームの区切りごとの時間（ms）。負荷の記録（src/perf）が、本番でも毎フレーム使う。
 * 平均にせず、そのフレームの値をそのまま持つ（スパイクを拾うため）。同じ名前は足し合わせる（1 フレームに何度も呼ばれる区切り）。
 */
export class FrameMarks {
  readonly ms = new Map<string, number>();
  /** このフレームで begin した回数（ゲームなら、進めた tick の数）。 */
  begins = 0;
  private last = 0;

  /** フレームの初めに呼ぶ。前のフレームの値は消える。 */
  reset(): void {
    this.ms.clear();
    this.begins = 0;
  }

  /** 測り始める。reset はしない（1 フレームに何度も始まる区切り：ゲームの 1 tick など）。 */
  begin(): void {
    this.begins++;
    this.last = performance.now();
  }

  /** 前の区切り（か begin）からここまでを name に足す。 */
  mark(name: string): void {
    const t = performance.now();
    this.ms.set(name, (this.ms.get(name) ?? 0) + t - this.last);
    this.last = t;
  }

  total(): number {
    let s = 0;
    for (const v of this.ms.values()) s += v;
    return s;
  }
}
