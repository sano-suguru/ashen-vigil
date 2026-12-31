import { VoxelModel } from '../../render/voxel';
import { TESTIMONIES, type Testimony } from '../../world/land/testimony';
import { MID_LETTERS } from './mid-letters';
import { DEEP_LETTERS } from './deep-letters';
import { FARM_LETTERS } from './farm-letters';
import { MARSH_LETTERS } from './marsh-letters';
import { RIDGE_LETTERS } from './ridge-letters';
import { GATE_LETTERS } from './gate-letters';
import { ROAD_LETTERS } from './road-letters';
import { FEN_LETTERS } from './fen-letters';
import { PEAK_LETTERS } from './peak-letters';
import { CLOSE_LETTERS } from './close-letters';
import type { Carve } from './letters';

const CARVE: Record<Testimony, Carve> = {
  ...ROAD_LETTERS, ...FEN_LETTERS, ...PEAK_LETTERS, ...CLOSE_LETTERS,
  ...FARM_LETTERS, ...MARSH_LETTERS, ...RIDGE_LETTERS, ...GATE_LETTERS,
  ...MID_LETTERS, ...DEEP_LETTERS,
};

export function carvedNote(variant: number): VoxelModel {
  const m = new VoxelModel(32, 24, 28);
  CARVE[TESTIMONIES[variant]](m);
  return m;
}
