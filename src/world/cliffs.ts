// 崖の形（設計書 §17）。通れないマス（world.ts）・地面の絵の段差と日の影（render/cliffpaint.ts）が、この一つの測り方を使う。
// 形は地形の等高線から取る：崖の物を区切りごとの直線の帯にすると、等高線の曲がる所で帯が折れ、継ぎ目で四角の角が飛び出した。
// 崖の物は、どこに崖があるか（峠・道や集落のそばを空ける・集落を開いて片付ける）だけを決める。物の並びが途切れる所では、
// 崖は低くなって消える（四角いまま途切れると、地面に箱が置かれたように見えた）。
import { CELL as CELL_, CLIFF_HALF_W as CLIFF_HALF_W_ } from '../game/constants';
import type { Prop } from '../game/types';
import type { Terrain } from './terrain';
// 重い繰り返しで使うので、読み込んだ値は手元に写す（tools/README.md「負荷に気をつける」）。
const CELL = CELL_, HT = CLIFF_HALF_W_;

/** 崖の物からこの距離（等高線の上で）までは崖の高さいっぱい、そこから CLIFF_FADE かけて 0 まで低くなる。物の並びの間はいっぱいのまま。 */
const CLIFF_FULL = 12, CLIFF_FADE = 26;
/** 崖の物から、等高線に沿って崖が続く遠さ（ここで高さが 0 になる）。 */
export const CLIFF_ALONG = CLIFF_FULL + CLIFF_FADE;
/** 一つの崖の物が形にかかわる遠さ（塞ぐマスを探す広さ）。 */
export const CLIFF_CELL_REACH = CLIFF_FULL + CLIFF_FADE + HT * 3 + CELL;
/** 崖の影が低い側へ落ちる長さの上限（render/cliffpaint.ts の影の長さがこれに収まる。片付けた崖を描き直す広さに使う）。 */
export const CLIFF_SHADE_REACH = 56;
/** 勾配を測る幅の半分（地形の高さは粗いマスの間を直線でつないでいて、狭く測るとマスの境で折れる）。 */
const GRAD = 8;
/** 崖の向き（日の当たり方を決める）を測る幅の半分。縁の上で、粗いマスより広く測る（狭いと、マスの境で向きが跳ね、
 *  日を向くか背を向けるかの境で影が斑に入れ替わった）。 */
const FACE_GRAD = 16;
/** 物を探す粗いマス。 */
const BIN = 64;

export class CliffMap {
  /**
   * 測った値：等高線から低い側への距離（台の上が負）・崖の高さ（1 がいっぱい）・低い側の向き（単位）・高さの勾配の大きさ・等高線の高さ・
   * 崖の面の向き（低い側。縁の上でなめらかに測った単位ベクトル）と、同じ所でなめらかに測った勾配の大きさ（日の当たり方と影に使う）。
   */
  v = 0; f = 0; nx = 0; ny = 0; g = 0; level = 0; fx = 0; fy = 0; fg = 0;
  /** 測った等高線の番号（崖の物の level と同じ）。 */
  li = -1;
  private readonly bins = new Map<number, number[]>();
  private readonly cols: number;

  constructor(readonly terrain: Terrain, readonly levels: readonly number[], readonly props: readonly Prop[], worldW: number) {
    this.cols = Math.ceil(worldW / BIN);
    props.forEach((p, i) => {
      if (p.kind !== 'cliff') return;
      const k = Math.floor(p.x / BIN) + Math.floor(p.y / BIN) * this.cols;
      let b = this.bins.get(k);
      if (!b) this.bins.set(k, (b = []));
      b.push(i);
    });
  }

  hAt(x: number, y: number): number {
    return this.terrain.hAt(x, y);
  }

