// 装備：土台・効果・作り方。固有装備の効きは uniques.ts。
import type { Rng } from '../core/rng';
import type { Family, Item, ItemKind, SlotName, StatKey, Wound } from './types';
import { armorCut, armorPower, heroHp, weaponPower } from './scale';
import { WEAPONS } from './weapons';
import { UNIQUES } from './uniques';
import { relicGift, rollVirtues, virtuesFor, VIRTUES } from './properties';

export interface Base { name: string; kind: ItemKind; fam?: Family; wpn?: number; armor?: number; stat?: readonly (readonly [StatKey, number])[]; names: readonly string[]; lore: readonly string[] }
/** 名は、中世ヨーロッパに実在した武具から、造りごとの絵（art/stack/arms.ts・ui/weapon-art.ts）の形に合う物を選ぶ。専門書でしか見ない名（ギャンベゾンなど）は、遊ぶ人が形を思い浮かべられないので、通りのよい呼び名に替える。 */
export const BASES: Record<string, Base> = {
  sword: { name: '剣と盾', kind: 'weapon', fam: 'sword', wpn: 1, stat: [['armor', 8]], names: ['バゼラード', 'ファルシオン', 'ロングソード', 'バスタードソード'], lore: ['欠けた刃は、パンを切るのにも使われていた。', '市場の見回りが下げていた。鞘の方が立派だった。', '革の巻き直しが三度。持ち主は三人いたらしい。', '翼の形の鍔に、祝福を受けた日付が彫ってある。その冬に都が落ちた。'] },
  great: { name: '両手武器', kind: 'weapon', fam: 'great', wpn: 1, names: ['フェリングアックス', 'ツヴァイヘンダー', 'ハルバード', 'バトルアックス'], lore: ['薪小屋の壁に、掛かっていた跡だけが残る。', '倍の給金をもらう兵の剣。給金は二月分、未払いだった。', '門を守る列の得物。長さを揃えるため、柄の端が切ってある。', '両の刃で減り方が違う。片方は人に、片方は扉に使われた。'] },
  spear: { name: '槍', kind: 'weapon', fam: 'spear', wpn: 1, names: ['ピッチフォーク', 'スピア', 'パルチザン', 'トライデント'], lore: ['干し草の匂いが抜けない。', '同じ長さの物が四百本作られ、同じ朝に配られた。', '旗の色で隊が分かった。今は泥の色しかない。', '堀の魚を突くのに使った番兵がいて、鞭で打たれた。'] },
  mace: { name: '鈍器', kind: 'weapon', fam: 'mace', wpn: 1, names: ['モール', 'ウォーピック', 'モーニングスター', 'フランジメイス'], lore: ['杭を打つ音で、村の一日が始まっていた。', '兜に空いた穴と、嘴の太さが合う。', '棘が二本足りない。どこかの骨の中にある。', '聖堂の行列で先頭が捧げ持った。使い込まれた跡は、行列の後に付いた。'] },
  bow: { name: '弓', kind: 'weapon', fam: 'bow', wpn: 1, names: ['ショートボウ', 'ロングボウ', 'コンポジットボウ', 'リカーブボウ'], lore: ['兎と鳩のための弓。', '引けるようになるまで十年。戦は半日だった。', '角と腱を膠で貼った弓。雨の日だけ、持ち主は無口になった。', '塔の射手が使った。下を見ずに射る練習をしたという。'] },
  rite: { name: '杖', kind: 'weapon', fam: 'rite', wpn: 1, names: ['ウッドスタッフ', 'ランタンスタッフ', '吊り香炉', 'ビショップスタッフ'], lore: ['曲がった先で羊の首を寄せた。', '夜に産婆を呼びに行く者が持った。油は村が出し合った。', '香の代わりに、屋根の松脂が詰めてある。', '巻いた先に小さな羊がいる。首だけが、撫でられて丸い。'] },
  helm: { name: '兜', kind: 'head', armor: 0.8, names: ['チェインコイフ', 'ケトルハット', 'バシネット', 'グレートヘルム'], lore: ['兜の下にかぶる物だが、兜はもう無かった。', '雨の日は鍋にもなった。底が焦げている。', '面頬の裏に、息で錆びた跡が口の形に残る。', '覗き穴が十字に切ってある。外から入れた傷の方が多い。'] },
  hood: { name: 'フード', kind: 'head', armor: 0.4, stat: [['spirit', 8]], names: ['リネンフード', 'ウールフード', 'ロングヴェール', '司教冠'], lore: ['誰かの寝間着から裁ってある。', '顔を隠すためでなく、寒いので皆かぶっていた。', '施療院の女たちが巻いた布。洗っても落ちない色がある。', '二つの角の片方が折れたまま、縫い留めてある。'] },
  mail: { name: '鎧', kind: 'body', armor: 1.7, names: ['チェインメイル', 'ブレストプレート', 'プレートアーマー', 'ゴシックアーマー'], lore: ['環を一つ直すたび、鍛冶は一杯飲んだ。直した所がやけに多い。', '胸の凹みを、内から叩いて戻してある。', '一人では脱げない。だから、着たまま歩いている者がいる。', '襞の一筋ごとに磨かれている。磨いた者の名は、籠手の裏にあった。'] },
  leather: { name: '革鎧', kind: 'body', armor: 1.1, stat: [['move', 3]], names: ['レザージャーキン', 'パデッドアーマー', 'ブリガンダイン', 'レザーキュイラス'], lore: ['牛の焼き印が、背中にそのまま残っている。', '綿の間から、手紙が出てきた。買い物の書き付けだった。', '鋲の裏の鉄板は、鍋の蓋から取ってある。', '煮て固めた革。雨に濡れると、犬がついて来る。'] },
  robe: { name: '衣', kind: 'body', armor: 0.6, stat: [['spirit', 15], ['spiritRegen', 8]], names: ['チュニック', 'カソック', 'プリーストローブ', 'ビショップローブ'], lore: ['膝だけが擦り切れている。', 'ボタンは三十三。下の三つが無い。', '袖の縁の糸は金に見えて、よく見れば麦藁だった。', '背の刺繍は、後ろに並ぶ者のためにある。列は、もう無い。'] },
  gauntlets: { name: '手甲', kind: 'hands', armor: 0.6, names: ['レザーグローブ', 'チェインミトン', 'ガントレット', 'ゴシックガントレット'], lore: ['片方だけ新しい。', '指を分けない造りなので、祈る時も外さなかった。', '指の節が一つずつ動く。中指だけ、動かない。', '見せるための籠手。拳の所だけ、使われている。'] },
  boots: { name: '靴', kind: 'feet', armor: 0.6, stat: [['move', 4]], names: ['レザーシューズ', '鋲打ちブーツ', 'サバトン', 'グリーヴ'], lore: ['裏返して縫った靴。帰りの道は歩いていない。', '鋲の数だけ、石畳に火花が出た。', '尖った爪先を、歩くために切り落としてある。', '脛の内側に、鐙の擦れた跡。馬は食べられた。'] },
  ring: { name: '指輪', kind: 'ring', names: ['鉄の指輪', '銅の指輪', '銀の指輪', '印章指輪'], lore: ['釘を曲げた物。それでも、内側は滑らかに磨いてある。', '指が緑になる。それを見て笑った者がいた。', '骨から外した時、軽い音がした。', '蝋に押せば、誰も住まない家の紋が出る。'] },
  charm: { name: '首飾り', kind: 'amulet', names: ['骨の護符', '木彫りの聖印', '銀の聖印', '古い聖印'], lore: ['何の骨かは、聞かない方がいいと言われた。', '子供の歯の跡がある。', '裏に、値と日付。質屋の字だ。', '彫られた顔は、今の聖者の誰とも似ていない。'] },
};
export const BY_KIND: Record<ItemKind, readonly string[]> = { weapon: ['sword', 'great', 'spear', 'mace', 'bow', 'rite'], head: ['helm', 'hood'], body: ['mail', 'leather', 'robe'], hands: ['gauntlets'], feet: ['boots'], ring: ['ring'], amulet: ['charm'] };
export const SLOTS: readonly { slot: SlotName; kind: ItemKind; name: string }[] = [
  { slot: 'weapon', kind: 'weapon', name: '武器' }, { slot: 'head', kind: 'head', name: '頭' }, { slot: 'body', kind: 'body', name: '体' }, { slot: 'hands', kind: 'hands', name: '手' },
  { slot: 'feet', kind: 'feet', name: '足' }, { slot: 'ring1', kind: 'ring', name: '指輪' }, { slot: 'ring2', kind: 'ring', name: '指輪' }, { slot: 'amulet', kind: 'amulet', name: '首' },
];

