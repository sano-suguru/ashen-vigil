// 集落の性格と、土地の種類・世界の性格・特別な場所の恵みが、仕事の取れ高や危険に効く所。設計書 §17。
// 数字はすべてここに集め、ほかの所はここを呼ぶ（どこで何が変わるかを一か所で見られるように）。
import type { Game } from './game';
import type { Settlement } from './types';
import type { Job } from '../art/kinds';
import { dist } from '../core/math';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, type Biome } from '../world/terrain';
import type { SettlementKind } from '../world/names';
import { stageNameOf, roleOf, PEAK_FX, farmMul, ROLE_LINES } from './peak';
import type { BlessingId } from '../world/specials';
import { townYearName, type TownKind } from '../world/history';

/** 集落の性格を、土地と開いた人の職業から決める。 */
export function kindFor(biome: Biome, leader: Job | null): SettlementKind {
  if (leader === 'priest') return 'abbey';
  if (biome === B_SWAMP) return 'stilt';
  if (biome === B_ASH || biome === B_BATTLE) return 'ironcamp';
  if (biome === B_HIGH) return 'stonefort';
  if (leader === 'hunter') return 'hunter';
  if (leader === 'gatherer') return 'woodcut';
  if (biome === B_FOREST) return 'hunter';
  return 'farm';
}

/**
 * プレイヤーの集落の性格：土地と、昔その町が何だったかから（設計書 §18）。
 * 農地 → 畑の村、森 → 狩人の里（炭焼きの町なら木こりの村）、高地 → 石造りの砦村、沼 → 高床の村。修道院の町ならどこでも修道院の村。
 */
export function homeKindFor(biome: Biome, townKind: TownKind | undefined): SettlementKind {
  if (townKind === 'abbey') return 'abbey';
  if (biome === B_FOREST) return townKind === 'charcoal' ? 'woodcut' : 'hunter';
  if (biome === B_HIGH) return 'stonefort';
  if (biome === B_SWAMP) return 'stilt';
  if (biome === B_ASH || biome === B_BATTLE) return 'ironcamp';
  return 'farm';
}

/** 性格ごとの、得意な仕事。 */
export const KIND_JOB: Record<SettlementKind, Job> = {
  farm: 'farmer', hunter: 'hunter', stilt: 'gatherer', ironcamp: 'blacksmith', stonefort: 'gatherer', abbey: 'priest', woodcut: 'gatherer',
};

/** 性格ごとの、家の形（models.ts の house の型）。 */
export const KIND_HOUSES: Record<SettlementKind, number[]> = {
  farm: [0, 0, 2], hunter: [2, 4], stilt: [5], ironcamp: [6, 6, 4], stonefort: [1, 3], abbey: [3, 0], woodcut: [4, 4, 2],
};

/** 性格ごとの、家の並べ方。 */
export type Layout = 'ring' | 'street' | 'cluster';
export const KIND_LAYOUT: Record<SettlementKind, Layout> = {
  farm: 'ring', hunter: 'cluster', stilt: 'street', ironcamp: 'cluster', stonefort: 'cluster', abbey: 'street', woodcut: 'ring',
};

/** 性格ごとの暮らしぶり（つぶやき）。 */
export const KIND_LINES: Record<SettlementKind, string[]> = {
  farm: ['この土はまだ麦を覚えてる。', '畝を起こすたびに、昔の鋤の跡が出てくる。', '刈り入れまで持てば、冬は越せる。'],
  hunter: ['森は暗いが、獣はいる。', '罠に鹿がかかってた。今夜は肉だ。', '森の音が止んだら、死者が近い。'],
  stilt: ['足元が濡れてないだけで、ありがたい。', '葦を刈って屋根を葺く。毎年のことだ。', '沼の霧は、死者の足音も隠す。'],
  ironcamp: ['灰を掘れば、錆びた鉄が出てくる。', '炉の火を絶やすな。ここの取り柄はそれだけだ。', '喉が灰でざらつく。'],
  stonefort: ['石は裏切らない。壁にすれば、なおさらだ。', '風が冷たい。冬はもっと冷たい。', '岩の上なら、死者も登ってこない…と思いたい。'],
  abbey: ['祈りは届く。そう信じなければ、ここにはいられない。', '薬草を干しておいて。傷によく効く。', '鐘を鳴らすのは、死者のためでもある。'],
  woodcut: ['斧の音が止まない村は、生きてる村だ。', '良い樫だ。柵の杭が百本は取れる。', '切り株に座って昼を食うのが楽しみでね。'],
};

/** 土地ごとのつぶやき。 */
export const BIOME_LINES: Record<number, string[]> = {
  [B_FARM]: ['風が麦の匂いを運んでくる。…気のせいか。'],
  [B_FOREST]: ['木の間から、誰かに見られてる気がする。'],
  [B_SWAMP]: ['蚊がうるさい。死者よりはましだが。'],
  [B_ASH]: ['今日も灰が降ってる。空が見えない。'],
  [B_HIGH]: ['ここからなら、遠くの煙までよく見える。'],
  [B_BATTLE]: ['錆びた剣が土から生えてる。気味が悪い。'],
};

/** 恵みの届く遠さ。 */
export const BLESS_R = 1400;
/** 狼煙の見える遠さ。 */
export const BEACON_R = 1700;

const BLESS_SITE: Record<BlessingId, string> = { bell: 'bell', bridge: 'bridge', lamp: 'lamp', hangtree: 'hangtree', quarry: 'quarry', beacon: 'beacon' };

