# AI 向け Lychgate 撮影ガイド

AI が依頼を解釈し、CLI でシーンを準備して、試写から本番の構図を選びます。撮影にはゲーム本体のシミュレーションと WebGL2 の描画処理が使われます。プレイヤーのページやセーブデータは使いません。コマンドはリポジトリ直下で実行します。

## 初回の準備

Node.js 26 以上、Python 3.10 以上、Pillow 9.1 以上、Chromium 用の共有ライブラリを用意します。動画には ffmpeg（libx264）と ffprobe も必要です。

```bash
npm ci
npx playwright install chromium
python3 -m pip install Pillow
ffmpeg -version
ffprobe -version
```

必要に応じて Python の仮想環境を使います。GPU のない Linux では Mesa の EGL と llvmpipe で描画を高速化できます。Vite は撮影環境と一緒に起動されます。

## 単発で聖都の静止画やパリィのプレビューを撮る

```bash
npm run -s capture -- still holy --full --once
npm run -s capture -- preview parry --duration 3 --once
```

標準出力には JSON が一つ返されます。`output` は元画像または動画、`sheet` は比較画像、`manifest` は撮影条件・各フレーム・イベント・計測結果・検証結果の記録です。`success: false` のときの終了コードは 1 です。

## 常駐環境でパリィを探し、構図を選んで撮る

以下の `capture` は `npm run -s capture --` の略です。`--once` を外すと、別々のコマンドでも同じブラウザとゲームが再利用されます。例の ID は実行結果の値に置き換えます。

1. `capture start` で起動し、`capture status` で `healthy`、`busy`、`stale` を確かめます。
2. `capture scenes` で依頼に近いシーンを選び、`capture load parry` で読み込みます。新しいシーンは `capture validate my-shot.json` で先に設定を検証します。
3. `capture inspect --visible --limit 5` で状態を確認し、`capture find --event parry --then hit` で反撃が続くパリィに移動します。見つからないときは [探索](REFERENCE.md#見せ場を探す) で入力や配置を変えます。
4. `capture compare --angles 8 --expect '{"unobstructed":true,"minEnemies":1}'` で同じ瞬間を8方向から撮ります。
5. `sheet` を開き、盾と敵が見える構図を選びます。`capture pick 候補ID` で末尾の `-01` などを含む ID を指定し、`capture save duel` でその瞬間を保存します。
6. `capture preview --event parry --before 0.5 --after 1 --speed 0.5` でパリィ前後のスローモーションを試写します。
7. 動画と比較画像を見て、`capture analyze 試写ID` で被写体の画面内位置や警告を調べます。別の角度で寄って撮り直すには `capture replay 試写ID --angle 22.5 --frame 0.31` を使います。
8. `capture replay 採用した試写ID --as render` で試写と同じ区間を 1920×1080・30 fps で撮ります。`same` で戦闘結果の一致を確認します。
9. `capture verify 本番ID` でファイルと内容を検証します。本番映像で被写体の見切れや遮蔽、明るさ、動きも確認します。
10. `capture recipe 本番ID > shot.json` で条件を保存します。別の作業環境でも `capture batch shot.json` で撮れます。コードの変更後に再生したら、イベントと画像を再確認します。
11. `capture stop` で終了します。後日 `capture start` と `capture restore duel` で途中から続けられます。

撮影結果は `tools/capture/out/` の `still`、`compare`、`preview`、`render` などに撮影 ID ごとに保存されます。比較用の ID が表示されるのは比較画像だけです。Git で管理するのはシーンや撮影条件の JSON です。撮影素材やチェックポイントはコミットしません。

大規模な夜襲の動きを素早く比較するには、解像度と fps を下げ、軽量なエフェクトを使います。採用後は `capture replay 試写ID --as render --fx high` で本番用のエフェクトに戻します。

```bash
npm run -s capture -- preview winter-raid --duration 3 --size 480x270 --fps 10 --fx low
```

ゲームを更新したら、[複数の撮影をやり直す手順](REFERENCE.md#ゲームの更新後に複数の撮影をやり直す) で前の画像と新しい試写を並べ、見せ場の時刻や相手の変化を確かめます。

前回の ID が分からないときは、`capture history parry --kind render` で本番の履歴、`capture history --kind saved` でチェックポイント名を検索します。起動前でも履歴検索や `capture compare --help` などのコマンドヘルプを使えます。

## 検証済みの設定例を使う

```bash
npm run -s capture -- batch tools/capture/examples/scout.json
npm run -s capture -- batch tools/capture/examples/highlights.json
npm run -s capture -- batch tools/capture/examples/details.json
npm run -s capture -- batch tools/capture/examples/samples.json
```

夜襲の撮影は [門を破られる瞬間を撮る](SCENES.md#門を破られる瞬間を撮る) から始めます。育成済みの村を次のセッションでも使うには [resumeVillage の手順](REFERENCE.md#保存再生撮り直し) を参照してください。

- [scout.json](examples/scout.json) では盾を出す時刻や敵を変えた4通りから、パリィの後に攻撃が当たる戦闘を探します。
- [パリィと反撃で同じ角度を比較する](CAMERA.md#パリィと反撃で同じ角度を比較する) と、盾で弾いた時点から三撃目までの構図を縦に見比べられます。
- [highlights.json](examples/highlights.json) ではパリィから三連撃まで、門の破壊、春から冬までの定点タイムラプスの3本を試写します。各コマンドは1件ずつ実行できます。採用した動画の ID で `capture replay 撮影ID --as render` を実行すると、再探索を省いて本番を書き出せます。
- [details.json](examples/details.json) では見張り台からの弓、弔い、石橋を渡る死者の群れを試写します。敵を配置せずに日没後の死者を撮るときは [出現から追う例](CAMERA.md#自然に現れた死者を追う) を使います。
- [samples.json](examples/samples.json) では夕暮れの聖都を1枚、同じパリィを2方向、冬の夜襲を1方向から本番サイズで撮ります。動画用のコマンドをコピーして `preview` に替えると、構図を低解像度で先に確認できます。

## 目的別のガイド

- [シーンの一覧と作成方法](SCENES.md) で、冬の夜襲、弓、弔い、村の発展のタイムラプスなどの設定を調べられます。
- [下見とカメラ](CAMERA.md) で、石橋・聖都の下見、回り込み、追従、構図の比較、遮蔽の確認方法を調べられます。
- [コマンドと再現性](REFERENCE.md) に Node.js API、探索、時間制御、検証、キャッシュ、復旧、計測の手順があります。`capture help` と `capture help compare` は起動前にも使えます。`capture catalog` で現在のゲームの敵・職業・装備・イベントを調べられます。
- [計測と撮影結果](RESULTS.md) に比較条件と確認済みの制約があります。
- [予告編](../trailer/README.md) に既存の連番、字幕、音、編集の手順があります。
- [撮影機能のメンテナンス](MAINTAINING.md) に機能別のファイルと、ゲームを拡張した後のチェック項目があります。
