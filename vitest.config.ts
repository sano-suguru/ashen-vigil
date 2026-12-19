import { existsSync } from 'node:fs';
import { availableParallelism, totalmem } from 'node:os';
import { relative, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

// CI は速いテストを何台かに分けて走らせる（--shard。.github/workflows/check.yml）。Vitest の既定はファイルの名前のハッシュで分けるので、
// 重いファイルが一台に寄ると、その一台を待つことになる。重いファイルを先に、その時いちばん軽い台へ一つずつ配る。
// 重さは4ワーカーで通常・全件を走らせた時の平均秒数。30秒以上を個別に、残りはその平均の7秒で見積もる。
const HEAVY: Record<string, number> = {
  'tests/rules/birth.test.ts': 166,
  'tests/rules/flow-between.test.ts': 151,
  'tests/rules/world.test.ts': 120,
  'tests/rules/scatter.test.ts': 64,
  'tests/rules/flow.test.ts': 63,
  'tests/rules/holycity-life.test.ts': 62,
  'tests/rules/settlement.test.ts': 53,
  'tests/rules/cliffs.test.ts': 51,
  'tests/rules/source.test.ts': 42,
  'tests/rules/werewolf.test.ts': 39,
  'tests/rules/snow.test.ts': 36,
  'tests/rules/watch.test.ts': 35,
  'tests/rules/altar.test.ts': 31,
};
for (const f of Object.keys(HEAVY)) if (!existsSync(resolve(import.meta.dirname, f))) throw new Error(`vitest.config.ts の HEAVY にあるファイルがない：${f}`);

class BalancedSequencer extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    // 全件実行では、40シードなど時間のかかる検査を先に配る。最後に一台だけ残るのを避ける。
    // 同じ組の中では、前回落ちたファイルや長くかかったファイルを先にする Vitest の順を保つ。
    const order = await super.sort(files);
    return order.sort((a, b) => Number(b.project.name === 'slow') - Number(a.project.name === 'slow'));
  }

  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const root = this.ctx.config.root;
    const weight = (s: TestSpecification) => HEAVY[relative(root, s.moduleId).replaceAll('\\', '/')] ?? 7;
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

// ゲームの計算に加え、V8 のコンパイルや GC も CPU を使う。4 CPU では3並列が4並列より速かった。
// 世界の作り置きで1ワーカーの最大 RSS が 2 GiB 近くになる。メモリの4分の1はほかの処理に残す。
const memory = Math.min(totalmem(), process.constrainedMemory() || Infinity);
const workers = Math.max(1, Math.min(Math.ceil(availableParallelism() * 0.75), Math.floor(memory * 0.75 / (2 * 1024 ** 3))));

// テストの道具（Vitest）。ゲームの状態部分は画面なしで動くので、node の上で走らせる。
//   fast：① 規則のテスト（tests/rules）と ② 通しの流れ（tests/flows）。ふだん走らせる。
//   slow：③ 多くのシードでの約束（tests/seeds）。load：④ 長く流すテスト（tests/long）。変更を終えた時に両方走らせる。
// 使い方は tools/README.md。
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    // 世界をいくつも作ったり何日も流したりするため、既定の 5 秒では足りない。
    testTimeout: 120_000,
    hookTimeout: 120_000,
    reporters: ['default'],
    maxWorkers: workers,
    // ファイルごとにモジュールを読み直さない。世界の作り置き（tests/world-cache.ts）がファイルをまたいで効き、
    // 同じシードの世界を作り直さずに済む（全体のおよそ 4 割が、ファイルごとの世界づくりだった）。
    // そのため、ゲームの状態はモジュールに置かず Game に置く（前のファイルのゲームの値が、次のファイルに漏れる）。
    isolate: false,
    sequence: { sequencer: BalancedSequencer },
    projects: [
      { extends: true, test: { name: 'fast', include: ['tests/rules/**/*.test.{ts,mjs}', 'tests/flows/**/*.test.ts'] } },
      { extends: true, test: { name: 'slow', include: ['tests/seeds/**/*.test.ts'] } },
      // ほかのテストと競合すると、メインスレッドの CPU 時間でも負荷の上限を超えることがある。
      // 同時に一つだけ、ファイルごとに新しいプロセスで測る。作り置きや直前の処理の影響も持ち越さない。
      { extends: true, test: {
        name: 'load', include: ['tests/long/**/*.test.ts'],
        sequence: { groupOrder: 1 }, fileParallelism: false, isolate: true,
      } },
    ],
  },
});
