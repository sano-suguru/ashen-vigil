// 固有装備。強さではなく、技の動きを変える。tweak はその技の値を書き換え、flag は規則のほかの所（triggers.ts など）が見る。
import type { Params } from './skills';
import type { ItemKind, StatKey } from './types';

export interface Unique {
  id: string;
  name: string;
  kind: ItemKind;
  base: string;
  /** 効きの説明（画面に出す）。 */
  text: string;
  lore: string;
  stats: readonly (readonly [StatKey, number])[];
  skill?: string;
  tweak?(P: Params): void;
  /** 専用の動きと両立しない細工。 */
  exclude?: readonly string[];
  flags?: Record<string, number>;
  /** 落ち始める段階。 */
  from: number;
  /** この主だけが落とす。 */
  boss?: string;
}
const U = (u: Unique): Unique => u;
const f = (P: Params, name: string): void => { P.f.add(name); };

const LIST: Unique[] = [
  // ───── 剣と盾
  U({ id: 'wellchain', name: '井戸蓋の盾', kind: 'weapon', base: 'sword', text: '盾で受けた場所と自分を3秒間、鎖で結ぶ。離れて鎖を張ると、触れた地上の敵の足を一度ずつ払う。壁や距離で外れる。', lore: '釣瓶は引き上げた。鎖を井戸の蓋に巻きつけた。夜中に、下から三度引かれた。', stats: [['move', 8], ['poiseDmg', 21], ['armor', 7]], from: 3 }),
  U({ id: 'thousand', name: '千刃の剣', kind: 'weapon', base: 'sword', skill: 'whirl', text: '直接倒した敵の所に12秒間、刃が残る。「旋回斬り」で七本まで一斉に呼び戻し、間の敵を貫く。', lore: '剣塚には、柄だけが残っていた。一本抜くと、足の下で鉄が鳴った。', stats: [['cut', 25], ['speed', 6]], tweak: P => { f(P, 'blades'); P.pull = 90; P.push = 0; }, exclude: ['second'], from: 5, boss: 'swordheap' }),
  U({ id: 'gatekeeper', name: '落城のガントレット', kind: 'hands', base: 'gauntlets', skill: 'bash', text: '「盾打ち」で前に石壁を立てる。敵と敵弾を3秒近く遮る。自分はすり抜けられる。', lore: '砦の石を一つ、手の甲に留めてある。目地から赤い砂が落ちる。', stats: [['armor', 30], ['poiseDmg', 20]], tweak: P => { f(P, 'breach'); P.push *= 1.4; }, exclude: ['gatewall', 'setpiece'], from: 2, boss: 'warden' }),
  U({ id: 'mirror', name: '割れ鏡の手甲', kind: 'hands', base: 'gauntlets', skill: 'riposte', text: '「返し刃」が決まると背に鏡が浮く。4秒以内に後ろから受ける一撃を防ぎ、相手へ破片を浴びせる。', lore: '映った顔が、先に目を閉じる。', stats: [['holy', 18], ['crit', 5]], tweak: P => f(P, 'mirror'), from: 20 }),
  U({ id: 'procession', name: '葬列の靴', kind: 'feet', base: 'boots', skill: 'lunge', text: '「踏み込み斬り」の後を空の棺がたどり、追手を押す。道中で骸を一つ納めると終点で火葬する。', lore: '先を歩いた者の足跡だけが、今も乾かない。', stats: [['move', 8], ['fire', 15]], tweak: P => f(P, 'march'), from: 12 }),
  // ───── 両手武器
  U({ id: 'headsman', name: '首切り役人の大剣', kind: 'weapon', base: 'great', skill: 'sweep', text: '「薙ぎ払い」が背後まで届く。先に体勢を崩した敵を斬ると、その後ろまで刃が抜け、盾を貫く。三筋まで。', lore: '研いだ跡が、柄より深い。', stats: [['cut', 30], ['bleed', 40]], tweak: (P) => { f(P, 'full'); P.bleed += 0.6; }, from: 3, boss: 'headsman' }),
  U({ id: 'abyss', name: '奈落のタリスマン', kind: 'amulet', base: 'charm', skill: 'leap', text: '「大割り」の着地点が陥没。地上の敵を引きずり込み、約2秒後に底にいる敵を砕く。巨体は引き込めない。', lore: '落とした石の音を、まだ誰も聞いていない。', stats: [['area', 12], ['blunt', 20]], tweak: (P) => f(P, 'pit'), from: 16, boss: 'quarry' }),
  U({ id: 'furrow', name: '大地裂き', kind: 'weapon', base: 'great', skill: 'wave', text: '「地走り」で油を含む畝を三筋掘る。火がなくても、次の「地走り」で前の畝を切ると燃え広がる。', lore: '小麦を植えた年、鍬の刃に黒い油が付いた。翌年は兵が来た。', stats: [['cut', 20], ['fire', 20]], tweak: P => { P.n += 2; f(P, 'furrow'); }, from: 3 }),
  U({ id: 'hoarse', name: '援軍なき角笛', kind: 'amulet', base: 'charm', skill: 'warcry', text: '「雄叫び」で歩兵の影が左右から駆け、正面で交差する。二人で挟んだ敵は3秒間、盾が効かない。壁は越えられない。', lore: '返事が来たのは、砦が落ちた翌朝だった。', stats: [['hp', 30], ['poise', 20]], tweak: P => { f(P, 'horn'); P.cd *= 0.75; }, from: 5 }),
  // ───── 槍
  U({ id: 'hedge', name: '千茨のパイク', kind: 'weapon', base: 'spear', skill: 'flurry', text: '「乱れ突き」の間に照準を振ると、最初と最後の穂先を結ぶ茨の柵が立つ。動かさなければ正面に短く張る。触れた敵は出血する。', lore: '列の最後の一人が、列のまま立っていた。', stats: [['pierce', 25], ['speed', 5]], tweak: P => f(P, 'hedge'), from: 6 }),
  U({ id: 'tether', name: '槍呼びの手甲', kind: 'hands', base: 'gauntlets', skill: 'hurl', text: '「投げ槍」を三本ずつ扇状に放つ。重なっても一体に一撃。六本を狙った一点に集めると、束になって盾を貫き、手元へ戻る。', lore: '投げた者より、槍の方が帰りたがった。', stats: [['pierce', 18], ['shot', 15]], tweak: P => f(P, 'tether'), from: 5 }),
  U({ id: 'longnail', name: '棺貫き', kind: 'weapon', base: 'spear', skill: 'pierce', text: '「貫き」で遠くの敵まで縫い止める。釘が抜けるとき、その穴の周りも打つ。', lore: '蓋を閉じるには、長すぎた。', stats: [['pierce', 30]], tweak: P => { P.area *= 1.7; P.root += 1.3; }, flags: { staple: 1 }, exclude: ['spit'], from: 24 }),
  U({ id: 'heel', name: '鳥影の靴', kind: 'feet', base: 'boots', skill: 'vault', text: '「跳び退き突き」で左右に羽根を放つ。着地時に狙った所で交差し、同じ敵に両方が当たると、すぐに跳び直せる。', lore: '地に着いた跡がない。', stats: [['move', 6], ['crit', 6]], tweak: P => { P.cd = 1.65; f(P, 'wings'); }, from: 18 }),
  // ───── 鈍器
  U({ id: 'pestle', name: '首塚の石臼', kind: 'weapon', base: 'mace', text: '通常攻撃の三打目で石臼を転がす。壁で跳ね返る。通常攻撃で二度まで打ち直せる。打ち直せば、同じ敵にもう一度当たる。', lore: 'もとは風車小屋のものだ。挽き溝に食い込んだ金歯を、粉挽きは一つ残らず抜いていった。', stats: [['blunt', 21], ['poiseDmg', 17]], from: 4 }),
  U({ id: 'clapper', name: '鐘守りの大槌', kind: 'weapon', base: 'mace', skill: 'toll', text: '「鐘鳴らし」の中心に鐘の舌が3秒残る。通常攻撃で打つと振り子のように往復し、帰りに敵をさらう。', lore: '沈んだ鐘の中で、いまも揺れている。', stats: [['blunt', 28], ['holy', 12]], tweak: P => f(P, 'tongue'), from: 8, boss: 'toller' }),
  U({ id: 'marrow', name: '髄啜りの手甲', kind: 'hands', base: 'gauntlets', skill: 'break', text: '「骨割り」で爆ぜた敵から骨髄を三片まで抜く。一片で一撃を半減。6秒後に余った一片につき体力を2%回復。', lore: '巨人の骨にも、歯形があった。', stats: [['blunt', 16], ['taint', 18]], tweak: P => f(P, 'marrow'), from: 17, boss: 'bones' }),
  U({ id: 'anvil', name: '金床の鉄靴', kind: 'feet', base: 'boots', skill: 'tremor', text: '「震え足」で三歩踏むと靴が焼ける。半秒立ち止まれば前に金床が落ち、鎧を砕いて火花を散らす。', lore: '運べる重さではないと、皆が言った。', stats: [['armor', 40], ['move', -4]], tweak: P => f(P, 'anvil'), from: 18 }),
  U({ id: 'judge', name: '断罪の大槌', kind: 'weapon', base: 'mace', skill: 'crush', text: '「砕き」で光の鐘を吊るす。影を出れば真下を深く打つ。0.8秒留まると割れ、広く体勢を崩す。', lore: '一度目は問い。二度目は答え。', stats: [['blunt', 22], ['holy', 22]], tweak: P => f(P, 'sentence'), from: 28, boss: 'bishop' }),
  // ───── 弓
  U({ id: 'murder', name: '群鴉の弓', kind: 'weapon', base: 'bow', skill: 'volley', text: '「連ね矢」で出血させる。直接倒した敵の骸から鴉が飛び、近くの二体までを襲う。出血した敵を優先し、傷口を盾の上から深くえぐる。', lore: '処刑場の鴉は、矢が抜かれるまで肉に触れない。', stats: [['pierce', 18], ['shot', 20]], tweak: P => { P.bleed += 0.15; }, exclude: ['blight'], from: 4 }),
  U({ id: 'weather', name: '雨乞いのペンダント', kind: 'amulet', base: 'charm', skill: 'rain', text: '「雨矢」が自分について回る。弓の通常攻撃を当てると雨雲が獲物へ移り、倒すと戻る。', lore: '埋めた日から、止んでいない。', stats: [['shot', 18], ['area', 10]], tweak: (P) => { f(P, 'weather'); P.area *= 1.24; }, from: 9 }),
  U({ id: 'starfall', name: '星見の大弓', kind: 'weapon', base: 'bow', skill: 'longshot', text: '「貫き矢」の通り道に星が落ちる。矢は射程の端から引き返す。', lore: '射たのは敵ではなく、消えかけた星だった。', stats: [['pierce', 25], ['holy', 20]], tweak: P => { P.ret = true; f(P, 'stars'); }, exclude: ['return', 'bank'], from: 18, boss: 'stargazer' }),
  U({ id: 'poacher', name: '密猟者の手袋', kind: 'hands', base: 'gauntlets', skill: 'snare', text: '「虎挟み」が必ず急所を裂き、鋸歯が6秒残る。矢を当てると歯が飛んで、矢の進む先でもう一度だけ罠が開く。二度目は盾を貫く。', lore: '指が一本、足りない。', stats: [['far', 25], ['crit', 4]], tweak: P => { f(P, 'saw'); P.crit += 1; P.bleed += 0.25; }, from: 2 }),
  // ───── 杖
  U({ id: 'winter', name: '冬越しの杖', kind: 'weapon', base: 'rite', text: '通常攻撃の三打目で、狙った少し奥に6秒間、蜂の巣を置く。次の二射は巣からも蜂が飛ぶ。灯と蜂を両方当てた敵は蜜で鈍る。', lore: '藁の巣桶を開けると古い歯形がついている。子どもが舐めたにしては深い。', stats: [['shot', 15], ['spirit', 8], ['move', 6]], from: 2 }),
  U({ id: 'vigil', name: '不寝番の燭台', kind: 'weapon', base: 'rite', skill: 'orbit', text: '「巡る灯」で狙った所に六つの灯を据える。次の合図で燭台が狙った所へ動き、三度目で残った灯を放つ。', lore: '消す者がいないだけだった。', stats: [['holy', 25], ['spirit', 10]], tweak: (P) => { P.n += 3; f(P, 'stay'); P.area *= 1.2; }, from: 11 }),
  U({ id: 'moths', name: '蛾寄せの指輪', kind: 'ring', base: 'ring', skill: 'sending', text: '「導きの灯」が狙った地点を取り囲む。内側へ向けて飛び、敵を貫いてもう一度曲がる。', lore: '灯を数えていた。いつからか、灯に数えられていた。', stats: [['rite', 14], ['holy', 10]], tweak: P => { f(P, 'moths'); P.pierce += 1; P.dmg *= 0.9; }, from: 13 }),
  U({ id: 'handbell', name: '弔いのハンドベル', kind: 'weapon', base: 'rite', skill: 'knell', text: '「鐘の結界」を携えて歩く。進むほど鳴る間隔が短くなり、走ればほぼ二倍。', lore: '踏み減らした靴底の革が、柄に巻いてある。', stats: [['holy', 20], ['cdr', 8]], tweak: P => f(P, 'carry'), from: 25 }),
  U({ id: 'hangrope', name: '絞首の縄', kind: 'amulet', base: 'charm', skill: 'rope', text: '「縛り縄」で四方から敵を引き寄せ、四体までを結ぶ。通常攻撃で一体を打つと残りの首も絞まる。二度まで。', lore: 'ほどいた数だけ、結び目が増える。', stats: [['taint', 12], ['cdr', 6]], tweak: (P) => { f(P, 'noose'); P.root += 0.95; }, from: 9, boss: 'root' }),
  // ───── 火
  U({ id: 'slick', name: '油商人の指輪', kind: 'ring', base: 'ring', skill: 'oil', text: '「油壺」を投げた足元から油の筋を引く。7秒以内に通常攻撃で筋を打つと火が両端まで走る。', lore: '帳簿だけが、よく燃えた。', stats: [['fire', 16], ['burn', 25]], tweak: (P) => { f(P, 'fuse'); P.area *= 1.2; }, from: 2 }),
  U({ id: 'kiln', name: '窯番の手甲', kind: 'hands', base: 'gauntlets', skill: 'torch', text: '「火壺」が三つに分かれ、着地の後もう一度前方に弾む。', lore: '熱いと言ったのは、最初の日だけだった。', stats: [['fire', 22]], tweak: P => { f(P, 'kiln'); P.dmg *= 0.9; }, from: 19 }),
  U({ id: 'pyrewalk', name: '火葬人の靴', kind: 'feet', base: 'boots', skill: 'firewalk', text: '「燃え道」を駆け抜けると火が逆走する。追ってきた敵を出発点へ押し戻す。', lore: '煙の行く方へ、歩くだけでよかった。', stats: [['move', 7], ['burn', 20]], tweak: P => { P.cd *= 0.48; f(P, 'pyrewalk'); }, from: 16 }),
  U({ id: 'magazine', name: '火薬庫の鍵', kind: 'amulet', base: 'charm', skill: 'keg', text: '「火薬樽」が三つ並ぶ。3秒以内に通常攻撃で打つと転がり、壁や敵に触れると爆ぜる。', lore: '橋を落としたのは、敵ではない。', stats: [['fire', 20], ['area', 10]], tweak: (P) => { P.n += 2; f(P, 'loose'); P.dmg *= 0.64; }, from: 6 }),
  U({ id: 'censer', name: '疫病医の仮面', kind: 'head', base: 'helm', skill: 'smoke', text: '「薬煙」が敵の弾を三発まで吸う。煙から出た方向に一度だけ、吸った数に応じて腐敗の風が吹く。', lore: '嘴の中の薬草に、丸くなった矢尻が混じる。', stats: [['heal', 20], ['rot', 30]], tweak: (P) => { f(P, 'sieve'); }, from: 9, boss: 'plague' }),
  // ───── 祈り
  U({ id: 'finger', name: '聖者の指', kind: 'ring', base: 'ring', skill: 'smite', text: '「裁きの光」で狙った床に4秒間、指が残る。次の通常攻撃が当たると、そこから敵まで光が走り盾も貫く。', lore: '石の指は、いつも誰かの方を向いている。', stats: [['holy', 16], ['crit', 4]], tweak: (P) => { f(P, 'point'); }, from: 27, boss: 'reliquary' }),
  U({ id: 'thorncoat', name: '茨の祈祷衣', kind: 'body', base: 'robe', skill: 'aegis', text: '「護りの祈り」で防いだ分の二倍を棘に蓄える。通常攻撃を当てた所で棘が開く。使い切らずに破れると足元で開く。', lore: '内側に、棘を向けて着る。', stats: [['hp', 40], ['holy', 14]], tweak: P => f(P, 'briar'), from: 12 }),
  U({ id: 'lampoil', name: '礼拝堂の聖灯', kind: 'amulet', base: 'charm', skill: 'nova', text: '「巡りの祈り」の外に三つの灯を残す。7秒以内に触れると敵を引き寄せ、当たった数だけ傷が塞がる。', lore: '消してはならないと、消した者が書き残した。', stats: [['prayer', 22], ['spiritRegen', 15]], tweak: (P) => { f(P, 'votive'); }, from: 10, boss: 'lampkeeper' }),
  U({ id: 'ringer', name: '鐘落としの手甲', kind: 'hands', base: 'gauntlets', skill: 'hammers', text: '「降る鐘」が五つ宙に留まる。範囲内で攻撃を始めた敵に一つずつ落ちる。残りは3秒後に狙った所へ。', lore: '掌を開くと、鐘綱を握ったままの指が五本、裏地から出てきた。', stats: [['holy', 18], ['prayer', 12]], tweak: (P) => { f(P, 'hanging'); }, from: 26 }),
  U({ id: 'roll', name: '墓碑銘の兜', kind: 'head', base: 'helm', skill: 'warden', text: '「守り人の影」が正面に一人、両翼に二人現れる。両翼は初めの4秒、近くの射手や術者を背後から狙う。', lore: '内に貼った名簿の最後に、自分の名がある。', stats: [['ally', 30], ['hp', 25]], tweak: P => { f(P, 'pincer'); P.dmg *= 0.8; }, from: 25 }),
  // ───── 穢れ
  U({ id: 'crown', name: '骸の冠', kind: 'head', base: 'helm', skill: 'raise', text: '「骸起こし」で一度に四体、九体まで従える。先頭に冠を授ける。王が戦死すると見通せる範囲で最も遠い骸に冠が渡り、間の敵を裂く。', lore: '誰も跪かなかった。だから皆、倒した。', stats: [['ally', 35], ['taint', 15]], tweak: P => f(P, 'crown'), from: 4 }),
  U({ id: 'leechring', name: '蛭の指輪', kind: 'ring', base: 'ring', skill: 'lance', text: '「血の槍」が貫いた敵に蛭が付く。1秒後に近づくと1匹につき体力を1.8%回復。骸にも残り、6秒で逃げる。四匹まで。', lore: '外すと、跡が笑っている。', stats: [['taint', 16], ['hp', 25]], tweak: (P) => { f(P, 'leech'); }, from: 10 }),
  U({ id: 'bogheart', name: '沼の心臓', kind: 'amulet', base: 'charm', skill: 'mire', text: '「穢れ沼」を足元にまとう。回避すると今いる場所から進む方向へ流れ出し、行き着いた所に残る。', lore: '底のない所ほど、よく脈を打つ。', stats: [['taint', 18], ['rot', 25]], tweak: (P) => { f(P, 'carry'); P.dur *= 1.4; }, from: 11 }),
  U({ id: 'ribcage', name: '肋骨の鎧', kind: 'body', base: 'mail', skill: 'bones', text: '「骨の輪」の六本を3秒間まとう。一本につき敵弾一つを防ぐ。もう一度押すと残りを前へ放つ。', lore: '中身は、先に出て行った。', stats: [['armor', 45], ['taint', 14]], tweak: P => { f(P, 'ribs'); P.cd *= 3.5; }, from: 21 }),
  U({ id: 'twin', name: '双影の革鎧', kind: 'body', base: 'leather', skill: 'shadow', text: '「影渡り」でおとりを残す。3秒以内にもう一度押すと、近くに見えるおとりと入れ替わる。残したおとりは一瞬後に爆ぜる。', lore: 'どちらが残ったのか、もう確かめられない。', stats: [['move', 5], ['dodge', 1]], tweak: P => f(P, 'twin'), from: 25 }),
  U({ id: 'charnel', name: '納骨堂の鍵', kind: 'ring', base: 'ring', skill: 'corpseburst', text: '「骸爆ぜ」が次の骸へと渡る。連なった十体まで。同じ敵には二度まで。', lore: '開ける扉は、内側にしかない。', stats: [['taint', 20], ['area', 8]], tweak: (P) => f(P, 'charnel'), from: 24 }),
  U({ id: 'pall', name: '棺覆いのローブ', kind: 'body', base: 'robe', skill: 'shroud', text: '「穢れの衣」が血を取らずに広がる。近くの骸を一つずつ取り込み、骸が尽きたら衣を脱ぎ捨てる。', lore: '遺体を包み直すたび、布は指一本ぶん長くなった。', stats: [['taint', 16], ['resist', 12]], tweak: P => { f(P, 'painless'); P.area *= 1.35; }, flags: { shroudEats: 1 }, from: 24 }),
  // ───── 技を選ばない物
  U({ id: 'lychkey', name: '墓門の閂', kind: 'amulet', base: 'charm', text: '回避の跡に鉄格子が立ち、敵と敵弾を遮る。そばで格子を横切る向きに通常攻撃すると、根元から回って敵を払う。3秒に一度。', lore: '内から掛ける閂。蝶番の側にも爪の跡がある。', stats: [['hp', 35], ['dodge', 1]], flags: { latch: 1 }, from: 5 }),
  U({ id: 'lastmeal', name: '毒見役の銀匙', kind: 'ring', base: 'ring', text: '薬を飲んで10秒以内の通常攻撃で敵一体に毒を渡す。相手は12秒間、攻撃のたびに毒を撒く。二度まで。薬で燃焼か腐敗を治せば三度。', lore: '領主の名は柄に彫ってある。毒見役の名は、まだ黒い匙の裏に。', stats: [['flask', 1], ['heal', 15]], flags: { taster: 1 }, from: 22 }),
  // ───── 奥の階の主
  U({ id: 'swallowedkey', name: '牢番の鍵束', kind: 'amulet', base: 'charm', skill: 'crush', text: '「砕き」の周りを鎖で囲う。内側は動けるが、鎖に触れた敵の足は縛られる。', lore: '一本だけ、どの錠にも合う。', stats: [['blunt', 20], ['poiseDmg', 18]], tweak: P => { f(P, 'barred'); P.pull = 100; P.push = 0; }, from: 6, boss: 'turnkey' }),
  U({ id: 'lastbreath', name: '聖歌隊長のフード', kind: 'head', base: 'hood', skill: 'knell', text: '「鐘の結界」が長く続き、三つの鐘が端から順に鳴る。壁際で収まらない鐘は鳴らない。', lore: '頁の端に、小さく「ここで」とある。', stats: [['rite', 18], ['spiritRegen', 14]], tweak: (P) => { f(P, 'choir'); P.dur *= 1.36; P.dmg *= 0.82; }, from: 12, boss: 'undersong' }),
  U({ id: 'farecoin', name: '渡し守の銅貨', kind: 'ring', base: 'ring', skill: 'hurl', text: '「投げ槍」で、刺さった槍を狙ってもう一度投げると、槍の所へ渡って道中の敵を貫く。', lore: '川の両岸で同じ顔の男が待つ。片方の手には、もう銅貨がある。', stats: [['pierce', 20], ['shot', 14]], tweak: P => f(P, 'warp'), from: 13, boss: 'ferryman' }),
  U({ id: 'broodshell', name: '根喰いの甲殻鎧', kind: 'body', base: 'mail', skill: 'mire', text: '「穢れ沼」が三つ並ぶ。端の殻を踏むと、大あごが敵を中央へかき寄せる。左右一度ずつ。', lore: '殻を伏せると、羊の鈴がふたつ鳴る。', stats: [['armor', 40], ['taint', 20]], tweak: (P) => { P.n += 2; f(P, 'mandibles'); }, from: 14, boss: 'broodmother' }),
  U({ id: 'thirdswing', name: '岩盤砕き', kind: 'weapon', base: 'great', skill: 'wave', text: '「地走り」が二筋に分かれる。一拍おいて二筋の間が崩れ、敵が中央へ引き込まれる。', lore: '柄に、指の形の窪みが十ある。', stats: [['blunt', 26], ['dmg', 10]], tweak: P => { f(P, 'fault'); P.n += 1; P.dmg *= 0.86; P.wind *= 1.2; }, from: 20, boss: 'foreman' }),
  U({ id: 'blackstar', name: '凶星の欠片', kind: 'amulet', base: 'charm', skill: 'smite', text: '「裁きの光」が五度降る。二度目からは照準を動かして聖なる火の道を描く。次の詠唱は遅くなる。', lore: '耳に当ててはいけない。', stats: [['holy', 24], ['crit', 5]], tweak: (P) => { f(P, 'stars'); P.cd = 1.6; P.dmg *= 0.67; }, from: 23, boss: 'fallenstar' }),
  U({ id: 'nightlight', name: '子守りの手燭', kind: 'hands', base: 'gauntlets', skill: 'torch', text: '「火壺」の火が四度まで、照準に近い別の敵へ飛び移る。誰もいなければ着地した所で少し待つ。', lore: '三人とも、これがないと眠れなかった。', stats: [['fire', 26], ['burn', 25]], tweak: (P) => { f(P, 'lamp'); P.burn += 0.67; }, from: 24, boss: 'nurse' }),
  U({ id: 'erasedname', name: '名無しの鉄札', kind: 'ring', base: 'ring', skill: 'lunge', text: '「踏み込み斬り」が三度続く。照準で曲がれ、移動中だけ無敵。回避で中断できる。次まで間が空く。', lore: '最後の一字だけ、彫り直してある。', stats: [['melee', 16], ['critDmg', 25]], tweak: (P) => { P.cd = 2.6; P.dmg *= 0.76; f(P, 'veil'); }, from: 28, boss: 'nameless' }),
  U({ id: 'noknot', name: '縄巻きのブーツ', kind: 'feet', base: 'boots', skill: 'snare', text: '「虎挟み」の左右に引き綱を張る。外側の罠を踏んだ敵を、真ん中の罠へ引きずり込む。', lore: '自分のために綯った分だけが、余った。', stats: [['move', 8], ['far', 20]], tweak: P => { f(P, 'drag'); P.dmg *= 0.8; }, from: 2, boss: 'ropewife' }),
  U({ id: 'pricetag', name: '質流れの剣', kind: 'weapon', base: 'sword', skill: 'lunge', text: '「踏み込み斬り」を使うたび、二度まで気力が6戻る。三度目は行く先を十字に斬り裂く。', lore: '銅貨三枚。値切った跡がある。', stats: [['cut', 24], ['speed', 8]], tweak: P => { f(P, 'sacrifice'); }, from: 7, boss: 'swordchild' }),
  U({ id: 'keystone', name: '要石の鎧', kind: 'body', base: 'mail', skill: 'wave', text: '「地走り」の先から石杭が並んでせり上がり、踏み込んだ敵の脚を縫う。', lore: '抜くと、橋が落ちるという。', stats: [['armor', 45], ['poiseDmg', 20]], tweak: P => { f(P, 'barrier'); P.poise *= 1.3; }, from: 9, boss: 'pierman' }),
  U({ id: 'dutytag', name: '火の番の焼け札', kind: 'amulet', base: 'charm', skill: 'torch', text: '「火壺」の着弾点を囲んだ火の輪が、中心に向かって燃え縮む。', lore: '次の当番の名も、同じだ。', stats: [['fire', 24], ['burn', 20]], tweak: P => { f(P, 'kilnRing'); P.area *= 1.15; }, from: 16, boss: 'wickman' }),
  U({ id: 'birdcage', name: '鳥籠の兜', kind: 'head', base: 'helm', skill: 'toll', text: '「鐘鳴らし」の輪が遠くへ届いた後、逆向きに縮む。逃げた敵を引きずり戻す。', lore: '中の骨は、軽い。', stats: [['blunt', 22], ['area', 10]], tweak: P => f(P, 'ironTide'), from: 22, boss: 'heartward' }),
  U({ id: 'riderboot', name: '焼けた騎手の拍車', kind: 'feet', base: 'boots', text: '回避が長い突進になり、触れた敵を焼いて弾く。', lore: '馬はもう、いない。', stats: [['move', 9], ['fire', 14]], flags: { dodgecharge: 1 }, from: 7, boss: 'rider' }),
  U({ id: 'hound', name: '館の猟犬の首輪', kind: 'amulet', base: 'charm', text: '通常攻撃の三打目で猟犬の影が走る。前方に出血した敵がいると、そこへ飛びつき足を鈍らせる。', lore: '名は削り取られている。噛み跡で。', stats: [['melee', 18], ['speed', 8]], flags: { houndstrike: 1 }, from: 20, boss: 'manor' }),
  U({ id: 'firstwatch', name: '最初の番人の兜', kind: 'head', base: 'helm', text: '一日一度、致命傷を防ぎ、体力を少なくとも25%残す。1.5秒間は無敵になり、近くの敵と敵弾が止まる。', lore: '内側に、数え切れない夜の傷。', stats: [['hp', 22], ['resist', 8]], flags: { laststand: 1 }, from: 28, boss: 'firstkeeper' }),
  U({ id: 'ballast', name: '溺死者のアンカー', kind: 'weapon', base: 'mace', text: '通常攻撃が敵を引き寄せる。三打目で足元に渦が巻き、地上の敵を三度、中心へ巻き込む。', lore: '川上にはない。海の物だ。', stats: [['blunt', 30], ['area', 8]], flags: { anchor: 1 }, from: 13 }),
];
export const UNIQUES: Record<string, Unique> = Object.fromEntries(LIST.map((u) => [u.id, u]));
export const UNIQUE_IDS: readonly string[] = LIST.map((u) => u.id);
