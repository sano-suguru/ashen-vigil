#!/usr/bin/env python3
"""ドットフォントを、ゲームで使う文字だけに絞って woff2 にする。

使い方:
  pip install fonttools brotli
  python3 scripts/subset-fonts.py <JF-Dot-ShinonomeMin14.ttf> <JF-Dot-k12x10.ttf> <misaki_mincho.ttf>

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


def snap_advances(font, dot):
    """送り幅を、1 画素（dot 単位）の整数倍にいちばん近い整数の単位にそろえる。

    JFドットk12x10 は、字形の横は 1024/10 単位の升目にあるのに、送り幅だけ 102 単位の升目（半角 612・全角 1224）で、
    10px で出すと一字ごとに画素の升目から 0.02px ずつずれ、字の線がにじむ。そろえた後も単位の端数で一字 0.004px ほど残るが、
    HP の数字の長さでは一画素に届かない。
    """
    hmtx = font['hmtx']
    for g, (adv, lsb) in hmtx.metrics.items():
        hmtx.metrics[g] = (round(round(adv / 102) * dot), lsb)


def build(src, name, text, fix=None):
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = []
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    font = subset.load_font(src, opts)
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    if fix:
        fix(font)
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
    build(sys.argv[2], 'k12x10.woff2', text, lambda f: snap_advances(f, f['head'].unitsPerEm / 10))
    build(sys.argv[3], 'misaki-mincho.woff2', text)
