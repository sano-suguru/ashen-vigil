// 頂（四の段）：その集落で実際に起きたことの重みで、性格ごとの候補から一度だけ決まる（設計書 §32）。
// 役割は八つ。役割に一番尽くして亡くなった人がいれば、その名を冠する（「ガランの城塞」）。
import type { Game } from './game';
import type { Resident, Settlement } from './types';
import { PEAK_NAMES, STAGE_NAMES, type SettlementKind } from '../world/names';
import { tallyOf, type WorkKey } from './tally';
import { fullName } from './kin';

export type PeakRole = 'granary' | 'inn' | 'grave' | 'ash' | 'healing' | 'fort' | 'forge' | 'abbey';

/** 頂の名前から役割へ。 */
export const PEAK_ROLE: Record<string, PeakRole> = {
  穀倉の町: 'granary',
  宿場町: 'inn', 毛皮の宿場: 'inn', 石の宿場: 'inn', 杣の宿場: 'inn',
  墓守の郷: 'grave', 墓丘の郷: 'grave', 墓守の僧院: 'grave',
  灰の郷: 'ash', 灰の水郷: 'ash', 灰の町: 'ash',
  施療院: 'healing', 施療の水郷: 'healing',
  城塞: 'fort', 鉄の城塞: 'fort', 狩人の砦: 'fort', 水上の砦: 'fort', 木組みの城砦: 'fort',
  鍛冶の町: 'forge',
  大修道院: 'abbey',
};

export const ROLE_NAMES: Record<PeakRole, string> = {
  granary: '穀倉', inn: '宿場', grave: '墓守', ash: '灰', healing: '施療', fort: '砦', forge: '鍛冶', abbey: '大修道院',
};

/** 手帳の集落の頁に添える、頂の恵みと代償の一言。 */
export const ROLE_DESC: Record<PeakRole, string> = {
  granary: '冬も蓄えが減りにくく、飢えた近くの集落へ食料を運ぶ。人が増えやすく、病も広がりやすい',
  inn: '流れ者と行商人がよく立ち寄り、遠くの集落の様子が届く。感染した者や呪われた者も紛れ込む',
  grave: '墓地が広く、亡骸が起き上がるのが一晩遅い。近くの集落の、弔えない亡骸が運び込まれる',
  ash: '感染した亡骸もすぐに焼き、病が移りにくい。火葬に木を多く使い、煤で畑の実りが落ちる',
  healing: '治療がよく効き、薬草が長持ちする。近くの集落から病人が運ばれてきて、うつることがある',
  fort: '小さな群れは寄りつかず、壁が硬い。来る時は大きな群れで、見張りに人を多く取られる',
  forge: '武具を少ない鉄で早く打ち、近くの騎士が武具を頼みに来る。夜の炉の火が死者を寄せる',
  abbey: '司祭が多く育ち、遠くまで清めに出向く。穢れに惹かれる死霊が多く来て、畑の人手が足りない',
};

/** 頂の集落の住民の言葉（§32：頂ごとに住民の言葉も変わる）。 */
export const ROLE_LINES: Record<PeakRole, string[]> = {
  granary: ['蔵が満ちていると、冬も怖くない。', '隣の集落が飢えていると聞いた。荷車を出そう。', '人が増えた。咳をする者も増えた。'],
  inn: ['昨日の旅人は、遠い集落の話をしていった。', '門の外で待つ者がいたら、まず傷を見ろ。', '旅人が来るたびに、どこかの噂が増える。'],
  grave: ['墓地はまた広げた。ここで眠れる者は幸せだ。', 'よその亡骸も、ここでなら弔える。', '弔いの支度は、いつでもできている。'],
  ash: ['焼いてしまえば、もう起き上がらない。', '灰の碑の名を、毎晩一つずつ読む。', '煤で畑が黒い。実りが少ないのは仕方ない。'],
  healing: ['薬草は、一枚も無駄にしない。', 'また病人が運ばれてきた。寝床を空けろ。', 'ここへ来れば治る、と皆が言う。'],
  fort: ['この壁を越えてくる群れは、もう小さくない。', '見張りの交代が足りない。', '石を積むたびに、夜が少し静かになる。'],
  forge: ['炉の火は夜も消さない。死者が寄るのも承知の上だ。', 'よその騎士が、また剣を頼みに来た。', '鉄は少しでいい。腕でなんとかする。'],
  abbey: ['今日も司祭たちが、遠くの穢れを清めに出た。', '祈りの声に、死霊が寄ってくる。', '畑の手が足りない。祈りだけでは腹は満ちない。'],
};

