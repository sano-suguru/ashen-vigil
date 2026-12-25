// 農地と古戦場の、主の間の物。形は番号（world/land/fieldhold.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function fieldhold(v: number): VoxelModel {
  throw new Error(`fieldhold:${v} の形がない`);
}
