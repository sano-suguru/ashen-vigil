// walk は実際に足で進んだ距離を一歩で割った値。押し戻しや回避では進めない。
// 技の間隔にも使うので、歩く絵の枚数や装備の速さでは単位を変えない。
export const STEP_DISTANCE = 30;
export const STRIDE_FRAMES = 8;
const PER_STEP = STRIDE_FRAMES / 2;

/** 右の踵を下ろすのは 1 枚目、左は 5 枚目（0 から数える）。 */
export const strideFrame = (walk: number): number => Math.floor(walk * PER_STEP + 1e-8);
export const footfalls = (walk: number): number => Math.floor((strideFrame(walk) + PER_STEP - 1) / PER_STEP);
