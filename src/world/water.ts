// 水の流れ：水の抜ける辺 → 低い所を満たす流れ → 集まる水の量 → 川と湖 → 水辺までの距離の表。
// 川は高さの粗いマス（terrain.ts の TCELL）の上で、水の抜ける辺から高い所へ向かって低い順に満たしていき（priority-flood）、
// 各マスの水が流れ込む先を決める。その流れに沿って雨を集め、集まった量の多いマスを川にする。抜け道のない窪みは湖になる。
import { BandNoise, valueNoise as valueNoise_ } from '../core/rng';
import { clamp as clamp_, hypot as hypot_, hypotFinite as hypotFinite_ } from '../core/math';
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_ } from '../game/constants';
import { TCELL as TCELL_, TW as TW_, TH as TH_ } from './terrain';
const hypot = hypot_, hypotFinite = hypotFinite_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする
// Vitest は import した値を使うたびにモジュールオブジェクトのプロパティ参照に変換するので、ループの中で使う物はローカル変数にコピーする（tools/README.md）。
const valueNoise = valueNoise_, clamp = clamp_;
const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_, TCELL = TCELL_, TW = TW_, TH = TH_;

/** 川の一点。w は半分の幅、v は流れの速さ（0 淀み..1 早瀬。坂の急さから）。 */
export interface RiverPt {
  x: number;
  y: number;
  w: number;
  v: number;
}

/** 川（上流から下流へ）。parent は流れ込む先の川（本流と、湖の中で終わる川は -1）。mouth は世界の外へ流れ出るか。 */
export interface River {
  pts: RiverPt[];
  parent: number;
  mouth: boolean;
  seed: number;
}

/**
 * 湖：窪みの連結成分（高さの粗いマス）のうち、水面 level より低い所。岸は高さの等高線なので、窪みの形のまま。
 * x, y は真ん中、r は同じ広さの丸の半径（おおよその大きさ）。
 */
export interface Lake {
  x: number;
  y: number;
  r: number;
  level: number;
  /** 窪みの連結成分の番号（genWater の comp の値）。 */
  comp: number;
  seed: number;
}

const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const;

/** 湖へ流れ込む流れの候補。water は湖の水面の下のマス、entries は窪みの外から窪みへ流れ込むマス（水の多い順）、make は入り口から筋を作る。 */
interface Inlet {
  water: Set<number>;
  entries: number[];
  make: (k: number) => number[] | null;
}

/**
 * 湖ごとに、窪みへ流れ込む所を集める。筋は、上流は水のいちばん多い方へ源までさかのぼり、下流は湖の水の中まで進む。
 * 量は少なくても、注ぐ流れのない湖は窪みに水たまりが置いてあるように見え、なぜ水があるのか分からない。
 */
