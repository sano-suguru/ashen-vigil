// 技に結びつく固有品。発動に要る技が同じなら、一つの欄でまとめて使える。
import type { Game } from './game';
import { SLOTS } from './gear';
import { knows, learnAt, setSkill, skillSlots } from './learn';
import { SKILLS } from './skills';
import type { Family, Item } from './types';
import { UNIQUES } from './uniques';
import { WEAPONS } from './weapons';

export type ArtStep =
  | { kind: 'learn'; level: number }
  | { kind: 'weapon'; family: Family }
  | { kind: 'choose' }
  | { kind: 'ready'; slot: number };

export function artStep(g: Game, id: string, hand = g.family(), bar = g.skillBar): ArtStep {
  if (!knows(g, id)) return { kind: 'learn', level: learnAt(id) };
  const fam = SKILLS[id].fam;
  if (fam in WEAPONS && fam !== hand) return { kind: 'weapon', family: fam as Family };
  const slot = bar.findIndex(q => q?.id === id);
  return slot < 0 || slot >= skillSlots(g.level) ? { kind: 'choose' } : { kind: 'ready', slot };
}

export interface WornArt { id: string; items: Item[]; step: ArtStep }
export function wornArts(g: Game): WornArt[] {
  const arts = new Map<string, WornArt>();
  for (const { slot } of SLOTS) {
    const it = g.gear[slot];
    if (!it?.unique) continue;
    const id = UNIQUES[it.unique].skill;
    if (!id) continue;
    const art = arts.get(id);
    if (!art) arts.set(id, { id, items: [it], step: artStep(g, id) });
    else if (!art.items.some(q => q.unique === it.unique)) art.items.push(it);
  }
  return [...arts.values()];
}

/** 装備の入れ替わりや連打があっても、確認した欄の一手だけを替える。 */
export function fitWornArt(g: Game, id: string, slot: number, replaces: string | null): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot >= skillSlots(g.level)) return false;
  if (replaces !== (g.skillBar[slot]?.id ?? null)) return false;
  if (!wornArts(g).some(a => a.id === id && a.step.kind === 'choose')) return false;
  setSkill(g, slot, id);
  return g.skillBar[slot]?.id === id;
}
