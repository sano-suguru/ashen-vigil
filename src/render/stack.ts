// スプライトスタッキング。ボクセルモデルを層ごとに回して重ね、1 枚の画像に焼き込む。
// 角度（16 方向）・傷み・建設の進み具合ごとにキャッシュする。
import { VoxelModel, hash3, shade } from './voxel';
import { buildModel, type ModelName } from '../art/models';

/** 画面の縦のつぶれ（見下ろしの角度）。 */
export const SQ = 0.5;
// 焼き込みの細かさ：焼いた絵の 1 画素が、ワールドの 1 単位（人物のドット 1 つ）になるように焼く。
// 1 ボクセルを scale 単位の大きさで描くモデル（建物は 2.5）は、1 ボクセルを scale 画素で焼く。
// こうして、建物・木・人物のドットの太さを画面の上でそろえる（設計書 §10）。
export const ANGLE_STEPS = 16;

export interface Baked {
  canvas: HTMLCanvasElement;
  /**
   * 面の向きの絵（canvas と同じ大きさ）。画素ごとに面の向きを色にして入れる（R：画面の右、G：手前、B：上。-1..1 を 0..255 に）。
   * 仕上げで、灯りに向いた面だけを照らすのに使う（post.ts）。
   */
  normal: HTMLCanvasElement;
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
export function getBaked(name: ModelName, variant: number, angle: number, ruin = 0, cut = 1, scale = 1): Baked {
  const ai = angleIndex(angle);
  const rq = ruin >= 0.95 ? 4 : Math.min(3, Math.floor(ruin * 4));
  const cq = cut >= 1 ? 8 : Math.max(1, Math.floor(cut * 8));
  const key = `${name}:${variant}:${ai}:${rq}:${cq}:${scale}`;
  let b = baked.get(key);
  if (b) {
    baked.delete(key);
    baked.set(key, b);
    return b;
  }
  b = bake(model(name, variant), (ai / ANGLE_STEPS) * Math.PI * 2, rq / 4, cq / 8, scale);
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
  const sn = new Uint32Array(m.w * m.d), tn = new Uint32Array(m.w * m.d);
  // 上にボクセルが積まれているか（厚みが 1 画素の層では、上が塞がった所は側面の色で描く）。
  const cov = new Uint8Array(m.w * m.d);
  const od = new Uint8ClampedArray(W * H * 4), nd = new Uint8ClampedArray(W * H * 4);
  const n32 = new Uint32Array(nd.buffer);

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
  const a = c * res, b = s * res * SQ, cc = -s * res, d = c * res * SQ;
  const det = a * d - cc * b;
  const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  const ia = d / det, ib = -cc / det, ic = -b / det, id = a / det;
  const o32 = new Uint32Array(od.buffer);
  // 1 層ぶんの対応（書く画素の位置と、層の中の位置）。層の厚み（lift の差、res が端数なら層ごとに 1 画素違う）は、これを縦にずらして書く。
  const mapDst = new Int32Array(W * H), mapSrc = new Int32Array(W * H), mapSub = new Int32Array(W * H);
  // ボクセルの中の細かさ：1 ボクセルを 2 画素以上で焼く大きなモデル（建物など）だけ、ボクセルの中に模様を足す。
  const detail = res >= 2;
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
        if (detail) {
          // ボクセルの中の位置（細かい升目の番号と、ボクセルの縁にかかるか）。
          const fu = lx - (lx | 0), fv = ly - (ly | 0);
          const edge = fu * res < 1 || fv * res < 1 ? 1 : 0;
          mapSub[n] = ((fu * res) | 0) | (((fv * res) | 0) << 4) | (edge << 8);
        }
        mapSrc[n++] = si;
      }
    }
    return n;
  };

  // 隣のボクセル（モデルの外は空）。
  const near = (x: number, y: number, z: number): number => (x >= 0 && y >= 0 && x < m.w && y < m.d ? present(x, y, z) : 0);
  for (let z = 0; z < Math.min(topZ, keepH); z++) {
    td.fill(0);
    sd.fill(0);
    cov.fill(0);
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
        sn[i] = sideNormal(x, y, z, c, s, near);
        // 上に積まれたボクセルの上面は、壁の途中の 1 行なので、上でなく側面の向きにする（上向きにすると層ごとの縞になる）。
        tn[i] = covered ? sn[i] : N_UP;
        cov[i] = covered ? 1 : 0;
      }
    if (!any) continue;
    const n = mapLayer(td, lift(z));
    const thick = Math.max(1, lift(z + 1) - lift(z));
    for (let k = 0; k < thick; k++) {
      const top = k === thick - 1, src = top ? td : sd, shift = k * W;
      // 厚みが 1 画素の層（1 ボクセルを 2 画素未満で焼くモデルでは多い）は上面の行しかないので、
      // 上が塞がった所（壁の途中）は側面の色と向きで描き、側面の陰がなくならないようにする。
      const thin = thick === 1;
      if (!detail) {
        for (let j = 0; j < n; j++) {
          const o = mapDst[j] - shift;
          if (o < 0) continue;
          const si = mapSrc[j], side = !top || (thin && cov[si] === 1);
          o32[o] = side ? sd[si] : td[si];
          n32[o] = side ? sn[si] : tn[si];
        }
        continue;
      }
      for (let j = 0; j < n; j++) {
        const o = mapDst[j] - shift;
        if (o < 0) continue;
        const si = mapSrc[j], sub = mapSub[j], vx = si % m.w, vy = (si / m.w) | 0;
        o32[o] = mulRgba(src[si], fineShade(vx, vy, z, sub & 15, (sub >> 4) & 15, k, top, (sub >> 8) & 1, thick));
        n32[o] = top ? tn[si] : sn[si];
      }
    }
  }
  const img = ctx.createImageData(W, H);
  img.data.set(od);
  ctx.putImageData(img, 0, 0);
  const nrm = document.createElement('canvas');
  nrm.width = W;
  nrm.height = H;
  const nctx = nrm.getContext('2d')!;
  const nimg = nctx.createImageData(W, H);
  nimg.data.set(nd);
  nctx.putImageData(nimg, 0, 0);
  return { canvas: out, normal: nrm, ax, ay, h: topZ };
}