/** 役割を押す記録の大きさ（重み = 1 + これ）。越えた夜襲 1 晩・埋葬 1 人・治療 1 人を 1 とそろえる。 */
export function roleWeight(s: Settlement, role: PeakRole): number {
  switch (role) {
    case 'granary': return tallyOf(s, 'harvest') / 60;
    case 'inn': return tallyOf(s, 'joined');
    case 'grave': return tallyOf(s, 'burials');
    case 'ash': return tallyOf(s, 'cremations');
    case 'healing': return tallyOf(s, 'heals');
    case 'fort': return s.raidsSurvived;
    case 'forge': return tallyOf(s, 'forged') * 2;
    case 'abbey': return tallyOf(s, 'cleansed') * 3 + tallyOf(s, 'priests');
  }
}

/** 手帳に残す理由の一行（その役割を押した記録から）。 */
function whyOf(s: Settlement, role: PeakRole): string {
  switch (role) {
    case 'granary': return `刈り入れた食料は${Math.round(tallyOf(s, 'harvest'))}を数え、蔵が満ちた`;
    case 'inn': return `${tallyOf(s, 'joined')}人の旅人を迎え入れ、人の行き交う所になった`;
    case 'grave': return `${tallyOf(s, 'burials')}人を墓地に葬り、墓が丘を覆った`;
    case 'ash': return `${tallyOf(s, 'cremations')}人を荼毘に付し、灰の碑が高くなった`;
    case 'healing': return `${tallyOf(s, 'heals')}人の病を治し、病人が運ばれてくるようになった`;
    case 'fort': return `${s.raidsSurvived}度の夜襲を越えて、石を積み上げた`;
    case 'forge': return `${tallyOf(s, 'forged')}振りの武具を打ち、炉の火が絶えなくなった`;
    case 'abbey': return `${tallyOf(s, 'cleansed')}つの祭壇を鎮め、司祭が育つ所になった`;
  }
}

/** 名を冠する人の働きの鍵（砦は守って倒れた人で見るので無い。宿場は迎えた人を数えないので無い）。 */
const ROLE_WORK: Partial<Record<PeakRole, WorkKey>> = {
  granary: 'harvest', grave: 'burials', ash: 'cremations', healing: 'heals', forge: 'forged', abbey: 'cleanse',
};
/** 名を冠するのに要る、一番少ない働き（一人で三分の一を担っても、数が少なすぎれば名は付けない）。 */
const HONOR_MIN: Partial<Record<WorkKey, number>> = { harvest: 120, burials: 3, cremations: 3, heals: 3, forged: 2, cleanse: 3 };

/**
 * 名を冠する人（§32）：頂の役割に一番尽くし、役割の記録の三分の一以上を一人で担い、もう亡くなっている人。
 * 砦は、夜に集落を守って倒れた騎士・見張り（古い順の一人目）。
 */
export function honoree(g: Game, s: Settlement, role: PeakRole): Resident | undefined {
  if (role === 'fort') {
    const first = [...s.swords, ...(s.watchFell ?? [])].sort((a, b) => a.day - b.day)[0];
    return first ? g.resident(first.rid) : undefined;
  }
  const k = ROLE_WORK[role];
  if (!k) return undefined;
  const mine = g.residents.filter((r) => (r.sid === s.id || r.restSid === s.id) && (r.work?.[k] ?? 0) > 0);
  const total = k === 'cleanse' ? mine.reduce((a, r) => a + (r.work?.cleanse ?? 0), 0) : tallyOf(s, k);
  const best = mine.sort((a, b) => (b.work?.[k] ?? 0) - (a.work?.[k] ?? 0))[0];
  if (!best || best.alive) return undefined;
  const n = best.work?.[k] ?? 0;
  if (n < (HONOR_MIN[k] ?? 1) || n * 3 < total) return undefined;
  return best;
}

/** 四の段に届いた：頂を一度だけ決める。性格の候補から、記録の重みで引く（§15 の 1。一様には引かない）。 */
export function choosePeak(g: Game, s: Settlement): NonNullable<Settlement['peak']> {
  if (s.peak) return s.peak;
  const cands = PEAK_NAMES[s.kind];
  const ws = cands.map((n) => 1 + roleWeight(s, PEAK_ROLE[n]));
  let pick = g.rng.next() * ws.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < cands.length - 1 && (pick -= ws[i]) > 0) i++;
  const base = cands[i];
  const role = PEAK_ROLE[base];
  const who = honoree(g, s, role);
  const why = whyOf(s, role);
  s.peak = { role, base, name: who ? `${who.name}の${base}` : base, why, honor: who ? fullName(who) : undefined, day: g.clock.day };
  return s.peak;
}

