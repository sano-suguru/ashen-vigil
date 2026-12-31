import type { Tile } from './atlas';

/** 姿ごとの、スプライトのある範囲（x0, y0, x1, y1）。影や透かしに空白まで含めると面積が何倍にも広がる。 */
const bounds = new WeakMap<Tile, [number, number, number, number]>();

export function boundsOf(src: Tile): [number, number, number, number] {
  let b = bounds.get(src);
  if (b) return b;
  const { width: w, height: h } = src;

  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (src.opaque(y * w + x)) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1; }
  b = x1 > x0 ? [x0, y0, x1, y1] : [0, 0, 0, 0];
  bounds.set(src, b);
  return b;
}

/**
 * 焼いた建物・樹木の各行で色のある区間 [左端, 右端)。間の穴は残して広めに見積もる。
 * 下に連結されている窓の差分は含めない。焼いた時にだけ調べ、描画中に転送・読み戻しをしない。
 */
export function inkRows(rgba: Uint8ClampedArray, w: number, h: number): Uint16Array {
  const ink = new Uint16Array(h * 2);
  for (let y = 0; y < h; y++) {
    const i = y * w * 4 + 3;
    let l = 0, r = w;
    while (l < w && !rgba[i + l * 4]) l++;
    if (l === w) continue;
    while (r > l && !rgba[i + (r - 1) * 4]) r--;
    ink[y * 2] = l; ink[y * 2 + 1] = r;
  }
  return ink;
}

interface Rect { x0: number; x1: number; y0: number; y1: number; lean: number; by: number }
interface Obstacle extends Rect { b: { sw: number; sh: number; ink: Uint16Array } }

/** 輪郭を含む人物の矩形に手前の絵がかすりもしない時だけ、透かし用の描画を省く。 */
export function canHide(q: Obstacle, p: Rect): boolean {
  // sheet と同じく、木の揺れと被弾時の体の反りを相対的な傾きに直す。
  const { ink, sw, sh } = q.b, dx = (q.x1 - q.x0) / sw, dy = (q.y1 - q.y0) / sh;
  const shear = p.lean - q.lean, shift = q.x0 + p.lean * (q.y0 - p.by) + q.lean * (q.by - q.y0);
  const step = shear * dy;
  // パッチの端の丸めとテクスチャ座標の誤差を含め、上下左右に画面上の 1px の余裕を取る。
  const start = Math.max(0, Math.floor((p.y0 - 1 - q.y0) / dy)), end = Math.min(sh, Math.ceil((p.y1 + 1 - q.y0) / dy));
  const left = p.x0 - 1 - shift - Math.max(0, step), right = p.x1 + 1 - shift - Math.min(0, step);
  for (let y = start; y < end; y++) {
    const r = ink[2 * y + 1];
    if (r && r * dx + y * step >= left && ink[2 * y] * dx + y * step <= right) return true;
  }
  return false;
}
