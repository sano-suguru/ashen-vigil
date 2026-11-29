// 始まる前の歴史（設計書 §16・§17）。「世界がどう滅びたか」を一つ作り、
// 廃村の名前・墓所・特別な場所の言い伝え・流れ者の身の上・古い記録を、すべてここから導く（§15 の 5）。
// 生成は world.ts が地形の上で行い（町は水と畑に向いた所に置く）、ここには型と文の組み立てを置く。
import type { Rng } from '../core/rng';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, type Biome } from './terrain';

export type TownKind = 'mill' | 'inn' | 'smith' | 'market' | 'abbey' | 'fort' | 'quarry' | 'charcoal' | 'ferry';
export type FallCause = 'plague' | 'horde' | 'fire' | 'famine' | 'abandoned';

export const TOWN_KIND_NAMES: Record<TownKind, string> = {
  mill: '粉挽きの町', inn: '宿場町', smith: '鍛冶の町', market: '市の立つ町', abbey: '修道院の町', fort: '砦の町', quarry: '石切りの町', charcoal: '炭焼きの町', ferry: '渡し場の町',
};
const TOWN_KIND_DESC: Record<TownKind, string> = {
  mill: '川の水車が粉を挽き、近在の麦がすべて集まった',
  inn: '街道の旅人が必ず一夜を明かした',
  smith: '炉の火が絶えず、騎士の剣もここで打たれた',
  market: '月に一度市が立ち、遠くの村からも人が集まった',
  abbey: '修道士たちが祈りと薬草で病人を診ていた',
  fort: '領主の兵が詰め、街道を守っていた',
  quarry: '山から切り出した石で、聖堂や城壁が築かれた',
  charcoal: '森の炭焼き窯の煙が、いつも空にたなびいていた',
  ferry: '川の渡し舟が、両岸の人と荷を運んでいた',
};
const CAUSE_DESC: Record<FallCause, string> = {
  plague: '疫病が広がり、死者が生者より多くなった',
  horde: '夜ごとに増える死者の群れが、ついに門を破った',
  fire: '死者を焼く火が町に移り、すべてを灰にした',
  famine: '畑に出られぬまま冬を迎え、飢えが先に来た',
  abandoned: '人々は町を捨てて散り、残った者も戻らなかった',
};
const CAUSE_SHORT: Record<FallCause, string> = {
  plague: '疫病で', horde: '死者の群れに門を破られて', fire: '大火で', famine: '飢えで', abandoned: '見捨てられて',
};
export const SEASONS = ['春', '夏', '秋', '冬'];

export interface Town {
  id: number;
  name: string;
  kind: TownKind;
  x: number;
  y: number;
  biome: Biome;
  /** 落ちた順番（1 から）。プレイヤーの集落の町は最後。 */
  order: number;
  /** 大崩れの何年目の、どの季節に落ちたか。 */
  year: number;
  season: number;
  cause: FallCause;
  /** 廃村になった場所 ID（プレイヤーの集落の町は -1）。 */
  siteId: number;
  /** プレイヤーの集落が建っている町。 */
  home: boolean;
}

export interface HistKnight {
  name: string;
  title: string;
  fate: 'battle' | 'grave' | 'missing';
  /** 守っていた町。 */
  town: number;
  /** 墓のある場所 ID（墓の騎士のみ）。 */
  siteId: number;
}

export interface LoreRecord {
  id: string;
  title: string;
  text: string;
}

export interface History {
  /** 疫病が始まったのは何年前か。 */
  yearsAgo: number;
  towns: Town[];
  knights: HistKnight[];
  /** 疫病の出どころの場所 ID と名前。 */
  originSiteId: number;
  originName: string;
  /** 大きな戦い（古戦場）。 */
  battle: { x: number; y: number; r: number; name: string; town: number };
}

