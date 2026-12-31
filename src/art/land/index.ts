// 土地ごとの専用の物の形。種類と番号は world/land/index.ts。
import type { VoxelModel } from '../../render/voxel';
import type { LandKind } from '../../world/land';
import { remnantset } from './remnantset';
import { fieldset } from './fieldset';
import { marshset } from './marshset';
import { highset } from './highset';
import { cityset } from './cityset';
import { fieldhold } from './fieldhold';
import { marshhold } from './marshhold';
import { highhold } from './highhold';
import { cityhold } from './cityhold';

const PIECES: Record<LandKind, (v: number) => VoxelModel> = { remnantset, fieldset, marshset, highset, cityset, fieldhold, marshhold, highhold, cityhold };
export const landPiece = (kind: LandKind, v: number): VoxelModel => PIECES[kind](v);