export function lakeInlets(acc: Float32Array, rec: Int32Array, up: Int32Array, h: Float32Array, comp: Int32Array, lakes: readonly Lake[]): Inlet[] {
  if (!lakes.length) return [];
  // 探すのは一度に一つの入り口だけ。湖をまたいで作業用の表を使い回す。
  const from = new Int32Array(acc.length), seen = new Int32Array(acc.length);
  let stamp = 0;
  const MIN_LEN = 6, MAX_LEN = Math.round((1400) / TCELL);
  // 窪みの番号で湖を引き、全ての湖の水面と入り口を一度の走査で集める。水量が同じ入り口はマスの番号順。
  const byComp: { level: number; water: Set<number>; entries: number[] }[] = [];
  for (const l of lakes) byComp[l.comp] = { level: l.level, water: new Set(), entries: [] };
  for (let i = 0; i < acc.length; i++) {
    const id = comp[i];
    if (id >= 0) {
      const lake = byComp[id];
      if (lake && h[i] < lake.level) lake.water.add(i);
    }
    const next = rec[i];
    if (next >= 0 && comp[next] >= 0 && comp[next] !== id) byComp[comp[next]]?.entries.push(i);
  }
  return lakes.map((l) => {
    const { water, entries } = byComp[l.comp];
    entries.sort((p, q) => acc[q] - acc[p]);
    // 境を探す間、同じ入り口から何度も作るので、作った筋をキャッシュしておく（筋は境によらない。使う側は書き換えない）。
    const made = new Map<number, number[] | null>();
    const make = (k: number): number[] | null => {
      let m = made.get(k);
      if (m === undefined) made.set(k, (m = trace(k)));
      return m;
    };
    const trace = (k: number): number[] | null => {
      const st = ++stamp;
      // 源へ：水が入り口の 1 割を切る所まで（尾根の近くの湧き水）。
      const cells: number[] = [];
      for (let c = up[k]; c >= 0 && acc[c] >= acc[k] * 0.1 && cells.length < MAX_LEN; c = up[c]) cells.push(c);
      cells.reverse().push(k);
      // 湖の水の中まで：窪みの中の流れはあふれ口へ向かい、湖の水を避けて通ることがあるので、窪みの中をいちばん近い水面の下のマスへ進む。
      seen[k] = st; from[k] = -1;
      const queue = [k];
      let hit = -1;
      for (let q = 0; q < queue.length && hit < 0; q++) {
        const c = queue[q], cx = c % TW, cy = (c - cx) / TW;
        for (let j = 0; j < 8 && hit < 0; j++) {
          const nx = cx + NB[j][0], ny = cy + NB[j][1];
          if (nx < 0 || ny < 0 || nx >= TW || ny >= TH) continue;
          const n = nx + ny * TW;
          if (comp[n] !== l.comp || seen[n] === st) continue;
          seen[n] = st; from[n] = c; queue.push(n);
          if (h[n] < l.level) hit = n;
        }
      }
      if (hit < 0) return null;
      const inner: number[] = [];
      for (let c = hit; c !== k; c = from[c]) inner.push(c);
      cells.push(...inner.reverse());
      // 岸の線は粗いマスより細かく出入りするので、低い方へ何マスか奥まで入れる。
      for (let t = 0, c = hit; t < 3; t++) {
        let low = -1;
        const cx = c % TW, cy = (c - cx) / TW;
        for (let j = 0; j < 8; j++) {
          const nx = cx + NB[j][0], ny = cy + NB[j][1];
          if (nx < 0 || ny < 0 || nx >= TW || ny >= TH) continue;
          const n = nx + ny * TW;
          if (water.has(n) && !cells.includes(n) && (low < 0 || h[n] < h[low])) low = n;
        }
        if (low < 0) break;
        cells.push(low); c = low;
      }
      return cells.length >= MIN_LEN ? cells : null;
    };
    return { water, entries, make };
  });
}

/** 両端を動かさずに川の折れ線の角を落とし、等しい間隔で点を取り直す。 */
export function smoothRiver(pts: { x: number; y: number }[], iters: 2 | 3): { x: number; y: number; s: number }[] {
  let n = pts.length;
  if (!n) return [];
  const rounds = n < 3 ? 0 : iters;
  // 角を落とすたび点が倍になる。最後の長さを先に取り、後ろから書けば、まだ使う座標を上書きしない。
  const x = new Float64Array(n * 2 ** rounds), y = new Float64Array(x.length);
  for (let i = 0; i < n; i++) { x[i] = pts[i].x; y[i] = pts[i].y; }
  for (let t = 0; t < rounds; t++) {
    x[2 * n - 1] = x[n - 1]; y[2 * n - 1] = y[n - 1];
    for (let i = n - 2; i >= 0; i--) {
      const ax = x[i], ay = y[i], bx = x[i + 1], by = y[i + 1];
      x[2 * i + 1] = ax * 0.75 + bx * 0.25; y[2 * i + 1] = ay * 0.75 + by * 0.25;
      x[2 * i + 2] = ax * 0.25 + bx * 0.75; y[2 * i + 2] = ay * 0.25 + by * 0.75;
    }
    n *= 2;
  }
  const out = [{ x: x[0], y: y[0], s: 0 }];
  let acc = 0, need = STEP;
  for (let i = 1; i < n; i++) {
    const dx = x[i] - x[i - 1], dy = y[i] - y[i - 1];
    const len = hypot(dx, dy);
    while (acc + len >= need && len > 0) {
      const t = (need - acc) / len;
      out.push({ x: x[i - 1] + dx * t, y: y[i - 1] + dy * t, s: need });
      need += STEP;
    }
    acc += len;
  }
  const last = pts[pts.length - 1], tail = out[out.length - 1];
  if (hypot(last.x - tail.x, last.y - tail.y) > STEP * 0.3) out.push({ x: last.x, y: last.y, s: acc });
  return out;
}

