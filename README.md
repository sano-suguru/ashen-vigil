# 灰の箱庭（仮）

アンデッドに滅ぼされた世界に生まれた一人として、自律して生きている集落の中で一生を生きるブラウザゲーム。生まれは選べず、死ねば一生を振り返り、同じ世界の別の誰かとして続ける。聖堂に縛られた不死の騎士も、生き方の一つ。
仕様は [docs/DESIGN.md](docs/DESIGN.md)。

## 遊ぶ

```bash
npm install
npm run dev
```

ブラウザで表示された URL を開く。PC（キーボードとマウス）向け。

## 確かめる

```bash
npm test
```

```bash
npm run test:all
```

- `npm test`：規則の確かめと通しの流れ（約 30 秒）。作業の途中に何度でも。
- `npm run test:all`：型の確かめと、多くの種での約束・長く流す確かめ・重さの上限まですべて（約 80 秒）。変更を終えた時に。
- 詳しくは [tools/README.md](tools/README.md)。

## 公開

`main` に push すると GitHub Actions がビルドして GitHub Pages に公開する。
初回のみ、リポジトリの Settings → Pages → Build and deployment の Source を「GitHub Actions」にする。

## 構成

| 場所 | 中身 |
|---|---|
| `src/game/` | 状態とシミュレーション（騎士・住民・集落・アンデッド・動物・時間・遠征と鍛冶場と浄化・NPC の騎士・旅・遠くの集落を数字で進める仕組み・弔いと蘇りと感染と再び穢れること（`funeral.ts`）・人物の記録と遊んでいる間に起きたことから作る言葉（`records.ts`）。第6段階の一生：主人公への乗り移り（`hero.ts`）・生まれのくじ（`birth.ts`）・時が流れる（`flow.ts`）・振り返りと続ける人（`review.ts`）・技（`skills.ts`）・主人公の仕事（`work.ts`）・足した職業（`jobs.ts`）・節目の問い（`milestones.ts`）・分かれ道と小さな出来事（`events.ts`）） |
| `src/world/` | 世界の手続き生成（世界の性格・高さと湿り気と土地の種類・始まる前の歴史・特別な場所・名前の材料）、歩行格子、経路探索 |
| `src/render/` | 場面の Canvas 2D 描画、スプライトスタッキング、地面、灯り、WebGL の仕上げ（`post.ts`） |
| `src/art/` | ボクセルモデル（建物・木など）と 2D ドット絵（人物・アンデッド・動物）。すべてコードで生成 |
| `src/audio/` | WebAudio で合成する効果音と環境音（音声ファイルなし） |
| `src/ui/` | 画面の文字・枠・手帳・メニュー（DOM） |
| `tests/` | 確かめ（Vitest のテスト）。仕組みごとの規則の確かめ（`rules/`）・通しの流れ（`flows/`）・多くの種での約束（`seeds/`）・長く流す確かめと重さの上限（`long/`）。共通の下ごしらえは `helpers/game.ts`。使い方は [tools/README.md](tools/README.md) |
| `tools/` | 開発用の道具（画面なしのシミュレーション、世界を何日も流す道具、重さの測定、スクショ撮影、画面の効果の比較、いくつもの世界を並べる試し）。使い方は [tools/README.md](tools/README.md) |
| `scripts/` | フォントを使う文字だけに絞る処理 |
| `reference/` | 参考にした元ゲームのビルド成果物（読むだけ・編集しない） |
