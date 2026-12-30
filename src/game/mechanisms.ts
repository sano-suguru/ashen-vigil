// 探索場所ごとの仕掛け。動かした物の印から、扉・水・床の様子を決める（入り直しても同じ様子になる）。
import { ROADS } from './paths/roads';
import { withWorkshop } from './paths/workshops';
import { SAINTS } from './paths/saints';
import { ESCARPMENT } from './paths/escarpment';
import { FLOODPLAIN } from './paths/floodplain';
import { SIEGE } from './paths/siege';
import { BELOW } from './paths/vaults';
import { DEEPEST } from './paths/depths';
import { BETWEEN } from './paths/descent';
import { CAPITAL } from './paths/city';
import { HEIGHTS } from './paths/high';
import { MARSHES } from './paths/marsh';
import { FARMLAND } from './paths/field';
import { resume } from './paths/wayside';
import type { Game } from './game';
import type { Foe, Hit, Shot } from './types';
import type { Spot } from '../world/zone';
import { FREE, SHUT } from '../world/zone';
import type { Shape } from './combat';

export interface Mech {
  enter?(g: Game): void;
  tick?(g: Game, dt: number): void;
  /** 手が足りないなどで触っても動かない時は false。作動音も群れも出さない。 */
  use?(g: Game, s: Spot): void | false;
  /** 主人公の一撃で、当てた物や鳴った場所に反応する。 */
  blow?(g: Game, s: Shape, h: Hit, shot?: Shot): void;
  /** 地面に映る光などが、敵弾を主人公の手前で受け止める。 */
  intercept?(g: Game, s: Shot): boolean;
  boss?(g: Game, f: Foe): void;
  /** 蘇りを含めて最期の一撃だけ。亡骸を残さない鎧なども対象になる。 */
  dead?(g: Game, f: Foe): void;
  /** 番の付いた群れ（pack.guard）を倒した。 */
  won?(g: Game, guard: string): void;
  /** まだ触れても進まない物か（順のある仕掛け）。自動プレイが、手がかりを読んだ人のように順を守るのに使う。 */
  wait?(g: Game, id: string): boolean;
}
/** 主の間の扉を開ける。 */
export function openGate(g: Game, quiet = false): void {
  const z = g.zone, m = z.marks.get('bossgate');
  z.open('bossgate');
  for (let k = 0; k < z.nav.length; k++) if (z.nav[k] === SHUT) z.nav[k] = FREE;
  z.navStamp++;
  g.flags[`${z.id}/open`] = 1;
  if (!quiet) { g.fx({ k: 'gateopen', x: m?.x ?? g.hero.x, y: m?.y ?? g.hero.y }); g.note('奥の門が開いた。', 'place'); }
}
const MAIN: Record<string, Mech> = { ...SIEGE, ...FLOODPLAIN, ...ESCARPMENT, ...SAINTS };
const MECHS: Record<string, Mech> = Object.fromEntries(Object.entries(MAIN).map(([id, main]) => [id, withWorkshop(id, main)]));
const WALKS: Record<string, Mech> = Object.fromEntries(Object.entries({ ...ROADS, ...FARMLAND, ...MARSHES, ...HEIGHTS, ...CAPITAL, ...BELOW, ...BETWEEN, ...DEEPEST }).map(([id, m]) => [id, {
  ...m,
  enter(g: Game) { resume(g); m.enter?.(g); },
}]));
export const mechOf = (id: string): Mech | undefined => MECHS[id] ?? WALKS[id];
