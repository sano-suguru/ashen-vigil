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
| 骸骨兵 | `src/art/stack/skeleton.ts` | https://claude.ai/artifact/McZ9GSjTSvkFk4N4QqMPmA |
| 騎士（盾・松明） | `src/art/stack/knight.ts` | https://claude.ai/artifact/Cqkb3qi9XGYzp8S3hERShU |
| 住民 1：大人の男の農夫 | `src/art/stack/resident.ts` | https://claude.ai/artifact/Ec68MVnPvb21CSrpa8tGcw |
| 住民 2：大人の女の薬師 | `src/art/stack/resident.ts` | https://claude.ai/artifact/FQhChd91GGzdxievn7hHmv |
| 住民 3：男の子（子ども・務めなし） | `src/art/stack/resident.ts` | https://claude.ai/artifact/8jFK4Bz4DsZiUAAcUYG74p |
| 住民 4：大人の女の採集人 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/9xAJu8BNXURzHqPrQRytHD |
| 住民 5：大人の男の狩人 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/SrHPn1YCrYVkJkq3AQiBxE |
| 住民 6：大人の女の大工 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/4vZX7wY2UMNwM9za9UQDmU |
| 住民 7：大人の男の鍛冶屋 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/Vbt7Y2eAfH8Pdip6VFHF1K |
| 住民 8：大人の男の司祭 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/BCdZJ5LzGNttQbopHSYtJb |
| 住民 9：大人の女の見張り | `src/art/stack/resgear.ts` | https://claude.ai/artifact/TSktaoxsJWrW3LKkvjpezM |
| 住民 10：大人の男の墓守 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/WB25ggyGHAH6HNAXnKXX8v |
| 住民 11：大人の女の行商人 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/1CatuvrCu1t2cyqdzJFiSq |
| 住民 12：大人の男の鐘つき | `src/art/stack/resgear.ts` | https://claude.ai/artifact/CxBwj6MA4xYiw5baKW3trj |
| 住民 13：大人の女の祓い手 | `src/art/stack/resgear.ts` | https://claude.ai/artifact/B7tPWcB5AixR9V94YZuv9k |
| 住民 14：老人の男（髭・杖） | `src/art/stack/resgear.ts` | https://claude.ai/artifact/9rbapr9gebXfA7voYUYFie |
| 住民 15：老人の女（肩掛け・杖） | `src/art/stack/resgear.ts` | https://claude.ai/artifact/P74p3AHGneAjA3BSwSU529 |
| 住民 16：女の子（子ども・務めなし） | `src/art/stack/resgear.ts` | https://claude.ai/artifact/We397CRJeZLw3STEUUasFD |
| 派生 1：主人公（採集人・丸盾／松明） | `src/art/stack/hero.ts` | https://claude.ai/artifact/G5AJ9EZPoj2yi5H2AgbrYK |
| 派生 2：住民の亡骸（感染した亡骸を含む） | `src/art/stack/resident.ts の corpse` | https://claude.ai/artifact/PPZ5BhGNCTWdqFMfCsQGuQ |
| 派生 3：起き上がった屍者（農夫） | `src/art/stack/resgear.ts の rigRisen` | https://claude.ai/artifact/FX4mxJi1vg9rTQdheRZZxA |
| 派生 4：騎士の亡骸 | `src/art/stack/knight.ts の knightCorpse` | https://claude.ai/artifact/QSv6qt77yryKvarTHmnsXz |
| 派生 5：病の色（採集人） | `src/art/stack/resmats.ts の sick` | https://claude.ai/artifact/Fcgk7Eg9ifxBS65XdxuPRp |
| アンデッド 1：屍者（今の組み立てで作り直し） | `src/art/stack/resmats.ts の zombie` | https://claude.ai/artifact/R92xVM2BRV9njZiPv82mE1 |
| アンデッド 2：亡霊 | `src/art/stack/wraith.ts` | https://claude.ai/artifact/45d7QevJpf8iS2t7ecvGQc |
| アンデッド 3：祭壇の主 | `src/art/stack/lord.ts` | https://claude.ai/artifact/SM89jC44UJ8uFJ66s3oQL9 |
| アンデッド 4：死せる騎士 | `src/art/stack/knight.ts の deadKnight` | https://claude.ai/artifact/YTyBvNdh41Dow7TvsxNsQp |
| アンデッド 5：膨れ屍 | `src/art/stack/bloat.ts` | https://claude.ai/artifact/XoyhH3ykpsmL1M1ZoqciSj |
| アンデッド 6：旗持ち | `src/art/stack/skeleton.ts の bannerSkel` | https://claude.ai/artifact/T5RXMEgnSyy4zMwa6RhV64 |
| アンデッド 7：吊られ屍 | `src/art/stack/resgear.ts の noose` | https://claude.ai/artifact/K58xixduRVkzqhAMSEAC21 |
| アンデッド 8：屍馬 | `src/art/stack/horse.ts` | https://claude.ai/artifact/2kNtmWc4nQojXPhFyJmTqT |
| アンデッド 9：屍犬 | `src/art/stack/dog.ts` | https://claude.ai/artifact/UtyXSshNTU28mDQpeqjJTt |
| アンデッド 10：屍烏 | `src/art/stack/crow.ts` | https://claude.ai/artifact/CfHqZ5h33JDiV84h7gLdWu |
| アンデッド 11：荷車 | `src/art/stack/cart.ts` | https://claude.ai/artifact/W48c7fYu4BR6Vtz6xe6duX |
| アンデッド 12：呪われた鐘 | `src/art/stack/bell.ts` | https://claude.ai/artifact/YLhsBQtkFhJuowet9Ey9Na |
| アンデッド 13：背骨の長虫（頭・節） | `src/art/stack/worm.ts` | https://claude.ai/artifact/Kz4xPqVLtPeCEX61mTHrHM |
| アンデッド 14：穢れの樹（樹・根） | `src/art/stack/tree.ts` | https://claude.ai/artifact/9mcvhJwvmcwYCSv5xzu4Dk |
| アンデッド 15：墓虫 | `src/art/stack/beetle.ts` | https://claude.ai/artifact/EiUr4hnhiyb2uaMoQJeqw6 |
| アンデッド 16：中身のない鎧 | `src/art/stack/armor.ts` | https://claude.ai/artifact/9zeAoeT3eYfKMLkwbRbj2h |
| 動物 1：鹿 | `src/art/stack/animal.ts` | https://claude.ai/artifact/EYbhQMmvFC68JdCpHSswwV |
| 動物 2：兎 | `src/art/stack/animal.ts` | https://claude.ai/artifact/WkSABnkgXYDe24mQG8USw4 |
| 動物 3：猪 | `src/art/stack/animal.ts` | https://claude.ai/artifact/R9qe86hxEcsptfuGCuN1Ci |
| 色の違い（住民の髪 6・肌 4・服 6） | `colors.ts` | https://claude.ai/artifact/TpGQ4u1yjp1p5brHHdeMPZ |

