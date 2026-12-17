// ゲームの固定更新と撮影の時刻を結ぶ。Node のコマ割りも同じ秒数を受け取る。
export const HZ = 60;
export const STEP = 1 / HZ;

// 終了時刻と長さの換算などで、半コマが計算誤差により切り捨てられるのを防ぐ。
export function roundFrame(value: number): number {
  return Math.round(value + 1e-9);
}

export function ticks(seconds: number): number {
  return roundFrame(seconds * HZ);
}
