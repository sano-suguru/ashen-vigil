// 世界のつながり：区画の名前・強さ・作り方と、土地の順番。
import { zoneSeed } from '../world/gen/orientation';
import type { Zone } from '../world/zone';
import { buildSite, type SiteDef } from '../world/gen/site';
import { buildHome, GATE_ROADS } from '../world/gen/home';
import { FIELD_SITES } from '../world/gen/sites/field';
import { MARSH_SITES } from '../world/gen/sites/marsh';
import { HIGH_SITES } from '../world/gen/sites/high';
import { BYWAY_SITES } from '../world/gen/sites/byway';
import { DEEP_SITES } from '../world/gen/sites/deep';
import { withWing } from '../world/gen/sites/wing';
import { CITY_SITES } from '../world/gen/sites/city';

export interface Land { id: string; name: string; /** 土地の主と、その主のいる場所。 */ lord: string | null; at: string; sites: readonly string[]; /** この土地にいる間の大群の強さの上限。 */ horde: number }
export const LANDS: readonly Land[] = [
  { id: 'field', name: '農地と古戦場', lord: 'rider', at: 'bridge', sites: ['gallows', 'fort', 'swords', 'bridge'], horde: 10 },
  { id: 'marsh', name: '沼と森', lord: 'lampkeeper', at: 'chapel', sites: ['abbey', 'inn', 'tree', 'chapel'], horde: 18 },
  { id: 'high', name: '高地と灰の荒野', lord: 'manor', at: 'manor', sites: ['quarry', 'valley', 'tower', 'manor'], horde: 26 },
  { id: 'city', name: '聖都', lord: 'firstkeeper', at: 'cathedral', sites: ['crypt', 'cathedral'], horde: 40 },
];
export interface Place { name: string; land: string; level: number; cap: number; roads: readonly string[]; build(seed: number): Zone }
/** 寄り道をした人ほど奥の主が軽くなる、を防ぐ。場所の強さは、主人公に合わせて上限まで上がる。 */
const CAP = 4;
const keepUp = (d: SiteDef): SiteDef => ({ ...d, cap: d.cap ?? d.level + CAP });
/** 段階 l の者が入った時の、場所の強さ。 */
export const levelFor = (p: { level: number; cap: number }, l: number, depth = 0): number => Math.max(p.level, depth ? l : Math.min(p.cap, l));
const site = (d: SiteDef): [string, Place] => [d.id, { name: d.name, land: d.land, level: d.level, cap: d.cap ?? d.level, roads: (d.exits ?? []).map(e => e.to), build: (seed) => buildSite(d, seed) }];
const sites = [...FIELD_SITES, ...MARSH_SITES, ...HIGH_SITES, ...CITY_SITES, ...BYWAY_SITES, ...DEEP_SITES];
// 一度歩いた階段が再び閉じる。地図の案内だけのために別の区画を生成しない。
export function stairKeeper(from: string, to: string): string | undefined {
  const need = sites.find(s => s.id === from)?.exits?.find(e => e.to === to)?.need;
  return need?.startsWith('slain:') ? need.slice(6) : undefined;
}
const notes = new Map(sites.flatMap(s => (s.notes ?? []).map(n => [n, s.id] as const)));
/** 土地と主の所では手記の先頭が区画名。寄り道と下層は、部屋を組み立てて探さずに配置の定義から引く。 */
export function noteSite(key: string): string { return notes.get(key) ?? key.split('-')[0]; }

export const WORLD: Record<string, Place> = {
  home: { name: '聖堂', land: 'home', level: 1, cap: 1, roads: GATE_ROADS, build: buildHome },
  ...Object.fromEntries(sites.map(withWing).map(keepUp).map(site)),
};
/** 区画を作る。同じ種と名前なら同じ区画になる。 */
export function buildZone(id: string, seed: number): Zone {
  const p = WORLD[id];
  if (!p) throw new Error(`区画 ${id} はない`);
  return p.build(zoneSeed(seed, id));
}
