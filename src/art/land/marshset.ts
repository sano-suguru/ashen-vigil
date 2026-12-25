// 沼と森の小物。形は番号（world/land/marshset.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function marshset(v: number): VoxelModel {
  throw new Error(`marshset:${v} の形がない`);
}
