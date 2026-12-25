// 沼と森の、主の間の物。形は番号（world/land/marshhold.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function marshhold(v: number): VoxelModel {
  throw new Error(`marshhold:${v} の形がない`);
}