/** 段階の名前（0〜3）。四の段は、決まっていれば頂の名前、まだなら候補の一つ目。 */
export function stageNameOf(s: Settlement, index: number): string {
  if (index >= 3) return s.peak?.name ?? PEAK_NAMES[s.kind][0];
  return STAGE_NAMES[s.kind as SettlementKind][Math.max(0, index)];
}

/** 頂の役割（決まっていなければ undefined）。 */
export function roleOf(s: Settlement | undefined): PeakRole | undefined {
  return s?.peak?.role;
}

// ---- 頂の役割ごとの恵みと代償（§32。§22 の相互作用とトレードオフ） ----

/** 効き目の強さ（作る中で決めた数。設計書 §32 の「作る中で決めた細かいこと」）。 */
export const PEAK_FX = {
  /** 穀倉：冬に食べる量の倍率（恵み）・子が生まれる見込み（ふつうは 0.4）・病の広がりやすさ（代償）。 */
  granaryWinter: 0.7, granaryBirth: 0.55, granarySick: 1.5,
  /** 穀倉：飢えた近くの集落へ運ぶ食料・届く遠さ。 */
  granaryShare: 20, shareR: 1800,
  /** 宿場：流れ者が目指す重み・感染して着く見込み・呪われて着く見込み（代償）。 */
  innWander: 3, innSick: 0.12, innCurse: 0.03,
  /** 墓守：墓地の一区画に葬れる数（ふつうは 6）・亡骸が起き上がるまでの遅れ（日）・弔えない亡骸を引き受ける遠さ。 */
  graveSlots: 9, graveDelay: 1, graveR: 1500,
  /** 灰：火葬の木材（ふつうは 10）・畑の実り・病の広がりやすさ（匿われた感染者から移る見込みの倍率）。 */
  ashWood: 15, ashFarm: 0.9, ashSick: 0.35,
  /** 施療：治療の薬草の倍率・病人が運ばれてくる遠さ・運ばれてきた病人から一人に移る見込み。 */
  healHerb: 0.5, healR: 1800, healSpread: 0.2,
  /** 砦：静かな夜の見込み（ふつうは 0.22）・大きな群れの見込みの倍率・壁の硬さ。 */
  fortQuiet: 0.45, fortLarge: 1.6, fortWall: 1.3,
  /** 鍛冶：打つ早さと鉄の倍率・騎士が頼みに来る遠さ・夜襲の倍率（代償）。 */
  forgeTime: 0.7, forgeIron: 0.75, forgeR: 2000, forgeRaid: 1.12,
  /** 大修道院：司祭の数・清めに出向く遠さの倍率・死霊の見込みの倍率（代償）・畑の実り（代償）。 */
  abbeyPriests: 3, abbeyReach: 1.5, abbeyWraith: 1.6, abbeyFarm: 0.85,
} as const;

/** 病の広がりやすさの倍率（穀倉は広がりやすく、灰は匿われた感染者から移りにくい）。 */
export function sickSpread(s: Settlement | undefined): number {
  const r = roleOf(s);
  return r === 'granary' ? PEAK_FX.granarySick : r === 'ash' ? PEAK_FX.ashSick : 1;
}

/** 畑の実りの倍率（灰の煤・大修道院の人手の少なさ）。 */
export function farmMul(s: Settlement | undefined): number {
  const r = roleOf(s);
  return r === 'ash' ? PEAK_FX.ashFarm : r === 'abbey' ? PEAK_FX.abbeyFarm : 1;
}

/** 墓地の一区画に葬れる数。 */
export function graveSlots(s: Settlement | undefined): number {
  return roleOf(s) === 'grave' ? PEAK_FX.graveSlots : 6;
}

/** 火葬に使う木材。 */
export function burnWood(s: Settlement | undefined): number {
  return roleOf(s) === 'ash' ? PEAK_FX.ashWood : 10;
}

/** 亡骸が起き上がるまでの遅れ（日）：墓守は弔いの備えがあり、灰は感染した亡骸もすぐ焼く支度がある。 */
export function riseDelay(s: Settlement | undefined, infected: boolean): number {
  const r = roleOf(s);
  if (r === 'grave' && !infected) return PEAK_FX.graveDelay;
  if (r === 'ash' && infected) return 1;
  return 0;
}

