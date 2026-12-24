// 装備：土台・効果・作り方。固有装備の効きは uniques.ts。
import type { Rng } from '../core/rng';
import type { Family, Item, ItemKind, SlotName, StatKey, Wound } from './types';
import { armorPower, weaponPower } from './scale';
import { UNIQUES } from './uniques';

export interface Base { name: string; kind: ItemKind; fam?: Family; wpn?: number; armor?: number; stat?: readonly (readonly [StatKey, number])[]; names?: readonly string[] }
export const BASES: Record<string, Base> = {
  sword: { name: '剣と盾', kind: 'weapon', fam: 'sword', wpn: 1, stat: [['armor', 8]], names: ['錆びた剣と丸盾', '兵の剣と盾', '騎士の剣と凧盾', '聖別された剣と盾'] },
  great: { name: '大剣', kind: 'weapon', fam: 'great', wpn: 1, names: ['薪割りの大斧', '両手剣', '城門守りの大剣', '処断の大剣'] },
  spear: { name: '槍', kind: 'weapon', fam: 'spear', wpn: 1, names: ['竹槍', '兵の槍', '騎兵の長槍', '聖都の儀槍'] },
  mace: { name: '鈍器', kind: 'weapon', fam: 'mace', wpn: 1, names: ['杭打ちの槌', '戦槌', '鉄頭の槌鉾', '聖堂の槌鉾'] },
  bow: { name: '弓', kind: 'weapon', fam: 'bow', wpn: 1, names: ['狩り弓', '長弓', '角張りの弓', '聖都の守り弓'] },
  rite: { name: '祭具', kind: 'weapon', fam: 'rite', wpn: 1, names: ['木の杖', '手燭の杖', '振り香炉の杖', '司祭の錫杖'] },
  helm: { name: '兜', kind: 'head', armor: 0.8, names: ['革の頭巾', '鉄兜', '面頬つきの兜', '騎士の大兜'] },
  hood: { name: '頭巾', kind: 'head', armor: 0.4, stat: [['spirit', 8]], names: ['麻の頭巾', '巡礼の頭巾', '祈祷者の頭巾', '司祭の頭巾'] },
  mail: { name: '鎧', kind: 'body', armor: 1.7, names: ['鎖帷子', '板金の胸当て', '騎士の鎧', '聖都の鎧'] },
  leather: { name: '革鎧', kind: 'body', armor: 1.1, stat: [['move', 3]], names: ['なめし革の上着', '狩人の革鎧', '鋲打ちの革鎧', '影縫いの革鎧'] },
  robe: { name: '衣', kind: 'body', armor: 0.6, stat: [['spirit', 15], ['spiritRegen', 8]], names: ['麻の衣', '祈祷衣', '刺繍の衣', '司祭の祭服'] },
  gauntlets: { name: '手袋', kind: 'hands', armor: 0.6, names: ['革手袋', '鉄の籠手', '騎士の籠手', '聖都の籠手'] },
  boots: { name: '靴', kind: 'feet', armor: 0.6, stat: [['move', 4]], names: ['革靴', '鋲打ちの靴', '鉄靴', '騎士の脚甲'] },
  ring: { name: '指輪', kind: 'ring', names: ['鉄の指輪', '銅の指輪', '銀の指輪', '金の指輪'] },
  charm: { name: '首飾り', kind: 'amulet', names: ['骨の護符', '木彫りの護符', '銀の聖印', '古い聖印'] },
};
const BY_KIND: Record<ItemKind, readonly string[]> = { weapon: ['sword', 'great', 'spear', 'mace', 'bow', 'rite'], head: ['helm', 'hood'], body: ['mail', 'leather', 'robe'], hands: ['gauntlets'], feet: ['boots'], ring: ['ring'], amulet: ['charm'] };
export const SLOTS: readonly { slot: SlotName; kind: ItemKind; name: string }[] = [
  { slot: 'weapon', kind: 'weapon', name: '武器' }, { slot: 'head', kind: 'head', name: '頭' }, { slot: 'body', kind: 'body', name: '体' }, { slot: 'hands', kind: 'hands', name: '手' },
  { slot: 'feet', kind: 'feet', name: '足' }, { slot: 'ring1', kind: 'ring', name: '指輪' }, { slot: 'ring2', kind: 'ring', name: '指輪' }, { slot: 'amulet', kind: 'amulet', name: '首飾り' },
];

