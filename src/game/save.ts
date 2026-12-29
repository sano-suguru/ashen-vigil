// セーブの形。続きから始めると、区画の入口に立つ（戦いの途中の敵や飛ぶ物は残さない）。
import { emptyMats, Game, SAVE_VERSION } from './game';
import type { Structure } from './types';
import { Survey } from './survey';
import { addStruct } from './base';

const KEEP = ['time', 'day', 'hard', 'depth', 'flags', 'cleared', 'named', 'level', 'xp', 'points', 'gear', 'items', 'wish', 'tracks', 'skillBar', 'weaponArts', 'talents', 'rites', 'taints', 'bag', 'store', 'lost', 'lastFall', 'plan', 'recentHordes', 'lastDefense', 'itemSeq', 'tally', 'tick'] as const;
export interface SaveData { v: number; seed: number; origin: string; rng: number; zone: string; maps: Record<string, string>; found: string[]; structs: Pick<Structure, 'kind' | 'x' | 'y' | 'rot' | 'level' | 'hp' | 'max'>[]; s: Record<string, unknown> }

/** 大群と主の戦いの間は残さない（途中の状態は書けないので、直前の記録を保つ）。 */
export const canSave = (g: Game): boolean => !g.horde && !g.boss && g.hero.dead <= 0 && !g.over;
export function saveGame(g: Game): SaveData {
  // 地面の品は袋へ入れたときに初めて番号が付く。実行中のゲームを変えず、記録側でその分だけ進める。
  let itemSeq = g.itemSeq;
  const items = [...g.items, ...g.drops.flatMap(d => d.item ? [{ ...d.item, id: itemSeq++ }] : [])];
  return {
    v: SAVE_VERSION, seed: g.seed, origin: g.origin, rng: g.rng.state, zone: g.zone.id, maps: g.survey.snapshot(), found: [...g.found],
    structs: g.structs.map(({ kind, x, y, rot, level, hp, max }) => ({ kind, x, y, rot, level, hp, max })),
    // 地に落ちたままの装備は、拾った物として残す（主は二度と出ないので、消すと永久に失う）。
    s: JSON.parse(JSON.stringify({ ...Object.fromEntries(KEEP.map((k) => [k, g[k]])), items, itemSeq })) as Record<string, unknown>,
  };
}
/** 読めない・版の違うデータなら null。 */
export function loadGame(d: SaveData | null | undefined): Game | null {
  if (!d || d.v !== SAVE_VERSION) return null;
  const g = new Game({ seed: d.seed, origin: d.origin as Game['origin'] });
  Object.assign(g, JSON.parse(JSON.stringify(d.s)));
  g.survey = new Survey(d.maps);
  g.found = new Set(d.found);
  // 本拠地を先に作り、置いた物を戻してから、いた区画へ入る。
  const bag = g.bag; g.bag = emptyMats(); // 本拠地に入ると荷が下りるので、先に外しておく
  g.refresh(); g.enter('home'); g.bag = bag;
  g.structs = [];
  for (const b of d.structs) { const q = addStruct(g, b.kind, b.x, b.y, b.rot, b.level, 1); q.max = b.max; q.hp = b.hp; if (b.hp <= 0) g.unpaint(q); }
  g.refresh();
  if (d.zone !== 'home') g.enter(d.zone);
  g.hero.hp = g.stats.hp; g.hero.spirit = g.stats.spirit; g.hero.flasks = g.stats.flask;
  g.rng.state = d.rng; g.takeFx(); g.notes.length = 0; g.asks.length = 0;
  return g;
}
