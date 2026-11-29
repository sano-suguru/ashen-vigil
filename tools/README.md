# 開発用の道具

ゲーム本体には含まれない、確かめるための道具。

## 画面なしで何日分も流す（`npm run sim`）

```bash
npm run sim -- 12345 8
```

- 引数は `種` `日数` `fight|idle`（省略時は `12345` `6` `fight`）。
  - `fight`：騎士が「村に近い敵へ向かって斬るだけ」の単純な自動操作で戦う（回復・防御・回避はしない）。
  - `idle`：騎士は何もしない（村だけで夜を越せるかを見る）。
- 日ごとに、住民の数・蓄え・建物・住民の様子を出し、最後に村の年代記を出す。
- 住民の動き・建設・夜の襲撃・釣り合いを、描画なしで素早く確かめるのに使う。
- 中身：`tools/sim/entry.ts` を esbuild で束ね、ブラウザの代わりの最小限の土台（`document` と `localStorage`）を用意して node で走らせる（`tools/sim/run.mjs`）。

## スクリーンショットを撮る（`npm run shots:dev` / `npm run shots:game`）

先に `npm run dev` で開発サーバーを起動しておく。Playwright が要る（`require('playwright')` で読み込める環境）。

```bash
npm run shots:dev
```

```bash
npm run shots:game
```

- `shots:dev`：開発中の様子が分かる画像を `tools/screens/out/dev/` に撮る。
  - スプライトスタッキングの仕組み・ボクセルモデル一覧・傷みの段階・キャラクターのドット絵・手続き生成した地図・アンデッドの経路（流れ場）。
  - 描いているのは `tools/screens/devshots.html`（`/tools/screens/devshots.html?view=stack` などで直接開ける）。
- `shots:game`：人に見せるためのゲーム画面を `tools/screens/out/game/` に撮る（第2段階の廃村・祭壇の主・鍛冶場・浄化した場所を含む）。
  - タイトル・昼の村・対話・住民手帳・夜の襲撃・夜の村。
  - 見栄えのため、資材を足して数日分早送りし、夜の襲撃はアンデッドと騎士の位置を並べて撮る（実際のプレイ画面そのままではない）。
- 開発サーバーが別の場所なら `BASE_URL=http://localhost:5174 npm run shots:dev` のように指定する。

## 開発時だけ使える `window.__av`

`npm run dev` のときだけ、ブラウザから `window.__av.game`・`window.__av.renderer`・`window.__av.ui` でゲームの状態を触れる（公開版には含まれない）。スクショの道具もこれを使っている。

## 画面の効果を比べる（`npm run shots:atmos`）

先に `npm run dev` で開発サーバーを起動しておく。Playwright と Pillow（`python3 -c "import PIL"`）が要る。

```bash
npm run shots:atmos
```

- 同じ場面（昼の村・夕暮れ・夜の村・夜の襲撃）を、設定の「画面の効果」の 3 段階で撮り、並べた画像 `tools/atmos/out/compare_*.png` を作る。
  - `切`：第1段階と同じ描き方（場面に闇を重ねるだけ）。WebGL が使えない環境でもこうなる。
  - `低`：仕上げのぼかしとにじみを粗い絵から作り、火の粉や灰を減らして軽くしたもの。
  - `高`：灯り・にじみ・被写界深度・霧・色調をすべてかけたもの。
- 重さの目安を `tools/atmos/out/perf.json` に出す。GPU のない環境ではソフトウェアで描くため、数字は段階どうしの比較にしか使えない。実際の fps は、ゲームの設定で「fps の表示」を出すか、URL に `?fps` を付けて確かめる。

## 第2段階の流れを通しで確かめる（`npm run check:stage2`）

```bash
npm run check:stage2 -- 12345
```

- 画面なしで、遠征から浄化までを一続きに試し、項目ごとに ○ / × を出す（× があれば終了コード 1）。
  - 昼の廃村の番人 → 瓦礫を漁る（運べる上限）→ 昼に倒れて鉄を落とす → 夕方に目覚める → 拾って持ち帰り、蓄えに納める
  - 鍛冶場を建てる → 鍛冶屋が決まる → 武具を頼んで打ち上がる → 二段目・三段目へ増築
  - 祭壇の主が現れる → 半分で配下を呼ぶ → 倒す → 祭壇を壊して浄化 → 番人が消え、湧く場所が減る
  - 住民が浄化した場所へ回収に行く・畑を作る → 保存と読み込み
- 騎士の操作は瞬間移動と単純な自動操作で代わりに行う。遊びやすさではなく、仕組みが繋がっているかを見る道具。
- 中身：`tools/sim/stage2.ts`（`npm run sim` と同じく esbuild で束ねて node で走らせる）。
