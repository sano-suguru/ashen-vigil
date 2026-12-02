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
