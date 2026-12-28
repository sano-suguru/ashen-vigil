// 戦利品を見て次の獲物を選ぶ時の手掛かり。組み合わせ自体にボーナスは設けない。
import type { Game } from './game';
import type { Item, Family, SlotName } from './types';
import { VIRTUES, compatible } from './properties';
import { BASES, familyOf, overlaps, slotFor } from './gear';
import { GIFTS, REGIONAL, TROPHY, spoils } from './rewards';
import { WORLD } from './places';

export type Wish = NonNullable<Game['wish']>;
export const fitsWish = (it: Item, w: Game['wish']): boolean =>
  !!w && (!w.slot || w.slot === it.kind) && it.virtues.includes(w.id) && (!w.pair || it.virtues.includes(w.pair)) &&
  (!w.family || it.kind === 'weapon' && familyOf(it) === w.family);

interface Pair { lhs: string; rhs: string; use: string }
const join = (lhs: string, rhs: string, use: string): Pair => ({ lhs, rhs, use });
export const PAIRS: readonly Pair[] = [
  join('bank', 'fork', '壁の角を撃ち、跳ね返る矢と左右へ散る破片で道の曲がりを塞ぐ。'),
  join('fan', 'drill', '扇の先を群れの前列に合わせ、後ろの射手まで抜く。自分の柵で道を絞ると狙いやすい。'),
  join('relay', 'hound', '飛び回る一体に最初の一発だけ届かせ、周りの群れへ飛び移らせる。'),
  join('stake', 'wallop', '真後ろが壁の相手を狙う。聖堂なら杭の床の奥に柵を立てておく。'),
  join('return', 'salvo', '二射目が出てから横へ動き、二本の帰り道で広く薙ぐ。'),
  join('tripwire', 'setpiece', '弦を渡した先に攻撃技を仕掛け、足を取られた群れを迎える。'),
  join('plunge', 'bounty', '射手に札が付いたら壁に隠れ、三射目を頭上に落とす。仕留めれば技がすぐに使える。'),
  join('bank', 'tripwire', '壁伝いに射てば、曲がり角の向こうにも弦を渡せる。'),
  join('drill', 'stake', '路地の突き当たりへ向けて引く。手前を抜き、押された後列を壁際に留める。'),
  join('conduit', 'beacon', '灯のそばに集まった敵の両端を交互に狙い、間に光の筋を引く。'),
  join('conduit', 'drill', '縦に並ぶ敵の奥まで一射で抜き、命中した場所同士をつなぐ。'),
  join('ferry', 'mourner', '群れの奥の骸を起こす。倒されると周りを引き込むので、次の一射をそこへ。'),
  join('ferry', 'drummer', '一、二射目で骸から兵を起こし、三射目を撃つ方角に集める。'),
  join('satellites', 'snatch', '灯を身にまとってから遠い敵に技を当て、灯の通るあたりへ引き寄せる。'),
  join('reflect', 'anchored', '弓兵に盾を向けたまま踏ん張る。歩兵の打撃を受けたら、蓄えた勢いで射手へ詰める。'),
  join('retort', 'stitch', '盾で受けた相手を覚える。すぐ同じ相手に初段を返せば傷が塞がる。'),
  join('scissor', 'rearguard', '囲まれたら敵を前後に置き、二打目で両側を払い、戻る気力で抜ける。'),
  join('disarm', 'shards', '敵が振りかぶった所に初段を当てる。崩れた相手を続けて叩き、周りに骨片を飛ばす。'),
  join('pursuit', 'ossuary', '群れの端から一体ずつ仕留め、飛び散る骨の中へ踏み込む。'),
  join('retort', 'reflect', '遠くの射手には盾の面を向け、詰め寄った歩兵には盾の縁で反撃する。'),
  join('hook', 'hew', '二振り目で左右から集める。二体以上を同時に斬れば後方も払える。'),
  join('trail', 'pyre', '一振りごとに下がる。焼けた道を追ってくる先頭を倒し、後続に火を渡す。'),
  join('cleave', 'piledriver', '技の後に強まる一打で体勢を削り、三打目までに膝を折らせる。'),
  join('toss', 'batter', '踏み込んで開いた列に回り込む。三打目で近い一体を残りの群れに投げ込む。'),
  join('spit', 'wallop', '一列に誘い、三突き目を壁へ向ける。間に杭の床を敷けば押すたびに通せる。'),
  join('brace', 'sentry', '動かず初突きで道を押さえ、足場が固まったらその場から技を放つ。'),
  join('butt', 'caltrops', '後ろへ退いたら続けて回避し、追って来た足元へ鉄菱を置く。'),
  join('harpoon', 'contagion', '遠い敵を引き込み、近くで穂先を抜く。血を引く相手を打って周りにうつす。'),
  join('javelin', 'gatewall', '前から打たれて押し返した敵に、三突き目の槍を投げる。'),
  join('quarry', 'gong', '鎧の継ぎ目に一打目を入れたら、敵を替えても最初の一体の位置で三打目が響く。'),
  join('quake', 'shards', '三打目の跡に追手を踏み込ませる。体勢を失った所を叩く。'),
  join('rubble', 'gatewall', '正面を押し返して一息ついたら、柵の向こうの射手へ石を落とす。'),
  join('toss', 'wallop', '横に広がる列へ一体投げ込み、外れた敵は壁で受け止める。'),
  join('giant', 'razor', '踏みつけをすり抜けて脚の裏へ。振り向かれる前に斬りつける。'),
  join('flame', 'pyre', '燃えた一体を足止め役にする。後続が追いつく所で倒し、そこを火葬場にする。'),
  join('blight', 'bloom', '先頭を腐らせてから倒せば、足を取られた後列をまとめて狙える。'),
  join('hallow', 'shards', '射手の手前で前衛を崩し、背後に骨片を飛ばす。胸の聖印が一発を受ける間に次の敵へ詰める。'),
  join('rift', 'quarry', '殻を割った相手の背後まで地割れを通すよう、三打目の前に位置を直す。'),
  join('second', 'hook', '二振り目でかき集めた先へ三振り目を置く。退いた後の一打は影に任せる。'),
  join('butcher', 'contagion', '三打目で血を抜く前に、出血した敵を群れの中でもう一度打つ。'),
  join('gale', 'bounty', '前衛の向こうに札の付いた射手を置く。三打目の刃を通し、射手を仕留めて技の待ち時間を消す。'),
  join('duel', 'switch', '初段の傷を残したら、反撃を引きつけて背へ回り、急所を突く。'),
  join('knives', 'wallop', '壁際に押し込んだ敵へ三打目を振る。離れた相手には短剣が飛ぶ。'),
  join('stubble', 'lining', '油が漏れたら退く。火の跡を追ってきた敵へ、油に火が付く間合いから通常攻撃を放つ。'),
  join('landing', 'cleave', '二打の後に囲まれたら、回避で着地の衝撃を入れ、崩れた敵を狙う。'),
  join('furnace', 'pyre', '囲まれて逆火が出たら、すでに弱った相手から仕留めて火を残す。'),
  join('window', 'pawned', '体力を使って踏み留まる時の保険。硝子が割れたら次の契約を急がない。'),
  join('spines', 'rearguard', '囲まれた時に返す棘と、戻る気力で撃つ技を重ねる。'),
  join('stray', 'ossuary', '一体を確実に仕留める。集まった敵には骨が、離れた敵には魂が飛ぶ。'),
  join('belfry', 'piledriver', '満ちた気力で技を使う。鐘でひるんだ敵に重い一打を入れる。'),
  join('tally', 'miniature', '六体目を倒したら、大きな相手に的を絞って、次の技を使う。'),
  join('quack', 'sentry', '薬を飲んで煙の中に留まる。追手が足を鈍らせた隙に足場を固める。'),
  join('nightwatch', 'double', '薬の後は、分身に気を取られた相手の背へ回って打つ。'),
  join('slip', 'harpoon', '泥に取られたら敵の脇をすり抜ける。遅れた相手だけを槍の返しで引き抜く。'),
  join('rewind', 'bellrope', '技で付けた輪から回避で出て、もう一度回避して斬り戻り、輪を踏む。'),
  join('molt', 'caltrops', '燃やされたら敵を引きつけて回避する。鉄菱を踏む相手に抜け殻ごと火を押し付ける。'),
  join('watcher', 'setpiece', '退路に技を仕掛けて前を向く。背後の足音が止まったら、罠の向こうへ抜けて追わせる。'),
  join('bite', 'martyr', '血で技を撃ち、その相手を通常攻撃でもう一度打って傷から吸い戻す。'),
  join('exchange', 'drummer', '骸起こしで兵を集める。薬を分け、三打目で前線へ送り返す。'),
  join('echo', 'brand', '二つの攻撃技を続ける。後の技がもう一度出る間に通常攻撃で火を入れる。'),
  join('cross', 'rearguard', '群れの中央では戻る気力を使い、向きを狙う技で四方に退路を開く。'),
  join('gravewax', 'piledriver', '骸の上で技を使う。護りがあるうちに次の通常攻撃を打ち込む。'),
  join('load', 'brace', '弓を持つ敵の手前で一息待つ。矢を払い、突っ込んできた歩兵を穂先で受ける。'),
  join('radius', 'setpiece', '三秒待ってから、広くした攻撃技を敵の足元へ仕掛ける。'),
];

