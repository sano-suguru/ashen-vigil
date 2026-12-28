// ボクセルモデル。スプライトスタッキングの元データ。
// 1ボクセル = ワールドの1単位。x は東、y は南、z は上。
// 色は 0xRRGGBB。0 は空。
// 色の上位 7 ビット（25..31）には素材（模様の描き方）を入れられる（withMat）。焼く時に素材ごとの模様を描く（stack.ts）。

/** 画面の縦のつぶれ（見下ろしの角度）。 */
export const SQ = 0.5;

/** 素材。焼く時に、ボクセルより細かい「形のある模様」を描く。0 は素材なし。 */
export const MAT = { stone: 1, board: 2, slate: 3, shingle: 4, thatch: 5, beam: 6, pane: 7, sash: 8, snowShingle: 9 } as const;

/** litPanes のフラグ：灯りの一番明るく照るガラス。 */
export const LIT_PANE_HI = 4;

/** 色に素材を付ける。 */
export function withMat(c: number, mat: number): number {
  return ((c & 0xffffff) | (mat << 25)) >>> 0;
}

/** ボクセルの値（または色）の素材。 */
export function matOf(v: number): number {
  return v >>> 25;
}

export class VoxelModel {
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly vox: Uint32Array;
  /** 元のモデルを切った一切れの時、元のモデルの中の x のずれ。傷みの欠け方・焦げ・模様を、元のモデルのその所と揃える（切れごとに同じ雑音を繰り返さない）。 */
  ox = 0;
  /** 切る前の元のモデル（切れの時）。切り口の向こうの隣を、空ではなく元のモデルから見る（切り口が壁の端のように照らされない）。 */
  src?: VoxelModel;
  /**
   * 焼く時に表面をボクセルより細かく削る板屋根（切妻）。axis は棟の通る向き（y：南北、x：東西）。
   * ridge は棟を横切る向きの棟の位置、lo..hi は棟に沿った屋根の範囲。slipLo・slipHi は、棟より座標の小さい側・大きい側の斜面で、
   * 軒に近い板がずり下がった所（棟に沿った範囲）。seed は板の並びの揺らぎをモデルごとに変える（民家は 0。倉庫は別の種で、民家と同じ並びにならない）。
   * rafters は、棟のたわみを垂木の所で支えて棟の線を波打たせる（型1の民家だけ）。
   */
  shingleRoof?: { axis: 'x' | 'y'; ridge: number; peak: number; slope: number; halfWidth: number; lo: number; hi: number; slipLo: [number, number]; slipHi: [number, number]; seed: number; rafters?: boolean };
  /** 小ぶりな切石を互い違いに積む。 */
  smallStones = false;
  /** 点灯する窓のガラス（各ボクセル。下の 2 ビットが 1 なら夜明けまで、2 なら夜半まで灯る。LIT_PANE_HI は一番明るく照る一枚）。 */
  litPanes?: Uint8Array;
  /** 窓の灯りや炎など、夜に光らせたい位置（モデル座標）。 */
  lights: { x: number; y: number; z: number; radius: number }[] = [];
  /** 煙突の口（モデル座標）。人の住む家から煙を出す。 */
  chimneys: { x: number; y: number; z: number }[] = [];

  constructor(w: number, d: number, h: number) {
    this.w = w;
    this.d = d;
    this.h = h;
    this.vox = new Uint32Array(w * d * h);
  }

  idx(x: number, y: number, z: number): number {
    return x + (y + z * this.d) * this.w;
  }

  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.d && z < this.h;
  }

  get(x: number, y: number, z: number): number {
    x = Math.round(x);
    y = Math.round(y);
    z = Math.round(z);
    return this.inside(x, y, z) ? this.vox[this.idx(x, y, z)] : 0;
  }

  /** 1ボクセル置く。color に 0 を渡すと消す。 */
  put(x: number, y: number, z: number, color: number): void {
    x = Math.round(x);
    y = Math.round(y);
    z = Math.round(z);
    if (this.inside(x, y, z)) this.vox[this.idx(x, y, z)] = color === 0 ? 0 : (color & 0xfeffffff) | 0x1000000;
  }

  /** 直方体を塗る（両端を含む）。color は数値か、座標から色を返す関数。 */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: ColorFn): void {
    const ax = Math.round(Math.min(x0, x1)), bx = Math.round(Math.max(x0, x1));
    const ay = Math.round(Math.min(y0, y1)), by = Math.round(Math.max(y0, y1));
    const az = Math.round(Math.min(z0, z1)), bz = Math.round(Math.max(z0, z1));
    for (let z = az; z <= bz; z++)
      for (let y = ay; y <= by; y++)
        for (let x = ax; x <= bx; x++) this.put(x, y, z, typeof color === 'number' ? color : color(x, y, z));
  }

  /** 楕円体を塗る。中心と半径。 */
  ell(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: ColorFn): void {
    for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++)
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
          if (dx * dx + dy * dy + dz * dz <= 1) this.put(x, y, z, typeof color === 'number' ? color : color(x, y, z));
        }
  }

  /** 円柱（z 方向）。 */
  cyl(cx: number, cy: number, z0: number, z1: number, r: number, color: ColorFn): void {
    for (let z = Math.round(z0); z <= Math.round(z1); z++)
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          const dx = x - cx, dy = y - cy;
          if (dx * dx + dy * dy <= r * r) this.put(x, y, z, typeof color === 'number' ? color : color(x, y, z));
        }
  }

  /** 2点を結ぶ太さ r の棒。 */
  beam(a: [number, number, number], b: [number, number, number], r: number, color: ColorFn): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const steps = Math.max(1, Math.ceil(len * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      if (r <= 0.5) this.put(x, y, z, typeof color === 'number' ? color : color(x, y, z));
      else this.ell(x, y, z, r, r, r, color);
    }
  }

  /** 光源を登録（モデル座標）。 */
  light(x: number, y: number, z: number, radius: number): void {
    this.lights.push({ x, y, z, radius });
  }
}

export type ColorFn = number | ((x: number, y: number, z: number) => number);

/** 決定的なハッシュ（0..1）。模様のばらつきに使う。 */
export function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** 色を明るく/暗くする。f > 1 で明るく。素材はそのまま残す。 */
export function shade(color: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((color & 255) * f)));
  return ((r << 16) | (g << 8) | b | (color & 0xfe000000)) >>> 0;
}

/** パレットからハッシュで1色選ぶ。 */
export function pick(palette: readonly number[], x: number, y: number, z: number): number {
  return palette[Math.floor(hash3(x, y, z) * palette.length) % palette.length];
}
