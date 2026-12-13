# 告知の予告編（15 秒）

ウィッシュリストを集めるための短い告知の動画を、ゲームの実際の画面から作る。

```bash
npm run dev                                   # 別の端末で
node tools/trailer/capture.mjs                # コマを撮る（--preview で場面ごとに 3 コマだけ）
bash tools/trailer/make.sh                    # 色を整えてつなぎ、音を重ねる → tools/trailer/out/lychgate-trailer.mp4
```

- `capture.mjs`：ゲームのループを止め、1 コマずつ世界を進め、カメラを動かして描かせて撮る（実時間の録画だとコマが落ちる）。HUD は隠し、字幕と題字はページの上に重ねる（ゲームと同じ東雲明朝と題名の絵）。
- `score.py`：音。同梱の CC0 の楽器の録音と雨音を並べ、低い響き・打撃・鐘は合成する。
- 場面と秒（siege 2.8・village 2.6・funeral 2.4・winter 2.4・clash 1.6・title 3.2）は `capture.mjs` の `SHOTS` と `score.py` の `CUTS` でそろえる。
- 最後の「ウィッシュリストに追加」は仮の文言。ストアのページができたら、店の名前や URL に差し替える。
