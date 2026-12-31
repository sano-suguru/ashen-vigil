// 能力：レベルと防衛で得た点を振る。いつでも、代わりを払わずに振り直せる（設計書「ビルド」）。
import type { StatKey } from './types';

// 八つの筋のうち、最後の段まで取れるのは最大五つ。振り直した点も未使用の点も枠を使う。
export const TALENT_CAP = 36;
type Budget = { points: number; talents: Record<string, number> };
export function pointTotal(g: Budget): number {
  return g.points + Object.values(g.talents).reduce((a,b) => a+b,0);
}

/** 獲得時の累計。上限で増えなかった時は 0。同時に何度もレベルが上がっても通知がずれない。 */
export function grantPoint(g: Budget): number {
  const n = pointTotal(g);
  if (n >= TALENT_CAP) return 0;
  g.points++;
  return n+1;
}

export interface Talent { id: string; line: string; tier: number; name: string; text: string; stats?: readonly (readonly [StatKey, number])[]; flags?: Record<string, number>; max: number }
export const LINES: readonly { id: string; name: string; desc: string }[] = [
  { id: 'blade', name: '刃', desc: '剣・両手武器・槍の、間合いの内の戦い' }, { id: 'weight', name: '重み', desc: '鈍器と、体勢を崩す戦い' }, { id: 'string', name: '弦', desc: '弓と、離れて戦う技' },
  { id: 'ash', name: '灰', desc: '火と油と薬' }, { id: 'light', name: '灯', desc: '杖と祈り' }, { id: 'rot', name: '泥', desc: '穢れと、起こした骸' },
  { id: 'bone', name: '骨', desc: '体力と防御' }, { id: 'wind', name: '息', desc: '気力と身のこなし' },
];
const T = (line: string, tier: number, id: string, name: string, text: string, stats?: Talent['stats'], flags?: Record<string, number>, max = 1): Talent => ({ id, line, tier, name, text, ...(stats ? { stats } : {}), ...(flags ? { flags } : {}), max });
const LIST: Talent[] = [
  T('blade', 0, 'edge', '研ぎ', '斬撃・刺突ダメージ +8%（三度まで）', [['cut', 8], ['pierce', 8]], undefined, 3),
  T('blade', 1, 'tempo', '間合い', '攻撃速度 +5%（二度まで）', [['speed', 5]], undefined, 2),
  T('blade', 1, 'deep', '裂き傷', '通常攻撃の三打目に出血。出血ダメージ +20%', [['bleed', 20]], { finisherbleed: 1 }),
  T('blade', 2, 'press', '畳みかけ', '敵を倒すと 4 秒の間、ダメージと移動速度 +12%', undefined, { killrush: 1 }),
  T('blade', 3, 'execute', '断ち', '直撃で体力が2割を切った雑兵にとどめを刺す。クリティカルダメージ +15%', [['critDmg', 15]], { execute: 1 }),
  T('weight', 0, 'heft', '重み', '打撃ダメージ +10%、のけぞらせる力 +8%（三度まで）', [['blunt', 10], ['poiseDmg', 8]], undefined, 3),
  T('weight', 1, 'crack', 'ひび', '体勢の崩れた敵へのクリティカル率 +20%', undefined, { stagcrit: 1 }),
  T('weight', 1, 'steady', '根張り', 'のけぞる時間が短くなる。防御力 +8%', [['poise', 40]], { armorpct: 8 }),
  T('weight', 2, 'aftershock', '衝撃波', '直接攻撃で体勢を崩すと波が広がる。重なった波は一度だけ当たる', undefined, { staggerwave: 1 }),
  T('weight', 3, 'echoes', '響き', '体勢を崩す力 +20%。直撃で体勢を崩すと全技のクールダウンが1秒縮む', [['poiseDmg', 20]], { staggercd: 1 }),
  T('string', 0, 'aim', '狙い', '飛び道具のダメージ +8%、クリティカル率 +1%（三度まで）', [['shot', 8], ['crit', 1]], undefined, 3),
  T('string', 1, 'far', '遠目', '遠い敵ほどダメージが増える（最大 +25%）', undefined, { fardmg: 1 }),
  T('string', 1, 'traps', '仕掛け', '仲間・罠・設置技の強さ +20%。拠点の迎撃にも +8%', [['ally', 20]]),
  T('string', 2, 'fork', '枝分かれ', '飛び道具が、もう一体を貫く', undefined, { pierceall: 1 }),
  T('string', 3, 'light', '身軽', '回避回数 +1。回避後2秒間、直撃のクリティカル率 +25%', [['dodge', 1]], { dodgecrit: 1 }),
  T('ash', 0, 'coal', '種火', '火ダメージ +10%、燃焼ダメージ +8%（三度まで）', [['fire', 10], ['burn', 8]], undefined, 3),
  T('ash', 1, 'spread', '燃え広がり', '燃えている敵を倒すと、火が周囲に移る。壁の先には届かない', undefined, { firespread: 1 }),
  T('ash', 1, 'brew', '薬の心得', '薬の数 +1、回復量 +15%', [['flask', 1], ['heal', 15]]),
  T('ash', 2, 'fuel', '燃料', '油を浴びた敵へのダメージ +25%', undefined, { oildmg: 1 }),
  T('ash', 3, 'inferno', '燃え盛り', '燃焼ダメージ +30%。火をつけた時のクリティカル率と威力に応じてさらに増す', [['burn', 30]], { burncrit: 1 }),
  T('light', 0, 'wick', '灯芯', '聖ダメージ +10%（三度まで）', [['holy', 10]], undefined, 3),
  T('light', 1, 'solace', '慰め', '護りがある間、与えるダメージ +15%', undefined, { warddmg: 1 }),
  T('light', 1, 'mark', '印', '聖の一打が2.5秒間、追撃の強まる印を残す', undefined, { holymark: 1 }),
  T('light', 2, 'rest', '安息', '聖ダメージで倒すと40%で光が残る。赤は体力と気力、緑は薬を1本補う', undefined, { holyorb: 1 }),
  T('light', 3, 'vigil', '寝ずの番', '技の範囲 +10%。10秒ごとに、最大体力の12%分の護りを得る', [['area', 10]], { autoward: 1 }),
  T('rot', 0, 'filth', '泥濘', '穢れダメージ +10%、腐敗ダメージ +8%（三度まで）', [['taint', 10], ['rot', 8]], undefined, 3),
  T('rot', 1, 'graves', '掘り返し', '「骸起こし」で従えた骸の攻撃力と体力が1.3倍になる', undefined, { graves: 1 }),
  T('rot', 1, 'price', '代価', '体力を使う技の消費量が3割減る', undefined, { hpcost: 1 }),
  T('rot', 2, 'contagion', '腐敗の連鎖', '腐った敵を倒すと、腐敗が周囲に移る。壁の先には届かない', undefined, { rotspread: 1 }),
  T('rot', 3, 'hollow', '空洞', '体力が半分を切ると、与えるダメージ +30%。常に体力吸収 +0.8%', [['leech', 0.8]], { lowdmg: 1 }),
  T('bone', 0, 'marrow', '骨太', '体力 +7%（三度まで）', [['hpPct', 7]], undefined, 3),
  T('bone', 1, 'plate', '重ね着', '防御力 +12%、耐性 +6%（二度まで）', [['resist', 6]], { armorpct: 12 }, 2),
  T('bone', 2, 'mend', '繋がる骨', '体力が毎秒 0.7% 回復する', undefined, { regenpct: 1 }),
  T('bone', 2, 'spite', '意趣返し', '近くの敵に打たれると20のダメージを返す。直撃を受けて3秒間、与えるダメージ +20%', [['thorns', 20]], { spite: 1 }),
  T('bone', 3, 'stubborn', '頑な', '体力が 3 割を切ると、受けるダメージが 3 割減る', undefined, { lowguard: 1 }),
  T('wind', 0, 'breath', '深い息', '気力 +8、気力の回復 +6%（三度まで）', [['spirit', 8], ['spiritRegen', 6]], undefined, 3),
  T('wind', 1, 'stride', '健脚', '移動速度 +5%（二度まで）', [['move', 5]], undefined, 2),
  T('wind', 1, 'focus', '集中', 'クールダウン -8%', [['cdr', 8]]),
  T('wind', 2, 'flow', '流れ', '敵の一打を回避でかわすと、気力が 15 戻る', undefined, { dodgespirit: 1 }),
  T('wind', 3, 'overflow', '溢れ', '気力 +15。気力が満ちている時、次の技のダメージ +35%', [['spirit', 15]], { fullspirit: 1 }),
];
export const TALENTS: Record<string, Talent> = Object.fromEntries(LIST.map((t) => [t.id, t]));
export const TALENT_LIST: readonly Talent[] = LIST;
/** その段を選ぶのに要る、同じ筋に振った数。 */
export const TIER_NEED = [0, 2, 4, 6] as const;
export function lineCount(have: Record<string, number>, line: string): number { let n = 0; for (const t of LIST) if (t.line === line) n += have[t.id] ?? 0; return n; }
function lowerCount(have: Record<string, number>, line: string, tier: number): number {
  let n = 0;
  for (const t of LIST) if (t.line === line && t.tier < tier) n += have[t.id] ?? 0;
  return n;
}

export function missingPoints(have: Record<string, number>, t: Talent): number {
  return Math.max(0, TIER_NEED[t.tier] - lowerCount(have, t.line, t.tier));
}

export function canTake(have: Record<string, number>, t: Talent): boolean {
  return (have[t.id] ?? 0) < t.max && !missingPoints(have, t);
}

/** 一点戻すと条件を満たさなくなる能力。複数なら、今すぐ外せる一番深い段を案内する。 */
export function dependsOnPoint(have: Record<string, number>, t: Talent): Talent | undefined {
  if (!have[t.id]) return;
  const next = { ...have, [t.id]: have[t.id] - 1 };
  let first: Talent | undefined;
  for (const q of LIST) {
    if (q.line !== t.line || !next[q.id] || !missingPoints(next, q)) continue;
    if (!first || q.tier > first.tier) first = q;
  }
  return first;
}

export function canDrop(have: Record<string, number>, t: Talent): boolean {
  return !!have[t.id] && !dependsOnPoint(have, t);
}
