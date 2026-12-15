import { appendFileSync } from 'node:fs';

// 負荷のテストの時計：実時間ではなく、メインスレッド（ゲームを計算するスレッド）が使った CPU の時間（ms）で測る。
// テストは CPU の数だけ別のプロセスで同時に走るので、同じマシンのほかの作業や仮想マシンの割り込みに待たされた間も、実時間には入る。
// 一度だけ数百 ms 待たされると、ゲームの負荷と関係なく上限を超えて落ちていた（ふだん 20〜40 ms の 1 フレームが 512 ms）。
// プロセス全体の CPU の時間も使わない。V8 がほかのスレッドで行う JIT コンパイルと GC まで足され（世界づくりでは計算の 1.5 倍ほどになった）、
// プレイヤーの待つ時間（それらはメインスレッドと並んで走る）より大きく出る。メインスレッドが自分で行う GC は数えるが、
// ほかのスレッドの GC を待って止まる間は数えないので、プレイヤーの待つ時間より少し小さく出ることがある。
export function cpuMs(): number {
  const u = process.threadCpuUsage();
  return (u.user + u.system) / 1000;
}

/**
 * 測った負荷を、LOAD_REPORT の指すファイルに表の一行として足す。指していなければ（手元では）何もしない。
 * 通ったテストは値を出さないので、CI の機械で上限までどれだけ余裕があるかを、ここで見る（.github/workflows/check.yml が並べ替えて要約に出す）。
 */
export function recordLoad(label: string, value: number, limit: number): void {
  const file = process.env.LOAD_REPORT;
  if (!file) return;
  appendFileSync(file, `| ${label} | ${value < 10 ? value.toFixed(1) : Math.round(value)} | ${limit} | ${(value / limit * 100).toFixed(0)}% |\n`);
}
