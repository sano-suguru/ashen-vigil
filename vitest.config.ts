import { availableParallelism, totalmem } from 'node:os';
import { defineConfig } from 'vitest/config';

// ゲームの計算に加え、V8 のコンパイルや GC も CPU を使う。4 CPU では3並列が4並列より速かった。メモリの4分の1はほかの処理に残す。
const memory = Math.min(totalmem(), process.constrainedMemory() || Infinity);
const workers = Math.max(1, Math.min(Math.ceil(availableParallelism() * 0.75), Math.floor(memory * 0.75 / 1024 ** 3)));

// ゲームの状態部分は画面なしで動くので、node の上で走らせる。
//   fast：規則・描画の計算（tests/rules）。ふだん走らせる。
//   slow：自動プレイで最後まで通す（tests/plays）。load：一更新の CPU 時間（tests/load）。変更を終えた時に両方走らせる。
// 使い方は tools/README.md。
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    reporters: ['default'],
    maxWorkers: workers,
    // ファイルごとにモジュールを読み直さない。そのため、ゲームの状態はモジュールに置かず Game に置く（前のファイルの値が、次のファイルに漏れる）。
    isolate: false,
    projects: [
      { extends: true, test: { name: 'fast', include: ['tests/rules/**/*.test.ts'] } },
      { extends: true, test: { name: 'slow', include: ['tests/plays/**/*.test.ts'], testTimeout: 1_200_000 } },
      // ほかのテストと競合すると、CPU 時間でも上限を超えることがある。同時に一つだけ、新しいプロセスで測る。
      { extends: true, test: { name: 'load', include: ['tests/load/**/*.test.ts'], testTimeout: 300_000, sequence: { groupOrder: 1 }, fileParallelism: false, isolate: true } },
    ],
  },
});