  /**
   * (x, y) を測る。いちばん近い等高線から vmax より遠いか、崖の物がそばにない（崖の高さが 0）なら false。
   * bare なら、崖の高さが 0 の所も測る（崖の途切れる先の、横から落ちる日の影を見る時）。
   * 等高線からの距離は、その点の高さと勾配から測る（近い所では等高線をまっすぐとみなす）。
   */
  at(x: number, y: number, vmax: number, bare = false): boolean {
    const t = this.terrain;
    const h = t.hAt(x, y);
    const gx = (t.hAt(x + GRAD, y) - t.hAt(x - GRAD, y)) / (GRAD * 2), gy = (t.hAt(x, y + GRAD) - t.hAt(x, y - GRAD)) / (GRAD * 2);
    const g = Math.sqrt(gx * gx + gy * gy);
    if (g < 1e-6) return false;
    let li = -1, bv = 0;
    for (let i = 0; i < this.levels.length; i++) {
      const v = (this.levels[i] - h) / g;
      if (v > vmax || v < -vmax) continue;
      if (li < 0 || Math.abs(v) < Math.abs(bv)) { li = i; bv = v; }
    }
    if (li < 0) return false;
    const nx = -gx / g, ny = -gy / g;
    // 等高線の上の点（ここから崖の物までの近さで、崖の高さを決める）。
    const rx = x - nx * bv, ry = y - ny * bv;
    const f = this.cover(rx, ry, li);
    if (f <= 0 && !bare) return false;
    const ax = t.hAt(rx - FACE_GRAD, ry) - t.hAt(rx + FACE_GRAD, ry), ay = t.hAt(rx, ry - FACE_GRAD) - t.hAt(rx, ry + FACE_GRAD);
    const al = Math.sqrt(ax * ax + ay * ay);
    this.fx = al > 0 ? ax / al : nx; this.fy = al > 0 ? ay / al : ny;
    this.fg = al > 0 ? al / (FACE_GRAD * 2) : g;
    this.v = bv; this.f = f; this.nx = nx; this.ny = ny; this.g = g; this.level = this.levels[li]; this.li = li;
    return true;
  }

  /** 等高線 li の上の点 (x, y) での崖の高さ（1 がいっぱい。物の並びの途切れる先で 0 まで下がる）。 */
  cover(x: number, y: number, li: number): number {
    const d = this.nearest(x, y, li, CLIFF_FULL + CLIFF_FADE);
    return Math.min(1, (CLIFF_FULL + CLIFF_FADE - d) / CLIFF_FADE);
  }

  /** 等高線 li の、片付けていない崖の物のうち、いちばん近いものまでの距離（r より遠ければ r）。 */
  private nearest(x: number, y: number, li: number, r: number): number {
    let best = r;
    const c0 = Math.floor((x - r) / BIN), c1 = Math.floor((x + r) / BIN), r0 = Math.floor((y - r) / BIN), r1 = Math.floor((y + r) / BIN);
    for (let cy = r0; cy <= r1; cy++)
      for (let cx = c0; cx <= c1; cx++) {
        const b = this.bins.get(cx + cy * this.cols);
        if (!b) continue;
        for (const i of b) {
          const p = this.props[i];
          if (p.hidden || p.level !== li) continue;
          const dx = p.x - x, dy = p.y - y;
          if (dx > best || dx < -best || dy > best || dy < -best) continue;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < best) best = d;
        }
      }
    return best;
  }

  /** 崖の通れない帯：高い側の縁（等高線から HT 上）から、崖の高さに応じた幅だけ下まで（描く岩肌とその足元）。 */
  static inBand(v: number, f: number): boolean {
    return v >= -HT && v <= -HT + 2 * HT * f;
  }

  /** (x, y) が崖の帯（縁から足元まで。崖が低くなって消える先も含む）から m より近いか。崖の上に物を置かないために使う。 */
  onBand(x: number, y: number, m: number): boolean {
    if (!this.at(x, y, HT * 3 + m)) return false;
    return this.v > -HT - m && this.v < -HT + 2 * HT * this.f + m;
  }
}
