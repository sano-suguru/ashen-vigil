// 中心の建物に積もる物（設計書 §32）：その集落で本当に起きたことだけを、見える形で残す。
// 守って倒れた騎士の剣（聖堂の前に立つ）・鐘で越えた夜の祈りの帯（鐘楼に結ぶ）・鎮まった祭壇の数だけの灯（聖堂に掛ける）・
// 破られて建て直した壁の継ぎはぎ。墓地の広がりと灰の碑の高さは、弔いの仕組み（funeral.ts）がそのまま見せる。
import type { Game } from './game';
import type { Building, Resident, Settlement } from './types';
import { chapelOf, inRing } from './settlement';
import { isKnight } from './oath';
import { tallyOf } from './tally';
import { dist } from '../core/math';
import { dayLen } from './time';

/** 聖堂の前に立てる剣の数の上限（古い物から並べ、上限を超えた分は手帳の記録だけに残す）。 */
export const SWORD_MAX = 3;
/** 灯の数の上限。 */
export const LAMP_MAX = 4;
/** 祈りの帯の段（鐘で越えた夜の数で、1・3・6 夜から一段ずつ増える）。 */
const RIBBON_AT = [1, 3, 6];

/**
 * 守って倒れた人を覚える：夜に、自分の集落の柵のそば（輪から 150 以内）で倒れた騎士と見張り。
 * 騎士は聖堂の前に剣が立つ。見張りは剣を立てないが、砦の頂に名を冠する人になる（§32）。
 * at を渡せば（数字で決まる夜襲。夜明けに決まるので、もう夜ではない）、時刻と場所は見ずに、その場所で倒れたとする。
 */
export function defenderFell(g: Game, r: Resident, at?: string): void {
  const knight = isKnight(r);
  if (!knight && r.job !== 'watchman') return;
  const s = g.settlement(r.sid);
  if (!s || s.fallen || s.swords.some((w) => w.rid === r.id) || s.watchFell?.some((w) => w.rid === r.id)) return;
  let where = at;
  if (!where) {
    if (!g.night || !inRing(s, r.x, r.y, 150)) return;
    const atGate = s.gates.some((gt) => dist(gt.x, gt.y, r.x, r.y) < 70);
    where = atGate ? '門' : inRing(s, r.x, r.y) ? '柵の内' : '柵の外';
  }
  if (knight) s.swords.push({ rid: r.id, name: r.name, day: g.clock.day, where });
  else (s.watchFell ??= []).push({ rid: r.id, name: r.name, day: g.clock.day });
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

/** 夕暮れの鐘か（日暮れの少し前から夜まで。鐘つきが鳴らす頃。jobs.ts の ringBells と同じ）。 */
export function duskBell(g: Game): boolean {
  return g.night || g.clock.t >= dayLen(g.clock.day) - 75;
}

/** 鐘が鳴った：夕暮れの鐘なら、その日を覚える。 */
export function rang(g: Game, s: Settlement): void {
  if (duskBell(g)) s.duskBellDay = g.clock.day;
}

/** 夜明けに：昨日の夕暮れに鐘が鳴り、夜を越えたなら、鐘で越えた夜に数える（朝や昼に鳴らした鐘は数えない）。 */
export function bellNight(g: Game, s: Settlement): void {
  if (s.duskBellDay != null && s.duskBellDay >= g.clock.day - 1) s.bellNights++;
}

/** 祈りの帯の段（0〜3）。 */
export function ribbonLevel(s: Settlement): number {
  return RIBBON_AT.filter((n) => s.bellNights >= n).length;
}

/** 聖堂に掛ける灯の数（近くで鎮まった祭壇の数。上限あり）。 */
export function lampCount(s: Settlement | undefined): number {
  if (!s) return 0;
  return Math.min(LAMP_MAX, tallyOf(s, 'cleansed'));
}

/** 聖堂の絵の姿：祈りの帯の段と灯の数を一つの番号にする（models.ts の chapel が読み解く）。 */
export function chapelLook(s: Settlement | undefined): number {
  if (!s) return 0;
  return lampCount(s) * 4 + ribbonLevel(s);
}

/** 灰の碑の段（刻まれた名の数で 0〜6。四段目からは石を継ぎ足して高くなる）。 */
export function steleLevel(n: number): number {
  return [1, 4, 9, 16, 25, 36].filter((k) => n >= k).length;
}

/** 破られた壁が直った：継ぎはぎを残す。 */
export function patched(b: Building): void {
  if (b.type === 'palisade' || b.type === 'stonewall') b.patched = true;
}
