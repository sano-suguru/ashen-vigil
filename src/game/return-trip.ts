// 戻った門で確かめられるのは、最後に受けた傷と実際に歩いた土地だけ。
import type { Defeat } from './duel';
import type { Game } from './game';
import type { Foe, Wound } from './types';
import { WORLD } from './places';

export interface Fall {
  zone: string;
  cause?: Pick<Foe, 'kind' | 'traits' | 'name'>;
  type?: Wound;
  duel?: Defeat;
  raid: boolean;
  dropped: boolean;
  replaced: boolean;
}

/** 旅の途中で倒れ、聖堂へ戻った時の比較用。鎧の割れなどの一時的な状態は引き継がない。 */
export function lastOpponent(g: Game) {
  const last = g.lastFall;
  if (!last || last.raid || last.zone === 'home' || g.zone.id !== 'home' || g.horde) return;
  return last.cause;
}

/** 未踏の土地を通る近道は教えない。道のつながりを辿るだけで、
 * 水位、見張りや塞がった道は実際の入口で改めて確かめる。 */
export function wayBack(g: Game, starts: readonly string[] = [g.zone.id]): string[] {
  const dest = g.lost?.zone;
  return dest ? knownRoad(g, dest, starts) : [];
}

export function knownRoad(g: Game, dest: string, starts: readonly string[]): string[] {
  const q: string[][] = [], visited = new Set<string>();
  const add = (id: string, path: string[]) => {
    if (!WORLD[id] || visited.has(id) || !(id === g.zone.id || id === 'home' || id === dest || g.flags['seen:' + id])) return;
    visited.add(id); q.push([...path, id]);
  };
  for (const id of starts) add(id, []);
  for (let i = 0; i < q.length; i++) {
    const path = q[i], at = path[path.length - 1];
    if (at === dest) return path;
    for (const next of WORLD[at].roads) add(next, path);
  }
  return [];
}
