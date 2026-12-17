// 告知映像で使う場面を撮る。連番の実体は共有の撮影履歴に残し、編集に渡す索引だけ差し替える。
// node tools/trailer/capture.mjs [--preview] [holy clash ...]        字幕だけなら captions
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Studio } from '../capture/api.mjs';
import { json, sceneOf, writeJson } from '../capture/files.mjs';
import { captions } from './captions.mjs';

const args = process.argv.slice(2);
const preview = args.includes('--preview');
const out = join(import.meta.dirname, 'out', ...(preview ? ['preview'] : []));
const seed = Number(process.env.SEED ?? 12345);
const edits = Object.values(json(join(import.meta.dirname, 'edits.json')));
const shots = new Set(edits.flatMap(edit => edit.clips.map(c => c.shot)));
const picks = args.filter(arg => arg !== '--preview');
for (const name of picks) {
  if (!shots.has(name) && name !== 'captions') throw new Error(`edits.json に場面「${name}」がありません`);
}
const want = name => !picks.length || picks.includes(name);
const planned = [...shots].filter(want);

mkdirSync(out, { recursive: true });
const file = join(out, 'sources.json');
const old = planned.length && existsSync(file) && json(file);
const sources = old?.seed === seed ? old : { version: 1, seed, shots: {} };
// 起動や途中の場面で止まっても、まだ撮っていない場面の旧素材を編集に混ぜない。字幕だけなら索引はそのまま。
if (planned.length) {
  for (const name of planned) sources.shots[name] = null;
  writeJson(file, sources);
}
const studio = await Studio.open();
try {
  for (const name of planned) {
    try {
      const scene = sceneOf(name);
      const result = await studio.run(preview
        ? { cmd: 'still', scene, seed, full: true, stills: 3 }
        : { cmd: 'frames', scene, seed });
      console.log(JSON.stringify(result));
      if (!result.success) { process.exitCode = 1; continue; }
      sources.shots[name] = result.id;
      writeJson(file, sources);
    } catch (error) {
      console.error(name, error.message);
      process.exitCode = 1;
      if (!studio.runtime.healthy) break;
    }
  }
  if (want('captions')) {
    const dir = join(out, 'captions');
    mkdirSync(dir, { recursive: true });
    const count = await captions(studio.runtime.page, dir);
    studio.runtime.check();
    console.log(JSON.stringify({ captions: count, dir }));
  }
} finally { await studio.close(); }
