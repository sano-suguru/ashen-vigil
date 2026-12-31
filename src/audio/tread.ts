// 足を置いた地点の材。頭上の区画名にかかわらず、水に架かる板、畦、敷石の順に歩けばその通りに鳴る。
import { footfalls } from '../game/gait';
import { G_BRICK, G_BRIDGE, G_FIELD, G_FORD, G_FOREST, G_HEWN, G_HOLY, G_MOSAIC, G_PAVE, G_PLANK, G_ROCK, G_RUIN, G_SWAMP, G_TILLED, G_WASTE, G_WATER } from '../world/surface';
import type { Hero } from '../game/types';
import type { Zone } from '../world/zone';

export type Sole = 'step' | 'wet_boot' | 'boards' | 'cobbles' | 'scree' | 'stubble' | 'cinders';
export function stepOn(floor: number, soaked: boolean, aboard: boolean): Sole {
  if (aboard || floor === G_PLANK || floor === G_BRIDGE) return 'boards';
  if (soaked || floor === G_WATER || floor === G_FORD || floor === G_SWAMP) return 'wet_boot';
  switch (floor) {
    case G_HOLY: case G_PAVE: case G_BRICK: case G_HEWN: case G_MOSAIC: return 'cobbles';
    case G_ROCK: case G_RUIN: return 'scree';
    case G_TILLED: case G_FIELD: case G_FOREST: return 'stubble';
    case G_WASTE: return 'cinders';
    default: return 'step';
  }
}

export class Boots {
  private count = 0;
  next(h: Pick<Hero, 'moving' | 'walk' | 'act' | 'z' | 'hurtT' | 'dead'>, paused: boolean): boolean {
    const previous = this.count;
    this.count = footfalls(h.walk);
    // 死亡・回避・休止中に動いた分を復帰時にまとめて鳴らさない。
    return this.count > previous && !paused && h.moving && !h.act && !h.dead && h.hurtT <= 0.12 && h.z <= 0.2;
  }

  at(z: Zone, h: Hero, aboard: boolean): Sole {
    return stepOn(z.ground[z.cellOf(h.x, h.y)], h.wet > 0.3, aboard);
  }
}
