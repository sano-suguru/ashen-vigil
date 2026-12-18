// 撮影済みの素材からフレームを抽出して並べる。現在のシーンには依存しない。
import { join } from 'node:path';
import { createTake, fileHash, finishTake, mediaPath, readTake, sourceVersion } from './files.mjs';
import { fileInfo, focusIndex, runAnalysis, sheetFrames } from './verify.mjs';

export function frameIndex(take, key) {
  if (take.kind === 'compare') {
    const i = take.candidates.findIndex(c => c.id === key);
    if (i < 0) throw new Error('比較画像は -01 などを含む候補 ID を指定してください');
    return i;
  }
  const [id, frame] = key.split('@');
  if (id !== take.id || !take.frames?.length) throw new Error('画像・動画の ID または比較画像の候補 ID を指定してください');
  if (frame != null) {
    if (Number(frame) >= take.frames.length) throw new Error(`${id} のコマ番号は 0〜${take.frames.length - 1} です`);
    return Number(frame);
  }
  const focus = focusIndex(take);
  return focus < 0 ? Math.floor(take.frames.length / 2) : focus;
}

export async function makeSheet({ ids, columns }, signal) {
  const take = { ...createTake('sheet'), source: sourceVersion(), sheetColumns: columns, candidates: [] };
  const sources = new Map(), seen = new Set(), extract = [];
  for (const [i, key] of ids.entries()) {
    const original = key.split(/[@-]/)[0];
    if (!sources.has(original)) {
      const source = readTake(original);
      if (!source.frames?.length) throw new Error(`${key} に画像がありません`);
      sources.set(original, { source, labels: sheetFrames(source) });
    }
    const { source, labels } = sources.get(original);
    const index = frameIndex(source, key);
    const f = source.frames[index], c = source.candidates?.[index];
    const movie = ['preview', 'render'].includes(source.kind);
    const file = source.files[movie ? 0 : index];
    const path = mediaPath(source.dir, file.name);
    if (!seen.has(path)) {
      if (file.hash !== fileHash(path)) throw new Error(`${key} の素材が保存時と異なります。撮り直してください`);
      seen.add(path);
    }
    const id = take.id + '-' + String(i + 1).padStart(2, '0');
    const recipe = c?.recipe ?? { ...source.recipe, tick: f.tick, time: f.time };
    const validation = c?.validation ?? source.validation;
    const digest = c?.digest ?? (source.plan?.stopTick === f.tick ? source.digest : undefined);
    take.candidates.push({ id, key, index, source: source.source, recipe, digest, validation });
    const label = labels[index];
    extract.push({ path, index, output: source.output, count: source.frames.length,
      frame: { ...label, label: label.label.replace(/^\S+/, id), note: (validation.ok ? '' : 'CHECK   ') + label.note } });
  }
  const output = join(take.dir, 'sheet.png');
  take.output = await runAnalysis({ extract, sheet: output, columns }, signal);
  take.files = [fileInfo(take.dir, 'sheet.png')];
  finishTake(take);
  return { id: take.id, output, sheet: output, manifest: join(take.dir, 'manifest.json'),
    candidates: take.candidates.map(({ id, key, index, recipe, validation }) =>
      ({ id, key, index, scene: recipe.scene.name, time: recipe.time, ok: validation.ok })) };
}
