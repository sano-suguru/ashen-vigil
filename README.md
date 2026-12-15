# Lychgate（リッチゲート）

アンデッドに滅ぼされた世界に生まれた一人として、自律して生きている集落の中で一生を生きるブラウザゲームである。生まれは選べず、死ねば一生を振り返り、同じ世界の別の誰かとして続ける。聖堂で誓いを立てた騎士になるのも、生き方の一つである。

## 手元で動かす

```bash
npm install
npm run dev
```

ブラウザで表示された URL を開く。PC（キーボードとマウス）向けに作っている。

## どこを読むか

- 仕様：[docs/DESIGN.md](docs/DESIGN.md)
- テストと開発用の道具：[tools/README.md](tools/README.md)
- 作業の決まりと仕組みの大きな形：[CLAUDE.md](CLAUDE.md)
- `main` に入るとステージング（Cloudflare Workers の `lychgate-staging`）に公開される。招待リンクを開いた人だけが入れる：[worker/index.ts](worker/index.ts)
