// 戦利品を見て次の獲物を選ぶ時の手掛かり。組み合わせ自体にボーナスは設けない。
import type { Game } from './game';
import type { Item, Family, SlotName } from './types';
import { VIRTUES, compatible } from './properties';
import { BASES, familyOf, overlaps, slotFor, rareFind, sameGifts, untouched } from './gear';
import { GIFTS, REGIONAL, TROPHY, spoils } from './rewards';
import { WORLD } from './places';

export type Wish = NonNullable<Game['wish']>;
export const fitsWish = (it: Item, w: Game['wish']): boolean =>
  !!w && (!w.unique || w.unique === it.unique) && (!w.slot || w.slot === it.kind) && it.virtues.includes(w.id) && (!w.pair || it.virtues.includes(w.pair)) &&
  (!w.family || it.kind === 'weapon' && familyOf(it) === w.family);

/** 拾い物からの分解予約は一つずつ。思い入れのある品と掘り出し物は装備欄で選ぶ。 */
export const quickScrap = (it: Item, wish: Game['wish'], reserved?: ReadonlySet<number>): boolean =>
  untouched(it,reserved) && !rareFind(it) && !fitsWish(it, wish);

interface Pair { lhs: string; rhs: string; use: string; skill?: string }
const join = (lhs: string, rhs: string, use: string, skill?: string): Pair => ({ lhs, rhs, use, skill });
export const PAIRS: readonly Pair[] = [
  join('bank', 'fork', '壁の角を撃ち、跳ね返る矢と左右へ散る破片で道の曲がりを塞ぐ。'),
  join('hound', 'bank', '敵の足元へ壁で跳ね返す。跳ねた直後はまっすぐ進み、その先で正面の敵を追い直す。'),
  join('fan', 'drill', '扇の先を群れの前列に合わせ、後ろの射手まで抜く。自分の柵で道を絞ると狙いやすい。'),
  join('relay', 'hound', '飛び回る一体に最初の一発だけ届かせ、周りの群れへ飛び移らせる。'),
  join('stake', 'wallop', '真後ろが壁の相手を狙う。聖堂なら杭の床の奥に柵を立てておく。'),
  join('stake', 'snatch', '「連ね矢」で遠くの敵を手前の杭まで引く。次は通常射撃で奥の柵へ押し戻し、縫い止める。', 'volley'),
  join('return', 'salvo', '二射目が出てから横へ動く。二本の帰り道に、行きに撃たなかった群れを入れる。'),
  join('tripwire', 'setpiece', '弦を渡した先に攻撃技を仕掛け、足を取られた群れを迎える。'),
  join('plunge', 'bounty', '射手に札が付いたら壁に隠れ、三射目を頭上に落とす。仕留めれば技がすぐに使える。'),
  join('bank', 'tripwire', '壁伝いに射てば、曲がり角の向こうにも弦を渡せる。'),
  join('drill', 'relay', '飛び移った分は貫通の数に入らない。群れの手前を撃ち、飛び移った先から奥まで抜く。'),
  join('fan', 'salvo', '最初の三本で横一列を狙う。遅れて来る一本は真ん中を通る。硬い敵に中央を合わせておく。'),
  join('tripwire', 'plunge', '二射目を奥の壁に、三射目を自分の足元に落とす。群れの来る道を弦で横切る。'),
  join('drill', 'stake', '路地の突き当たりへ向けて引く。手前を抜き、押された後列を壁際に留める。'),
  join('conduit', 'beacon', '灯のそばに集まった敵の両端を交互に狙い、間に光の筋を引く。'),
  join('conduit', 'drill', '三体を縦に並べ、一射で奥まで抜く。最初と最後の間にいる敵には糸も通る。'),
  join('ferry', 'mourner', '群れの奥の骸を起こす。射手に倒されると、見通せる射手の足が止まる。骸へ引き寄せられた敵ごと狙う。'),
  join('ferry', 'drummer', '一、二射目で骸から兵を起こし、三射目を撃つ方角に集める。'),
  join('satellites', 'snatch', '遠い敵に技を当てて片脇に引き寄せ、灯で正面へ。二体が重なったら、まとめて撃つ。'),
  join('reflect', 'anchored', '弓兵に盾を向けたまま踏ん張る。歩兵の打撃を受けたら、蓄えた勢いで射手へ詰める。'),
  join('retort', 'stitch', '盾越しに傷を負ったら、2秒以内に通常攻撃で反撃。縫い目の敵を剣で斬る。次の傷に糸が交わったら、盾打ちで返す。', 'bash'),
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
  join('duel', 'switch', '正面から初段を当て、反撃を引きつけて回避。背の切り欠きに回って急所を突く。'),
  join('knives', 'wallop', '壁際に押し込んだ敵へ三打目を振る。離れた相手には短剣が飛ぶ。'),
  join('stubble', 'lining', '油が漏れたら退く。火の跡を追ってきた敵へ、油に火が付く間合いから通常攻撃を放つ。'),
  join('landing', 'cleave', '二打の後に囲まれたら、回避で着地の衝撃を入れ、崩れた敵を狙う。'),
  join('furnace', 'pyre', '囲まれて逆火が出たら、すでに弱った相手から仕留めて火を残す。'),
  join('window', 'pawned', '体力を使って踏み留まる時の保険。硝子が割れたら次の契約を急がない。'),
  join('spines', 'rearguard', '三度打たれたら、敵を前と横に置く。四度目に棘を通し、戻る気力で技を放つ。'),
  join('stray', 'ossuary', '一体を確実に仕留める。集まった敵には骨が、離れた敵には魂が飛ぶ。'),
  join('belfry', 'piledriver', '満ちた気力で技を使う。鐘でひるんだ敵に重い一打を入れる。'),
  join('tally', 'miniature', '六体目を倒したら、大きな相手に的を絞って、次の技を使う。'),
  join('quack', 'sentry', '薬を飲み、射手と自分の間に煙を残す。矢が煙を抜ける前に足場を固める。'),
  join('nightwatch', 'double', '薬の後は、分身に気を取られた相手の背へ回って打つ。'),
  join('slip', 'harpoon', '泥に取られたら敵の脇をすり抜ける。遅れた相手だけを槍の返しで引き抜く。'),
  join('rewind', 'bellrope', '技で付けた輪から回避で出て、もう一度回避して斬り戻り、輪を踏む。'),
  join('molt', 'caltrops', '燃やされたら敵を引きつけて回避する。鉄菱を踏む相手に抜け殻ごと火を押し付ける。'),
  join('watcher', 'setpiece', '退路に技を仕掛けて前を向く。背後の足音が止まったら、罠の向こうへ抜けて追わせる。'),
  join('snatch', 'brand', '引いた敵が離れても火種は動かない。後ろに残った敵を通常攻撃で打ち、火を広げる。'),
  join('martyr', 'wallop', '敵を遠くへ飛ばすと戻る刃が外れる。壁際へ押し込むか、手前の列を戻り道に入れる。'),
  join('martyr', 'setpiece', '踏まれた所から刃が戻る。敵の進路を横切って仕掛け、反対側で待つ。'),
  join('sentry', 'setpiece', '足場が固まってから仕掛ける。二度とも同じ場所で発動するので、敵が足を止める所を選ぶ。'),
  join('bite', 'martyr', '血で技を撃ち、その相手を通常攻撃でもう一度打って傷から吸い戻す。'),
  join('exchange', 'drummer', '骸起こしで兵を集める。薬を分け、三打目で前線へ送り返す。', 'raise'),
  join('echo', 'brand', '二つの攻撃技を続ける。後の技がもう一度出る間に通常攻撃で火を入れる。'),
  join('cross', 'rearguard', '群れの中央では戻る気力を使い、向きを狙う技で四方に退路を開く。'),
  join('gravewax', 'piledriver', '骸のそばで攻撃技を使う。護りの蝋燭が灯る間に、次の通常攻撃を打ち込む。'),
  join('load', 'brace', '弓を持つ敵の手前で一息待つ。矢を払い、突っ込んできた歩兵を穂先で受ける。'),
  join('rift', 'gatewall', '前からの一撃を受ける。押し返した列に向かって、三打目で地を割る。'),
  join('second', 'landing', '二打で止めて敵の横に転がる。着地でひるんだ相手に三打目と影を重ねる。'),
  join('butcher', 'caltrops', '鉄菱を撒いて下がる。踏んだ敵も巻き込んで三打目を振り、まとめて血を弾く。'),
  join('tripwire', 'sentry', '足を止めて二射。弦に掛かった相手を狙い、固めた足場から技を重ねる。'),
  join('beacon', 'ossuary', '灯に寄ってくる間に一体を弱らせる。群れの中心に来た所で仕留めて骨を飛ばす。'),
  join('radius', 'setpiece', '三秒待ち、道いっぱいに攻撃技を仕掛ける。火が三つ灯ったら群れを誘い込む。'),
];

