// TypeScript の道具を esbuild でまとめて走らせる：node tools/run.mjs tools/play.ts 引数…
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , entry, ...args] = process.argv;
if (!entry) throw new Error('使い方：node tools/run.mjs <道具.ts> [引数…]');
const dir = mkdtempSync(join(tmpdir(), 'lychgate-')), out = join(dir, 'tool.mjs');
try {
  await build({ entryPoints: [entry], outfile: out, bundle: true, platform: 'node', format: 'esm', target: 'node26', sourcemap: 'inline', logLevel: 'error', define: { 'import.meta.env': '{}' }, external: ['node:*', 'playwright'] });
  process.argv = [process.argv[0], entry, ...args];
  await import(pathToFileURL(out).href);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
