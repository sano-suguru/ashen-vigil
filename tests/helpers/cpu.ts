import { appendFileSync } from 'node:fs';

// 負荷のテストの時計：壁の時計ではなく、このプロセスが使った CPU の時間（ms）で測る。
// テストは CPU の数だけ別のプロセスで同時に走るので、同じ機械のほかの作業や仮想機械の割り込みに待たされた間も、壁の時計には入る。
// 一度だけ数百 ms 待たされると、ゲームの負荷と関係なく上限を超えて落ちていた（ふだん 20〜40 ms の 1 フレームが 512 ms）。
// CPU の時間なら、実際に計算した分（ごみ集めも含む）だけを数える。
export function cpuMs(): number {
  const u = process.cpuUsage();
  return (u.user + u.system) / 1000;
}

/**
 * 測った負荷を、GitHub Actions の実行の要約（GITHUB_STEP_SUMMARY）に一行足す。手元では何もしない。
 * 通ったテストは値を出さないので、CI の機械で上限までどれだけ余裕があるかを、ここで見る。
 */
export function recordLoad(label: string, value: number, limit: number): void {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  appendFileSync(file, `| ${label} | ${value < 10 ? value.toFixed(1) : Math.round(value)} | ${limit} | ${(value / limit * 100).toFixed(0)}% |\n`);
}
