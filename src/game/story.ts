// 物語の文。語り口の決まりは設計書「語り口」「ゲーム内の言葉」。
// 一つの歴史：聖都の大聖堂は、滅びを止めるため、一人の番人を弔わずに門へ据えた。眠らせない業は番人から死者すべてへ移り、
// 誰も眠れなくなった。聖堂の者たちはその古い習わしの切れ端だけを知っていて、くじで選んだ者を、弔わずに門へ置いた。
export const NOTES: Record<string, { title: string; text: string }> = {
  'gallows-road': { title: '荷車の札', text: '「見物は一人一枚。子どもは半分。\n　雨の日も執り行う。」\n\n裏に、別の手で。\n「列が減らない。」' },
  'field-farm': { title: '戸口の板書き', text: '「麦は刈った。\n　牛は放した。\n　父は納屋に入れて、外から閉めた。」' },
  'field-cross': { title: '道しるべ', text: '東　大橋　通行料は死者も同じ\n北　丘（執行の日のみ）\n\n「聖都」の字だけ、削り取られている。' },
  'barrow-name': { title: '塚の石', text: '「ここに七人。\n　八人目は、門へ。」\n\n墓が一つ足りない。\n数え間違いではなさそうだ。' },
  'fort-order': { title: '守備長の命令書', text: '一、三つの火が揃うまで、門を開けてはならない。\n二、叫び声は、命令ではない。\n三、内側からの叫び声も、同じとする。' },
  'fort-wall': { title: '壁の傷', text: '縦の傷が四十一本。\n四十二本目は、途中で折れた爪が残っている。' },
  'swords-list': { title: '従軍司祭の帳面', text: '「弔いの言葉は、一人につき三行。\n　昼には一行にした。\n　夕方には、剣を立てるだけにした。」' },
  'swords-letter': { title: '濡れた手紙', text: '「勝ったら帰る。負けても帰る。\n　戸は、開けておいてくれ。」' },
  'bridge-toll': { title: '橋の通行料', text: '人　二枚\n馬　四枚\n荷車　八枚\n棺　無料（戻りは二枚）' },
  'bridge-fire': { title: '焦げた誓文', text: '「渡し終えたら、火をかけよ。」\n\n署名は二つ。\n片方の日付が、一日早い。' },
  'gallows-pit': { title: '名のない墓', text: '首と体の数が合わない。\n合わせた跡が、何度もある。\n\n途中でやめたらしい。' },
};
/**
 * 言葉の一つ。when・unless は印の名前（空白で区切って、すべて）。give は言い終えた時に渡る物：
 * 'skill:技' 'join:人' 'mod' 'taint' 'unique' 'rite:能力:値' 'iron:10'（素材）'flag:印' を空白で並べる。
 */
