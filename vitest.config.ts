import { existsSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

// CI は速いテストを何台かに分けて走らせる（--shard。.github/workflows/check.yml）。Vitest の既定はファイルの名前のハッシュで分けるので、
// 重いファイルが一台に寄ると、その一台を待つことになる。重いファイルを先に、その時いちばん軽い台へ一つずつ配る。
// 重さは手元で測った秒で、ここにないファイルは 3 秒とみる。分け方にしか使わないので、ずれても遅くなるだけで、テストは欠けない。
const HEAVY: Record<string, number> = {
  'tests/rules/flow-between.test.ts': 65,
  'tests/rules/weather-flow.test.ts': 54,
  'tests/rules/world.test.ts': 53,
  'tests/rules/oath.test.ts': 47,
  'tests/rules/flow.test.ts': 32,
  'tests/rules/scatter.test.ts': 32,
  'tests/rules/life.test.ts': 31,
  'tests/rules/birth.test.ts': 27,
  'tests/rules/settlement.test.ts': 25,
  'tests/rules/snow.test.ts': 22,
  'tests/rules/watch.test.ts': 22,
  'tests/rules/source.test.ts': 21,
  'tests/rules/cliffs.test.ts': 18,
  'tests/rules/werewolf.test.ts': 17,
  'tests/rules/altar.test.ts': 15,
  'tests/rules/brawl.test.ts': 15,
  'tests/rules/wade.test.ts': 15,
};
for (const f of Object.keys(HEAVY)) if (!existsSync(resolve(import.meta.dirname, f))) throw new Error(`vitest.config.ts の HEAVY にあるファイルがない：${f}`);

class BalancedSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const root = this.ctx.config.root;
    const weight = (s: TestSpecification) => HEAVY[relative(root, s.moduleId).replaceAll('\\', '/')] ?? 3;
    const order = [...files].sort((a, b) => weight(b) - weight(a) || (a.moduleId < b.moduleId ? -1 : a.moduleId > b.moduleId ? 1 : 0) || (a.project.name < b.project.name ? -1 : a.project.name > b.project.name ? 1 : 0));
    const load = new Array<number>(count).fill(0);
    const mine: TestSpecification[] = [];
    for (const s of order) {
      let k = 0;
      for (let i = 1; i < count; i++) if (load[i] < load[k]) k = i;
      load[k] += weight(s);
      if (k === index - 1) mine.push(s);
    }
    return mine;
  }
}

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
    sequence: { sequencer: BalancedSequencer },
    projects: [
      { extends: true, test: { name: 'fast', include: ['tests/rules/**/*.test.{ts,mjs}', 'tests/flows/**/*.test.ts'] } },
      { extends: true, test: { name: 'slow', include: ['tests/seeds/**/*.test.ts', 'tests/long/**/*.test.ts'] } },
    ],
  },
});
