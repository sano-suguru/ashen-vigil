// セーブの形。続きから始めると、区画の入口に立つ（戦いの途中の敵や飛ぶ物は残さない）。
import { emptyMats, Game, SAVE_VERSION } from './game';
import type { Item, Structure } from './types';
import { Survey } from './survey';
import { addStruct } from './base';
import { BASES, relicPool } from './gear';
import { possibleRelic } from './relic-search';
import { VIRTUES } from './properties';
import { UNIQUES } from './uniques';
import { TAINTS } from './taints';
import { restoreOutfits } from './outfits';
import { validDefeat } from './duel';
import { BOSSES } from './deep-bosses';
import { FOES } from './foes';
import { SKILLS } from './skills';
import { emptyStats } from './hero';

// 名称を配列の添字に置き換えると、品を一つ追加しただけで古い武具が別物になる。
// 繰り返し書く項目名だけを省き、固有品や細工の識別子はそのまま残す。
type Marks = Omit<Item, 'id' | 'kind' | 'base' | 'rank' | 'level' | 'make' | 'affixes' | 'virtues'>;
type Row = [id: number, base: string, rank: number, level: number, make: number | null,
  gifts: string[], stats: Item['affixes'], marks?: Marks];

function row(it: Item, id = it.id): Row {
  const { base, rank, level, make, unique, reworked, forged, tempered, seen, lock, taint } = it;
  // 保存の直後に打ち直しても、袋に残した一品も地面の一品も変わらないようにする。
  const stats: Item['affixes'] = it.affixes.map(([k, v]) => [k, v]);
  const out: Row = [id, base, rank, level, make ?? null, it.virtues.slice(), stats];
  if (unique || reworked !== undefined || forged !== undefined || tempered !== undefined || seen !== undefined || lock !== undefined || taint) {
    out.push({ unique, reworked, forged, tempered, seen, lock, taint });
  }
  return out;
}

const stats = emptyStats();
function restore(rows: Row[]): Item[] | null {
  if (!Array.isArray(rows)) return null;
  const items: Item[] = [];
  const used = new Set<number>();
  for (const a of rows) {
    if (!Array.isArray(a) || a.length < 7 || a.length > 8) return null;
    const [id, base, rank, level, make, gifts, affixes, marks] = a;
    if (!Number.isSafeInteger(id) || id < 1 || used.has(id) || typeof base !== 'string' || !Object.hasOwn(BASES, base) || !Number.isInteger(rank) || rank < 0 || rank > 3 ||
        !Number.isInteger(level) || level < 1 || (make !== null && (!Number.isInteger(make) || !BASES[base].names[make])) ||
        !Array.isArray(gifts) || gifts.some(k => typeof k !== 'string' || !Object.hasOwn(VIRTUES, k)) || !Array.isArray(affixes) ||
        affixes.some(pair => !Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' ||
          !Object.hasOwn(stats, pair[0]) || !Number.isFinite(pair[1]))) return null;
    used.add(id);
    const it: Item = { id, kind: BASES[base].kind, base, rank, level,
      affixes: affixes.map(([k, n]) => [k, n]), virtues: gifts.slice() };
    if (make !== null) it.make = make;
    if (marks !== undefined) {
      if (!marks || typeof marks !== 'object' || Array.isArray(marks) ||
          marks.reworked !== undefined && (!Number.isInteger(marks.reworked) || !it.affixes[marks.reworked]) ||
          marks.forged !== undefined && (!Number.isInteger(marks.forged) || marks.forged < 0) ||
          [marks.seen, marks.tempered, marks.lock].some(k => k !== undefined && typeof k !== 'boolean')) return null;
      if (marks.unique !== undefined) {
        if (typeof marks.unique !== 'string' || !Object.hasOwn(UNIQUES, marks.unique) || UNIQUES[marks.unique].base !== base) return null;
        it.unique = marks.unique;
      }
      if (marks.taint !== undefined) {
        if (typeof marks.taint !== 'string' || !Object.hasOwn(TAINTS, marks.taint)) return null;
        it.taint = marks.taint;
      }
      if (marks.reworked !== undefined) it.reworked = marks.reworked;
      if (marks.tempered !== undefined) it.tempered = marks.tempered;
      if (marks.forged !== undefined) it.forged = marks.forged;
      if (marks.seen !== undefined) it.seen = marks.seen;
      if (marks.lock !== undefined) it.lock = marks.lock;
    }
    items.push(it);
  }
  return items;
}

