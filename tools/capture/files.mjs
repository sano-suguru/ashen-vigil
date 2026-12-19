// 再生条件と素材は別々に保存する。同じ条件の再撮影にも新しいディレクトリを作り、成功後にキャッシュインデックスを更新する。
import { createHash, randomBytes } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { closeSync, existsSync, globSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, readSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';

export const root = resolve(import.meta.dirname, '../..');
// テストや作業者ごとに出力先を変えると、制御用ソケットも分かれる。
export const out = process.env.CAPTURE_OUT ? resolve(process.env.CAPTURE_OUT) : join(import.meta.dirname, 'out');
const scenesDir = join(import.meta.dirname, 'scenes');
const types = { c: 'compare', i: 'still', p: 'preview', r: 'render', s: 'search', f: 'frames', b: 'benchmark', g: 'sheet' };
const version = 1;

export function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} は JSON オブジェクトで指定してください`);
  return value;
}

// 配列は全体を置換する。day と season を切り替える場合など、設定を削除するには null を指定する。
export function merge(base, patch) {
  const result = base && typeof base === 'object' && !Array.isArray(base) ? { ...base } : {};
  for (const [key, v] of Object.entries(object(patch, '変更内容'))) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error(`変更できない項目です。 ${key}`);
    if (v === null) delete result[key];
    else if (typeof v === 'object' && !Array.isArray(v)) result[key] = merge(result[key], v);
    else result[key] = v;
  }
  return result;
}

function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])]));
  return v;
}

export const hash = value => createHash('sha256').update(Buffer.isBuffer(value) ? value : JSON.stringify(canonical(value))).digest('hex');

export function fileHash(path) {
  if (statSync(path).size < 8 * 1024 * 1024) return hash(readFileSync(path));
  const digest = createHash('sha256'), chunk = Buffer.allocUnsafe(1024 * 1024);
  const file = openSync(path, 'r');
  try {
    let size;
    while ((size = readSync(file, chunk))) digest.update(chunk.subarray(0, size));
    return digest.digest('hex');
  } finally { closeSync(file); }
}

let previous = new Map();
export function sourceVersion() {
  // Git の最新コミットだけでは未コミットの描画変更やアセット変更を見落とす。
  const digest = createHash('sha256');
  const current = new Map();
  const files = globSync(['src/**/*', 'tools/capture/*.{mjs,html,py}', 'tools/trailer/cards.mjs', 'vite.config.ts', 'package*.json'], { cwd: root });
  for (const name of files.sort()) {
    const path = join(root, name);
    const st = statSync(path, { bigint: true });
    if (!st.isFile()) continue;
    const last = previous.get(name);
    const stamp = [st.ino, st.size, st.ctimeNs, st.mtimeNs].join('/');
    const content = last?.stamp === stamp ? last.content : fileHash(path);
    current.set(name, { stamp, content });
    digest.update(name).update('\0').update(content);
  }
  previous = current;
  return digest.digest('hex');
}

export function json(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch (error) { throw new Error(`${path} を読み込めません。 ${error.message}`); }
}

export function writeJson(path, data) {
  const temp = join(dirname(path), '.' + randomBytes(10).toString('hex') + '.tmp');
  writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
  renameSync(temp, path);
}

export function checkedName(name) {
  if (typeof name !== 'string' || !/^[\p{L}\p{N}_-]{1,80}$/u.test(name)) throw new Error('名前は80文字以内の文字・数字・_・- で指定してください');
  return name;
}

export function sceneOf(value) {
  if (typeof value !== 'string') return object(value, 'シーン');
  const file = value.endsWith('.json') ? resolve(root, value) : join(scenesDir, checkedName(value) + '.json');
  if (!existsSync(file)) throw new Error(`シーン「${value}」がありません。scenes で一覧を確認してください`);
  return object(json(file), 'シーン');
}

export function scenes() {
  return readdirSync(scenesDir).filter(f => f.endsWith('.json')).sort().map(f => {
    const { name, duration, preset = 'open', grow, expect } = sceneOf(basename(f, '.json'));
    return { name, duration, preset, grow, expect };
  });
}

export function saveFile(name) {
  const file = checkedName(name) + '.json';
  if (Buffer.byteLength(file) > 255) throw new Error('保存名は UTF-8 で250バイト以内にしてください（.json を含めて255バイトまで）。');
  const dir = join(out, 'saved');
  mkdirSync(dir, { recursive: true });
  return join(dir, file);
}

export function idDir(id) {
  if (typeof id !== 'string' || !/^[ciprsfbg][0-9a-f]{12}$/.test(id)) throw new Error('撮影結果の ID を指定してください');
  return join(out, types[id[0]], id);
}

export function createTake(kind) {
  const prefix = Object.keys(types).find(k => types[k] === kind);
  const id = prefix + randomBytes(6).toString('hex');
  const dir = idDir(id);
  mkdirSync(dir, { recursive: true });
  return { version, id, kind, dir };
}

export function readTake(id) {
  const dir = idDir(id), data = json(join(dir, 'manifest.json'));
  if (data.id !== id || data.version !== version || data.kind !== types[id[0]]) throw new Error('撮影データの版か ID が異なります。条件から撮り直してください');
  return { ...data, dir };
}

export function selected(value) {
  const [id, index] = String(value).split('-');
  const entry = readTake(id).candidates?.[Number(index) - 1];
  if (!entry || entry.id !== value || !entry.recipe) throw new Error('比較画像か探索結果に出た候補の ID を指定してください');
  return entry;
}

export function mediaPath(dir, file) {
  if (!file || basename(file) !== file || !/^[\w-]+\.(png|mp4)$/.test(file)) throw new Error('素材のファイル名が不正です');
  return join(dir, file);
}

const cache = join(out, 'cache');
export function finishTake(take, cacheKey) {
  const { dir, ...data } = take;
  const file = join(dir, 'manifest.json');
  writeJson(file, data);
  if (cacheKey && data.validation.ok) {
    mkdirSync(cache, { recursive: true });
    writeJson(join(cache, cacheKey + '.json'), { id: data.id, manifest: hash(readFileSync(file)) });
  }
}

export function cached(key) {
  const file = join(cache, key + '.json');
  if (!existsSync(file)) return;
  try {
    const { id, manifest } = json(file);
    if (hash(readFileSync(join(idDir(id), 'manifest.json'))) !== manifest) return;
    const take = readTake(id);
    if (take.key !== key || !take.validation.ok || !take.files.length) return;
    if (take.files.every(f => fileHash(mediaPath(take.dir, f.name)) === f.hash)) return take;
  } catch { /* キャッシュが読めない場合や不完全な場合は再撮影する。 */ }
}

export function cacheInfo({ clear, limit = 20, offset = 0 } = {}) {
  const entries = [];
  let bytes = 0, removed = 0;
  for (const name of existsSync(cache) ? readdirSync(cache) : []) {
    if (!/^[0-9a-f]{64}\.json$/.test(name)) continue;
    const file = join(cache, name);
    if (clear) { unlinkSync(file); removed++; continue; }
    try {
      const take = readTake(json(file).id);
      const size = take.files.reduce((n, f) => n + statSync(mediaPath(take.dir, f.name)).size, 0);
      bytes += size;
      entries.push({ id: take.id, scene: take.recipe.scene.name, bytes: size });
    } catch { entries.push({ invalid: name }); }
  }
  return { bytes, removed, count: entries.length, entries: entries.slice(offset, offset + limit) };
}

// 指定したプレビュー ID とマニフェストで特定できるファイルだけを削除する。本番素材と保存済みの撮影条件は維持する。
export function prune({ ids, apply }) {
  if (!ids?.length) throw new Error('prune --ids p... のようにプレビューの ID を指定してください');
  const plans = [...new Set(ids)].map(id => {
    const dir = idDir(id);
    if (!id.startsWith('p') || !lstatSync(join(out, 'preview')).isDirectory() || !lstatSync(dir).isDirectory()) {
      throw new Error('prune は preview の ID だけ指定できます');
    }
    const take = readTake(id);
    const files = [...take.files.map(f => mediaPath(dir, f.name)), join(dir, 'manifest.json')];
    const names = new Set(files.map(f => basename(f)));
    const entries = readdirSync(dir, { withFileTypes: true });
    if (names.size !== files.length || entries.length !== names.size || entries.some(f => !f.isFile() || !names.has(f.name))) {
      throw new Error(`${id} にファイル名の重複・未登録・欠落があります。出力先を確認してください`);
    }
    return { id, dir, files, key: take.key, bytes: files.reduce((n, f) => n + statSync(f).size, 0) };
  });
  const warnings = [];
  if (apply) for (const { id, dir, files, key } of plans) {
    for (const file of files) unlinkSync(file);
    rmdirSync(dir);
    if (/^[0-9a-f]{64}$/.test(key)) {
      const entry = join(cache, key + '.json');
      // 別のプレビューへの参照を誤って削除しないよう、破損したインデックスはスキップする。
      try { if (existsSync(entry) && json(entry).id === id) unlinkSync(entry); }
      catch { warnings.push(`${id} の索引を確認できません。cache --clear で索引だけ外せます`); }
    }
  }
  return { dryRun: !apply, warnings, previews: plans.map(({ id, bytes }) => ({ id, bytes })) };
}

// 撮影環境の停止中も、マニフェストと名前付きの保存データから履歴を取得できる。動画本体は読み込まない。
export const historyKinds = ['saved', ...Object.values(types)];
export function history({ kind, scene, limit = 12, offset = 0 } = {}) {
  const files = [];
  for (const type of historyKinds) {
    const dir = join(out, type), saved = type === 'saved';
    if (kind && kind !== type || !existsSync(dir)) continue;
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (saved ? !f.isFile() || !f.name.endsWith('.json')
        : !f.isDirectory() || !/^[a-z][0-9a-f]{12}$/.test(f.name) || types[f.name[0]] !== type) continue;
      const file = saved ? join(dir, f.name) : join(dir, f.name, 'manifest.json');
      const stat = statSync(file, { throwIfNoEntry: false });
      if (stat?.isFile()) files.push({ type, file, at: stat.mtimeMs, key: basename(f.name, '.json') });
    }
  }
  files.sort((a, b) => b.at - a.at || a.key.localeCompare(b.key));
  const entries = [], source = sourceVersion();
  for (const { type, file, at, key } of files) {
    const saved = type === 'saved';
    const row = { kind: type, ...(saved ? { name: key } : { id: key }), modifiedAt: new Date(at).toISOString() };
    try {
      const m = saved ? json(file) : readTake(key);
      if (saved && (m.version !== version || !m.recipe?.scene?.name)) throw new Error('保存データのバージョンか再生条件が不明です');
      // 比較画像の recipe は比較前のシーンを示すため、撮影済みの各候補を参照し、シーンと時刻が同じ候補をまとめる。
      const moments = [];
      let sourceChanged = m.source !== source;
      for (const candidate of m.candidates ?? [m]) {
        const { recipe } = candidate;
        const name = recipe?.scene?.name;
        if (!name || (scene && name !== scene)) continue;
        // 新しい比較画像にも旧バージョンで撮影した素材を使えるため、同じ時刻でも候補ごとにバージョンを確認する。
        if ((candidate.source ?? m.source) !== source) sourceChanged = true;
        if (!moments.some(v => v.scene === name && v.time === recipe.time)) moments.push({ scene: name, time: recipe.time });
      }
      if (scene && !moments.length) continue;
      if (moments.length > 1) row.moments = moments;
      if (moments.length && moments.every(v => v.scene === moments[0].scene)) row.scene = moments[0].scene;
      if (moments.length && moments.every(v => v.time === moments[0].time)) row.time = moments[0].time;
      Object.assign(row, { sourceChanged,
        okAtCapture: m.validation?.ok, bytes: m.files?.reduce((sum, f) => sum + f.bytes, 0) });
    } catch {
      if (scene) continue;
      row.invalid = true;
    }
    if (offset > 0) { offset--; continue; }
    if (entries.length === limit) return { entries, more: true };
    entries.push(row);
  }
  return { entries, more: false };
}
