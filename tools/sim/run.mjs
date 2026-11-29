// tools/sim/entry.ts を esbuild で束ね、ブラウザの代わりの最小限の土台を用意して node で走らせる。
// 使い方：npm run sim -- <種> <日数> [fight|idle]
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '.out', 'sim.mjs');

await build({
  entryPoints: [path.join(here, 'entry.ts')],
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
