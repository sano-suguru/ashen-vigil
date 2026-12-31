// 装備の個体差。入手先と組み合わせの判定は、抽選・鍛冶の表示・戦利品の手掛かりで共有する。
import type { Family, ItemKind, StatKey } from './types';
import type { Rng } from '../core/rng';

export interface Virtue {
  id: string;
  label: string;
  weapon?: readonly Family[];
  foundOnly?: boolean;
  /** 名の頭に付く持ち主・土地・役目。同じ効果なら同じ頭になるので、落ちた時に名だけで分かる。 */
  owner: string;
  text: string;
  kinds: readonly ItemKind[];
  /** 鍛冶で狙う時の束（craft.ts の AIMS）。 */
  aims: readonly string[];
  /** この効果を好む組み立てが伸ばしている能力。自動プレイと色分けの物差しに使う。 */
  like: StatKey;
}
const V = (id: string, label: string, owner: string, kinds: readonly ItemKind[], aims: readonly string[], like: StatKey, text: string, weapon?: readonly Family[], foundOnly = false): Virtue => ({ id, label, owner, text, kinds, aims, like, weapon, foundOnly });
const blade: Family[] = ['sword', 'spear', 'mace', 'great'];
const ranged: Family[] = ['bow', 'rite'];
const weapon = (id: string, label: string, owner: string, families: Family[], like: StatKey, text: string): Virtue => V(id, label, owner, ['weapon'], [], like, text, families, true);
const worn = (id: string, label: string, owner: string, kind: ItemKind, like: StatKey, text: string): Virtue => V(id, label, owner, [kind], [], like, text, undefined, true);
const COMMON: readonly Virtue[] = [
  // ── 武器
  V('flame', '火炎', '火付け役の', ['weapon'], ['fire'], 'fire', '通常攻撃と武器の技が火に変わり、油に引火する。燃焼は4秒。重なると強い火が残る。'),
  V('hallow', '聖印', '聖堂騎士の', ['weapon'], ['holy'], 'holy', '通常攻撃と武器の技が聖になる。聖の直撃で崩れた敵に3秒間、追撃の印が付く。その敵を盾にして敵弾を一発防げる。'),
  V('blight', '腐敗', '疫病村の', ['weapon'], ['taint'], 'taint', '通常攻撃と武器の技が穢れに変わる。打ち重ねるほど深く腐り、最後に当ててから6秒続く。'),
  V('rift', '地割れ', '石切り場の', ['weapon'], ['steel', 'wall'], 'blunt', '通常攻撃の三打目で、前へ地割れが走る。', blade),
  V('second', '影打ち', '二度死んだ兵の', ['weapon'], ['steel', 'edge', 'hands'], 'melee', '通常攻撃の三打目を、少し遅れて影がなぞる。', blade),
  V('butcher', '出血', '屠殺人の', ['weapon'], ['edge'], 'bleed', '二打目まで出血させ、三打目で血を弾けさせる。敵が動くと出血のダメージは1.5倍。爆発は重ねても最も深い傷の倍まで。', blade),
  V('gale', '飛ぶ斬撃', '風見塔の', ['weapon'], ['edge', 'breath'], 'cut', '三打目を振った先へ、敵を貫く刃が飛ぶ。火炎・腐敗・聖印が乗り、自分の一打として仕留められる。', blade),
  V('tripwire', '弦の罠', '鳥刺しの', ['weapon'], ['steel', 'breath', 'edge', 'hands'], 'far', '通常射撃の二射目と三射目の終点に弦を張る。横切った敵は足を取られ出血する。', ['bow']),
  V('beacon', 'おとりの灯', '夜道の案内人の', ['weapon'], ['steel', 'breath', 'edge', 'hands'], 'ally', '通常攻撃の三打目で目の前に、敵の目を引く灯を残す。', ['rite']),
  // ── 手
  V('shards', '骨片', '骨拾いの', ['hands'], ['steel'], 'poiseDmg', '体勢の崩れた敵を打つと、後ろへ骨片が五つ飛ぶ。一体に一片まで。0.25秒に一度。同じ敵からは1.2秒に一度。'),
  V('piledriver', '杭打ち', '杭打ちの', ['hands'], ['steel', 'breath'], 'melee', '技を使った後の通常攻撃が、地を割る重い一打になる。'),
  V('duel', '見切り', '決闘人の', ['hands', 'head'], ['edge'], 'crit', '敵の一打を引き付けて回避すると、次の一打が必ずクリティカルになり、敵を突き飛ばす。'),
  V('knives', '投げナイフ', '曲芸師の', ['hands'], ['edge', 'hands'], 'shot', '通常攻撃の三打目に合わせて、離れた敵へ短剣を三本投げる。'),
  V('gatewall', '盾の衝撃', '城門守りの', ['hands', 'body'], ['wall', 'steel'], 'armor', '前から打たれると、盾の形の衝撃で押し返す。4秒に一度。'),
  // ── 足
  V('stubble', '火の足跡', '野焼きの', ['feet'], ['fire'], 'fire', '回避した跡に火が残る。'),
  V('landing', '着地の衝撃', '石運びの', ['feet'], ['steel', 'wall'], 'poiseDmg', '回避の終わりに地を踏み鳴らし、まわりの体勢を崩す。照準に印が二つある時に回避すると、着地から三打目に続く。'),
  V('caltrops', '鉄菱', '脱走兵の', ['feet'], ['hands', 'journey'], 'far', '回避を始めた所に鉄菱を撒く。踏んだ敵は足を取られ、血を流す。'),
  V('sentry', '待ち伏せ', '歩哨の', ['feet'], ['wall', 'journey'], 'area', '1秒静止すると足場が固まり、次の技が二度出る。移動・防御・穢れの衣を除く。5秒に一度。'),
  // ── 体
  V('furnace', '炉の逆火', '炉守りの', ['body'], ['fire', 'wall'], 'fire', '一撃で最大体力の8%以上を失うと、周囲へ火を噴き、油に引火する。5秒に一度。'),
  V('window', '硝子の護り', '硝子職人の', ['body'], ['wall', 'holy'], 'hp', '一撃を受けて残り体力が半分を下回ると、色硝子の護りが体を包む。20秒に一度。'),
  V('spines', '骨の棘', '串刺し人の', ['body'], ['wall', 'steel'], 'thorns', '四度打たれるごとに、狙った向きと左右、真後ろへ骨の棘が三本ずつ飛ぶ。一体には一度だけ。'),
  V('pawned', '血の契約', '血を質に入れた者の', ['body'], ['taint', 'breath'], 'hp', '気力が足りない時、押し直すと体力を払い、技の威力が上がる。長押しなら気力を待つ。体力は四割残す。'),
  // ── 頭
  V('stray', 'さまよう魂', '迷い子の', ['head', 'ring'], ['holy', 'hands'], 'holy', '自分の一打で倒した敵の魂が、近くの別の敵へ飛んでいく。'),
  V('belfry', '開戦の鐘', '鐘楼の', ['head'], ['holy', 'breath'], 'spirit', '気力が満ちた時に技を使うと、頭上の鐘が鳴り、まわりの体勢を崩す。'),
  V('bounty', '賞金首', '賞金稼ぎの', ['head', 'amulet'], ['edge', 'breath'], 'dmg', '強い敵や遠くの敵に印が付く。自分の手で倒すと、技のクールダウンがすべて終わり、気力が20戻る。'),
  // ── 指輪
  V('ossuary', '骨の爆発', '納骨堂の', ['ring'], ['steel', 'taint'], 'blunt', '自分の手で倒した敵の骨が弾け、まわりを打つ。'),
  V('pyre', '火葬', '火葬人の', ['ring'], ['fire'], 'burn', '燃えている敵を自分の一打で仕留めると、3.5秒間、その場に炎が残る。'),
  V('tally', '六体撃破', '数え役の', ['ring', 'amulet'], ['breath', 'journey'], 'cdr', '自分の手で六体倒すと、12秒以内に使う次の技が気力を使わず、強くなる。'),
  V('bloom', '根の罠', '沼守りの', ['ring'], ['taint'], 'rot', '腐った敵を自分の一打で仕留めると、骸から根が伸びて、まわりの敵の足を縛る。'),
  // ── 首飾り
  V('quack', '煙幕', '薬売りの', ['amulet'], ['wall', 'hands'], 'heal', '薬を飲むと敵を押し返し、5秒間、煙幕を張る。中の敵は足が鈍り、敵弾の速さは三分の一。'),
  V('nightwatch', '灯の追撃', '夜回りの', ['amulet'], ['holy'], 'holy', '薬を飲んで8秒の間、通常攻撃のたびに灯が飛ぶ。'),
  V('rearguard', '背水', '殿を務めた者の', ['amulet', 'head'], ['breath', 'wall'], 'spiritRegen', '近くに見える敵が四体以上いる間、足元に角灯が灯り、気力の自然回復が三倍になる。'),
  V('miniature', '範囲集中', '細工師の', ['amulet', 'ring'], ['edge', 'steel'], 'dmg', '技のダメージが40%増す。攻撃範囲と飛び道具の当たる幅が40%狭まる。召喚を除く。'),
];

