// 設計書への参照（AGENTS.md の「開発の方針」）：コードやテストやドキュメントが指す設計書の節・項目・名前が、docs/DESIGN.md に今もあるか。
// 節を消したり名前を変えたりして、指し先のない参照が残らないようにする。指し先の中身が今も合っているかまでは見ない。
import { describe, expect, test } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const DOC = 'docs/DESIGN.md';
const SELF = join('tests', 'rules', 'design-refs.test.ts');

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
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
      else if (/\.(ts|mjs|js|md)$/.test(name)) out.push(rel);
    }
  };
  for (const dir of ['src', 'tests', 'tools', 'worker', 'docs', '.claude']) if (existsSync(join(ROOT, dir))) walk(dir);
  out.push('AGENTS.md', 'CLAUDE.md');
  return out.filter((f) => f !== SELF);
}

const SIGN = String.fromCharCode(0xa7);
const REF = new RegExp(`${SIGN}(\\d+)(?:\\s*の\\s*(\\d+)|\\s+([A-K])(?![A-Za-z])|「([^」\\n]{1,40})」)?`, 'g');

describe('設計書への参照', () => {
  test('指している節・項目・記号・名前が、設計書にある', () => {
    const secs = sections(readFileSync(join(ROOT, DOC), 'utf8'));
    const missing: string[] = [];
    for (const f of files()) {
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
});