ゴール（残りの人物すべて）を進めている途中。順番は：住民の務め（採集人・狩人・大工・鍛冶屋・司祭・見張り・墓守・行商人・鐘つき・祓い手）→ 老人の男・老人の女・女の子 → 住民から派生した絵（主人公・亡骸・起き上がった屍者・騎士の亡骸・病の色）→ アンデッド（屍者を作り直し、亡霊から鎧まで）→ 動物（鹿・兎・猪）→ 色の違いの見比べ。この表にない物を上から一体ずつ作る（この表が、どこまでできたかの正）。

住民の組み立て：`src/art/stack/resident.ts` の `build` が体（脚・胴・帯・腕・首・頭）を作り、採集人から先の務めは差し込み口（`torsoOf`・`beltOf`・`armMat`・`headOf`・`gearOf`・`rigJob`）を通して `src/art/stack/resgear.ts` で作る。色と素材の番号・務めの装いの選び方（`garbOf`）は `src/art/stack/resmats.ts`。一体ずつの見た目（男女・髪・肌・服）は `reslooks.ts` に登録すると、`model.html?kind=<名前>` で見られる。農夫・薬師・男の子は前の作りのまま `src/art/stack/resident.ts` の中にある（見た目を変えないため）。

## ファイル

- `src/art/stack/kit.ts`（ゲームへ移した）：共通の道具。立体（`Model`：ワールドの単位で box・ell・cap・disk・fill で組む。1 単位＝r ボクセル）、寝かせる（`laid`）、焼き込み（`bake`）、画面の上に描く軌跡（`bakeTrail`）と炎（`flameSprite`）。
- `src/art/stack/skeleton.ts`・`src/art/stack/knight.ts`（ゲームへ移した。騎士は武具の段（剣・鎧）の色と剣の長さも持つ）・`src/art/stack/resident.ts`：一体ずつの立体と姿（`rigOf` で姿ごとの手足の位置を決め、`build` で組む）。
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
- `colors.ts`・`colors.html`・`mkcolors.py`：住民の色の違い（髪 6・肌 4・服 6）を選んで見比べる画面。`colors.html?view=hair|skin|cloth` で色ごとの表を撮り（`shot.cjs` で `out/colors-<色>.png`）、`python3 tools/stacktest/mkcolors.py tools/stacktest/notes/colors-notes.html` で `out/colors-stack.html` にする。
- `src/art/stack/animal.ts`：野の動物（鹿・兎・猪）。`ref.html?kind=deer` などで見本。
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
- 怯みの赤みは `bake` の `tint`（3 つ目を true にするとドット絵と同じく縁取りを寄せない。亡骸で使う。騎士・主人公の怯みは前のまま縁取りも寄せる）、軌跡の色は `ENTRIES` の `trailColor`。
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
- **担いだ道具は、柄を縦から外へ倒して、頭の外へ出す**。真上へ立てると道具の頭が頭の真後ろに入り、正面から見えない。肩に担ぐ姿は肘を脇へ下ろして決める（`Rig` の `elbowR`）。
- **体と同じ色の道具は、体の形の外へ出す**。下げた弓（木と上着がほぼ同じ茶）は、手の外へ弓の背を出さないと見えない。ドット絵も弓は手より 2 画素外。
- **頭巾**（`src/art/stack/resgear.ts` の `hood`）：頭を一回り大きく包んで顔の窓を開け、窓の縁は暗い一段、窓の中の顔の上は影の肌。肩に短いケープ、背に垂れ。深い頭巾は窓を狭く、顔をまるごと影に。
- **下げた道具は、スカートや体の外へ傾ける**。体に沿わせると広がった裾に道具の頭が隠れる（大工の槌）。
- **布をかぶる頭は、後ろを高めに止めて髪をのぞかせる**。深くかぶせると頭がまるごと布の玉になる（三角巾と同じ）。
- **脚の前に垂れる布や革は、前へ出た脚の前の縁に合わせて前へ出す**（スカートの裾・鍛冶屋の膝までの前掛け。`src/art/stack/resgear.ts` の `longApron` の `legFront`）。
- **長い布の裾は、その高さの脚の前後の縁まで張る**（`legSpan`）。決まった量で伸ばすより、どの高さでも脚が突き抜けない（長衣）。
- **胸の印は、肩のケープの裾より下に置く**。ケープに横の腕が隠れて、聖印が一本の棒になった。
- **袖が服と同じ色の腕は、体の脇から少し前へ出す**。まっすぐ下げると腕が胴に溶けて、手だけが浮く。
- **細い棒は芯を足す**（`src/art/stack/resgear.ts` の `rod`）。半径 0.6 の棒をまっすぐ立てると、軸がボクセルの中心の間に入って丸ごと消える。太くすると板に見えるので、軸が通るボクセルを一列必ず足す。尖った先も、細い所を 0.72 より細くしない。
- **同じ色の物どうしは重ねない**。槍の穂先と鉄の兜が重なると穂先が溶けるので、穂先を兜より上へ出す。
- **黒い布は、上を向いた面が明るい段になり、ドット絵の黒より灰色に見える**（墓守の長衣）。黒さを保つなら色を一段暗くする必要がある（今は色をドット絵と同じにしている）。
- **暗い帽子は暗い一段で作る**。中の色で作ると、上を向いた面が明るい段になり、明るい灰に見える（行商人の帽子）。
- **立てて持つ道具と振る道具で長さを変える**（`Rig` の `reach`）。突く杖をそのまま振ると体の倍に伸びて見える。
- **ドット絵で大きく描いた小物は、立体でも大きく**（鐘・槌の頭・斧の頭）。体に比べた大きさをドット絵どおりにしないと、見下ろしで小さな点になる。
- **前の開いた外套は殻として作る**。中まで詰めると、開きの縁で中の上着を潰す。
- **光る両目は間を空ける**。二つの点が隣り合うと、一本の光る筋になって兜の切れ込みのように見える（亡霊）。
- **形が裂ける表しは、層を横へずらす**（亡霊のよろめき。`src/art/stack/wraith.ts` の `sliceShift`）。どの向きからも裂けて見える。
- **大きな物は見る画面の升目を広げる**（`ENTRIES` の `size`。祭壇の主は 1.45）。既定は 1 で、ほかの表は変わらない。
- **大物は頭を小さく、肩を大きく**（祭壇の主）。兜を肩当てより小さくすると大きさが伝わる。
- **一枚の布（旗）は向きによって細い帯になる**。見せたい面は、多くの向きから見える向き（斜め後ろ）へなびかせる。
- **穴や裂け目は口を本当に開ける**。面を暗く塗るだけだと、中に置いた物（樹の裂け目の頭蓋）がその暗い面に隠れる。
- **正面の扇で描かれた形は、前後にも足す**（樹の枝）。ドット絵の正面の形だけだと、立体の前後が空になる。
- **半ば透ける光（霊気）で体を包まない**。網目が体の上にかかって形が読めなくなる。部品の間や尾にだけ置く（中身のない鎧）。
- **焼けた鉄・火は光の当たり方によらない色**（`flat`）にすると、ゲームの大きさでも差し色として目に入る。
- **髪と木の柄は色が近い**。柄が髪の前を通る向きは見分けにくいので、柄は髪にかからない所を通す。
- 腰や手の小物どうし（薬草の束と下げた鎌など）は、ドット絵で重なっていても、立体では少しずらす。くっつくと一つの塊になる。
- **首の長い獣は首を短めに、胴は太めに**（鹿）。見下ろしでは前にある物ほど上に描かれるので、本物の長さの首は後ろから見ると伸びて見える。本物の細い胴は正面と後ろから棒になる。
- **角や枝は左右へ開かせる**。上へまっすぐ伸ばすと、正面からは短い点にしか見えない。
- **細い二本の物（兎の耳）は、縁取りの分だけ離す**。一画素の隙間では縁取りの黒で一本の柱になる。
- **色を替える所は、影・縁の色も選んだ色から作る**（髪の束の間・裾の縁・つばの影の顔）。決まった暗い色を使うと、色を替えた時に浮く。
- **横向きのドット絵しか太さの手がかりがない獣も、正面の絵の幅に合わせる**（猪・鹿）。横の形だけ合わせると、正面と後ろから柱になる。