/** 拾った物固有の細工。技能を一つも選んでいなくても、その武器だけで得意な戦いを試せる。 */
const FINDS: readonly Virtue[] = [
  // 飛び道具。通常射撃と、実際に飛ぶ矢・灯に効く。雨矢や罠のような地点指定には付け足さない。
  weapon('fan', 'マルチショット', '猟場番の', ranged, 'shot', '通常射撃と連ね矢、導きの灯が2発増える。1発のダメージは35%下がる。'),
  weapon('drill', '貫通', '鯨捕りの', ranged, 'pierce', '矢と灯がさらに2体を貫く。貫くたびに敵を押す力が増す。'),
  weapon('bank', 'バウンド', '坑道掘りの', ranged, 'shot', '矢と灯が壁や自分の柵で2回まで反射する。跳ねた弾は盾を無視する。'),
  weapon('fork', '分裂', '枝打ち人の', ranged, 'area', '矢と灯が壁か敵に当たると、左右に威力半分の破片が飛ぶ。通常は1発ごと。技は同じ敵に一度、壁も含め4か所まで。'),
  weapon('hound', 'ホーミング', '鷹匠の', ranged, 'shot', '矢と灯が前方左右45°の敵を追う。通常射撃・連ね矢・貫き矢は射線の敵を優先。弾速−15%。'),
  weapon('relay', 'チェイン', '鎖職人の', ranged, 'shot', '矢と灯が命中後に別の敵へ2回まで飛ぶ。飛び移るたび威力が25%下がる。'),
  weapon('return', 'ブーメラン', '渡り鳥の', ranged, 'far', '矢と灯が敵や壁、射程の端から戻る。帰りは半分の威力で貫通。行きに貫いた敵にもう一度当たる。'),
  weapon('stake', '大矢', '破城兵の', ['bow'], 'poiseDmg', '通常射撃と連ね矢が重い一本になる。壁に押し付けた敵を縫い止め、巨体には体勢を削る。'),
  weapon('salvo', '連射', '速射兵の', ['bow'], 'speed', '通常射撃から一拍遅れて、元の位置から狙った方向へもう一本放つ。'),
  weapon('plunge', '曲射', '城攻めの', ['bow'], 'area', '通常射撃の三射目が障害物を越え、狙った地点へ上から降る。'),
  weapon('satellites', '両脇の灯', '天文学者の', ['rite'], 'area', '三打目で照準の両脇に4秒間、灯をともす。左右で別々の敵を焼き、小さな敵を正面に集める。'),
  weapon('conduit', '光の糸', '燭台職人の', ['rite'], 'holy', '杖の一・二射目で当たった場所を3秒残す。次の命中点まで糸を張り、間の敵を一度焼く。一射で3本まで。'),
  weapon('ferry', '死者蘇生', '納棺師の', ['rite'], 'taint', '通常射撃が骸をかすめると、死者が起きて6秒間味方になる。'),
  // 剣盾。向きと、何を受けた後か。
  weapon('reflect', '盾反射', '鏡磨きの', ['sword'], 'armor', '正面の飛び道具を、盾の向きに応じてはじき返す。0.6秒に一度。'),
  weapon('retort', '反撃', '親衛隊長の', ['sword'], 'sword', '盾で受けると足元に金の縁が2秒残る。次の通常攻撃の前に、盾で一度打つ。途中で狙いを変えられる。'),
  weapon('scissor', '挟み斬り', '裁断師の', ['sword'], 'cut', '二打目は前を斬り、背後を盾で打って守る。盾を前に押す剣なら、背後を刃で払う。'),
  weapon('disarm', '割り込み', '決闘場の', ['sword'], 'poiseDmg', '敵が振りかぶった時に通常攻撃の初段を当てる。雑兵なら2.5秒に一度その攻撃を止め、強敵なら体勢を大きく削る。'),
  weapon('pursuit', '追撃', '追っ手の', ['sword', 'great'], 'move', '自分の一打で倒してから2秒間、間合いの外の敵を狙うと踏み込む先に印が出る。通常攻撃で一度だけそこまで踏み込む。'),
  // 両手武器。敵をどちらに運び、何にぶつけるか。
  weapon('hook', '巻き込み', '伐採場の', ['great'], 'melee', '二打目が外側まで届き、かかった敵を三打目の落ちる場所へたぐる。'),
  weapon('hew', '切り倒し', '切り株村の', ['great'], 'cut', '通常攻撃で一度に2体以上を斬ると、背後に残った敵まで薙ぐ。回避で振りを止めると届かない。'),
  weapon('trail', '炎の軌跡', '炭運びの', ['great'], 'fire', '通常攻撃の後、2秒以内にもう一度振ると、足元から前の位置まで地面が燃える。壁や深い水で止まる。'),
  weapon('cleave', '断頭', '処刑台の', ['great', 'mace'], 'crit', '三打目で体勢の崩れた雑兵を仕留める。強敵には代わりに傷口を開いて出血させる。'),
  weapon('toss', '投げ返し', '採石夫の', ['great', 'mace'], 'blunt', '三打目で飛ばした敵の体が、進む先で別の敵を打つ。巻き込めるのは一体につき一度。'),
  // 槍。間合い、角度、手放した槍。
  weapon('spit', '串刺し', '猪狩りの', ['spear'], 'pierce', '三突き目は二倍の間合い。貫いた敵を穂先の向きにまとめて押し出す。柵を越え、石壁で止まる。'),
  weapon('brace', '迎撃', '方陣兵の', ['spear'], 'poiseDmg', '静止して出す一突き目で0.75秒、穂先に入る敵を止める。離れるか、武器を替えると解ける。'),
  weapon('butt', '石突き', '古参兵の', ['spear'], 'spear', '二突き目で近くの敵を弾き、柄を返して背後も払う。踏み込まずに下がる。根に捕まると下がれない。'),
  weapon('harpoon', 'ハープーン', '沼漁師の', ['spear'], 'melee', '穂先で遠い敵に通常攻撃を当てると引き寄せる。近い敵には出血を与える。'),
  weapon('javelin', 'ジャベリン', '猟騎兵の', ['spear'], 'shot', '三突き目で貫いた敵をすり抜け、奥へ槍の影を飛ばす。刺さった影も6秒間「投げ槍」の本数に入る。'),
  // 鈍器。撃点を中心とする衝撃。
  weapon('quarry', '鎧砕き', '鍛冶頭の', ['mace'], 'poiseDmg', '通常攻撃で盾や硬い殻を割り、3秒間どちらからの攻撃も通す。'),
  weapon('quake', '余震', '鐘撞きの', ['mace'], 'area', '三打目を落とした地面が三度揺れる。踏み込んだ敵の体勢を一体一度、大きく削る。柵や壁を越えない。'),
  weapon('gong', '共鳴', '鐘鋳物師の', ['mace'], 'blunt', '一打目で近い5体までに鈴を付け、受ける傷を2割増す。2.7秒以内の三打目で鈴が外れ、周囲も一度打つ。'),
  weapon('rubble', '石つぶて', '石投げ兵の', ['mace'], 'shot', '三打目で石を三つ打ち上げ、壁の向こうにも落とせる。照準を遠くに置くほど奥へ飛ぶ。'),
  weapon('batter', '突き破り', '門破りの', ['mace', 'great'], 'armor', '前へ進みながら初撃を当てると、敵を左右にはじいて道を作る。'),
  weapon('giant', '巨人狩り', '谷の猟師の', blade, 'poiseDmg', '巨体や土地の主の脇や背を打つと、足を鈍らせて体勢を削る。'),

  // 手甲。払いの角度、落とす位置、仕掛ける場所を選ぶ。
  worn('wallop', '壁激突', '解体屋の', 'hands', 'poiseDmg', '直接の一打で敵を強く突き飛ばす。壁や柵にぶつけると追加で体力と体勢を削る。同じ敵には2.1秒に一度。盾で作った石壁にも効く。'),
  worn('setpiece', '設置', '罠師の', 'hands', 'far', '攻撃技を狙った所に16秒間仕掛ける。敵が踏むと発動。1秒待って火が三つ灯ると威力が45%増す。移動・召喚・防御などを除く。'),
  worn('load', '溜め打ち', '大槌使いの', 'hands', 'melee', '1秒攻撃を休むと次の通常攻撃で正面の敵弾を叩き落とす。頭上や壁の先へは届かない。体勢を削る力も倍。'),
  worn('switch', '回り込み', '盗賊の', 'hands', 'crit', '通常攻撃で正面から打ち、4秒以内に背中の印を通常攻撃で狙う。敵が出血し、気力が16戻る。'),
  worn('snatch', '引き寄せ', '縄打ちの', 'hands', 'melee', '遠くの敵に直接技を当てると手元へ引く。動かせない相手には印を刻む。'),
  // 靴
  worn('double', '分身', '替え玉の', 'feet', 'ally', '回避を始めた所に、敵をおびき寄せる分身を2秒残す。4秒に一度。'),
  worn('razor', 'すれ違い斬り', '追い剥ぎの', 'feet', 'bleed', '回避ですり抜けた敵を斬り、足を負傷させる。'),
  worn('slip', '脱出', '渡し場の', 'feet', 'move', '足止めや鈍足を回避で振りほどく。足元の縄がほどけて、近くの敵の足に絡む。'),
  worn('rewind', '折り返し', '旅芸人の', 'feet', 'dodge', '回避の終わりから1秒以内にもう一度回避すると、通った線をたどり元の位置へ斬り戻る。'),
  // 胴
  worn('lining', '裏地の油', '灯油商の', 'body', 'fire', '敵に打たれると足元へ油が漏れる。次の通常攻撃で火花を飛ばし、引火させる。5秒に一度。'),
  worn('anchored', '踏ん張り', '船大工の', 'body', 'armor', '立ち止まると吹き飛ばされない。2秒以内に歩き出すと、その方向へ体当たりする。強打を受けるほど遠くへ踏み込む。'),
  worn('stitch', '縫合', '縫い師の', 'body', 'hp', '縫い目の敵を3秒以内に直接打つと、傷の半分近くが塞がる。同じ敵に通常攻撃で続けては縫えない。糸が交わったら技で返す。'),
  worn('molt', '脱皮', '蛭飼いの', 'body', 'rot', '回避で燃焼と腐敗を振り払い、3秒残る抜け殻に移す。踏んだ敵に一度ずつうつる。'),
  // 兜
  worn('watcher', '看破', '異端狩りの', 'head', 'crit', '背後から迫る敵か、地中の墓蟲を一体見破る。足を止め、3秒間印を付ける。4秒に一度。主には効かない。'),
  worn('cross', '十字撃ち', '十字軍の', 'head', 'area', '敵が近くに3体以上いると、対応する技を前後左右に放つ。各方向の総威力は6割。一体に当たるのは一方向分。2.5秒に一度。'),
  worn('drummer', '突撃命令', '軍楽隊の', 'head', 'ally', '通常攻撃の三打目で、起こした骸や守り人の影が狙った敵を囲んで打つ。狭い場所では入れる人数まで。'),
  worn('gravewax', '骸の護り', '蝋燭職人の', 'head', 'hp', '技を使い、足元の骸一つで護りを得る。強い護りがある時、護りの祈りや骸を使う技には残す。'),
  // 指
  worn('contagion', '感染', '隔離病棟の', 'ring', 'rot', '出血か腐敗のある敵を直接打つ。どちらも患っていない近くの敵、三体までに同じ病がうつる。'),
  worn('bite', 'ライフスティール', '吸血鬼の', 'ring', 'leech', '技を直接当てて出血させる。4秒以内に通常攻撃を当てると最大体力の3.5%を吸う。ほかの吸収と上限は共通。'),
  worn('echo', 'エコー', '洞窟番の', 'ring', 'spirit', '違う攻撃技を2秒以内につなぐと、後の技が一拍遅れて半分の威力でもう一度出る。移動と召喚は除く。'),
  worn('radius', '範囲拡大', '測量士の', 'ring', 'area', '技を使わず3秒待つと、次の技の範囲や飛び道具の当たる幅が45%広がる。召喚を除く。'),
  worn('exchange', '薬の共有', '墓荒らしの', 'ring', 'hp', '薬の半分までを負傷した仲間に分ける。自分が無傷でも可。倒れた仲間の残り火は5秒、3か所まで。拾うと気力が24戻る。'),
  // 首
  worn('mourner', '弔い', '弔い女の', 'amulet', 'ally', '仲間が殺されると、倒れた所へ周りの敵を引き寄せる。殺した敵が見えれば足枷を掛ける。主には効かない。再発動まで1.5秒。'),
  worn('brand', '残り火', '炭焼き小屋の', 'amulet', 'fire', '攻撃技の最初の命中地点に3.5秒、火が残る。火の近くの敵に通常攻撃を当てると燃え広がる。'),
  worn('martyr', '血の刃', '殉教者の', 'amulet', 'hpPct', '体力七割以上なら8秒に一度、血で攻撃技を使う。血の塊に触れる敵と、手元までの敵を一度ずつ斬る。固まる間に動くと刃の向きが変わる。'),
  worn('bellrope', '鐘綱', '呼び子の', 'amulet', 'cdr', '技を使うと足元に綱の輪が残る。輪から出て4秒以内に戻ると、その技の残りクールダウンが半分になる。'),
];

