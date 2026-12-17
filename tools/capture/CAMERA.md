# 場所を探して構図を決める

[起動手順](README.md) に従って撮影環境を起動し、リポジトリ直下で操作します。[場面の JSON](SCENES.md) の `camera`、CLI の `--camera`、Node の命令で同じ項目を使えます。

## 同じパリィを8方向から比べる

```bash
npm run -s capture -- load parry
npm run -s capture -- find --event parry --then hit
npm run -s capture -- inspect --visible --limit 4
npm run -s capture -- compare --angles 8 --expect '{"unobstructed":true,"minEnemies":1}'
```

`find` でパリィの瞬間に移ります。`compare` の結果の `sheet` を開き、画像の ID で `candidates` の `ok`、`warnings`、`errors` を照合します。1枚以上が条件を満たせば比較全体は成功します。採用する候補は、人物の重なりと盾の向きも画像で確かめて選びます。

以下の `c8dd60102dbff-08` は試写の例です。手元の候補 ID に置き換えてください。末尾の番号まで含めます。

```bash
npm run -s capture -- pick c8dd60102dbff-08
npm run -s capture -- save parry-near
npm run -s capture -- still --full
npm run -s capture -- preview --event parry --before 0.5 --after 1 --speed 0.5
npm run -s capture -- render --event parry --before 0.5 --after 1 --speed 0.5
```

`pick` で候補の場面・時刻・カメラが復元されます。後日 `restore parry-near` で再開し、`camera --angle 22.5 --frame 0.31` で同じ戦闘に別の構図を試せます。`recipe` で現在の設定を確認できます。場面ファイルに残すときは、出力の `scene` に最上位の `camera` を上書きします。

## 場所の下見

```bash
npm run -s capture -- load --seed 12345
npm run -s capture -- survey --kind bridge --material stone --limit 4 --thumbnails --light noon
npm run -s capture -- survey --kind village --min-buildings 8 --limit 5
npm run -s capture -- survey --kind forest --seeds 12345,42 --limit 3 --thumbnails
```

`load` に場面名を付けないと、下見用の世界が準備されます。特定の戦闘を調べるときは、その場面のまま `survey --kind horde --min-enemies 10` を使います。下見では遠くの景色も選べるように、場面ごとの主人公や敵の検証条件は外れます。

| `--kind` | 探す場所 |
|---|---|
| `holy`、`cathedral`、`village`、`gate` | 聖都、大聖堂、聖都を除く集落、建物としての門 |
| `bridge`、`river`、`lake`、`road` | 橋、川、湖、古い街道。橋は `--material stone`、`wood`、`log` で絞れます。 |
| `ruin`、`graveyard`、`graveplot`、`knightgrave` | 廃村や滅んだ集落、墓所、集落の墓地、騎士の墓 |
| `forest`、`hill`、`wild` | 木の多い森、高地、穢れの濃い野。格子で調べ、近い候補をまとめます。 |
| `special`、`origin`、`horde` | 特別な場所、穢れの源、現在の敵が密集している場所 |

- 種類を省略すると各種類から順に候補が返されます。村は建物の多い順、橋と街道は野の穢れが濃い順、群れは敵の多い順です。
- `--limit` はシードごとの件数で1〜200、既定は20、画像付きは8です。`--offset` で先頭から指定件数を飛ばせます。`--seeds` は20個まで、比較画像は全シード合計64枚までです。別シードや複数シードでは場面の開始時点が調べられます。
- `places[]` の `seed`、`id`、`name`、`x,y`、広さの目安 `r`、地形 `biome`、野の穢れ `wild` を読みます。集落には `sid` と発展の段階 `stage`（1〜4、滅亡は0）、`stageName` が付きます。
- `survey --kind special` で処刑場の丘（`special: "gallows"`）が見つかると、正面の門と裏手の切れ目の ID と座標が `entrances.gate` と `entrances.breach` に入ります。`site:番号` で中央、`site:番号:gate` や `site:番号:breach` で入口を狙います。別のシードに移ったら ID を調べ直します。
- `buildings` は完成して壊れていない建物数、`types` はその種類、`residents` は生きている住民数です。集落では所属で数え、それ以外は半径 `max(r,140)` 以内を数えます。`enemies` はどの場所でも同じ半径内の生きた敵数です。
- `--thumbnails` では `places[].candidate` を `pick` に渡すと、その位置の固定カメラが復元されます。被写体の指定には同じ世界の `places[].id` を使います。群れの ID は移動する一体の `enemy:番号` です。場所を固定するには `x,y` を使います。
- 最初の世界が暗い場合は `--thumbnails --light noon` で昼の光を当てて下見します。時計を進めず、候補ごとに描画の条件だけを記録します。省略した場合は現在の光で撮ります。
- カメラを動かしても主人公の位置は変わりません。遠い村の住民を一人ずつ動かすには、場面の `place` で主人公も近くに置きます。

