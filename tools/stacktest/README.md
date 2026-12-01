# 人物を積み重ねで描く試し（tools/stacktest）

ゲーム本体には入っていない、見た目の試し。人物とアンデッドを、建物と同じスプライトスタッキング（ボクセルを層ごとに回して重ねる）で描くとどうなるかを、今のドット絵と並べて見比べる。設計書 §12 は「騎士・住民・アンデッド：4 方向の 2D ドット絵」なので、ゲームに入れるかは全員を作り終えてから決める（ユーザーと決めた進め方）。

## 進め方（ユーザーと決めたこと）

- 一体ずつ本気で作り込む。一体できたらページを作って見せ、ユーザーが確かめてから次へ進む。
- 順番は、よく見る物から：骸骨兵 → 騎士 → 住民（大人の男・女・子ども・老人。務めごとに一体ずつ、髪・肌・服は決まった物で。色の違いは最後にまとめて）→ ほかのアンデッド → 動物。
- 姿はすべて作る（今のドット絵にある姿と同じだけ）。
- 色は今のドット絵（`src/art/pixels.ts`・`src/art/knight.ts`）と同じ色・同じ 4 段（明・中・陰・深い陰）を使う。
- **住民の目は描かない。**顔は肌の色と帽子の影だけで見せる。アンデッドの光る目と騎士の兜の切れ込みは、その者の印なので残す。

## できた物

| 一体 | ファイル | ページ（claude.ai の Artifact） |
|---|---|---|
| 屍者（最初の試し。焼き方は古いまま） | `zombie2.ts`・`zpage.ts`・`zombie.html` | https://claude.ai/artifact/UFz2e3NnCMfoiF4E7ZiV2r |
| 骸骨兵 | `skeleton.ts` | https://claude.ai/artifact/McZ9GSjTSvkFk4N4QqMPmA |
| 騎士（盾・松明） | `knight3d.ts` | https://claude.ai/artifact/Cqkb3qi9XGYzp8S3hERShU |
| 住民 1：大人の男の農夫 | `resident3d.ts` | https://claude.ai/artifact/Ec68MVnPvb21CSrpa8tGcw |
| 住民 2：大人の女の薬師 | `resident3d.ts` | https://claude.ai/artifact/FQhChd91GGzdxievn7hHmv |
| 住民 3：男の子（子ども・務めなし） | `resident3d.ts` | https://claude.ai/artifact/8jFK4Bz4DsZiUAAcUYG74p |

次は住民 4（老人）の予定。ユーザーが男の子を確かめてから。`resident3d.ts` の体の組み立て（脚・上着・帯・腕・首・頭・髪。女はスカートと細い体、子どもは `kid` の枝で短い体と `boyHead`）に、務めごとの帽子・道具・前掛けを足していく形にしてある。務めごとの姿は `rigOf` から務めの関数（`rigFarmer`・`rigHerb`・`rigChild`）へ分ける。

## ファイル

- `kit.ts`：共通の道具。立体（`Model`：ワールドの単位で box・ell・cap・disk・fill で組む。1 単位＝r ボクセル）、寝かせる（`laid`）、焼き込み（`bake`）、画面の上に描く軌跡（`bakeTrail`）と炎（`flameSprite`）。
- `skeleton.ts`・`knight3d.ts`・`resident3d.ts`：一体ずつの立体と姿（`rigOf` で姿ごとの手足の位置を決め、`build` で組む）。
- `mpage.ts`・`model.html`：一体ずつ見比べる画面。`ENTRIES` に一体ずつ登録する。
  - `model.html?kind=farmer`：回して見る（姿を選べる）
  - `?view=sheet`：すべての姿（今のドット絵 4 方向と、積み重ね 8 方向）
  - `?view=scene`：ゲームの大きさ（拡大 2.6×2）で並べた場面
  - `?view=spin`：連番用（歩いて回り、ときどき振る）
  - `?view=big&pose=idle&f=0`：一つの姿を大きく（作り込みの確かめ用）
- `ref.html`：今のドット絵の見本を、すべての姿 × 4 方向で大きく並べる（`?kind=skeleton`・`?kind=knight`・`?kind=res&job=farmer&sex=m&age=adult` など）。作り込む前にまずこれで見本を見る。
- `capture.cjs`：`node tools/stacktest/capture.cjs model:farmer sheet scene` で `out/farmer-sheet.png` などを撮る。体の組み立てを変えたら、前に作った住民の sheet を変える前と撮り比べ、一画素も変わっていないことを確かめる（`git stash` で前の物を撮れる）。
- `gif.cjs`：`node tools/stacktest/gif.cjs model:farmer spin` で連番を `out/farmer-spin/` に撮る（GIF は Python の PIL でまとめる）。
- `shot.cjs`：一つの画面を撮る（`?view=big` の確かめ用）。
- `mkpage.py`・`notes/`：一体ぶんのページを 1 枚の HTML にする。`python3 tools/stacktest/mkpage.py farmer 農夫 tools/stacktest/notes/farmer-notes.html` → `out/farmer-stack.html`。注記は `notes/<kind>-notes.html`（`<!--more-->` の前が冒頭、後ろが表の下。`{img:ファイル名}` で out/ の画像を埋め込む）。
- どれも先に `npm run dev`（ポート 5173）を起動しておく。`out/` は .gitignore。
- そのほか：`people.ts`・`page.ts`（最初のざっとした試し）、`facing.ts`・`headings.*`（向きのちらつきを数えた道具）。

## 作り込みで分かったこと（次の一体でも守る）

