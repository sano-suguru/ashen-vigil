# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Lychgate（リッチゲート）

自律して生きる集落の中で一生を生きる、ブラウザゲーム。TypeScript + Vite。ゲームエンジンは使わず、場面は Canvas 2D、仕上げだけ WebGL を手で書く。Node は 26 以上（`.nvmrc`）。

## 決め方

- ゲーム仕様の正は `docs/DESIGN.md`。そこに書かれていないことを決める必要が出たら、推測で埋めずにユーザーに確認する（未決の一覧は §13）。
- 段階ごとにユーザーが遊んで確かめてから次の段階へ進む（段階は §11）。
- UI・文章はすべて日本語。
- 設計書には、決めたことと、その理由を書く。コードを見れば分かることや、調整で変わる細かい値（秒・歩数・色・数など）は書かない。短く書き、同じことを言い換えて重ねない。
- 世界に物を置く・数や種類や場所をくじで決める時は（見た目の小物や描画の作業でも）、設計書 §15（意味のあるランダム）に従う。完全なランダムや一様な散らし方にしない。
- `reference/hakoniwa-original/` は友人のゲームのビルド成果物。読むだけで編集しない。コードはコピーせず、方式を移植して書き直す。DESIGN.md §2 の「使わないもの」は一切流用しない。

## コマンド

```bash
npm run dev            # 開発サーバー。?seed=N で種、?birth=farmer で生まれを選べる。?prof で描画の内訳。window.__av で状態に触れる
npm test               # 規則の確かめ（tests/rules）と通しの流れ（tests/flows）。作業の途中に何度でも
npm test -- funeral    # ファイル名で絞る
npm test -- -t 感染     # テストの名前で絞る
npm run test:all       # 型チェック＋多くの種（tests/seeds）・長く流す確かめと重さの上限（tests/long）まですべて
```

- `npm run test:all` は、ひとまとまりの変更を終えて push や PR をする前に一度だけ回す（文書だけの変更では要らない）。リンターはない。
- `sim:*`・`bench:world` は数字を並べて見る道具で、通る・通らないはない。釣り合いを見たい時だけ回す。`shots:*` は先に `npm run dev` が要る。道具とテストの詳しい使い方は `tools/README.md`。

## テストを書く時

- 規則を変えたら、その仕組みのテスト（`tests/rules/<仕組み>.test.ts`）を一緒に直す。
- 新しい確かめは、必要な状態を自分で作ってから試し、世界の成り行きを待たない。下ごしらえは `tests/helpers/game.ts` にある物を使う。
- 確かめはファイルをまたいでモジュールを共有する（`vitest.config.ts` の `isolate: false`。世界の作り置きを使い回すため）。ゲームの状態をモジュールに置くと、前のファイルのゲームの値が次のファイルに漏れるので、`Game` に置く。世界ごとに違う値（暦の `g.cal` など）も `Game` に置く。モジュールの値を書き換える確かめは、終わりに戻す。
- 重い繰り返しの中で、ほかのファイルから読み込んだ値や関数を直接使わない。Vitest は読み込んだ値を使うたびに問い合わせる形に書き換えるので、ゲームより何倍も遅くなり、重さの確かめが狂う。ファイルの頭で手元の値に写しておく（`src/world/world.ts` の `WORLD_W as WORLD_W_` のような形）。world.ts から読み込む値は、確かめでは `vi.mock` の Proxy を通るので特に重い。

## 仕組みの大きな形

- `src/game/`（状態とシミュレーション）と `src/world/`（世界の生成・歩行格子・経路）は画面なしで動く。ブラウザにしかない物に触れるのは、保存と人物の記録の `localStorage` と、記録の書き出し（`document`）だけで、テストでは `tests/setup.ts` が、`tools/sim` では `tools/sim/run.mjs` が代わりを用意する。だから Vitest と `tools/sim` が node で走る。描画（`src/render/`）・UI（`src/ui/`）・音（`src/audio/`）はこの境目の外に置き、`Game` を読むだけにする。
- `worker/` はステージングの Cloudflare Worker（招待リンクの入口。第9段階で API と D1 もここ）。ゲームの `src/` からは読み込まない。
- 状態はすべて `Game`（`src/game/game.ts`）が持つ。仕組みはクラスではなく `Game` を受け取る関数の集まり（`Residents.update(game, dt)`・`Funeral.onDawn(game)` など）で、`Game.update` と `onDusk`・`onDawn` から決まった順に呼ばれる。新しい仕組みはそこにつなぐ。
- 詳しさの切り替え（`src/game/life.ts`）：主人公の近くの集落だけ住民を一人ずつ動かし（`residents.ts`）、遠くの集落は数字で進める。時が流れる間（`flow.ts`）はすべての集落を数字で進める。一人ずつの規則は遠くの集落では走らない。
- ゲームと世界の偶然は、すべて種から決まる `Rng`（`src/core/rng.ts`）で振る（`src/game`・`src/world` では `Math.random` を使わない。使うのは音・描画の揺れと粒・新しい世界の種を選ぶ所だけ）。同じ種なら同じ世界・同じ `sim` の出力になる。世界の生成は §15・§17 の「原因から結果」の順（`src/world/world.ts` の頭に書いてある）。
- 保存は `Game.save()`。保存の形を変えたら `game.ts` の `SAVE_VERSION` を一つ上げる。版が違う保存は読み込み時に捨てる。開発中は古い保存との互換を持たず、古い保存を読むための補いのコードは書かない（設計書 §29）。

## 見た目を変えた時

画面に出るものを変えたら、`shots:*` で前後を撮ってユーザーに見せる。

## レビュー

変更をレビューして直すのを繰り返す時は `/review-loop`（`.claude/skills/review-loop/`）に従う。繰り返しを止めるのは、今回の変更が生んだ本物のバグ（テストで再現できるか、テストで捉えにくいものは読んで確かめた指摘）が出なくなった時。もとからある問題と nit は繰り返しの後でまとめて直す。回数の上限は人に判断を返す合図にする。

## コミットと PR

コミットと PR に Claude の署名を付けない。PR は `.github/pull_request_template.md` の見出し（目的・変更・検証・懸念）に沿って書く。確かめていないことを、確かめたかのように書かない。`main` に入ると Cloudflare Workers のステージング（`lychgate-staging`。招待リンクを開いた人だけが入れる。`worker/index.ts`）に公開される。
