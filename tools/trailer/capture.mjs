// 告知映像で使う場面を撮る。連番の実体は共有の撮影履歴に残し、編集に渡す索引だけ差し替える。
// node tools/trailer/capture.mjs [--preview] [holy clash ...]        字幕だけなら captions
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Studio } from '../capture/api.mjs';
import { json, sceneOf, writeJson } from '../capture/files.mjs';
import { captions } from './captions.mjs';

const args = process.argv.slice(2);
const preview = args.includes('--preview');
const out = join(import.meta.dirname, 'out', ...(preview ? ['preview'] : []));
const rawSeed = process.env.SEED?.trim() ?? '12345';
const seed = Number(rawSeed);
const edits = Object.values(json(join(import.meta.dirname, 'edits.json')));
const shots = new Set(edits.flatMap(edit => edit.clips.map(c => c.shot)));
const picks = args.filter(arg => arg !== '--preview');
for (const name of picks) {
  if (!shots.has(name) && name !== 'captions') throw new Error(`edits.json に場面「${name}」がありません`);
}
const want = name => !picks.length || picks.includes(name);
const planned = [...shots].filter(want);
// シードを替えると以前の場面を全部外す。場面の検証と同じ範囲を、索引に触る前に確かめる。
if (planned.length && (!rawSeed || !Number.isInteger(seed) || seed < -2147483648 || seed > 4294967295)) {
  throw new Error('SEED は -2147483648〜4294967295 の整数で指定してください');
}

mkdirSync(out, { recursive: true });
const file = join(out, 'sources.json');
const old = planned.length && existsSync(file) && json(file);
const sources = old?.seed === seed ? old : { version: 1, seed, shots: {} };
// 起動や途中の場面で止まっても、まだ撮っていない場面の旧素材を編集に混ぜない。
if (planned.length) {
  for (const name of planned) sources.shots[name] = null;
  writeJson(file, sources);
}
// 字幕の初回撮影が中断しても、移行前の字幕に戻らないよう起動前に印を付ける。
const captionIndex = join(out, 'captions.json');
if (want('captions')) writeJson(captionIndex, { version: 1, dir: null });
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
    const root = join(out, 'captions');
    mkdirSync(root, { recursive: true });
    const dir = mkdtempSync(join(root, 'set-'));
    const count = await captions(studio.runtime.page, dir);
    studio.runtime.check();
    writeJson(captionIndex, { version: 1, dir: basename(dir) });
    console.log(JSON.stringify({ captions: count, dir }));
  }
} finally { await studio.close(); }
