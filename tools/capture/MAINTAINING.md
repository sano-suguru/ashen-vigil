# 撮影機能を直すときの手引き

撮影を依頼されたときは [撮影手順](README.md) から始めます。ここではゲームの機能を増やしたとき、どこを変更して何を確かめるかを説明します。

## 命令が届いてから映像になるまで

| 担当 | 変更する場所 | 守ること |
|---|---|---|
|命令と失敗時の処理|[commands.mjs](commands.mjs)、[api.mjs](api.mjs)|CLI と Node は同じ項目を受け付けます。新しい命令には使用例を添え、値を調べてから場面を変えます。|
|プロセスの管理|[client.mjs](client.mjs)、[server.mjs](server.mjs)、[runtime.mjs](runtime.mjs)|常駐・単発ともに `Studio` でブラウザを管理します。常駐時に接続するソケットは作業場所と出力先の組ごとに一つです。終了時は処理中の子プロセスとページも閉じます。|
|世界と場面|[worlds.ts](../../src/capture/worlds.ts)、[scene.ts](../../src/capture/scene.ts)、[stage.ts](../../src/capture/stage.ts)、[actors.ts](../../src/capture/actors.ts)|育てた世界を写してから撮影用の配置をします。後の撮影に前の場面の配置を引き継がないようにします。|
|ゲームの進行|[session.ts](../../src/capture/session.ts)、[timeline.ts](../../src/capture/timeline.ts)、[play-step.ts](../../src/game/play-step.ts)|通常プレイと共通の `advancePlay` に世界座標の入力を渡します。ヒットストップと死亡時の速度変更もこの関数で扱います。|
|被写体と時刻の選択|[survey.ts](../../src/capture/survey.ts)、[explore.mjs](explore.mjs)、[plan.mjs](plan.mjs)|候補は場面と時刻とカメラの組で持ちます。探索と撮影で同じ更新を使います。|
|カメラと描画|[camera.ts](../../src/capture/camera.ts)、[inspect.ts](../../src/capture/inspect.ts)、[draw.ts](../../src/capture/draw.ts)|画角と投影の情報は描画と構図の判定で共有します。絵を取り出さないコマでも追従と演出が進みます。|
|保存と検査|[record.mjs](record.mjs)、[verify.mjs](verify.mjs)、[analyze.py](analyze.py)、[files.mjs](files.mjs)|映像を復号して撮影条件と照合します。検査を通った素材だけを再利用の索引に載せます。|
|告知動画に固有の内容|[予告編の手順](../trailer/README.md)|題字、編集順、字幕や音はここに残します。音楽や字幕を替えた場合は編集だけを実行できます。|

通常のゲームは `index.html` から、撮影時はローカルの開発サーバーで [frame.html](frame.html) から起動します。撮影用ページでは `window.__av.capture` にだけ操作先を作ります。プレイヤーの入力や自動保存、実時間のループは起動しません。公開用ビルドへの混入は [release.mjs](test/release.mjs) で検査されます。

## ゲーム側を変更したとき

### 敵や建物、住民の行動を増やす

`capture catalog` で名前を調べます。既存の種類と同じ扱いでよければ、まず [場面ファイル](SCENES.md) だけで試します。準備を追加する場合は `scene.ts` で値を検査し、`stage.ts` か `actors.ts` からゲームの関数を呼びます。特定の場所に限った仕込みは [presets.ts](../../src/capture/presets.ts) に置きます。建物を変えたら、人が通れる場所と灯りがその時点の絵に反映され、復元しても同じになることを確かめます。

### 見せ場を増やす

[出来事の一覧](../../src/game/capture-event.ts) に名前を加え、命中や救助が決まる場所から `if (import.meta.env?.DEV) g.onCapture?.(…)` で通知します。通常プレイ時に記録のための配列や人物一覧が作られないようにします。照準を合わせたり、音が鳴ったりしただけで成功と数えないよう、失敗する入力も試験に含めます。`timeline.ts` で時刻が付きます。準備中と遠くの集落で数値だけを使って決まった出来事は通常の検索から除かれます。

### 進行や描画のための記憶を増やす

- 途中の写しは [checkpoint.ts](../../src/capture/checkpoint.ts) で作ります。生成後に変わる地形・索引を共有対象に加えないでください。`WeakMap` や関数内に残る作業状態が次の行動に影響する場合は、復元先の人物や世界に結び直します。GPU の資源や通知先は保存しません。
- 別セッションへの引き継ぎでは場面と操作を再実行します。育成した村をディスクにも置く場合だけ、配置前のセーブから始める条件を明示します。村の読み書きは [villages.mjs](villages.mjs) で扱います。
- 描画のために乱数が必要な場合はゲームの乱数を消費しないようにします。時刻の指定で戦闘・夜番を変える場合は `time`、光を変えて同じ戦闘を映す場合は `light` を使います。照明だけを変えた時に行動の判定が影響を受けないことを確かめます。
- `plan.mjs` で動画の各コマが場面の `tick` に割り当てられます。動画の fps を変えても、場面の時計は毎秒60刻みです。`Game.frame` はヒットストップなどで進まないこともあります。
- 画像に影響するファイルを `src/` や撮影ツールの外に増やしたときは `sourceVersion` の入力を見直します。設定を読み込む時は互換性のない項目をエラーにし、古い写しを新しい版に持ち込まないようにします。

## 変更後に試すこと

```bash
npm test -- capture play-step
npm run test:capture
```

規則の試験は [tests/rules](../../tests/rules/) にあります。[実機の試験](test/studio.mjs) では独立した出力先を使い、常駐、復元、探索、合成用の連番、失敗からの復帰などを調べます。映像を変えた場合は同じ条件で変更前後を撮り、一覧と元の画像を目で見比べます。提出までに必要な試験は [リポジトリの手順](../../AGENTS.md) に従います。
