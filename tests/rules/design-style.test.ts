// 設計書の書き方（AGENTS.md の「開発の方針」）のうち、機械で見分けられる物だけを見る。
// 文の自然さやくどさは見分けられないので、ここでは見ない。誤検出が出にくいパターンに絞り、迷うパターンは足さない。
import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOC = 'docs/DESIGN.md';

/** コードブロックの外の行と、その行番号。 */
function proseLines(): { n: number; text: string }[] {
  const out: { n: number; text: string }[] = [];
  let inCode = false;
  readFileSync(join(process.cwd(), DOC), 'utf8')
    .split('\n')
    .forEach((text, i) => {
      if (text.startsWith('```')) inCode = !inCode;
      else if (!inCode) out.push({ n: i + 1, text });
    });
  return out;
}

function find(re: RegExp): string[] {
  return proseLines().flatMap(({ n, text }) => [...text.matchAll(re)].map((m) => `${DOC}:${n}: ${m[0]}`));
}

describe('設計書の書き方', () => {
  test('理由だけを「〜ため。」で後ろに足した文がない（理由は決めとつなげて書く）', () => {
    // 文の頭（行頭・箇条の印・句点の後）から「ため。」まで。括弧の中の理由と「〜のは〜ため。」は文として閉じているので除く。
    expect(find(/(?<=^[-*\s\d.]*|。)(?:(?!のは)[^。（）])*ため。/g)).toEqual([]);
  });

  test('調整で変わる細かい値を書いていない', () => {
    // 日・歳・人などは「1日」「1歳ずつ」のように決めの言葉として出るので見ない。調整の値にしか出ない単位だけ。
    expect(find(/[0-9０-９][0-9０-９.]*\s*(?:秒|ミリ秒|ms|歩|割|%|％|px|倍)/g)).toEqual([]);
  });

  test('開発の言葉が古い言い方に戻っていない（シード・マス）', () => {
    expect(find(/同じ種(?!類)|升目/g)).toEqual([]);
  });
});
