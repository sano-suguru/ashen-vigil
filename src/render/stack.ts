// スプライトスタッキング。ボクセルモデルを層ごとに回して重ね、1 枚の画像に焼き込む。
// 角度（16 方向）・傷み・建設の進み具合ごとにキャッシュする。
import { VoxelModel, hash3, shade } from './voxel';
import { buildModel, type ModelName } from '../art/models';

/** 画面の縦のつぶれ（見下ろしの角度）。 */
export const SQ = 0.5;
/** 焼き込みの解像度（1 単位あたりの画素）。 */
export const BAKE = 3;
export const ANGLE_STEPS = 16;

export interface Baked {
  canvas: HTMLCanvasElement;
  /** 地面の中心が来る画素位置。 */
  ax: number;
  ay: number;
  /** モデルの高さ（単位）。 */
  h: number;
}

const models = new Map<string, VoxelModel>();
const baked = new Map<string, Baked>();
const MAX_BAKED = 900;

export function model(name: ModelName, variant: number): VoxelModel {
  const key = `${name}:${variant}`;
  let m = models.get(key);
  if (!m) {
    m = buildModel(name, variant);
    models.set(key, m);
  }
  return m;
}

export function angleIndex(angle: number): number {
  const step = (Math.PI * 2) / ANGLE_STEPS;
  return ((Math.round(angle / step) % ANGLE_STEPS) + ANGLE_STEPS) % ANGLE_STEPS;
}

/**
 * 焼き込み済みの画像を返す。
 * ruin: 0..1 の傷み（0.95 以上は瓦礫）。cut: 0..1 建設の進み具合（1 で完成）。
 */
export function getBaked(name: ModelName, variant: number, angle: number, ruin = 0, cut = 1): Baked {
  const ai = angleIndex(angle);
  const rq = ruin >= 0.95 ? 4 : Math.min(3, Math.floor(ruin * 4));
  const cq = cut >= 1 ? 8 : Math.max(1, Math.floor(cut * 8));
  const key = `${name}:${variant}:${ai}:${rq}:${cq}`;
  let b = baked.get(key);
  if (b) {
    baked.delete(key);
    baked.set(key, b);
    return b;
  }
  b = bake(model(name, variant), (ai / ANGLE_STEPS) * Math.PI * 2, rq / 4, cq / 8);
  baked.set(key, b);
  if (baked.size > MAX_BAKED) baked.delete(baked.keys().next().value!);
  return b;
}

