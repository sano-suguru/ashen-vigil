# 撮影する場面の書き方

起動・撮影・検証の手順は [README](README.md) にあります。場面を増やすときは [scenes](scenes/) の近い例を複製し、ファイル名と `name` を同じ名前にします。`load` にはリポジトリ直下からの JSON ファイルのパスも渡せます。必須項目は `name` と `duration` だけです。起動後は `npm run -s capture -- catalog` で選べる敵・建物・職業・装備などを調べられます。装備番号は `gear` に並ぶ名前の添字で、0から始まります。

```json
{
  "name": "gate-duel",
  "duration": 4,
  "place": "gate",
  "time": "dusk",
  "hero": { "dx": 20, "facing": 0, "offhand": "shield", "mode": "counter" },
  "enemies": { "kinds": ["deadknight"], "distance": 34, "target": "hero" },
  "camera": { "target": "battle", "frame": 0.24, "angle": 337.5 }
}
```

### 少しだけ条件を変える

撮影環境を起動した後、以下のように試せます。`--set` には変更する項目だけを渡します。オブジェクトは下の階層まで指定したキーだけが変更され、配列は丸ごと置き換わります。キーを外す値は `null` です。

```bash
npm run -s capture -- load winter-raid --set '{"hero":{"offhand":"shield"},"enemies":{"count":20}}'
npm run -s capture -- load winter-raid --set '{"season":null,"day":3,"weather":"rain","settlement":5}'
npm run -s capture -- load parry --set '{"hero":{"parryLead":0.1},"enemies":{"distance":34}}'
npm run -s capture -- find --event parry --then hit
npm run -s capture -- compare --angles 8
```

同じ戦闘の画角だけを変えるときは `camera` か `compare` を使います。別の時間に成立したパリィを比べるときは `search` で入力条件を変え、候補を `pick` してから `compare` します。

### 既存の場面

|名前|撮影準備と、変えることの多い項目|
|---|---|
|[parry](scenes/parry.json)|門の予定地の外で屍騎士の一撃を待ちます。`hero.parryLead` と `enemies.distance` で受けるタイミングを探します。|
|[combo](scenes/combo.json)|屍騎士の背後から屍者も近づきます。パリィに続いて三段を当てられるか `combo3` で調べます。|
|[winter-raid](scenes/winter-raid.json)|雪の夜に別の集落の門を壊し、50体を並べます。`settlement`、`gate`、`inner`、`enemies.columns` で場所と隊列を変えます。|
|[siege](scenes/siege.json)、[clash](scenes/clash.json)、[death](scenes/death.json)|育てた村の門で迎え撃ちます。`death` だけは旧編集の音に合わせて `actions` で死亡を指定します。|
|[archer](scenes/archer.json)|登れる見張り台を探し、なければ石段を探します。矢を補給して登り切った所から始めます。`settlement` で集落を絞れます。|
|[holy](scenes/holy.json)、[gallows](scenes/gallows.json)|大聖堂に向かって寄ります。処刑場では主人公を丘に置いて場所の主の出現を待ちます。|
|[emerge](scenes/emerge.json)、[horde](scenes/horde.json)|墓所では死者が順に起き上がります。石橋は野の濃さで選び、その土地の群れを橋の向こうに向かわせます。どちらも夜の進行に夕暮れの光を指定しています。|
|[village](scenes/village.json)、[lapse](scenes/lapse.json)|育てた村を歩きます。早送りでは住民の暮らしを数字で進め、同じ場所を昼の光で映します。|
|[funeral](scenes/funeral.json)|村の墓地に空きがあるとき、墓地に故人・立ち会う住民・司祭を用意して埋葬の途中から始めます。弔いの進行には主人公も集落の近くにいる必要があります。|
|[choose](scenes/choose.json)、[grave](scenes/grave.json)|それぞれ単独で主人公の一生を閉じます。`choose` は後継者の選択画面を映し、`grave` は実際に後継者に替わって前任者を埋葬した後から始めます。|
|[title](scenes/title.json)|告知動画の題字を映します。|

上の名前はファイルを選ぶための名前です。同じ仕込みを使う複数の場面では `preset` が共通です。例えば `clash` の仕込みは `siege` です。`preset` を省略するか `open` にすると、場所と人物を直接指定できます。

