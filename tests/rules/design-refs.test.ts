// 設計書への参照（AGENTS.md の「開発の方針」）：ドキュメントが指す節番号と、コードが指す見出しや太字の名前が、docs/DESIGN.md に今もあるか。
// コードには節番号を書かない（番号だけでは中身が分からず、設計書の節も動かせなくなるため）。指し先の中身が今も合っているかまでは見ない。
import { describe, expect, test } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const DOC = 'docs/DESIGN.md';
const SELF = join('tests', 'rules', 'design-refs.test.ts');

/** ツールの出力（Git に入れない）。 */
const SKIP = new Set(['out', '.out', '__pycache__']);

/** 節番号から、その節の本文（見出しから次の節の手前まで）。 */
function sections(doc: string): Map<string, string> {
  const out = new Map<string, string[]>();
  let cur: string | null = null;
  for (const line of doc.split('\n')) {
    const m = /^## (\d+)\./.exec(line);
    if (m) cur = m[1];
    if (cur) {
      if (!out.has(cur)) out.set(cur, []);
      out.get(cur)!.push(line);
    }
  }
  return new Map([...out].map(([k, v]) => [k, v.join('\n')]));
}

/** 参照を探すファイル（node_modules などは見ない）。 */
function files(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(join(ROOT, dir))) {
      const rel = join(dir, name);
      if (SKIP.has(name)) continue;
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
      else if (/\.(ts|mjs|js|md|html|css|py|sh)$/.test(name)) out.push(rel);
    }
  };
  for (const dir of ['src', 'tests', 'tools', 'worker', 'docs', '.claude']) if (existsSync(join(ROOT, dir))) walk(dir);
  out.push('AGENTS.md', 'CLAUDE.md');
  return out.filter((f) => f !== SELF);
}

const SIGN = String.fromCharCode(0xa7);
const REF = new RegExp(`${SIGN}(\\d+)(?:\\s*の\\s*(\\d+)|\\s+([A-K])(?![A-Za-z])|「([^」\\n]{1,40})」)?`, 'g');
const NUMBER = new RegExp(`${SIGN}\\s*\\d`);

describe('設計書への参照', () => {
  test('ドキュメントが指している節・項目・記号・名前が、設計書にある', () => {
    const secs = sections(readFileSync(join(ROOT, DOC), 'utf8'));
    const missing: string[] = [];
    for (const f of files().filter((f) => f.endsWith('.md'))) {
      const text = readFileSync(join(ROOT, f), 'utf8');
      for (const m of text.matchAll(REF)) {
        const [whole, n, item, letter, name] = m;
        const body = secs.get(n);
        const ok =
          !!body &&
          (item ? new RegExp(`^\\s*${item}\\. `, 'm').test(body)
            : letter ? new RegExp(`^#+ .*（${letter}）`, 'm').test(body)
            : name ? body.includes(name)
            : true);
        if (!ok) missing.push(`${f}: ${whole}`);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  test('コードは節番号で参照しない（理由をコメントに書くか、見出しの名前で参照する）', () => {
    const found = files().filter((f) => !f.endsWith('.md')).flatMap((f) =>
      readFileSync(join(ROOT, f), 'utf8').split('\n').flatMap((line, i) => (NUMBER.test(line) ? [`${f}:${i + 1}: ${line.trim()}`] : [])));
    expect(found).toEqual([]);
  });

  test('コードが 設計書「名前」 で指している名前が、設計書の見出しか太字にある', () => {
    const names = [...readFileSync(join(ROOT, DOC), 'utf8').matchAll(/^#+ (.*)$|\*\*(.+?)\*\*/gm)].map((m) => m[1] ?? m[2]);
    const missing: string[] = [];
    for (const f of files().filter((f) => !f.endsWith('.md')))
      for (const m of readFileSync(join(ROOT, f), 'utf8').matchAll(/設計書「([^」\n]+)」/g))
        if (!names.some((n) => n.includes(m[1]))) missing.push(`${f}: ${m[0]}`);
    expect(missing).toEqual([]);
  });
});