/** 効果：表示の形・付く装備・段階ごとの値。grow は段階に比例して伸びる量。 */
export interface Affix { key: StatKey; text: string; kinds: readonly ItemKind[]; lo: number; hi: number; grow: number; w: number }
const J: ItemKind[] = ['ring', 'amulet'], A: ItemKind[] = ['head', 'body', 'hands', 'feet'], G: ItemKind[] = ['hands', 'ring', 'amulet', 'weapon'];
export const AFFIXES: readonly Affix[] = [
  { key: 'dmg', text: '与える傷 +{}%', kinds: ['weapon', 'amulet'], lo: 5, hi: 9, grow: 0.35, w: 6 },
  { key: 'cut', text: '斬の傷 +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'pierce', text: '突の傷 +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'blunt', text: '打の傷 +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'fire', text: '火の傷 +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'holy', text: '聖の傷 +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'taint', text: '穢の傷 +{}%', kinds: G, lo: 7, hi: 13, grow: 0.5, w: 5 },
  { key: 'crit', text: '急所に当たる割合 +{}%', kinds: ['weapon', 'hands', 'ring', 'amulet'], lo: 2, hi: 4, grow: 0.08, w: 7 },
  { key: 'critDmg', text: '急所の傷 +{}%', kinds: ['weapon', 'hands', 'ring', 'amulet'], lo: 10, hi: 18, grow: 0.5, w: 6 },
  { key: 'speed', text: '振る速さ +{}%', kinds: ['weapon', 'hands'], lo: 3, hi: 6, grow: 0.1, w: 6 },
  { key: 'hp', text: '体力 +{}', kinds: [...A, ...J], lo: 8, hi: 15, grow: 2.1, w: 11 },
  { key: 'hpPct', text: '体力 +{}%', kinds: ['body', 'amulet'], lo: 3, hi: 6, grow: 0.1, w: 4 },
  { key: 'regen', text: '毎秒 {} の体力が戻る', kinds: ['body', 'ring', 'head'], lo: 0.6, hi: 1.2, grow: 0.12, w: 5 },
  { key: 'spirit', text: '気力 +{}', kinds: ['head', ...J], lo: 6, hi: 12, grow: 0.5, w: 7 },
  { key: 'spiritRegen', text: '気力の戻り +{}%', kinds: ['head', 'body', ...J], lo: 8, hi: 14, grow: 0.4, w: 7 },
  { key: 'spiritHit', text: '通常攻撃で戻る気力 +{}', kinds: ['weapon', 'ring'], lo: 1, hi: 1.6, grow: 0.03, w: 5 },
  { key: 'armor', text: '守り +{}', kinds: A, lo: 7, hi: 12, grow: 1.7, w: 9 },
  { key: 'resist', text: '火・聖・穢への耐え +{}%', kinds: [...A, ...J], lo: 4, hi: 8, grow: 0.12, w: 7 },
  { key: 'move', text: '足の速さ +{}%', kinds: ['feet'], lo: 3, hi: 6, grow: 0.08, w: 9 },
  { key: 'leech', text: '与えた傷の {}% が体力に戻る', kinds: ['weapon', 'ring'], lo: 0.4, hi: 0.8, grow: 0.015, w: 4 },
  { key: 'cdr', text: '技の間 -{}%', kinds: ['head', 'amulet', 'hands'], lo: 3, hi: 6, grow: 0.1, w: 5 },
  { key: 'area', text: '技の範囲 +{}%', kinds: ['weapon', 'amulet', 'head'], lo: 4, hi: 8, grow: 0.14, w: 5 },
  { key: 'dur', text: '残る物の長さ +{}%', kinds: ['amulet', 'head', 'feet'], lo: 6, hi: 12, grow: 0.2, w: 3 },
  { key: 'ally', text: '仲間と罠の強さ +{}%', kinds: ['weapon', ...J, 'head'], lo: 9, hi: 16, grow: 0.55, w: 4 },
  { key: 'thorns', text: '打たれると {} の傷を返す', kinds: ['body', 'head'], lo: 6, hi: 10, grow: 2.2, w: 3 },
  { key: 'heal', text: '癒しの強さ +{}%', kinds: ['body', ...J], lo: 6, hi: 12, grow: 0.25, w: 4 },
  { key: 'poiseDmg', text: '体勢を崩す力 +{}%', kinds: ['weapon', 'hands'], lo: 8, hi: 14, grow: 0.3, w: 4 },
  { key: 'cost', text: '技の気力 -{}%', kinds: ['head', 'ring'], lo: 3, hi: 6, grow: 0.1, w: 4 },
  { key: 'burn', text: '燃える傷 +{}%', kinds: G, lo: 12, hi: 20, grow: 0.7, w: 3 },
  { key: 'bleed', text: '流れる血の傷 +{}%', kinds: G, lo: 12, hi: 20, grow: 0.7, w: 3 },
  { key: 'rot', text: '腐る傷 +{}%', kinds: G, lo: 12, hi: 20, grow: 0.7, w: 3 },
  { key: 'luck', text: '良い物の出やすさ +{}%', kinds: ['ring', 'feet'], lo: 5, hi: 10, grow: 0.2, w: 3 },
];
const EXTRA: Partial<Record<StatKey, string>> = { melee: '近い間合いの傷 +{}%', shot: '飛ぶ物の傷 +{}%', far: '罠と離れた一打の傷 +{}%', sword: '剣と盾の傷 +{}%', great: '両手武器の傷 +{}%', spear: '槍の傷 +{}%', mace: '鈍器の傷 +{}%', bow: '弓の傷 +{}%', rite: '祭具の傷 +{}%', prayer: '祈りの傷 +{}%', flask: '薬の数 +{}', poise: 'のけぞりにくさ +{}%', dodge: '続けて回避できる数 +{}', taken: '受ける傷 +{}%', wpn: '武器の強さ {}' };
const TEXT = new Map<StatKey, string>([...AFFIXES.map((a) => [a.key, a.text] as const), ...(Object.entries(EXTRA) as [StatKey, string][])]);
export const fmt = (n: number): string => (Math.abs(n) < 10 && n % 1 ? n.toFixed(1) : String(Math.round(n)));
export function affixText(k: StatKey, v: number): string {
  const t = TEXT.get(k) ?? `${k} +{}`;
  return v < 0 ? t.replace('+{}', `-${fmt(-v)}`).replace('-{}', `+${fmt(-v)}`).replace('{}', `-${fmt(-v)}`) : t.replace('{}', fmt(v));
}

export const RANK_NAMES = ['並', '良', '逸', '固有'] as const;
const PREFIX: Partial<Record<StatKey, string>> = { dmg: '鋭い', cut: '刃立つ', pierce: '貫く', blunt: '重い', fire: '燻る', holy: '清めた', taint: '濡れた', crit: '狙い澄ました', critDmg: '深く刺す', speed: '軽い', hp: '頑なな', hpPct: '脈打つ', regen: '癒える', spirit: '澄んだ', spiritRegen: '静かな', armor: '厚い', resist: '護られた', move: '足早の', leech: '渇いた', area: '広い', ally: '従える', thorns: '棘ある', luck: '拾われた' };

export function itemName(it: Item): string {
  if (it.unique) return UNIQUES[it.unique].name;
  const b = BASES[it.base], n = b.names?.[Math.min(3, Math.floor(it.level / 12))] ?? b.name;
  if (it.rank === 0 || !it.affixes.length) return n;
  const top = it.affixes[0][0];
  return `${PREFIX[top] ?? ''}${n}`;
}

export function rollValue(rng: Rng, a: Affix, level: number): number {
  const v = rng.range(a.lo, a.hi) + a.grow * (level - 1) * rng.range(0.8, 1);
  return v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
}
export function rollAffix(rng: Rng, kind: ItemKind, level: number, have: readonly StatKey[], bias?: readonly StatKey[]): [StatKey, number] | null {
  const pool = AFFIXES.filter((a) => a.kinds.includes(kind) && !have.includes(a.key));
  if (!pool.length) return null;
  const w = pool.map((a) => a.w * (bias?.includes(a.key) ? 5 : 1));
  let r = rng.next() * w.reduce((s, x) => s + x, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return [pool[i].key, rollValue(rng, pool[i], level)]; }
  return null;
}

let uid = 1;
/** 装備の番号（セーブを読んだ後に、使った番号より先へ進める）。 */
export const itemIds = { next: () => uid++, past: (n: number) => { if (n >= uid) uid = n + 1; }, reset: () => { uid = 1; }, mark: () => uid, back: (n: number) => { uid = n; } };

export interface Roll { level: number; luck?: number; kind?: ItemKind; base?: string; rank?: number; bias?: readonly StatKey[]; unique?: string }
export function makeItem(rng: Rng, o: Roll): Item {
  const level = Math.max(1, Math.round(o.level));
  if (o.unique) {
    const u = UNIQUES[o.unique];
    return { id: itemIds.next(), kind: u.kind, base: u.base, rank: 3, level, unique: u.id, affixes: u.stats.map(([k, v]) => [k, uniqueStat(k, v, level)] as [StatKey, number]) };
  }
  const kind = o.kind ?? rng.pick<ItemKind>(['weapon', 'weapon', 'head', 'body', 'hands', 'feet', 'ring', 'ring', 'amulet']);
  const base = o.base ?? rng.pick(BY_KIND[kind]), luck = 1 + (o.luck ?? 0);
  const rank = o.rank ?? (rng.next() < 0.1 * luck ? 2 : rng.next() < 0.42 * luck ? 1 : 0);
  const n = rank === 0 ? rng.int(0, 1) : rank === 1 ? 2 + (level > 14 ? rng.int(0, 1) : 0) : level > 22 ? 5 : 4;
  const affixes: [StatKey, number][] = [];
  for (let i = 0; i < n; i++) { const a = rollAffix(rng, kind, level, affixes.map((x) => x[0]), o.bias); if (a) affixes.push(a); }
  return { id: itemIds.next(), kind, base, rank, level, affixes };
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
  if (b.wpn) out.push(['wpn', weaponPower(it.level) * b.wpn * (it.unique ? 1.12 : 1)]);
  if (b.armor) out.push(['armor', armorPower(it.level) * b.armor * (it.unique ? 1.1 : 1)]);
  if (b.stat) for (const [k, v] of b.stat) out.push([k, v]);
  return out;
}
export const familyOf = (it: Item | undefined): Family => BASES[it?.base ?? 'sword'].fam ?? 'sword';
/** 装備のおおよその強さ（拾い物の色分けと、自動プレイの選び方に使う）。want は伸ばしたい効果の重み。 */
export function itemScore(it: Item, want: Partial<Record<StatKey, number>> = {}): number {
  let s = 0;
  for (const [k, v] of [...baseStats(it), ...it.affixes]) {
    const a = AFFIXES.find((x) => x.key === k), unit = k === 'wpn' ? 0.35 : k === 'armor' ? 6 : a ? (a.lo + a.hi) / 2 + a.grow * 8 : 10;
    s += (v / unit) * (k === 'wpn' ? 5 : (want[k] ?? 1));
  }
  return s;
}
export const WOUND_KEYS: readonly Wound[] = ['cut', 'pierce', 'blunt', 'fire', 'holy', 'taint'];