const KEEP = ['time', 'day', 'hard', 'depth', 'flags', 'cleared', 'named', 'level', 'xp', 'points', 'gear', 'wish', 'relicGifts', 'tracks', 'skillBar', 'weaponArts', 'outfits', 'talents', 'rites', 'taints', 'bag', 'store', 'lost', 'lastFall', 'plan', 'recentHordes', 'lastDefense', 'itemSeq', 'tally', 'tick'] as const;
export interface SaveData { v: number; seed: number; origin: string; rng: number; zone: string; maps: Record<string, string>; found: string[]; structs: Pick<Structure, 'kind' | 'x' | 'y' | 'rot' | 'level' | 'hp' | 'max'>[]; items: Row[]; s: Record<string, unknown> }

/** 大群と主の戦いの間は残さない（途中の状態は書けないので、直前の記録を保つ）。 */
export const canSave = (g: Game): boolean => !g.horde && !g.boss && g.hero.dead <= 0 && !g.over;
export function saveGame(g: Game): SaveData {
  // 地面の品は袋へ入れたときに初めて番号が付く。実行中のゲームを変えず、記録側でその分だけ進める。
  let itemSeq = g.itemSeq;
  const items = g.items.map(it => row(it));
  for (const d of g.drops) if (d.item) items.push(row(d.item, itemSeq++));
  return {
    v: SAVE_VERSION, seed: g.seed, origin: g.origin, rng: g.rng.state, zone: g.zone.id, maps: g.survey.snapshot(), found: [...g.found],
    structs: g.structs.map(({ kind, x, y, rot, level, hp, max }) => ({ kind, x, y, rot, level, hp, max })),
    // 地に落ちたままの装備は、拾った物として残す（主は二度と出ないので、消すと永久に失う）。
    items,
    s: JSON.parse(JSON.stringify({ ...Object.fromEntries(KEEP.map((k) => [k, g[k]])), itemSeq })) as Record<string, unknown>,
  };
}
/** 読めない・版の違うデータなら null。 */
export function loadGame(d: SaveData | null | undefined): Game | null {
  if (!d || d.v !== SAVE_VERSION) return null;
  const items = restore(d.items);
  if (!items) return null;
  const g = new Game({ seed: d.seed, origin: d.origin as Game['origin'] });
  const state = JSON.parse(JSON.stringify(d.s));
  Object.assign(g, Object.fromEntries(KEEP.filter(k => Object.hasOwn(state, k)).map(k => [k, state[k]])));
  g.items = items;
  const duel = g.lastFall?.duel;
  if (duel !== undefined && (!duel || typeof duel.lord !== 'string' || !Object.hasOwn(BOSSES, duel.lord)
    || !validDefeat(duel, SKILLS, FOES[duel.lord].moves))) return null;
  if (!restoreOutfits(g)) return null;
  g.survey = new Survey(d.maps);
  g.found = new Set(d.found);
  if (!g.relicGifts || typeof g.relicGifts !== 'object' || Array.isArray(g.relicGifts)) return null;
  for (const [id, gifts] of Object.entries(g.relicGifts)) {
    if (!Object.hasOwn(UNIQUES, id) || !g.found.has(id) || !Array.isArray(gifts)) return null;
    const pool = relicPool(id);
    if (gifts.length > pool.length || new Set(gifts).size !== gifts.length ||
        gifts.some(k => !pool.some(q => q.id === k))) return null;
  }
  if (g.wish?.unique !== undefined && !possibleRelic(g, g.wish)) return null;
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
