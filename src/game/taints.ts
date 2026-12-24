// 強敵の亡骸に残った穢れ。弔えば眠り、装備に宿せば力と代わりの重さを負う（設計書「倒した強敵の扱い」）。
import type { StatKey } from './types';

export interface Taint { id: string; name: string; gain: string; loss: string; stats: readonly (readonly [StatKey, number])[]; flags?: Record<string, number> }
const LIST: Taint[] = [
  { id: 'hunger', name: '飢え', gain: '与えた傷の 2% が体力に戻る', loss: '体力が自然に戻らず、少しずつ減る', stats: [['leech', 2], ['regen', -3]] },
  { id: 'rage', name: '怒り', gain: '与える傷 +22%', loss: '受ける傷 +15%', stats: [['dmg', 22], ['taken', 15]] },
  { id: 'cold', name: '冷え', gain: '技の間 -18%、気力の戻り +25%', loss: '体力 -12%', stats: [['cdr', 18], ['spiritRegen', 25], ['hpPct', -12]] },
  { id: 'weight', name: '重さ', gain: '守り +60%、のけぞらない', loss: '足の速さ -12%', stats: [['poise', 100], ['move', -12]], flags: { heavyarmor: 1 } },
  { id: 'grudge', name: '恨み', gain: '急所の傷 +60%', loss: '薬の数 -1', stats: [['critDmg', 60], ['flask', -1]] },
  { id: 'fever', name: '熱', gain: '振る速さ +16%', loss: '癒しの強さ -35%', stats: [['speed', 16], ['heal', -35]] },
  { id: 'voices', name: '声', gain: '仲間と罠の強さ +45%', loss: '自分の一打の傷 -15%', stats: [['ally', 45]], flags: { voices: 1 } },
  { id: 'root', name: '根', gain: '技の範囲 +25%', loss: '回避の間が少し延びる', stats: [['area', 25]], flags: { slowdodge: 1 } },
];
export const TAINTS: Record<string, Taint> = Object.fromEntries(LIST.map((t) => [t.id, t]));
export const TAINT_IDS: readonly string[] = LIST.map((t) => t.id);
