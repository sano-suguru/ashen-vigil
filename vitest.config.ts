import { defineConfig } from 'vitest/config';

// テストの道具（Vitest）。ゲームの状態部分は画面なしで動くので、node の上で走らせる。
//   fast：① 規則のテスト（tests/rules）と ② 通しの流れ（tests/flows）。ふだん走らせる。
//   slow：③ 多くのシードでの約束（tests/seeds）と ④ 長く流すテスト（tests/long）。変更を終えた時に走らせる。
// 使い方は tools/README.md。
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    // 世界を作るのに 0.3 秒ほどかかり、何日も流すテストもあるので、既定の 5 秒では足りない。
    testTimeout: 120_000,
    hookTimeout: 120_000,
    reporters: ['default'],
    // テストはどれも CPU を使い切るので、CPU の数だけ同時に走らせる。
    maxWorkers: '100%',
    // ファイルごとにモジュールを読み直さない。世界の作り置き（tests/world-cache.ts）がファイルをまたいで効き、
    // 同じシードの世界を作り直さずに済む（全体のおよそ 4 割が、ファイルごとの世界づくりだった）。
    // そのため、ゲームの状態はモジュールに置かず Game に置く（前のファイルのゲームの値が、次のファイルに漏れる）。
    isolate: false,
    projects: [
      { extends: true, test: { name: 'fast', include: ['tests/rules/**/*.test.ts', 'tests/flows/**/*.test.ts'] } },
      { extends: true, test: { name: 'slow', include: ['tests/seeds/**/*.test.ts', 'tests/long/**/*.test.ts'] } },
    ],
  },
});
