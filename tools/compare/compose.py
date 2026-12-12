"""capture.mjs が撮った場所の画面を、シードごとに一列に並べて 1 枚にする（並べる試し）。
python3 compose.py <出力フォルダ>
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out = Path(sys.argv[1])
FONT = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
font = ImageFont.truetype(FONT, 22)
big = ImageFont.truetype(FONT, 30)
meta = json.loads((out / "shots.json").read_text())
TW, TH = 480, 300
cols = max(len(m["row"]) for m in meta)
sheet = Image.new("RGB", (40 + cols * (TW + 8), 60 + len(meta) * (TH + 50)), (22, 21, 26))
d = ImageDraw.Draw(sheet)
d.text((20, 12), "並べる試し：場所の画面（シードごとに一列。左から プレイヤーの集落・ほかの集落・特別な場所・廃村・墓所）", font=big, fill=(200, 168, 96))
for r, m in enumerate(meta):
    y = 60 + r * (TH + 50)
    d.text((20, y), f"シード {m['seed']}", font=font, fill=(224, 192, 112))
    for c, s in enumerate(m["row"]):
        im = Image.open(s["file"]).convert("RGB")
        im = im.resize((TW, TH), Image.LANCZOS)
        x = 20 + c * (TW + 8)
        sheet.paste(im, (x, y + 30))
        d.rectangle([x, y + 30, x + d.textlength(s["label"], font=font) + 12, y + 58], fill=(12, 12, 14))
        d.text((x + 6, y + 32), s["label"], font=font, fill=(240, 224, 160))
sheet.save(out / "sheet.png")
print("sheet:", out / "sheet.png")
