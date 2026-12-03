// 吹き出しの台詞の折り返し（src/render/wrap.ts）。
import { describe, expect, it } from 'vitest';
import { wrapLines } from '../../src/render/wrap';

/** 全角を 2・半角を 1 と数える。 */
const w = (ch: string) => (/[\x20-\x7e]/.test(ch) ? 1 : 2);
const MAX = 16 * 2;
const width = (s: string) => [...s].reduce((a, c) => a + w(c), 0);

describe('吹き出しの折り返し', () => {
  it('上限に収まる台詞は一行のまま', () => {
    expect(wrapLines('腹が減ったな。', MAX, w)).toEqual(['腹が減ったな。']);
  });

  it('句読点の後ろで切る', () => {
    expect(wrapLines('オーベル水車村が落ちたのは、大崩れから二年のことだそうだ。', MAX, w))
      .toEqual(['オーベル水車村が落ちたのは、', '大崩れから二年のことだそうだ。']);
  });

  it('長い文は均等に切り、どの行も上限を超えない', () => {
    const text = '司祭のファレンティン様がラウエン渡し場跡へ清めに行ってくれた。名もない骨にも、弔いは要る。';
    const lines = wrapLines(text, MAX, w);
    expect(lines.join('')).toBe(text);
    expect(lines.length).toBe(3);
    for (const l of lines) expect(width(l)).toBeLessThanOrEqual(MAX);
    expect(lines[2]).toBe('名もない骨にも、弔いは要る。');
  });

  it('区切りのない少しだけ長い文は、一字だけの行を作らず半分ずつに分ける', () => {
    const lines = wrapLines('あいうえおかきくけこさしすせそたち', MAX, w);
    expect(lines.map((l) => [...l].length).sort()).toEqual([8, 9]);
  });

  it('一つの文を切る時は、送り仮名の前ではなく助詞の後ろで切る', () => {
    expect(wrapLines('ギュンターが起き上がった夜のことは、忘れられない。', MAX, w))
      .toEqual(['ギュンターが', '起き上がった夜のことは、', '忘れられない。']);
    expect(wrapLines('槍はあんたほど上手くは振れないがね。', MAX, w))
      .toEqual(['槍はあんたほど上手くは', '振れないがね。']);
  });

  it('行の頭に句読点や小さい仮名を置かない', () => {
    const text = 'あいうえおかきくけこさしすせそた。ちつてとなにぬねのはひふへほまみっむめもや';
    for (const l of wrapLines(text, MAX, w).slice(1)) expect('、。っゃゅょー').not.toContain(l[0]);
  });

  it('句点の後ろに閉じ括弧が続けば、閉じ括弧の後ろで切る', () => {
    expect(wrapLines('司祭様は「弔いを忘れるな。」と言った。それきりだった。', MAX, w))
      .toEqual(['司祭様は「弔いを忘れるな。」', 'と言った。それきりだった。']);
  });

  it('行の終わりに開き括弧を置かない', () => {
    expect(wrapLines('あいうえおかきくけこさし「たちつてとなにぬねのは」', MAX, w))
      .toEqual(['あいうえおかきくけこさし', '「たちつてとなにぬねのは」']);
  });
});
