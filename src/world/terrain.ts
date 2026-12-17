// 高さと湿り気、土地の種類（バイオーム）。設計書 §15 の 1・§17。
// まず高さを決め、川は低い所をたどる（world.ts）。湿り気は雨の模様に、川の近さと低さを足して決める。
// 土地の種類は高さと湿り気の「順位」で決める（割合が世界ごとにぶれすぎないよう、§15 の 3）。
import { hypot as hypot_ } from '../core/math';
import { RowNoise, RowFbm, valueNoise as valueNoise_, hash2 as hash2_ } from '../core/rng';
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_ } from '../game/constants';
import type { WorldMods } from './traits';
const hypot = hypot_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする
// Vitest は import した値を使うたびにモジュールオブジェクトのプロパティ参照に変換し、ループの中で何倍も遅くなるので、
// 何も import しないファイル（constants・math・rng）の値と関数はローカル変数にコピーして使う（tools/README.md「負荷に気をつける」）。
const valueNoise = valueNoise_, hash2 = hash2_, WORLD_W = WORLD_W_, WORLD_H = WORLD_H_, CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_;

export const B_FARM = 0, B_FOREST = 1, B_SWAMP = 2, B_ASH = 3, B_HIGH = 4, B_BATTLE = 5;
export type Biome = 0 | 1 | 2 | 3 | 4 | 5;
export const BIOME_NAMES = ['荒れた農地', '深い森', '沼地', '灰の荒野', '高地・岩場', '古戦場'];
/** 地図やテストの画像で使う色。 */
export const BIOME_COLORS = ['#7a7a50', '#2f4a2c', '#4a5a4c', '#3a3432', '#8a8478', '#6a4a38'];

/** 高さと湿り気を持つ粗いマスの大きさ。 */
export const TCELL = 16;
export const TW = WORLD_W / TCELL;
export const TH = WORLD_H / TCELL;

export class Terrain {
  /** 粗いマスの高さ・湿り気（0..1）。 */
  readonly h = new Float32Array(TW * TH);
  readonly m = new Float32Array(TW * TH);
  /** 粗いマスの土地の種類。 */
  readonly cb = new Uint8Array(TW * TH);
  /** 細かいマス（歩行グリッドと同じ）の土地の種類。 */
  readonly biome = new Uint8Array(GRID_W * GRID_H);
  /** 高地の崖の高さ（高地の始まりより少し上）。 */
  cliffLevels: number[] = [];
  highLevel = 1;

  constructor(readonly seed: number, readonly mods: WorldMods) {
    // 高さ：大きなうねりに、中くらいの起伏を足す。世界の端は少しだけ高くする（山並みに囲まれた盆地）。
    const fBig = new RowFbm(seed + 101, 3), fMid = new RowFbm(seed + 131, 3), fRain = new RowFbm(seed + 211, 3), fRain2 = new RowFbm(seed + 223, 2);
    for (let ty = 0; ty < TH; ty++)
      for (let tx = 0; tx < TW; tx++) {
        const x = tx * TCELL + TCELL / 2, y = ty * TCELL + TCELL / 2;
        const big = fBig.at(x / 2300, y / 2300);
        const mid = fMid.at(x / 700, y / 700);
        const ex = Math.min(x, WORLD_W - x) / WORLD_W, ey = Math.min(y, WORLD_H - y) / WORLD_H;
        const rim = Math.max(0, 0.08 - Math.min(ex, ey * 2)) * 0.5;
        this.h[tx + ty * TW] = big * 0.68 + mid * 0.32 + rim;
        // 雨の模様（湿り気の元）。
        this.m[tx + ty * TW] = fRain.at(x / 1500, y / 1500) * 0.75 + fRain2.at(x / 420, y / 420) * 0.25;
      }
  }

