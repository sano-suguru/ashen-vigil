import { VoxelModel } from '../../render/voxel';
import { TESTIMONIES, type Testimony } from '../../world/land/testimony';
import { MID_LETTERS } from './mid-letters';
import { DEEP_LETTERS } from './deep-letters';
import type { Carve } from './letters';

const CARVE: Record<Testimony, Carve> = { ...DEEP_LETTERS, ...MID_LETTERS };

export function carvedNote(variant: number): VoxelModel {
  const m = new VoxelModel(32, 24, 28);
  CARVE[TESTIMONIES[variant]](m);
  return m;
}
