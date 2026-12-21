# Lychgate（リッチゲート）

アンデッドに滅ぼされた世界で、自律して生きる集落の一人として一生を過ごすブラウザゲームである。始める時は世界にいる人の候補から一人を選んで生まれ、死ねば一生を振り返り、同じ世界の別の誰か（子・縁者・他人）として続ける。聖堂で誓いを立てた騎士になるのも、生き方の一つである。

PC のブラウザ（キーボードとマウス）向けで、WebGL2 が必要。

## 手元で動かす

Node.js 26（[.nvmrc](.nvmrc)）を使う。

```bash
npm ci
npm run dev
```

ブラウザで表示された URL を開く。

よく使うコマンド：

| コマンド | 内容 |
| --- | --- |
| `npm test` | 速いテスト。`npm test -- funeral` のように絞れる |
| `npm run test:all` | 型チェックと全テスト。push や PR の前に一度だけ |
| `npm run typecheck` | 本体と Worker の型チェック |
| `npm run build` | 型チェックと本体のビルド |

シミュレーションやスクリーンショットのツールは [tools/README.md](tools/README.md) にある。

## どこを読むか

- 仕様：[docs/DESIGN.md](docs/DESIGN.md)
- テストと開発用のツール：[tools/README.md](tools/README.md)
- 作業の決まりとアーキテクチャ：[AGENTS.md](AGENTS.md)

## 公開

PR では [check.yml](.github/workflows/check.yml) が型チェック・ビルド・テストを走らせる。`main` に入ると [deploy-staging.yml](.github/workflows/deploy-staging.yml) が Cloudflare Workers のステージング（`lychgate-staging`）に公開する。招待リンクを開いた人だけが入れる（[worker/index.ts](worker/index.ts)）。

## Claude Code と Codex で開発する

作業の決まりは [AGENTS.md](AGENTS.md) で編集する。Codex では直接、Claude Code では [CLAUDE.md](CLAUDE.md) から読み込まれる。

| 作業 | Claude Code | Codex |
| --- | --- | --- |
| 質問を重ねて仕様を決める | `/grilling` | `$grilling` |
| レビューと修正を繰り返す | `/review-loop` | `$review-loop` |

スキルの本体は [.claude/skills/](.claude/skills/) にあり、`.agents/skills/` からシンボリックリンクを張っている。リンクが使えない環境では、該当する `SKILL.md` を指定して依頼する。

`gh api` で PR をマージする時は、件名・本文の指定漏れと `Co-authored-by` の混入が[共通のフック](.claude/hooks/merge-message.mjs)でチェックされる。Claude Code では [.claude/settings.json](.claude/settings.json) で有効になっている。Codex CLI ではプロジェクトを信頼し、`/hooks` で [.codex/hooks.json](.codex/hooks.json) の内容を確認して承認すると有効になる。