- **焼き方**：縦が半分につぶれるので、1 画素の行に奥行きのボクセルが 2 列入る。2 点で拾って手前を取る（1 点だと薄い物が角度で消える）。`kit.ts` の `bake` に入っている。
- **手足・刃・柄は 2 ボクセルの太さ**（半径 0.85〜1.0）。1 ボクセルだと回した時に点線になる。細さは縁取りと色の段で出す。
- **薄い板（盾・つば）は 1 ボクセルより厚く**（1.2〜1.8）。斜めや垂れた板は、層の間に穴が空いて透ける。
- **部位を分ける**（`Part`）。内側の線は別の部位の境目に引くので、腕・脚・道具を別の部位にすると読みやすい。
- **動きの跡と炎は立体にしない**。振りの軌跡（`bakeTrail`）と松明の炎（`flameSprite`）は画面の上に描く。立体の薄い板だと、多くの向きから線にしか見えない。振りは斜めや水平にすると、どの向きからも形が見える。
- **見下ろしの角度に合わせて、ドット絵の誇張を立体で置き直す**：盾は少し前へ向けて大きめに、麦わら帽子は少し後ろへ傾けて顔をのぞかせる。ドット絵はほぼ目の高さから描いているが、積み重ねは建物と同じ見下ろし。
- **倒れ**は立ち姿を `laid` で仰向けに寝かせる。剣や鍬は体に沿わせてから寝かせる（斜めのままだと突き出す）。
- 怯みの赤みは `bake` の `tint`、軌跡の色は `ENTRIES` の `trailColor`。
- **刃の面は寝かせる**（鎌のような曲がった刃）。立てた刃は多くの向きから厚みの塊にしか見えない。見下ろしでは、寝た形はどの向きからも形が読める。下げて持つ時だけは、面を前と外の間へ向ける。
- **穴のある形（三日月の刃など）は `thin`（細い物の拾い方）にしない**。外れた画素まで拾うので、穴が埋まって塊になる。柄のような棒だけ `thin` にする。
- **首元のくぼみは暗い陰になる**。頭が胴にじかに乗ると、あごの下が髭のように見える。襟ぐりを開けて首の付け根の肌を見せる（ドット絵の首の陰と同じ肌の暗い一段に近くなる）。
- **頭の物と背の物の色が、背中から見て一本につながらないように**。三角巾の垂れと籠の薬草が続くと、背中に顔があるように見えた。垂れは短く、背の物の色は真ん中を避ける。
- **頭巾・三角巾は頭の半ばまで**。深くかぶせると、見下ろしでは頭がまるごと布の塊になる。下に髪をのぞかせる。
- **スカートの裾は、前へ出た脚に合わせて前後へ伸ばす**（脚が布を突き抜けないように）。
- **背負った物は、倒れでは下ろす**。背負ったまま寝かせると、その上に体が乗り上げる。
- **細い体（子ども）も手足は 2 ボクセルの太さを保つ**。細さは左右の脚の間を詰めることと胴を細くすることで出す。深くしゃがむ姿は、腿とすねの長さを保って膝の位置を求める（決まった量で膝を出すと脚が縮んで見える）。
- **帽子のない頭は、髪を頭より一回り外へ盛る**。地肌と同じ大きさだと、見下ろしで頭が肌の玉に見える。前の生え際はドット絵より高く（見下ろしでは頭の上が広く見え、前髪が顔を隠す）。
- **前へ倒れる姿の手は、ドット絵より前へ出す**。ドット絵の高さのままだと、倒した頭と胴に手が埋もれる。
- 腰や手の小物どうし（薬草の束と下げた鎌など）は、ドット絵で重なっていても、立体では少しずらす。くっつくと一つの塊になる。

## 確かめ方

1. `ref.html` で今のドット絵の見本を見る。色は `pixels.ts`（`lookGarb`・`residentPose`・`drawHuman` など）を読む。
2. 立体を組み、`?view=big` で一つの姿を大きく見ながら直す。
3. `capture.cjs` で sheet と scene を撮って、すべての姿を見る。
4. `gif.cjs` と `mkpage.py` でページを作り、Artifact として公開してユーザーに見せる。
5. 型の確かめ：`npx tsc --ignoreConfig --noEmit --strict --target es2022 --module esnext --moduleResolution bundler --lib es2022,dom --skipLibCheck tools/stacktest/mpage.ts`（tools はリポジトリの tsconfig に含まれていない）。

## 移行したら消す物（ユーザーと決めたこと）

全員を作り終え、ゲームに入れると決めて入れ終えたら、要らなくなった物はコードも文章も消す。設計書を書き換える時と、ドット絵の絵を消す時は、その都度ユーザーに確かめてから。

- 消す：このフォルダの見比べの道具（`ref.html`・`mpage.ts`・`model.html`・`capture.cjs`・`gif.cjs`・`shot.cjs`・`mkpage.py`・`notes/`・この README）、最初の試しと古い屍者（`people.*`・`page.ts`・`zombie2.ts`・`zpage.ts`・`zombie.html`）、向きを数えた道具（`facing.ts`・`headings.*`）。今のドット絵の人物の絵（`src/art/pixels.ts` の住民・アンデッド・動物、`src/art/knight.ts`）。ドット絵の人物を前提にした文章（設計書 §12 の「4 方向の 2D ドット絵」など、`tools/README.md` の該当箇所）。
- 残してゲームへ移す：`kit.ts` と一体ずつの立体（`src/art` や `src/render` へ）。描く向きを落ち着かせる `src/render/facing.ts` は 16 方向でも使う。
