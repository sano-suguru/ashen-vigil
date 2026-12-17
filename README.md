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
- 作業の決まりと仕組みの大きな形：[AGENTS.md](AGENTS.md)
- `main` に入るとステージング（Cloudflare Workers の `lychgate-staging`）に公開される。招待リンクを開いた人だけが入れる：[worker/index.ts](worker/index.ts)

## Claude Code と Codex で開発する

作業の決まりは [AGENTS.md](AGENTS.md) で編集する。Codex では直接、Claude Code では [CLAUDE.md](CLAUDE.md) から読み込まれる。

| 作業 | Claude Code | Codex |
| --- | --- | --- |
| 質問を重ねて仕様を決める | `/grilling` | `$grilling` |
| レビューと修正を繰り返す | `/review-loop` | `$review-loop` |

`.agents/skills/` から [既存のスキル](.claude/skills/) にシンボリックリンクを張っている。リンクが使えない環境では、該当する `SKILL.md` を指定して依頼する。

`gh api` で PR をマージする時は、件名・本文の指定漏れと `Co-authored-by` の混入が[共通のフック](.claude/hooks/merge-message.mjs)でチェックされる。Codex CLI ではプロジェクトを信頼し、`/hooks` で [.codex/hooks.json](.codex/hooks.json) の内容を確認して承認すると有効になる。
