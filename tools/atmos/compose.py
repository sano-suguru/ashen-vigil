"""capture.mjs が撮った画像を、場面ごとに「エフェクト：切 / 低 / 高」と並べる。
python3 compose.py <出力フォルダ>
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(sys.argv[1])
FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
LABELS = {"off": "エフェクト：切（第1段階の描き方）", "low": "エフェクト：低", "high": "エフェクト：高"}
SCENES = {"1_day": "昼の村", "2_dusk": "夕暮れ", "3_night": "夜の村", "4_raid": "夜の襲撃（近く）"}
W = 1100  # 1 枚の幅

font = ImageFont.truetype(FONT, 30)


def label(img: Image.Image, text: str) -> None:
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, d.textlength(text, font=font) + 28, 46], fill=(12, 12, 14))
    d.text((14, 6), text, font=font, fill=(224, 192, 112))


for key, title in SCENES.items():
    imgs = []
    for m in ("off", "low", "high"):
        f = out / f"{key}_{m}.png"
        if not f.exists():
            continue
        im = Image.open(f).convert("RGB")
        im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
        label(im, f"{title}　{LABELS[m]}")
        imgs.append(im)
    if not imgs:
        continue
    # 横に 3 枚。
    sheet = Image.new("RGB", (W * len(imgs) + 8 * (len(imgs) - 1), imgs[0].height), (0, 0, 0))
    for i, im in enumerate(imgs):
        sheet.paste(im, (i * (W + 8), 0))
    sheet.save(out / f"compare_{key}.png")
    # 縦に並べた版（大きく見る用）。
    tall = Image.new("RGB", (W, imgs[0].height * len(imgs) + 8 * (len(imgs) - 1)), (0, 0, 0))
    for i, im in enumerate(imgs):
        tall.paste(im, (0, i * (imgs[0].height + 8)))
    tall.save(out / f"compare_{key}_tall.png")
print("composed:", sorted(p.name for p in out.glob("compare_*.png")))
