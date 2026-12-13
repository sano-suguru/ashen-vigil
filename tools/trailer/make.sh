#!/usr/bin/env bash
# 予告編をまとめる：capture.mjs が撮ったコマを場面ごとに色を整えてつなぎ、score.py の音を重ねて mp4 にする。
# 使い方：bash tools/trailer/make.sh  → tools/trailer/out/lychgate-trailer.mp4
set -euo pipefail
cd "$(dirname "$0")"
OUT=out
mkdir -p "$OUT/seg"
python3 score.py "$OUT/score.wav"
# 場面の順と色の整え。夜の場面は暗部を持ち上げる（自動再生の小さな画面でも、何が起きているか読めるように）。
declare -a SHOTS=(siege village funeral winter clash title)
declare -A GRADE=(
  [siege]="eq=gamma=1.35:brightness=0.03:saturation=1.15:contrast=1.05"
  [village]="eq=gamma=1.15:brightness=0.02:saturation=1.08"
  [funeral]="eq=gamma=1.2:brightness=0.02:saturation=1.0"
  [winter]="eq=gamma=1.15:brightness=0.02:saturation=0.95"
  [clash]="eq=gamma=1.35:brightness=0.03:saturation=1.2:contrast=1.06"
  [title]="null"
)
: > "$OUT/seg/list.txt"
for s in "${SHOTS[@]}"; do
  ffmpeg -v error -y -framerate 30 -i "$OUT/frames/$s/%04d.png" -vf "${GRADE[$s]},format=yuv420p" \
    -c:v libx264 -preset slow -crf 14 -r 30 "$OUT/seg/$s.mp4"
  echo "file '$s.mp4'" >> "$OUT/seg/list.txt"
done
ffmpeg -v error -y -f concat -safe 0 -i "$OUT/seg/list.txt" -i "$OUT/score.wav" \
  -map 0:v -map 1:a -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -profile:v high \
  -c:a aac -b:a 256k -shortest -movflags +faststart "$OUT/lychgate-trailer.mp4"
echo "wrote tools/trailer/$OUT/lychgate-trailer.mp4"
