// スプライトスタッキング。ボクセルモデルを層ごとに回して重ね、1 枚の画像に焼き込む。
// 角度（16 方向）・傷み・建設の進み具合ごとにキャッシュする。
import { VoxelModel, hash3, shade, setColorSalt } from './voxel';
import { buildModel, type ModelName } from '../art/models';

/** 画面の縦のつぶれ（見下ろしの角度）。 */
export const SQ = 0.5;
// 焼き込みの細かさ：焼いた絵の 1 画素が、ワールドの 1 単位（人物のドット 1 つ）になるように焼く。
// 1 ボクセルを scale 単位の大きさで描くモデル（建物は 2.5）は、1 ボクセルを scale 画素で焼く。
// こうして、建物・木・人物のドットの太さを画面の上でそろえる（設計書 §10）。
// scale が FINE_FROM 以上の大きなモデルは、1 ボクセルを縦横高さ 2 つずつに割った細かいモデルにしてから焼く（fineModel）。
const FINE_FROM = 2;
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

/** 覚えておく細かいモデルの数（細かいモデルは元の 8 倍の大きさなので、長く使っていない物から捨てる）。 */
const MAX_FINE_MODELS = 32;

export function model(name: ModelName, variant: number, fine = 1): VoxelModel {
  const key = `${name}:${variant}:${fine}`;
  let m = models.get(key);
  if (m) {
    models.delete(key);
    models.set(key, m);
    return m;
  }
  m = fine > 1 ? fineModel(name, variant) : buildModel(name, variant);
  models.set(key, m);
  if (fine > 1) {
    const fineKeys = [...models.keys()].filter((k) => !k.endsWith(':1'));
    if (fineKeys.length > MAX_FINE_MODELS) models.delete(fineKeys[0]);
  }
  return m;
}

/**
 * 細かいモデル：1 ボクセルを縦横高さ 2 つずつに割る。
 * 同じモデルを色の塩（voxel.ts の setColorSalt）を変えて 8 回組み、割った 8 つのボクセルに 1 組ずつ色を使う。
 * 形（ボクセルがあるかどうか）は塩 0 の組だけで決めるので形は変わらず、色の選び方（石の色・むら・煤・苔）だけが細かい升目ごとに変わる。
 * 塩を変えた組でその場所が空なら、塩 0 の組の色を使う。
 * これで、ボクセルの大きさの色の塊がほどけ、人物のドットと同じ細かさの模様になる（設計書 §10）。
 */
