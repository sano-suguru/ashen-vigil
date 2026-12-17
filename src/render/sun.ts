// 昼の光の決まった値（renderer.ts の影と面の明暗、cliffpaint.ts の崖の影が読む）。
import { CAM_BASE } from './camera';
/**
 * 太陽へ向かう向き（世界。x 東・y 南）。既定の向き（rotIndex 0）のカメラで画面の左手前から照らし、見えている面に日が当たり、影は右奥へ落ちる。
 * 画面での向きを先に決め、カメラの止まる向きのずれ（CAM_BASE）だけ回して世界の向きにする（ずれを変えても画面での光は変わらない）。
 */
export const SUN_DIR = (() => {
  const l = Math.hypot(0.75, 0.45), x = -0.75 / l, y = 0.45 / l, c = Math.cos(CAM_BASE), s = Math.sin(CAM_BASE);
  return [x * c + y * s, -x * s + y * c] as const;
})();
/** 太陽の高さ（地平からの角度）。 */
export const SUN_ELEV = (40 * Math.PI) / 180;
/**
 * 昼の光の強さ：face 面の向きでの明暗、sh 影の濃さ、figSh 人物・アンデッド・動物の姿の形の影の、真昼の濃さ（姿は細く、影も細い線になるので、物の影より少し濃くしないと地面に紛れる。日が弱まっても物の影ほど薄れない：renderer.ts の figShade）、len 影の長さの倍率（1 で日の高さどおり。影が物の絵に隠れすぎないよう少し長めにした。ユーザーと案を見比べて決めた）。
 * 影の縁の 1 ピクセルのやわらげ方：farSoft 根元から遠い縁を薄くする量、cloudSoft 晴れでない日に縁を薄くする量（0 で硬いまま、1 で縁を消す。ユーザーと案を見比べて決めた）。
 */
export const SUN_TUNE = { face: 0.5, sh: 0.35, figSh: 0.45, len: 1.2, farSoft: 0.6, cloudSoft: 0.8 };