## 確かめたいこと（設計書にもドット絵にもなく、試しの中で決めたこと）

ゴールの間はユーザーの確かめを待たずに進めるので、決めたことと理由をここに書き足す。

- **務めごとの男女と色**（`reslooks.ts`）：設計書は務めと男女を結びつけていない。男女がおおよそ半々になるよう、採集人・大工・見張り・行商人・祓い手を女、狩人・鍛冶屋・司祭・墓守・鐘つきを男にした（農夫は男・薬師は女で済み）。髪・肌・服は、並べた時に似た色が続かないよう一体ずつ選んだ。
- **スカートのない女の上着**（見張り・祓い手）：ドット絵の女の胴は男と同じ幅だが、立体では細い肩の方が女の人と分かるので、男の上着の 0.9 倍の幅にした。
- **主人公の見本の住民**：設計書は主人公をどの住民がなるかを決めていない（どの住民でもなれる）。見本は、手の道具が斧で振りがよく見える採集人（大人の女）にし、道具は務めの物（ドット絵の weapon 'tool'）にした。体と道具は住民の組み立てのままなので、ほかの住民でも同じ姿で作れる。
- **起き上がった屍者の見本**：どの住民も起き上がるので、見本は最初に作った農夫にした（見た目に `risen` を付けるだけで、どの住民でも作れる）。
- **病の色の見本**：どの住民も病になるので、肌が広く見えて違いが分かりやすい採集人（むき出しの腕）にした。
- **屍者の変わり種**（溺れた者・灰の者・凍えた者・茨の者。ドット絵の undeadSprite の variant）：ゴールの一覧にないので作っていない。屍者は見た目に `zombie` を付けた住民の体なので、変わり種も色と小物を足せば作れる。
- **見張りの槍の高さ**：穂先を兜より上へ出すため、ドット絵より柄を上へずらした（石突きは地面から浮く）。
- **大工の髷**：ドット絵では布の頭巾に隠れるが、後ろから女の人と分かるよう、頭巾の縁の下の襟足に小さく出した。
- **狩人の下げた弓の向き**：ドット絵は真横へ張り出すが、立体では弓の先が脚に刺さるので、外と少し前の間へ向けた。
- **採集人の左手**：ドット絵では振り下ろしの間も左手を下げたままだが、立体では体を前へ倒すと手が胴に埋もれるので、少し前へ出した。
- **動物の目**：住民は目を描かないが、動物（鹿・兎・猪）はドット絵に合わせて暗い一点の目を描いた（生きた獣なので光らせない）。倒れると、より暗い死んだ目（ドット絵の DEAD_EYE）。

