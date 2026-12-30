import type { Game } from './game';
import { relicPool } from './gear';
import { traceOf, traced } from './heirlooms';
import type { Wish } from './leads';
import { levelFor, WORLD } from './places';
import { GIFTS, REGIONAL, giftsOf } from './rewards';
import { UNIQUES } from './uniques';

/** 知った型に実際に付く一つを選ぶ。主の戦利品の「逸品」の枠からは引かない。 */
export function possibleRelic(g: Game, w: Wish): boolean {
  return typeof w.unique === 'string' && !w.pair && !w.slot && !w.family && Object.hasOwn(UNIQUES, w.unique) && traced(g, w.unique) &&
    relicPool(w.unique).some(q => q.id === w.id);
}

/** 主が落とす品と、書き置きのそばで出やすい品の入手先は重ならない。
 * 土地の入口の段階が足りない時は、より奥で見つける可能性を残すが入口に案内しない。 */
export function relicSource(g: Game, unique: string) {
  const u = UNIQUES[unique], boss = u.boss;
  const site = boss ? g.tracks[boss] : traceOf[unique].place;
  const place = site && WORLD[site] && g.flags['seen:' + site] ? site : undefined;
  const favored = (id: string) => !!(boss && GIFTS[boss].includes(id) || place && giftsOf(place).includes(id));
  const lands = (id: string) => boss ? [] : Object.keys(REGIONAL).filter(z => z !== 'home' && z !== place &&
    REGIONAL[z].includes(id) && levelFor(WORLD[z], g.level, g.depth) + 1 >= u.from);
  return { boss, place, favored, lands };
}
