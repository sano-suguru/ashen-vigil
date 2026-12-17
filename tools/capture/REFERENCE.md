# 撮影命令と再現できる範囲

最初は [11の手順](README.md) に沿ってください。以下の `capture` はリポジトリ直下から実行する `npm run -s capture --` の略です。例ではシェルに別名を登録する必要がありません。

## 起動と命令

- `start` は起動済みなら同じプロセスを使います。`status` で `pid`、`running`、`healthy`、実行中の命令 `busy`、ゲームの版 `source`、変更の有無 `stale`、ブラウザと描画環境を確認できます。`timeoutMs` は命令の制限時間、`idleMs` は自動終了までの待ち時間です。別のシェルからも起動時の制限時間が使われます。再生が途中で止まったときは `playError` に原因が残ります。変更後の `start` で新しい版が起動されます。他の命令を実行中は失敗するため、終了を待ってから起動します。
- `reset` は同じ版のブラウザとゲームを開き直します。`stop` で Vite と Chromium も終了します。一度だけの作業は `--once` で起動から終了まで実行できます。
- ループバックの Vite と専用のブラウザページを一つずつ開きます。操作命令は作業ツリーと出力先ごとの Unix ソケット（Windows は名前付きパイプ）で受け取ります。操作用の TCP ポートはありません。プレイヤーのプロファイル、入力、音、オートセーブを使いません。
- 一つの環境で処理できる命令は同時に一つです。並行操作は失敗し、`status` で実行中の命令が分かります。一括実行では最初の失敗で止まります。完了した操作を取り消す機能はありません。
- `help`、`help 命令名`、`scenes`、`scenes 場面名`、`history`、`sheet --ids …`、`verify ID`、`analyze ID`、`recipe 撮影ID` は起動前にも使えます。`catalog` でゲームから選択肢を取得します。`validate 場面名` は世界を作る前に指定の誤りを調べます。実際の世界に門や住民がいるかは `load` で分かります。
- `load` は新しい場面の先頭に移ります。場面名を省くと下見用の世界になります。`edit --set '{"weather":"rain"}'` は現在の条件を一部変えて先頭に戻します。`--seed` を指定すると世界を替えられます。定義は [場面の書き方](SCENES.md) を参照してください。
- `inspect` で世界・主人公・カメラ・時刻・画面内の人数を取得します。`--target enemy:番号` で一体、`--visible --limit 5` で画面内の一部を調べられます。`ready` は今のコマを描き終えていれば true です。進めただけのコマは false です。[下見とカメラ](CAMERA.md) に画面座標の見方と構図の操作があります。

## 見せ場を探す

```bash
npm run -s capture -- load parry
npm run -s capture -- save before
npm run -s capture -- search --event parry --then hit --within 1 --tries 3 --max-ms 30000 --variants '[{"hero":{"parryLead":0}},{"hero":{"parryLead":0.1}},{"hero":{"parryLead":0.2}}]'
npm run -s capture -- find combo --event combo3
npm run -s capture -- find winter-raid --peak --min-enemies 10 --seconds 3
npm run -s capture -- find parry --event parry --near '[5540,3410,120]' --then hit --within 1
npm run -s capture -- events --limit 8
```

| 命令 | 結果 |
|---|---|
|`events`|現在の場面の先頭から現在までに成立した出来事を調べます。`count` は絞り込んだ総数、`events` は先頭から既定20件です。|
|`find`|場面の先頭から描画なしで実行し、最初の一致に移ります。`endDigest` は探索区間の末尾、`digest` は移動先の状態です。一致しなければ探索の終点で止まり、終了コードは 1 です。|
|`search`|`--seeds 12345,42` と `--variants` の組み合わせを順に試します。変更内容は `--set` と同じです。配置に失敗した候補には理由が付きます。探索全体が終わると基準の場面に戻ります。`selectable: true` の候補 ID を `pick` に渡して採用します。|
|`compare`|現在の時点、`--time` または `--event` の時点で撮ります。採用後も撮り直せるように候補ごとの場面・入力・カメラが残ります。`--scenes holy,village,grave` で複数の場面も並べられます。指定した出来事が起きない、門がない、追従する人物がいないなどの場合は、その候補を一覧から外し、元の順の番号（0から）と理由を `omitted` に残します。すべて対象外なら失敗します。`--scenes` の比較後は最初に読み込めた場面の開始位置に戻ります。設定の誤りや描画エラーでは比較を中止します。|
|`pick`|画像や探索の候補の時刻・条件が復元されます。検証で落ちた構図も調整のため選べます。`validation` を確認してください。|

