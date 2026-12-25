// 高地と灰の荒野の、主の間の物。形は番号（world/land/highhold.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function highhold(v: number): VoxelModel {
  throw new Error(`highhold:${v} の形がない`);
}