/**
 * 店・鍛冶・拾った時の比較で示す相手と、指を指定しなかった装備先を揃える。
 * 空いていれば両方の数値を得る。塞がっていれば、同じ固有品より別の働きを残す。
 */
export function slotFor(gear: Partial<Record<SlotName, Item>>, it: Item): SlotName {
  if (it.kind !== 'ring') return SLOTS.find(s => s.kind === it.kind)!.slot;
  const { ring1: a, ring2: b } = gear;
  if (it === a || it === b) return it === a ? 'ring1' : 'ring2';
  if (!a) return 'ring1';
  if (!b || it.unique && it.unique === b.unique && it.unique !== a.unique) return 'ring2';
  return 'ring1';
}

/** 効果：表示の形・付く装備・段階ごとの値。grow は段階に比例して伸びる量。 */
export interface Affix { key: StatKey; text: string; kinds: readonly ItemKind[]; lo: number; hi: number; grow: number; w: number }
const J: ItemKind[] = ['ring', 'amulet'], A: ItemKind[] = ['head', 'body', 'hands', 'feet'], G: ItemKind[] = ['hands', 'ring', 'amulet', 'weapon'];
export const AFFIXES: readonly Affix[] = [
  { key: 'dmg', text: '与えるダメージ +{}%', kinds: ['weapon', 'amulet'], lo: 5, hi: 9, grow: 0.35, w: 6 },
  { key: 'cut', text: '斬撃ダメージ +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'pierce', text: '刺突ダメージ +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'blunt', text: '打撃ダメージ +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'fire', text: '火ダメージ +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'holy', text: '聖ダメージ +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'taint', text: '穢れダメージ +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'crit', text: 'クリティカル率 +{}%', kinds: ['weapon', 'hands', 'ring', 'amulet'], lo: 2, hi: 4, grow: 0.08, w: 7 },
  { key: 'critDmg', text: 'クリティカルダメージ +{}%', kinds: ['weapon', 'hands', 'ring', 'amulet'], lo: 10, hi: 18, grow: 0.5, w: 6 },
  { key: 'speed', text: '攻撃速度 +{}%', kinds: ['weapon', 'hands'], lo: 3, hi: 6, grow: 0.1, w: 6 },
  { key: 'hp', text: '体力 +{}', kinds: [...A, ...J], lo: 8, hi: 15, grow: 2.1, w: 11 },
  { key: 'hpPct', text: '体力 +{}%', kinds: ['body', 'amulet'], lo: 3, hi: 6, grow: 0.1, w: 4 },
  { key: 'regen', text: '体力が毎秒 {} 回復', kinds: ['body', 'ring', 'head'], lo: 0.6, hi: 1.2, grow: 0.12, w: 5 },
  { key: 'spirit', text: '気力 +{}', kinds: ['head', ...J], lo: 6, hi: 12, grow: 0.5, w: 7 },
  { key: 'spiritRegen', text: '気力の回復 +{}%', kinds: ['head', 'body', ...J], lo: 8, hi: 14, grow: 0.4, w: 7 },
  { key: 'spiritHit', text: '通常攻撃の命中で気力 +{}', kinds: ['weapon', 'ring'], lo: 1, hi: 1.6, grow: 0.03, w: 5 },
  { key: 'armor', text: '防御力 +{}', kinds: A, lo: 7, hi: 12, grow: 1.7, w: 9 },
  { key: 'resist', text: '火・聖・穢れの耐性 +{}%', kinds: [...A, ...J], lo: 4, hi: 8, grow: 0.12, w: 7 },
  { key: 'move', text: '移動速度 +{}%', kinds: ['feet'], lo: 3, hi: 6, grow: 0.08, w: 9 },
  { key: 'leech', text: '直接奪った体力の {}% を吸収', kinds: ['weapon', 'ring'], lo: 0.4, hi: 0.8, grow: 0.015, w: 4 },
  { key: 'cdr', text: 'クールダウン -{}%', kinds: ['head', 'amulet', 'hands'], lo: 3, hi: 6, grow: 0.1, w: 5 },
  { key: 'area', text: '技の範囲 +{}%', kinds: ['weapon', 'amulet', 'head'], lo: 4, hi: 8, grow: 0.14, w: 5 },
  { key: 'dur', text: '効果時間 +{}%', kinds: ['amulet', 'head', 'feet'], lo: 6, hi: 12, grow: 0.2, w: 3 },
  { key: 'ally', text: '仲間・罠・設置技の強さ +{}%', kinds: ['weapon', ...J, 'head'], lo: 9, hi: 16, grow: 0.55, w: 4 },
  { key: 'thorns', text: '近くの敵に打たれると {} のダメージを返す', kinds: ['body', 'head'], lo: 6, hi: 10, grow: 2.2, w: 3 },
  { key: 'heal', text: '回復量 +{}%', kinds: ['body', ...J], lo: 6, hi: 12, grow: 0.25, w: 4 },
  { key: 'poiseDmg', text: 'のけぞらせる力 +{}%', kinds: ['weapon', 'hands'], lo: 8, hi: 14, grow: 0.3, w: 4 },
  { key: 'cost', text: '技の消費気力 -{}%', kinds: ['head', 'ring'], lo: 3, hi: 6, grow: 0.1, w: 4 },
  { key: 'burn', text: '燃焼ダメージ +{}%', kinds: G, lo: 12, hi: 20, grow: 0.7, w: 3 },
  { key: 'bleed', text: '出血ダメージ +{}%', kinds: G, lo: 12, hi: 20, grow: 0.7, w: 3 },
  { key: 'rot', text: '腐敗ダメージ +{}%', kinds: G, lo: 12, hi: 20, grow: 0.7, w: 3 },
  { key: 'luck', text: '良い装備の出やすさ +{}%', kinds: ['ring', 'feet'], lo: 5, hi: 10, grow: 0.2, w: 3 },
];
const EXTRA: Partial<Record<StatKey, string>> = { melee: '近接ダメージ +{}%', shot: '飛び道具のダメージ +{}%', far: '罠・設置技のダメージ +{}%', sword: '剣と盾のダメージ +{}%', great: '両手武器のダメージ +{}%', spear: '槍のダメージ +{}%', mace: '鈍器のダメージ +{}%', bow: '弓のダメージ +{}%', rite: '杖のダメージ +{}%', prayer: '祈りのダメージ +{}%', flask: '薬の数 +{}', poise: 'のけぞりにくさ +{}%', dodge: '続けて回避できる数 +{}', taken: '受けるダメージ +{}%', wpn: '攻撃力 {}' };
const TEXT = new Map<StatKey, string>([...AFFIXES.map((a) => [a.key, a.text] as const), ...(Object.entries(EXTRA) as [StatKey, string][])]);
export const fmt = (n: number): string => (Math.abs(n) < 10 && n % 1 ? n.toFixed(1) : String(Math.round(n)));
// 攻撃力は一段 0.75。比較の矢印だけを丸めると 20 → 19 なのに 0.8 下がったように見える。
// 防具は基礎値と追加分を合算してから、二品を同じ桁にそろえて差を取る。
export function shownValue(k: StatKey, value: number): number {
  const scale = k === 'wpn' ? 100 : 10;
  return Math.sign(value) * Math.round(Math.abs(value) * scale) / scale;
}
export function shownDelta(k: StatKey, now: number, old: number): number {
  return shownValue(k, shownValue(k, now) - shownValue(k, old));
}

