// 聖都の小物。形は番号（world/land/cityset.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function cityset(v: number): VoxelModel {
  throw new Error(`cityset:${v} の形がない`);
}
