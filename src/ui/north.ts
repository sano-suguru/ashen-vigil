// 広げた地図は北が上。カメラを回した後も、道しるべと地図の東西を照らし合わせられるようにする。
type Point = { x: number; y: number };

/** 墨を置けるだけの余白がなければ、道や印を優先する。 */
export function rosePosition(w: number, points: readonly Point[], seen: (x: number, y: number) => boolean): Point | undefined {
  for (const step of [0, 32, 64, 96, 128]) {
    for (const x0 of [27, w - 28]) for (const y0 of [35, w - 28]) for (const side of step ? [false, true] : [false]) {
      const x = side ? x0 : x0 + (x0 < w / 2 ? step : -step);
      const y = side ? y0 + (y0 < w / 2 ? step : -step) : y0;
      if (points.some(p => Math.abs(p.x - x) <= 30 && Math.abs(p.y - y) <= 40)) continue;
      let free = true;
      for (let i = -20; i <= 20 && free; i += 2) for (let j = -28; j <= 20; j += 2) {
        if (seen(x + i, y + j)) { free = false; break; }
      }
      if (free) return { x, y };
    }
  }
}

/** 羊皮紙の縮尺で描く二色の方位記号。北だけ赤く長く、墨の薄い側を残す。 */
export function drawRose(ctx: CanvasRenderingContext2D, center: Point) {
  const { x, y } = center;
  const dark = '#402816', pale = '#dfc48e', red = '#802e19';
  ctx.save();
  ctx.translate(x, y);
  for (let j = -17; j <= 16; j++) for (let i = -16; i <= 16; i++) {
    const a = Math.abs(i), b = Math.abs(j), len = Math.hypot(a, b);
    let c = '';
    if (Math.abs(len - 10) < 0.56 || Math.abs(len - 12) < 0.48 && (a + b) % 3) c = '#6c492c';
    if (a === b && a <= 10) c = '#6e472c';
    if (a + b * 4 <= 15) c = j * i <= 0 || a + b * 4 >= 12 ? dark : pale;
    const end = j < 0 ? 17 : 14;
    if (b + a * 4 <= end) c = i * j >= 0 || b + a * 4 > end - 4 ? (j < 0 ? red : dark) : pale;
    if (len < 2.5) c = len < 1.5 ? pale : dark;
    if (c) { ctx.fillStyle = c; ctx.fillRect(i, j, 1, 1); }
  }
  ctx.fillStyle = dark;
  // 細い活字が縮小で潰れないように北の一字も同じ画素で彫る。
  const letter = ['...#.#...', '...#.#..#', '...#.#.#.', '####.##..', '...#.#...', '...#.#...', '..##.#..#', '##.#.#..#', '...#..##.'];
  for (let v = 0; v < letter.length; v++) for (let u = 0; u < 9; u++) if (letter[v][u] === '#') ctx.fillRect(u - 4, v - 28, 1, 1);
  ctx.restore();
}

// 画面の奥行きは縮むが、キーで斜めに歩く時の縦横の移動量は同じ。
// 境目の近くで右と右下を細かく往復しないよう、今の向きから少し外れるまで待つ。
export function walkingArrow(h: Point, to: Point, angle: number, last?: number): number {
  const dx = to.x - h.x, dy = to.y - h.y;
  const a = Math.atan2(dy, dx) + angle, step = Math.PI / 4;
  if (last !== undefined && Math.cos(last - a) >= Math.cos(step / 2 + Math.min(0.16, 18 / Math.hypot(dx, dy)))) return last;
  return Math.round(a / step) * step;
}

/** 地図の自分と、主の間へ戻る向き。画素の角を保つため、線でなく点で塗る。 */
export function bearing(ctx: CanvasRenderingContext2D, X: number, Y: number, a: number): void {
  const c = Math.cos(a), n = Math.sin(a);
  const inside = (u: number, v: number, e: number): boolean => { const f = u * c + v * n, w = Math.abs(-u * n + v * c); return f > -3.4 - e && f < 5 + e && w < (5 + e - f) * 0.44 + e * 0.3 && !(f < -1.6 - e && w < 1.2 - e); };
  for (const [e, col] of [[1.2, '#120f0e'], [0, '#fff6dc']] as const) { ctx.fillStyle = col; for (let v = -7; v <= 7; v++) for (let u = -7; u <= 7; u++) if (inside(u, v, e)) ctx.fillRect(X + u, Y + v, 1, 1); }
}
