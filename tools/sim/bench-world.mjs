// 世界の広さを変えて bench-world.ts を走らせ、表にする。倍率は、いまの constants.ts の WORLD_W・WORLD_H に対して掛ける（1 = いまの広さ）。
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const scales = (process.argv[2] ?? '0.5,1').split(',').map(Number);
// keep：集落・場所・物の数を今の広さのまま据え置き、間だけを広げる（AREA_K を今の値に止める）。
const keep = process.argv[3] === 'keep';

/** constants.ts の世界の広さを s 倍に書き換える。広さの書き方が変わって当たらなければ止める（黙って今の広さで測らないように）。 */
function scaleWorld(src, s) {
  let hits = 0;
  const out = src.replace(/(export const WORLD_[WH] = )(\d+);/g, (_m, head, n) => {
    hits++;
    return `${head}${Math.round(Number(n) * s)};`;
  });
  if (hits !== 2) throw new Error(`constants.ts の WORLD_W・WORLD_H が見つからない（${hits} 個）`);
  if (!keep) return out;
  const k = out.replace(/export const AREA_K = \(WORLD_W \* WORLD_H\)/, `export const AREA_K = (WORLD_W * WORLD_H) / ${s * s}`);
  if (k === out) throw new Error('constants.ts の AREA_K が見つからない');
  return k;
}
for (const s of scales) {
  const out = path.join(here, '.out', `bench-${s}.mjs`);
  await build({
    entryPoints: [path.join(here, 'bench-world.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error',
    plugins: [{
      name: 'scale', setup(b) {
        b.onLoad({ filter: /game[\\/]constants\.ts$/ }, async (args) => ({
          loader: 'ts',
          contents: scaleWorld(fs.readFileSync(args.path, 'utf8'), s),
        }));
      },
    }],
  });
  const boot = path.join(here, '.out', 'bench-boot.mjs');
  fs.writeFileSync(boot, `globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
const ctx2d=new Proxy({},{get:(_t,p)=>p==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):p==='measureText'?()=>({width:10}):()=>{},set:()=>true});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx2d})};
await import(process.argv[2]);`);
  process.stdout.write(execFileSync('node', ['--max-old-space-size=4096', '--expose-gc', boot, pathToFileURL(out).href], { encoding: 'utf8' }));
}