- `--event parry --then hit --within 1` はパリィの後、場面の1秒以内に主人公の攻撃が当たることを求めます。同じ tick のときは成立した順です。`--event multiHit --min-kills 2` や `--min-count 3` も使えます。別の敵に当たる場合もあるため、同じ相手かは記録の `actor` と `target` を照合します。
- `events`、`find`、`search` に `--near '[x,y,半径]'` を指定すると、その円内だけで探せます。連続した出来事では両方に適用します。`--actor 468`、`--target-id 1216`、`--kind deadknight`、`--sid 4` は最初の出来事に記録された行動者・対象・種類・集落で絞ります。その項目がない出来事は該当しません。
- `find` と `search` の `found.occurrence` は場面の開始からの同じ種類の発生順です。場所などで絞った時もそのまま `preview --event spawn --occurrence 3` のように指定できます。準備中と遠方の数値処理にはこの番号がありません。
- `--cluster --within 1 --min-events 3` で、1秒以内に3件以上起きた中で最も多い区間の先頭が選ばれます。`found` に件数 `count`、最後の `lastTick`、位置の平均 `center`、そこから最も離れた距離 `radius` が付きます。遠い場所を同時に数えたら、下見の座標を使って `--near` で絞ります。`--min-count` は一振りで当たった数など、個々の出来事に対する条件です。
- `--peak` は画面に投影した敵の数が最も多い時刻を選びます。既定の最小数は1体です。`--min-enemies 10` なら一度も10体に達しない時は失敗します。画面の手前にある木や建物で隠れた敵も含みます。
- `--seconds` は先頭から調べる場面の秒数です。既定は場面の `duration`、上限は600秒です。`--tries` は先頭から試す組み合わせの上限で最大100です。`--first` は最初の一致で止めます。`--max-ms` は全試行の時間の目安で、既定は30秒です。世界生成・村の育成・1回の更新・復元の途中では中断されないため超える場合があります。
- `tick` は場面の先頭から 1/60 秒単位、`frame` はゲームの更新番号、`time` は場面の秒です。位置、関係者、ダメージなどは出来事の種類に応じて返されます。`setup: true` は撮影準備中、`abstract: true` は遠方の集落の人数などで決まったことです。どちらも通常の検索・成功数・映像の期待条件には含まれません。調査には `events --setup --abstract` などを使います。
- 命中・弾き・破壊・埋葬などはゲーム内で判定が成立した時に記録されます。`combo3` は同じ連撃の三段が当たった場合です。攻撃入力の回数、音や画面の発光では判定しません。新しい出来事は `src/game/capture-event.ts` に名前を足し、結果を確定する場所から開発時だけ `onCapture` に通知します。

## 時刻と書き出し

```bash
npm run -s capture -- restore before
npm run -s capture -- step --frames 10
npm run -s capture -- advance --until parry --seconds 2
npm run -s capture -- still --times 0,0.5,1,1.25,1.5
npm run -s capture -- still --event parry
npm run -s capture -- preview --event parry --before 0.5 --after 1 --speed '[{"time":0.9,"speed":0.35},{"time":1.3,"speed":1}]'
npm run -s capture -- render --time 0 --end 3 --fps 30 --expect '{"events":["parry","hit"],"alive":true}'
```