`gallows` は場所の主の出現に2秒、`horde` は群れが歩き始めるまで1秒、準備中にゲームを進めます。準備で日付をまたぐときは `time` を早めます。`enemies` を明示した場合、この待機を省きます。処刑場の主がまだいない状態から撮り始めるには `"enemies":{"count":0}` を指定します。石橋では、土地に合わせて配置する群れに指定した敵が加わります。

### 門を破られる瞬間を撮る

[breach.json](examples/breach.json) は、雪の夜に50体の死者が閉じた木門を襲う例です。撮影前に門に260の損傷を与え、耐久を20まで減らしてあります。敵の攻撃で壊れる時刻、村に入る時刻、主人公の生死はゲームの進行で決まります。主人公の体力と気力は補いません。

```bash
npm run -s capture -- find tools/capture/examples/breach.json --event gateBroken --then invasion --within 6
npm run -s capture -- save breach-moment
npm run -s capture -- compare --angles 8 --frame 0.14
npm run -s capture -- restore breach-moment
npm run -s capture -- preview --event gateBroken --before 0.7 --after 3.5
```

`hurt` は被弾、`down` は主人公が倒れた時点、`death` は死亡が確定した時点です。住民の場合は `residentDown` と `residentDeath` を使います。倒れた後は助かることもあります。誰が誰を起こしたかは `rescue` の `actor` と `target` で確認できます。

## 世界と時刻

