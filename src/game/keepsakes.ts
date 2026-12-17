// 中心の建物に積もる物（設計書 §32）：その集落で本当に起きたことだけを、見える形で残す。
// 守って倒れた騎士の剣（聖堂の前に立つ）・鐘で越えた夜の祈りの帯（鐘楼に結ぶ）・鎮まった祭壇の数だけの灯（聖堂に掛ける）・
// 破られて建て直した壁の継ぎはぎ。墓地の広がりと灰の碑の高さは、弔いの仕組み（funeral.ts）がそのまま見せる。
import type { Game } from './game';
import type { Building, Resident, Settlement } from './types';
import { chapelOf, inRing } from './settlement';
import { isKnight } from './oath';
import { tally, tallyOf } from './tally';
import { dist } from '../core/math';
import { dayLen } from './time';
import { hordeDay, HORDE_WARN } from './horde';

/** 聖堂の前に立てる剣の数の上限（古い物から並べ、上限を超えた分は手帳の記録だけに残す）。 */
export const SWORD_MAX = 3;
/** 灯の数の上限。 */
export const LAMP_MAX = 4;
/** 祈りの帯の段（鐘で越えた夜の数で、1・3・6 夜から一段ずつ増える）。 */
export const RIBBON_AT = [1, 3, 6];

/**
 * 守って倒れた騎士を記録する：夜に、自分の集落の柵のそば（輪から 150 以内）で倒れた騎士。
 * at を渡せば（数字で決まる夜襲。夜明けに決まるので、もう夜ではない）、時刻と場所は見ずに、その場所で倒れたとする。
 */
export function knightFell(g: Game, r: Resident, at?: string): void {
  if (!isKnight(r)) return;
  const s = g.settlement(r.sid);
  if (!s || s.fallen || s.swords.some((w) => w.rid === r.id)) return;
  let where = at;
  if (!where) {
    if (!g.night || !inRing(s, r.x, r.y, 150)) return;
    const atGate = s.gates.some((gt) => dist(gt.x, gt.y, r.x, r.y) < 70);
    where = atGate ? '門' : inRing(s, r.x, r.y) ? '柵の内' : '柵の外';
  }
  s.swords.push({ rid: r.id, name: r.name, day: g.clock.day, where });
}

/** 剣に刻まれた言葉（「ガランの剣　四十日目の夜、門で倒れた」）。 */
export function swordText(sw: Settlement['swords'][number]): string {
  return `${sw.name}の剣　${sw.day}日目の夜、${sw.where}で倒れた`;
}

/** 聖堂の扉の前に立てる剣の位置（扉を塞がないよう、左右と少し手前に）。 */
export function swordSpots(g: Game, s: Settlement): { x: number; y: number; sw: Settlement['swords'][number] }[] {
  const ch = chapelOf(g, s);
  if (!ch || s.fallen) return [];
  const offs = [[-22, 10], [22, 10], [-34, 22]];
  return s.swords.slice(0, SWORD_MAX).map((sw, i) => ({ x: ch.doorX + offs[i][0], y: ch.doorY + offs[i][1], sw }));
}

/** 夕暮れの鐘か（日暮れの少し前から夜まで。鐘つきが鳴らす頃。jobs.ts の ringBells と同じ。大群の日は早鐘を早く打つので、その分早くから）。 */
export function duskBell(g: Game): boolean {
  return g.night || g.clock.t >= dayLen(g.cal, g.clock.day) - (hordeDay(g) ? HORDE_WARN : 75);
}

/** 鐘が鳴った：夕暮れの鐘なら、その日を記録する。 */
export function rang(g: Game, s: Settlement): void {
  if (duskBell(g)) s.duskBellDay = g.clock.day;
}

/** 夜明けに：昨日の夕暮れに鐘が鳴り、夜を越えたなら、鐘で越えた夜に数える（朝や昼に鳴らした鐘は数えない）。 */
export function bellNight(g: Game, s: Settlement): void {
  if (s.duskBellDay != null && s.duskBellDay >= g.clock.day - 1) {
    s.bellNights++;
    // 帯が一段増えた日を記録する（これまでの早送りで、その年までの帯だけ結ぶ）。
    if (RIBBON_AT.includes(s.bellNights)) (s.ribbonDays ??= []).push(g.clock.day);
  }
}

/** 近くの祭壇が鎮まった：数えて、灯の数が増えたなら（上限まで）増えた日を記録する。 */
export function cleansedNear(g: Game, s: Settlement | undefined): void {
  if (!s || s.fallen) return;
  tally(s, 'cleansed');
  if (tallyOf(s, 'cleansed') <= LAMP_MAX) (s.lampDays ??= []).push(g.clock.day);
}

/** 日 day より後に増えた数（day を渡さなければ 0）。これまでの早送りで、その年の姿に戻すために引く。 */
function laterThan(days: number[] | undefined, day: number | undefined): number {
  if (day == null || !days) return 0;
  let n = 0;
  for (const d of days) if (d > day) n++;
  return n;
}

/** 祈りの帯の段（0〜3）。day を渡すと、その日の段（これまでの早送り）。 */
export function ribbonLevel(s: Settlement, day?: number): number {
  return Math.max(0, RIBBON_AT.filter((n) => s.bellNights >= n).length - laterThan(s.ribbonDays, day));
}

/** 聖堂に掛ける灯の数（近くで鎮まった祭壇の数。上限あり）。day を渡すと、その日の数（これまでの早送り）。 */
export function lampCount(s: Settlement | undefined, day?: number): number {
  if (!s) return 0;
  return Math.max(0, Math.min(LAMP_MAX, tallyOf(s, 'cleansed')) - laterThan(s.lampDays, day));
}

/** 聖堂のモデルの姿：祈りの帯の段と灯の数を一つの番号にする（models.ts の chapel が読み解く）。day はこれまでの早送りで描く日。 */
export function chapelLook(s: Settlement | undefined, day?: number): number {
  if (!s) return 0;
  return lampCount(s, day) * 4 + ribbonLevel(s, day);
}

/** 灰の碑の段（刻まれた名の数で 0〜6。四段目からは石を継ぎ足して高くなる）。 */
export function steleLevel(n: number): number {
  return [1, 4, 9, 16, 25, 36].filter((k) => n >= k).length;
}

/** 破られた壁が直った：継ぎはぎを残す。 */
export function patched(g: Game, b: Building): void {
  if (b.type !== 'palisade' && b.type !== 'stonewall') return;
  b.patched = true;
  b.patchedDay ??= g.clock.day;
}