const STEP = 12;

/**
 * 湖の岸の線を決める高さを測る位置のずれ。高さのむらだけでは、高さが一つの向きに同じように傾く所で等高線がまっすぐ続き、
 * マスの並びのまま直線の岸になる（川の流れ込む口で、川の水と湖の水の境がまっすぐ切れて見える）。測る位置もむらでずらし、傾きによらず岸を曲げる。
 * 窪みの連結成分も同じ位置で見る（連結成分だけずらさずに見ると、連結成分の粗いマスの辺で岸が切れる）。
 */
const WARP = TCELL * 1.5;
function hSample(h: Float32Array, x: number, y: number): number {
  const fx = clamp(x / TCELL - 0.5, 0, TW - 1.001), fy = clamp(y / TCELL - 0.5, 0, TH - 1.001);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, i = x0 + y0 * TW;
  const a = h[i] + (h[i + 1] - h[i]) * tx, b = h[i + TW] + (h[i + TW + 1] - h[i + TW]) * tx;
  return a + (b - a) * ty;
}

/** 曲がりの内の州の先から向こう岸までに残す、深い帯の幅（歩くマスの斜めの幅に、渇水で州が広がる分を足す）。 */
const DEEP_MIN = CELL * Math.SQRT2 + 2;

/** 水辺の表で、ほかの物まで正確に測る幅（それより遠い所は、水のマスからの距離で埋める）。 */
const BAND = 64;

/**
 * 水辺までの距離の表（歩行グリッドと同じ細かさ）。値は水の縁からの距離で、水の中は負。
 * near は、縁の近く（BAND の内）のマスで、いちばん近い川の点（川の番号 << 16 | 点の番号）。湖なら -(湖の番号 + 1)。
 */
export class WaterField {
  readonly edge = new Float32Array(GRID_W * GRID_H);
  readonly near = new Int32Array(GRID_W * GRID_H);
  /** マスがどの湖の中か（-1 は湖の外）。川が湖を抜ける所も湖（見た目で、湖の中に川の筋を描かないため）。 */
  readonly lake = new Int16Array(GRID_W * GRID_H);
  /** 湖ごとのマスの広がり（両端を含む）。水位が変わった時に地面を描き直す範囲に使う。 */
  readonly lakeBounds: { x0: number; y0: number; x1: number; y1: number }[] = [];
  /** 湖だけから測った岸からの距離（湖の中は負。湖から BAND より遠い所は BAND）。 */
  readonly lakeEdge = new Float32Array(GRID_W * GRID_H);
  /** 水の浅さ（0 深い..1 歩いて入れる）。水の外は 0。歩ける・水の色・足の沈みが同じ値を読む。 */
  readonly shoal = new Float32Array(GRID_W * GRID_H);
  /**
   * マスの中のどの点でも at が 0 以上（水の外）なら 1。at はまわりのマスの真ん中の値を直線でつなぐので、
   * 自分と隣り合う 8 マスの値がどれも 0 以上ならそうなる。足元の水を測る所（World.wadeDepth・soakAt）が、陸の上で at を引かずに済ます。
   */
  readonly dry = new Uint8Array(GRID_W * GRID_H);

