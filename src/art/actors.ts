// 先に立体を作る時も、目の前の一枚を急いで描く時も、同じ名前・同じ形を使う。
import type { OriginId } from '../game/origins';
import { gearKey, warrior, type Gear, type Pose } from './stack/warrior';
import { BOSS_ART, bossModel, type BossPose } from './stack/boss';
import type { Model } from './stack/kit';
import { PoseCache, type Folded } from './stack/poses';

export type Carving =
  | { key: string; origin: OriginId; gear: Gear; pose: Pose; frame: number }
  | { key: string; id: string; pose: BossPose; frame: number };
export interface Carved { key: string; f: Folded }

export const heroKey = (o: OriginId, pose: Pose, f: number, gear: Gear): string => `hero:${o}:${pose}:${f}:${gearKey(gear)}`;
export const foeKey = (id: string, pose: BossPose, f: number): string => `boss:${id}:${pose}:${f}`;

export function carve(job: Carving): Model {
  return 'id' in job ? bossModel(BOSS_ART[job.id],job.pose,job.frame) : warrior(job.origin,job.pose,job.frame,job.gear);
}

export const warriors = new PoseCache(9 << 20), bosses = new PoseCache(36 << 20);
export const posesFor = (job: Carving): PoseCache => 'id' in job ? bosses : warriors;
