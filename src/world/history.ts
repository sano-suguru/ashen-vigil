// 始まる前の歴史（設計書 §16・§17）。「世界がどう滅びたか」を一つ作り、
// 廃村の名前・墓所・特別な場所の言い伝え・流れ者の身の上・古い記録を、すべてここから導く（§15 の 5）。
// 生成は world.ts が地形の上で行い（町は水と畑に向いた所に置く）、ここには型と文の組み立てを置く。
import type { Rng } from '../core/rng';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, type Biome } from './terrain';
import { eraText } from '../game/time';

export type TownKind = 'mill' | 'inn' | 'smith' | 'market' | 'abbey' | 'fort' | 'quarry' | 'charcoal' | 'ferry';
export type FallCause = 'plague' | 'horde' | 'fire' | 'famine' | 'abandoned';
/** 崩れ方（設計書 §18）：一気に・じわじわ・二度の波・街道沿いに。 */
export type Collapse = 'swift' | 'slow' | 'waves' | 'road';
export type KnightFate = 'battle' | 'grave' | 'missing' | 'fell';

export const COLLAPSE_NAMES: Record<Collapse, string> = { swift: '一気に', slow: 'じわじわ', waves: '二度の波', road: '街道沿いに' };
/** 崩れ方ごとの、かかった年数と多い落ち方。 */
export const COLLAPSE_DEF: Record<Collapse, { years: [number, number]; causes: FallCause[] }> = {
  swift: { years: [1, 2], causes: ['plague', 'horde'] },
  slow: { years: [4, 5], causes: ['famine', 'abandoned'] },
  waves: { years: [3, 4], causes: ['horde', 'fire'] },
  road: { years: [2, 3], causes: ['horde', 'plague'] },
};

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

export interface Town {
  id: number;
  name: string;
  kind: TownKind;
  x: number;
  y: number;
  biome: Biome;
  /** 落ちた順番（1 から）。プレイヤーの集落の町は最後。 */
  order: number;
  /** 大崩れの何年目に落ちたか（1 から。満の紀年はこれより一つ少ない。§27）。 */
  year: number;
  cause: FallCause;
  /** 廃村になった場所 ID（プレイヤーの集落の町は -1）。 */
  siteId: number;
  /** プレイヤーの集落が建っている町。 */
  home: boolean;
}

export interface HistKnight {
  name: string;
  title: string;
  fate: KnightFate;
  /** 守っていた町。 */
  town: number;
  /** 墓のある場所 ID（墓の騎士のみ）。 */
  siteId: number;
  /** 行方知れずの騎士の結末（設計書 §19）：道半ばで倒れて起き上がった・出どころの祭壇を抑えて息絶えた。 */
  end?: 'risen' | 'origin';
}

export interface LoreRecord {
  id: string;
  title: string;
  text: string;
}

export interface History {
  /** 疫病が始まったのは何年前か。 */
  yearsAgo: number;
  /** 崩れ方と、最後の廃村が落ちるまでにかかった年数。 */
  collapse: Collapse;
  span: number;
  towns: Town[];
  knights: HistKnight[];
  /** 疫病の出どころの場所 ID と名前。 */
  originSiteId: number;
  originName: string;
  /** 大きな戦い（古戦場）。 */
  battle: { x: number; y: number; r: number; name: string; town: number };
  /** 行方知れずの騎士の最期の野営地。 */
  camp?: { x: number; y: number };
}

/** 町の中心からこれより近くに水があれば、川べりの町（水車・渡し場）になりうる（townKindFor の nearRiver）。 */
export const TOWN_NEAR_RIVER = 450;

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

/** 落ち方を土地と順番と崩れ方から選ぶ。 */
export function causeFor(rng: Rng, biome: Biome, order: number, collapse: Collapse): FallCause {
  if (order === 1) return 'plague';
  // 崩れ方に多い落ち方へ寄せる（灰の荒野は土地のとおり大火）。
  if (biome !== B_ASH && rng.chance(0.45)) return rng.pick(COLLAPSE_DEF[collapse].causes);
  if (biome === B_SWAMP) return rng.chance(0.6) ? 'plague' : 'horde';
  if (biome === B_ASH) return 'fire';
  if (biome === B_HIGH) return rng.chance(0.6) ? 'famine' : 'horde';
  if (biome === B_FOREST) return rng.chance(0.7) ? 'horde' : 'abandoned';
  return rng.pick(['horde', 'horde', 'abandoned', 'plague'] as FallCause[]);
}

