// 高地と灰の荒野の小物。形は番号（world/land/highset.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function highset(v: number): VoxelModel {
  throw new Error(`highset:${v} の形がない`);
}
