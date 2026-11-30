import { defineConfig } from 'vitest/config';

// 確かめの道具（Vitest）。ゲームの状態部分は画面なしで動くので、node の上で走らせる。
//   fast：① 規則の確かめ（tests/rules）と ② 通しの流れ（tests/flows）。ふだん走らせる。
//   slow：③ 多くの種での約束（tests/seeds）と ④ 長く流す確かめ（tests/long）。変更を終えた時に走らせる。
// 使い方は tools/README.md。
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    // 世界を作るのに 0.3 秒ほどかかり、何日も流す確かめもあるので、既定の 5 秒では足りない。
    testTimeout: 120_000,
    hookTimeout: 120_000,
    reporters: ['default'],
    // 確かめはどれも CPU を使い切るので、CPU の数だけ同時に走らせる。
    maxWorkers: '100%',
    projects: [
      { extends: true, test: { name: 'fast', include: ['tests/rules/**/*.test.ts', 'tests/flows/**/*.test.ts'] } },
      { extends: true, test: { name: 'slow', include: ['tests/seeds/**/*.test.ts', 'tests/long/**/*.test.ts'] } },
    ],
  },
});