const KANJI_DIGIT = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 漢数字（九十九まで。それより大きい数と、整数でない数は算用数字）。 */
export function kanjiNum(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  if (n < 10) return KANJI_DIGIT[n];
  const t = Math.floor(n / 10), o = n % 10;
  return `${t > 1 ? KANJI_DIGIT[t] : ''}十${o ? KANJI_DIGIT[o] : ''}`;
}

/** 町が落ちた年の紀年（大崩れから何年か。満）。 */
export function townEra(t: Town): number {
  return t.year - 1;
}

/** 町が落ちた時（「大崩れから二年」）。 */
export function whenText(_h: History, t: Town): string {
  return eraText(townEra(t), kanjiNum);
}

/** 疫病の出どころの名前の候補（出どころの土地ごと。§18）。 */
export const ORIGIN_NAMES: Record<number, string[]> = {
  [B_SWAMP]: ['腐れ泉', '黒い溜め池', '沈んだ施療院', '葦の死体置き場'],
  [B_FOREST]: ['病み小屋', '隠者の庵', '黒い炭窯', '森の隔離所'],
  [B_FARM]: ['最初の墓穴', '黒い井戸', '疫病の納屋', '羊飼いの囲い'],
  [B_ASH]: ['灰色の施療院', '焼け残りの礼拝所', '煤けた隔離所'],
  [B_HIGH]: ['古い坑道', '岩屋の隔離所', '凍った湧き水'],
};

/** 名のある騎士の二つ名の候補。守っていた町の種類と、最期から（§18）。 */
const TITLE_BY_KIND: Record<TownKind, string[]> = {
  smith: ['鉄の誓いの', '鎚の', '炉端の'],
  mill: ['粉挽きの', '水車の'],
  inn: ['旅の', '街道の'],
  market: ['金貨の', '天秤の'],
  abbey: ['鐘の', '祈りの', '白い外套の'],
  fort: ['盾の', '城門の', '鉄兜の'],
  quarry: ['石の', '岩の'],
  charcoal: ['煤けた', '黒い'],
  ferry: ['渡しの', '川霧の'],
};
const TITLE_BY_FATE: Record<KnightFate, string[]> = {
  battle: ['旗持ちの', '先駆けの', '槍の'],
  grave: ['門守りの', '不動の', '最後の'],
  missing: ['黙した', '灰色の', '放浪の'],
  fell: ['燃える', '片目の', '銀の手の'],
};
export const GENERAL_TITLES = ['片目の', '銀の手の', '灰色の', '黙した', '白い外套の', '最後の', '傷だらけの', '老いた'];

/** 二つ名を選ぶ。町の種類と最期の候補から、この世界でまだ使っていない物を。 */
export function knightTitle(rng: Rng, kind: TownKind, fate: KnightFate, used: Set<string>): string {
  // 町の種類の二つ名を一番多く、最期の二つ名と、どこにでもある二つ名を少し混ぜる。
  const general = GENERAL_TITLES.filter((t) => !used.has(t));
  const pool = [...TITLE_BY_KIND[kind], ...TITLE_BY_KIND[kind], ...TITLE_BY_FATE[fate], rng.pick(general.length ? general : GENERAL_TITLES)].filter((t) => !used.has(t));
  const t = pool.length ? rng.pick(pool) : general.length ? rng.pick(general) : rng.pick(GENERAL_TITLES);
  used.add(t);
  return t;
}