export interface Lead { id: string; from?: string; use?: string; together?: boolean; family?: Family }

/** 同じ部位でしか得られない場合、固有品に二枠目の細工を探させない。
 * どちらかの働きを別の部位で得られるなら、いまの一品を使い続けられる。 */
export function leads(it: Item): Lead[] {
  const family = BASES[it.base].fam;
  const out = new Map<string, Lead>();
  for (const from of it.virtues) for (const p of PAIRS) {
    const id = p.lhs === from ? p.rhs : p.rhs === from ? p.lhs : '';
    if (!id || it.virtues.includes(id)) continue;
    const v = VIRTUES[id];
    const together = it.kind !== 'ring' && v.kinds.every(k => k === it.kind);
    if (together && (it.unique || !compatible(id, [from]) || v.weapon && family && !v.weapon.includes(family))) continue;
    if (!out.has(id)) out.set(id, { id, from, use: p.use, together, family: together ? family : undefined });
  }
  for (const id of it.virtues) out.set(id, { id, family });
  return [...out.values()];
}

export function target(it: Item | null, l: Lead): Wish {
  const { id, family } = l;
  if (l.together) return { id, family, pair: l.from };
  // 両方が同じ部位につく場合でも、今の一品を残せる方に絞る。
  const kinds = VIRTUES[id].kinds;
  const slot = it && l.from && it.kind !== 'ring' && kinds.includes(it.kind) ? kinds.find(k => k !== it.kind) : undefined;
  return { id, family, slot };
}

