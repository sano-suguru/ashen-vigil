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

/** 二つの円が初めて接する時刻。動く前から重なっていたら 0、線分の外なら無限大。 */
export function discEntry(x: number, y: number, dx: number, dy: number, r: number, body: { x: number; y: number; r: number }): number {
  const u = body.x - x, v = body.y - y, radius = r + body.r;
  const far = u*u + v*v - radius*radius;
  if (far <= 0) return 0;
  const along = dx*u + dy*v;
  if (along <= 0) return Infinity;
  const d2 = dx*dx + dy*dy, det = along*along - d2*far;
  if (det < 0) return Infinity;
  const time = far / (along + Math.sqrt(det));
  return time <= 1 ? time : Infinity;
}