### 丘の中央、正門、裏手を同じ時点で比べる

シード2で見つかった `site:39` を4方向から見ます。場面に付いた移動キーを `--keys '[]'` で外すと、各地点を中心に固定できます。

```bash
npm run -s capture -- load gallows --seed 2
npm run -s capture -- survey --kind special --limit 200
npm run -s capture -- compare --time 0 --angles '[22.5,112.5,202.5,292.5]' --keys '[]' --variants '[{"camera":{"target":"site:39","frame":0.054}},{"camera":{"target":"site:39:gate","frame":0.133}},{"camera":{"target":"site:39:breach","frame":0.133}}]'
```

## カメラの指定

```bash
npm run -s capture -- load winter-raid
npm run -s capture -- camera --target hero --anchor '[0.333,0.55]' --angle 337.5 --frame 0.18 --lag 0 --keys '[]'
npm run -s capture -- still --time 1
npm run -s capture -- camera --target '["hero","enemies"]' --radius 115 --fit --lag 0.15 --anchor '[0.5,0.5]'
npm run -s capture -- compare --time 1 --angles '[22.5,157.5,337.5]' --sizes 0.12,0.16
```

`camera` で現在の設定を変更します。`still`、`compare`、`preview`、`render` に直接渡したカメラ指定はその撮影にだけ使われます。撮影位置を変えても煙や足跡が再現されるように、場面の最初から現在の時刻まで新しい画角で再計算されます。

| 項目 | 指定と動き |
|---|---|
| `target` | 追従先の ID を1個、または配列で最大256個指定します。複数なら中心を追います。 |
| `x`、`y` | 世界座標で焦点を固定します。必ず両方を指定します。`target` と同時には指定できません。 |
| `dx`、`dy` | 焦点に足す世界座標です。向きを変えても世界の同じ方向にずれます。 |
| `anchor` | 焦点を置く画面内の位置を `[横,縦]` で指定します。左上は `[0,0]`、中央は `[0.5,0.5]`、右下は `[1,1]` です。人物なら胴付近が基準です。 |
| `angle` | 絶対角度を度で指定します。0度では世界の +x が右、+y が下に写ります。角度を増やすと地図が時計回りに回ります。範囲は −3600〜3600度です。 |
| `frame` | 立った騎士の背丈が画面の高さに占める割合を0.015〜1で指定します。0.2なら約2割です。値を大きくすると寄ります。 |
| `fit` | `true` で `frame` を上限に、対象が入るように引きます。村や聖都なら所属する建物も含めます。高さは概算で、画角の下限や世界の端では収まらない場合があります。 |
| `radius` | `battle`、`enemies` に含める敵までの距離です。単位は世界座標、既定は120です。 |
| `lag` | 位置と画角の追従を滑らかにする時間を0〜60秒で指定します。0で即座に合わせます。省略すると、キーを含めどこかで集団を追う場合は0.13秒、それ以外は0です。 |

省略した項目は現在の構図や場面の仕込みから引き継がれます。何も指定されていない場合は主人公、22.5度、`frame: 0.12` が使われます。見下ろす傾きは一定です。模型はゲーム本来の16方向に丸めて描かれるため、回り込む間に見た目が段階的に切り替わります。

### 追従先を選ぶ

