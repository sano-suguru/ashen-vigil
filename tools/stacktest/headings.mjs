// tools/stacktest/headings.ts を esbuild で束ね、tools/sim/run.mjs と同じ最小限の土台で node で走らせる。
// 使い方：node tools/stacktest/headings.mjs

import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { rmSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
// 第2引数が --world などなら、それぞれの道具を走らせる。
const modes = {};
const mode = modes[process.argv[2]] ?? 'entry';
if (mode !== 'entry') process.argv.splice(2, 1);
// 同時に走らせても書き出しがぶつからないよう、プロセスごとに別の名前にし、終わったら消す。
const out = path.join(here, 'out', `${mode}-${process.pid}.mjs`);
process.on('exit', () => rmSync(out, { force: true }));

await build({
  entryPoints: [path.join(here, 'headings.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: out,
  logLevel: 'error',
});

// ゲームの状態部分は描画を使わないが、モジュールの読み込みで触れるものだけ用意する。
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx2d = new Proxy({}, {
  get: (_t, p) => (p === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : p === 'measureText' ? () => ({ width: 10 }) : () => {}),
  set: () => true,
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

await import(pathToFileURL(out).href);