/**
 * ボクセルの中の 1 画素の明るさの倍率（建物など、1 ボクセルを 2 画素以上で焼くモデルだけ）。
 * 模様はモデルの座標に結びつけるので、カメラを回しても同じ所に同じ模様が出る。
 * - 細かい升目ごとのわずかなむら（石の肌・木目）。
 * - ボクセルの境目の一部を暗い目地にする（石積み・板の継ぎ目）。全部に入れると縞になるので、ボクセルごとにまばらに。
 */
function fineShade(x: number, y: number, z: number, su: number, sv: number, k: number, top: boolean, edge: number, thick: number): number {
  let f = 1 + (hash3(x * 4 + su, y * 4 + sv, z * 4 + k) - 0.5) * 0.2;
  if (top) {
    if (edge && hash3(x, y, z * 3 + 1) < 0.45) f *= 0.84;
  } else {
    // 側面：層の下の行を目地に。ずらした縦の目地は、層ごとに互い違い。
    if (k === 0 && thick > 1 && hash3(x, y, z * 3 + 2) < 0.55) f *= 0.82;
    else if (edge && ((x + y + z) & 1) === 0 && hash3(x, y, z * 3 + 5) < 0.5) f *= 0.86;
  }
  return f;
}

/** 面の向き（画面の右・手前・上、-1..1）を、面の向きの絵の 1 画素（RGBA）にする。 */
export function packNormal(x: number, y: number, z: number): number {
  const q = (v: number) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  return ((255 << 24) | (q(z) << 16) | (q(y) << 8) | q(x)) >>> 0;
}

/** 上を向いた面。 */
const N_UP = packNormal(0, 0, 1);

/**
 * 側面の向き：隣（東西南北）が空いている向きを足し、モデルの回り（c, s）で画面の向きへ回す。
 * 側面は画面に見えている所なので、奥を向いた答えは手前へ寄せる。少し上も向かせる（角が丸く見えるよう）。
 */
function sideNormal(x: number, y: number, z: number, c: number, s: number, present: (x: number, y: number, z: number) => number): number {
  let nx = 0, ny = 0;
  if (!present(x + 1, y, z)) nx++;
  if (!present(x - 1, y, z)) nx--;
  if (!present(x, y + 1, z)) ny++;
  if (!present(x, y - 1, z)) ny--;
  let sx = nx * c - ny * s, sy = nx * s + ny * c;
  if (sx === 0 && sy === 0) sy = 1;
  sy = Math.max(sy, 0.35);
  const l = Math.hypot(sx, sy, 0.25);
  return packNormal(sx / l, sy / l, 0.25 / l);
}

/** 画素列の 32 ビット RGBA の明るさを f 倍にする（A はそのまま）。 */
function mulRgba(c: number, f: number): number {
  const r = Math.min(255, (c & 255) * f) | 0, g = Math.min(255, ((c >>> 8) & 255) * f) | 0, b = Math.min(255, ((c >>> 16) & 255) * f) | 0;
  return ((c & 0xff000000) | (b << 16) | (g << 8) | r) >>> 0;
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