const all = [...COMMON, ...FINDS];
export const VIRTUES: Record<string, Virtue> = Object.fromEntries(all.map(v => [v.id, v]));
export const VIRTUE_IDS: readonly string[] = all.map(v => v.id);

const conflicts: readonly string[][] = [
  ['flame', 'hallow', 'blight'], ['stake', 'fan'], ['stake', 'plunge'], ['bank', 'return'],
  ['spit', 'harpoon'], ['butt', 'harpoon'], ['toss', 'cleave'],
  ['javelin', 'spit'], ['miniature', 'radius'], ['gatewall', 'snatch'],
];
export const compatible = (id: string, others: readonly string[]): boolean =>
  !others.includes(id) && !conflicts.some(ids => ids.includes(id) && others.some(v => ids.includes(v)));

export function virtuesFor(kind: ItemKind, aim?: string, family?: Family): Virtue[] {
  return all.filter(v => v.kinds.includes(kind) && (!v.weapon || !family || v.weapon.includes(family)) && (!aim || v.aims.includes(aim)));
}

const LOCAL_CHANCE = 0.55;

/** 既製品は基本の細工だけ。土地の得意な技は同じ部位に候補があるときに優先する。 */
export function rollVirtues(rng: Rng, kind: ItemKind, family: Family | undefined, count: number, gifts?: readonly string[], basic = false, omit: readonly string[] = []): string[] {
  const pool = virtuesFor(kind, undefined, family).filter(v => (!basic || !v.foundOnly) && !omit.includes(v.id));
  const out: string[] = [];
  while (out.length < count) {
    const can = pool.filter(v => compatible(v.id, out));
    if (!can.length) break;
    const fav = gifts ? can.filter(v => gifts.includes(v.id)) : [];
    out.push(rng.pick(fav.length && rng.chance(LOCAL_CHANCE) ? fav : can).id);
  }
  return out;
}

/** 同じ固有品に付いたことのない細工を優先する。土地・主から引く重みと、
 * どこでも引ける重みの両方に掛ける。候補が一つの土地でも同じ物ばかりにならない。
 * 抽選は通常と同じ回数。手記を読んだり品を分解したりしても次の品は変わらない。 */
export function relicGift(rng: Rng, pool: readonly Virtue[], gifts?: readonly string[], seen?: readonly string[]): string {
  const local = gifts ? pool.filter(v => gifts.includes(v.id)) : [];
  const weight = (v: Virtue) => seen?.includes(v.id) ? 1 : 4;
  const total = (list: readonly Virtue[]) => list.reduce((n, v) => n + weight(v), 0);
  const sum = total(pool);
  let from = pool, totalWeight = sum;
  if (local.length) {
    const close = total(local);
    const here = LOCAL_CHANCE * close / local.length;
    const anywhere = (1 - LOCAL_CHANCE) * sum / pool.length;
    if (rng.chance(here / (here + anywhere))) { from = local; totalWeight = close; }
  }
  let n = rng.next() * totalWeight;
  for (const v of from) { n -= weight(v); if (n < 0) return v.id; }
  return from[from.length - 1].id;
}