// 一袋分を繰り返し引く。細工から相手を逆引きし、候補が重なる時だけ上の掲載順を使う。
interface Link { pair: Pair; other: string; order: number }
const links = new Map<string, Link[]>();
PAIRS.forEach((pair, order) => {
  for (const [id, other] of [[pair.lhs, pair.rhs], [pair.rhs, pair.lhs]]) {
    const list = links.get(id) ?? [];
    list.push({ pair, other, order });
    links.set(id, list);
  }
});

export interface Lead { id: string; from?: string; use?: string; together?: boolean; family?: Family }

/** 同じ部位でしか得られない場合、固有品に二枠目の細工を探させない。
 * どちらかの働きを別の部位で得られるなら、いまの一品を使い続けられる。 */
export function leads(it: Item): Lead[] {
  const family = BASES[it.base].fam;
  const out = new Map<string, Lead>();
  for (const from of it.virtues) for (const { other: id, pair } of links.get(from) ?? []) {
    if (it.virtues.includes(id)) continue;
    const v = VIRTUES[id];
    const together = it.kind !== 'ring' && v.kinds.every(k => k === it.kind);
    if (together && (it.unique || !compatible(id, [from]) || v.weapon && family && !v.weapon.includes(family))) continue;
    if (!out.has(id)) out.set(id, { id, from, use: pair.use, together, family: together ? family : undefined });
  }
  for (const id of it.virtues) out.set(id, { id, family });
  return [...out.values()];
}