- `hero` で主人公を追います。`resident:番号`、`npc:番号`、`enemy:番号` で住民、ほかの騎士、敵を一人ずつ指定します。`inspect --visible` で ID を確認します。
- `battle` では主人公に4体分の重みを付け、近くの敵と合わせた中心を追います。敵がいないときも主人公が残ります。
- `enemies` では主人公から `radius` 以内の敵だけを追います。`["gate","enemies"]` では先頭の門の周りの敵と門をまとめて追います。敵の出入りで構図が変わる場合は、個別の ID に絞るか `lag` を増やします。
- `home` は本拠の中心、`gate` は本拠の最初の門の位置です。別の集落や門を撮るときは `survey` の `village:番号`、`building:番号` を指定します。場面の `settlement` や `gate` の番号だけではカメラの `gate` は変わりません。

## キーで移動を組む

```bash
npm run -s capture -- load --set '{"place":"gate"}'
npm run -s capture -- camera --camera '{"target":"home","angle":350,"frame":0.04,"keys":[{"time":2,"target":"gate","angle":10},{"time":4,"target":"hero","frame":0.2},{"time":5,"angle":45}]}'
npm run -s capture -- still --times 0,1,2,3,4,5
```

`keys` は時刻が増える順に1024個まで指定します。`time` は場面の開始からの秒数です。前のキーで指定した値は次のキーにも引き継がれ、1秒に60回、次の構図まで滑らかに補間されます。`lag` はキーの外で指定します。スロー再生や途中からの撮影でもキーの時刻は同じです。

キーの角度が0度以上360度未満なら、350度から10度へは20度だけ回ります。1周させるには開始を0度、次の角度を360度にします。負の値や360度以上の値なら、指定した角度までそのまま回ります。

`camera --angle 45` のように項目を上書きすると、既存の全キーでもその項目が固定されます。`target` と `x,y` はまとめて置き換わります。`--keys` を渡すと配列全体が交換されます。動きを外すには `--keys '[]'` を使い、追従も止めるには `--x` と `--y` を加えます。

### 途中から現れる敵を追う

`seek` の後に `camera --target enemy:番号` と指定しても、開始時にその敵がいなければエラーになります。まず `spawn` の `actor` と `time` を調べます。

```bash
npm run -s capture -- load --set '{"place":"gate","time":"noon","clearEnemies":true,"actions":[{"at":1,"spawn":{"kinds":["deadknight"],"distance":48,"target":"hero"}}]}'
npm run -s capture -- seek --time 1.5
npm run -s capture -- events --event spawn
```

例えば1秒で現れる敵の `actor` が1216なら、次のように指定します。番号は実際の結果に合わせます。1秒までは主人公を追い、そこから0.5秒かけて敵に寄ります。

```bash
npm run -s capture -- camera --target hero --lag 0 --keys '[{"time":1},{"time":1.5,"target":"enemy:1216"}]'
npm run -s capture -- inspect --target enemy:1216
npm run -s capture -- still --times 0.9,1,1.25,1.5
```

最初の `{"time":1}` を省くと、0秒の直後から敵への移動が始まり、出現前に追従先が見つかりません。出現後に ID が消えても、残る対象があればその中心、なければ直前の構図が使われます。`pose.lost` が返されたら対象と時刻を確認します。

同じ場面で `seek` した後、Node で出現記録から直接カメラを設定する例です。シードを変えて撮り直すときも、敵の番号を固定せずに済みます。

```bash
node --input-type=module <<'JS'
import { send } from './tools/capture/client.mjs';
const result = await send({ cmd: 'events', event: 'spawn', limit: 200 });
const e = result.events?.find(e => e.kind === 'deadknight' && e.tick === 60);
if (!e) throw new Error(result.error ?? '1秒に出現した屍騎士がいません');
const target = `enemy:${e.actor}`;
const keys = [{ time: e.time }, { time: e.time + 0.5, target }];
const camera = await send({ cmd: 'camera', target: 'hero', lag: 0, keys });
if (!camera.success) throw new Error(camera.error);
console.log(JSON.stringify(camera.pose));
JS
```

### 自然に現れた死者を追う

[follow-spawn.mjs](examples/follow-spawn.mjs) は3つのシードで夕暮れから32秒間を進め、1.5秒の間に最も多くの死者が現れた区間を探します。最初の1体が被写体です。出現場所が遠く離れていることがあるため、狙った1体の位置にカメラを置きます。出現から0.25秒で追従に移り、4方向と2種類の光を比べます。

```bash
npm run -s capture -- start
node tools/capture/examples/follow-spawn.mjs
```