function bake(m: VoxelModel, angle: number, ruin: number, cut: number): Baked {
  const c = Math.cos(angle), s = Math.sin(angle);
  const hw = m.w / 2, hd = m.d / 2;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (const [x, y] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    const rx = (x * c - y * s) * BAKE, ry = (x * s + y * c) * BAKE * SQ;
    minx = Math.min(minx, rx); maxx = Math.max(maxx, rx);
    miny = Math.min(miny, ry); maxy = Math.max(maxy, ry);
  }
  const topZ = Math.max(1, Math.ceil(m.h * cut));
  const W = Math.ceil(maxx - minx) + 4;
  const H = Math.ceil(maxy - miny + topZ * BAKE) + 4;
  const ax = -minx + 2, ay = -miny + topZ * BAKE + 2;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ctx = out.getContext('2d')!;

  const rubble = ruin >= 0.95;
  const keepH = rubble ? Math.max(2, Math.floor(m.h * 0.28)) : m.h;
  // 層の色（上面と側面）。ブラウザの描画を通さず、自前で 1 枚の画素列に組み立てる。
  // （層ごとの小さな canvas を書き換えて drawImage で重ねる方式は、環境によって
  //   書き換え前の古い絵が重ねられ、上の層が同じ絵の繰り返しになることがあった。）
  const td = new Uint32Array(m.w * m.d), sd = new Uint32Array(m.w * m.d);
  const od = new Uint8ClampedArray(W * H * 4);

  const present = (x: number, y: number, z: number): number => {
    if (z >= topZ || z >= keepH) return 0;
    const v = m.vox[m.idx(x, y, z)];
    if (!v) return 0;
    if (ruin > 0) {
      const hz = z / m.h;
      if (rubble) {
        if (hash3(x, y, z * 7 + 3) < 0.3) return 0;
      } else {
        // 崩れは塊で起きる。上ほど崩れやすい。
        const n = noise3(x / 6, y / 6, z / 5, 11);
        if (n < ruin * (0.15 + 0.75 * hz * hz) - 0.05) return 0;
      }
    }
    return v;
  };

  // 層の画像（m.w × m.d）を、回して縦につぶし、off 画素だけ持ち上げて置く。最も近い画素を取る。
  // 画面 (X, Y) から層の座標へ：変換 [a c; b d] の逆。
  const a = c * BAKE, b = s * BAKE * SQ, cc = -s * BAKE, d = c * BAKE * SQ;
  const det = a * d - cc * b;
  const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const ia = d / det, ib = -cc / det, ic = -b / det, id = a / det;
  const o32 = new Uint32Array(od.buffer);
  // 1 層ぶんの対応（書く画素の位置と、層の中の位置）。層の厚み BAKE 画素は、これを縦にずらして書く。
  const mapDst = new Int32Array(W * H), mapSrc = new Int32Array(W * H);
  const mapLayer = (filled: Uint32Array, off: number): number => {
    const e = ax, f = ay - off;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [lx, ly] of corners) {
      const X = a * lx + cc * ly + e, Y = b * lx + d * ly + f;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    const X0 = Math.max(0, Math.floor(x0)), X1 = Math.min(W - 1, Math.ceil(x1));
    const Y0 = Math.max(0, Math.floor(y0)), Y1 = Math.min(H - 1, Math.ceil(y1));
    const mw = m.w, md = m.d;
    let n = 0;
    for (let Y = Y0; Y <= Y1; Y++) {
      const py = Y + 0.5 - f, px0 = X0 + 0.5 - e;
      // 行の中では、層の座標は X に比例して進む。
      let lx = ia * px0 + ib * py + hw, ly = ic * px0 + id * py + hd;
      let o = X0 + Y * W;
      for (let X = X0; X <= X1; X++, o++, lx += ia, ly += ic) {
        if (lx < 0 || ly < 0 || lx >= mw || ly >= md) continue;
        const si = (lx | 0) + (ly | 0) * mw;
        if (!filled[si]) continue;
        mapDst[n] = o;
        mapSrc[n++] = si;
      }
    }
    return n;
  };

  for (let z = 0; z < Math.min(topZ, keepH); z++) {
    td.fill(0);
    sd.fill(0);
    let any = false;
    const ground = 0.8 + 0.2 * Math.min(1, z / 6);
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const v = present(x, y, z);
        if (!v) continue;
        any = true;
        let col = v & 0xffffff;
        if (ruin > 0) {
          // 焦げも斑ではなく、煤けた広がりとして。
          const n = noise3(x / 7, y / 7, z / 6, 29);
          const burn = Math.max(0, Math.min(1, (ruin * 0.9 - n) * 3));
          if (burn > 0) col = shade(col, 1 - burn * (0.5 + 0.15 * hash3(x, y, z)));
        }
        const covered = z + 1 < m.h && present(x, y, z + 1) !== 0;
        const i = x + y * m.w;
        // 画素列にそのまま書ける並び（下位から R・G・B・A）。A=255 なので 0（なし）と区別できる。
        td[i] = rgba(shade(col, (covered ? 0.82 : 1.06) * ground));
        sd[i] = rgba(shade(col, 0.66 * ground));
      }
    if (!any) continue;
    const n = mapLayer(td, z * BAKE);
    for (let k = 0; k < BAKE; k++) {
      const src = k === BAKE - 1 ? td : sd, shift = k * W;
      for (let j = 0; j < n; j++) {
        const o = mapDst[j] - shift;
        if (o >= 0) o32[o] = src[mapSrc[j]];
      }
    }
  }
  const img = ctx.createImageData(W, H);
  img.data.set(od);
  ctx.putImageData(img, 0, 0);
  return { canvas: out, ax, ay, h: topZ };
}

/** 0xRRGGBB を、画素列（リトルエンディアン）に書く 32 ビットの RGBA へ。 */
function rgba(c: number): number {
  return ((255 << 24) | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
}

/** なめらかな 3 次元ノイズ（0..1）。 */
function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (a: number, b: number, c: number) => hash3(a + seed * 131, b - seed * 71, c + seed * 17);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}

/** 事前に焼いておく（読み込み時のカクつきを減らす）。 */
export function prewarm(names: [ModelName, number][], angle: number): void {
  for (const [n, v] of names) getBaked(n, v, angle);
}
