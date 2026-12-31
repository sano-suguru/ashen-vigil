// 主の名が画面に出てから倒れるまで。入力の履歴や命中一発ごとの記録は持たない。
import type { Game } from './game';
import { WOUND_NAMES, type Wound } from './types';

type Counts = Record<string, number>;
type Wounds = Partial<Record<Wound, number>>;

interface Measures {
  swings: number;
  dodges: number;
  blocks: number;
  drinks: number;
  ward: number;
  lingering: number;
  ailments: number;
  wounds: Wounds;
  strikes: Wounds;
  resisted: Wounds;
  skills: Counts;
  short: Counts;
  moves: string[];
}
export interface Duel extends Measures { start: number }
export interface Defeat extends Measures {
  lord: string;
  seconds: number;
  remaining: number;
  flasks: number;
  bar: string[];
}

export function beginDuel(g: Game): Duel {
  return {
    start: g.tally.time, swings: 0, dodges: 0, blocks: 0, drinks: 0, ward: 0, lingering: 0, ailments: 0,
    wounds: {}, strikes: {}, resisted: {}, skills: {}, short: {}, moves: [],
  };
}

/** 復帰時に薬も主の傷も戻ってしまう。巻き戻る前に値だけを受け取る。 */
export function defeat(g: Game): Defeat | undefined {
  const f = g.boss, d = g.duel;
  g.duel = undefined;
  if (!d || !f?.boss || f.horde || g.horde || f.hp <= 0 || f.state === 'sleep' || f.state === 'dead') return;
  const { start, ...counts } = d;
  return {
    ...counts, lord: f.boss, seconds: Math.max(0, Math.round(g.tally.time - start)),
    remaining: Math.min(100, Math.ceil(100 * f.hp / f.max)), flasks: g.hero.flasks,
    bar: g.skillBar.flatMap(s => s ? [s.id] : []),
  };
}

export function count(table: Counts, id: string, n = 1): void {
  table[id] = (table[id] ?? 0) + n;
}

/** 書きかけの記録で存在しない技や主を地図から引かない。 */
export function validDefeat(d: Defeat, skills: object, moves: readonly { id: string }[]): boolean {
  const keys = (rows: Counts, lookup: object, whole = false): boolean =>
    !!rows && typeof rows === 'object' && !Array.isArray(rows) && Object.entries(rows).every(([k, v]) =>
      Object.hasOwn(lookup, k) && Number.isFinite(v) && v >= 0 && (!whole || Number.isSafeInteger(v)));
  const list = (ids: string[], ok: (id: string) => boolean): boolean => Array.isArray(ids)
    && new Set(ids).size === ids.length && ids.every(id => typeof id === 'string' && ok(id));
  return [d.swings, d.dodges, d.blocks, d.drinks, d.flasks, d.seconds, d.remaining].every(n => Number.isSafeInteger(n) && n >= 0)
    && d.remaining >= 1 && d.remaining <= 100
    && [d.ward, d.lingering, d.ailments].every(n => Number.isFinite(n) && n >= 0)
    && keys(d.wounds, WOUND_NAMES) && keys(d.strikes, WOUND_NAMES) && keys(d.resisted, WOUND_NAMES)
    && keys(d.skills, skills, true) && keys(d.short, skills, true)
    && list(d.bar, id => Object.hasOwn(skills, id)) && d.bar.length <= 6
    && list(d.moves, id => moves.some(m => m.id === id));
}
