import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { expect, test } from 'vitest';

// 同梱フォントは使う文字だけに絞ってある。字を足して絞り直すのを忘れると、その一字だけ別の書体で出る。
const FONTS = 'src/assets/fonts';
/** woff2 の cmap（変形されない表）から、入っている文字を読む。 */
function glyphs(file: string): Set<number> {
  const b = readFileSync(join(FONTS, file)), n = b.readUInt16BE(12); let p = 48, off = 0, at = -1, len = 0;
  const num = (): number => { let v = 0, c: number; do { c = b[p++]; v = v * 128 + (c & 127); } while (c & 128); return v; };
  for (let i = 0; i < n; i++) {
    const f = b[p++], id = f & 63, tag = id === 63 ? b.toString('latin1', p, (p += 4)) : '', plain = num(), v = f >> 6, moved = id === 10 || id === 11 ? v !== 3 : v !== 0, size = moved ? num() : plain;
    if (id === 0 || tag === 'cmap') { at = off; len = size; } off += size;
  }
  const t = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))).subarray(at, at + len), out = new Set<number>();
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const o = t.readUInt32BE(8 + i * 8), fmt = t.readUInt16BE(o);
    if (fmt === 12) for (let k = 0; k < t.readUInt32BE(o + 12); k++) for (let c = t.readUInt32BE(o + 16 + k * 12); c <= t.readUInt32BE(o + 20 + k * 12); c++) out.add(c);
    if (fmt === 4) { const s = t.readUInt16BE(o + 6) / 2; for (let k = 0; k < s; k++) for (let c = t.readUInt16BE(o + 16 + s * 2 + k * 2); c <= t.readUInt16BE(o + 14 + k * 2) && c < 0xffff; c++) out.add(c); }
  }
  return out;
}
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));

test('画面に出る文字は、すべて同梱のドット書体に入っている', () => {
  const said = new Map<string, string>();
  // コメントは画面に出ないので除く。
  for (const f of sources('src')) for (const c of readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')) if (c > '~' && !said.has(c)) said.set(c, f);
  for (const font of ['shinonome-min14.woff2', 'k12x10.woff2']) {
    const have = glyphs(font); expect(have.size, font).toBeGreaterThan(3000);
    expect([...said].filter(([c]) => !have.has(c.codePointAt(0)!)).map(([c, f]) => `${font} ${c} ${f}`)).toEqual([]);
  }
});
