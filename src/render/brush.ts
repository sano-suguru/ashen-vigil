// 地面に塗る形・足元の影・縁の色。どれも人物のスプライトと同じ粗さのピクセルで描く。
import type { Camera } from './camera';
import type { Scene } from './scene';
import { shades, masks, type Tile } from './atlas';
import type { MaskPath as MaskPathT } from './coverage';
import { MaskPath } from './coverage';

type P = { x: number; y: number };
export type Color = readonly [number, number, number];

/** 世界の座標の形を、画面の点の並びにする。 */
export function project(cam: Camera, pts: readonly P[]): number[] {
  const out: number[] = [];
  for (const p of pts) { const s = cam.toScreen(p.x, p.y); out.push(s.x, s.y); }
  return out;
}
export function arcPts(x: number, y: number, dir: number, r: number, w: number, r0 = 0): P[] {
  const n = Math.max(4, Math.ceil(w * 7)), out: P[] = [];
  for (let i = 0; i <= n; i++) { const a = dir - w / 2 + (w * i) / n; out.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }); }
  if (r0 > 0) for (let i = n; i >= 0; i--) { const a = dir - w / 2 + (w * i) / n; out.push({ x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0 }); } else out.push({ x, y });
  return out;
}
export function circlePts(x: number, y: number, r: number): P[] {
  const n = Math.max(12, Math.min(56, Math.ceil(r * 0.5)));
  return Array.from({ length: n }, (_, i) => ({ x: x + Math.cos((i / n) * 6.28319) * r, y: y + Math.sin((i / n) * 6.28319) * r }));
}
export function linePts(x: number, y: number, dir: number, len: number, half: number): P[] {
  const c = Math.cos(dir), s = Math.sin(dir);
  return [{ x: x - s * half, y: y + c * half }, { x: x + c * len - s * half, y: y + s * len + c * half }, { x: x + c * len + s * half, y: y + s * len - c * half }, { x: x + s * half, y: y - c * half }];
}

/** 画面の多角形を、粗いピクセルの横の帯で塗る（穴は、点を逆回りに続けて表す）。 */
export function fillPoly(ctx: Scene, pts: readonly number[], px: number, r: number, g: number, b: number, a: number, dither = 0): void {
  if (a < 0.01) return;
  let y0 = Infinity, y1 = -Infinity;
  const n = pts.length / 2, W = ctx.canvas.width, H = ctx.canvas.height;
  for (let i = 0; i < n; i++) { const y = pts[i * 2 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  y0 = Math.max(0, Math.floor(y0 / px)); y1 = Math.min(Math.ceil(H / px), Math.ceil(y1 / px));
  ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;
  const xs: number[] = [];
  for (let j = y0; j < y1; j++) {
    if (dither && (j & 1) === 0 && dither > 1) continue;
    const y = (j + 0.5) * px;
    xs.length = 0;
    for (let i = 0, k = n - 1; i < n; k = i++) {
      const ay = pts[k * 2 + 1], by = pts[i * 2 + 1];
      if ((ay <= y) === (by <= y)) continue;
      xs.push(pts[k * 2] + ((y - ay) / (by - ay)) * (pts[i * 2] - pts[k * 2]));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const u = Math.max(0, Math.round(xs[i] / px) * px), v = Math.min(W, Math.round(xs[i + 1] / px) * px);
      if (v > u) ctx.fillRect(u, j * px, v - u, px);
    }
  }
}
/** 多角形の縁を、粗いピクセルの点でなぞる。gap を付けると破線になる。 */
export function strokePoly(ctx: Scene, pts: readonly number[], px: number, r: number, g: number, b: number, a: number, gap = 0, closed = true): void {
  if (a < 0.01) return;
  const n = pts.length / 2, R = r / 255, G = g / 255, B = b / 255, W = ctx.canvas.width, H = ctx.canvas.height;
  let k = 0;
  for (let i = closed ? 0 : 1; i < n; i++) {
    const q = i ? i - 1 : n - 1, ax = pts[q * 2], ay = pts[q * 2 + 1], dx = pts[i * 2] - ax, dy = pts[i * 2 + 1] - ay, m = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy)) / px));
    for (let j = 0; j < m; j++, k++) {
      if (gap && k % (gap * 2) >= gap) continue;
      const x = Math.round((ax + (dx * j) / m) / px) * px, y = Math.round((ay + (dy * j) / m) / px) * px;
      if (x > -px && y > -px && x < W && y < H) ctx.dot(x, y, px, R, G, B, a);
    }
  }
}