- `load` 直後は停止しています。`step` の既定は1コマ、`advance --seconds` の既定は1秒です。`--until` は次に指定の出来事が起きるまで進めます。上限は `--seconds`、省略時は10秒です。`seek --time 0.5` は場面の先頭から0.5秒に移ります。戻るときは開始点か同じカメラの保存点から再現されます。
- `resume --seconds 3` は実時間に合わせて進めます。既定は60秒です。`resume --seconds 2 --repeat 3 --speed 0.5` で今の時点から場面の2秒間を半速で3回繰り返し、最後の時点で止まります。途中で止めるときは `pause` を使います。撮影・移動・保存などの操作で停止します。狙った時刻には `seek` か `--time` を使います。
- 通常のシーンでは、進行・入力・カメラの追従・演出の時刻は場面の 60 Hz を使います。ゲーム本体の `advancePlay` がヒットストップ中の入力や、主人公の死亡直後の遅れを扱います。ゲーム内の暦と時計はその結果です。`lapse` はゲームの早送り処理が進めた日数になります。描く時だけの光 `light` と実際の時計は別々に記録されます。
- 場面を指定した撮影は先頭から、場面を省くと現在位置からです。`--time` と `--end` は場面の秒、`--duration` は動画の秒です。終了を省くと通常は場面の `duration` までです。コマ数は出力秒×fps を四捨五入します。通常は開始を含み、終了を含みません。最後に終点まで進めて再現性を比較します。
- `counts` と合否の対象は、実際の最初のコマから最後のコマまでに成立した出来事です。指定区間のうち、その外で起きた分は `beforeFirstFrame` と `afterLastFrame` に分けて報告します。`analyze` でも確認できます。詳細は manifest の `leadEvents` と `tailEvents` にあります。見せたい瞬間がそこにあれば `--event` で時刻を合わせるか、区間を広げるか、fps を上げて撮り直してください。
- `--speed 0.5` は半速です。配列を使うと、場面の `time` 秒以降の倍率を順に変えられます。最初の指定までは等速です。速度を積分して各出力コマを最も近い tick に割り当てます。同じ tick は一度だけ描きます。`--event` では指定した瞬間を必ず1コマ残します。
- `--event parry --occurrence 2` は2回目のパリィを探します。記録にない場合は場面の `duration` まで進めます。既定の尺を越えてから構図を比較する場合は、光や天候を替えた場面でも比較を始めた時点まで探します。動画の既定は1秒前から2秒後までです。`--before` と `--after` は場面の秒、時刻0より前は切り詰められます。静止画の既定はその瞬間だけです。今回の設定に該当する出来事がなければ失敗します。
- 何度でも同じ区間を撮れます。撮影や比較を終えると、元の時刻とカメラが戻ります。場面名を付けた場合はその場面が開いたままです。`replay` の場合は撮り直した元の区間の開始位置に戻ります。撮影条件の誤りで例外になったら、開いていた場面・時刻・カメラに戻します。素材ができて検査に落ちた場合は、失敗の理由を調べられるように撮った場面を開いたままにします。

| 命令 | 既定の形式 |
|---|---|
|`still`|640×360 PNG。`--full` で 1920×1080。`--times 0,1,2`、`--stills 3 --duration 3`、`--every 0.5 --end 3` で複数枚。|
|`compare`|640×360 PNG を最大64枚と ID 付き一覧。元画像名は `候補ID.png`。|
|`preview`|640×360・15 fps。JPEG 品質0.92から H.264 の veryfast・CRF 22 に変換。|
|`render`|1920×1080・30 fps。WebGL2 の RGBA 画素を直接 H.264 の medium・CRF 15 に変換。HUD・継承画面・題字を含む場合はページの PNG を使います。|
|`frames`|1920×1080・30 fps の PNG 連番。外部での編集用。|

コマを指定するときの解像度は `--size 1280x720` のように幅と高さを偶数で指定します。`--fps 60` まで使えます。動画は `--crf 19` のように H.264 の品質を1〜51で指定できます。小さいほど画質と容量が上がります。同じ形式での撮り直しは値を引き継ぎ、試写から本番へ切り替えると本番の既定値になります。映画のような音・字幕は付かず、動画には無音の映像だけが入ります。`--fx low` でゲームの軽い画面効果を使えます。既定は high です。`--hud` は UI 込みです。通常の HUD を写すと、上の欄の文面も `frames[].hudText` に残ります。撮影用の照明だけを変えても、HUD はゲーム内の暦と時刻を示します。継承画面と題字は専用の見せ方が使われます。画面の縦横比を替えると構図は変わります。

## 保存、再生、撮り直し

撮影環境の終了後にも村の育成を省きたいときは、`capture load village --set '{"grow":5,"resumeVillage":true}'` を使います。初回は指定日の朝に通常セーブを読み直すため、地形を2回作ります。2回目以降は `reuse: "village"` なら地形を作るだけでその朝から再開できます。育成直後から連続して撮る場合は `resumeVillage` を省きます。通常の再開で主人公の位置や住民の仕事が変わる場合があるためです。