/** 集落に、浄化した特別な場所の恵みが届いているか。 */
export function blessed(g: Game, s: { x: number; y: number }, id: BlessingId, r = BLESS_R): boolean {
  return g.world.sites.some((o) => o.purified && o.special === BLESS_SITE[id] && dist(o.x, o.y, s.x, s.y) < r);
}

export type Work = 'farm' | 'wood' | 'stone' | 'hunt' | 'herb' | 'heal';

/** 仕事の取れ高の倍率（土地 × 集落の性格 × 世界の性格 × 恵み）。 */
export function workMul(g: Game, s: Settlement, w: Work): number {
  let m = 1;
  const b = s.biome;
  const mods = g.world.mods;
  switch (w) {
    case 'farm':
      if (b === B_FARM) m *= 1.25;
      if (b === B_ASH) m *= 0.5;
      if (s.kind === 'farm') m *= 1.3;
      m *= mods.farmMul;
      // 灰の頂は煤で、大修道院は人手が足りず、実りが少し落ちる（§32）。
      m *= farmMul(s);
      break;
    case 'wood':
      if (b === B_FOREST) m *= 1.2;
      if (s.kind === 'woodcut') m *= 1.3;
      if (blessed(g, s, 'hangtree')) m *= 1.4;
      break;
    case 'stone':
      if (b === B_HIGH) m *= 1.4;
      if (s.kind === 'stonefort') m *= 1.3;
      if (blessed(g, s, 'quarry')) m *= 1.5;
      break;
    case 'hunt':
      if (b === B_FOREST) m *= 1.3;
      if (b === B_ASH) m *= 0.6;
      if (s.kind === 'hunter') m *= 1.3;
      if (blessed(g, s, 'hangtree')) m *= 1.3;
      break;
    case 'herb':
      if (s.kind === 'stilt') m *= 1.3;
      break;
    case 'heal':
      if (s.kind === 'abbey') m *= 1.3;
      if (s.stock.herb >= 1) m *= 1.5;
      break;
  }
  return m;
}

/** 冬に食べる量の倍率（高地は冬が厳しい）。 */
export function winterHunger(s: Settlement | undefined): number {
  // 穀倉の頂は、蓄えが冬に減りにくい（§32）。
  return (s && s.biome === B_HIGH ? 1.4 : 1) * (roleOf(s) === 'granary' ? PEAK_FX.granaryWinter : 1);
}

/** 鍛冶の早さと鉄の倍率（鉄掘りの野営地は鍛冶が得意）。 */
export function forgeMul(s: Settlement): { time: number; iron: number } {
  const k = s.kind === 'ironcamp' ? { time: 1 / 1.3, iron: 0.8 } : { time: 1, iron: 1 };
  // 鍛冶の頂は、少ない鉄で早く打つ（§32）。
  if (roleOf(s) === 'forge') return { time: k.time * PEAK_FX.forgeTime, iron: k.iron * PEAK_FX.forgeIron };
  return k;
}

/** 動物の多さ（土地と世界の性格と恵み）。 */
export function animalMul(g: Game, x: number, y: number): number {
  const b = g.world.biomeAt(x, y);
  let m = g.world.mods.animalMul;
  if (b === B_FOREST) m *= 2;
  if (b === B_ASH || b === B_BATTLE) m *= 0.35;
  if (blessed(g, { x, y }, 'hangtree')) m *= 1.3;
  return m;
}

/** その集落ならではの言葉：性格・土地・近くの滅んだ町と、名のある騎士（設計書 §17）。 */
export function localLines(g: Game, s: Settlement | undefined): string[] {
  if (!s) return [];
  const out = [...KIND_LINES[s.kind], ...(BIOME_LINES[s.biome] ?? [])];
  const h = g.world.history;
  const town = h.towns.filter((t) => !t.home).sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y))[0];
  if (town) out.push(`${town.name}が落ちたのは、${townYearName(h, town)}だったそうだ。`, `${town.name}の跡には、まだ死者がうろついてる。`);
  const bk = h.knights.find((k) => k.fate === 'battle');
  if (bk) out.push(`${h.battle.name}で、騎士${bk.name}様が倒れたと聞いた。`);
  const mk = h.knights.find((k) => k.fate === 'missing');
  if (mk) out.push(`騎士${mk.name}様は、まだどこかで生きておられるのかね。`);
  const fk = h.knights.find((k) => k.fate === 'fell');
  const ft = fk && h.towns.find((t) => t.id === fk.town);
  if (fk && ft) out.push(`${ft.name}が落ちた夜、騎士${fk.name}様は聖堂の前から退かなかったそうだ。`);
  const home = h.towns.find((t) => t.home);
  if (home && dist(home.x, home.y, s.x, s.y) < 300) out.push(`${home.name}の鐘は、昔は町じゅうに響いてたんだ。`);
  // 段階の名前は、人の言葉の中で使う（§32）。自分の集落が育っていれば、それを。近くの集落が始まりより育っていれば、その噂を。
  const reached = (o: Settlement) => o.stages.at(-1)?.i ?? 0;
  const now = reached(s), first = s.stages[0]?.i ?? now;
  if (now > first) out.push(`${stageNameOf(s, first)}だった頃を思えば、ここも${stageNameOf(s, now)}と呼べるようになった。`);
  const near = g.settlements.filter((o) => o !== s && !o.fallen && reached(o) > (o.stages[0]?.i ?? 0)).sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y))[0];
  if (near) out.push(`${near.name}は、もう${stageNameOf(near, reached(near))}と呼べるほどだそうだ。`);
  // 頂の集落の言葉（§32）。
  const role = roleOf(s);
  if (role) out.push(...ROLE_LINES[role]);
  return out;
}