  /**
   * 水の抜ける辺を開ける（設計書 §48）：その辺の帯では、まわりの山の縁を取り払って低くし、世界全体をその辺へ向けてゆるく傾ける。
   * 川は低い所を流れて、ここから世界の外へ出る。傾けるので、高地は水の抜ける辺から遠い側に寄る（上流は山、下流は開けた低地）。
   */
  openOutlet(edge: 0 | 1 | 2 | 3, a0: number, a1: number): void {
    const across = edge === 0 || edge === 2 ? WORLD_H : WORLD_W;
    const fade = (a1 - a0) * 0.25;
    for (let ty = 0; ty < TH; ty++)
      for (let tx = 0; tx < TW; tx++) {
        const x = tx * TCELL + TCELL / 2, y = ty * TCELL + TCELL / 2;
        const a = edge === 0 || edge === 2 ? x : y;
        const d = edge === 0 ? y : edge === 1 ? WORLD_W - x : edge === 2 ? WORLD_H - y : x;
        const t = d / across;
        // 帯の中ほど 1、帯の端でなめらかに 0。
        const inBand = Math.max(0, Math.min(1, (a - a0) / fade, (a1 - a) / fade));
        const band = inBand * inBand * (3 - 2 * inBand);
        const near = Math.max(0, 1 - d / (across * 0.18));
        this.h[tx + ty * TW] += 0.14 * t - band * near * near * 0.09;
      }
  }

  hAt(x: number, y: number): number {
    return this.sample(this.h, x, y);
  }

  mAt(x: number, y: number): number {
    return this.sample(this.m, x, y);
  }

