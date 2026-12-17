import { Scene } from './scene';
import { shades, type Tile } from './atlas';
// 人物・アンデッド・動物が地面に落とす影の絵。人物は積み重ねの立体を角度ごとに焼いた絵（Sprite）で描くので、
// 影も焼いた絵の形から作る：人物を光に向き合う一枚の板とみなし、地面に倒す。絵の縦の位置は足元からの高さで、
// 光と反対の向きへ伸ばす。絵の横の位置は体の幅で、光の向きと直角に広げる（絵の横のままにすると、横から照らされた時に
// 幅が影の長さの向きに重なって、細い線になる）。人物は細く立っているので、奥行きを無視しても形はほとんど変わらない。
// 影の画素は人物の絵の画素と同じ粗さ（1 単位＝1 画素の絵の上で作り、絵と同じ拡大率で描く）。
import type { Sprite } from '../art/kinds';
import { SQ } from './stack';

/** 影の絵と、足元が来る画素位置。 */
export interface FigShadow { tile: Tile; ax: number; ay: number }

/** 覚えておく影の数（すべての姿で合わせて）。火のまわりを歩くと向きの違う影が増えるので、古い物から捨てる。 */
const MAX_SHADOWS = 512;
/** 影の向きと長さを丸める細かさ（高さ 1 あたりの伸び）。丸めないと、火の揺れのたびに作り直す。 */
const Q = 0.08;

/** 姿ごとの、作った影（鍵は丸めた伸び）。 */
let cache = new WeakMap<Tile, Map<string, FigShadow>>();
/** 作った影を、使った順に（古い物から捨てるため）。 */
const order = new Map<FigShadow, { m: Map<string, FigShadow>; key: string }>();
/** 姿ごとの、絵のある範囲（x0, y0, x1, y1）。空白まで倒すと、影の絵と重ねる四角が何倍にも広がる。 */
const bounds = new WeakMap<Tile, [number, number, number, number]>();
/** 姿を黒く塗る下書き（一枚を使い回す。姿ごとに持つと、姿の数だけ絵が増える）。 */
let scratch: HTMLCanvasElement | null = null;

export function clearFigureShadows(): void {
  order.clear();
  cache = new WeakMap();
}

function boundsOf(src: Tile): [number, number, number, number] {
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
 * 姿 fig の、高さ 1 あたり (ux, uy)（絵の画素。y は画面の下向き）だけ伸びる影。
 * 返す絵は不透明な黒で、濃さは重ねる側で決める。
 */
export function figureShadow(fig: Sprite, ux: number, uy: number): FigShadow {
  // 振りの軌跡と松明の炎は光なので影にしない。
  const sp = fig.body ?? fig;
  const qx = Math.round(ux / Q), qy = Math.round(uy / Q);
  const key = `${qx}:${qy}`;
  let m = cache.get(sp.tile);
  if (!m) { m = new Map(); cache.set(sp.tile, m); }
  const hit = m.get(key);
  if (hit?.tile.touch()) {
    const o = order.get(hit)!;
    order.delete(hit);
    order.set(hit, o);
    return hit;
  }
  if (hit) order.delete(hit);
  const sx = qx * Q, sy = qy * Q;
  // 光の向きと直角な、地面の上の長さ 1 の向き（画面の縦は SQ でつぶれる）。絵の右が画面の右寄りになる向きを選ぶ。
  const l = Math.hypot(sx, sy / SQ);
  let px0 = l > 1e-6 ? -sy / SQ / l : 1, py0 = l > 1e-6 ? (sx / l) * SQ : 0;
  if (px0 < 0) { px0 = -px0; py0 = -py0; }
  // 絵の画素 (px, py) は、足元からの高さ h = ay - py、体の幅の位置 px - ax の所にあるとみなし、地面へ倒す。
  const [bx0, by0, bx1, by1] = boundsOf(sp.tile);
  const map = (px: number, py: number): [number, number] => [px0 * (px - sp.ax) + sx * (sp.ay - py), py0 * (px - sp.ax) + sy * (sp.ay - py)];
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const [px, py] of [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]]) {
    const [X, Y] = map(px, py);
    minx = Math.min(minx, X); maxx = Math.max(maxx, X); miny = Math.min(miny, Y); maxy = Math.max(maxy, Y);
  }
  const ax = Math.ceil(-minx), ay = Math.ceil(-miny);
  const tile = shades.allocate(Math.max(1, Math.ceil(ax + maxx)), Math.max(1, Math.ceil(ay + maxy)));
  if (tile.gpu) {
    tile.paint(x => {
      if (!(x instanceof Scene)) return;
      x.transform(px0, py0, -sx, -sy, ax - px0 * sp.ax + sx * sp.ay, ay - py0 * sp.ax + sy * sp.ay);
      const t = sp.tile;
      x.image(t.normal.tex!, t.sx, t.sy, t.width, t.height, 0, 0, t.width, t.height, 4, [0, 0, 0, 1]);
    });
  } else {
    // 姿を黒く塗る（透けた所は透けたまま）。
    const sc = (scratch ??= document.createElement('canvas'));
    if (sc.width < sp.tile.width || sc.height < sp.tile.height) { sc.width = Math.max(sc.width, sp.tile.width); sc.height = Math.max(sc.height, sp.tile.height); }
    const s2 = sc.getContext('2d')!;
    s2.globalCompositeOperation = 'source-over';
    s2.clearRect(0, 0, sp.tile.width, sp.tile.height);
    sp.tile.draw(s2, 0, 0);
    s2.globalCompositeOperation = 'source-in';
    s2.fillStyle = '#000';
    s2.fillRect(0, 0, sp.tile.width, sp.tile.height);
    s2.globalCompositeOperation = 'source-over';
    tile.paint(x => {
      if (x instanceof Scene) return;
      x.transform(px0, py0, -sx, -sy, ax - px0 * sp.ax + sx * sp.ay, ay - py0 * sp.ax + sy * sp.ay);
      x.drawImage(sc, 0, 0, sp.tile.width, sp.tile.height, 0, 0, sp.tile.width, sp.tile.height);
    });
  }
  const out = { tile, ax, ay };
  m.set(key, out);
  order.set(out, { m, key });
  if (order.size > MAX_SHADOWS) {
    const [old, o] = order.entries().next().value!;
    order.delete(old);
    o.m.delete(o.key);
  }
  return out;
}