// 消費量が減る時、軽減率は上がる。単体では負担がどう変わるかを見せ、
// 差や伸び幅には、矢印の向きが数の大小と一致する名前と単位を使う。
export function changeLabel(k: StatKey): string {
  if (k === 'cost') return '消費気力軽減';
  if (k === 'cdr') return 'クールダウン短縮';
  if (k === 'regen') return '毎秒の自然回復';
  if (k === 'hpPct') return '最大体力補正';
  return affixName(k);
}
export function changeUnit(k: StatKey): string {
  return TEXT.get(k)?.includes('{}%') ? '%' : '';
}

const roundRoll = (v: number) => v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
/** 抽選した現物、鍛冶の見本、鍛えた時の上下限を同じ丸め方にする。 */
export function affixBounds(d: Affix, level: number): [number, number] {
  const n = d.grow * (level - 1);
  return [roundRoll(d.lo + n * 0.8), roundRoll(d.hi + n)];
}
export function affixRange(d: Affix, level: number): string {
  const [lo, hi] = affixBounds(d, level);
  return d.text.replace('{}', lo === hi ? String(lo) : `${lo}〜${hi}`);
}
export function affixText(k: StatKey, v: number): string {
  const t = TEXT.get(k) ?? `${k} +{}`, n = String(Math.abs(shownValue(k, v)));
  if (k === 'regen' && v < 0) return `自然回復が毎秒 ${n} 減る`;
  return v < 0 ? t.replace('+{}', `-${n}`).replace('-{}', `+${n}`).replace('{}', `-${n}`) : t.replace('{}', n);
}
/** 数を抜いた能力の名（鍛冶で向きを選ぶ時など）。文の途中に数が入る物は、抜くと読めないので短い名を持つ。 */
const SHORT: Partial<Record<StatKey, string>> = { hpPct: '体力（%）', leech: '体力吸収', regen: '体力の回復', thorns: 'ダメージ反射' };
export const affixName = (k: StatKey): string => SHORT[k] ?? (TEXT.get(k) ?? k).replace(/ [+-]?\{\}%?/, '');

