# 告知の予告編

[共通の撮影環境](../capture/README.md) で14シーンの連番を撮り、同じ素材から Steam 用（約42秒）と X 用（15秒）を組みます。個別の静止画、映像の試作、戦闘の探索には `npm run -s capture --` を使います。

## 作り方

撮影環境の依存関係のほか、編集には NumPy も必要です。リポジトリ直下で実行します。開発サーバーは自動で起動されます。

```bash
python3 -m pip install numpy
node tools/trailer/survey.mjs
node tools/trailer/capture.mjs --preview holy clash
node tools/trailer/capture.mjs
bash tools/trailer/make.sh
```

- `survey.mjs` で、シードごとに場所と集落が JSON にまとめられます。下見画像には `npm run -s capture -- survey --kind bridge --material stone --thumbnails --once` を使います。
- `--preview` は1シーンにつき3枚です。`out/preview/sources.json` にプレビューの ID が残ります。本番のインデックス・字幕・素材は変更されません。
- 撮影中に別の撮影を始めると、同じインデックスを使う場合は拒否されます。本番とプレビューは別々に実行できます。
- 本番では `out/sources.json` にシーンごとの撮影 ID が記録されます。連番の実体は `tools/capture/out/frames/撮影ID/` の下です。冒頭は `0000.png` で、`manifest.json` にイベントと撮影条件があります。保存先を `CAPTURE_OUT` で変える時は、撮影と編集の双方で同じ場所を指定します。相対パスなら、同じディレクトリから実行します。
- `node tools/trailer/capture.mjs clash archer` のように絞れます。世界のシードは `SEED` で指定できます。変更したときは全シーンを撮ります。シードが異なる素材は混ざりません。
- 以前の素材は消えません。失敗したシーンのインデックスは空になるため、撮り直してから組みます。以前の `out/frames/シーン名` だけがある環境でも、新しいインデックスがなければその連番を読めます。
- 字幕は撮影ごとに `out/captions/set-…/` に保存されます。`out/captions.json` がなければ移行前の字幕が使われます。撮影が中断したら `node tools/trailer/capture.mjs captions` で一式を撮り直してください。
- `bash tools/trailer/make.sh x` で一方の版だけ作れます。完成ファイルは `tools/trailer/out/lychgate-trailer-{steam,x}.mp4` です。
- 編集中の WAV と MP4 は実行ごとに分けられ、最後に成功した編集で完成ファイルが更新されます。`python3 -B tools/trailer/test_compose.py` で、同じ版の編集が重なった場合をテストできます。

## 変更する場所

|作業|ファイルと再実行する手順|
|---|---|
|場所・時刻・敵・入力・カメラ|[シーンの JSON](../capture/scenes/) を変更し、`capture.mjs` でそのシーンを撮ります。全シーンを指定しても検証済みで同じ条件の連番は再利用されます。|
|字幕の文|`captions.mjs` の文を変え、`node tools/trailer/capture.mjs captions` で東雲明朝の透過 PNG を作ります。|
|題字・継承画面の見せ方|`cards.mjs` が本物のロゴと継承画面を使って作ります。撮影コードに含まれるため、変更後は全シーンで版をそろえます。|
|切り替え・字幕の時間・音の位置|`edits.json` を編集します。絵と音に同じ時刻が使われます。|
|色・暗い帯・周辺の減光|`compose.py` で版を組むときだけ加えられます。|
|音楽・効果音|`score.py` で CC0 の楽器や雨音と、合成した打撃音や鐘を重ねます。|

字幕・編集・音だけの変更なら、撮影をやり直さずに `make.sh` で組み直せます。連番の順序・容量に加え、新しいインデックスの素材は保存時のハッシュ・解像度・fps・撮影したコードの版が検査されます。

撮影用に門の損傷・敵の配置・主人公の保護や死亡などを指定しています。`emerge` と `horde` は夜のまま暮れ方の光で描き、`lapse` では取り込む日の明るさをそろえます。[シーンごとの設定](../capture/SCENES.md) で条件を確認できます。ウィッシュリストへの誘いは動画に入れず、掲載先の文で添えます。
