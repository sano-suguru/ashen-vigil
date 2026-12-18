// シードから決まる乱数とノイズ。

export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  get state(): number {
    return this.s;
  }
  set state(v: number) {
    // 途中の状態は 0 にもなるので、初期シードと違って 1 に置き換えない。
    this.s = v >>> 0;
  }
  /** 0 以上 1 未満。mulberry32。 */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** 値ノイズ（0..1）。 */
export function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * valueNoise と同じ値を返す値ノイズ。同じマスを続けて引く時は四隅の乱数を引き直さず、右隣のマスへ移る時は二隅だけ引く。
 * ピクセルを左から右へ走るループで、ピクセルより大きなマスのノイズを引く時に使う（どんな順に引いても値は valueNoise と同じ）。
 */
export class RowNoise {
  private xi = NaN;
  private yi = NaN;
  private a = 0;
  private b = 0;
  private c = 0;
  private d = 0;
  constructor(private readonly seed: number) {}

  at(x: number, y: number): number {
    const xi = Math.floor(x), yi = Math.floor(y);
    if (xi !== this.xi || yi !== this.yi) {
      const s = this.seed;
      if (yi === this.yi && xi === this.xi + 1) {
        this.a = this.b; this.c = this.d;
      } else {
        this.a = hash2(xi, yi, s); this.c = hash2(xi, yi + 1, s);
      }
      this.b = hash2(xi + 1, yi, s); this.d = hash2(xi + 1, yi + 1, s);
      this.xi = xi; this.yi = yi;
    }
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = this.a, b = this.b, c = this.c, d = this.d;
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
}

/**
 * 横 n ドット（x0 から）の帯の、一行ぶんの valueNoise(x / scale, y / scale, seed) をまとめて引く（値は valueNoise と同じ）。
 * 列ごとのマスの番号とマスの中の位置は始めに一度だけ求め、四隅の乱数はマスの行が変わった時だけ引き直す。
 * 地面のチャンクのように、同じ帯を上から一行ずつ、どのドットでも引くノイズに使う。
 */
export class BandNoise {
  /** いまの行の値。row() が書き直す。 */
  readonly out: Float64Array;
  private readonly colXi: Int32Array;
  private readonly colU: Float64Array;
  private readonly xi0: number;
  /** いまのマスの行の、上の隅と下の隅の乱数（左のマスから順に）。 */
  private readonly top: Float64Array;
  private readonly bot: Float64Array;
  private yi = NaN;
  constructor(private readonly seed: number, private readonly scale: number, x0: number, n: number) {
    this.out = new Float64Array(n);
    this.colXi = new Int32Array(n);
    this.colU = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const fx = (x0 + i) / scale, xi = Math.floor(fx), xf = fx - xi;
      this.colXi[i] = xi;
      this.colU[i] = xf * xf * (3 - 2 * xf);
    }
    this.xi0 = this.colXi[0];
    const cells = this.colXi[n - 1] - this.xi0 + 2;
    this.top = new Float64Array(cells);
    this.bot = new Float64Array(cells);
  }

  row(y: number): Float64Array {
    const fy = y / this.scale, yi = Math.floor(fy), yf = fy - yi;
    const top = this.top, bot = this.bot, xi0 = this.xi0;
    if (yi !== this.yi) {
      this.yi = yi;
      for (let k = 0; k < top.length; k++) { top[k] = hash2(xi0 + k, yi, this.seed); bot[k] = hash2(xi0 + k, yi + 1, this.seed); }
    }
    const v = yf * yf * (3 - 2 * yf);
    const out = this.out, colXi = this.colXi, colU = this.colU;
    for (let i = 0; i < out.length; i++) {
      const k = colXi[i] - xi0, u = colU[i];
      const a = top[k], b = top[k + 1], c = bot[k], d = bot[k + 1];
      out[i] = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    return out;
  }
}

/** フラクタルノイズ（0..1）。 */
export function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * fbm と同じ値を返す。オクターブごとに RowNoise を持つので、ピクセルを左から右へ走るループで速く引ける
 * （どんな順に引いても値は fbm と同じ）。
 */
export class RowFbm {
  private readonly n: RowNoise[];
  constructor(seed: number, private readonly octaves = 4) {
    this.n = Array.from({ length: octaves }, (_, i) => new RowNoise(seed + i * 101));
  }

  at(x: number, y: number): number {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let i = 0; i < this.octaves; i++) {
      sum += this.n[i].at(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }
}

export { hash2 };