export const RANK_NAMES = ['並', '良品', '逸品', '固有'] as const;
/** 良い物は「持ち主・土地・役目＋武具の名」。宿る効果か、いちばん上の能力から持ち主が決まる（名を見れば何が付いているか見当がつく）。 */
const OWNER: Partial<Record<StatKey, string>> = { dmg: '傭兵の', cut: '剣闘士の', pierce: '槍兵の', blunt: '鍛冶屋の', fire: '炭焼きの', holy: '修道士の', taint: '溺れ村の', crit: '見張り塔の', critDmg: '刺客の', speed: '伊達者の', hp: '農夫の', hpPct: '木こりの', regen: '産婆の', spirit: '見習い修道士の', spiritRegen: '隠者の', spiritHit: '従騎士の', armor: '砦の', resist: '巡礼の', move: '伝令の', leech: '蛭取りの', cdr: '書記の', area: '羊飼いの', dur: '蝋燭屋の', ally: '犬飼いの', thorns: '茨村の', heal: '施療院の', poiseDmg: '石工の', cost: '貧者の', burn: '窯場の', bleed: '屠場の', rot: '疫病墓地の', luck: '墓荒らしの' };
/** 絵と名の等級（0〜3）。 */
export const gradeOf = (it: Pick<Item, 'level' | 'make'>): number => it.make ?? Math.min(3, Math.floor(it.level / 12));

