// 地面の向きはカメラから独立させる。歩く巨体の関節と体も同じ刻みで向きを変える。
export const ANGLE_STEPS = 16;
export function angleIndex(angle: number): number {
  const step = (Math.PI * 2) / ANGLE_STEPS;
  return ((Math.round(angle / step) % ANGLE_STEPS) + ANGLE_STEPS) % ANGLE_STEPS;
}
