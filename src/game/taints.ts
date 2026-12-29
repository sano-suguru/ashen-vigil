// 強敵の亡骸に残った穢れ。弔えば眠り、装備に宿せば力と代わりの重さを負う（設計書「弔いと穢れ」）。
import type { StatKey } from './types';

export interface Taint { id: string; name: string; gain: string; loss: string; stats: readonly (readonly [StatKey, number])[]; flags?: Record<string, number> }
const LIST: Taint[] = [
  { id: 'hunger', name: '飢え', gain: 'ダメージの 2% を体力として吸収', loss: '体力が自然に回復せず、少しずつ減る', stats: [['leech', 2], ['regen', -3]] },
  { id: 'rage', name: '怒り', gain: '与えるダメージ +22%', loss: '受けるダメージ +15%', stats: [['dmg', 22], ['taken', 15]] },
  { id: 'cold', name: '冷え', gain: 'クールダウン -18%、気力の回復 +25%', loss: '体力 -12%', stats: [['cdr', 18], ['spiritRegen', 25], ['hpPct', -12]] },
  { id: 'weight', name: '重さ', gain: '防御力 +60%、のけぞらない', loss: '移動速度 -12%', stats: [['poise', 100], ['move', -12]], flags: { heavyarmor: 1 } },
  { id: 'grudge', name: '恨み', gain: 'クリティカルダメージ +60%', loss: '薬の数 -1', stats: [['critDmg', 60], ['flask', -1]] },
  { id: 'fever', name: '熱', gain: '攻撃速度 +16%', loss: '回復量 -35%', stats: [['speed', 16], ['heal', -35]] },
  { id: 'voices', name: '声', gain: '仲間・罠・設置技の強さ +45%', loss: '自分の攻撃のダメージ -15%', stats: [['ally', 45]], flags: { voices: 1 } },
  { id: 'root', name: '根', gain: '技の範囲 +25%', loss: '続けて回避するまでの時間が少し延びる', stats: [['area', 25]], flags: { slowdodge: 1 } },
];
export const TAINTS: Record<string, Taint> = Object.fromEntries(LIST.map((t) => [t.id, t]));
export const TAINT_IDS: readonly string[] = LIST.map((t) => t.id);