export const patternName = (it: Item) => it.unique ? UNIQUES[it.unique].name : BASES[it.base].names[gradeOf(it)];

/** 同じ固有品、または元の形が同じ品。持ち主の名も、細工の並び順も区別しない。 */
export const samePattern = (a: Item, b: Item): boolean => a.unique || b.unique
  ? a.unique === b.unique
  : a.base === b.base && gradeOf(a) === gradeOf(b);

// 細工の並び順・数値・鍛えた回数を問わず、同じ取り合わせを残したまま着替えられる品。
// 同じ部位に限る。武器は系統をまたぐと使える技が変わる。固有品の専用の働きも外せない。
export const sameGifts = (a: Item, b: Item): boolean => a.kind === b.kind && a.unique === b.unique &&
  a.virtues.length > 0 && a.virtues.length === b.virtues.length &&
  (a.kind !== 'weapon' || familyOf(a) === familyOf(b)) && a.virtues.every(id => b.virtues.includes(id));

export function alternatives(sample: Item, stock: readonly Item[]) {
  const patterns = stock.filter(it => samePattern(sample, it));
  const gifts = stock.filter(it => sameGifts(sample, it));
  return { patterns, gifts, count: new Set([...patterns, ...gifts]).size };
}

export function itemOwner(it: Item): string {
  if (it.unique) return '';
  if (it.virtues.length) return VIRTUES[it.virtues[0]].owner;
  return it.rank > 0 && it.affixes.length ? OWNER[it.affixes[0][0]] ?? '' : '';
}
export const itemName = (it: Item): string => itemOwner(it) + patternName(it);
export const itemLore = (it: Item): string => (it.unique ? UNIQUES[it.unique].lore : BASES[it.base].lore[gradeOf(it)]);

