# 開発用ツール

ゲーム本体には含まれない、確かめるためのツールをまとめる。

## テスト

| コマンド | 中身 |
|---|---|
| `npm test` | 規則のテスト（`tests/rules/`）。手触りの時間・技・大群・区画・保存・再現性・描画の計算 |
| `npm run test:slow` | 自動プレイの通し（`tests/plays/`）と、敵 100 体の負荷（`tests/load/`） |
| `npm run test:all` | 型チェックとすべてのテスト |

名前の一部で絞れる：`npm test -- horde`（ファイル名）、`npm test -- -t 回避`（テストの名前）。

### PR の必須チェック

`check` が必須で、`VITE_REPORT=1 npm run build` と `npm test` が走る。`slow` の結果は別に出て、負荷の値は実行の要約に載る。

### テストを書く時

- `tests/helpers/game.ts` の `arena()`（何もない野に主人公だけが立つ）と `foe()`・`learn()`・`wear()` で、必要な状態を直接作る。成り行きを待たない。
- 操作は `Intent` で渡す。画面・入力・音はテストに要らない。
- 重いループの中で import した値を読まず、ローカル変数にコピーする。Vitest は import した値を読むたびに変換を挟むので、数百万回では秒単位の差になる。

## 自動プレイ（`sim:*`）

人並みの反応（予兆に気づくまで 0.3 秒、一部は見落とす）をする操作だけで、画面なしのゲームを遊ぶ。難しさとビルドの偏りは、変更前後を同じシードで流して比べる。合否は人が判断する。

| コマンド | 中身 |
|---|---|
| `npm run sim:play -- 42 counter 1` | シード 42、組み立て `counter`、難しさ 1 で、始まりから通す。`all` で全部の組み立て。`LOG=1` で起きたことを逐一出す。`EXPLORE=1` で寄り道・奥の階・夜の頼まれ事も回り、読む・身支度する時間を足した所要時間の見積もりを出す。`EXPLORE=fresh` では、さらに初めての人の前提で動く（予兆に気づくまで 0.5 秒、45% を見落とす、打てる間の 65% だけ打つ、初めての部屋で 3 秒見回す、目指すのは見えた物と地図の霧が晴れた端だけ）。操作を覚える時間は入らない |
| `npm run sim:site -- gallows 42 archer 5` | 場所を一つだけ、レベル 5 で。`horde` か `horde:dogs` で大群の夜だけ |
| `npm run sim:tempo -- pyre 11` | 通しの間の戦いの手応え。区画が属する土地ごとに一撃の大きさ（中央・99%・最大）、秒あたりの当たり、最初に傷を与えてから敵一体と主を倒す秒、ダメージの内訳を出す。大群は別に集計し、倒れた相手と防衛の勝ち負けも出す |
| `npm run sim:load -- 100` | 敵 100 体と戦う時の一更新の時間。従来と同じ亡国騎士の初期装備で、作戦は `lantern`。使えるのは剣と盾と共通技 |
| `npm run sim:load -- 100 volley` | レベル20の密猟者がバウンド、分裂、マルチショットのロングボウと骸の冠で戦う。弾・反射・召喚を数え、重なった負荷も測る。どちらも倒れた敵を補充し、主人公と灯の体力を戻す。時間は操作を決めた後の一更新の実測値で、描画を含まない |

組み立ては `tools/lib/bot.ts` の `PLANS` にある。

## 画面

| コマンド | 中身 |
|---|---|
| `npm run shots -- gallows@boss,home 140` | 場所（`@` の後に印・触れる物の id・`boss`）と時刻を決めて撮り、`tools/out/shots/` に置く。人に見せる時は `--scale 2` |
| `npm run sheets -- effects` | 同じ条件のコマを一枚に並べて `tools/out/sheets/` に置く。技の動き `effects`・装備の特別な効果 `virtues`・振り `swings`・出自と武器 `heroes`・武器 `weapons`・主 `bosses`・主一体の型 `boss --only headsman`・予兆 `tells`・主の間 `arena`・小物 `props`・アイコン `icons`。`--dark` で夜、`--noglow` で光を切り、`--nolabel` で名前を隠す。`tells` は `--zoom 1` で引いて撮れる |
| `npm run bench:draw` | ブラウザで、敵 0 体と 100 体の時の描画の時間を測る。ソフトウェア描画で 15 秒間に十分なコマが得られない場合は `npm run bench:draw -- --frames 80 --width 800 --height 450` で時刻と立ち位置を固定して同数描く。異なる条件の値は比較しない |

開発サーバーでは、題の画面を飛ばす `?zone=gallows&origin=hunter&seed=42` と、いまのゲームを読む `window.lychgate` が使える。

## トレーラー（`trailer`）

Steam に置くトレーラーを、本物のゲームから撮って `tools/out/trailer/lychgate-trailer.mp4`（1920x1080・60fps・H.264・AAC）にまとめる。`ffmpeg` が要る。

| コマンド | 中身 |
|---|---|
| `npm run trailer` | 全部のカットを撮り、音を混ぜて一本にする。GPU のない 4 コアの機械で約 20 分、作業用に約 7 GB |
| `npm run trailer -- --only boss,build` | 挙げたカットだけを撮り直し、残りは前に撮った物を使って一本にする |
| `npm run trailer -- --edit` | 撮らずに並べ直す。順番・長さ・音楽だけを変えた時に使う |
| `npm run trailer -- --look boss --step 15` | 下見。挙げたカットを 15 コマおきに描き、`tools/out/trailer/look/` に一枚で並べる。`--at 0.5,2` でその秒の画像、`--secs` で長さ、`--log` で起きたことの時刻 |

- 並び・長さ・音楽は `tools/trailer/edit.mjs`、場面の仕込みと操作は `tools/trailer/scenes.ts` にある。カットを差し替える時は、場面を足して `edit.mjs` の一行を書き換える。
- 場面の状態は自由に仕込んでよいが、動き出した後はキーとマウスしか渡さない。本編で起こらない動きや威力を映さないためである。
- 時計・乱数・音は撮影の物に差し替わり、同じ種なら同じ動きになる。ゲームの数値や敵の動きを変えると殺陣が変わるので、`--look` で見てから撮る。

## モデルから作る表（`gen:footprints`）

`src/game/footprint-data.ts` は、モデルを上から見た形をモデルから作った表である。建物や地形のモデルを変えたら `npm test -- footprint` で照合し、意図した差なら `npm run gen:footprints` で作り直す。

## クラウドの作業場所を整える（`cloud-setup.sh`）

クラウドの環境のセットアップスクリプトから、`bash ashen-vigil/tools/cloud-setup.sh` の一行で呼ぶ。Node・npm・cf の版と依存関係を揃える。
