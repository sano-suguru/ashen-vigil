import { build } from 'esbuild';
import { expect, test } from 'vitest';

test('画面なしで動かすゲームから描画・UI・音・Worker を実行時に import しない', async () => {
  // sim と同じ方法でバンドルする。型だけの参照は消え、別のファイルを経由した import も残る。
  const { metafile } = await build({
    entryPoints: ['src/game/game.ts'], bundle: true, platform: 'node', format: 'esm',
    write: false, metafile: true,
  });
  const violations: string[] = [];
  for (const [from, file] of Object.entries(metafile.inputs)) {
    for (const { path } of file.imports) {
      if (/^(src\/(render|ui|audio)|worker)\//.test(path)) violations.push(`${from} → ${path}`);
    }
  }
  expect(violations, '画面側からゲームを参照し、型だけなら import type を使う').toEqual([]);
});
