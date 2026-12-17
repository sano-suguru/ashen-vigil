# AI から Lychgate を撮る

リポジトリ直下で操作します。ゲーム本体と同じシミュレーションと WebGL2 の画面が使われます。人が遊ぶページやセーブを開く必要はありません。依頼の解釈と映像の選択は、この道具を使う AI が担当します。

## 初回の準備

Node.js 26 以上、Python 3.10 以上と Pillow 9.1 以上、動画には ffmpeg（libx264）と ffprobe が必要です。ブラウザの起動に必要な共有ライブラリも用意します。

```bash
npm ci
npx playwright install chromium
python3 -m pip install Pillow
ffmpeg -version
ffprobe -version
```

必要に応じて Python の仮想環境を使います。GPU のない Linux では Mesa の EGL と llvmpipe があると高速です。Vite は撮影環境の中で起動されます。

## 一度だけ撮る

```bash
npm run -s capture -- still holy --full --once
npm run -s capture -- preview parry --duration 3 --once
```

標準出力には JSON が一つ返ります。`output` は元画像または動画、`sheet` は比較画像、`manifest` は撮影条件・各コマ・出来事・計測・検証の記録です。`success: false` なら終了コードも 1 です。

## 依頼を受けてから撮り直すまで

繰り返す時は `--once` を外します。以下の `capture` は `npm run -s capture --` の略です。コマンドを別々に実行しても同じゲームが使われます。ID の部分は実行結果から選んで置き換えます。

1. `capture start` で起動し、`capture status` で `healthy`、`busy`、`stale` を確かめます。
2. `capture scenes` で近い場面を選び、`capture load parry` で開きます。新しい設定は `capture validate my-shot.json` で先に調べます。
3. `capture inspect --visible --limit 5` で状態を確認し、`capture find --event parry --then hit` で反撃が続くパリィに移ります。見つからない時は [探索](REFERENCE.md#見せ場を探す) で入力や配置を変えます。
4. `capture compare --angles 8 --expect '{"unobstructed":true,"minEnemies":1}'` で同じ瞬間を8方向から撮ります。
5. `sheet` を開き、盾と敵が見える候補を選びます。`capture pick 候補ID` に末尾の `-01` なども含めます。`capture save duel` で同じ瞬間に戻れるようにします。
6. `capture preview --event parry --before 0.5 --after 1 --speed 0.5` で前後をスロー再生します。
7. 動画と抜粋を目で確認します。`capture analyze 試写ID` で画面内の位置や警告も調べます。寄って撮り直すには `capture replay 試写ID --angle 22.5 --frame 0.31` を使います。
8. 採用した動画を `capture replay 採用した試写ID --as render` で 1920×1080・30 fps にします。開始と終了は同じ場面の時刻です。`same` で戦闘結果の一致を確かめます。
9. `capture verify 本番ID` でファイルと内容を検査します。画面の端、隠れ、明るさ、動きは本番映像でも確かめます。
10. `capture recipe 本番ID > shot.json` で条件を残します。別の作業環境でも `capture batch shot.json` で撮れます。変更したコードでの再生は出来事と画像を再確認します。
11. `capture stop` で終了します。後日 `capture start` と `capture restore duel` で途中から続けられます。

結果は [out](out/) の `still`、`compare`、`preview`、`render` などの下で撮影ごとに分かれます。比較用の ID は一覧にだけ入ります。撮影素材や保存点は Git に入れず、残したい場面・撮影条件の JSON を別に管理します。

人数の多い夜襲で動きだけを素早く比べる時は、次のように小さく撮ります。採用後は `capture replay 試写ID --as render --fx high` で画面効果を戻します。

```bash
npm run -s capture -- preview winter-raid --duration 3 --size 480x270 --fps 10 --fx low
```

ゲームを更新したら、[複数の撮影をやり直す手順](REFERENCE.md#ゲームの更新後に複数の撮影をやり直す) で前の画像と新しい試写を並べ、見せ場の時刻や相手の変化を確かめます。

前回の ID が分からない時は、起動前でも `capture history parry --kind render` で本番の履歴、`capture history --kind saved` で保存点の名前を調べられます。`capture compare --help` などで命令の項目と例を確認できます。

## 試した条件から始める

```bash
npm run -s capture -- batch tools/capture/examples/scout.json
npm run -s capture -- batch tools/capture/examples/highlights.json
npm run -s capture -- batch tools/capture/examples/details.json
npm run -s capture -- batch tools/capture/examples/samples.json
```

夜襲を依頼されたら、[門を破られる瞬間を撮る](SCENES.md#門を破られる瞬間を撮る) から始めます。何日も育てた村を終了後も使うときは [resumeVillage の手順](REFERENCE.md#保存再生撮り直し) を使います。

[scout.json](examples/scout.json) では盾を出す時刻や敵を変えた4通りから、パリィの後に攻撃が当たる戦闘を探します。[highlights.json](examples/highlights.json) はパリィから三連撃まで、門の破壊、定点で春から冬の3本を試写します。それぞれの命令は1件だけでも使えます。気に入った動画の ID で `capture replay 撮影ID --as render` を実行すれば、探索をやり直さずに本番を書き出せます。

[details.json](examples/details.json) では見張り台からの弓、弔い、石橋を渡る死者の群れを試写します。敵を自分で配置せず、日没後に現れた死者を撮る時は [出現から追う例](CAMERA.md#自然に現れた死者を追う) を使います。

[samples.json](examples/samples.json) では夕暮れの聖都を1枚、同じパリィを2方向、冬の夜襲を1方向から本番サイズで撮ります。必要な命令をコピーして `preview` に替えると、構図を低解像度で先に確認できます。

## 必要になった時に読む手順

- [場面の作り方と一覧](SCENES.md) で、冬の夜襲、弓、弔い、成長の早送りなどの設定を調べられます。
- [下見とカメラ](CAMERA.md) で、石橋・聖都の下見、回り込み、追従、比較、遮りの確認方法が分かります。
- [命令と再現の範囲](REFERENCE.md) に、Node API、探索、時間、検査、キャッシュ、復旧、計測の手順があります。`capture help` と `capture help compare` は起動前にも使えます。`capture catalog` で今のゲームで使える敵・職業・装備・出来事を調べられます。
- [計測と実写結果](RESULTS.md) に、比較条件と確認した制約があります。
- [予告編](../trailer/README.md) に既存の連番、字幕、音、編集の手順があります。
- [撮影機能を直すときの手引き](MAINTAINING.md) に、担当するファイルと、ゲームを拡張した後に確認する項目があります。