export function fineModel(name: ModelName, variant: number): VoxelModel {
  const parts: VoxelModel[] = [];
  try {
    for (let k = 0; k < 8; k++) {
      setColorSalt(k);
      parts.push(buildModel(name, variant));
    }
  } finally {
    setColorSalt(0);
  }
  const c = parts[0];
  const m = new VoxelModel(c.w * 2, c.d * 2, c.h * 2);
  m.fine = 2;
  for (let z = 0; z < c.h; z++)
    for (let y = 0; y < c.d; y++)
      for (let x = 0; x < c.w; x++) {
        const i = c.idx(x, y, z);
        if (!c.vox[i]) continue;
        for (let k = 0; k < 8; k++) {
          const v = parts[k].vox[i] || c.vox[i];
          m.vox[m.idx(x * 2 + (k & 1), y * 2 + ((k >> 1) & 1), z * 2 + (k >> 2))] = v;
        }
      }
  for (const l of c.lights) m.light(l.x * 2 + 0.5, l.y * 2 + 0.5, l.z * 2 + 0.5, l.radius * 2);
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
export function getBaked(name: ModelName, variant: number, angle: number, ruin = 0, cut = 1, scale = 1): Baked {
  const ai = angleIndex(angle);
  const rq = ruin >= 0.95 ? 4 : Math.min(3, Math.floor(ruin * 4));
  const cq = cut >= 1 ? 8 : Math.max(1, Math.floor(cut * 8));
  const key = `${name}:${variant}:${ai}:${rq}:${cq}:${scale}`;
  const fine = scale >= FINE_FROM ? 2 : 1;
  let b = baked.get(key);
  if (b) {
    baked.delete(key);
    baked.set(key, b);
    return b;
  }
  b = bake(model(name, variant, fine), (ai / ANGLE_STEPS) * Math.PI * 2, rq / 4, cq / 8, scale / fine);
  baked.set(key, b);
  if (baked.size > MAX_BAKED) baked.delete(baked.keys().next().value!);
  return b;
}

/** res：1 ボクセルを何画素で焼くか（ボクセルの大きさ＝ワールドの単位数）。 */
function bake(m: VoxelModel, angle: number, ruin: number, cut: number, res: number): Baked {
  const c = Math.cos(angle), s = Math.sin(angle);
  const hw = m.w / 2, hd = m.d / 2;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (const [x, y] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) {
    const rx = (x * c - y * s) * res, ry = (x * s + y * c) * res * SQ;
    minx = Math.min(minx, rx); maxx = Math.max(maxx, rx);
    miny = Math.min(miny, ry); maxy = Math.max(maxy, ry);
  }
  const topZ = Math.max(1, Math.ceil(m.h * cut));
  const W = Math.ceil(maxx - minx) + 4;
  const lift = (z: number) => Math.round(z * res); // 層 z の底を持ち上げる画素
  const H = Math.ceil(maxy - miny + lift(topZ)) + 4;
  const ax = -minx + 2, ay = -miny + lift(topZ) + 2;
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

  // 崩れ・焦げの模様は、細かいモデルでも元のボクセルの大きさで決める。
  const F = m.fine;
  const present = (x: number, y: number, z: number): number => {
    if (z >= topZ || z >= keepH) return 0;
    const v = m.vox[m.idx(x, y, z)];
    if (!v) return 0;
    if (ruin > 0) {
      const hz = z / m.h;
      if (rubble) {
        if (hash3(Math.floor(x / F), Math.floor(y / F), Math.floor(z / F) * 7 + 3) < 0.3) return 0;
      } else {
        // 崩れは塊で起きる。上ほど崩れやすい。
        const n = noise3(x / (6 * F), y / (6 * F), z / (5 * F), 11);
        if (n < ruin * (0.15 + 0.75 * hz * hz) - 0.05) return 0;
      }
    }
    return v;
  };

  // 層の画像（m.w × m.d）を、回して縦につぶし、off 画素だけ持ち上げて置く。最も近い画素を取る。
  // 画面 (X, Y) から層の座標へ：変換 [a c; b d] の逆。
  const a = c * res, b = s * res * SQ, cc = -s * res, d = c * res * SQ;
  const det = a * d - cc * b;
  const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const ia = d / det, ib = -cc / det, ic = -b / det, id = a / det;
  const o32 = new Uint32Array(od.buffer);
  // 1 層ぶんの対応（書く画素の位置と、層の中の位置）。層の厚み（lift の差、res が端数なら層ごとに 1 画素違う）は、これを縦にずらして書く。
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
    const ground = 0.8 + 0.2 * Math.min(1, z / (6 * F));
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const v = present(x, y, z);
        if (!v) continue;
        any = true;
        let col = v & 0xffffff;
        if (ruin > 0) {
          // 焦げも斑ではなく、煤けた広がりとして。
          const n = noise3(x / (7 * F), y / (7 * F), z / (6 * F), 29);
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
    const n = mapLayer(td, lift(z));
    const thick = Math.max(1, lift(z + 1) - lift(z));
    for (let k = 0; k < thick; k++) {
      const src = k === thick - 1 ? td : sd, shift = k * W;
      for (let j = 0; j < n; j++) {
        const o = mapDst[j] - shift;
        if (o >= 0) o32[o] = src[mapSrc[j]];
      }
    }
  }
  const img = ctx.createImageData(W, H);
  img.data.set(od);
  ctx.putImageData(img, 0, 0);
  return { canvas: out, ax, ay, h: topZ / F };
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
