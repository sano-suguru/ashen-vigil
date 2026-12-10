#!/usr/bin/env python3
"""ドットフォントを、ゲームで使う文字だけに絞って woff2 にする。

使い方:
  pip install fonttools brotli
  python3 scripts/subset-fonts.py <JF-Dot-ShinonomeMin14.ttf> <JF-Dot-ShinonomeMin12.ttf> <misaki_mincho.ttf>

収める文字:
  - ASCII と、JIS X 0208 の非漢字（記号・かな・ギリシャ・キリル・罫線）
  - JIS 第1水準の漢字
  - src/ 以下のソースに現れるすべての文字（第2水準の漢字も拾う）
ソースに新しい文字を足したら、もう一度実行する。
"""
import pathlib
import sys

from fontTools import subset

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'src' / 'assets' / 'fonts'


def jis_chars(rows):
    out = set()
    for row in rows:
        for cell in range(1, 95):
            b = bytes([0xA0 + row, 0xA0 + cell])
            try:
                out.add(b.decode('euc_jp'))
            except UnicodeDecodeError:
                pass
    return out


def wanted():
    chars = {chr(c) for c in range(0x20, 0x7F)}
    chars |= jis_chars(range(1, 9))  # 非漢字
    chars |= jis_chars(range(16, 48))  # 第1水準
    for p in (ROOT / 'src').rglob('*.ts'):
        chars |= set(p.read_text(encoding='utf-8'))
    chars |= set('　、。・「」『』（）！？…―ー〜')
    return ''.join(sorted(c for c in chars if c.isprintable() or c == '　'))


def build(src, name, text):
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = []
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    font = subset.load_font(src, opts)
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    dst = OUT / name
    subset.save_font(font, str(dst), opts)
    print(f'{dst.relative_to(ROOT)}  {dst.stat().st_size // 1024} KB')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    OUT.mkdir(parents=True, exist_ok=True)
    text = wanted()
    print(f'{len(text)} 文字')
    build(sys.argv[1], 'shinonome-min14.woff2', text)
    build(sys.argv[2], 'shinonome-min12.woff2', text)
    build(sys.argv[3], 'misaki-mincho.woff2', text)
