import { VERGES } from './verge';
import { LOWER } from './depths';
import { UNDERPASS } from './underpass';
import { CELLAR_OBJECTS } from './cellar';
import { OPEN_ROAD } from './roads';
import { WORKSHOPS } from './attendants';
import { quiet } from './parts';
import { REMNANT } from '../../world/land/remnantset';
import { UNLIT } from './common';
import { FOLD } from './shepherd';
import { FARM_OBJECTS } from './workyard';
import { MARSH_OBJECTS } from './waterfront';
import { HIGH_OBJECTS } from './highcraft';
import { CITY_OBJECTS } from './ward';
import type { VoxelModel } from '../../render/voxel';

const pieces: Record<keyof typeof REMNANT, () => VoxelModel> = {
  ...FARM_OBJECTS, ...FOLD, ...UNLIT, ...MARSH_OBJECTS, ...HIGH_OBJECTS, ...CITY_OBJECTS, ...WORKSHOPS, ...OPEN_ROAD, ...CELLAR_OBJECTS, ...UNDERPASS, ...LOWER, ...VERGES,
};

const make = Object.keys(REMNANT) as (keyof typeof REMNANT)[];
const builders = make.sort((a, b) => REMNANT[a] - REMNANT[b]).map(id => pieces[id]);
export const remnantset = (v: number): VoxelModel => quiet(builders[v]());
