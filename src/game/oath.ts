// 誓い（設計書 §29）。騎士は、聖堂で誓いを立てた戦士。務めの一つ（job === 'knight'）で、不死ではない。
//   - 得る物：「戦う」が伸びやすい・聖堂の剣と鎧・見張りを率いて祭壇に挑める・敬われる。
//   - 手放す物：結婚しない・夜は籠もらず守りに立つ・誓った集落を長く離れられない・群れと主に真っ先に立たされる。
//   - 一つの聖堂に誓える人数は、集落の大人 8 人ごとに一人（少なくとも一人、多くて三人）。
import type { Game } from './game';
import type { Gear, NpcKnight, Resident, Settlement } from './types';
import { chapelStanding } from './settlement';
import * as Hero from './hero';
import { skill } from './skills';

/** 聖堂の剣と鎧（鍛冶場の一段目の剣・二段目の鎧と同じ強さ）。 */
export const CHAPEL_GEAR: { sword: number; armor: number } = { sword: 1, armor: 1 };
/** 誓いを破って信頼を失う日数。 */
export const DISTRUST_DAYS = 8;
/** 騎士が「留守」と数えられる、誓った集落からの遠さ（襲撃の届く範囲）。 */
export const AWAY_RANGE = 1000;

/** 誓いを立てた騎士か。 */
export function isKnight(r: Resident | null | undefined): boolean {
  return !!r && r.job === 'knight';
}

/** その集落の NPC の騎士（生きている者）。 */
export function knightsOf(g: Game, s: Settlement | undefined): NpcKnight[] {
  if (!s) return [];
  return g.npcs.filter((n) => n.sid === s.id && !n.gone);
}

/** その集落の聖堂に誓っている人の数（騎士の主人公を含む）。 */
export function swornCount(g: Game, s: Settlement): number {
  const hr = g.heroRid != null ? g.resident(g.heroRid) : undefined;
  return knightsOf(g, s).length + (hr && hr.alive && isKnight(hr) && hr.sid === s.id ? 1 : 0);
}

/** 一つの聖堂に誓える人数（大人 8 人ごとに一人。1〜3 人）。 */
export function oathCap(g: Game, s: Settlement): number {
  const adults = g.rOf(s).filter((r) => r.age >= 15).length;
  return Math.max(1, Math.min(3, Math.floor(adults / 8)));
}

/** 新しく誓える空きがあるか（聖堂が立っていて、人数に空きがある）。 */
export function oathRoom(g: Game, s: Settlement): boolean {
  return chapelStanding(g, s) && swornCount(g, s) < oathCap(g, s);
}

/** 誓いを立てられる身か（15 歳以上・修道院の誓いがない・連れ合いがいない（死に別れはよい）・幼い子がいない・感染していない）。 */
export function swearerBlocker(g: Game, r: Resident): string | null {
  if (r.age < 15) return '大人にならなければ、誓いは立てられない';
  if (r.vow) return '修道院の誓いを立てた身だ';
  if (r.infectedDay != null) return '感染した身では、聖堂は受け入れない';
  if (r.spouseId != null && g.resident(r.spouseId)?.alive) return '連れ合いのいる身では、誓いは立てられない';
  if (r.children.some((c) => { const o = g.resident(c); return !!o && o.alive && o.age < 15; })) return '幼い子のいる身では、誓いは立てられない';
  return null;
}

/** 聖堂の剣と鎧を授かる。上がった枠の、前の段を返す（誓いを解く時に戻すため）。 */
export function grantGear(gear: Gear): { sword?: number; armor?: number } {
  const prev: { sword?: number; armor?: number } = {};
  for (const slot of ['sword', 'armor'] as const) {
    if (gear[slot] < CHAPEL_GEAR[slot]) {
      prev[slot] = gear[slot];
      gear[slot] = CHAPEL_GEAR[slot];
    }
  }
  return prev;
}

/** 聖堂の剣と鎧を返す（打ち直して良い物に替えた枠は、そのまま）。 */
export function returnGear(gear: Gear, prev: { sword?: number; armor?: number } | undefined): void {
  if (!prev) return;
  for (const slot of ['sword', 'armor'] as const) {
    const p = prev[slot];
    if (p != null && gear[slot] === CHAPEL_GEAR[slot]) gear[slot] = p;
  }
}

/** 信頼を失っているか（誓いを破った後の 8 日）。 */
export function distrusted(g: Game, r: Resident | undefined): boolean {
  return !!r && (r.distrustUntil ?? -1) > g.clock.day;
}

/**
 * 夜明け：騎士の主人公が夜に誓った集落を遠く離れていて、その夜にその集落で人が死ぬか建物が破られたら、誓いを破った（§29）。
 * 1 回目は 8 日のあいだ信頼を失う。その間に 2 回目なら、聖堂が誓いを解く（剣と鎧は取り上げられる）。
 */
export function onDawn(g: Game): void {
  const night = g.clock.day - 1;
  const away = g.life.awayNight === night;
  g.life.awayNight = undefined;
  const r = g.heroRid >= 0 ? g.resident(g.heroRid) : undefined;
  if (!away || !r || !r.alive || !isKnight(r)) return;
  const s = g.settlement(r.sid);
  if (!s || (s.lossDay !== night && s.harmDay !== night)) return;
  breakOath(g, r, s);
}

/** 誓いを破った。 */
export function breakOath(g: Game, r: Resident, s: Settlement): void {
  if (distrusted(g, r)) {
    g.note(r, `誓いを守らず、${s.name}の聖堂は誓いを解いた。剣と鎧は聖堂に戻された。`);
    g.addLog(`${r.name}は、ふたたび夜に${s.name}を空けた。聖堂は誓いを解き、剣と鎧を取り上げた。`, 'bad', true);
    g.banner = { text: '誓いは解かれた', sub: `守るべき夜に、${r.name}はいなかった。`, t: 0 };
    release(g, r, s);
    return;
  }
  r.distrustUntil = g.clock.day + DISTRUST_DAYS;
  r.stigmaUntil = Math.max(r.stigmaUntil ?? -1, r.distrustUntil);
  g.note(r, `誓いを立てた身で夜に${s.name}を空け、その夜に被害が出た。皆の信頼を失った。`);
  g.addLog(`昨夜、${s.name}に被害が出た。誓いを立てた騎士${r.name}は、そこにいなかった。`, 'bad', true);
  g.banner = { text: '誓いを破った', sub: `${s.name}の者たちは、もう${r.name}を頼らない。（${DISTRUST_DAYS}日のあいだ。その間にまた夜を空ければ、誓いは解かれる）`, t: 0 };
}

/** 騎士の主人公の誓いを解く（自分で解く・聖堂に解かれる）。剣と鎧を返し、務めのない人に戻る。 */
export function release(g: Game, r: Resident, s: Settlement | undefined): void {
  returnGear(g.knight.gear, r.oathGear);
  r.oathGear = undefined;
  r.job = 'none';
  r.look = { ...r.look, job: 'none' };
  if (s) s.knightGoneDay = g.clock.day;
  g.residentsChanged();
  Hero.refreshBody(g);
}

/** 掲示板で次に建てる物を示せるか（§29）：自分の集落では 15 歳以上なら誰でも。ほかの集落は「建てる」60 で。信頼を失っている間はできない。 */
export function canDirect(g: Game, s: Settlement): boolean {
  const r = Hero.heroOf(g);
  if (!r || r.age < 15 || distrusted(g, r)) return false;
  if (r.sid === s.id) return true;
  return skill(r, 'build') >= 60;
}
