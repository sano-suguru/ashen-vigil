// ボクセルモデル。スプライトスタッキングの元データ。
// 1ボクセル = ワールドの1単位。x は東、y は南、z は上。
// 色は 0xRRGGBB。0 は空。

export class VoxelModel {
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly vox: Uint32Array;
  /** 1 ボクセルを細かく割った数（1 なら割っていない。2 なら縦横高さを 2 つずつに割った細かいモデル）。 */
  fine = 1;
  /** 窓の灯りや炎など、夜に光らせたい位置（モデル座標）。 */
  lights: { x: number; y: number; z: number; radius: number }[] = [];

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
    if (this.inside(x, y, z)) this.vox[this.idx(x, y, z)] = color === 0 ? 0 : (color & 0xffffff) | 0x1000000;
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

/** 決定的なハッシュ（0..1）。模様のばらつきに使う。色の塩（setColorSalt）が 0 でない時は、塩ごとに違う値になる。 */
export function hash3(x: number, y: number, z: number): number {
  return hash3Plain(x + salt * 7919, y + salt * 104729, z + salt * 1299709);
}

/** 色の塩に関わらない決定的なハッシュ（0..1）。大きな模様（値ノイズ）のように、細かいモデルでも塩で変えたくない所に使う。 */
export function hash3Plain(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** 色を明るく/暗くする。f > 1 で明るく。 */
export function shade(color: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((color >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((color >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((color & 255) * f)));
  return (r << 16) | (g << 8) | b;
}

/**
 * 色のばらつきの塩（0 なら普段どおり）。細かいモデルを作る時、同じモデルを塩を変えて 8 回組み、
 * 細かく割ったボクセルごとに違う組の色を使う（stack.ts）。hash3（と、それを使う pick・models.ts の hh・jit）に効く。
 * 形は塩 0 の組だけから取るので、塩でハッシュが変わっても形は変わらない。
 */
let salt = 0;
export function setColorSalt(s: number): void {
  salt = s;
}
export function colorSalt(): number {
  return salt;
}

/**
 * 塩 k の組が受け持つ、細かく割ったボクセルの位置（元のボクセルの中で 0 か 0.5 ずれた所）。
 * なめらかな大きな模様（models.ts の値ノイズ）をこの位置で読むと、模様は途切れずに 2 倍の細かさになる。
 */
export function saltOffset(): readonly [number, number, number] {
  return [(salt & 1) * 0.5, ((salt >> 1) & 1) * 0.5, ((salt >> 2) & 1) * 0.5];
}

/** パレットからハッシュで1色選ぶ。 */
export function pick(palette: readonly number[], x: number, y: number, z: number): number {
  return palette[Math.floor(hash3(x, y, z) * palette.length) % palette.length];
}