- 村の写しは場面の設定や敵の配置より前に作られます。版、ブラウザ、実行環境、シード、生まれ、育成日が同じ場面で共有されます。破損・更新時は育成からやり直します。1件8 MiBまで、新しい順に8件が `out/villages/` に残ります。容量超過などで残せなければ `villageWarning` が返ります。プレイヤーの保存には触れません。
- `save duel` で、メモリ上の写しと `out/saved/duel.json` が作られます。同じ名前は更新されます。名前には文字・数字・ハイフン・下線を使えます。80文字以内かつ UTF-8 で250バイト以内にします。`restore duel` は `mode: memory` か `mode: replay`、版の変化 `sourceChanged`、状態の一致 `same` を返します。
- 同じページには世界を最大3件、途中の写しを内部用も含めて最大4件だけ持ちます。地形など生成後に変わらない部分は共有します。進行中の行動、飛翔物、乱数、探索の作業状態と人物の判断、演出は必要なものだけ復元します。プレイヤーのセーブでは飛翔物や戦闘中の止まりが失われるため、通常のセーブは経由しません。
- 写しが外れた場合や再起動後は、シード・場面・入力・カメラ・tick から再実行します。再起動後は初めに世界が生成されます。育成が必要な場面では有効な村の写しがなければ村も育て直されます。異なる版のメモリ状態は取り込みません。設定を読めない場合は `validate` で該当する項目を直します。
- `recipe` は現在の条件です。`recipe 撮影ID > shot.json` で持ち出すときは、実行した場面・カメラ・出力・検証条件を含む `steps` が保存されます。`batch shot.json` で再実行でき、編集や Git での管理に使えます。出来事を指定した撮影では、その版での出来事が改めて探されます。
- `replay 撮影ID` は元のコマの時刻を使って新しく撮ります。`--as preview`、`--as render`、`--as frames` で動画の出力を変え、別の fps でも元の区間・速度・出来事の瞬間を保ちます。静止画には `--full` を使います。角度や画角の指定も加えられます。出来事を指定した撮影では、同じ tick に同じ順番で対象の出来事が起きたか、記録された相手や人数が一致するかを確認します。同じ版で終点の戦闘状態が異なれば検証が失敗します。版が変われば `sourceChanged` と `same` で判断します。
- 出来事の照合で失敗したら、撮影時は `validation.focusMismatch` を、`verify` では `focusMismatch` を調べます。`reason` が `missing` の時は指定の回が区間内にありません。`skipped` なら出来事はあり、その瞬間のコマがありません。`changed` の時は、差がある項目だけ `changes` に元と今回の順で並びます。例えば `{"target":[1209,1216]}` なら、発生時刻が同じでも相手の ID が変わっています。
- ゲームを更新して相手が変わったときは、`recipe 試写ID > take.json` で条件を取り出し、`batch take.json` で新しい版の出来事を選び直せます。カメラや入力に特定の番号を記した場合は、新しい版の `find` や `inspect` の結果に合わせて先に書き換えます。新しい撮影 ID で画像と記録を照合してから採用します。
- `same` はゲームの状態を比較した結果です。出来事、主人公・敵・住民の位置や行動、乱数、建物、飛翔物などをまとめた `digest` を使います。全内部変数や画素の一致を表しません。カメラは `frames[].camera`、画面は元画像で別に確認します。角度に応じて煙や小鳥など画面近くの演出が変わります。端末・GPU・フォント・圧縮の違いをまたぐ画素の一致は保証しません。

### ゲームの更新後に複数の撮影をやり直す

`capture history --kind render` などで採用した ID を調べます。撮影環境を起動し、[撮り直しの例](examples/recheck.mjs) に静止画・連番・動画の ID を空白で区切って1〜32件渡します。

```bash
node tools/capture/examples/recheck.mjs 旧撮影ID1 旧撮影ID2
```