## 確かめ方

1. `ref.html` で今のドット絵の見本を見る。色は `pixels.ts`（`lookGarb`・`residentPose`・`drawHuman` など）を読む。
2. 立体を組み、`?view=big` で一つの姿を大きく見ながら直す。
3. `capture.cjs` で sheet と scene を撮って、すべての姿を見る。
4. `gif.cjs` と `mkpage.py` でページを作り、Artifact として公開してユーザーに見せる。
5. 型の確かめ：`npx tsc --ignoreConfig --noEmit --strict --target es2022 --module esnext --moduleResolution bundler --lib es2022,dom --skipLibCheck tools/stacktest/mpage.ts`（tools はリポジトリの tsconfig に含まれていない）。

## 移行したら消す物（ユーザーと決めたこと）

全員を作り終え、ゲームに入れると決めて入れ終えたら、要らなくなった物はコードも文章も消す。設計書を書き換える時と、ドット絵の絵を消す時は、その都度ユーザーに確かめてから。

- 消す：このフォルダの見比べの道具（`ref.html`・`mpage.ts`・`model.html`・`colors.ts`・`colors.html`・`mkcolors.py`・`capture.cjs`・`gif.cjs`・`shot.cjs`・`mkpage.py`・`notes/`・この README）、最初の試しと古い屍者（`people.*`・`page.ts`・`zombie2.ts`・`zpage.ts`・`zombie.html`）、向きを数えた道具（`facing.ts`・`headings.*`）。今のドット絵の人物の絵（`src/art/pixels.ts` の住民・アンデッド・動物、`src/art/knight.ts`）。ドット絵の人物を前提にした文章（設計書 §12 の「4 方向の 2D ドット絵」など、`tools/README.md` の該当箇所）。
- 残してゲームへ移す：`kit.ts` と一体ずつの立体（`src/art/stack/` へ。ゲームからは `src/art/figures.ts` で 16 方向の絵にして描く）。描く向きを落ち着かせる `src/render/facing.ts` は 16 方向でも使う。
- 移した物：すべての立体（`kit.ts`・骸骨兵・騎士・住民・主人公・アンデッド・動物）。ゲームでは人物・アンデッド・動物をすべて立体で描く（地面に残る骨だけはドット絵）。移す時に足した物：騎士の武具の段（剣・鎧）、主人公の右手の物（剣・槍・杖・務めの道具）と鍛冶場の鎧（鎖帷子・板金）、騎士の務めの住民の装い（亡骸・起き上がった姿）、屍者の変わり種（溺れ屍・灰被り・凍え屍・枝絡み）。
- まだ消していない物：今のドット絵の人物の絵（`src/art/pixels.ts` の住民・アンデッド・動物、`src/art/knight.ts`）と、このフォルダの見比べの道具。ゲームはもう使っていないが、見比べの道具と `npm run shots:dev` が使っている。消すかどうかはユーザーに確かめてから。