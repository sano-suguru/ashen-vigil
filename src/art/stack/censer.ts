// 聖遺物を負う囚人。背に負った屋根の重さは脚で受ける。腕の先を鎖の起点にも使う。
import type { V3 } from './kit';

// 時刻は判定からの秒数。沈み込み、胴のひねり、両手の前後・高さ・間隔。
type Key = readonly [number, number, number, number, number, number];
export const GRIPS: Readonly<Record<'kneel' | 'heave' | 'trail', readonly Key[]>> = {
  kneel: [
    [-0.90, 0.08,  0.06, 12, 30, 8],
    [-0.66, 0.35,  0.32, 13, 32, 6],
    [-0.47, 0.72,  0.19, 16, 24, 5],
    [-0.24, 1.05, -0.09, 19, 13, 4],
    [-0.04, 0.93, -0.16, 17, 17, 3],
    [ 0.06, 0.91, -0.44,  9, 24, 6],
    [ 0.22, 1.03, -0.39,  9, 20, 8],
    [ 0.54, 1.00, -0.17, 11, 15, 8],
    [ 0.85, 0.59, -0.10, 13, 18, 7],
    [ 1.00, 0.28,  0.00, 12, 25, 8],
  ],
  heave: [
    [-1.08, 0.05,  0.16, 13, 29, 8],
    [-0.83, 0.13,  0.54, 12, 31, 6],
    [-0.56, 0.22,  0.91,  9, 36, 4],
    [-0.26, 0.29,  1.00, 10, 32, 4],
    [-0.12, 0.23,  0.64, 15, 28, 5],
  ],
  trail: [
    [-0.72, 0.16, -0.23, 17, 22, 5],
    [-0.62, 0.26, -0.79, 14, 21, 4],
    [-0.43, 0.34, -0.96, 11, 29, 4],
    [-0.16, 0.25, -0.78, 14, 33, 3],
    [-0.05, 0.12, -0.29, 18, 26, 5],
    [ 0.05, 0.25,  0.46, 15, 21, 5],
    [ 0.18, 0.41,  0.86, 10, 18, 4],
    [ 0.43, 0.33,  0.56, 11, 21, 7],
    [ 0.81, 0.32,  0.14, 12, 22, 7],
    [ 1.08, 0.12, -0.12, 13, 27, 8],
  ],
};
export const SHRINE_SIZE = 1.56;
export type Swing = keyof typeof GRIPS;
export const hasCenser = (pose: string): pose is Swing => pose === 'kneel' || pose === 'heave' || pose === 'trail';
export function gripFrame(pose: Swing, dt: number): number {
  const keys = GRIPS[pose];
  let i = keys.length - 1;
  while (i && dt + 1e-5 < keys[i][0]) i--;
  return i;
}
export function grip(key: Key, side: number): V3 {
  const [, , twist, ahead, height, width] = key;
  return [side * width + twist * 11.3, ahead - side * twist * 6, height + side * twist * 3];
}