- 同じ ID は一度だけ撮ります。本番・連番は試写に、静止画と試写は同じ出力条件にします。読み込めない記録や条件に合わない撮影が混じっても、次の撮影に進みます。終わると JSON が一つ返り、撮影か比較画像の作成に失敗があれば終了コードが 1 になります。
- `results` の `original` と `id` が前と今回の ID です。`success` は指定条件の成否です。`same` は終了状態、`sameTimes` は出来事の種類・発生順・時刻、`sameEvents` は相手や場所も含む記録の一致です。出来事の比較には区間の始めから最初のコマまでと、最後のコマの後から区間の末尾までを含め、準備中と遠方の集計を除きます。
- `sheets[].sheet` を開くと、左に前の画像、右に今回の画像が並びます。出来事を指定した場合は元の発生時刻、それ以外は元の中央のコマに近い時点です。実際の時刻は `results[].ticks` で確認します。条件を満たしても版や画面の違いは残るので、動画と記録を確認してから `replay 今回の試写ID --as render` で本番にします。元の本番に特別な解像度・fps・圧縮率を指定していた場合は改めて指定します。

## 保存済みの動画と画像を一枚にまとめる

`capture sheet --ids 試写ID@0,試写ID,本番ID@15,比較ID-02,静止画ID` は、ゲームを起動せずに抜粋を並べます。ID は結果の値に置き換えます。番号は動画・連番・複数の静止画では先頭が `@0` です。省くと `--event` で撮った瞬間、それ以外は中央のコマです。比較候補は `-01` からの番号も付けます。一度に64枚まで指定できます。

- 一覧の `g…-01` などを `capture pick` で開くと、元のシード・配置・入力・カメラでその時刻まで進みます。`index` は元のコマ番号、`key` は指定した ID です。途中のコマには照合用の戦闘状態がない場合があり、その場合は `same` が省かれます。
- 検証に失敗した素材には `CHECK` が付きます。`verify 一覧ID` では一覧画像自体のサイズ・破損を検査します。各素材の合否は `candidates[].ok` で確認します。

## 出力の検査と管理

保存名や撮影 ID は、環境を終了した後も `history` で探せます。場面名と `--kind` は省略できます。比較の履歴で検索できるのは実際に撮れた候補です。場面と時刻の組み合わせが複数あれば `moments` に列挙され、共通の値だけが `scene` や `time` にも出ます。

```bash
npm run -s capture -- history --kind saved
npm run -s capture -- history parry --kind render --limit 5
npm run -s capture -- history --limit 10 --offset 10
```

新しい順に `entries` が並び、続きがあれば `more` が true です。`modifiedAt` は目録の更新日時、`time` は場面内の秒数です。`sourceChanged` は現在のゲーム・素材・撮影コードと差があるかを示します。比較画像は、一覧を作った時の版と、絞り込んだ候補の元画像の版の両方を調べます。`okAtCapture` と `bytes` は撮影時の記録です。ファイルの欠落や破損は `verify` で実際の素材を検査します。目録が読めない場合は `invalid` が付きます。場面名で絞り込むと場面名の分からない記録は省かれます。

- 出力先は `tools/capture/out/種別/ID/` です。`manifest.json` にファイル名とハッシュ、条件、計測、出来事、警告があります。`analyze ID --limit 5` は記録から5枚以内を返します。`verify ID` は保存時のファイルと照合し、PNG を読み直し、動画は ffprobe と ffmpeg で形式・サイズ・fps・長さ・全コマの復号を確認します。
- `--expect '{"heroVisible":true,"minEnemies":10,"unobstructed":true}'` のように期待条件を指定します。`heroVisible` は画面内への投影、`unobstructed` は木・建物・柵などとの重なりの推定を加えます。`alive`、`minEnemies`、`maxOffset`（中央からの距離）、`minHeight`（主人公の高さ）は撮った全コマで調べられます。`events` は区間中に必要な出来事の配列、`deathAt` は死亡の場面秒で許容差は1 tick です。静止画では場面全体の `events` と `deathAt` は外れ、明示した条件は残ります。
- 描画前に地面と模型が準備され、ブラウザの例外、WebGL の異常、描画面の不一致、ローディング・メニュー・HUD の状態も調べられます。画素の明るさと前のコマとの差、主人公周辺のコントラスト、カメラの移動量も目安になります。意図した静止には `allowStatic: true` を使います。絵の一部の欠落、全ての重なり、敵の顔の向き、迫力や見やすさは、比較画像や動画で確かめてください。
- 同じゲーム・素材・撮影コード・ブラウザ・描画環境・条件・出力には、ファイルのハッシュが一致する検証済みの素材が使われます。場面 JSON は展開した内容で比較します。字幕と音楽の編集は別です。`--fresh` で静止画・動画を撮り直せます。`replay` は毎回撮り直します。
- `cache --limit 20` で索引や育成済みの村の件数と合計バイト数、メモリ上の世界を確認します。`cache --clear` は索引と育成済みの村、メモリの写しを外します。撮影済み素材と保存条件は残ります。`prune --ids p...` で対象の試写と容量を確認し、`--apply` を付けると列挙した試写だけが削除されます。本番素材・未登録ファイルのあるディレクトリは対象にできません。

