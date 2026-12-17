"""予告編の音を組む。ゲームに同梱の CC0 の楽器の録音（src/assets/music）と雨音（src/assets/ambience）を並べ、
低い響き・打撃・鐘は合成する。旋律は D ドリアン（設計書 §35 の音楽と同じ旋法）。
使い方：python3 tools/trailer/score.py <版（steam・x）> <出力.wav>
場面の切れ目と、そこで鳴らす物（cue）は edits.json から読む（絵の編集と同じ表なので、ずれない）。
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 48000
ROOT = Path(__file__).resolve().parents[2]
MUSIC = ROOT / 'src' / 'assets' / 'music'
RAIN = ROOT / 'src' / 'assets' / 'ambience' / 'rain.mp3'
VERSION = sys.argv[1] if len(sys.argv) > 1 else 'steam'
CLIPS = json.loads((ROOT / 'tools' / 'trailer' / 'edits.json').read_text())[VERSION]['clips']
_t = 0.0
for _c in CLIPS:
    _c['start'] = _t
    _t += _c['dur']
DUR = _t
rng = np.random.default_rng(7)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi(n):
    s = n[1:-1] == 's'
    return 12 * (int(n[-1]) + 1) + NAMES[n[0]] + (1 if s else 0)


_cache = {}


def sample(prefix, note):
    """prefix の録音のうち note にいちばん近い音を選び、高さを合わせて返す（読み直しの速さを変える）。"""
    want = midi(note)
    files = [f for f in MUSIC.glob(f'{prefix}_*.mp3') if not f.stem.split('_')[1][0].isdigit()]
    best = min(files, key=lambda f: abs(midi(f.stem.split('_')[1]) - want))
    have = midi(best.stem.split('_')[1])
    if best not in _cache:
        _cache[best] = load(best)
    x = _cache[best]
    ratio = 2 ** ((want - have) / 12)
    if abs(ratio - 1) < 1e-6:
        return x.copy()
    idx = np.arange(0, len(x) - 1, ratio)
    return np.interp(idx, np.arange(len(x)), x)


# 題字の前（PRE）と題字（POST）を別の束に置く。題字の直前で PRE だけを短く絞って黙らせ、残響を題字に持ち越さない。
PRE = [np.zeros(int(SR * DUR)), np.zeros(int(SR * DUR))]
POST = [np.zeros(int(SR * DUR)), np.zeros(int(SR * DUR))]
BUS = PRE


def put(x, t, gain=1.0, pan=0.0, fade_out=None, dur=None, rel=0.12):
    """dur を渡すと、その長さで音を切る（rel 秒で薄める）。録音は数秒あるので、刻んだ旋律は切らないと重なって濁る。"""
    L, R = BUS
    i = int(t * SR)
    if i >= len(L):
        return
    x = x * gain
    if dur is not None:
        n = int((dur + rel) * SR)
        x = x[:n].copy()
        nr = min(len(x), int(rel * SR))
        x[-nr:] *= np.linspace(1, 0, nr)
    x = x[: len(L) - i]
    if fade_out:
        n = min(len(x), int(fade_out * SR))
        x[-n:] *= np.linspace(1, 0, n)
    gl, gr = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(x)] += x * gl * 1.414
    R[i:i + len(x)] += x * gr * 1.414


def env(n, a, d):
    e = np.ones(n)
    na, nd = int(a * SR), int(d * SR)
    if na:
        e[:na] = np.linspace(0, 1, na)
    if nd:
        e[-nd:] *= np.linspace(1, 0, nd)
    return e


def lp_fast(x, cut):
    # 長い音向けの速い低域通過（周波数の領域で切る）。
    f = np.fft.rfft(x)
    fr = np.fft.rfftfreq(len(x), 1 / SR)
    f *= 1 / np.sqrt(1 + (fr / cut) ** 4)
    return np.fft.irfft(f, len(x))


def shaped(prefix, note, a, d):
    x = sample(prefix, note)
    return x * env(len(x), a, d)


def boom(t, gain=1.0):
    """場面の切れ目の低い打撃：下がっていく正弦と、短い雑音の頭。"""
    n = int(2.2 * SR)
    tt = np.arange(n) / SR
    f = 34 + 60 * np.exp(-tt * 9)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt * 2.2)
    click = lp_fast(rng.standard_normal(n), 900) * np.exp(-tt * 40) * 0.5
    put((body + click) * 0.9, t, gain)


def bell(t, f0=146.8, gain=0.5):
    """聖堂の鐘：ずれた倍音が別々の速さで減る。"""
    n = int(6 * SR)
    tt = np.arange(n) / SR
    parts = [(0.5, 0.6, 0.5), (1.0, 1.0, 0.9), (1.19, 0.5, 1.4), (1.5, 0.45, 1.2), (2.0, 0.35, 1.8), (2.51, 0.25, 2.6), (2.98, 0.18, 3.2)]
    x = sum(a * np.sin(2 * np.pi * f0 * r * tt) * np.exp(-tt * d) for r, a, d in parts)
    x *= 1 - np.exp(-tt * 400)
    put(x * 0.25, t, gain, pan=-0.1)
    put(x * 0.12, t + 0.045, gain * 0.7, pan=0.3)  # 石の壁の返り


def drone(t0, t1, notes, gain, swell=True):
    n = int((t1 - t0) * SR)
    tt = np.arange(n) / SR
    x = np.zeros(n)
    for f in notes:
        for h, a in ((1, 1.0), (2, 0.5), (3, 0.3), (4, 0.15)):
            x += a * np.sin(2 * np.pi * f * h * tt + rng.random() * 6) * (1 + 0.15 * np.sin(2 * np.pi * 0.3 * tt * h))
    x = lp_fast(x, 420)
    e = env(n, 0.8, 0.25)
    if swell:
        e *= 0.55 + 0.45 * (tt / tt[-1]) ** 2
    put(x / len(notes) * e * 0.35, t0, gain)


# ---- 場面のまとまり（同じ cue が続く所を一つに）
SECS = []
for c in CLIPS:
    if SECS and SECS[-1][0] == c['cue']:
        SECS[-1][2] = c['start'] + c['dur']
    else:
        SECS.append([c['cue'], c['start'], c['start'] + c['dur']])
TITLE = next(t0 for cue, t0, _ in SECS if cue == 'title')
rain = load(RAIN)[int(0.1 * SR):]
rain = np.concatenate([rain, rain, rain])


def noise_bed(t0, t1, cut, gain, pan=0.0):
    n = int((t1 - t0) * SR)
    w = lp_fast(rng.standard_normal(n), cut)
    w *= (0.65 + 0.35 * np.sin(np.arange(n) / SR * 1.3 + rng.random() * 6)) * env(n, 0.5, 0.4)
    put(w, t0, gain, pan=pan)


def harp_line(t0, t1, notes, beat, gain=0.5, ins='harp', pan=0.25):
    t = t0
    for nt, d in notes:
        if t > t1 - 0.25:
            break
        put(sample(ins, nt), t, gain, pan=pan, dur=d * beat + 0.6, rel=0.5)
        t += d * beat


# ---- 低い響き（D と A）：題字の前まで。主人公が倒れた所で途切れ、継ぐ所から戻る。
DEATH = next((c for c in CLIPS if c['shot'] == 'death'), None)
DIE_AT = 24 / 30  # 倒れる場面で主人公が倒れる秒（capture.mjs の death の dieAt コマ ÷ 30）
T_DIE = DEATH['start'] + max(0.0, DIE_AT - DEATH['in']) if DEATH else None
HEIR = next((c['start'] for c in CLIPS if c['cue'] == 'heir'), None)
if T_DIE is not None:
    drone(0.0, T_DIE, [36.7, 55.0], 1.0)
    drone(HEIR, TITLE - 0.05, [36.7, 55.0], 0.7)
else:
    drone(0.0, TITLE - 0.05, [36.7, 55.0], 1.0)

for k, (cue, t0, t1) in enumerate(SECS):
    L_ = t1 - t0
    if k > 0 and cue in ('night', 'life', 'lapse', 'winter'):
        boom(t0, 0.9 if cue == 'night' else 0.5)
    if cue == 'dread':
        # 冒頭：低い弦のふるえと土の鳴り、遠い鐘。死者が出るたびに低い打撃。
        noise_bed(t0, t1 + 0.4, 220, 0.4, pan=-0.1)
        boom(t0 + 0.05, 0.6)
        bell(t0 + 0.4, 73.4, 0.4)
        n = int(L_ * SR)
        s3 = sample('cello', 'D3')
        s3 = np.tile(s3, int(np.ceil(n / len(s3))))[:n]
        tr = 0.6 + 0.4 * np.sin(2 * np.pi * 9 * np.arange(n) / SR)
        put(s3 * np.linspace(0.3, 1, n) * tr * env(n, 0.8, 0.5), t0, 0.32, pan=-0.2)
        put(shaped('celloP', 'D2', 0.0, 0.4), t0 + 1.2, 0.6, pan=-0.2)
        put(shaped('celloP', 'D2', 0.0, 0.4), t0 + 2.1, 0.6, pan=-0.2)
        for c in CLIPS:
            if c['cue'] == 'dread' and t0 + 0.5 < c['start'] < t1 - 0.01:
                boom(c['start'], 0.8)
                bell(c['start'] + 0.1, 65.4, 0.45)
        harp_line(t1 - 1.4, t1, [('D4', 2), ('A3', 3)], 0.42, 0.3, ins='harp', pan=-0.3)
    elif cue == 'death':
        # 戦いの刻みを倒れる所まで続け、倒れた所で重い一打のあと黙る。
        n = int((T_DIE - t0) * SR)
        if n > 0:
            put(rain[:n] * env(n, 0.05, 0.05), t0, 0.32)
            t = t0
            while t < T_DIE - 0.05:
                put(sample('celloP', 'D2'), t, 0.8, pan=-0.2, dur=0.15, rel=0.05)
                t += 0.17
        boom(T_DIE, 1.1)
        put(shaped('cello', 'D2', 0.0, 1.8), T_DIE, 0.55, pan=0.0, dur=1.4, rel=0.8)
        bell(T_DIE + 0.9, 55.0, 0.35)
    elif cue == 'heir':
        # 継ぐ：静けさの中に鐘ひとつ、竪琴の主題をゆっくり戻す。
        bell(t0 + 0.1, 146.8, 0.35)
        noise_bed(t0, t1 + 0.4, 700, 0.18, pan=0.2)
        harp_line(t0 + 0.6, t1 + 0.4, [('A4', 1), ('D5', 1), ('E5', 1), ('F5', 2), ('E5', 1), ('D5', 3)], 0.5, 0.5)
        put(shaped('viola', 'A4', 1.2, 1.5), t0 + 1.0, 0.25, pan=0.2, dur=L_, rel=0.8)
    elif cue == 'world':
        noise_bed(t0, t1 + 0.4, 450, 0.3, pan=-0.2)
        if k == 0:
            boom(t0 + 0.05, 0.7)
        bell(t0 + 0.3, 110.0, 0.45)
        put(shaped('cello', 'D3', 1.2, 1.5), t0 + 0.2, 0.4, pan=-0.2)
        harp_line(t0 + 1.0, t1, [('A4', 2), ('D5', 2), ('E5', 1), ('F5', 3), ('E5', 2), ('D5', 4)], 0.42, 0.4)
        # 長い時（特別な場所を回る）：場所が変わるごとに遠い鐘、後半は低く重ねて沈める。
        for c in CLIPS:
            if c['cue'] == 'world' and t0 + 0.5 < c['start'] < t1 - 0.01:
                bell(c['start'] + 0.05, 98.0, 0.3)
        if L_ > 8:
            put(shaped('cello', 'A2', 1.5, 2.0), t0 + 6.5, 0.42, pan=-0.2, dur=L_ - 6.5, rel=0.8)
            harp_line(t0 + 7.0, t1, [('D5', 1), ('C5', 1), ('A4', 2), ('F4', 2), ('E4', 1), ('D4', 4)], 0.42, 0.36)
    elif cue == 'life':
        harp_line(t0 + 0.1, t1, [('D5', .5), ('E5', .5), ('F5', .5), ('A5', 1.5), ('G5', .5), ('F5', .5), ('E5', 1), ('D5', 1), ('A4', 2),
                                  ('C5', .5), ('D5', .5), ('F5', 1), ('E5', .5), ('D5', .5), ('C5', 1), ('D5', 2)], 0.42, 0.55)
        put(shaped('cello', 'D3', 0.8, 1.5), t0, 0.42, pan=-0.2)
        if L_ > 4:
            put(shaped('viola', 'A4', 0.9, 1.6), t0 + L_ * 0.55, 0.34, pan=0.2, dur=L_ * 0.45, rel=0.6)
    elif cue == 'night':
        n = int(L_ * SR)
        put(rain[:n] * env(n, 0.3, 0.2), t0, 0.32)
        # 刻み：だんだん詰まる低いピチカート
        t, i, gap = t0 + 0.02, 0, 0.42
        seq = ['D2', 'D2', 'F2', 'D2', 'A2', 'D2', 'G2', 'A2']
        while t < t1 - 0.05:
            put(sample('celloP', seq[i % len(seq)]), t, 0.55 + 0.25 * (t - t0) / L_, pan=-0.2, dur=min(0.5, gap), rel=0.15)
            t += gap
            gap = max(0.17, gap * 0.93)
            i += 1
        for c in CLIPS:  # 夜の中の切れ目にも打撃
            if c['cue'] == 'night' and t0 < c['start'] < t1 - 0.01:
                boom(c['start'], 0.7)
        s3 = sample('cello', 'D3')[: n]
        put(s3 * np.linspace(0.2, 1, len(s3)) * (0.6 + 0.4 * np.sin(2 * np.pi * 7 * np.arange(len(s3)) / SR)), t0, 0.5, pan=0.15)
    elif cue == 'winter':
        noise_bed(t0, t1 + 0.3, 600, 0.3, pan=0.2)
        t = t0 + 0.15
        for nt, d in [('A4', 1), ('C5', 1), ('D5', 2), ('C5', .5), ('A4', .5), ('G4', 2)]:
            if t > t1 - 0.2:
                break
            put(sample('recorderV', nt), t, 0.3, pan=0.1, dur=d * 0.4, rel=0.15)
            t += d * 0.4
        put(shaped('cello', 'F3', 0.5, 1.5), t0, 0.42, pan=-0.2)
    elif cue == 'lapse':
        # 時が流れる：Dm → B♭ → F → C の和音を巡らせ、ハープの分散和音を重ね、終わりへ膨らむ
        chords = [['D3', 'F3', 'A3', 'D4'], ['As2', 'D3', 'F3', 'As3'], ['F3', 'A3', 'C4', 'F4'], ['C3', 'E3', 'G3', 'C4']]
        arps = [['D4', 'F4', 'A4', 'D5'], ['As3', 'D4', 'F4', 'As4'], ['F4', 'A4', 'C5', 'F5'], ['C4', 'E4', 'G4', 'C5']]
        seg = L_ / len(chords)
        for j, (ch, ar) in enumerate(zip(chords, arps)):
            cs = t0 + j * seg
            g = 0.22 + 0.12 * j
            for q, nt in enumerate(ch):
                ins = 'cello' if q < 2 else 'viola'
                put(shaped(ins, nt, 0.35, 0.3), cs, g, pan=(q - 1.5) * 0.3, dur=seg + 0.1, rel=0.35)
            step = max(0.12, seg / 8)
            for q in range(int(seg / step)):
                put(sample('harp', ar[q % 4]), cs + q * step, 0.3 + 0.05 * j, pan=0.35 - 0.1 * (q % 4), dur=0.5, rel=0.4)
        n = int(min(3.0, L_) * SR)
        tt = np.arange(n) / SR
        put(lp_fast(rng.standard_normal(n), 2500) * (tt / tt[-1]) ** 3 * 0.3, t1 - n / SR, 1.0)
    elif cue == 'title':
        break

# 題字の直前で、ここまでの音を 25ms で絞り、題字まで 60ms 黙る
a, z = int((TITLE - 0.085) * SR), int((TITLE - 0.06) * SR)
for ch in PRE:
    ch[a:z] *= np.linspace(1, 0, z - a)
    ch[z:] = 0
BUS = POST

# ---- 題字：鐘と、オルガンとチェロの D の和音
boom(TITLE, 1.0)
bell(TITLE, 146.8, 0.9)
bell(TITLE + 1.7, 110.0, 0.5)
for nt, g, pn in [('D3', 0.5, -0.3), ('D4', 0.4, 0.3), ('A4', 0.25, 0.1)]:
    put(shaped('organ', nt, 0.25, 2.0), TITLE + 0.05, g, pan=pn, fade_out=2.5)
for nt in ['D3', 'F3', 'A3']:
    put(shaped('cello', nt, 0.4, 2.0), TITLE + 0.05, 0.35, pan=0.0, fade_out=2.5)
t = TITLE + 1.0
for nt in ['A4', 'D5', 'E5', 'F5', 'A5']:
    put(sample('harpF', nt), t, 0.35, pan=0.35, fade_out=1.0)
    t += 0.18

# ---- 仕上げ：束を合わせ、終わりを薄め、ピークを揃え、軽く飽和させる
L, R = PRE[0] + POST[0], PRE[1] + POST[1]
fe = int(0.6 * SR)
L[-fe:] *= np.linspace(1, 0, fe)
R[-fe:] *= np.linspace(1, 0, fe)
st = np.stack([L, R], 1)
st /= np.max(np.abs(st)) + 1e-9
st = np.tanh(st * 1.6) / np.tanh(1.6) * 0.89
out = (st * 32767).astype('<i2')
dst = sys.argv[2] if len(sys.argv) > 2 else str(ROOT / 'tools' / 'trailer' / 'out' / f'score-{VERSION}.wav')
Path(dst).parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', dst], input=out.tobytes(), check=True)
print('wrote', dst)
