import { Rng } from '../../core/rng';

export function zoneSeed(seed: number, id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (seed ^ h) >>> 0;
}

/** 地形を反転する二回の抽選。遠くで道しるべを読み返す時にも、同じ向きを区画を作らずに得る。 */
export function orientation(localSeed: number, flip = true) {
  const rng = new Rng(localSeed ^ 0x51f7);
  return { rng, fx: flip && rng.chance(0.5), fy: flip && rng.chance(0.5) };
}
