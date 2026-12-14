// 世界の広さを変えて bench-world.ts を走らせ、表にする。1 = いまの 6144×3072、0.5 = 第2段階の 3072×1536。
import { build } from 'esbuild';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const scales = (process.argv[2] ?? '0.5,1').split(',').map(Number);
for (const s of scales) {
  const out = path.join(here, '.out', `bench-${s}.mjs`);
  await build({
    entryPoints: [path.join(here, 'bench-world.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error',
    plugins: [{
      name: 'scale', setup(b) {
        b.onLoad({ filter: /game[\\/]constants\.ts$/ }, async (args) => ({
          loader: 'ts',
          contents: fs.readFileSync(args.path, 'utf8').replace('WORLD_W = 6144', `WORLD_W = ${6144 * s}`).replace('WORLD_H = 3072', `WORLD_H = ${3072 * s}`),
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