  build(rivers: readonly River[], lakes: readonly Lake[], h: Float32Array, comp: Int32Array): void {
    const edge = this.edge, near = this.near;
    edge.fill(Infinity); near.fill(0x7fffffff);
    this.lake.fill(-1); this.lakeEdge.fill(BAND);
    // 岸の線の出入りは、マスごとに川ごとに一度だけ求める（一つのマスは近くの多くの区間から測られるため）。
    // 川ごとに表を消さず、どの川が書いた値かを wobsOf に残す（表は世界の全マスで、川の数だけ消すと重い）。
    const wobs = new Float32Array(GRID_W * GRID_H), wobsOf = new Int32Array(GRID_W * GRID_H).fill(-1);
    rivers.forEach((r, ri) => {
      const pts = r.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], wm = Math.max(a.w, b.w);
        const gx0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - wm - BAND) / CELL)), gx1 = Math.min(GRID_W - 1, Math.ceil((Math.max(a.x, b.x) + wm + BAND) / CELL));
        const gy0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - wm - BAND) / CELL)), gy1 = Math.min(GRID_H - 1, Math.ceil((Math.max(a.y, b.y) + wm + BAND) / CELL));
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
        const dw = b.w - a.w, scale = Math.min(5, a.w * 0.4);
        for (let gy = gy0; gy <= gy1; gy++) {
          const y = gy * CELL + CELL / 2, ry = y - a.y, dotY = ry * dy;
          for (let gx = gx0; gx <= gx1; gx++) {
            const x = gx * CELL + CELL / 2, rx = x - a.x;
            const t = clamp((rx * dx + dotY) / l2, 0, 1);
            // 岸の線の小さな出入り（細い川ほど小さく）。
            const k = gx + gy * GRID_W;
            let wn = wobs[k];
            if (wobsOf[k] !== ri) { wn = wobs[k] = valueNoise(x / 23, y / 23, r.seed + 5) - 0.5; wobsOf[k] = ri; }
            // hypot は大きい方の差より小さくならないので、それで測っても縮まらないマスは hypot を求めずに飛ばす（結果は同じ）。
            const ex = rx - dx * t, ey = ry - dy * t, w = a.w + dw * t, wob = wn * scale;
            if (Math.max(Math.abs(ex), Math.abs(ey)) - w - wob >= edge[k]) continue;
            const d = hypotFinite(ex, ey) - w - wob;
            if (d < edge[k]) { edge[k] = d; near[k] = (ri << 16) | (t < 0.5 ? i : i + 1); }
          }
        }
      }
    });
    // 湖：水面より低い所（高さを直線でつないで、岸をなめらかに）。岸からの距離は、湖の内と外それぞれの距離の表で。
    const lakeId = this.lake, sh = this.shoal;
    this.lakeBounds.length = 0;
    sh.fill(0);
    const LAKE_SHALLOW = 0.004, LAKE_SOFT = 0.002;
    // 岸の高さのむらは最大 0.008 / 2 + 0.003 / 2 = 0.0055。丸めの余裕も残す。
    const shoreMargin = 0.006;
    const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const margin = Math.ceil(BAND / CELL) + 2;
    lakes.forEach((l, li) => {
      this.lakeBounds.push({ x0: GRID_W, y0: GRID_H, x1: -1, y1: -1 });
      // 探す範囲は窪みの連結成分の外枠から（細長い湖は半径の何倍かの四角からはみ出し、岸が四角の辺で直線に切れるため）。
      let tx0 = TW, ty0 = TH, tx1 = -1, ty1 = -1;
      for (let k = 0; k < TW * TH; k++) {
        if (comp[k] !== l.comp) continue;
        const tx = k % TW, ty = (k - tx) / TW;
        // hSample は隣り合う高さの間の値を返す。岸のむらで下がるのは最大 0.0055 なので、
        // 周囲 8 マスも含めて水面より十分高い所は、ずらした先がこのマスでも水にならない。
        if (h[k] > l.level + shoreMargin) {
          let low = false;
          for (let j = 0; j < 8; j++) {
            const x = tx + NB[j][0], y = ty + NB[j][1];
            if (x >= 0 && y >= 0 && x < TW && y < TH && h[x + y * TW] <= l.level + shoreMargin) { low = true; break; }
          }
          if (!low) continue;
        }
        if (tx < tx0) tx0 = tx; if (tx > tx1) tx1 = tx; if (ty < ty0) ty0 = ty; if (ty > ty1) ty1 = ty;
      }
      if (tx1 < 0) return;
      // 高さと窪みの連結成分は、むらでずらした位置で見る。ずれる分だけ探す範囲も広げる。
      const gx0 = Math.max(0, Math.floor((tx0 * TCELL - WARP) / CELL)), gx1 = Math.min(GRID_W - 1, Math.ceil(((tx1 + 1) * TCELL + WARP) / CELL));
      const gy0 = Math.max(0, Math.floor((ty0 * TCELL - WARP) / CELL)), gy1 = Math.min(GRID_H - 1, Math.ceil(((ty1 + 1) * TCELL + WARP) / CELL));
      let x0 = GRID_W, y0 = GRID_H, x1 = -1, y1 = -1;
      // 岸をずらす二つのノイズは、窪みの外も含めて行ごとにまとめて求める。マスの中心に合わせて半マスずらす。
      const warpX = new BandNoise(l.seed + 2, 37 / CELL, gx0 + 0.5, gx1 - gx0 + 1);
      const warpY = new BandNoise(l.seed + 3, 37 / CELL, gx0 + 0.5, gx1 - gx0 + 1);
      for (let gy = gy0; gy <= gy1; gy++) {
        const dx = warpX.row(gy + 0.5), dy = warpY.row(gy + 0.5);
        for (let gx = gx0; gx <= gx1; gx++) {
          const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
          const wx = x + (dx[gx - gx0] - 0.5) * 2 * WARP, wy = y + (dy[gx - gx0] - 0.5) * 2 * WARP;
          const tc = clamp(Math.floor(wx / TCELL), 0, TW - 1) + clamp(Math.floor(wy / TCELL), 0, TH - 1) * TW;
          if (comp[tc] !== l.comp) continue;
          // 緩い斜面では位置のずれだけでは岸がほとんど動かないので、高さにも二つの大きさのむらを足す（緩いほど大きく出入りする）。
          const floor = hSample(h, wx, wy);
          // 水面から十分に離れた所は、むらを足しても水の内外は変わらない。
          if (floor > l.level + shoreMargin) continue;
          if (floor < l.level - shoreMargin || floor + (valueNoise(x / 40, y / 40, l.seed) - 0.5) * 0.008 + (valueNoise(x / 13, y / 13, l.seed + 1) - 0.5) * 0.003 < l.level) {
            const k = gx + gy * GRID_W;
            lakeId[k] = li;
            // 浅瀬も岸を決める時と同じ位置の高さで測る。湖が重なった所は最後の湖の深さを使う。
            const d = l.level - floor + (valueNoise(x / 31, y / 31, l.seed + 7) - 0.5) * 0.004;
            sh[k] = clamp((LAKE_SHALLOW - d) / LAKE_SOFT + 0.5, 0, 1);
            x0 = Math.min(x0, gx); x1 = Math.max(x1, gx);
            y0 = Math.min(y0, gy); y1 = Math.max(y1, gy);
          }
        }
      }
      if (x1 < 0) return;
      // 湖の周りだけで岸からの距離を測る。余白が重なる湖は近い方の岸を選べるように一緒に測る。
      x0 = Math.max(0, x0 - margin); x1 = Math.min(GRID_W - 1, x1 + margin);
      y0 = Math.max(0, y0 - margin); y1 = Math.min(GRID_H - 1, y1 + margin);
      for (let i = 0; i < boxes.length;) {
        const b = boxes[i];
        if (x1 < b.x0 || y1 < b.y0 || x0 > b.x1 || y0 > b.y1) { i++; continue; }
        x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1);
        y0 = Math.min(y0, b.y0); y1 = Math.max(y1, b.y1);
        boxes.splice(i, 1);
        i = 0; // 広がった四角が、調べ終えた四角と重なることもある。
      }
      boxes.push({ x0, y0, x1, y1 });
    });
    for (const { x0, y0, x1, y1 } of boxes) {
      const width = x1 - x0 + 1, height = y1 - y0 + 1;
      const fo = new Float64Array(width * height), fi = new Float64Array(width * height);
      for (let j = 0; j < fo.length; j++) {
        const inL = lakeId[x0 + j % width + (y0 + Math.floor(j / width)) * GRID_W] >= 0;
        fo[j] = inL ? 0 : 1e9; fi[j] = inL ? 1e9 : 0;
      }
      edt2d(fo, width, height);
      edt2d(fi, width, height);
      for (let j = 0; j < fo.length; j++) {
        const gx = x0 + j % width, gy = y0 + Math.floor(j / width), k = gx + gy * GRID_W;
        // 重なる湖も最後に付いた番号で数える。川の方が近いマスも湖の範囲には含める。
        if (lakeId[k] >= 0) {
          const b = this.lakeBounds[lakeId[k]];
          b.x0 = Math.min(b.x0, gx); b.x1 = Math.max(b.x1, gx);
          b.y0 = Math.min(b.y0, gy); b.y1 = Math.max(b.y1, gy);
        }
        const d = lakeId[k] >= 0 ? -(Math.sqrt(fi[j]) - 0.5) * CELL : (Math.sqrt(fo[j]) - 0.5) * CELL;
        if (d < BAND) this.lakeEdge[k] = d;
        if (d >= BAND || d >= edge[k]) continue;
        edge[k] = d;
        // 近い湖の番号：湖の中はその湖、外はまわりで一番近い湖のマス。
        let id = lakeId[k];
        if (id < 0) {
          // 距離変換で二乗距離は分かっている。その距離にあるマスだけ、上の行から左を先に見る。
          const r = Math.floor(Math.sqrt(fo[j]));
          for (let yy = Math.max(0, gy - r); yy <= Math.min(GRID_H - 1, gy + r); yy++) {
            const dx = Math.sqrt(fo[j] - (yy - gy) ** 2);
            if (!Number.isInteger(dx)) continue;
            if (gx >= dx) id = lakeId[gx - dx + yy * GRID_W];
            if (id < 0 && gx + dx < GRID_W) id = lakeId[gx + dx + yy * GRID_W];
            if (id >= 0) break;
          }
        }
        near[k] = -(id + 1);
      }
    }
    // 遠い所：水のマスからの距離（ユークリッド距離変換）。
    const f = new Float64Array(GRID_W * GRID_H), big = 1e9;
    for (let k = 0; k < f.length; k++) f[k] = edge[k] <= 0 ? 0 : big;
    edt2d(f, GRID_W, GRID_H);
    for (let k = 0; k < f.length; k++) {
      if (edge[k] !== Infinity && edge[k] < BAND) continue;
      edge[k] = Math.max(BAND, Math.sqrt(f[k]) * CELL);
      near[k] = 0x7fffffff;
    }
    this.addRiverShoals(rivers, lakeId);
    this.buildDry();
  }

  private buildDry(): void {
    const edge = this.edge, dry = this.dry;
    // 水のマスの方が少ないので、そこから隣のマスにも印を付ける。
    dry.fill(1);
    for (let k = 0; k < edge.length; k++) {
      if (edge[k] >= 0 && edge[k] < Infinity) continue;
      const gx = k % GRID_W, gy = (k - gx) / GRID_W;
      for (let y = Math.max(0, gy - 1); y <= Math.min(GRID_H - 1, gy + 1); y++)
        for (let x = Math.max(0, gx - 1); x <= Math.min(GRID_W - 1, gx + 1); x++)
          dry[x + y * GRID_W] = 0;
    }
  }

  /**
   * 浅い所は、水が運んだ土がたまる所だけ（どこでも同じ幅だけ入れると、見えない壁の位置がずれるだけになる）。
   * 川の曲がりの内側は流れが遅く州ができる（外側は削られて深いまま。早瀬には州ができない）。
   * 湖の底が水面に近い所は岸と一緒に求めたので、ここでは川が流れ込む口を加える。
   */
  private addRiverShoals(rivers: readonly River[], lakeId: Int16Array): void {
    const edge = this.edge, near = this.near, sh = this.shoal;
    // 曲がりの強さ（前後 3 点の折れ角の和。左に曲がると正）。
    const bends = rivers.map((r) => {
      const P = r.pts, n = P.length, bend = new Float32Array(n);
      for (let i = 4; i < n - 4; i++) {
        let s = 0;
        for (let j = i - 3; j <= i + 3; j++) {
          const a = P[j - 1], c = P[j], d = P[j + 1], ax = c.x - a.x, ay = c.y - a.y, bx = d.x - c.x, by = d.y - c.y;
          s += (ax * by - ay * bx) / ((hypot(ax, ay) || 1) * (hypot(bx, by) || 1));
        }
        bend[i] = s;
      }
      return bend;
    });
    // 曲がりの内側の州：内側の水際から、曲がりが強く流れが遅いほど川の真ん中の手前まで（真ん中は深いまま。川を歩いて渡れるのは浅瀬と橋と湖の口だけ）。
    for (let k = 0; k < sh.length; k++) {
      const v = near[k];
      if (edge[k] >= 0 || v < 0 || v === 0x7fffffff || lakeId[k] >= 0) continue;
      const ri = v >>> 16, i = v & 0xffff, P = rivers[ri].pts, n = P.length, b = bends[ri][i];
      const st = clamp((Math.abs(b) - 0.3) / 0.5, 0, 1) * clamp(1.3 - P[i].v * 1.3, 0, 1);
      if (st <= 0) continue;
      const gx = k % GRID_W, gy = (k - gx) / GRID_W, x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
      const a = P[Math.max(0, i - 1)], c = P[Math.min(n - 1, i + 1)];
      if ((-(c.y - a.y) * (x - P[i].x) + (c.x - a.x) * (y - P[i].y)) * b <= 0) continue;
      // 州の先から向こう岸までの深い帯を、歩くマスの斜めの幅より広く残す。州が半マスに届かない所（細い流れ・ゆるい曲がり）には作らない
      // （歩くマスでは岸の縁が開くだけで州に見えず、細い流れでは、水が引いて縁のマスが開くと曲がり角を斜めに抜けて渡れてしまう）。
      const reach = Math.min(st * P[i].w * 0.55, 2 * P[i].w - DEEP_MIN);
      if (reach < CELL / 2) continue;
      sh[k] = Math.max(sh[k], clamp((reach + edge[k]) / 4 + 0.5, 0, 1));
    }
    // 湖への流れ込み口：湖の外から湖に入る最初の点のまわり。
    rivers.forEach((r) => {
      const P = r.pts;
      for (let i = 1; i < P.length; i++) {
        if (lakeId[this.cellAt(P[i - 1].x, P[i - 1].y)] >= 0 || lakeId[this.cellAt(P[i].x, P[i].y)] < 0) continue;
        const R = P[i].w * 3 + 24, gx0 = Math.max(0, Math.floor((P[i].x - R) / CELL)), gx1 = Math.min(GRID_W - 1, Math.ceil((P[i].x + R) / CELL));
        const gy0 = Math.max(0, Math.floor((P[i].y - R) / CELL)), gy1 = Math.min(GRID_H - 1, Math.ceil((P[i].y + R) / CELL));
        for (let gy = gy0; gy <= gy1; gy++)
          for (let gx = gx0; gx <= gx1; gx++) {
            const k = gx + gy * GRID_W;
            if (edge[k] >= 0) continue;
            const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
            const t = hypot(x - P[i].x, y - P[i].y) / R + (valueNoise(x / 19, y / 19, r.seed + 9) - 0.5) * 0.5;
            sh[k] = Math.max(sh[k], clamp((1 - t) * 2.5, 0, 1));
          }
      }
    });
  }

  private cellAt(x: number, y: number): number {
    return clamp(Math.floor(x / CELL), 0, GRID_W - 1) + clamp(Math.floor(y / CELL), 0, GRID_H - 1) * GRID_W;
  }

  /** 水の浅さ（at と同じく直線でつなぐ。0.5 を超えると歩いて入れる）。 */
  shoalAt(x: number, y: number): number {
    const fx = clamp(x / CELL - 0.5, 0, GRID_W - 1.001), fy = clamp(y / CELL - 0.5, 0, GRID_H - 1.001);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, i = x0 + y0 * GRID_W, e = this.shoal;
    const a = e[i] + (e[i + 1] - e[i]) * tx, b = e[i + GRID_W] + (e[i + GRID_W + 1] - e[i + GRID_W]) * tx;
    return a + (b - a) * ty;
  }

  /** 水の縁からの距離（水の中は負）。マスの真ん中の値を直線でつなぐ。 */
  at(x: number, y: number): number {
    const fx = clamp(x / CELL - 0.5, 0, GRID_W - 1.001), fy = clamp(y / CELL - 0.5, 0, GRID_H - 1.001);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, i = x0 + y0 * GRID_W, e = this.edge;
    const a = e[i] + (e[i + 1] - e[i]) * tx, b = e[i + GRID_W] + (e[i + GRID_W + 1] - e[i + GRID_W]) * tx;
    return a + (b - a) * ty;
  }

  /** 湖だけから測った岸からの距離（at と同じく直線でつなぐ）。 */
  lakeAt(x: number, y: number): number {
    const fx = clamp(x / CELL - 0.5, 0, GRID_W - 1.001), fy = clamp(y / CELL - 0.5, 0, GRID_H - 1.001);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, i = x0 + y0 * GRID_W, e = this.lakeEdge;
    const a = e[i] + (e[i + 1] - e[i]) * tx, b = e[i + GRID_W] + (e[i + GRID_W + 1] - e[i + GRID_W]) * tx;
    return a + (b - a) * ty;
  }

  /** (x, y) にいちばん近い湖の番号（縁の近くだけ）。 */
  nearLake(x: number, y: number): number {
    const gx = clamp(Math.floor(x / CELL), 0, GRID_W - 1), gy = clamp(Math.floor(y / CELL), 0, GRID_H - 1);
    const v = this.near[gx + gy * GRID_W];
    return v < 0 ? -v - 1 : -1;
  }
}

