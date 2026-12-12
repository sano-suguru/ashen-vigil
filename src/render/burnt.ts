import type { World } from '../world/world';

type Site = World['sites'][number];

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
