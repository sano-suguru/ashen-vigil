# Lychgate（リッチゲート）

アンデッドに滅ぼされた世界に生まれた一人として、自律して生きている集落の中で一生を生きるブラウザゲーム。生まれは選べず、死ねば一生を振り返り、同じ世界の別の誰かとして続ける。聖堂で誓いを立てた騎士も、生き方の一つ。

## 手元で動かす

```bash
npm install
npm run dev
```

ブラウザで表示された URL を開く。PC（キーボードとマウス）向け。

## どこを読むか

- 仕様：[docs/DESIGN.md](docs/DESIGN.md)
- 確かめ（テスト）と開発用の道具：[tools/README.md](tools/README.md)
- 作業の決まりと仕組みの大きな形：[CLAUDE.md](CLAUDE.md)
- `main` に入るとステージング（Cloudflare Workers の `lychgate-staging`）に公開される：[.github/workflows/deploy-staging.yml](.github/workflows/deploy-staging.yml)