/**
 * 店で見比べる組。替えて残る装備の細工を優先するが、相手の品から開いたら
 * その品へ戻れるようにする。同じ細工をすでに身に着けていればそちらも伝える。
 */
export function shopPair(gear: Game['gear'], it: Item, items: Item[], back?: Item) {
  const now = gear[slotFor(gear, it)];
  const worn = Object.values(gear).filter(s => s && s !== now);
  const pairs = leads(it).filter(l => l.from && !l.together).map(l => ({
    id: l.id, from: l.from!, use: l.use!,
    wearing: worn.find(s => s.virtues.includes(l.id)),
    offer: items.find(s => s.kind !== it.kind && s.virtues.includes(l.id)),
  }));
  return (back && pairs.find(p => p.offer === back)) ?? pairs.find(p => p.wearing) ?? pairs.find(p => p.offer);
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

/** 左右に着ける指輪は一緒に使える。弓二本に一つずつあっても、両方の細工で撃つことはできない。 */
export function partnerGroups(it: Item, list: readonly Lead[], worn: readonly Item[], bag: readonly Item[]) {
  type Option = { w: Wish; from: string; use?: string };
  const wearing: Option[] = [], carried: Option[] = [], replace: Option[] = [], seek: Option[] = [];
  for (const l of list) {
    if (!l.from) continue;
    const w = target(it, l), match = (q: Item) => fitsWish(q, w);
    const available = worn.some(match) ? wearing : bag.some(match) ? carried : seek;
    const group = w.pair && available !== seek ? replace : available;
    group.push({ w, from: l.from, use: l.use });
  }
  return { wearing, carried, replace, seek };
}

/** 逃げ帰った後にも報酬を確かめられる。未遭遇の主や連戦の次の相手を明かさない。 */
export function facedLords(g: Game): string[] {
  return Object.keys(GIFTS).filter(id => g.tracks[id] === g.zone.id && !g.flags['slain:' + id]);
}

/** 入口の向こうで以前に戦った相手だけを挙げる。今もいるとは限らず、組になった品の確約でもない。 */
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

/** 左右を手で選んだ時はそのまま使う。手掛かりから袋に移る時は、組にしたい側を外さない。 */
export function leadSlot(gear:Game['gear'], pick:Item, wish:Wish, source:Item|null):SlotName {
  const slot=slotFor(gear,pick);
  if (pick.kind!=='ring' || wish.pair || gear[slot]===pick) return slot;
  const combines=(it?:Item|null) => it && PAIRS.some(p=>
    p.lhs===wish.id && it.virtues.includes(p.rhs) || p.rhs===wish.id && it.virtues.includes(p.lhs));
  if (source && source.kind==='ring' && !source.virtues.includes(wish.id) && combines(source)) {
    if (gear.ring1===source) return 'ring2';
    if (gear.ring2===source) return 'ring1';
  }
  // 地図の目印から戻った時は、今の左右の細工を見直す。
  const other=slot==='ring1'?'ring2':'ring1';
  return combines(gear[slot]) && !combines(gear[other]) ? other : slot;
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
  const rest = new Map<SlotName, Set<string>>();
  function link(it: Item, slot: SlotName) {
    if (!it.virtues.length) return;
    let kept = rest.get(slot);
    if (!kept) { kept = overlaps(gear, gear[slot]).gifts; rest.set(slot, kept); }
    let first: Link | undefined;
    for (const id of it.virtues) for (const q of links.get(id) ?? []) {
      if (first && q.order >= first.order) break;
      if (before.has(id) && before.has(q.other)) continue;
      if (kept.has(q.other) || it.virtues.includes(q.other)) { first = q; break; }
    }
    return first?.pair;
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
      rare: rareFind(it) });
  }
  return out.sort((a, b) => b.it.id - a.it.id);
}