1. 結果の `sheet` を開き、壁や木に死者が隠れない候補を探します。番号は `candidates` の `id` に対応します。
2. `npm run -s capture -- pick 候補ID` で選びます。
3. `follow-spawn.mjs` の結果にある `preview` が、選んだ出現の前後を撮る命令です。配列に入れて `batch` に渡すか、CLI で同じ内容を指定します。`event.occurrence` が1なら次のように試写します。

```bash
npm run -s capture -- preview --event spawn --occurrence 1 --before 0.35 --after 3.25
```

時刻と敵の番号は探索結果から決まり、ゲームが進む速さと敵の行動は構図や光を替えても同じです。シード 12345 の例では、18.05秒と18.15秒に2体が近くに現れました。朝の光で3つの角度を試すと、112.5度では2体が縦に重なり、22.5度では背中が見えました。顔と歩き始めが両方見える202.5度を選びました。画面内の数が同じでも、重なり方は変わります。

## 明るさと角度を比較する

```bash
npm run -s capture -- load holy
npm run -s capture -- compare --angles '[22.5,112.5]' --lights morning,noon,dusk,night
npm run -s capture -- compare --weathers clear,fog,rain --time 1
```

`--angles 8` は22.5度から等間隔の8方向です。角度そのものを選ぶときは配列で指定します。`--sizes` は `frame` の候補です。条件を組み合わせると、すべての組が撮られます。`--lights` では描画の時刻だけが変更されます。天候・季節・ゲームの時計を変えると戦闘の結果も変わり得ます。冬の雪は `--set '{"season":"winter"}' --weathers clear,snow` で比べます。

### いくつかの村で夜襲を比べる

```bash
npm run -s capture -- load winter-raid
npm run -s capture -- survey --kind gate --limit 25
npm run -s capture -- compare --time 1.2 --frame 0.135 --angle 200 --variants '[{"settlement":1,"gate":0},{"settlement":2,"gate":0},{"settlement":5,"gate":0},{"settlement":7,"gate":0}]'
```

`settlement` は下見で得た集落の番号、`gate` はその集落で門を選ぶ順番（0から）です。集落に門がないときは `omitted` に理由が出ます。残った画像の `candidates[].index` は除外前の順番（0から）です。同じ行の `settlement` と `gate` で撮った場所を確かめ、`id` を `pick` に渡します。見つからなかった門を撮るには `grow` を増やしてから再度下見します。

## 投影と遮りを読む

- `inspect` の `world` でシード・日・時刻・季節・天気を、`tick` と `time` で撮影の更新番号と秒を確認します。最上位の `frame` はゲームの更新番号です。`camera.frame` は画角を表します。`pose` には焦点と追従先が入り、世界の端でカメラ位置が制限されると `clamped` が真になります。
- `inspect --visible --limit 6` で `actors` と `buildings` をそれぞれ最大6件取得します。既定は12件、上限は200件です。主人公は `hero` に分かれます。`inspect --target building:1` のように単体を指定すれば、画面外でも `subject` で確認できます。集団名や配列はカメラ専用です。
- `screen.x,y` は画素、`u,v` は左上からの割合です。`inFrame` は中心点、`height` は身長の目安、`edge` は体を含めた余白の目安です。負なら見切れるおそれがあります。
- `heroVisible` と `visibleEnemies` は投影した中心点が画面内かを基に判定されます。屋内の主人公、潜伏中や倒れた敵などは除かれます。生死は `hero.alive` で確認します。建物や人物に重なっていても、投影された敵は数えられます。
- `hero.screen.occlusion` は、地形で胴が隠れる場合は `terrain`、建物、木、廃墟、丘の柵などと重なる可能性があれば `possible`、それ以外は `unknown` です。`blocker.id` が遮る物、`blocker.samples` が頭・胴・脚の3点のうち同じ模型に重なる点数です。木や柵などは被写体から縦横に120ずつの範囲にかかるマスだけを調べます。積雪・損傷・枝の揺れ・人物を透かす演出まで含めた画素の判定はできません。
- `--expect '{"unobstructed":true}'` では主人公が画面外か、遮りが推定された場合に候補が不合格になります。試写では、投影上は主人公も敵も画面内にいた247.5度の構図で、聖堂の塔が両者に重なりました。`unknown` の候補も画像を見て最終判断します。
