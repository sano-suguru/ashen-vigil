// 人物・アンデッド・動物が地面に落とす影の絵。人物は積み重ねの立体を角度ごとに焼いた絵（Sprite）で描くので、
// 影も焼いた絵の形から作る：人物を光に向き合う一枚の板とみなし、地面に倒す。絵の縦の位置は足元からの高さで、
// 光と反対の向きへ伸ばす。絵の横の位置は体の幅で、光の向きと直角に広げる（絵の横のままにすると、横から照らされた時に
// 幅が影の長さの向きに重なって、細い線になる）。人物は細く立っているので、奥行きを無視しても形はほとんど変わらない。
// 影の画素は人物の絵の画素と同じ粗さ（1 単位＝1 画素の絵の上で作り、絵と同じ拡大率で描く）。
import type { Sprite } from '../art/kinds';
import { SQ } from './stack';

/** 影の絵と、足元が来る画素位置。 */
export interface FigShadow { canvas: HTMLCanvasElement; ax: number; ay: number }

/** 一つの姿で覚えておく、向きと長さの違う影の数（火の影は火の揺れで長さが変わる）。 */
const PER_SPRITE = 24;
/** 影の向きと長さを丸める細かさ（高さ 1 あたりの伸び）。丸めないと、火の揺れのたびに作り直す。 */
const Q = 0.08;

const cache = new WeakMap<HTMLCanvasElement, Map<string, FigShadow>>();
const silhouettes = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** 絵の形を黒く塗った写し（透けた所は透けたまま）。 */
function silhouette(src: HTMLCanvasElement): HTMLCanvasElement {
  let s = silhouettes.get(src);
  if (s) return s;
  s = document.createElement('canvas');
  s.width = src.width; s.height = src.height;
  const x = s.getContext('2d')!;
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#000';
  x.fillRect(0, 0, s.width, s.height);
  silhouettes.set(src, s);
  return s;
}

/**
 * 姿 sp の、高さ 1 あたり (ux, uy)（絵の画素。y は画面の下向き）だけ伸びる影。
 * 返す絵は不透明な黒で、濃さは重ねる側で決める。
 */
export function figureShadow(sp: Sprite, ux: number, uy: number): FigShadow {
  const qx = Math.round(ux / Q), qy = Math.round(uy / Q);
  const key = `${qx}:${qy}`;
  let m = cache.get(sp.canvas);
  if (!m) { m = new Map(); cache.set(sp.canvas, m); }
  const hit = m.get(key);
  if (hit) return hit;
  const sx = qx * Q, sy = qy * Q;
  // 光の向きと直角な、地面の上の長さ 1 の向き（画面の縦は SQ でつぶれる）。絵の右が画面の右寄りになる向きを選ぶ。
  const l = Math.hypot(sx, sy / SQ);
  let px0 = l > 1e-6 ? -sy / SQ / l : 1, py0 = l > 1e-6 ? (sx / l) * SQ : 0;
  if (px0 < 0) { px0 = -px0; py0 = -py0; }
  // 絵の画素 (px, py) は、足元からの高さ h = ay - py、体の幅の位置 px - ax の所にあるとみなし、地面へ倒す。
  const { width: w, height: h } = sp.canvas;
  const map = (px: number, py: number): [number, number] => [px0 * (px - sp.ax) + sx * (sp.ay - py), py0 * (px - sp.ax) + sy * (sp.ay - py)];
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const [px, py] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const [X, Y] = map(px, py);
    minx = Math.min(minx, X); maxx = Math.max(maxx, X); miny = Math.min(miny, Y); maxy = Math.max(maxy, Y);
  }
  const ax = Math.ceil(-minx), ay = Math.ceil(-miny);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(ax + maxx));
  cv.height = Math.max(1, Math.ceil(ay + maxy));
  const x = cv.getContext('2d')!;
  // 画素をそのまま写す（ぼかさない）ので、影も絵と同じ角ばった画素になる。読み戻して整えると、火の影を作り直すたびに重い。
  x.imageSmoothingEnabled = false;
  x.setTransform(px0, py0, -sx, -sy, ax - px0 * sp.ax + sx * sp.ay, ay - py0 * sp.ax + sy * sp.ay);
  x.drawImage(silhouette(sp.canvas), 0, 0);
  const out = { canvas: cv, ax, ay };
  m.set(key, out);
  if (m.size > PER_SPRITE) m.delete(m.keys().next().value!);
  return out;
}