export interface TalkLine { when?: string; unless?: string; once?: string; lines: readonly string[]; give?: string; choose?: readonly { label: string; give?: string; lines: readonly string[] }[] }
export const PEOPLE: Record<string, { name: string; look: number; talk: readonly TalkLine[] }> = {
  smith: { name: '鍛冶屋ゴットリープ', look: 2, talk: [
    { once: 'smith0', lines: ['……立ったか。', '炉を置く場所を決めてくれ。石と木と、鉄が少し。', '礼はいらん。使えるうちは、使う。'] },
    { unless: 'built:smithy', lines: ['炉がなければ、わしはただの年寄りだ。'] },
    { when: 'slain:headsman', once: 'smith1', lines: ['あの斧は、うちで研いだ。', '……何度も研いだ。'] },
    { lines: ['手を見せろ。……いや、冷たいな。いい。', '鉄は残っているうちに使え。', '用があるなら炉の方で聞く。'] },
  ] },
  herbalist: { name: '薬師マルタ', look: 5, talk: [
    { once: 'herb0', lines: ['痛みはあるの？　……そう、あるの。', '死んだ人用の薬なんて、教わってないんだけど。', '台を作ってくれたら、効く方を渡す。'] },
    { when: 'slain:plague', once: 'herb1', lines: ['宿で、嘴の面をつけた人を見なかった？', '……見てないならいい。師匠じゃないから。'] },
    { lines: ['苦い方が効くって言うけど、あれは嘘。', '脈は、取らないことにする。', 'ちゃんと飲んで。瓶は返して。'] },
  ] },
  lookout: { name: '見張りのイルゼ', look: 4, talk: [
    { once: 'look0', lines: ['うわ。……ごめん。起きるとは聞いてた。', '日が暮れたら道の先を見るの。三日もすれば、まとまって来る。', '来たら、灯を消させないで。灯が消えると、みんな外へ出たがるから。'] },
    { lines: ['道は三つ。来るのは、たいてい暗くなってから。', '灯のそばで待つなら、起きてて。私も起きてる。'] },
  ] },
  priest: { name: '助祭オーレン', look: 6, talk: [
    { once: 'priest0', lines: ['門の具合は、いかがですか。', '……いえ。棺のことです。', '倒れたら、またあそこです。装備はそのまま。荷だけ、落としてきます。'] },
    { when: 'slain:rider', once: 'priest1', lines: ['くじは、公平でした。', '……何の話か、と聞かれないんですね。'] },
    { when: 'slain:lampkeeper', once: 'priest2', lines: ['古い書き付けに、一行だけありました。「最後の者は埋めるな」と。', '続きの頁は、わたしが破ったのではありません。'] },
    { when: 'slain:manor', once: 'priest3', lines: ['棺に入れる時、手が温かかったと、マルタは言いました。', '冬でしたから。……わたしの手が、冷えていたので。'] },
    { lines: ['弔えば、眠ります。たぶん。', '宿すのも、止めません。使えるものは、少ないので。'] },
  ] },
  tobias: { name: '檻の男', look: 8, talk: [{ once: 'tob0', give: 'join:deserter', lines: ['鍵はいい。開いてる。ずっと開いてた。', '出たら、並ばされると思っただけだ。', '……聖堂？　壁はあるか。じゃあ行く。'] }, { lines: ['先に行ってくれ。足が、まだ。'] }] },
  deserter: { name: '脱走兵トビアス', look: 8, talk: [
    { once: 'des0', lines: ['……砦の名は、出さないでくれ。', '扉を開けろと叫んだのは、俺じゃない。', '俺は、開けなかった方だ。'] },
    { when: 'got:ledger', once: 'des1', choose: [
      { label: '名簿を渡す', give: 'skill:warcry flag:q:ledger', lines: ['……ある。俺の名だ。「戦死」になってる。', 'ありがたい。死んだ者は、裁かれない。', '代わりに、列を保たせる声の出し方を教える。'] },
      { label: '名簿を燃やす', give: 'rite:armor:30 flag:q:ledger', lines: ['見たのか。', '……見てないなら、いい。灰は軽いな。'] },
    ], lines: ['その綴じ方は、うちの砦の名簿だ。', '……俺の名のところに、何と書いてある？'] },
    { lines: ['薪は割っておいた。', '夜の見張りはやる。扉の番は、やらない。'] },
  ] },
  broker: { name: '市の元締めヨースト', look: 9, talk: [
    { once: 'bro0', lines: ['橋を渡るなら通行料。渡れない橋でも、通行料。', '死人の持ち物も扱う。持ち主が取りに来た分は、返してる。', '……まだ二人だけどな。'] },
    { when: 'slain:rider', once: 'bro1', lines: ['騎手が落ちたか。じゃあ、橋の値は上げる。', '怒るな。渡れるようになった橋は、高いんだ。'] },
    { lines: ['残滓でなら、何でも。', '値切るのは、生きてる客だけにしてくれ。'] },
  ] },
  widow: { name: '荷ほどきのリーゼ', look: 5, talk: [
    { when: 'got:ring', once: 'wid1', choose: [
      { label: '指輪を渡す', give: 'skill:keg flag:q:ring', lines: ['……この字、わたしの字じゃない。', 'いいの。売れば、薪になるから。', '火薬の詰め方なら教える。あの人が、教えてくれたの。'] },
      { label: '見つからなかったと言う', give: 'dust:30 flag:q:ring', lines: ['そう。……そうだと思った。', 'ここまでの足代。受け取って。わたし、借りは作らないの。'] },
    ], lines: ['千の剣の野から来たの？', '指輪を、見なかった？　内側に名前がある。'] },
    { unless: 'q:ring', lines: ['あの人は、千の剣の野にいる。', '指輪は、内側に名前を彫らせた。……わたしの名前とは、言ってない。'] },
    { lines: ['死んだ人の荷は、軽い順に売れるの。', '靴は、最後まで残る。'] },
  ] },
  tollboy: { name: '通行料係のフィン', look: 7, talk: [
    { once: 'toll0', choose: [
      { label: '残滓を 6 払う', give: 'pay:dust:6 flag:q:toll', lines: ['まいど。……あの、払う人、初めて見た。'] },
      { label: '払わない', give: 'flag:q:notoll', lines: ['じゃあ、えっと。', '……通って。止め方は、教わってないんだ。'] },
    ], lines: ['通行料！　ひとり二枚。', '……死んでる人は、いくらだっけ。'] },
    { when: 'q:toll', once: 'toll1', give: 'mod', lines: ['これ、落とし物。取りに来た人は、いなかった。', '払ってくれた人にしか、あげないんだ。'] },
    { lines: ['橋の向こう？　行ったことない。', '父さんは、行った。'] },
  ] },
  ferry: { name: '渡し守ニルス', look: 3, talk: [{ lines: ['沼よりは、寝床が乾いている。それだけだ。', '沈めた人間の数なら、言える。名前は言えない。'] }] },
  miner: { name: '坑夫ヴェラ', look: 1, talk: [{ lines: ['空が見える所は、落ち着かない。', '下の連中には、死んだと言ってある。その方が、分け前が増える。'] }] },
  child: { name: '門の外にいた子', look: 7, talk: [{ lines: ['おじさん？　おばさん？　……どっちでもいいや。', '聖都の門は、中から開くんだよ。中の人が、いればね。', 'ねむいの、まだ来ないね。'] }] },
};
/** 拾って人に渡す物・名残の品。 */
export const KEEPS: Record<string, string> = {
  ledger: '砦の名簿', ring: '名の彫られた指輪', doll: '布の人形', key: '水門の鍵', tooth: '巨人の歯', lens: '星見の硝子', bell: '小さな手鈴', seal: '市門の印',
};
/** 主を倒した後に、亡骸から分かること。 */
export const REMAINS: Record<string, string> = {
  warden: '鎧の内側に、鍵が縫い付けてある。\n扉の、内側の鍵だ。',
  swordheap: '剣を一本ずつ退けていくと、下に一人だけいる。\nいちばん小さな鎧を着ている。',
  rider: '手綱を、手に縫い付けてある。\n馬の方は、放してほしがっている。',
  headsman: '頭巾の下の顔は、若い。\n首に、縄の跡がある。',
};
/** 主を倒した後の、土地の知らせ。 */
export const MOD_FIND = '「変化」を見つけた';