/** 手元でまだ読んでいない細工を、一度ずつ紹介する。手放した品の履歴は要らない。
 * 目印、細工付きの並と三つ付きの逸品、同時に読める種類、新しさの順で代表を決める。
 * 読んだ一品に複数の細工があれば、ほかの候補からもその細工を外す。 */
export function unreadGifts(g: Pick<Game, 'items' | 'gear'>, all: readonly Find[]): Map<Item, string[]> {
  const read = overlaps(g.gear).gifts;
  for (const it of g.items) if (it.seen) for (const id of it.virtues) read.add(id);
  const show = new Map<Item, string[]>();
  const fresh = all.filter(d => !d.it.seen && d.it.virtues.length);
  fresh.sort((a, b) => Number(b.sought) - Number(a.sought) || Number(b.rare) - Number(a.rare) ||
    b.it.virtues.length - a.it.virtues.length || b.it.id - a.it.id);
  for (const { it } of fresh) {
    for (const id of it.virtues) {
      if (read.has(id)) continue;
      read.add(id);
      const ids = show.get(it);
      if (ids) ids.push(id); else show.set(it, [id]);
    }
  }
  return show;
}

const combined = (it: Item) => it.virtues.length >= (it.unique ? 1 : 2);

/** 拾った時点で手元にない組。前に拾った未読品も数え、同じ瞬間に二本拾っても先の一本だけを知らせる。 */
export function firstCombination(g: Pick<Game, 'gear' | 'items'>, it: Item): boolean {
  return combined(it) && !Object.values(g.gear).some(q => q && sameGifts(q, it)) &&
    !g.items.some(q => q.id < it.id && sameGifts(q, it));
}

/** 同じ一品にそろった取り合わせ。二つ知っていても両方付いた一本を持つとは限らない。
 * 「似た品」の比較と同様、武器の系統、部位、固有の働きを区別し、細工の順や等級は問わない。 */
export function newCombinations(g: Pick<Game, 'gear' | 'items'>, all: readonly Find[]): Find[] {
  const key = (it: Item) => {
    if (!combined(it)) return '';
    const section = it.kind === 'weapon' ? familyOf(it) : it.kind;
    return section + ':' + (it.unique ?? '') + ':' + [...it.virtues].sort().join(',');
  };
  const known = new Set<string>();
  for (const it of Object.values(g.gear)) if (it) known.add(key(it));
  for (const it of g.items) if (it.seen) known.add(key(it));
  const result: Find[] = [];
  for (const d of all) {
    if (d.it.seen) continue;
    const k = key(d.it);
    if (k && !known.has(k)) { result.push(d); known.add(k); }
  }
  return result;
}
