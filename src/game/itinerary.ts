// 目印を付けた一品から、実際に歩いた道だけを辿る。次の抽選はここでは読まない。
import type { Game } from './game';
import { WORLD, stairKeeper } from './places';
import { GIFTS, REGIONAL, TROPHY, giftsOf, spoils } from './rewards';
import { knownRoad } from './return-trip';
import { posts } from './spots';
import { openHunts } from './hunting';
import { possibleRelic, relicSource } from './relic-search';
import { ordersFor } from './orders';
import type { Wish } from './leads';

export interface Stop {
  zone: string;
  kind: 'lord' | 'giant' | 'foe' | 'land' | 'hunt' | 'relic' | 'chance' | 'order';
  key: string;
  find: string[];
  local?: string;
  unique?: string;
  depth?: number;
}

export function stopsFor(g: Game, w: Wish): Stop[] {
  const stops: Stop[] = [];
  if (w.unique) {
    if (!possibleRelic(g, w)) return stops;
    const { place, boss, lands } = relicSource(g, w.unique);
    if (place && (!boss || !g.flags['slain:' + boss]))
      stops.push({ zone: place, kind: boss ? 'lord' : 'relic', key: boss ?? w.unique, find: [w.id], unique: w.unique });
    for (const zone of lands(w.id)) if (g.flags['seen:' + zone])
      stops.push({ zone, kind: 'chance', key: w.unique, find: [w.id], unique: w.unique });
    return stops;
  }
  const wanted = w.pair ? [w.id, w.pair] : [w.id];
  function add(zone: string, kind: Stop['kind'], key: string, gifts: readonly string[]) {
    if (!Object.hasOwn(WORLD, zone) || !g.flags['seen:' + zone]) return;
    const find = wanted.filter(id => gifts.includes(id));
    if (!find.length) return;
    // 一つは相手の候補、もう一つはその土地で出やすい。両方の確約ではない。
    const local = w.pair && kind !== 'land'
      ? wanted.find(id => giftsOf(zone).includes(id) && find.some(q => q !== id)) : undefined;
    stops.push({ zone, kind, key, find, local });
  }
  for (const [id, zone] of Object.entries(g.tracks)) {
    if (GIFTS[id]) {
      if (!g.flags['slain:' + id]) add(zone, 'lord', id, GIFTS[id]);
    } else if (TROPHY[id]) add(zone, 'giant', id, TROPHY[id]);
    else if (spoils[id]) add(zone, 'foe', id, spoils[id]);
  }
  for (const h of openHunts(g)) add(h.land, 'hunt', h.id, h.find);
  for (const [zone, gifts] of Object.entries(REGIONAL)) if (zone !== 'home') add(zone, 'land', zone, gifts);
  for (const q of ordersFor(g, w))
    stops.push({ zone: q.zone, kind: 'order', key: q.boss, find: q.pair, depth: g.depth });
  const priority = (s: Stop) => s.kind === 'order' ? 12 : (s.local ? 6 : 0) + (s.find.length === 2 ? 3 : 0)
    + (s.kind === 'lord' || s.kind === 'hunt' ? 2 : s.kind === 'giant' ? 1 : 0);
  return stops.sort((a,b) => priority(b) - priority(a));
}

export function blockedStair(g: Game, path: string[]) {
  for (let i = 1; i < path.length; i++) {
    const zone = path[i - 1];
    const key = stairKeeper(zone, path[i]);
    if (key && !g.flags['slain:' + key]) return { zone, keeper: g.tracks[key] === zone ? key : undefined };
  }
}

export interface Itinerary {
  walk: string[];
  via: string[];
}

/** 近さは区画をいくつ越えるかで比べる。前哨が落ちたら歩ける道に戻す。
 * 数が同じなら門を使い直さない。帰還や入口を利用できるかは今いる場所で確かめる。 */
export function itinerary(g: Game, zone: string): Itinerary {
  if (!g.flags['seen:' + zone]) return { walk: [], via: [] };
  const walk = knownRoad(g, zone, [g.zone.id]);
  if (walk.length === 1) return { walk, via: [] };
  const via = knownRoad(g, zone, ['home', ...posts(g).filter(id => id !== g.zone.id)]);
  return { walk, via: walk.length && walk.length <= via.length ? [] : via };
}
