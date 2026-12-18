// tools/sim/entry.ts を esbuild でバンドルし、ブラウザ API の最小限のモックを用意して node で走らせる。
// 使い方：npm run sim -- <シード> <日数> [fight|idle]
//        npm run sim:world・sim:worlds・sim:variety・sim:infection・sim:frames など（第2引数でツールを選ぶ。tools/README.md）
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { rmSync } from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
// 第2引数が --world などなら、それぞれのツールを走らせる。
const modes = { '--assault': 'assault', '--world': 'world', '--worlds': 'worlds', '--variety': 'variety', '--infection': 'infection', '--lives': 'lives', '--footprints': 'footprints', '--walk': 'walk', '--stock': 'stock', '--raid': 'raid', '--frames': 'frames', '--map': 'map', '--ground': 'ground', '--slope': 'slope' };
const mode = modes[process.argv[2]] ?? 'entry';
if (mode !== 'entry') process.argv.splice(2, 1);
// 同時に走らせても出力ファイルがぶつからないよう、プロセスごとに別の名前にし、終わったら消す。
const out = path.join(here, '.out', `${mode}-${process.pid}.mjs`);
process.on('exit', () => rmSync(out, { force: true }));

await build({
  entryPoints: [path.join(here, `${mode}.ts`)],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: out,
  logLevel: 'error',
});

// ゲームの状態部分は描画を使わないが、モジュールの import 時にアクセスするものだけ用意する。
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx2d = new Proxy({}, {
  get: (_t, p) => (p === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : p === 'measureText' ? () => ({ width: 10 }) : () => {}),
  set: () => true,
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

await import(pathToFileURL(out).href);
