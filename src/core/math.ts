export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/**
 * Math.hypot(x, y) と同じ値（最後の桁まで）。V8 の Math.hypot は呼ぶたびに引数の配列を作るので、世界の生成のような
 * 何百万回も測る所では GC の負荷が重くなる。二つの値なら、大きい方で割ると片方は 1 になり、V8 の和の補正は何もしないので、
 * 大きい方 × √(1 + (小さい方 ÷ 大きい方)²) と同じになる。四則と Math.sqrt だけで求めるので、どのブラウザでも同じ値になる
 * （ほかのブラウザの Math.hypot とは最後の桁が食い違いうるので、そこでは前と世界が少し変わりうる）。
 */
export function hypot(x: number, y: number): number {
  if (Math.abs(x) === Infinity || Math.abs(y) === Infinity) return Infinity;
  return hypotFinite(x, y);
}

/** 有限な座標の差専用。川と岸の距離を測る内側のループで、無限大の検査を省く。 */
export function hypotFinite(x: number, y: number): number {
  const a = Math.abs(x), b = Math.abs(y);
  const m = Math.max(a, b);
  if (m === 0) return 0;
  const r = Math.min(a, b) / m;
  return Math.sqrt(1 + r * r) * m;
}
export const dist = (ax: number, ay: number, bx: number, by: number): number => hypot(bx - ax, by - ay);
export const dist2 = (ax: number, ay: number, bx: number, by: number): number => (bx - ax) ** 2 + (by - ay) ** 2;
export const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 角度差を -PI..PI に。 */
export const angleDiff = (a: number, b: number): number => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
/** 点 p から線分 ab までの距離。 */
export function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1) : 0;
  return hypot(px - (ax + vx * t), py - (ay + vy * t));
}

/** 打った者 from から x・y へ離れる向き。打った者が分からない・同じ所にいる（足元から来た）なら undefined（向きのない血になる）。 */
export function awayFrom(x: number, y: number, from?: { x: number; y: number }): number | undefined {
  if (!from) return undefined;
  const dx = x - from.x, dy = y - from.y;
  return dx * dx + dy * dy > 0.25 ? Math.atan2(dy, dx) : undefined;
}
