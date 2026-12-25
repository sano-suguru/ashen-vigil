// 聖都の、主の間の物。形は番号（world/land/cityhold.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function cityhold(v: number): VoxelModel {
  throw new Error(`cityhold:${v} の形がない`);
}