function joinNames(names: string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join('、')}と${names[names.length - 1]}`;
}

function townById(h: History, id: number): Town | undefined {
  return h.towns.find((t) => t.id === id);
}

/** 古い記録の一覧（開いたかどうかは Game が記録する）。 */
export function loreRecords(h: History): LoreRecord[] {
  const out: LoreRecord[] = [];
  const order = h.towns.slice().sort((a, b) => a.order - b.order);
  const home = h.towns.find((t) => t.home)!;
  const first = order[0];
  out.push({
    id: 'start', title: '大崩れ',
    text: `${h.yearsAgo}年前、${h.originName}から疫病が広がった。死んだ者は起き上がり、生きている者を襲った。最初に${townLabel(first)}が、次いで${order[1] ? townLabel(order[1]) : '近くの町'}が落ちた。${collapseText(h)}ただ${townLabel(home)}だけが、聖堂の灯を守って持ちこたえていた――昨夜までは。`,
  });
  for (const t of order) {
    if (t.home) {
      out.push({ id: `town:${t.id}`, title: townLabel(t), text: `${townLabel(t)}は${TOWN_KIND_NAMES[t.kind]}だった。${TOWN_KIND_DESC[t.kind]}。この辺りのほかの町がすべて落ちた後も${kanjiNum(h.yearsAgo - h.span)}年、聖堂の鐘とともに持ちこたえたが、始まりの前の夜に落ちた。聖堂だけが焼け残った。` });
      continue;
    }
    const kn = h.knights.find((k) => k.town === t.id);
    const knText = kn ? (kn.fate === 'battle' ? `町を守っていた騎士${kn.name}は、${h.battle.name}の戦いに出たまま戻らなかった。` : kn.fate === 'grave' ? `騎士${kn.name}は最後までこの町を守り、近くに葬られた。` : kn.fate === 'fell' ? `町を守っていた${kn.title}${kn.name}は、門が破られた夜、聖堂の前で最後まで剣を振るい、町と共に倒れた。亡骸も剣も、見つかっていない。` : `町を守っていた騎士${kn.name}は、落ちる前の夜に姿を消した。どこへ向かったのか、誰も知らない。`) : '';
    out.push({ id: `town:${t.id}`, title: townLabel(t), text: `${townLabel(t)}は${TOWN_KIND_NAMES[t.kind]}だった。${TOWN_KIND_DESC[t.kind]}。${whenText(h, t)}、${CAUSE_DESC[t.cause]}。落ちたのは${t.order}番目だった。${knText}` });
  }
  const bks = h.knights.filter((k) => k.fate === 'battle');
  if (bks.length) {
    const bt = townById(h, h.battle.town);
    const lead = bks.length > 1 ? `${joinNames(bks.map((k) => k.title + k.name))}が並んで先頭に立ち、そして二人とも倒れた。` : `${bks[0].title}${bks[0].name}が先頭に立ち、そして倒れた。`;
    out.push({ id: 'battle', title: h.battle.name, text: `${bt ? townLabel(bt) + 'を救うため、' : ''}騎士たちは兵を集め、${h.battle.name}で死者の群れを迎え撃った。${lead}兵は誰も帰らず、弔う者もないまま、剣だけが野に残った。` });
  }
  const gk = h.knights.find((k) => k.fate === 'grave');
  if (gk) {
    const gt = townById(h, gk.town);
    out.push({ id: 'knightgrave', title: `騎士${gk.name}の墓`, text: `${gk.title}${gk.name}は${gt ? townLabel(gt) : '町'}の聖堂で誓いを立てた騎士だった。町が落ちた夜、誓いのとおり最後の住民を逃がすために門の前に立ち、そこで倒れた。人々は剣とともに葬った。その墓も、いまは穢れている。` });
  }
  const mk = h.knights.find((k) => k.fate === 'missing');
  if (mk) {
    const mt = townById(h, mk.town);
    out.push({ id: 'missing', title: `騎士${mk.name}の行方`, text: `${mk.title}${mk.name}は${mt ? townLabel(mt) : '町'}の騎士だった。町が落ちる前の夜、「出どころを断つ」と言い残して${h.originName}の方へ発った。それきり、誰も姿を見ていない。` });
  }
  out.push({ id: 'origin', title: h.originName, text: `疫病はここから始まった。${townLabel(first)}の者が最初に病を持ち帰った。この地の穢れを断てば、世界の死者の勢いもいくらか衰えるだろう。` });
  return out;
}

/** 行方知れずの騎士の手がかり（設計書 §19）。結末の記録は弔った時に Game が書く。 */
export function missingLore(h: History): LoreRecord[] {
  const mk = h.knights.find((k) => k.fate === 'missing');
  if (!mk || !mk.end) return [];
  const mt = townById(h, mk.town);
  const tn = mt ? townLabel(mt) : '町';
  if (mk.end === 'risen') {
    return [{
      id: 'missing:camp', title: `騎士${mk.name}の日誌`,
      text: `倒れた天幕の下に、欠けた鞘と、雨に滲んだ日誌があった。「${h.originName}まで、あと二日。夜ごとに奴らが増える。腕の傷が熱を持ってきた――噛まれたのだ。もし私が起き上がったら、通りかかった誰か、この野営地で私を眠らせてくれ。${tn}の鐘を、もう一度聞きたかった」`,
    }];
  }
  return [{
    id: 'missing:journal', title: `騎士${mk.name}の日誌`,
    text: `${h.originName}の祭壇の前に、膝をついたままの騎士の亡骸があった。両手は剣の柄を握り、刃は祭壇の割れ目に深く差し込まれている。傍らの日誌の最後の頁。「ここで抑える。私が倒れても、刃が刺さっている限り、穢れは半ばで止まる。${tn}の皆に、すまないと」`,
  }];
}

/** 流れ者の身の上を、歴史の事実から組み立てる。 */
export function wandererStory(rng: Rng, h: History, t: Town): string {
  const kn = h.knights.find((k) => k.town === t.id);
  const when = whenText(h, t);
  const parts: string[] = [];
  const tn = townLabel(t);
  switch (t.cause) {
    case 'plague': parts.push(rng.pick([`${tn}の生まれだ。${when}、熱の出た者から順に、起き上がった。`, `${tn}で薬草を売っていた。疫病には何も効かなかった。`])); break;
    case 'horde': parts.push(rng.pick([`${tn}の門が破られた夜、私は井戸に隠れて朝を待った。`, `${tn}から来た。${when}、群れが門を破った。数えるのはやめた。`])); break;
    case 'fire': parts.push(rng.pick([`${tn}が燃えた夜を覚えてる。死者を焼く火が、町まで焼いた。`, `${tn}の灰を、まだ服に付けて歩いてる気がする。`])); break;
    case 'famine': parts.push(rng.pick([`${tn}では、死者より先に飢えが来た。${when}のことだった。`, `${tn}の蔵は空だった。外の畑には、もう出られなかった。`])); break;
    case 'abandoned': parts.push(rng.pick([`${tn}は、みんなで捨てた。振り返った者はいなかった。`, `${tn}を出た時は二十人いた。いまは私だけだ。`])); break;
  }
  if (t.kind === 'smith') parts.push('親方の打った剣は、あの騎士たちが持っていった。');
  if (t.kind === 'mill') parts.push('水車の音が、いまも耳から離れない。');
  if (t.kind === 'abbey') parts.push('修道士たちは最後まで、病人のそばを離れなかった。');
  if (kn?.fate === 'battle') parts.push(`騎士${kn.name}様が${h.battle.name}へ発つのを見送った。それが最後だった。`);
  else if (kn?.fate === 'missing') parts.push(`騎士${kn.name}様は、出どころを断つと言って消えた。まだどこかを歩いておられると信じたい。`);
  else if (kn?.fate === 'grave') parts.push(`騎士${kn.name}様が門の前で倒れなければ、私も生きてはいない。`);
  else if (kn?.fate === 'fell') parts.push(`騎士${kn.name}様は、${t.cause === 'fire' ? '燃える' : '群れに囲まれた'}聖堂の前から一歩も退かなかった。私たちはその背中を見ながら逃げた。`);
  return parts.slice(0, 2).join('');
}

/** 崩れ方を一文で（「大崩れ」の記録に入れる）。 */
export function collapseText(h: History): string {
  const ruins = h.towns.filter((t) => !t.home).length;
  const n = kanjiNum(h.span);
  switch (h.collapse) {
    case 'swift': return `${h.span === 1 ? 'わずか一年' : `${n}年`}のうちに、${kanjiNum(ruins)}つの町が次々と落ちた。立て直す暇はなかった。`;
    case 'slow': return `それから${n}年、町は一つ、また一つと、飢えと恐れに削られるように消えていった。`;
    case 'waves': return `一度は収まったかに見えた。だが静かな年の後、死者は前より多く戻り、${n}年目までに${kanjiNum(ruins)}つの町が落ちた。`;
    case 'road': return `死者は街道をたどるように、隣の町へ、また隣の町へと広がり、${n}年のうちに、聖都を除いて、街道の町はすべて灰になった。`;
  }
}

/** 町の種類ごとの呼び名（廃村の名前は、これに「跡」を付けた物）。 */
const TOWN_TAIL: Record<TownKind, string> = { inn: '宿場', fort: '砦', abbey: '修道院', mill: '水車村', quarry: '石切り村', ferry: '渡し場', market: '市場町', smith: '鍛冶村', charcoal: '炭焼き村' };

/**
 * 文の中で、始まる前の歴史の町を呼ぶ時の名前（「シュタイン修道院」「フェルス砦」）。
 * 町の名も人の名も同じ響きの名前なので、文の中では名前だけで呼ばず、必ず種類を添える。地図の跡の名前（「〜跡」）とそろえる。
 */
export function townLabel(t: Pick<Town, 'name' | 'kind'>): string {
  return `${t.name}${TOWN_TAIL[t.kind]}`;
}

export function causeShort(c: FallCause): string {
  return CAUSE_SHORT[c];
}
