# 撮影シーンの一覧と作成方法

起動・撮影・検証の手順は [README](README.md) を参照してください。新しいシーンを作るには [scenes](scenes/) の近い例を複製し、拡張子を除くファイル名と `name` を揃えます。`load` にはリポジトリ直下からの JSON ファイルの相対パスも渡せます。

必須項目は `name` と `duration` です。起動後は `npm run -s capture -- catalog` で敵・建物・職業・装備などの選択肢を確認できます。装備番号には `gear` の装備名一覧のインデックス（0始まり）を使います。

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

- [既存のシーンの条件を変える](#既存のシーンの条件を変える)
- [シーン一覧](#シーン一覧)
- [門を破られる瞬間を撮る](#門を破られる瞬間を撮る)
- [家の垣越しに屍者を迎え撃つ](#家の垣越しに屍者を迎え撃つ)
- [町の跡で主が起きる瞬間を撮る](#町の跡で主が起きる瞬間を撮る)
- [戦闘で倒れてから死亡するまでを追う](#戦闘で倒れてから死亡するまでを追う)
- [住民が残骸を片付ける瞬間を撮る](#住民が残骸を片付ける瞬間を撮る)
- [世界と時刻](#世界と時刻)
- [人物とイベント](#人物とイベント)
- [構図と検証](#構図と検証)

## 既存のシーンの条件を変える

撮影環境を起動し、`--set` に変更する項目だけを渡します。ネストしたオブジェクトは指定したキーだけが変更され、配列は全体が置き換えられます。キーを削除するには `null` を指定します。

```bash
npm run -s capture -- load winter-raid --set '{"hero":{"offhand":"shield"},"enemies":{"count":20}}'
npm run -s capture -- load winter-raid --set '{"season":null,"day":3,"weather":"rain","settlement":5}'
npm run -s capture -- load parry --set '{"hero":{"parryLead":0.1},"enemies":{"distance":34}}'
npm run -s capture -- find --event parry --then hit
npm run -s capture -- compare --angles 8
```

同じ戦闘の画角だけを変えるときは `camera` か `compare` を使います。時刻の違うパリィを比べるときは、`search` で入力条件を変えて探索し、`pick` で候補を選んでから `compare` で構図を比較します。

## シーン一覧

|シーン名|撮影準備と主な設定項目|
|---|---|
|[parry](scenes/parry.json)|門の予定地の外で屍騎士の一撃を待ちます。`hero.parryLead` と `enemies.distance` で盾を構えるタイミングと敵までの距離を調整します。|
|[combo](scenes/combo.json)|屍騎士の背後から屍者も近づきます。パリィに続いて三段とも当たったか `combo3` で確認します。|
|[winter-raid](scenes/winter-raid.json)|雪の夜に別の集落の門を壊し、50体を並べます。`settlement`、`gate`、`inner`、`enemies.columns` で場所と隊列を変えます。|
|[siege](scenes/siege.json)、[clash](scenes/clash.json)、[death](scenes/death.json)|育成済みの村の門で迎え撃ちます。`death` だけは既存の予告編の音に合わせて `actions` で死亡時刻を指定します。|
|[hedge](scenes/hedge.json)|垣の内側で待ち、屍者が垣を破った直後に斬り返します。|
|[archer](scenes/archer.json)|登れる見張り台を探し、なければ石段を探します。矢を補給して登り切ったところから撮影します。`settlement` で集落を絞れます。|
|[holy](scenes/holy.json)、[gallows](scenes/gallows.json)|聖都では大聖堂に寄ります。処刑場では主人公を丘に配置して場所の主の出現を待ちます。|
|[emerge](scenes/emerge.json)、[horde](scenes/horde.json)|墓所では死者が順に起き上がります。石橋は野の穢れの濃さで選び、その土地の群れを対岸に向かわせます。どちらもゲーム内時刻は夜で、照明は夕暮れです。|
|[village](scenes/village.json)、[lapse](scenes/lapse.json)|育成済みの村を歩きます。タイムラプスでは住民の生活を集計値でシミュレーションし、同じ場所を昼の光で映します。|
|[funeral](scenes/funeral.json)|村の墓地に空きがあれば、故人・立ち会う住民・司祭を配置し、埋葬の途中から撮影します。弔いの進行には主人公も集落の近くにいる必要があります。|
|[choose](scenes/choose.json)、[grave](scenes/grave.json)|それぞれ単独で主人公の一生を閉じます。`choose` は後継者の選択画面を映し、`grave` は後継者に交代して前任者を埋葬した後から撮影します。|
|[title](scenes/title.json)|告知動画の題字を映します。|

シーン名でファイルを選びます。初期配置や準備処理が共通のシーンでは同じ `preset` を使います。例えば `clash` のプリセットは `siege` です。`preset` を省略するか `open` にすると、場所と人物を直接指定できます。

`gallows` では場所の主の出現まで2秒、`horde` では群れが歩き始めるまで1秒、準備中にシミュレーションが進みます。準備で日付をまたぐときは `time` を早めます。`enemies` を明示すると、この待機は省略されます。処刑場の主がまだいない状態から撮るには `"enemies":{"count":0}` を指定します。石橋では、土地に合わせて配置された群れに指定した敵が追加されます。

## 門を破られる瞬間を撮る

[breach.json](examples/breach.json) は雪の夜に50体の死者が閉じた木門を襲う例です。撮影前に門に260のダメージを与え、耐久を20に減らしています。門が壊れる時刻、敵が村に入る時刻、主人公の生死はゲームの進行で決まります。主人公の体力と気力は補充されません。

```bash
npm run -s capture -- find tools/capture/examples/breach.json --event gateBroken --then invasion --within 6
npm run -s capture -- save breach-moment
npm run -s capture -- compare --angles 8 --frame 0.14
npm run -s capture -- restore breach-moment
npm run -s capture -- preview --event gateBroken --before 0.7 --after 5
npm run -s capture -- find --event death --max-ms 120000
```

最後の `find` では、門の試写が終わった後も含めて、シーンの18秒間で死亡が確定する時刻を探します。区間内に見つからなければ、`find --event death --seconds 28` のように探索時間を延ばせます。先に `down` と `rescue` も確認すると、味方に助け起こされた場合と区別できます。

死亡が見つかったら、次の例でその瞬間を16方向から比較します。門を追うキーフレームを `--keys '[]'` で解除し、主人公の手前に敵が重ならない角度を探します。試写では90度を選びました。死亡した瞬間は松明が消え、主人公付近の明暗差が小さいという警告が出ました。門の輪郭や村の明かりが残っているか、映像で確認します。

```bash
npm run -s capture -- compare --event death --angles 16 --target hero --frame 0.243 --anchor '[0.5,0.56]' --keys '[]' --lag 0 --size 480x270 --columns 4 --expect '{"unobstructed":"upper","maxEnemyOverlap":0,"heroVisible":true}'
npm run -s capture -- preview --event death --before 1.3 --after 1 --target hero --frame 0.29 --angle 90 --anchor '[0.5,0.5]' --lag 0.12 --keys '[]' --expect '{"events":["death"],"maxEnemyOverlap":0}'
```

`hurt` は被弾、`down` は主人公が倒れた時点、`death` は死亡が確定した時点のイベントです。住民の場合は `residentDown` と `residentDeath` を使います。倒れた後は助かることもあります。誰が誰を起こしたかは `rescue` の `actor` と `target` で確認できます。

## 家の垣越しに屍者を迎え撃つ

[hedge.json](scenes/hedge.json) は集落2で家63に垣を立て、撮影前に残り耐久を1にします。ゲーム内時刻は昼、照明は夕暮れです。最初の攻撃で壊れるか、0.8秒で振った剣が当たるかを確認します。撮影時に建てた垣には `as` で `yard` と名付けました。建物の ID が変わっても、ダメージの指定、屍者の攻撃対象、カメラの焦点に `built:yard` を使えます。家の位置が変わった場合は、[下見](CAMERA.md#場所の下見)で座標を確認して立ち位置を更新します。

```bash
npm run -s capture -- find hedge --event buildingBroken --then hit --within 1
npm run -s capture -- compare --time 0.58 --angles 8 --expect '{"unobstructed":"upper","minEnemies":1,"maxEnemyOverlap":0}'
npm run -s capture -- preview --event buildingBroken --before 0.7 --after 1.1 --expect '{"events":["buildingBroken","hit"]}'
```

### 槍を持つ見張りを主人公にする

[槍で垣越しに突く例](examples/spear.json) では、最初の世界で見張りの候補を調べ、`hero.residentId` に56を指定しました。主人公役は住民56に交代し、前の騎士は NPC になります。複数のシードや育成後の村を使うときは、同じ `seed`、`birth`、`grow` で配置前の世界を読み込み、`cast[].id` を選び直します。人物の交代で建物や敵の ID も変わることがあります。

```bash
npm run -s capture -- load --seed 12345
npm run -s capture -- inspect --job watchman --limit 4
npm run -s capture -- load tools/capture/examples/spear.json
npm run -s capture -- inspect --target hero
npm run -s capture -- find --event hit --seconds 1.5
npm run -s capture -- inspect --target built:yard
npm run -s capture -- preview --event hit --before 0.3 --after 1.1 --speed 0.5
```

`hero.weapon` が `spear` か、命中した時点で垣の `subject.hp` が最大値のままかを確認します。武器の種類は交代先の年齢・職業・装備で決まります。見張りでも剣を持つと剣が優先されます。

## 町の跡で主が起きる瞬間を撮る

[飢えの獣](examples/famished.json)を撮るには、主人公に松明を持たせ、南から穢れの元に近づけます。主の配置と、主人公に気づく時刻はゲームの処理で決まります。

```bash
npm run -s capture -- load tools/capture/examples/famished.json
npm run -s capture -- survey --kind famished --thumbnails
npm run -s capture -- find --event lordAwake --kind famished
npm run -s capture -- events --event spawn --kind sourcelord
```

シード12345の例では、獣は最初の更新で現れ、1.40秒に骸から顔を上げました。獣の番号は `found.actor`、時刻は `found.time` で確認します。次の例の番号と時刻は結果に合わせて変更してください。

```bash
npm run -s capture -- compare --time 1.44 --angles 8 --expect '{"heroVisible":true,"clearSubject":"enemy:1244","minSubjectMargin":0.012,"unobstructed":"upper"}'
npm run -s capture -- preview --event lordAwake --before 0.73 --after 2.63 --expect '{"heroVisible":true,"eventInFrame":true,"events":["lordAwake"]}'
```

[疫病の塊](examples/plague.json)では西から近づきます。こちらは亡骸の山から主が起きるまで `enemy:番号` が存在しないため、出現前も映す動画では `clearSubject` を外します。

```bash
npm run -s capture -- find tools/capture/examples/plague.json --event lordAwake --kind plague
npm run -s capture -- preview --event lordAwake --before 0.73 --after 2.63 --expect '{"heroVisible":true,"eventInFrame":true,"events":["lordAwake"]}'
```

主が起きなければ `inspect --target hero` で進路を確認し、`hero.dx,dy` や `actions` の移動方向を変えます。シードによっては、同じ方向から進むと壁に阻まれます。

## 戦闘で倒れてから死亡するまでを追う

50体の夜襲では、倒れた主人公が敵の群れに隠れることがあります。[last-duel.json](examples/last-duel.json) では初期体力を5にして屍騎士1体と戦います。死亡時刻は指定せず、敵の攻撃で倒れた後に死亡したかを調べます。

```bash
npm run -s capture -- find tools/capture/examples/last-duel.json --event down --then death --within 4
npm run -s capture -- compare --event death --angles 8
npm run -s capture -- preview --event death --before 2.8 --after 1.2
```

## 住民が残骸を片付ける瞬間を撮る

最初の集落に採集人を2人追加し、ゲームの住民 AI に片付けを任せます。描画せずに最大180秒進めて、最初に撤去された残骸を探します。

```bash
npm run -s capture -- load --seed 12345 --set '{"name":"rebuilding","time":24,"weather":"clear","duration":180,"clearEnemies":true,"residents":[{"job":"gatherer","count":2,"dx":16}]}'
npm run -s capture -- find --event remnantCleared --seconds 180 --max-ms 180000
```

`--seconds` はゲームを進める秒数、`--max-ms` は探索に使う実時間の上限です。時間切れ（`timedOut: true`）なら、`endTick` でどこまで進んだかを確認し、実時間の上限を延ばして再試行します。`endTick: 10800` で時間切れにならず、撤去が0件なら、180秒間に該当するイベントがありませんでした。住民の人数や職業を変えて試します。

`found.kind` で撤去された物を確認し、`found.x` と `found.y` にカメラを固定します。セーブ形式101と102では28.15秒後に `deadstock`（死んだ家畜）が片付きます。シードやゲームのバージョンを変えると最初に見つかる残骸も変わるので、座標は検索結果に合わせてください。

```bash
npm run -s capture -- camera --x 5614.53 --y 3299.57 --frame 0.23 --angle 112.5
npm run -s capture -- preview --event remnantCleared --before 2.2 --after 1 --expect '{"events":["remnantCleared"]}'
```

## 世界と時刻

|キー|設定方法|
|---|---|
|`name`、`duration`|シーン名には文字・数字・`_`・`-` を使い、80文字以内にします。シーンの長さは1/60秒から600秒までです。|
|`seed`、`birth`|デフォルトは `12345`、`knight` です。生まれは `lottery` のほか `farmer`、`hunter`、`gatherer`、`carpenter`、`priest`、`apprentice`、`pioneer`、`orphan`、`infected`、`foundling`、`scion` を選べます。|
|`grow`|デフォルトは0です。1〜30で目標日を指定すると、その日の午前までシミュレーションが進みます。育成中だけ主人公の体力と村の木・石・食料が補充され、固定シードの乱数で夜の敵が間引かれます。住民が変身した人狼は間引きの対象外です。|
|`resumeVillage`|デフォルトは false です。育成済みの村を次のセッションでも使うときは `grow` と一緒に true を指定します。育成直後の朝のセーブデータをロードした時点から再開されます。初回と再開時の違いは [保存の手順](REFERENCE.md#保存再生撮り直し) を参照してください。|
|`day` または `season`|日付は1から始まります。季節は `spring`、`summer`、`autumn`、`winter` です。季節指定では現在の年のその季節の中日が設定され、川の増水や凍結に反映されます。村の発展や人物の加齢を伴う時間経過は `grow` か `lapse` で撮ります。|
|`time`|ゲーム内時刻を `dawn`、`morning`、`noon`、`dusk`、`night` または夜明けからの秒数（0以上600未満）で指定します。日没は春・秋360秒、夏420秒、冬240秒です。夜への切り替え時にゲームの日没処理が実行されます。|
|`light`|描画時のみ時刻が上書きされます。指定方法は `time` と同じです。夜の戦闘の明るさを変えるときに使います。|
|`weather`|`clear`、`cloudy`、`rain`、`storm`、`snow`、`fog` から選びます。雪は冬だけで、日付と季節を省略して雪を選ぶと冬になります。雨と嵐は冬以外です。|
|`daysPerSecond`|`preset: "lapse"` の1秒で何日進めるかを指定します。デフォルトは2.5日です。資材が追加され、ゲームの早送り処理が使われます。人生のイベントや3年の上限で早送りが止まるときは区間を短くします。|
|`place`|`open` の主人公の基準点を `{"x":5500,"y":3400}` のようなワールド座標か `survey` の ID で指定します。`home` は自宅の集落、`gate` はそこにある最初の門の予定地、`holy` は聖都です。|
|`settlement`、`gate`|集落 ID とその集落内の門のインデックスを整数で指定します。デフォルトは主人公の所属集落と門0です。建物 ID とは別です。門がまだ建っていない集落を選ぶと、門を壊す操作は失敗します。|
|`inner`|`siege` で門から内側への距離をワールド座標で指定します。負数なら門の外です。|

登場人物の位置はワールド座標です。建物や水の上に敵や人物を配置しようとすると、近くの立てる場所が選ばれます。地図の範囲外や立てる場所がない指定はエラーになります。住民が個別にシミュレーションされるのは主人公の近くです。遠くの住民の日常を映すには、カメラと一緒に主人公も移動させます。

## 人物とイベント

### 主人公 `hero`

- `x,y` は絶対位置、`dx,dy` は基準点からのオフセット、`facing` は向きです。ワールド座標の +X が0度、+Y が90度です。
- `residentId` は `inspect --job 職業` で探した既存の住民の ID です。プリセットを省くか、`open` または `siege` を使います。聖都と滅んだ集落を除き、成人の住民から選びます。主人公や騎士、倒れた人、旅や運搬の途中の人、変身中の人狼は選べません。
- `offhand` は `torch` か `shield` です。`gear` は `{"sword":1,"shield":1,"armor":2}` のように武具の段階を指定します。剣と鎧は0〜2、盾は0〜1です。武器は生まれや武具に応じてゲーム側で決まります。
- `hp` は1から本人の最大体力までです。`invincible` では各更新の前後で体力が維持され、`infiniteStamina` ではスタミナが補充されます。被弾判定やのけぞりは発生します。
- `mode` は `idle`、`walk`、`guard`、`counter`、`fight`、`archer` から選びます。移動方向は `move:[1,0]` のように指定します。`guard` は構え続け、`counter` はパリィ成功直後に `fight` に切り替わります。盾を装備してください。`fight` は近い敵を追い、三連撃を狙って攻撃します。弓を引くには `preset: "archer"` で高い所に上がります。
- `parryLead` は近くの敵の攻撃まで残り何秒以内に盾を構えるかを指定します。デフォルトは0.1秒です。`fight` と `counter` で0を指定すると自動では盾を構えません。`rest` は三段目の後に休む秒数で、デフォルトは0.45秒です。パリィの成否はゲーム内の判定で決まるので、`find` で結果を調べます。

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

- `clearEnemies: true` をシーンのトップレベルに指定すると、準備時点の敵が削除され、人狼は元の人物に戻ります。ゲーム内での通常の出現は続きます。
- `kinds` の指定順に繰り返して配置されます。`count` を省くと配列の長さと同じ数です。デフォルトは `zombie` が1体です。一波300体、追加の出現を合わせて500体まで指定できます。
- 種類は `zombie`、`skeleton`、`wraith`、`deadknight`、`bloated`、`banner`、`hanged`、`dog`、`horse`、`cart`、`bell`、`worm`、`beetle`、`armor` です。荷車や弔い鐘にはゲームのルールに従って引き手や護衛も付きます。配置が決まっているので周囲に空間を確保します。同じフレームに続けて出る屍犬は4体までが1組になり、先頭の位置の周りに散らばります。祭壇の主や人狼などは場所や人物と関連付けられているため、通常の出現処理を使います。
- 主人公か `x,y` を起点に、`angle` の方向へ `distance` 離れた所に先頭を置きます。方向を省くと主人公の向きです。1列の人数が `columns`、前後の間隔が `step`、左右の間隔が `spread` です。`facing` は最初に向く方向です。
- 隊列が規則的すぎるときは `"offsets": [[0,5],[-3,-4],[7,0]]` のように、1体ごとに基準点からのオフセットを `[前後,左右]` で指定します。角度0度では1つ目は右、2つ目は下が正です。配列の末尾まで来たら先頭から繰り返されます。
- `interval` は1体ずつ出現する間隔（秒）、`attackDelay` は攻撃できるようになるまでの待ち時間です。接近は続き、攻撃間隔を使わない特殊な行動は止まりません。`rise: true` でゲームの起き上がり動作を使います。`facing` を省くと集落に向いて起き上がります。荷車と弔い鐘に起き上がりは指定できません。
- `target` で最初の標的を `auto`、`hero`、`gate`、`building:番号`、`resident:番号` から選びます。その後はゲーム内の AI の判断で標的が変わります。
- 配置した敵を見張りの前線の判定に含めるときは `wave` に波の番号を指定します。ゲーム内の夜襲は0〜2です。通常の夜襲と分ける場合は `--set '{"enemies":{"wave":4}}'` のように3以上を指定します。荷車の引き手には同じ番号が付き、定位置に留まる弔い鐘と護衛は集計されません。通常の夜襲も別途発生します。

### 住民 `residents` と建物 `buildings`

どちらも配列です。人物 ID と建物 ID は `inspect --visible` や `survey` の結果で確認します。

- `{"id":7,"dx":30,"dy":10}` で既存の住民を移動させるか、`{"job":"farmer","count":2,"dx":-40,"work":"pray"}` で同じ集落に住民を追加します。基準点は主人公です。移動対象は指定した集落の住民から選びます。騎士、倒れた人、旅や運搬中の人、人狼に変身中の人は選べません。聖都では区画と役目が必要なため、`job` での追加はできません。主人公の近くで活動中の区画に住む人を `id` で選びます。
- `walkTo:[x,y]` で目的地に向かわせます。`work` は `pray`、`farm`、`build` から選びます。畑仕事と建設では建物 ID を `targetId` で指定します。畑仕事には冬以外の季節に、壊れていない完成済みの畑を指定します。村の育成後に冬に切り替えると、畑への移動と作業は中断され、収穫済みの荷の運搬は続きます。生活や敵の接近で次の行動が変わります。
- `{"build":"house","op":"plan"}` で用地を選んで建て始め、`{"build":"house","op":"complete"}` で完成した家を置きます。対象は `house`、`storehouse`、`farm`、`hedge`、`palisade`、`stonewall`、`watchtower`、`brazier`、`smithy`、`graveplot` です。
- `{"build":"palisade","op":"complete","untilGate":true}` は、指定した `gate` に門ができるまでゲームの順序で柵を建てます。既に木門か石門があればそれを使い、建設中なら完成させます。壊れた門は `repair` で先に直します。柵を広げている間は未建設の門を指定できません。[門がない村の夜襲](CAMERA.md#いくつかの村で夜襲を比べる)も撮れます。
- 柵で囲わない小さな村を `settlement` で選び、`{"build":"hedge","op":"complete"}` で垣を立てます。完成済みの家が建設順に調べられ、北側の菜園に空きがある最初の家に垣が立ちます。計画だけなら `op` を `plan` にし、完成・破壊・修理には垣の建物 ID を指定します。村に柵や石壁を立てると垣は取り払われます。
- `{"build":"hedge","as":"yard","op":"complete"}` で建てた垣を `built:yard` として参照できます。`as` には40文字以内の文字・数字・`_`・`-` を使い、シーン内で一意にします。建てた後は `{"id":"built:yard","op":"repair"}` のように操作できます。住民の作業の `targetId`、敵やカメラの `target`、`inspect --target` にも使えます。撤去後に同じ種類の建物が立っても、参照先は切り替わりません。
- 既存の建物は `{"id":"gate","op":"damage","amount":10}` のように指定します。`id` は建物 ID か `gate` です。操作や敵の標的に使う `gate` では、選んだ位置の門が毎回検索されます。建て替え中は完成済みの木門、石門の完成後は石門が選ばれます。操作には `complete`、`damage`、`break`、`repair`、門の `open` と `close`、篝火や見張り台の `kindle` があります。門の開閉にはゲーム内の時間がかかります。
- `survey --kind wallstub` で町の壁の残りを探せます。`inspect --target building:番号` で `broken` が false の間は、損傷を与えたり修理したりできます。一度崩れた壁は修理できず、次の夜明けに消えます。

### シーン途中の操作 `actions`

シーン開始からの秒数を `at` に指定します。時刻は1/60秒単位に丸められ、0なら最初の更新時に実行されます。時刻0の静止画に必要な配置は `hero`、`enemies`、`buildings` で準備します。

```json
[
  { "at": 0, "move": [1, 0] },
  { "at": 0.5, "mode": "counter" },
  { "at": 0.8, "building": { "id": "gate", "op": "break" } },
  { "at": 1.2, "spawn": { "kinds": ["skeleton"], "distance": 50 } }
]
```

`move` と `mode` は次の変更まで有効です。`attack`、`block`、`dodge`、`swap`、`draw` は真偽値、`aim` はワールド座標 `[x,y]` で指定し、その更新にだけ適用されます。`spawn` には `enemies` と同じ項目、`building` には `buildings` の1件と同じ項目を渡します。`die: true` では体力が残っていても指定時刻にゲームの死亡処理が呼ばれます。自然に発生する死亡を探すときは `die` と `invincible` を外します。

## 構図と検証

`camera` の焦点は `target` または `x,y` で指定します。`target` には `hero`、`battle`、`enemies`、`enemy:番号`、`resident:番号`、`npc:番号`、`building:番号`、`built:名前`、`survey` の ID、またはそれらの配列を使えます。`battle` は主人公と近くの敵、`enemies` は群れに追従します。検索半径は `radius`、追従の遅延は秒単位の `lag` です。`frame` は画面の高さに対する騎士の背丈の割合、`angle` は度、`anchor` は左上から画面幅と高さに対する比率で指定します。`fit: true` では全員が収まるようにズームアウトされます。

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

`keys` の `time` はシーン開始からの秒数です。前のキーフレームの設定を引き継ぎ、次の構図まで滑らかに補間されます。開始時の設定を上書きすると、その項目は元のキーフレーム全体でも固定されます。

`expect` の `heroVisible`、`alive`、`minEnemies`、`minHeight`、`maxOffset` は撮影する各フレームで検証されます。`maxEnemyOverlap` に0以上の整数を指定すると、主人公が画面内にいて、手前に重なる敵の推定数がその値以下かも検証されます。画面内への投影だけでは木や建物による遮蔽を断定できないので、比較画像でも確認します。`events:["parry","hit"]` や `deathAt:0.8` は撮影区間全体に対する条件です。撮影準備中のイベントは含まれません。意図的に静止させる映像には `allowStatic:true` を指定します。