/** 町の種類を土地と川から選ぶ。 */
export function townKindFor(rng: Rng, biome: Biome, nearRiver: boolean, used: TownKind[]): TownKind {
  const pool: TownKind[] = [];
  if (nearRiver) pool.push('mill', 'ferry', 'mill');
  if (biome === B_HIGH) pool.push('quarry', 'quarry', 'fort');
  if (biome === B_FOREST) pool.push('charcoal', 'charcoal', 'abbey');
  if (biome === B_SWAMP) pool.push('abbey', 'ferry');
  if (biome === B_ASH) pool.push('smith', 'fort');
  if (biome === B_FARM) pool.push('market', 'inn', 'mill');
  pool.push('inn', 'smith', 'market', 'fort', 'abbey');
  const fresh = pool.filter((k) => !used.includes(k));
  return rng.pick(fresh.length ? fresh : pool);
}

/** 落ち方を土地と順番から選ぶ。 */
export function causeFor(rng: Rng, biome: Biome, order: number): FallCause {
  if (order === 1) return 'plague';
  if (biome === B_SWAMP) return rng.chance(0.6) ? 'plague' : 'horde';
  if (biome === B_ASH) return 'fire';
  if (biome === B_HIGH) return rng.chance(0.6) ? 'famine' : 'horde';
  if (biome === B_FOREST) return rng.chance(0.7) ? 'horde' : 'abandoned';
  return rng.pick(['horde', 'horde', 'abandoned', 'plague'] as FallCause[]);
}

export function whenText(t: Town): string {
  return `大崩れの${['一', '二', '三', '四'][t.year - 1] ?? t.year}年目の${SEASONS[t.season]}`;
}

function townById(h: History, id: number): Town | undefined {
  return h.towns.find((t) => t.id === id);
}

/** 古い記録の一覧（開いたかどうかは Game が覚える）。 */
export function loreRecords(h: History): LoreRecord[] {
  const out: LoreRecord[] = [];
  const order = h.towns.slice().sort((a, b) => a.order - b.order);
  const home = h.towns.find((t) => t.home)!;
  const first = order[0];
  out.push({
    id: 'start', title: '大崩れ',
    text: `${h.yearsAgo}年前、${h.originName}から疫病が広がった。死んだ者は起き上がり、生きている者を襲った。最初に${first.name}が、次いで${order[1]?.name ?? '近くの町'}が落ちた。三年のうちに、街道の町はほとんどが灰になった。ただ${home.name}だけが、聖堂の灯を守って持ちこたえていた――昨夜までは。`,
  });
  for (const t of order) {
    if (t.home) {
      out.push({ id: `town:${t.id}`, title: t.name, text: `${t.name}は${TOWN_KIND_NAMES[t.kind]}だった。${TOWN_KIND_DESC[t.kind]}。大崩れの後も${h.yearsAgo - 3}年、聖堂の鐘とともに持ちこたえたが、始まりの前の夜に落ちた。聖堂だけが焼け残った。` });
      continue;
    }
    const kn = h.knights.find((k) => k.town === t.id);
    const knText = kn ? (kn.fate === 'battle' ? `町を守っていた騎士${kn.name}は、${h.battle.name}の戦いに出たまま戻らなかった。` : kn.fate === 'grave' ? `騎士${kn.name}は最後までこの町を守り、近くに葬られた。` : `町を守っていた騎士${kn.name}は、落ちる前の夜に姿を消した。どこへ向かったのか、誰も知らない。`) : '';
    out.push({ id: `town:${t.id}`, title: t.name, text: `${t.name}は${TOWN_KIND_NAMES[t.kind]}だった。${TOWN_KIND_DESC[t.kind]}。${whenText(t)}、${CAUSE_DESC[t.cause]}。落ちたのは${t.order}番目だった。${knText}` });
  }
  const bk = h.knights.find((k) => k.fate === 'battle');
  if (bk) {
    const bt = townById(h, h.battle.town);
    out.push({ id: 'battle', title: h.battle.name, text: `${bt ? bt.name + 'を救うため、' : ''}騎士たちは兵を集め、${h.battle.name}で死者の群れを迎え撃った。${bk.title}${bk.name}が先頭に立ち、そして倒れた。兵は誰も帰らず、弔う者もないまま、剣だけが野に残った。` });
  }
  const gk = h.knights.find((k) => k.fate === 'grave');
  if (gk) {
    const gt = townById(h, gk.town);
    out.push({ id: 'knightgrave', title: `騎士${gk.name}の墓`, text: `${gk.title}${gk.name}は${gt?.name ?? '町'}の聖堂に縛られた騎士だった。町が落ちた夜、最後の住民を逃がすために門の前で倒れ、聖堂が崩れたため二度と目覚めなかった。人々は剣とともに葬った。その墓も、いまは穢れている。` });
  }
  const mk = h.knights.find((k) => k.fate === 'missing');
  if (mk) {
    const mt = townById(h, mk.town);
    out.push({ id: 'missing', title: `騎士${mk.name}の行方`, text: `${mk.title}${mk.name}は${mt?.name ?? '町'}の騎士だった。町が落ちる前の夜、「出どころを断つ」と言い残して${h.originName}の方へ発った。それきり、誰も姿を見ていない。` });
  }
  out.push({ id: 'origin', title: h.originName, text: `疫病はここから始まった。${first.name}の者が最初に病を持ち帰った。この地の穢れを断てば、世界の死者の勢いもいくらか衰えるだろう。` });
  return out;
}

