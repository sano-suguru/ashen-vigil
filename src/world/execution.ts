// 処刑場の丘の配置：場所の真ん中の丘を、見物人を入れない杭の柵と堀が囲み、
// 入れるのは、罪人を引き入れた正面の門と、裏手の崩れた柵の切れ目だけ。
// 形は場所ごとにここで決め（Site.enclosure）、世界の生成（world.ts）・番人の持ち場（expedition.ts）・群れの湧く所（undead.ts）が読む。

/**
 * モデル（art/execution.ts）の大きさと種類。置く側（world.ts）も読むので、描画の側を import せずに済むよう、ここに置く。
 * 柵の一切れは、x が輪に沿う向き、y が輪の外へ向かう向き。杭は y = STAKE_Y の列に立ち、その外に堀が通る。
 */
export const SEG_W = 16, SEG_D = 14, STAKE_Y = 4;
/** モデルの一マスのワールドの大きさ（game/constants.ts の PROP_SCALE の execution）。 */
export const EX_SCALE = 2.5;
/** 柵の一切れの種類：杭の柵・首を晒した杭のある柵・門・崩れた切れ目。 */
export const EX_FENCE = 0, EX_HEADS = 1, EX_GATE = 2, EX_BREACH = 3;
/**
 * 中に置く物：首切り台・晒し台・吊り籠・首を晒した杭（一本）・刑場の杭（首は弔える骨として別に載せる。下ろすと杭だけ残る）。
 */
export const EX_BLOCK = 4, EX_PILLORY = 5, EX_GIBBET = 6, EX_STAKE = 7, EX_POLE = 8;
/** 主の間に立つ物：絞首台・車刑の輪（どちらも主の大技で折れ、次の型の残骸になる）・刑吏の壇。 */
export const EX_GALLOWS = 9, EX_GALLOWS_DOWN = 10, EX_WHEEL = 11, EX_WHEEL_DOWN = 12, EX_DECK = 13;
export const EXECUTION_VARIANTS = 14;

/**
 * 丘：頂の平らな所の半径・裾の半径・高さ（見た目だけ。歩く・当たるは平らなまま。world/cliffs.ts の lift）。
 * 柵と堀は頂の平らな所に収める：一切れのモデルは一枚の画像なので、坂にかかると外の縁が地面から浮いて黒い隙間が見えた。
 */
export const MOUND_TOP = 165, MOUND_FOOT = 285, MOUND_H = 48;