  private sample(a: Float32Array, x: number, y: number): number {
    const fx = Math.max(0, Math.min(TW - 1.001, x / TCELL - 0.5)), fy = Math.max(0, Math.min(TH - 1.001, y / TCELL - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const i = x0 + y0 * TW;
    const a0 = a[i] + (a[i + 1] - a[i]) * tx, a1 = a[i + TW] + (a[i + TW + 1] - a[i + TW]) * tx;
    return a0 + (a1 - a0) * ty;
  }

  /** 川と湖ができた後：水の近さと低さで湿り気を足し、土地の種類を決める。 */
  classify(riverDist: (x: number, y: number) => number): void {
    this.rowCount = null;
    const N = TW * TH, mods = this.mods;
    for (let i = 0; i < N; i++) {
      const x = (i % TW) * TCELL + TCELL / 2, y = Math.floor(i / TW) * TCELL + TCELL / 2;
      const rd = riverDist(x, y);
      this.m[i] = this.m[i] + Math.max(0, 1 - rd / 520) * 0.32 + (0.5 - this.h[i]) * 0.25;
    }
    // 並べた時に下から p の所の値。全部は並べず、その順位の値だけを選ぶ（copyOf がコピーを作り、選ぶたびにコピーを入れ替える）。
    const q = (s: Float64Array, p: number) => {
      if (!s.length) return 1;
      return selectKth(s, Math.max(0, Math.min(s.length - 1, Math.floor(p * s.length))));
    };
    const copyOf = (arr: ArrayLike<number>) => Float64Array.from(arr);
    const all = copyOf(this.h);
    const highP = Math.min(0.3, 0.14 + mods.highShare);
    this.highLevel = q(all, 1 - highP);
    // 崖は高地の始まりより上の、二本の等高線。
    this.cliffLevels = [q(all, 1 - highP * 0.62), q(all, 1 - highP * 0.25)];
    const medH = q(all, 0.5);
    // 沼：低くて湿った所の上位。
    const swampScore: number[] = [];
    for (let i = 0; i < N; i++) if (this.h[i] < this.highLevel && this.h[i] < medH) swampScore.push(this.m[i] - this.h[i] * 0.6);
    const swampP = Math.max(0.03, 0.09 + mods.swampShare);
    const swampCut = q(copyOf(swampScore), 1 - (swampP * N) / Math.max(1, swampScore.length));
    const rest: number[] = [];
    for (let i = 0; i < N; i++) {
      const h = this.h[i];
      if (h >= this.highLevel) { this.cb[i] = B_HIGH; continue; }
      if (h < medH && this.m[i] - h * 0.6 >= swampCut) { this.cb[i] = B_SWAMP; continue; }
      this.cb[i] = 255;
      rest.push(this.m[i]);
    }
    const ashP = Math.max(0.04, 0.11 + mods.ashShare), forestP = 0.22 + mods.forestShare;
    const restCopy = copyOf(rest);
    const ashCut = q(restCopy, (ashP * N) / Math.max(1, rest.length));
    const forestCut = q(restCopy, 1 - (forestP * N) / Math.max(1, rest.length));
    for (let i = 0; i < N; i++) {
      if (this.cb[i] !== 255) continue;
      this.cb[i] = this.m[i] <= ashCut ? B_ASH : this.m[i] >= forestCut ? B_FOREST : B_FARM;
    }
    this.refine();
  }

  /** 細かいマスへ。境目は少しぎざぎざに。 */
  refine(): void {
    const s = this.seed, nx = new RowNoise(s + 7), ny = new RowNoise(s + 8);
    for (let gy = 0; gy < GRID_H; gy++)
      for (let gx = 0; gx < GRID_W; gx++) {
        const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
        const jx = x + (nx.at(x / 40, y / 40) - 0.5) * 44 + (hash2(gx, gy, s) - 0.5) * 6;
        const jy = y + (ny.at(x / 40, y / 40) - 0.5) * 44 + (hash2(gy, gx, s) - 0.5) * 6;
        const tx = Math.max(0, Math.min(TW - 1, Math.floor(jx / TCELL))), ty = Math.max(0, Math.min(TH - 1, Math.floor(jy / TCELL)));
        this.biome[gx + gy * GRID_W] = this.cb[tx + ty * TW];
      }
  }

  /** 古戦場を塗る（歴史が決めた戦いの場所。沼と高地の上は避ける）。 */
  /** 古戦場を塗る。avoid の円（町の跡）の中は塗らない（町の土地が後から変わらないように。§18）。 */
  paintBattle(cx: number, cy: number, r: number, avoid: { x: number; y: number; r: number }[] = []): void {
    this.rowCount = null;
    const kept = (x: number, y: number) => avoid.some((a) => hypot(x - a.x, y - a.y) < a.r);
    const s = this.seed;
    const g0x = Math.max(0, Math.floor((cx - r * 1.3) / CELL)), g1x = Math.min(GRID_W - 1, Math.ceil((cx + r * 1.3) / CELL));
    const g0y = Math.max(0, Math.floor((cy - r * 1.3) / CELL)), g1y = Math.min(GRID_H - 1, Math.ceil((cy + r * 1.3) / CELL));
    for (let gy = g0y; gy <= g1y; gy++)
      for (let gx = g0x; gx <= g1x; gx++) {
        const x = gx * CELL + 4, y = gy * CELL + 4;
        const k = gx + gy * GRID_W;
        const b = this.biome[k];
        if (b === B_SWAMP || b === B_HIGH) continue;
        const a = Math.atan2(y - cy, x - cx);
        const edge = r * (0.75 + valueNoise(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + 9, s + 61) * 0.5);
        if (hypot(x - cx, y - cy) < edge && !kept(x, y)) this.biome[k] = B_BATTLE;
      }
    for (let ty = 0; ty < TH; ty++)
      for (let tx = 0; tx < TW; tx++) {
        const x = tx * TCELL + 8, y = ty * TCELL + 8;
        if (hypot(x - cx, y - cy) < r * 0.9 && !kept(x, y) && this.cb[tx + ty * TW] !== B_SWAMP && this.cb[tx + ty * TW] !== B_HIGH) this.cb[tx + ty * TW] = B_BATTLE;
      }
  }

  biomeAt(x: number, y: number): Biome {
    const gx = Math.max(0, Math.min(GRID_W - 1, Math.floor(x / CELL))), gy = Math.max(0, Math.min(GRID_H - 1, Math.floor(y / CELL)));
    return this.biome[gx + gy * GRID_W] as Biome;
  }

  /** 円の中で一番多い土地の種類。 */
  biomeAround(x: number, y: number, r: number): Biome {
    return this.biomeShare(x, y, r).biome;
  }

  /**
   * 種類ごとの、行の先頭からの数（rowCount[b][ty * (TW + 1) + tx] は、行 ty の tx より前のマスに b がいくつあるか）。
   * 円の一行ぶんを引き算一つで数えるため。cb を塗り替えたら捨てる。
   */
  private rowCount: Uint16Array[] | null = null;

  private counts(): Uint16Array[] {
    if (this.rowCount) return this.rowCount;
    const rc = Array.from({ length: 6 }, () => new Uint16Array((TW + 1) * TH)); // 一行の数は TW を超えない
    for (let ty = 0; ty < TH; ty++) {
      const o = ty * (TW + 1);
      for (let tx = 0; tx < TW; tx++) {
        const c = this.cb[tx + ty * TW];
        for (let b = 0; b < 6; b++) rc[b][o + tx + 1] = rc[b][o + tx] + (b === c ? 1 : 0);
      }
    }
    return (this.rowCount = rc);
  }

  /** 円の中で一番多い土地の種類と、それが円の中で占める割合（境目かどうかを見る）。 */
  biomeShare(x: number, y: number, r: number): { biome: Biome; share: number } {
    // 円の中の点を TCELL おきに取ってマスを数える。一行の点は続いたマスに一つずつ落ちるので、行の端のマスだけ求めて数を引く。
    // （x + dx の丸めがマスの境目にちょうど乗る時だけ、点ごとに数えた時と一つ違いうるが、乱数で決まる中心では起きない程度。r は呼ぶ側の整数の半径）。
    const rc = this.counts();
    const cnt = [0, 0, 0, 0, 0, 0];
    for (let dy = -r; dy <= r; dy += TCELL) {
      const ty = Math.floor((y + dy) / TCELL);
      if (ty < 0 || ty >= TH) continue;
      const last = Math.floor((2 * r) / TCELL);
      let k0 = 0, k1 = last;
      while (k0 <= last && (-r + k0 * TCELL) ** 2 + dy * dy > r * r) k0++;
      if (k0 > last) continue;
      while ((-r + k1 * TCELL) ** 2 + dy * dy > r * r) k1--;
      const lo = -r + k0 * TCELL, hi = -r + k1 * TCELL;
      const t0 = Math.max(0, Math.floor((x + lo) / TCELL)), t1 = Math.min(TW - 1, Math.floor((x + hi) / TCELL));
      if (t1 < t0) continue;
      const o = ty * (TW + 1);
      for (let b = 0; b < 6; b++) cnt[b] += rc[b][o + t1 + 1] - rc[b][o + t0];
    }
    let best = 0, all = 0;
    for (let i = 0; i < 6; i++) all += cnt[i];
    for (let i = 1; i < 6; i++) if (cnt[i] > cnt[best]) best = i;
    return { biome: best as Biome, share: all ? cnt[best] / all : 0 };
  }

  /** 土地の種類の割合（テスト用）。 */
  shares(): number[] {
    const cnt = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < this.cb.length; i++) cnt[this.cb[i]]++;
    return cnt.map((c) => c / this.cb.length);
  }
}

/** a を入れ替えて、小さい方から k 番目（0 から）の値を返す（並べた時の a[k]）。 */
export function selectKth(a: Float64Array, k: number): number {
  let lo = 0, hi = a.length - 1;
  while (hi > lo) {
    const mid = (lo + hi) >> 1;
    // 真ん中・両端の中ほどの値を区切りにする（並んだ値でも遅くならない）。
    const x = a[lo], y = a[mid], z = a[hi];
    const pivot = x < y ? (y < z ? y : x < z ? z : x) : x < z ? x : y < z ? z : y;
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < pivot) i++;
      while (a[j] > pivot) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else return a[k];
  }
  return a[k];
}