export function rollValue(rng: Rng, a: Affix, level: number): number {
  const v = rng.range(a.lo, a.hi) + a.grow * (level - 1) * rng.range(0.8, 1);
  return roundRoll(v);
}
/** 防具は別の武器にも持っていける。武器の物理補正はその系統が通常攻撃で使うものに限る。 */
export function suitable(a: Affix, base: string): boolean {
  const b = BASES[base];
  if (!a.kinds.includes(b.kind)) return false;
  return !b.fam || !['cut', 'pierce', 'blunt'].includes(a.key) || WEAPONS[b.fam].type === a.key;
}
function rollAffix(rng: Rng, base: string, level: number, have: readonly StatKey[], bias?: readonly StatKey[]): [StatKey, number] | null {
  const pool = AFFIXES.filter(a => suitable(a, base) && !have.includes(a.key));
  if (!pool.length) return null;
  const w = pool.map((a) => a.w * (bias?.includes(a.key) ? 5 : 1));
  let r = rng.next() * w.reduce((s, x) => s + x, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return [pool[i].key, rollValue(rng, pool[i], level)]; }
  return null;
}


/** 見本を注文した場合は候補から選べない。手記で探す一本にも野の抽選と同じ除外を適用する。 */
export function relicPool(id: string) {
  const u = UNIQUES[id];
  return virtuesFor(u.kind, undefined, BASES[u.base].fam).filter(v => !u.exclude?.includes(v.id));
}

