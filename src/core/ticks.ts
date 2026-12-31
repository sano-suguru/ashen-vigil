// 固定刻みの更新と Node.js 側のフレーム選択で共通の時間単位を使う。
export const HZ = 60;
export const STEP = 1 / HZ;

/** よろけて膝を折る姿と、追い打ちの当たる高さを同じ時刻に切り替える。 */
export function staggerFrame(t: number, frames = 2): number {
  return frames === 3 ? Math.min(2, Math.floor(t * 8.5)) : Math.min(1, Math.floor(t * 6));
}

// 判定時刻を過ぎたら、その更新の中で打撃の姿に進む。攻撃を止める一瞬も両方の時計を止める。
export function contactFrame(f: { poseT: number; poseHit: number; poseDur: number }, n: number): number {
  if (n === 2) return f.poseT < f.poseHit ? 0 : 1;
  if (f.poseT < f.poseHit) return n > 3 ? Math.min(n - 3, Math.floor((f.poseT / Math.max(0.01, f.poseHit)) * (n - 2))) : 0;
  // 次の打撃がすぐ続く時も、当たったまま固まらず、二拍目を振り出す位置まで動かす。
  const contact = Math.min(0.12, Math.max(0.05, (f.poseDur - f.poseHit) * 0.55));
  return f.poseT < f.poseHit + contact ? n - 2 : n - 1;
}