## スクリプトから使う

```js
import { Studio } from './tools/capture/api.mjs';

const studio = await Studio.open();
try {
  const result = await studio.run({cmd: 'batch', steps: [
    {cmd: 'load', scene: 'parry'},
    {cmd: 'find', event: 'parry', then: 'hit'},
    {cmd: 'compare', angles: 8, expect: {unobstructed: true}},
  ]});
  if (!result.success) throw new Error(JSON.stringify(result.results[result.failed]));
  console.log(result.results.at(-1).sheet);
} finally {
  await studio.close();
}
```

`Studio.open()` では自分のブラウザが起動します。既存の常駐環境には `import { send } from './tools/capture/client.mjs'` と `await send({cmd:'inspect'})` を使えます。Node API の入力ミスは例外、条件不成立は `success: false` です。CLI と一括実行では例外も JSON に入ります。一括実行は配列の JSON ファイル、`recipe` の出力、標準入力の `batch -` を受け取り、上限は100命令です。常駐環境への入力は 1 MiB 以内です。

## 計測と復旧

```bash
npm run -s capture -- benchmark clash --repeat 3 --videos --production --once
npm run -s capture -- benchmark clash --repeat 1 --stress 100 --once
npm test -- capture
npm run test:capture
```

`compare` の `timing.cameraMs` は候補ごとにカメラを設定した時間の合計で、通信と、新しい向きで追従や煙を進め直す処理を含みます。`advanceMs` と `steps` は画像を取り出す時に追加で進めた時間と更新数です。最初から構図を変える時は `cameraMs`、解像度を変える時は `drawMs` と `encodeMs` も見ます。

`benchmark` は起動・準備・初回描画を分けます。同じ場面の読み直し、カメラ、状態、1枚、3枚、8方向、最多の時刻、保存復元、読出し・圧縮の内訳は各回と中央値で残ります。`--videos` で3秒の試写と別角度、`--production` で本番も測ります。通常は撮影済み素材を使わず、`cached` の行だけ索引の照合時間を測ります。`--stress` で途中から繰り返し復元し、描画・PNG の種類数・ゲームの一致・GC 後のメモリを記録します。`test:capture` には Chromium と動画の依存関係が必要です。試験専用の出力先を使います。

| 状況 | 対処 |
|---|---|
|コードを変えた、ブラウザが異常終了した|`status` で確認し、`start` して `restore` で再開します。撮影に失敗した場合は `failed.json` や `out/session.log` を確認します。|
|描画できない・重い|`CAPTURE_GL=mesa`、`native`、`swiftshader` のいずれかを起動時に指定できます。自動は Linux の画面・GPU なしなら Mesa、ほかは native を試し、起動できなければ SwiftShader を試します。環境変数を変えたら `stop` 後に起動します。|
|追従対象がない|`inspect --visible` で ID を確認します。途中で現れる敵は [キーで切り替えます](CAMERA.md)。|
|一致する場面がない|`events --setup --abstract` で準備中・遠方の出来事と区別し、`search` の入力・場所・時間を変えます。|
|処理が終わらない|常駐環境では既定で1命令30分、無操作1時間で終了します。`resume` 中は再生が止まってから無操作の時間を数えます。`status` だけでは期限は延びません。必要な時だけ起動前に `CAPTURE_TIMEOUT_MS`、`CAPTURE_IDLE_MS` をミリ秒で指定します。長い場面は区間ごとに分けます。|
|別の作業と重なる|`CAPTURE_OUT` を別々の絶対パスにして起動します。環境ごとにメモリと CPU を使うため、通常は同じ環境に `batch` で送ります。|
