"""保存した素材を読み込み、縮小画像の輝度、前フレームとの差分、ID 入りの比較画像を返す。"""
import json
import math
from fractions import Fraction
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat


def decode(path, width, height, fps, count, indices=None):
    probe = subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_streams', '-of', 'json', path,
    ])
    stream = json.loads(probe)['streams'][0]
    if (stream['width'], stream['height']) != (width, height):
        raise ValueError(f"解像度が違います。{stream['width']}×{stream['height']}（予定 {width}×{height}）")
    if stream['codec_name'] != 'h264' or Fraction(stream['avg_frame_rate']) != fps:
        raise ValueError(f"映像形式・fps が違います。{stream['codec_name']} {stream['avg_frame_rate']}")
    if abs(float(stream['duration']) - count / fps) > 0.5 / fps:
        raise ValueError(f"長さが違います。{stream['duration']}秒（予定 {count / fps}秒）")
    scale = 384 / max(width, height)
    w, h = max(1, round(width * scale)), max(1, round(height * scale))
    # 検証時は最後までデコードして実際のフレーム数を確認する。抜粋時は元の動画のフレーム番号で絞り込む。
    select = '' if not indices else "select='" + '+'.join(f'eq(n,{i})' for i in indices) + "',"
    limit = [] if not indices else ['-frames:v', str(len(indices))]
    with subprocess.Popen([
        'ffmpeg', '-v', 'error', '-xerror', '-threads', '2', '-i', path, '-map', '0:v:0',
        '-vf', f'{select}scale={w}:{h}:flags=area', *limit, '-fps_mode', 'passthrough', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-',
    ], stdout=subprocess.PIPE) as proc:
        while data := proc.stdout.read(w * h * 3):
            yield Image.frombytes('RGB', (w, h), data)
    if proc.returncode:
        raise ValueError('動画を最後まで復号できません')


def pictures(paths, width, height):
    for path in paths:
        with Image.open(path) as im:
            if im.size != (width, height) or im.format != 'PNG':
                raise ValueError(f'{path.name} の形式または解像度が違います')
            im.thumbnail((384, 384), Image.Resampling.LANCZOS)
            yield im.convert('RGB')


def sheet(tiles, path, columns=4):
    cols = min(len(tiles), columns)
    w = max(352, max(im.width for _, im in tiles))
    h = max(im.height for _, im in tiles)
    pad, bar = 6, 44
    image = Image.new('RGB', ((w + pad) * cols + pad, (h + pad + bar) * math.ceil(len(tiles) / cols) + pad), '#11161c')
    draw = ImageDraw.Draw(image)
    try:
        font = ImageFont.truetype('DejaVuSans.ttf', 14)
    except OSError:
        font = ImageFont.load_default()
    for i, (frame, tile) in enumerate(tiles):
        x, y = pad + (i % cols) * (w + pad), pad + (i // cols) * (h + bar + pad)
        image.paste(tile, (x + (w - tile.width) // 2, y))
        if frame['check'] or frame['focus']:
            color = '#6b2931' if frame['check'] else '#4c371e'
            draw.rectangle((x, y + h, x + w - 1, y + h + bar - 1), fill=color)
        for row, key in enumerate(('label', 'note')):
            prefix = 'CHECK   ' if row and frame['check'] else ''
            text = (prefix + frame[key])[:80]
            while len(text) > 1 and draw.textlength(text, font=font) > w - 8:
                text = text[:-1]
            draw.text((x + 4, y + h + 4 + row * 18), text, font=font, fill='#b9ceda' if row else '#f0dbac')
    image.save(path, compress_level=2)
    return dict(width=image.width, height=image.height)


def extract(items):
    # 各動画は 1 回だけ開く。重複を含め、指定された順にフレームを並べる。
    groups = {}
    for item in items:
        groups.setdefault(item['path'], []).append(item)
    for name, entries in groups.items():
        path, info = Path(name), entries[0]
        width, height, fps = (info['output'][k] for k in ('width', 'height', 'fps'))
        if path.suffix == '.mp4':
            indices = sorted(set(e['index'] for e in entries))
            images = decode(path, width, height, fps, info['count'], indices)
            frames = dict(zip(indices, images, strict=True))
            for e in entries:
                e['image'] = frames[e['index']]
        else:
            image, = pictures([path], width, height)
            for e in entries:
                e['image'] = image
    return [(item['frame'], item['image']) for item in items]


def main(args):
    if 'extract' in args:
        return sheet(extract(args['extract']), args['sheet'], args.get('columns', 4))
    if 'checkSheet' in args:
        with Image.open(args['checkSheet']) as im:
            if im.size != (args['width'], args['height']) or im.format != 'PNG':
                raise ValueError('比較画像の形式または解像度が違います')
            im.load()
        return True
    width, height, fps = (args[k] for k in ('width', 'height', 'fps'))
    paths = [Path(p) for p in args['files']]
    frames = args['frames']
    count = len(frames)
    movie = len(paths) == 1 and paths[0].suffix == '.mp4'
    images = decode(paths[0], width, height, fps, count) if movie else pictures(paths, width, height)
    tiles, stats = [], []
    previous = None
    for i, im in enumerate(images):
        if i >= count:
            raise ValueError(f'予定の {count} コマより多く入っています')
        if frames[i]['selected'] and args.get('sheet'):
            tiles.append((frames[i], im))
        gray = im.convert('L').resize((96, 54), Image.Resampling.BOX)
        stat = ImageStat.Stat(gray)
        x, y = frames[i]['center']
        crop = gray.crop((max(0, x - 5), max(0, y - 5), min(96, x + 5), min(54, y + 5)))
        stats.append({
            'mean': round(stat.mean[0], 2), 'contrast': round(stat.stddev[0], 2),
            'heroContrast': round(ImageStat.Stat(crop).stddev[0], 2),
            'diff': round(ImageStat.Stat(ImageChops.difference(gray, previous)).mean[0], 3) if previous else None,
            'min': stat.extrema[0][0], 'max': stat.extrema[0][1],
        })
        previous = gray
    if len(stats) != count:
        raise ValueError(f'{len(stats)} コマしかありません（予定 {count} コマ）')
    if tiles:
        sheet(tiles, args['sheet'], args.get('columns', 4))
    return stats


if __name__ == '__main__':
    try:
        print(json.dumps(main(json.load(sys.stdin))))
    except Exception as error:
        sys.exit(f'素材の検査に失敗しました。{error}')