const dots = new Map<string, Tile>();
/** 足元の丸い影の画像。 */
export function dotEllipse(rx: number, ry: number): Tile {
  rx = Math.max(0.5, Math.round(rx * 2) / 2); ry = Math.max(0.5, Math.round(ry * 2) / 2);
  const key = `${rx}:${ry}`;
  let t = dots.get(key);
  if (t?.touch()) return t;
  const w = Math.max(2, Math.ceil(rx) * 2), h = Math.max(2, Math.ceil(ry) * 2);
  t = shades.allocate(w, h);
  const img = t.image();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x + 0.5 - w / 2) / rx, v = (y + 0.5 - h / 2) / ry; if (u * u + v * v <= 1) img.data.set([8, 8, 11, 255], (y * w + x) * 4); }
  t.put(img); dots.set(key, t);
  return t;
}

const tints = new Map<string, WeakMap<Tile, Tile>>();
/** 画像の形を一色で塗った物。 */
export function flat(src: Tile, color: string): Tile {
  let by = tints.get(color);
  if (!by) tints.set(color, (by = new WeakMap()));
  let t = by.get(src);
  if (t?.touch()) return t;
  t = masks.allocate(src.width, src.height);
  t.paint((c) => { src.draw(c, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, src.width, src.height); });
  by.set(src, t);
  return t;
}

/** 折れ線 edge（左から右へ x, y, …）と、画面の縦の far の間の形。両端の外へは端の高さのまま延ばす。 */
export function edgeRegion(edge: readonly number[], far: number, ox: number, oy: number): MaskPathT {
  const p = new MaskPath(), n = edge.length;
  p.moveTo(-1e5, far); p.lineTo(-1e5, edge[1] + oy);
  for (let i = 0; i < n; i += 2) p.lineTo(edge[i] + ox, edge[i + 1] + oy);
  p.lineTo(1e5, edge[n - 1] + oy); p.lineTo(1e5, far);
  return p;
}

/** 四角の並びが触れるマスを、横と縦につないだ四角の並び。影のある所だけを重ねるため。 */
export function tileBoxes(rect: readonly number[], W: number, H: number, tile: number): number[] {
  const T = Math.max(1, Math.round(tile)), tw = Math.ceil(W / T), th = Math.ceil(H / T), on = new Uint8Array(tw * th);
  for (let i = 0; i < rect.length; i += 4) {
    const x0 = Math.max(0, Math.floor(rect[i] / T)), y0 = Math.max(0, Math.floor(rect[i + 1] / T)), x1 = Math.min(tw - 1, Math.floor((rect[i] + rect[i + 2]) / T)), y1 = Math.min(th - 1, Math.floor((rect[i + 1] + rect[i + 3]) / T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) on[y * tw + x] = 1;
  }
  const out: number[] = [];
  let prev = new Map<number, number>();
  for (let y = 0; y < th; y++) {
    const cur = new Map<number, number>();
    for (let x = 0; x < tw;) {
      if (!on[y * tw + x]) { x++; continue; }
      const x0 = x; while (x < tw && on[y * tw + x]) x++;
      const key = x0 * 4096 + x, at = prev.get(key);
      if (at != null) { out[at + 3] = Math.min(H, (y + 1) * T) - out[at + 1]; cur.set(key, at); } else { cur.set(key, out.length); out.push(x0 * T, y * T, Math.min(W, x * T) - x0 * T, Math.min(H, (y + 1) * T) - y * T); }
    }
    prev = cur;
  }
  return out;
}
