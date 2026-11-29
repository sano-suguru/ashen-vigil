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
  ctx.imageSmoothingEnabled = false;

  const rubble = ruin >= 0.95;
  const keepH = rubble ? Math.max(2, Math.floor(m.h * 0.28)) : m.h;
  const layerTop = document.createElement('canvas');
  const layerSide = document.createElement('canvas');
  layerTop.width = layerSide.width = m.w;
  layerTop.height = layerSide.height = m.d;
  const tctx = layerTop.getContext('2d')!, sctx = layerSide.getContext('2d')!;
  const timg = tctx.createImageData(m.w, m.d), simg = sctx.createImageData(m.w, m.d);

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

  for (let z = 0; z < Math.min(topZ, keepH); z++) {
    const td = timg.data, sd = simg.data;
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
        const top = shade(col, (covered ? 0.82 : 1.06) * ground);
        const side = shade(col, 0.66 * ground);
        const i = (x + y * m.w) * 4;
        td[i] = (top >> 16) & 255; td[i + 1] = (top >> 8) & 255; td[i + 2] = top & 255; td[i + 3] = 255;
        sd[i] = (side >> 16) & 255; sd[i + 1] = (side >> 8) & 255; sd[i + 2] = side & 255; sd[i + 3] = 255;
      }
    if (!any) continue;
    tctx.putImageData(timg, 0, 0);
    sctx.putImageData(simg, 0, 0);
    for (let k = 0; k < BAKE; k++) {
      const off = z * BAKE + k;
      ctx.setTransform(c * BAKE, s * BAKE * SQ, -s * BAKE, c * BAKE * SQ, ax, ay - off);
      ctx.drawImage(k === BAKE - 1 ? layerTop : layerSide, -hw, -hd);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { canvas: out, ax, ay, h: topZ };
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