export interface Roll { seenGifts?: readonly string[]; make?: number; source?: 'starter' | 'smith' | 'shop'; level: number; luck?: number; kind?: ItemKind; base?: string; rank?: number; bias?: readonly StatKey[]; unique?: string; /** 付きやすい特別な効果（主ごとの傾向）。 */ gifts?: readonly string[] }
/** 鍛冶場の見本を開くたびに乱数が進まないよう、地金と野の細工を分ける。 */
export function pattern(id: string, level: number): Item {
  const u = UNIQUES[id];
  return { id: 0, kind: u.kind, base: u.base, rank: 3, level, unique: u.id, virtues: [], affixes: u.stats.map(([k, v]) => [k, uniqueStat(k, v, level)]) };
}
export function makeItem(rng: Rng, o: Roll): Item {
  const level = Math.max(1, Math.round(o.level));
  if (o.unique) {
    const virtues = o.source ? [] : [relicGift(rng, relicPool(o.unique), o.gifts, o.seenGifts)];
    return { ...pattern(o.unique, level), virtues };
  }
  const kind = (o.base && BASES[o.base]?.kind) || o.kind || rng.pick<ItemKind>(['weapon', 'weapon', 'head', 'body', 'hands', 'feet', 'ring', 'ring', 'amulet']);
  const base = o.base ?? rng.pick(BY_KIND[kind]), luck = 1 + (o.luck ?? 0);
  const rank = o.rank ?? (rng.next() < 0.1 * luck ? 2 : rng.next() < 0.42 * luck ? 1 : 0);
  const n = rank === 0 ? rng.int(0, 1) : rank === 1 ? 2 + (level > 14 ? rng.int(0, 1) : 0) : level > 22 ? 5 : 4;
  const affixes: [StatKey, number][] = [];
  for (let i = 0; i < n; i++) { const a = rollAffix(rng, base, level, affixes.map((x) => x[0]), o.bias); if (a) affixes.push(a); }
  // 並にも珍しい細工が混ざる。店に出る既製品に野でしか拾えない物を混ぜない。
  const nGifts = rank === 2 ? (o.source || !rng.chance(0.045) ? 2 : 3) : rank === 1 ? 1 : !o.source && rng.chance(0.12) ? 1 : 0;
  const virtues = nGifts ? rollVirtues(rng, kind, BASES[base].fam, nGifts, o.gifts, !!o.source) : [];
  // 武器の形を進行度に結びつけると、後半に好みの形と珍しい細工を両立できない。
  const ordered = o.source === 'starter' || o.source === 'smith';
  const make = o.make ?? (kind !== 'weapon' ? gradeOf({ level }) : ordered ? 0 : rng.int(0, BASES[base].names.length - 1));
  return { id: 0, kind, base, rank, level, make, affixes, virtues };
}
/** 固有装備の効果は、段階とともにゆっくり伸びる。 */
function uniqueStat(k: StatKey, v: number, level: number): number {
  if (k === 'dodge' || k === 'flask') return v;
  const g = k === 'armor' || k === 'hp' ? 1 + level * 0.09 : 1 + level * 0.012;
  return v < 0 ? v : Math.round(v * g);
}

/** 土台そのものの効き。 */
export function baseStats(it: Item): [StatKey, number][] {
  const b = BASES[it.base], out: [StatKey, number][] = [];
  if (b.wpn) out.push(['wpn', weaponPower(it.level) * b.wpn]);
  if (b.armor) out.push(['armor', armorPower(it.level) * b.armor]);
  if (b.stat) for (const [k, v] of b.stat) out.push([k, v]);
  return out;
}
export const familyOf = (it: Pick<Item, 'base'> | undefined): Family => BASES[it?.base ?? 'sword'].fam ?? 'sword';
export function imbuedType(it: Pick<Item, 'virtues'> | undefined): '' | 'fire' | 'holy' | 'taint' {
  const v = it?.virtues;
  return v?.includes('flame') ? 'fire' : v?.includes('hallow') ? 'holy' : v?.includes('blight') ? 'taint' : '';
}
export const basicType = (it: Pick<Item, 'base' | 'virtues'> | undefined): Wound => imbuedType(it) || WEAPONS[familyOf(it)].type;
/** 自動プレイの見立て。違う段階の戦利品も、今の自分と同格の敵で比べる。 */
export function itemScore(it: Item, want: Partial<Record<StatKey, number>> = {},
  worn?: ReturnType<typeof overlaps>, skills?: readonly string[], level = it.level): number {
  let s = 0;
  for (const [k, v] of itemTotals(it)) {
    // 固定値の防御を全段階で同じだけ買うと、終盤は専用技を外しても重い鎧だけを選んでしまう。
    // 体力と軽減率は一割につき細工の半分ほど。守りに寄せた時は両方に重みを掛ける。
    if (k === 'wpn') { s += 5 * v / Math.max(1.6, weaponPower(level) / 15); continue; }
    const a = AFFIXES.find((x) => x.key === k);
    const points = k === 'armor' ? 23 * armorCut(v, level)
      : k === 'hp' ? 17 * v / heroHp(level)
      : k === 'flask' || k === 'dodge' ? 2 * v
      : a ? v / ((a.lo + a.hi) / 2 + a.grow * (level - 1) * 0.9) : v / 10;
    s += points * (want[k] ?? 1);
  }
  for (const id of it.virtues) {
    if (worn?.gifts.has(id)) continue;
    if (skills && ['mourner', 'drummer', 'exchange'].includes(id) &&
      !skills.some(q => q === 'raise' || q === 'warden') && !worn?.gifts.has('ferry')) continue;
    s += 3.5 * (want[VIRTUES[id].like] ?? 1);
  }
  if (it.unique && !worn?.relics.has(it.unique)) {
    const skill = UNIQUES[it.unique].skill;
    if (!skill || !skills) s += 6;
    else if (skills.includes(skill)) s += 10;
  }
  return s;
}

