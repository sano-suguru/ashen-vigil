# 灰の箱庭（仮）

アンデッドに滅ぼされた世界で、聖堂に縛られた不死の騎士の一人として、自律して生きている集落の間を歩いて関わるブラウザゲーム。
仕様は [docs/DESIGN.md](docs/DESIGN.md)。

## 遊ぶ

```bash
npm install
npm run dev
```

ブラウザで表示された URL を開く。PC（キーボードとマウス）向け。

## 公開

`main` に push すると GitHub Actions がビルドして GitHub Pages に公開する。
初回のみ、リポジトリの Settings → Pages → Build and deployment の Source を「GitHub Actions」にする。

## 構成

| 場所 | 中身 |
|---|---|
| `src/game/` | 状態とシミュレーション（騎士・住民・集落・アンデッド・動物・時間・遠征と鍛冶場と浄化・NPC の騎士・旅・遠くの集落を数字で進める仕組み） |
| `src/world/` | 地形の手続き生成、歩行格子、経路探索 |
| `src/render/` | 場面の Canvas 2D 描画、スプライトスタッキング、地面、灯り、WebGL の仕上げ（`post.ts`） |
| `src/art/` | ボクセルモデル（建物・木など）と 2D ドット絵（人物・アンデッド・動物）。すべてコードで生成 |
| `src/audio/` | WebAudio で合成する効果音と環境音（音声ファイルなし） |
| `src/ui/` | 画面の文字・枠・手帳・メニュー（DOM） |
| `tools/` | 確かめるための道具（画面なしのシミュレーション、世界を何日も流す道具、第2・第3段階の通し確認、重さの測定、スクショ撮影、画面の効果の比較）。使い方は [tools/README.md](tools/README.md) |
| `scripts/` | フォントを使う文字だけに絞る処理 |
| `reference/` | 参考にした元ゲームのビルド成果物（読むだけ・編集しない） |
