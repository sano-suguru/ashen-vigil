// 夜の頼まれ事：土地の人が名を挙げる一人を、その土地の夜に探して倒す。昼に歩いた土地へ、違う顔の夜に入る理由にする。
import type { TalkLine } from './story';

/** at は土地の部屋の名、by は頼む人、traits は二つ。place は地図に書く居場所。 */
export interface Hunt { id: string; clue: string; name: string; by: string; land: string; at: string; place: string; kind: string; find: readonly [string, string]; traits: readonly [string, string]; with: readonly string[]; ask: readonly string[]; paid: readonly string[]; give: string }
export const HUNTS: readonly Hunt[] = [
  { id: 'nolantern', clue: '夜番が手を振る。呼ばれたら背を向けるか、懐へ入る。',
    find: ['nightwatch', 'double'], name: '灯を持たない夜番', by: 'lookout', land: 'field', at: 'cross', place: '街道の辻', kind: 'wraith', traits: ['swift', 'calling'], with: ['wraith', 'wraith', 'wraith'], ask: ['街道の辻に、灯を持たない人が立つの。夜だけ。', '毎晩、こっちへ手を振る。', '……一度、振り返した。'], paid: ['昨日は、誰も振らなかった。', '夜って、こんなに長かったっけ。'], give: 'heirloom' },
  { id: 'mule', clue: '馬が落とした荷を踏む。革紐が張っているうちに。',
    find: ['trail', 'wallop'], name: '荷を降ろさない馬', by: 'broker', land: 'field', at: 'plain', place: '北の野', kind: 'horse', traits: ['hard', 'swift'], with: ['horse', 'skeleton', 'skeleton', 'skeleton', 'archer'], ask: ['夜の野を、馬が一頭、まだ荷を運んでる。', '荷はうちの品だ。……うちの品に、なるはずだった。'], paid: ['荷は。……空？', 'じゃあ、空の目方で払う。'], give: 'dust:40 iron:12' },
  { id: 'scales', clue: '二枚の秤皿。重い方に分銅が落ちる。屍騎士も一人に数える。',
    find: ['load', 'disarm'], name: '秤の男', by: 'broker', land: 'field', at: 'ford', place: '浅瀬', kind: 'deadknight', traits: ['warded', 'drinking'], with: ['deadknight', 'skeleton', 'skeleton', 'skeleton'], ask: ['浅瀬に、夜だけ目方を量る男が出る。', '足りないと、足りない分だけ取る。腕とか。'], paid: ['分銅を見せろ。……軽いな。', 'うちのと、同じ職人だ。'], give: 'unique' },
  { id: 'suitor', clue: '白い花冠を間に挟むと、婿は剣を下ろす。花の下で鎧が鳴る。',
    find: ['second', 'stitch'], name: '三度目の婿', by: 'widow', land: 'field', at: 'mill', place: '風車小屋の跡', kind: 'armor', traits: ['hard', 'unquiet'], with: ['zombie', 'zombie', 'hanged', 'hanged'], ask: ['風車のところに、夜、鎧の人が来るの。', 'わたしを呼ぶ。名前は、合ってる。'], paid: ['起き上がった？　倒した後に？', '……そういう人だった。'], give: 'heirloom' },
  { id: 'floater', clue: '沈めた石が回る。縄の内へ飛び込むか、男を押して崩す。',
    find: ['slip', 'rewind'], name: '沈まない男', by: 'sinker', land: 'marsh', at: 'flat', place: '南の泥の原', kind: 'bloated', traits: ['rotting', 'unquiet'], with: ['zombie', 'zombie', 'zombie', 'zombie', 'bloated'], ask: ['三度沈めて、三度浮いた男がいる。', '石が軽いのではない。南の泥の原だ。夜に歩く。'], paid: ['もう浮かないか。', 'なら、石は返してもらう。まだ使う。'], give: 'rite:resist:3' },
  { id: 'caller', clue: '札が白くなったら鐘がやむまで歩かない。足音が返事になる。',
    find: ['belfry', 'mourner'], name: '名を呼ぶ者', by: 'sinker', land: 'marsh', at: 'graves', place: '森の墓地', kind: 'bell', traits: ['warded', 'rotting'], with: ['wraith', 'wraith', 'hanged', 'hanged', 'hanged'], ask: ['森の墓地で、夜、名を呼ぶ者がいる。', '沈めた者の名だ。わたしが、呼ばなかった名だ。'], paid: ['最後に、誰の名を呼んだ。', '……言わなくていい。'], give: 'taint' },
  { id: 'greateel', clue: '大鰻が身を固めたら、白く光る背を叩く。間に合わなければ横へ。',
    find: ['conduit', 'snatch'], name: '水門の大鰻', by: 'eelwife', land: 'marsh', at: 'sluice', place: '水門', kind: 'eel', traits: ['swift', 'drinking'], with: ['worm', 'leech', 'leech'], ask: ['水門の下に、大きいのがいる。夜に上がる。', '売り物にはしないよ。腹の中身が、多すぎるから。'], paid: ['腹、開けた？', '靴が片方。……大人の。うん。ならいい。'], give: 'unique' },
  { id: 'doghusband', clue: '人狼が地面に鼻を寄せた。遠吠えが聞こえたら足跡から離れる。',
    find: ['hound', 'pursuit'], name: '首輪を外した犬', by: 'eelwife', land: 'marsh', at: 'hollow', place: '森の窪地', kind: 'werewolf', traits: ['swift', 'rotting'], with: ['dog', 'dog', 'dog', 'dog'], ask: ['森の窪地に、二本足で立つ犬がいる。', '前は、うちの戸の前で寝てた。', '……犬は、飼ってなかったんだけど。'], paid: ['戸の前、静かになった。', '静かだと、かえって起きるね。'], give: 'heirloom' },
  { id: 'twentieth', clue: '油に沿って火が走る。逃げる先を塞げば、男は転ぶ。',
    find: ['echo', 'quarry'], name: '二十人目', by: 'foreman', land: 'high', at: 'mine', place: '坑口', kind: 'armor', traits: ['burning', 'hard'], with: ['zombie', 'zombie', 'zombie', 'armor'], ask: ['中は十九人だ。夜に数えると、二十の日がある。', '坑口から出て行く方を、追ってくれ。'], paid: ['十九だ。昨夜も数えた。', '……誰の顔も、見ずに数えた。'], give: 'iron:40 stone:30' },
  { id: 'hammerer', clue: '鎚が鳴ったら火花が消える前に打ち返す。地鳴りが止まる。',
    find: ['gong', 'quake'], name: '夜通し打つ者', by: 'foreman', land: 'high', at: 'kiln', place: '窯の跡', kind: 'deadknight', traits: ['warded', 'swift'], with: ['deadknight', 'skeleton', 'skeleton', 'archer', 'archer'], ask: ['窯の跡で、夜通し鎚の音がする。', '下の者が、合わせて打ち始めた。止めてくれ。'], paid: ['音は止んだ。', '下の者は、まだ打ってる。'], give: 'unique' },
  { id: 'birdwife', clue: '両翼から火が落ちる。羽根の赤い鴉を落とせば女も崩れる。',
    find: ['fork', 'brand'], name: '鳥を連れた女', by: 'cook', land: 'high', at: 'pyres', place: '焼き場', kind: 'wraith', traits: ['calling', 'burning'], with: ['crow', 'crow', 'crow', 'crow', 'crow', 'crow', 'wraith'], ask: ['焼き場に鳥がいるって、見に行った子がいてね。', '帰ってきたのは、鳥だけだった。'], paid: ['その子の分の鍋、もう洗っちゃった。', '……鳥は、おいしくなかったよ。'], give: 'heirloom' },
  { id: 'potwatcher', clue: '人狼が顔を突っ込んだら、回避で鍋を蹴倒す。吸血が止まる。',
    find: ['bite', 'pawned'], name: '鍋を覗く者', by: 'cook', land: 'high', at: 'ledge', place: '崖の棚道', kind: 'werewolf', traits: ['drinking', 'unquiet'], with: ['werewolf', 'dog', 'dog', 'dog'], ask: ['夜になると、煙穴から鍋を覗くやつがいる。', '崖の棚道から来るの。よだれが、鍋に入る。'], paid: ['味、変わったって言われた。', '前の方が、よかったって。'], give: 'rite:hp:25' },
  { id: 'queue', clue: '赤い札が先頭に届くと列が延びる。受け手を倒すか押し出す。',
    find: ['drill', 'spit'], name: '列の最後尾', by: 'warder', land: 'city', at: 'outer', place: '門の外の野営', kind: 'bloated', traits: ['rotting', 'warded'], with: ['zombie', 'zombie', 'zombie', 'zombie', 'zombie', 'zombie', 'zombie', 'bloated'], ask: ['夜になると、門の外で列が動く。', '前へ進んでいるなら、いい。', '最後尾が、増えているのだ。'], paid: ['列は、短くなったか。', '……そうか。記録では、初めから短かった。'], give: 'dust:60 iron:30' },
  { id: 'knocker', clue: '二度目の音で門が閉まる。扉を挟んで立てば騎士は蘇らない。',
    find: ['gatewall', 'batter'], name: '門を叩く騎士', by: 'warder', land: 'city', at: 'knights', place: '騎士の区画', kind: 'deadknight', traits: ['hard', 'unquiet'], with: ['deadknight', 'deadknight', 'archer', 'archer'], ask: ['夜毎、内側から門を叩く騎士がいる。', '開けろとは言わない。閉めろ、と言う。'], paid: ['静かだ。', '……閉まっているよな。誰か、確かめたか。'], give: 'unique' },
  { id: 'baker', clue: '骨から死体へ火が移る。先に死体を使えば火は途切れる。',
    find: ['furnace', 'flame'], name: '火を落とさない焼き手', by: 'warder', land: 'city', at: 'bakers', place: '竈の区画', kind: 'armor', traits: ['burning', 'calling'], with: ['armor', 'zombie', 'zombie', 'zombie', 'zombie'], ask: ['竈の区画で、夜に煙が上がる。', '粉は、とうに尽きた。何を焼いているかは、書かない。'], paid: ['煙は止んだな。', '匂いは、まだする。'], give: 'heirloom' },
  { id: 'witness', clue: '水面の目が一撃を返す。水の外から崩すか、追手を水へ誘う。',
    find: ['reflect', 'watcher'], name: '見ていた者', by: 'warder', land: 'city', at: 'canal', place: '運河', kind: 'wraith', traits: ['swift', 'drinking'], with: ['wraith', 'wraith', 'wraith', 'hanged', 'hanged', 'hanged'], ask: ['運河に、夜だけ立つ女がいる。', 'わたしが何かを捨てるのを、見たと言う。', '捨てていない。だから、いるはずがない。'], paid: ['何か、言っていたか。', '……答えなくていい。記録しない。'], give: 'unique' },
];

/** 頼む人の言葉。前の頼みを片づけると、次を口にする。 */
export function huntTalk(by: string): TalkLine[] {
  return HUNTS.filter((h) => h.by === by).flatMap((h, i, l) => [
    { ...(i ? { when: `said:paid-${l[i - 1].id}` } : {}), once: `hunt-${h.id}`, lines: h.ask, give: `flag:hunt:${h.id}` },
    { when: `won:hunt/${h.id}`, once: `paid-${h.id}`, lines: h.paid, give: h.give },
  ]);
}