/** f の四角（両端を含む）の中だけで距離変換する。四角の外は変えない。 */
export function edt2dBox(f: Float64Array, W: number, x0: number, y0: number, x1: number, y1: number): void {
  const width = x1 - x0 + 1, height = y1 - y0 + 1;
  // 入力は 0 と大きな値の二値。縦の最近点は上下から一度ずつ走査すれば決まる。
  // 行の順に読むと、四角を連続した配列へコピーせずに済む。
  const last = new Int32Array(width).fill(-1);
  for (let y = 0; y < height; y++) {
    const row = (y0 + y) * W + x0;
    for (let x = 0; x < width; x++) {
      if (f[row + x] === 0) last[x] = y;
      else if (last[x] >= 0) f[row + x] = Math.min(f[row + x], (y - last[x]) ** 2);
    }
  }
  last.fill(height);
  const v = new Int32Array(width), z = new Float64Array(width + 1), buf = new Float64Array(width);
  for (let y = height - 1; y >= 0; y--) {
    const row = (y0 + y) * W + x0;
    let same = true;
    for (let x = 0; x < width; x++) {
      let d = f[row + x];
      if (d === 0) last[x] = y;
      else if (last[x] < height) d = Math.min(d, (last[x] - y) ** 2);
      buf[x] = d;
      if (d !== buf[0]) same = false;
    }
    // 横は高さの異なる放物線の下側の包絡線を求める（Felzenszwalb）。
    if (same) { f.fill(buf[0], row, row + width); continue; }
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < width; q++) {
      // 両隣の縦の距離がこの列以下なら、左右のマスには隣の列の方が近い。同じ列の距離は最後に比べる。
      if (q + 1 < width && buf[q - 1] <= buf[q] && buf[q + 1] <= buf[q]) continue;
      let s = ((buf[q] + q * q) - (buf[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((buf[q] + q * q) - (buf[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < width; q++) {
      while (z[k + 1] < q) k++;
      f[row + q] = Math.min(buf[q], (q - v[k]) * (q - v[k]) + buf[v[k]]);
    }
  }
}

/** f は 0（水）か一律の大きな値で、二乗距離（マスの単位）に置き換わる。 */
export function edt2d(f: Float64Array, W: number, H: number): void {
  edt2dBox(f, W, 0, 0, W - 1, H - 1);
}

