#!/usr/bin/env bash
# 予告編をまとめる：capture.mjs が撮った素材から、edits.json の版ごとに mp4 を作る（compose.py が音も score.py で組む）。
# 使い方：bash tools/trailer/make.sh          → out/lychgate-trailer-steam.mp4 と out/lychgate-trailer-x.mp4
#        bash tools/trailer/make.sh x        （版を選ぶ）
set -euo pipefail
# 撮影時と同じ場所から相対指定の CAPTURE_OUT を探す。
dir=$(dirname "$0")
for v in "${@:-steam x}"; do
  for w in $v; do python3 "$dir/compose.py" "$w"; done
done
