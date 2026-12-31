// 一日の時刻。t は夜明けからの秒。
export const DAY_LEN = 480;
/** 門へ帰るために立ち止まる秒数。 */
export const RECALL_TIME = 2.2;
// 1/60 秒ずつ進めると 400 秒ちょうどでも 399.999999999998 になる。
// 同じ更新で夜半と帰還を迎える場合は、先に留守の結果を決める。
export const reached = (t: number, at: number): boolean => t + 1e-8 >= at;
/** 日の暮れ始め・大群の来る時・夜明け前。 */
export const DUSK = 290, HORDE_AT = 345, MIDNIGHT = 400;
const step = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 夜の暗さ（0 昼〜1 夜）。 */
export const darkness = (t: number): number => Math.max(step(DUSK, HORDE_AT, t), 1 - step(-10, 26, t < DAY_LEN - 40 ? t : t - DAY_LEN));
export function hourName(t: number): string {
  if (t < 20) return '夜明け';
  if (t < 110) return '朝';
  if (t < 190) return '昼';
  if (t < DUSK) return '昼下がり';
  if (t < HORDE_AT) return '夕暮れ';
  if (t < 430) return '夜';
  return '夜更け';
}
