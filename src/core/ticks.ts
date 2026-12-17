// 固定刻みの更新と Node.js 側のフレーム選択で共通の時間単位を使う。
export const HZ = 60;
export const STEP = 1 / HZ;

// 終了時刻や尺を tick に換算するとき、浮動小数点誤差で 0.5 tick が切り捨てられるのを防ぐ。
export function roundFrame(value: number): number {
  return Math.round(value + 1e-9);
}

export function ticks(seconds: number): number {
  return roundFrame(seconds * HZ);
}
