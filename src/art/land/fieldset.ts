// 農地と古戦場の小物。形は番号（world/land/fieldset.ts）ごとに一つ。
import { VoxelModel } from '../../render/voxel';

export function fieldset(v: number): VoxelModel {
  throw new Error(`fieldset:${v} の形がない`);
}