export function sources(g: Game, id: string) {
  const has = (table: Record<string, readonly string[]>) => Object.keys(table).filter(k => table[k].includes(id));
  const fought = (k: string) => !!WORLD[g.tracks[k]];
  return {
    lands: has(REGIONAL), beasts: has(spoils).filter(fought), giants: has(TROPHY).filter(fought),
    lords: has(GIFTS).filter(fought),
    passing: !!g.sighting?.group.find.includes(id),
  };
}

/** 入口の向こうで以前に倒した相手だけを挙げる。今もいるとは限らず、組になった品の確約でもない。 */
export function huntClues(g: Game, to: string): { effect: string; kind: string }[] {
  const w = g.wish;
  if (!w || !g.flags['seen:' + to]) return [];
  const kinds = Object.keys(g.tracks).filter(k => g.tracks[k] === to && !g.flags['slain:' + k]);
  const clues: { effect: string; kind: string }[] = [];
  for (const effect of w.pair ? [w.id, w.pair] : [w.id]) {
    const kind = kinds.find(k => (TROPHY[k] ?? GIFTS[k] ?? spoils[k])?.includes(effect));
    if (kind) clues.push({ effect, kind });
  }
  return clues;
}

interface Find {
  it: Item;
  slot: SlotName;
  sought: boolean;
  rare: boolean;
  pair?: Pair;
}

/** 袋の中で替えたつもりで見せる。外れる指輪の細工や、今も両方ある組み合わせは勧めない。 */
export function discoveries(g: Pick<Game, 'items' | 'gear' | 'wish'>): Find[] {
  const gear = g.gear, before = overlaps(gear).gifts;
  const pairs = PAIRS.filter(p => !before.has(p.lhs) || !before.has(p.rhs));
  const rest = new Map<SlotName, Set<string>>();
  function link(it: Item, slot: SlotName) {
    let kept = rest.get(slot);
    if (!kept) { kept = overlaps(gear, gear[slot]).gifts; rest.set(slot, kept); }
    for (const p of pairs) {
      if (it.virtues.includes(p.lhs) && (kept.has(p.rhs) || it.virtues.includes(p.rhs)) ||
          it.virtues.includes(p.rhs) && kept.has(p.lhs)) return p;
    }
  }
  const out: Find[] = [];
  for (const it of g.items) if (!it.seen) {
    let slot = slotFor(gear, it), pair = link(it, slot);
    if (!pair && it.kind === 'ring') {
      const other = slot === 'ring1' ? 'ring2' : 'ring1';
      pair = link(it, other);
      if (pair) slot = other;
    }
    out.push({ it, slot, pair, sought: fitsWish(it, g.wish),
      rare: it.rank === 0 && it.virtues.length > 0 || it.rank === 2 && it.virtues.length >= 3 });
  }
  return out.sort((a, b) => b.it.id - a.it.id);
}
