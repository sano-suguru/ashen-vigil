# 場所を探して構図を決める

[起動手順](README.md) に沿って撮影環境を起動し、リポジトリ直下でコマンドを実行します。[シーン定義の JSON](SCENES.md) の `camera`、CLI の `--camera`、Node.js API で同じ設定項目を使えます。

- [同じパリィを8方向から比べる](#同じパリィを8方向から比べる)
- [場所の下見](#場所の下見)
- [カメラの指定](#カメラの指定)
- [キーフレームでカメラの動きを指定する](#キーフレームでカメラの動きを指定する)
- [明るさと角度を比較する](#明るさと角度を比較する)
- [投影位置と遮蔽を確認する](#投影位置と遮蔽を確認する)

## 同じパリィを8方向から比べる

```bash
npm run -s capture -- load parry
npm run -s capture -- find --event parry --then hit
npm run -s capture -- inspect --visible --limit 4
npm run -s capture -- compare --angles 8 --expect '{"unobstructed":true,"minEnemies":1,"maxEnemyOverlap":0}'
```

`find` でパリィの瞬間に移動します。`compare` の結果の `sheet` を開き、画像の ID と `candidates` の `ok`、`warnings`、`errors` を照合します。1枚以上が条件を満たせば比較全体は成功です。人物の重なりと盾の向きも画像で確認して、候補を選びます。

以下の `c8dd60102dbff-08` を、比較結果の候補 ID に置き換えます。末尾の番号も含めます。

```bash
npm run -s capture -- pick c8dd60102dbff-08
npm run -s capture -- save parry-near
npm run -s capture -- still --full
npm run -s capture -- preview --event parry --before 0.5 --after 1 --speed 0.5
npm run -s capture -- render --event parry --before 0.5 --after 1 --speed 0.5
```

`pick` で候補のシーン・時刻・カメラが復元されます。後日 `restore parry-near` で再開し、`camera --angle 22.5 --frame 0.31` で同じ戦闘を別の構図で撮れます。`recipe` で現在の設定を確認します。シーン定義として保存するときは、出力の `scene` 内のカメラ設定を最上位の `camera` で上書きします。

### パリィと反撃で同じ角度を比較する

1枚で両者が見えても、反撃の時点では敵が重なることがあります。[compare-events.mjs](examples/compare-events.mjs) を使うと、シーンの複数の時点を1枚で比較できます。最初に `capture start` で起動します。

```bash
npm run -s capture -- load parry --set '{"enemies":{"kinds":["deadknight","zombie"],"step":28}}'
node tools/capture/examples/compare-events.mjs parry hit combo3
```

- `sheet` の列は8方向、行は指定したイベントの順です。同じ列を縦に見て、盾の閃光と剣の軌道を確認します。`rows` の各要素に、シーン内の時刻と元の比較 ID が入ります。
- `columns` で `ok` が真の列では、各時点で主人公と敵が画面内に入り、主人公が遮られていないと推定されました。`warningRows` は暗さなどの警告が出た行番号です。構図を選び、`capture pick 候補ID` の候補 ID にその列の `pick` を使うと、1行目の時点に移動します。他の行には画像内の ID を使います。
- イベントは1〜8件です。各種類の最初の発生時刻が使われます。`hit hit` なら1回目と2回目の命中です。同じ攻撃が2体に当たると同じ時刻が並びます。発生順や相手を絞り込む場合は、先に [見せ場を探す](REFERENCE.md#見せ場を探す) で条件を確認します。

### 射手と命中地点を一緒に映す

```bash
npm run -s capture -- load archer
npm run -s capture -- compare --event arrowHit --target hero --keys '[]' --frame 0.24 --anchor '[0.41,0.32]' --angles 8 --expect '{"eventInFrame":true,"heroVisible":true}'
npm run -s capture -- preview --event arrowHit --before 0.85 --after 1.4 --target hero --keys '[]' --angle 67.5 --frame 0.235 --anchor '[0.35,0.3]' --speed '[{"time":0.515,"speed":0.2},{"time":1,"speed":1}]' --expect '{"eventInFrame":true,"heroVisible":true,"events":["arrow","arrowHit"]}'
```

- `--event` で選んだ瞬間の `eventView` に、ワールド座標 `x,y`、画面の左上を基準にした幅・高さの比率 `u,v`、画面内かどうかを示す `inFrame` が返ります。比較画像では `candidates[].eventView` を見ます。`u,v` は丸めた値なので、判定には丸める前の座標を使った `inFrame` を使います。
- `eventInFrame` は指定コマでの発生地点の投影だけを検証します。地面の高さは反映されます。飛翔中の矢の高さや樹木による遮蔽は分かりません。`heroVisible` は全フレームで検証します。射手と着弾位置の両方を見せたい場合は両方を true にします。
- 命中した敵の体も映したい場合は、`capture find --event arrowHit` の `found.target` から敵の ID を取得し、`compare` の `--expect` に `"clearSubject":"enemy:番号","minSubjectMargin":0.02` を追加します。命中時に建物と重なったり、画面端までの推定余白が2%を割ったりする候補を除外できます。命中時に死亡して表示されなくなる敵には使えません。動画では全フレームで検証されるので、まず比較画像で試します。
- 敵の遮蔽と余白の条件を追加すると8方向すべてが不合格になる場合があります。上の `compare` で `--frame 0.235 --anchor '[0.35,0.3]' --angles '[22.5,67.5,87,112.5]'` に変え、45度刻みの間の構図も試します。セーブ形式101では87度で敵の全身が入り、画面端までの推定余白は10.5%でした。
- 射手が暗い場合は、上の試写で `preview` を `preview archer --set '{"light":"dawn"}'`、`--angle 67.5` を `--angle 87` に変えると、ゲーム内の時計を夜のままにして明け方の光で撮れます。
- `--occurrence 2` で2回目を選べます。範囲を絞るときは射撃から命中までが収まるように `--before` を調整します。出力時の警告には、発生地点が画面外の場合や、関係する主人公を確認できない場合にそのフレームが表示されます。

## 場所の下見

```bash
npm run -s capture -- load --seed 12345
npm run -s capture -- survey --kind bridge --material stone --limit 4 --thumbnails --light noon
npm run -s capture -- survey --kind village --min-buildings 8 --limit 5
npm run -s capture -- survey --kind house --limit 3 --thumbnails --light noon
npm run -s capture -- survey --kind chapel --limit 12 --thumbnails --light noon
npm run -s capture -- survey --kind remnant --limit 4 --thumbnails --light noon
npm run -s capture -- survey --kind forest --seeds 12345,42 --limit 3 --thumbnails --light noon
npm run -s capture -- load hedge
npm run -s capture -- survey --kind hedge --limit 4
npm run -s capture -- inspect --target built:yard
```

`load` でシーン名を省くと下見用の世界が準備されます。特定の戦闘を調べるときは、そのシーンで `survey --kind horde --min-enemies 10` を実行します。下見では遠景も選べるように、シーン固有の主人公や敵の検証条件は除外されます。

| `--kind` | 探す場所 |
|---|---|
| `holy`、`cathedral`、`village`、`gate` | 聖都、大聖堂、聖都を除く集落、柵と石壁の門 |
| `house`、`hedge`、`stonewall_gate`、`citygate` など | 家、垣、石壁の門、聖都の門など、指定した種類の建物 |
| `remnant` | 最初の集落に残った焼け跡、荷車など。片付け前に `building:番号` で指定 |
| `bridge`、`river`、`lake`、`road` | 橋、川、湖、古い街道。橋は `--material stone`、`wood`、`log` で絞れます。 |
| `ruin`、`graveyard`、`graveplot`、`knightgrave` | 廃村や滅んだ集落、墓所、集落の墓地、騎士の墓 |
| `forest`、`hill`、`wild` | 木の多い森、高地、穢れの濃い野。グリッド単位で検索され、近接する候補はまとめられます。 |
| `famished`、`plague` | 飢えの獣、疫病の塊がいる町の跡。浄めるまでは、主が姿を現す前でも穢れの元の座標を取得できます。 |
| `special`、`origin`、`horde` | 特別な場所、穢れの源、現在の敵が密集している場所 |

- `capture catalog` の `places` で、建物を含む全種類を確認できます。種類を省略すると、建物からは大聖堂・集落の墓地・柵と石壁の門・残骸だけが候補に入ります。村は建物の多い順、橋と街道は野の穢れが濃い順、群れは敵の多い順です。
- `survey --kind chapel` と `inspect --target building:番号` の `name`、`tier`、`model` で祈りの場（1・`shrine`）、木の礼拝堂（2・`woodchapel`）、石の聖堂（3・`chapel`）を見分けます。建て替え中は `inspect` の `subject.upgrade` に次の格と進捗が表示されます。村の発展段階は `survey --kind village` の `stage` です。
- 建設中や壊れた建物も候補に入ります。`inspect --target building:番号` で `subject.progress` と `subject.broken` を確認します。垣があれば、`survey --kind hedge` の `places[].houseId` と `inspect` の `subject.houseId` で対応する家の番号が分かります。`building:家の番号` をカメラの被写体に使えます。
- `--limit` はシードごとの件数で1〜200です。デフォルトは20、サムネイル付きでは8です。`--offset` で先頭から指定件数をスキップできます。`--seeds` は20個まで、比較画像は全シード合計64枚までです。別のシードや複数のシードを指定したときはシーンの開始時点が検索対象です。
- `places[]` で `seed`、`id`、`name`、座標 `x,y`、広さの目安 `r`、地形 `biome`、野の穢れ `wild` を確認します。集落には `sid`、発展段階 `stage`（1〜4、滅亡は0）、`stageName` も含まれます。
- 残骸は建物数（`--min-buildings`）から除き、1件以上なら `remnants` に件数を表示します。`inspect --target building:番号` の `left` で回収可能な資材を確認できます。残骸のうち、修理や敵の攻撃対象に指定できるのは崩れていない町の壁（`wallstub`）だけです。
- `survey --kind special` で処刑場の丘（`special: "gallows"`）が見つかると、正面の門と裏手の切れ目の ID・座標が `entrances.gate` と `entrances.breach` に返されます。`site:番号` で中央、`site:番号:gate` や `site:番号:breach` で入口を狙います。別のシードに移ったら ID を調べ直します。
- `buildings` は完成後に壊れていない建物数、`types` はその種類、`residents` は生存中の住民数です。集落では所属、それ以外では半径 `max(r,140)` 以内の位置で集計されます。`enemies` はどの場所でも同じ半径内の生きた敵の数です。
- `--thumbnails` の結果の `places[].candidate` を `pick` に渡すと、その位置の固定カメラが復元されます。被写体の指定には同じ世界の `places[].id` を使います。群れの ID は移動する一体の `enemy:番号` です。場所を固定するには `x,y` を使います。
- 暗いときは `--thumbnails --light noon` で昼の光を当てて下見します。時計は進まず、候補ごとに描画条件だけが記録されます。省略時は現在の光で撮影されます。
- カメラを動かしても主人公の位置は変わりません。遠い村の住民を一人ずつ動かすには、シーンの `place` で主人公も近くに配置します。

### 丘の中央、正門、裏手を同じ時点で比べる

シード2で見つかった `site:39` を4方向から撮ります。シーンのカメラのキーフレームを `--keys '[]'` で削除すると、各地点を中心に固定できます。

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

`camera` で現在の設定を変更します。`still`、`compare`、`preview`、`render` に直接渡したカメラ設定はその撮影にだけ適用されます。撮影位置を変えても煙や足跡が再現されるように、シーンの先頭から現在時刻まで新しい画角で再計算されます。

| 項目 | 指定と動き |
|---|---|
| `target` | 追従対象の ID を1個、または配列で最大256個指定します。複数なら対象の中心に追従します。 |
| `x`、`y` | ワールド座標で焦点を固定します。必ず両方を指定します。`target` と同時には指定できません。 |
| `dx`、`dy` | ワールド座標での焦点のオフセットです。カメラを回転してもワールド上の方向は変わりません。 |
| `anchor` | 焦点を置く画面内の位置を `[横,縦]` で指定します。左上は `[0,0]`、中央は `[0.5,0.5]`、右下は `[1,1]` です。人物なら胴付近が基準です。 |
| `angle` | 絶対角度を度で指定します。0度ではワールド座標の +x が右、+y が下に写ります。角度を増やすと地図が時計回りに回ります。範囲は −3600〜3600度です。 |
| `frame` | 立った騎士の背丈が画面の高さに占める割合を0.015〜1で指定します。0.2なら約2割です。値を大きくすると寄ります。 |
| `fit` | `true` で `frame` を上限に被写体が収まるようにズームアウトされます。村や聖都では所属する建物も対象です。体の大きさは概算です。画角の下限や世界の端、`lag` を指定して新しい敵が現れた直後などは、収まらない場合があります。 |
| `radius` | `battle`、`enemies` に含める敵の検索半径です。ワールド座標で指定し、デフォルトは120です。 |
| `lag` | 位置と画角の追従を滑らかにする時間を0〜60秒で指定します。0なら即座に追従します。省略時はキーフレームも含めてどこかで集団に追従する場合は0.13秒、それ以外は0です。 |

省略した項目は現在の構図やシーンのプリセットから引き継がれます。指定がなければ主人公、22.5度、`frame: 0.12` が使われます。俯角は固定です。モデルの向きはゲーム本来の16方向に丸めて描画されるため、回り込み中に見た目が段階的に切り替わります。

### 追従対象を選ぶ

- `hero` で主人公を追います。`resident:番号`、`npc:番号`、`enemy:番号` で住民、ほかの騎士、敵を一人ずつ指定します。`inspect --visible` で ID を確認します。
- `battle` では主人公に4体分の重みを付け、近くの敵と合わせた重心に追従します。敵がいないときは主人公だけが対象です。
- `enemies` では主人公から `radius` 以内の敵だけに追従します。`["gate","enemies"]` では先頭に指定した門と、その周囲の敵が対象です。敵の出入りで構図が変わる場合は個別の ID に絞るか、`lag` を増やします。
- `home` は本拠の中心、`gate` は本拠の最初の門の位置です。別の集落や門を撮るときは `survey` の `village:番号`、`building:番号` を指定します。シーンの `settlement` や `gate` の番号だけではカメラの `gate` は変わりません。

## キーフレームでカメラの動きを指定する

```bash
npm run -s capture -- load --set '{"place":"gate"}'
npm run -s capture -- camera --camera '{"target":"home","angle":350,"frame":0.04,"keys":[{"time":2,"target":"gate","angle":10},{"time":4,"target":"hero","frame":0.2},{"time":5,"angle":45}]}'
npm run -s capture -- still --times 0,1,2,3,4,5
```

`keys` には時刻の昇順に最大1024個のキーフレームを指定します。`time` はシーン開始からの秒数です。前のキーフレームで指定した値は次のキーフレームに引き継がれ、1秒に60回、次の構図まで滑らかに補間されます。`lag` はキーフレームの外で指定します。スロー再生や途中からの撮影でもキーフレームの時刻は同じです。

キーフレームで指定した角度が0度以上360度未満なら、350度から10度へは20度だけ回転します。1周させるには開始を0度、次の角度を360度にします。負の値や360度以上の値を指定した場合は、その角度まで回転します。

`camera --angle 45` のように項目を上書きすると、既存の全キーフレームでその項目が固定されます。`target` と `x,y` はまとめて置き換えられます。`--keys` を指定すると配列全体が置き換えられます。キーフレームを削除するには `--keys '[]'` を使い、追従も止めるには `--x` と `--y` を加えます。

### 途中から現れる敵を追う

`seek` の後に `camera --target enemy:番号` と指定しても、開始時にその敵がいなければエラーになります。まず `spawn` の `actor` と `time` を調べます。

```bash
npm run -s capture -- load --set '{"place":"gate","time":"noon","clearEnemies":true,"actions":[{"at":1,"spawn":{"kinds":["deadknight"],"distance":48,"target":"hero"}}]}'
npm run -s capture -- seek --time 1.5
npm run -s capture -- events --event spawn
```

例えば1秒で現れる敵の `actor` が1244なら、次のように指定します。番号は実際の結果に合わせます。1秒までは主人公を追い、そこから0.5秒かけて敵に寄ります。

```bash
npm run -s capture -- camera --target hero --lag 0 --keys '[{"time":1},{"time":1.5,"target":"enemy:1244"}]'
npm run -s capture -- inspect --target enemy:1244
npm run -s capture -- still --times 0.9,1,1.25,1.5
```

最初の `{"time":1}` を省くと、0秒の直後から敵への移動が始まり、出現前に追従対象が見つかりません。出現後に ID が消えると、残る対象があればその中心、なければ直前の構図が使われます。`pose.lost` が返されたら対象と時刻を確認します。

同じシーンで `seek` した後、Node.js API で出現イベントから直接カメラを設定する例です。シードを変えて撮り直すときも敵の ID を固定せずに済みます。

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

[follow-spawn.mjs](examples/follow-spawn.mjs) で3つのシードを夕暮れから32秒間シミュレーションし、1.5秒の間に最も多くの死者が現れた区間を探します。最初の1体が被写体です。出現場所が離れることがあるため、狙った1体の位置にカメラを置きます。出現から0.25秒で追従に移り、4方向と2種類の光を比べます。

```bash
npm run -s capture -- start
node tools/capture/examples/follow-spawn.mjs
```

1. 出現の1秒後に `expect.clearSubject` で対象の個体を検証します。`candidates` の `ok` と `subject.screen.covered`（木や建物などと重なると推定された部位）で候補を絞り、`sheet` を開いて確かめます。番号は候補の `id` に対応します。
2. `npm run -s capture -- pick 候補ID` で選びます。
3. `follow-spawn.mjs` の結果の `preview` は、選んだ個体の出現前後を撮るコマンドです。配列に入れて `batch` に渡すか、CLI で同じ内容を指定します。`event.occurrence` が1なら次のように試写します。

```bash
npm run -s capture -- preview --event spawn --occurrence 1 --before 0.35 --after 3.25
```

時刻と敵の ID は探索結果から決まります。構図や光を替えてもゲームの進行速度と敵の行動は変わりません。セーブ形式101と102では、シード12345の10.02秒に3体が離れた場所で起き上がり始めました。1体目を追うと、22.5度では手前の木に脚が隠れると推定され、292.5度では伏せた姿から立ち上がるまで全身が見えます。朝と夕方の2通りとも22.5度に `CHECK` が付きました。

## 明るさと角度を比較する

```bash
npm run -s capture -- load holy
npm run -s capture -- compare --angles '[22.5,112.5]' --lights morning,noon,dusk,night
npm run -s capture -- compare --weathers clear,fog,rain --time 1
npm run -s capture -- compare --angle 22.5 --time 1.5 --weathers clear,rain,snow --lights morning,dusk
```

最後の例では、晴れ・雨・雪を横に並べ、上の行に朝、下の行に夕方の聖都が写ります。比較画像の各候補には、撮影 ID と時刻、角度、天候などが付きます。

`--angles 8` は22.5度から等間隔の8方向です。角度を個別に選ぶときは配列で指定します。`--sizes` は `frame` の候補です。条件を組み合わせると全組み合わせが撮影されます。`--lights` では描画用の時刻だけが変更されます。天候・季節・ゲーム内時刻を変えると戦闘結果も変わり得ます。冬の雪は `--set '{"season":"winter"}' --weathers clear,snow` で比べます。

構図を多く比べるときは `--columns` を角度の数に合わせます。次の例ではパリィの瞬間を8方向、2段階の寄り、4種類の照明で撮ります。8列の画像で、縦に同じ方向、横に同じ照明と倍率の候補が並びます。撮影後も [sheet](REFERENCE.md#保存済みの動画と画像を一枚にまとめる) で候補の ID と列数を指定すれば、ゲームを起動せずに並べ直せます。

```bash
npm run -s capture -- compare parry --event parry --angles 8 --sizes 0.29,0.36 --lights dawn,morning,dusk,night --size 384x216 --columns 8
```

### いくつかの村で夜襲を比べる

```bash
npm run -s capture -- load winter-raid
npm run -s capture -- survey --kind gate --limit 25
npm run -s capture -- compare --time 1.2 --frame 0.135 --angle 200 --variants '[{"settlement":1,"gate":0},{"settlement":2,"gate":0},{"settlement":5,"gate":0},{"settlement":7,"gate":0}]'
```

`settlement` は下見で取得した集落 ID、`gate` はその集落内の門のインデックス（0始まり）です。集落に門がないときは `omitted` に理由が記録されます。撮影済み候補の `candidates[].index` は除外前のインデックス（0始まり）です。同じ行の `settlement` と `gate` で撮影場所を確認し、`id` を `pick` に渡します。門が見つからなければ `grow` を増やしてから再度下見します。

門のない村も試すときは、準備中に柵と門を建てる操作を加えます。次の例はシード12345の集落0で必要な分だけ柵を建て、門を `entrance` と名付けて壊します。門を建てるとゲーム内の建物 ID が変わるので、`built:entrance` で指定します。

```bash
npm run -s capture -- load winter-raid --seed 12345 --set '{"settlement":0,"buildings":[{"build":"palisade","op":"complete","untilGate":true,"as":"entrance"},{"id":"gate","op":"break"}]}'
npm run -s capture -- inspect --target built:entrance
npm run -s capture -- compare --time 1.65 --angles '[180,225,270]' --frame 0.16 --lights dusk,night --expect '{"heroVisible":true,"minEnemies":20}'
npm run -s capture -- preview --time 0 --duration 3 --camera '{"target":"battle","radius":125,"lag":0.24,"angle":179,"frame":0.16,"keys":[{"time":3,"frame":0.225,"angle":164}]}' --expect '{"heroVisible":true,"minEnemies":20,"events":["hit"]}'
```

試写では回り込みの向きも比べました。200度から220度に寄ると右手前の塔が大きく映ったので、179度から164度へ回しました。最後まで松明のそばに騎士と屍者の列が映るかを確認します。

## 投影位置と遮蔽を確認する

- `inspect` の `world` でシード・日・時刻・季節・天気を、`tick` と `time` でシーンの更新番号と経過秒数を確認します。最上位の `frame` はゲームの更新番号、`camera.frame` は画角です。`pose` は焦点と追従対象を含みます。世界の端でカメラ位置が制限されると `clamped` が true になります。被写体を大きく映すなら `frame` を上げます。周囲の景色も残すなら `dx` と `dy` で焦点を内側に移します。
- `inspect --job watchman --limit 4` の `cast` は、画面外も含めて現在の世界から選べる見張りの候補です。職業は `catalog` の `jobs`、交代の手順は [見張りの例](SCENES.md#槍を持つ見張りを主人公にする) を参照してください。
- `inspect --visible --limit 6` で `actors` と `buildings` をそれぞれ最大6件取得します。デフォルトは12件、上限は200件です。主人公は `hero` に別途出力されます。`inspect --target building:1` のように単体を指定すると、画面外の対象も `subject` で確認できます。集団名や配列はカメラ専用です。
- `screen.x,y` はピクセル座標、`u,v` は左上を基準にした画面幅・高さに対する比率です。再起動後や試写と本番で `size` が違う場合は、構図を `u,v` と `camera.frame` で比較します。`inFrame` は中心点が画面内にあるかを示します。`height` は画面上の身長、`edge` は体を含めた余白の推定値です。余白が負なら見切れるおそれがあります。町の跡などの主は、角度や姿勢が変わっても鼻先や腕が入るようモデルの大きさから広めに見積もります。[`minSubjectMargin`](REFERENCE.md#ファイルと映像を検証する) で余白が足りない候補を除外できます。
- `heroVisible` と `visibleEnemies` は投影した中心点が画面内かどうかを基に判定されます。屋内の主人公、潜伏中や倒れた敵などは除外されます。生死は `hero.alive` で確認します。敵が建物や人物に重なっていても、画面内に投影されれば集計されます。
- `enemyOverlap` は主人公の手前に重なる敵の推定数です。画面内の敵の胴体と主人公の中心の位置、奥行きから求めます。姿勢、武器、透過は考慮しません。主人公が画面外でも値は0なので、`heroVisible` と併せて確認します。`--expect '{"maxEnemyOverlap":0}'` を指定すると重なりが推定された構図と、主人公が画面外の構図を除外できます。
- 伏せたまま起き上がる敵は、低い姿勢に合わせて遮蔽を判定します。追従カメラは立ち上がる前から直立時の高さを狙うので、伏せた敵の中心は画面の少し下に映ります。土の中から這い出す敵の姿勢や手足の向きは近似です。
- `hero.screen.occlusion` は、地形で胴が隠れる場合は `terrain`、建物、木、廃墟、丘の柵などと重なる可能性があれば `possible`、それ以外は `unknown` です。`blocker.id` は遮蔽物の ID、`blocker.samples` は頭・胴・脚の3点のうち同じモデルと重なる点の数です。木や柵などは被写体から縦横に120ずつの範囲にかかるグリッドだけが検索対象です。積雪・損傷・枝の揺れ・人物を透かす演出を含めたピクセル単位の判定はできません。
- `hero.screen.covered`（構図比較では候補ごとの `covered`）には、重なった部位だけが `head`（頭）・`torso`（胴）・`legs`（脚）で記録されます。複数の遮蔽物がある場合もまとめて判定し、`blocker` には調べたうち最も多くの点に重なる1件が記録されます。`--expect '{"unobstructed":"upper"}'` では、[垣の攻防](SCENES.md#家の垣越しに屍者を迎え撃つ)のように脚だけが隠れる構図も残ります。武器の見え方は画像で確かめます。
- `--expect '{"unobstructed":true}'` を指定すると、主人公が画面外か遮蔽が推定された候補は不合格になります。試写では、投影上は主人公も敵も画面内にいた247.5度の構図で、聖堂の塔が両者に重なりました。`unknown` の候補も画像を見て最終判断します。
