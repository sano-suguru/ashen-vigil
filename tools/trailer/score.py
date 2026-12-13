"""予告編の音（15 秒）を組む。ゲームに同梱の CC0 の楽器の録音（src/assets/music）と雨音（src/assets/ambience）を並べ、
低い響き・打撃・鐘は合成する。旋律は D ドリアン（設計書 §35 の音楽と同じ旋法）。
使い方：python3 tools/trailer/score.py <出力.wav>
場面の切れ目の秒（CUTS）は capture.mjs の SHOTS の秒と合わせる。
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 48000
DUR = 15.0
ROOT = Path(__file__).resolve().parents[2]
MUSIC = ROOT / 'src' / 'assets' / 'music'
RAIN = ROOT / 'src' / 'assets' / 'ambience' / 'rain.mp3'
CUTS = [0.0, 2.8, 5.4, 7.8, 10.2, 11.8, 15.0]  # siege・village・funeral・winter・clash・title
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


# ---- 環境：雨と風
rain = load(RAIN)[int(0.1 * SR):]
rain = np.concatenate([rain, rain])
put(rain[: int(2.9 * SR)] * env(int(2.9 * SR), 0.4, 0.15), 0.0, 0.32)  # 夜の襲撃
put(rain[int(3 * SR): int(4.7 * SR)] * env(int(1.7 * SR), 0.05, 0.1), 10.2, 0.35)  # 決戦
wind = lp_fast(rng.standard_normal(int(2.6 * SR)), 500)
wind *= (0.6 + 0.4 * np.sin(np.arange(len(wind)) / SR * 1.7)) * env(len(wind), 0.3, 0.3)
put(wind * 0.25, 7.75, 1.0, pan=-0.2)

# ---- 低い響き（D と A）。題字の前で切る
drone(0.0, 11.75, [36.7, 55.0], 1.0)

# ---- 打撃：最初の絵と、場面の切れ目
boom(0.05, 1.0)
for c in CUTS[1:4]:
    boom(c, 0.55)
boom(CUTS[4], 0.85)

# ---- 夜の襲撃：チェロの低い刻み（ピチカート）
for i, (n, t) in enumerate([('D2', 0.05), ('D2', 0.75), ('F2', 1.4), ('D2', 2.05), ('A2', 2.45)]):
    put(sample('celloP', n), t, 0.9 if i == 0 else 0.6, pan=-0.2, dur=0.6, rel=0.25)
put(shaped('cello', 'D3', 0.6, 1.0), 0.2, 0.5, pan=0.15)

# ---- 昼の村と弔い：ハープの主題（D ドリアン）
beat = 0.42
t = CUTS[1] + 0.05
for n, d in [('D5', .5), ('E5', .5), ('F5', .5), ('A5', 1.5), ('G5', .5), ('F5', .5), ('E5', 1), ('D5', 1), ('A4', 2)]:
    put(sample('harp', n), t, 0.55, pan=0.25, dur=d * beat + 0.6, rel=0.5)
    t += d * beat
put(shaped('cello', 'D3', 0.8, 1.5), CUTS[1], 0.45, pan=-0.2)
put(shaped('cello', 'A3', 1.0, 1.5), CUTS[2] - 0.3, 0.4, pan=-0.25)
# 弔い：ヴィオラの長い音
put(shaped('viola', 'A4', 0.7, 1.6), CUTS[2] + 0.1, 0.38, pan=0.2, fade_out=1.5)

# ---- 冬：リコーダーの細い一節
t = CUTS[3] + 0.15
for n, d in [('A4', 1), ('C5', 1), ('D5', 2), ('C5', .5), ('A4', .5), ('G4', 1)]:
    put(sample('recorderV', n), t, 0.3, pan=0.1, dur=d * 0.4, rel=0.12)
    t += d * 0.4
put(shaped('cello', 'F3', 0.5, 1.5), CUTS[3], 0.45, pan=-0.2)

# ---- 盛り上がり：決戦の前から雑音と弦が膨らみ、題字の直前で黙る
n = int((CUTS[5] - 8.6) * SR)
tt = np.arange(n) / SR
riser = lp_fast(rng.standard_normal(n), 2500) * (tt / tt[-1]) ** 3
put(riser * 0.28, 8.6, 1.0)
for i, nt in enumerate(['D3', 'F3', 'A3']):
    s = sample('cello', nt)[: int((CUTS[5] - 9.6) * SR)]
    k = np.linspace(0, 1, len(s)) ** 1.6
    put(s * k * np.sin(np.pi * 2 * 7 * np.arange(len(s)) / SR + i) * 0.5 + s * k * 0.5, 9.6, 0.55, pan=(i - 1) * 0.4)
for k in range(8):  # 刻み（決戦）
    put(sample('celloP', 'D2'), CUTS[4] + k * 0.2, 0.35 + k * 0.05, pan=-0.3, dur=0.18, rel=0.08)
# 題字の直前で、ここまでの音を 25ms で絞り、題字まで 60ms 黙る
a, z = int((CUTS[5] - 0.085) * SR), int((CUTS[5] - 0.06) * SR)
for ch in PRE:
    ch[a:z] *= np.linspace(1, 0, z - a)
    ch[z:] = 0
BUS = POST

# ---- 題字：鐘と、オルガンとチェロの D の和音
boom(CUTS[5], 1.0)
bell(CUTS[5], 146.8, 0.9)
bell(CUTS[5] + 1.7, 110.0, 0.5)
for nt, g, pn in [('D3', 0.5, -0.3), ('D4', 0.4, 0.3), ('A4', 0.25, 0.1)]:
    put(shaped('organ', nt, 0.25, 2.0), CUTS[5] + 0.05, g, pan=pn, fade_out=2.5)
for nt in ['D3', 'F3', 'A3']:
    put(shaped('cello', nt, 0.4, 2.0), CUTS[5] + 0.05, 0.35, pan=0.0, fade_out=2.5)
t = CUTS[5] + 1.0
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
dst = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'tools' / 'trailer' / 'out' / 'score.wav')
Path(dst).parent.mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', dst], input=out.tobytes(), check=True)
print('wrote', dst)
