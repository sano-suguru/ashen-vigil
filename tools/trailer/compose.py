"""撮った素材（out/frames）を edits.json の通りに並べ、色を整え、字幕を重ね、音（score.py）と合わせて mp4 にする。
使い方：python3 tools/trailer/compose.py steam   → out/lychgate-trailer-steam.mp4
       python3 tools/trailer/compose.py x       → out/lychgate-trailer-x.mp4
つなぎ方（trans）：なし＝切る、dissolve＝前の場面の続きと重ねて替える、black＝一度闇に落として替える。
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE / 'out'
FPS = 30
W, H = 1920, 1080

# 場面ごとの色の整え（gamma・明るさの足し・彩度）。夜は暗部を持ち上げる（自動再生の小さな画面でも読めるように）。
GRADE = {
    'river': (1.25, 0.02, 1.08), 'fort': (1.2, 0.02, 1.06), 'village': (1.15, 0.02, 1.08), 'funeral': (1.2, 0.02, 1.0),
    'siege': (1.45, 0.03, 1.15), 'clash': (1.45, 0.03, 1.2), 'winter': (1.15, 0.02, 0.95), 'lapse': (1.3, 0.03, 1.08),
    'swords': (1.4, 0.03, 1.1), 'gallows': (1.5, 0.03, 1.05), 'archer': (1.35, 0.02, 1.1),
    'emerge': (1.65, 0.03, 1.1), 'horde': (1.65, 0.03, 1.05), 'holy': (1.15, 0.02, 1.05), 'death': (1.45, 0.03, 1.15),
    'choose': None, 'grave': (1.2, 0.02, 1.0),
    'title': None,
}


def lut(gamma, add):
    x = np.arange(256) / 255.0
    return np.clip((x ** (1 / gamma) + add) * 255, 0, 255).astype(np.uint8)


LUTS = {k: (lut(v[0], v[1]), v[2]) if v else None for k, v in GRADE.items()}
_cache = {}


def frame(shot, t, speed=1.0):
    """場面 shot の t 秒（撮った頭から）のコマ。範囲の外は端のコマ。"""
    files = _cache.get(shot)
    if files is None:
        files = _cache[shot] = sorted((OUT / 'frames' / shot).glob('*.png'))
    i = int(round(t * FPS * speed))
    i = max(0, min(len(files) - 1, i))
    a = np.asarray(Image.open(files[i]).convert('RGB'), dtype=np.float32)
    # 早送りは前のコマと重ねて、昼と夜の明滅をやわらげる。
    if shot == 'lapse' and i > 0:
        a = a * 0.6 + np.asarray(Image.open(files[i - 1]).convert('RGB'), dtype=np.float32) * 0.4
    return a


def grade(shot, a):
    g = LUTS.get(shot)
    if not g:
        return a
    table, sat = g
    a = table[np.clip(a, 0, 255).astype(np.uint8)].astype(np.float32)
    if sat != 1.0:
        y = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        a = y[..., None] + (a - y[..., None]) * sat
    return a


def clamp01(x):
    return max(0.0, min(1.0, x))


def main(version):
    ed = json.loads((HERE / 'edits.json').read_text())[version]
    clips = ed['clips']
    t0 = 0.0
    for c in clips:
        c['start'] = t0
        t0 += c['dur']
    total = t0
    # 撮った素材が足りるか（--preview の 3 コマや、途中で止まった撮影のまま組むと、止まった絵が続く）。
    for i, c in enumerate(clips):
        nx = clips[i + 1] if i + 1 < len(clips) else None
        tail = nx.get('tlen', 0) if nx and nx.get('trans') == 'dissolve' else 0
        need = int(round((c['in'] + c['dur'] + tail) * FPS * c.get('speed', 1.0)))
        have = len(list((OUT / 'frames' / c['shot']).glob('*.png')))
        if have < need:
            sys.exit(f"{c['shot']} の素材が足りない（{have} コマ、{need} コマ要る）。capture.mjs で撮り直す。")
    n = int(round(total * FPS))
    caps = {}
    for c in clips:
        if 'cap' in c and c['cap'] not in caps:
            caps[c['cap']] = np.asarray(Image.open(OUT / 'captions' / f"{c['cap']}.png").convert('RGBA'), dtype=np.float32) / 255
    # 字幕の下の暗い帯（雪の白の上でも読めるように）。
    yy = np.arange(H, dtype=np.float32)
    band = np.clip((yy - (H - 330)) / 330, 0, 1) ** 1.2 * 0.78
    band = band[:, None, None]

    wav = OUT / f'score-{version}.wav'
    subprocess.run([sys.executable, str(HERE / 'score.py'), version, str(wav)], check=True)
    dst = OUT / f'lychgate-trailer-{version}.mp4'
    ff = subprocess.Popen([
        'ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
        '-i', str(wav), '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
        '-profile:v', 'high', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', str(dst)], stdin=subprocess.PIPE)
    for k in range(n):
        t = k / FPS
        ci = max(i for i, c in enumerate(clips) if c['start'] <= t + 1e-6)
        c = clips[ci]
        lt = t - c['start']
        sp = c.get('speed', 1.0)
        img = grade(c['shot'], frame(c['shot'], c['in'] + lt, sp))
        trans, tl = c.get('trans'), c.get('tlen', 0)
        if ci > 0 and trans == 'dissolve' and lt < tl:
            p = clips[ci - 1]
            prev = grade(p['shot'], frame(p['shot'], p['in'] + p['dur'] + lt, p.get('speed', 1.0)))
            u = lt / tl
            u = u * u * (3 - 2 * u)
            img = prev * (1 - u) + img * u
        if ci > 0 and trans == 'black' and lt < tl:
            img = img * clamp01(lt / tl)
        nxt = clips[ci + 1] if ci + 1 < len(clips) else None
        if nxt and nxt.get('trans') == 'black':
            left = c['dur'] - lt
            img = img * clamp01(left / nxt['tlen'])
        if ed.get('fadeIn') and t < ed['fadeIn']:
            img = img * (t / ed['fadeIn'])
        # 字幕は切れ目と暗転の上に重ねる（場面をまたいで出し続けられ、暗転の中でも読める）。
        for cc in clips:
            if 'cap' not in cc:
                continue
            ct = t - cc['start']
            a = clamp01((ct - cc['capAt']) / 0.35) * clamp01((cc['capAt'] + cc['capDur'] - ct) / 0.35)
            ab = clamp01((ct - cc['capAt'] + 0.2) / 0.35) * clamp01((cc['capAt'] + cc['capDur'] + 0.15 - ct) / 0.35)
            if ab > 0:
                img = img * (1 - band * ab)
            if a > 0:
                cap = caps[cc['cap']]
                al = cap[..., 3:4] * a
                img = img * (1 - al) + cap[..., :3] * 255 * al
        if total - t < 0.5:
            img = img * clamp01((total - t) / 0.5)
        ff.stdin.write(np.clip(img, 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close()
    ff.wait()
    print('wrote', dst.relative_to(HERE.parents[1]))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'steam')
