// 育成直後の村をキャッシュする。プレイヤーのセーブデータや save の再生条件とは別に管理し、古いキャッシュから削除する。
import { existsSync, lstatSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { hash, json, out, writeJson } from './files.mjs';

const dir = join(out, 'villages'), maxBytes = 8 * 1024 * 1024, capacity = 8;
const path = key => join(dir, key + '.json');

function records() {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => /^[0-9a-f]{64}\.json$/.test(f)).flatMap(file => {
    const s = lstatSync(join(dir, file));
    return s.isFile() ? [{ file, bytes: s.size, at: s.mtimeMs }] : [];
  }).sort((a, b) => b.at - a.at);
}

export function villages(clear) {
  const entries = records();
  if (clear) for (const { file } of entries) unlinkSync(join(dir, file));
  return { count: clear ? 0 : entries.length, bytes: clear ? 0 : entries.reduce((n, e) => n + e.bytes, 0),
    removed: clear ? entries.length : 0, capacity };
}

export function villageCache(world, version, { chromium, os, arch }) {
  const key = hash({ world, version, chromium, os, arch });
  return {
    read() {
      try {
        const s = lstatSync(path(key));
        if (!s.isFile() || s.size > maxBytes) return;
        const { data, digest } = json(path(key));
        if (typeof data === 'string' && digest === hash([key, data])) return data;
      } catch { /* キャッシュがない場合や破損している場合は村を育成し直す。 */ }
    },
    write(data) {
      const record = { world, data, digest: hash([key, data]) };
      if (Buffer.byteLength(JSON.stringify(record, null, 2) + '\n') > maxBytes) return false;
      mkdirSync(dir, { recursive: true });
      writeJson(path(key), record);
      for (const { file } of records().filter(e => e.file !== key + '.json').slice(capacity - 1)) unlinkSync(join(dir, file));
      return true;
    },
  };
}