/** 流れ者の身の上を、歴史の事実から組み立てる。 */
export function wandererStory(rng: Rng, h: History, t: Town): string {
  const kn = h.knights.find((k) => k.town === t.id);
  const when = whenText(t);
  const parts: string[] = [];
  switch (t.cause) {
    case 'plague': parts.push(rng.pick([`${t.name}の生まれだ。${when}、熱の出た者から順に、起き上がった。`, `${t.name}で薬草を売っていた。疫病には何も効かなかった。`])); break;
    case 'horde': parts.push(rng.pick([`${t.name}の門が破られた夜、私は井戸に隠れて朝を待った。`, `${t.name}から来た。${when}、群れが門を破った。数えるのはやめた。`])); break;
    case 'fire': parts.push(rng.pick([`${t.name}が燃えた夜を覚えてる。死者を焼く火が、町まで焼いた。`, `${t.name}の灰を、まだ服に付けて歩いてる気がする。`])); break;
    case 'famine': parts.push(rng.pick([`${t.name}では、死者より先に飢えが来た。${SEASONS[t.season]}だった。`, `${t.name}の蔵は空だった。外の畑には、もう出られなかった。`])); break;
    case 'abandoned': parts.push(rng.pick([`${t.name}は、みんなで捨てた。振り返った者はいなかった。`, `${t.name}を出た時は二十人いた。いまは私だけだ。`])); break;
  }
  if (t.kind === 'smith') parts.push('親方の打った剣は、あの騎士たちが持っていった。');
  if (t.kind === 'mill') parts.push('水車の音が、いまも耳から離れない。');
  if (t.kind === 'abbey') parts.push('修道士たちは最後まで、病人のそばを離れなかった。');
  if (kn?.fate === 'battle') parts.push(`騎士${kn.name}様が${h.battle.name}へ発つのを見送った。それが最後だった。`);
  else if (kn?.fate === 'missing') parts.push(`騎士${kn.name}様は、出どころを断つと言って消えた。まだどこかを歩いておられると信じたい。`);
  else if (kn?.fate === 'grave') parts.push(`騎士${kn.name}様が門の前で倒れなければ、私も生きてはいない。`);
  return parts.slice(0, 2).join('');
}

export function causeShort(c: FallCause): string {
  return CAUSE_SHORT[c];
}