|キー|指定の仕方|
|---|---|
|`name`、`duration`|文字・数字・`_`・`-` を使い80文字以内で命名します。場面の長さは1/60秒から600秒までです。|
|`seed`、`birth`|既定値は `12345`、`knight` です。生まれは `lottery` のほか `farmer`、`hunter`、`gatherer`、`carpenter`、`priest`、`apprentice`、`pioneer`、`orphan`、`infected`、`foundling`、`scion` を選べます。|
|`grow`|既定は0です。1〜30で目標の日を指定すると、その日の午前まで世界が進みます。撮影の準備中だけ主人公の体力を補い、村に木・石・食料を足し、夜の敵を決まった乱数で間引きます。住民が変身した人狼は除きます。|
|`resumeVillage`|既定は false です。日をまたいで同じ村を撮るとき、`grow` と一緒に true にすると、育成直後の朝のセーブを読み込んだ時点が出発点になります。初回と再開時の違いは[保存の手順](REFERENCE.md#保存再生撮り直し)で確認してください。|
|`day` または `season`|日付は1から始まります。季節は `spring`、`summer`、`autumn`、`winter` です。季節指定では今の年のその季節の中日に移ります。川の増水・凍結などに反映されます。村の発展や人物の加齢を伴う経過は `grow` か `lapse` で撮ります。|
|`time`|ゲームの時計を `dawn`、`morning`、`noon`、`dusk`、`night` または夜明けからの秒数（0以上600未満）に合わせます。日没は春・秋360秒、夏420秒、冬240秒です。夜に移るときはゲームの日没処理を通します。|
|`light`|描画中だけ時計を置き換えます。指定方法は `time` と同じです。夜の戦闘の明るさを変えるときに使います。|
|`weather`|`clear`、`cloudy`、`rain`、`storm`、`snow`、`fog` から選びます。雪は冬だけで、日付と季節を省略して雪を選ぶと冬になります。雨と嵐は冬以外です。|
|`daysPerSecond`|`preset: "lapse"` の1秒で何日流すかを指定します。既定は2.5日です。資材を足し、ゲームの早送りを使います。人生の出来事や3年の上限で早送りが止まるときは区間を短くします。|
|`place`|`open` の主人公の基準点を `{"x":5500,"y":3400}` のような世界座標か `survey` の ID で指定します。`home` は自宅の集落、`gate` はそこにある最初の門の予定地、`holy` は聖都です。|
|`settlement`、`gate`|集落の番号と、そこにある門の番号を整数で指定します。既定は主人公の所属集落と門0です。建物の ID とは別です。門がまだ建っていない集落を選ぶと、門を壊す操作は失敗します。|
|`inner`|`siege` で門から内側への距離を世界座標で指定します。負数なら門の外です。|

登場人物の位置は世界座標です。敵・人物を建物や水の上に置こうとすると、近くの立てる場所が選ばれます。地図の範囲外や立てる場所がない指定はエラーになります。住民が一人ずつ動くのは主人公の近くです。遠くの生活を映すにはカメラと一緒に主人公を移してください。

## 人物と出来事

### 主人公 `hero`

- `x,y` は絶対位置、`dx,dy` は基準点からのずれ、`facing` は向きです。世界の +X が0度、+Y が90度です。
- `offhand` は `torch` か `shield` です。`gear` は `{"sword":1,"shield":1,"armor":2}` のように武具の段階を指定します。剣と鎧は0〜2、盾は0〜1です。武器は生まれや武具からゲーム側で決まります。
- `hp` は1から本人の最大体力までです。`invincible` は各更新の前後で体力を保ち、`infiniteStamina` はスタミナを補います。攻撃を受けた判定やのけぞりは発生します。
- `mode` は `idle`、`walk`、`guard`、`counter`、`fight`、`archer` から選びます。歩く向きは `move:[1,0]` のように指定します。`guard` は構え続け、`counter` は実際に弾きが成立した直後に `fight` に移ります。盾を装備してください。`fight` は近い敵を追い、三段を狙って攻撃します。弓を引くには `preset: "archer"` で高い所に上がります。
- `parryLead` は敵の攻撃が当たる何秒前に盾を構えるか、`rest` は三段目の後に何秒休むかです。既定はそれぞれ0.1秒と0.45秒です。成功するかは実際の判定によるため、`find` で結果を調べます。

### 敵 `enemies`

```json
{
  "kinds": ["zombie", "skeleton", "zombie", "bloated"],
  "count": 20,
  "distance": 40,
  "columns": 5,
  "step": 14,
  "spread": 12,
  "interval": 0.05,
  "target": "hero"
}
```

- `clearEnemies: true` を場面の直下に置くと、準備時にいた敵が取り除かれ、人狼は元の人物に戻ります。ゲームの通常の出現は続きます。
- `kinds` が順番に繰り返されます。`count` を省くと配列の長さと同じ数です。既定は `zombie` が1体です。一波300体、追加の出現を合わせて500体まで指定できます。
- 種類は `zombie`、`skeleton`、`wraith`、`deadknight`、`bloated`、`banner`、`hanged`、`dog`、`horse`、`cart`、`bell`、`worm`、`beetle`、`armor` です。荷車や弔い鐘にはゲームの規則で引き手や護衛もつきます。決まった位置に並ぶので、周囲に十分な空間を取ります。同じコマに続けて出る屍犬は4体までが1組になり、先頭の位置の周りに散らばります。祭壇の主や人狼などは場所や人物との関係があるため、通常の出現を使います。
- 主人公か `x,y` を起点に、`angle` の方向へ `distance` 離れた所に先頭を置きます。方向を省くと主人公の向きです。1列の人数が `columns`、前後の間隔が `step`、左右の間隔が `spread` です。`facing` は最初に向く方向です。
- 規則的に並びすぎる場合は `"offsets": [[0,5],[-3,-4],[7,0]]` のように、1体ごとに基準点からのずれを `[前後,左右]` で指定します。角度0度なら1つ目は右、2つ目は下が正です。末尾まで来たら先頭から繰り返します。
- `interval` は1体ずつ出現する間隔を秒で指定します。`attackDelay` は攻撃できるようになるまでの待ち時間です。接近は続き、攻撃の間隔を使わない特殊な行動は止まりません。`rise: true` でゲームの起き上がりを使います。`facing` を省くと集落に向いて起き上がります。荷車と弔い鐘に起き上がりは指定できません。
- `target` は `auto`、`hero`、`gate`、`building:番号`、`resident:番号` から初めの標的を選びます。以降はゲームの判断で狙いが変わります。
- 設定で配置した敵を見張りの前線の判断に使うときは `wave` に波の番号を指定します。夜のゲーム内の波は0〜2で、それらと分けるなら `--set '{"enemies":{"wave":4}}'` のように3以上を指定します。荷車の引き手には同じ番号が付き、定位置に留まる弔い鐘と護衛は数えません。ゲームの通常の夜襲も別途発生します。

### 住民 `residents` と建物 `buildings`

どちらも配列です。人物や建物の番号は `inspect --visible` や `survey` の結果で確認します。

- 住民は `{"id":7,"dx":30,"dy":10}` のように移す人を指定するか、`{"job":"farmer","count":2,"dx":-40,"work":"pray"}` のように同じ集落に人を増やします。基準点は主人公です。移す相手は所属する集落の住民を選びます。騎士、倒れた人、旅や運搬中の人、人狼に変身中の人は選べません。聖都では区画と役目が必要なため、`job` での追加はできません。主人公の近くで活動している区画に住む人を `id` で選びます。
- `walkTo:[x,y]` で目的地に向かわせます。`work` は `pray`、`farm`、`build` から選べます。畑仕事と建設には建物の番号を `targetId` で指定します。畑仕事は冬以外に、壊れていない完成済みの畑で行います。村を育てた後に冬に切り替えると、畑への移動と作業はやめ、収穫済みの荷は運び続けます。生活や敵の接近で次の行動が変わります。
- `{"build":"house","op":"plan"}` で用地を選んで建て始め、`{"build":"house","op":"complete"}` で完成した家を置きます。対象は `house`、`storehouse`、`farm`、`palisade`、`stonewall`、`watchtower`、`brazier`、`smithy`、`graveplot` です。
- 既存の建物は `{"id":"gate","op":"damage","amount":10}` のように指定します。`id` は建物の番号か `gate` です。操作や敵の標的に使う `gate` は、その都度選んだ位置の門を探します。建て替え中は完成している木門を、石門が完成した後は石門を選びます。操作には `complete`、`damage`、`break`、`repair`、門の `open` と `close`、篝火や見張り台の `kindle` があります。門の開閉にはゲーム内の時間がかかります。

### 途中の操作 `actions`

場面の開始からの秒数を `at` に指定します。1/60秒単位に丸められ、0なら最初の更新時に実行されます。時刻0の静止画で必要な配置は `hero`、`enemies`、`buildings` で準備します。

```json
[
  { "at": 0, "move": [1, 0] },
  { "at": 0.5, "mode": "counter" },
  { "at": 0.8, "building": { "id": "gate", "op": "break" } },
  { "at": 1.2, "spawn": { "kinds": ["skeleton"], "distance": 50 } }
]
```

`move` と `mode` は次の変更まで続きます。`attack`、`block`、`dodge`、`swap`、`draw` は真偽値、`aim` は世界座標 `[x,y]` で、指定した更新だけの入力です。`spawn` には `enemies` と同じ項目、`building` には `buildings` の1件と同じ項目を渡します。`die: true` では体力を保っていてもその時点でゲームの死亡処理が呼ばれます。自然に起きる死亡を探すときは `die` と `invincible` を外してください。

## 構図と検証

`camera` の位置は `target` または `x,y` です。`target` には `hero`、`battle`、`enemies`、`enemy:番号`、`resident:番号`、`npc:番号`、`building:番号`、`survey` の ID、またはそれらの配列を指定します。`battle` は主人公と近くの敵、`enemies` は群れを追います。探索範囲は `radius`、追従の遅れは秒単位の `lag` です。`frame` は画面の高さに対する騎士の背丈の割合、`angle` は度、`anchor` は左上から画面幅と高さに対する割合で指定します。`fit: true` にすると全員が入るまでカメラが引きます。

```json
{
  "target": "hero",
  "anchor": [0.33, 0.5],
  "angle": 337.5,
  "frame": 0.2,
  "keys": [
    { "time": 2, "target": "battle", "frame": 0.17 },
    { "time": 4, "angle": 367.5, "frame": 0.24 }
  ]
}
```

`keys` の `time` は場面の開始からの秒数です。前の指定を引き継ぎながら次の構図へ滑らかに移ります。開始時の指定を上書きした項目は、元のキーの動きからも外れます。

`expect` では `heroVisible`、`alive`、`minEnemies`、`minHeight`、`maxOffset` を撮影する各コマで判定します。画面内への投影だけでは、木や建物の陰になっているかを断定できません。比較画像でも確認します。`events:["parry","hit"]` や `deathAt:0.8` は撮影区間に対する条件です。撮影の準備中に発生した出来事は含まれません。意図して静止する映像には `allowStatic:true` を指定します。
