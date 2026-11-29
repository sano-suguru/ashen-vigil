// 世界と時間の定数。設計書 §3・§4 に対応。

/** 世界の広さ（元ゲーム 6144×3072 の約4分の1の面積）。 */
export const WORLD_W = 3072;
export const WORLD_H = 1536;
/** 経路探索の格子の大きさ。 */
export const CELL = 8;
export const GRID_W = WORLD_W / CELL;
export const GRID_H = WORLD_H / CELL;

/** 柵の輪。 */
/**
 * 建物（壁を含む）を描く倍率。人物のドット絵 1 画素 = 1 単位に対し、
 * ボクセル 1 個をこの大きさで描く。足場（当たり判定）も同じ倍率。
 */
export const BUILDING_SCALE = 1.5;
/** 木・岩などの物を描く倍率。 */
export const PROP_SCALE: Record<string, number> = { tree: 1.35, stump: 1.35, rock: 1.3, bush: 1.2, gravestone: 1.3, ruin: 1.5, altar: 1.5 };

export const RING_R = 250;
export const RING_SEGMENTS = 32;

/** 季節ごとの昼と夜の長さ（秒）。春・夏・秋・冬。 */
export const DAY_LEN = [360, 420, 360, 240];
export const NIGHT_LEN = [240, 180, 240, 360];
export const SEASON_NAMES = ['春', '夏', '秋', '冬'];
/** 1季節は2日。 */
export const DAYS_PER_SEASON = 2;

export const SAVE_KEY = 'ashen-vigil-save-v2';
export const RECORDS_KEY = 'ashen-vigil-records-v1';
