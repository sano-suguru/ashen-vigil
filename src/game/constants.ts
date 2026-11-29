// 世界と時間の定数。設計書 §3・§4 に対応。

/** 世界の広さ（元ゲーム 6144×3072 の約4分の1の面積）。 */
export const WORLD_W = 3072;
export const WORLD_H = 1536;
/** 経路探索の格子の大きさ。 */
export const CELL = 8;
export const GRID_W = WORLD_W / CELL;
export const GRID_H = WORLD_H / CELL;

/** 柵の輪。 */
export const RING_R = 168;
export const RING_SEGMENTS = 32;

/** 季節ごとの昼と夜の長さ（秒）。春・夏・秋・冬。 */
export const DAY_LEN = [360, 420, 360, 240];
export const NIGHT_LEN = [240, 180, 240, 360];
export const SEASON_NAMES = ['春', '夏', '秋', '冬'];
/** 1季節は2日。 */
export const DAYS_PER_SEASON = 2;

export const SAVE_KEY = 'ashen-vigil-save-v1';
export const RECORDS_KEY = 'ashen-vigil-records-v1';
