import { G_RUIN, type World } from '../world/world';
import { hash2, valueNoise } from '../core/rng';

type Site = World['sites'][number];

/** 熾火の粒が残る、煤の濃さ（地面の絵の熾火の粒と、夜に灯る熾火で同じ所にする。ground.ts）。 */
export const EMBER_SOOT = 0.55;

/** 焼けた町の煤は、荒れた土の揺れた縁（場所の半径の外まで）まで描く。 */
export const BURNT_OUT = 1.2;

const cache = new WeakMap<World, { n: number; sites: Site[] }>();

/** 火で落ちた廃村（大火の穢れの元を持つ場所）。場所が増えた時だけ数え直す。 */
export function burntTowns(world: World): Site[] {
  let c = cache.get(world);
  if (!c || c.n !== world.sites.length) cache.set(world, (c = { n: world.sites.length, sites: world.sites.filter((s) => s.source?.cause === 'fire') }));
  return c.sites;
}

/** (x, y) が火で落ちた廃村の煤の届く内なら、その場所。 */
export function burntAt(world: World, x: number, y: number): Site | null {
  for (const s of burntTowns(world)) {
    const R = s.r * BURNT_OUT;
    if (Math.abs(x - s.x) < R && Math.abs(y - s.y) < R && (x - s.x) ** 2 + (y - s.y) ** 2 < R * R) return s;
  }
  return null;
}

/**
 * 物が火で落ちた廃村 s の焼けた物か：煤の届く内の物と、その町の目印（穢れの元）。渡し場は町の円の外の川べりにも建つので、
 * 煤の届く広さだけで見ると、町じゅうが焼けた中で渡し場だけが焦げず燻りもしなかった。
 */
export function burntOf(s: Site, p: { kind: string; x: number; y: number }): boolean {
  if (p.kind === 'townmark' && p.x === s.altarX && p.y === s.altarY) return true;
  return Math.hypot(p.x - s.x, p.y - s.y) < s.r * BURNT_OUT;
}

/** 夜に灯る熾火の一つ（地面の煤の中・燻る灰の山・焼け落ちた梁）。 */
export type Ember = { x: number; y: number; z: number; site: number; ph: number };

const embers = new WeakMap<World, { n: number; list: Ember[] }>();
/** 地面の熾火を拾う格子の目。 */
const EMBER_STEP = 6;
/** 家の跡と目印のまわりで、地面の熾火を灯さない広さ（家の跡の大きさほど）。 */
const EMBER_WALL = 34;

/**
 * 火で落ちた廃村の、夜に灯る熾火。地面の熾火は、地面の絵の熾火の粒と同じ煤の濃い所（同じノイズ）からまばらに拾う
 * （全部を灯すと、町がいま燃えているように見える）。灰の山と焼け落ちた梁は、その上に数粒。場所が増えた時だけ数え直す。
 */
export function emberPoints(world: World): Ember[] {
  let c = embers.get(world);
  if (c && c.n === world.sites.length) return c.list;
  const list: Ember[] = [];
  const seed = world.seed;
  for (const s of burntTowns(world)) {
    const R = s.r * BURNT_OUT;
    // 熾火は闇の上に重ねる光で奥行きを持たないので、家の跡と目印の陰や内の熾火は、壁の上に透けて見える。そこには灯さない。
    const walls = world.props.filter((p) => (p.kind === 'ruin' || p.kind === 'townmark') && Math.hypot(p.x - s.x, p.y - s.y) < R + EMBER_WALL);
    for (let y = Math.floor((s.y - R) / EMBER_STEP); y <= (s.y + R) / EMBER_STEP; y++)
      for (let x = Math.floor((s.x - R) / EMBER_STEP); x <= (s.x + R) / EMBER_STEP; x++) {
        if (hash2(x, y, seed + 921) > 0.14) continue;
        const px = (x + hash2(x, y, seed + 922)) * EMBER_STEP, py = (y + hash2(x, y, seed + 923)) * EMBER_STEP;
        if ((px - s.x) ** 2 + (py - s.y) ** 2 > R * R) continue;
        if (world.ground[world.cellOf(px, py)] !== G_RUIN || valueNoise(px / 16, py / 16, seed + 311) <= EMBER_SOOT) continue;
        if (walls.some((p) => Math.abs(p.x - px) < EMBER_WALL && Math.abs(p.y - py) < EMBER_WALL)) continue;
        list.push({ x: px, y: py, z: 0, site: s.id, ph: hash2(x, y, seed + 924) * 6.28 });
      }
  }
  world.sceneItems.forEach((it, i) => {
    const n = it.thing === 'ashbed' ? 9 : it.thing === 'charbeam' ? 3 : 0;
    const reach = it.thing === 'ashbed' ? 15 : 12;
    for (let k = 0; k < n; k++) {
      const a = hash2(i, k, seed + 925) * Math.PI * 2, d = Math.sqrt(hash2(i, k, seed + 926)) * reach;
      list.push({ x: it.x + Math.cos(a) * d, y: it.y + Math.sin(a) * d * 0.7, z: it.thing === 'charbeam' ? 3 : 1, site: it.site, ph: hash2(i, k, seed + 927) * 6.28 });
    }
  });
  embers.set(world, (c = { n: world.sites.length, list }));
  return list;
}