/** 他の部位に既にある働き。同じ細工と専用能力は一度だけ、数値は両方の装備から得る。 */
export function overlaps(gear: Partial<Record<SlotName, Item>>, except?: Item | null) {
  const gifts = new Set<string>(), relics = new Set<string>();
  for (const b of Object.values(gear)) {
    if (!b || b === except) continue;
    for (const id of b.virtues) gifts.add(id);
    if (b.unique) relics.add(b.unique);
  }
  return { gifts, relics };
}

export function compareItems(pick: Item, now: Item | null | undefined, other: ReturnType<typeof overlaps>) {
  const labels = (a: string[]) => a.map(id => VIRTUES[id].label);
  const lost = labels(now?.virtues.filter(id => !other.gifts.has(id) && !pick.virtues.includes(id)) ?? []);
  if (now?.unique && pick.unique !== now.unique && !other.relics.has(now.unique)) lost.unshift(UNIQUES[now.unique].name);
  const shared = labels(pick.virtues.filter(id => other.gifts.has(id)));
  if (pick.unique && other.relics.has(pick.unique)) shared.unshift(UNIQUES[pick.unique].name);
  const after = itemTotals(pick), before = now ? itemTotals(now) : new Map<StatKey, number>();
  const onlyBefore = [...before.entries()].filter(([k]) => !after.has(k));
  return { lost, shared, after, before, onlyBefore };
}

/** 土台と追加で同じ能力が付く品は、足した後で差を取る。 */
export function itemTotals(it: Item): Map<StatKey, number> {
  const out = new Map<StatKey, number>();
  for (const [k, v] of [...baseStats(it), ...it.affixes]) out.set(k, (out.get(k) ?? 0) + v);
  return out;
}

/** 掘り出し物の目印は落ちた時の音・銀糸・拾い物の絞り込みで揃える。 */
export const workedPlain = (it: Item): boolean => !it.unique && it.rank === 0 && it.virtues.length > 0;
export const rareFind = (it: Item): boolean => workedPlain(it) || it.rank === 2 && it.virtues.length >= 3;

export const materialsOf = (it: Item) => ({ dust: [1, 3, 8, 24][it.rank], iron: it.rank });

/** 鍛えた品と三つの細工を持つ品は必ず一つずつ選ぶ。固有品は分解の前に品名を確かめる。 */
export const selectable = (it: Item, reserved?: ReadonlySet<number>): boolean => !reserved?.has(it.id) && !it.lock && !it.taint && !it.unique;
export const untouched = (it: Item, reserved?: ReadonlySet<number>): boolean => selectable(it, reserved) && !it.tempered && !it.forged && it.reworked === undefined && it.virtues.length < 3;
export const plain = (it: Item, reserved?: ReadonlySet<number>): boolean => untouched(it, reserved) && it.rank === 0 && !it.virtues.length;
export const inspected = (it: Item, reserved?: ReadonlySet<number>): boolean => untouched(it, reserved) && !!it.seen && it.rank === 1;

/** 細工を重ねて選ぶ。最後の一本を装備して候補が消えたら、残りの条件は保つ。 */
export function matchingGear(pool: readonly Item[], requested: readonly string[]) {
  const filters: string[] = [];
  let list = pool.slice();
  for (const id of requested) {
    if (filters.includes(id)) continue;
    const next = list.filter(it => it.virtues.includes(id));
    if (next.length) { list = next; filters.push(id); }
  }
  const counts = new Map<string, number>();
  for (const it of list) for (const id of it.virtues) {
    if (!filters.includes(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return { filters, list, counts };
}