/** 一番近い、その役割の頂の集落（遠さ r まで）。 */
function nearestRole(g: Game, from: Settlement, role: PeakRole, r: number): Settlement | undefined {
  let best: Settlement | undefined, bd = r;
  for (const o of g.settlements) {
    if (o === from || o.fallen || roleOf(o) !== role) continue;
    const d = Math.hypot(o.x - from.x, o.y - from.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

/** 鍛冶の町：自分の集落に鍛冶場のない騎士が、武具を頼みに来る町。 */
export function forgeTownFor(g: Game, from: Settlement): Settlement | undefined {
  return nearestRole(g, from, 'forge', PEAK_FX.forgeR);
}

/** 宿場：流れ者が目指す重み。 */
export function wanderWeight(s: Settlement): number {
  return roleOf(s) === 'inn' ? PEAK_FX.innWander : 1;
}

/**
 * 夜明け：頂が近くの集落に及ぼすこと。
 * 穀倉は飢えた近くの集落へ食料を運ぶ。墓守は近くの弔えない亡骸を引き受ける。施療には近くの病人が運ばれてくる。
 * どれも遠くの集落（数字で進める）どうしの間で、主人公の目の前の集落からは連れ出さない。
 */
export function onDawn(g: Game, join: (r: Resident, s: Settlement, how: string) => void, infect: (r: Resident) => void): void {
  for (const s of g.settlements) {
    if (s.fallen || !s.peak) continue;
    const role = s.peak.role;
    if (role === 'granary') {
      for (const o of g.settlements) {
        if (o === s || o.fallen || Math.hypot(o.x - s.x, o.y - s.y) > PEAK_FX.shareR) continue;
        const need = g.rOf(o).length * 1.5, spare = s.stock.food - g.rOf(s).length * 4;
        if (o.stock.food >= need || spare < PEAK_FX.granaryShare + 10) continue;
        s.stock.food -= PEAK_FX.granaryShare;
        o.stock.food += PEAK_FX.granaryShare;
        g.report(o, `${s.name}の行商人が、食料 ${PEAK_FX.granaryShare} を運んできた。飢えた集落を見捨てない、と。`, 'good', true);
      }
    } else if (role === 'grave') {
      for (const c of g.corpses) {
        const o = g.settlement(c.sid);
        if (!o || o === s || o.fallen || c.carrier != null || g.detailed.has(o.id) || o.id === g.homeSid) continue;
        if (Math.hypot(o.x - s.x, o.y - s.y) > PEAK_FX.graveR) continue;
        // 弔えない（司祭も木材もない）集落の亡骸だけ。
        const priest = g.rOf(o).some((r) => r.job === 'priest' && r.age >= 15);
        if (priest || o.stock.wood >= burnWood(o)) continue;
        c.sid = s.id;
        c.x = s.x + g.rng.range(-40, 40);
        c.y = s.y + g.rng.range(20, 60);
        g.report(s, `${o.name}から、弔えない亡骸が${s.name}へ運び込まれた。`, 'info', true);
      }
    } else if (role === 'healing') {
      for (const r of g.residents) {
        if (!r.alive || r.infectedDay == null || r.trip || r.id === g.heroRid) continue;
        const o = g.settlement(r.sid);
        if (!o || o === s || o.fallen || g.detailed.has(o.id) || o.id === g.homeSid || g.detailed.has(s.id)) continue;
        if (Math.hypot(o.x - s.x, o.y - s.y) > PEAK_FX.healR || o.stock.herb >= 1) continue;
        join(r, s, `病を得て、${o.name}から${s.name}へ運ばれてきた。`);
        g.report(s, `${o.name}から、感染した${r.name}が${s.name}へ運ばれてきた。`, 'info', true);
        const mates = g.rOf(s).filter((m) => m !== r && m.infectedDay == null && m.age >= 15 && m.id !== g.heroRid);
        if (mates.length && g.rng.chance(PEAK_FX.healSpread)) infect(mates[g.rng.int(0, mates.length - 1)]);
      }
    }
  }
}

/** 頂が決まった時に、今ある物へ効き目を当てる（砦は壁が硬くなる）。 */
export function applyPeak(g: Game, s: Settlement): void {
  if (roleOf(s) !== 'fort') return;
  for (const b of g.bOf(s)) hardenWall(s, b);
}

/** 砦の壁を硬くする（建った時と、頂が決まった時）。 */
export function hardenWall(s: Settlement | undefined, b: { type: string; hp: number; maxHp: number; hard?: boolean }): void {
  if (roleOf(s) !== 'fort' || b.hard || !/^(palisade|stonewall)/.test(b.type)) return;
  b.hard = true;
  b.maxHp = Math.round(b.maxHp * PEAK_FX.fortWall);
  b.hp = Math.round(b.hp * PEAK_FX.fortWall);
}
