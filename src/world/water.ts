// 水の流れ：水の抜ける辺 → 低い所を満たす流れ → 集まる水の量 → 川と湖 → 水辺までの距離の表。
// 川は高さの粗いマス（terrain.ts の TCELL）の上で、水の抜ける辺から高い所へ向かって低い順に満たしていき（priority-flood）、
// 各マスの水が流れ込む先を決める。その流れに沿って雨を集め、集まった量の多いマスを川にする。抜け道のない窪みは湖になる。
import { Heap } from '../core/heap';
import { BandNoise, Rng, fbm as fbm_, valueNoise as valueNoise_ } from '../core/rng';
import { clamp as clamp_, hypot as hypot_, hypotFinite as hypotFinite_ } from '../core/math';
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_, AREA_K } from '../game/constants';
import { selectKth as selectKth_, TCELL as TCELL_, TW as TW_, TH as TH_ } from './terrain';
const hypot = hypot_, hypotFinite = hypotFinite_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする
// Vitest は import した値を使うたびにモジュールオブジェクトのプロパティ参照に変換するので、ループの中で使う物はローカル変数にコピーする（tools/README.md）。
const selectKth = selectKth_, fbm = fbm_, valueNoise = valueNoise_, clamp = clamp_;
const WORLD_W = WORLD_W_, WORLD_H = WORLD_H_, CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_, TCELL = TCELL_, TW = TW_, TH = TH_;

/** 水の抜ける辺（0 北・1 東・2 南・3 西）と、その辺に沿った低く開いた帯の範囲（辺に沿った座標）。 */
export interface Outlet {
  edge: 0 | 1 | 2 | 3;
  a0: number;
  a1: number;
}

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

/** 辺に沿った長さと、辺から奥への長さ。 */
export function edgeSpan(edge: Outlet['edge']): { along: number; across: number } {
  return edge === 0 || edge === 2 ? { along: WORLD_W, across: WORLD_H } : { along: WORLD_H, across: WORLD_W };
}

/** (x, y) の、辺に沿った座標と、辺からの奥行き。 */
export function edgeCoords(edge: Outlet['edge'], x: number, y: number): { a: number; d: number } {
  switch (edge) {
    case 0: return { a: x, d: y };
    case 1: return { a: y, d: WORLD_W - x };
    case 2: return { a: x, d: WORLD_H - y };
    default: return { a: y, d: x };
  }
}

/**
 * 水の抜ける辺を選ぶ：辺ごとに、辺のそばの平均の低さを測り、低い辺ほど選ばれやすい（原因から結果）。
 * 帯は、その辺のうちいちばん低い所のまわり。
 */
export function chooseOutlet(hAt: (x: number, y: number) => number, rng: Rng): Outlet {
  const cand: { edge: Outlet['edge']; a: number; h: number }[] = [];
  for (const edge of [0, 1, 2, 3] as const) {
    const { along } = edgeSpan(edge);
    let best = 0, bh = Infinity, sum = 0, n = 0;
    for (let a = along * 0.2; a <= along * 0.8; a += 64) {
      let h = 0;
      for (let d = 200; d <= 900; d += 175) {
        const p = pointAt(edge, a, d);
        h += hAt(p.x, p.y);
      }
      sum += h; n++;
      if (h < bh) { bh = h; best = a; }
    }
    cand.push({ edge, a: best, h: sum / Math.max(1, n) });
  }
  // 低い順に重みを付けて引く（いつも同じ向きにならないよう、いちばん低い辺に決め打ちしない）。
  cand.sort((p, q) => p.h - q.h);
  const wts = [5, 3, 2, 1];
  let r = rng.range(0, wts.reduce((a, b) => a + b, 0)), pick = cand[0];
  for (let i = 0; i < cand.length; i++) { r -= wts[i]; if (r <= 0) { pick = cand[i]; break; } }
  const { along } = edgeSpan(pick.edge);
  const half = along * rng.range(0.16, 0.24);
  const c = clamp(pick.a, half + along * 0.06, along - half - along * 0.06);
  return { edge: pick.edge, a0: c - half, a1: c + half };
}

/** 辺に沿った座標 a と奥行き d から、世界の点。 */
export function pointAt(edge: Outlet['edge'], a: number, d: number): { x: number; y: number } {
  switch (edge) {
    case 0: return { x: a, y: d };
    case 1: return { x: WORLD_W - d, y: a };
    case 2: return { x: a, y: WORLD_H - d };
    default: return { x: d, y: a };
  }
}

const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const;
const NEIGHBOR = Int32Array.from(NB, ([x, y]) => x + y * TW);

/** 水の流れを作る時の調整（性格「水の世界」で増える）。 */
export interface WaterOpts {
  /** 支流・湖・浅瀬の多さの倍率（1 = ふつう）。 */
  wet: number;
}

/**
 * 川と湖を作る。h は高さの粗いマス（水の抜ける辺を開けた後）、rain は雨の模様。
 */
export function genWater(hIn: Float32Array, rain: Float32Array, outlet: Outlet, seed: number, opts: WaterOpts): { rivers: River[]; lakes: Lake[]; comp: Int32Array; hFlow: Float32Array } {
  const N = TW * TH;
  // 流れを決める高さ：水の抜ける帯のほかは、世界の端のそばを高く見る（端は霧で切れて見えるので、川を端に沿って流さない）。
  // 土地の種類には効かせない（端を本当に高くすると、世界のまわりが高地になって陸を食う）。
  const h0 = hIn, h = new Float32Array(N);
  for (let ty = 0; ty < TH; ty++)
    for (let tx = 0; tx < TW; tx++) {
      const i = tx + ty * TW, x = (tx + 0.5) * TCELL, y = (ty + 0.5) * TCELL;
      const { a, d } = edgeCoords(outlet.edge, x, y);
      const e = Math.min(x, WORLD_W - x, y, WORLD_H - y), rim = Math.max(0, 1 - e / 560);
      const open = a > outlet.a0 && a < outlet.a1 && d < 600 ? 1 : 0;
      h[i] = h0[i] + rim * rim * 0.13 * (1 - open);
    }
  // 1. 低い所を満たしながら、水の流れ込む先を決める（抜ける辺の帯から、低い順に）。
  const filled = new Float32Array(N), rec = new Int32Array(N).fill(-1), order = new Int32Array(N);
  const seen = new Uint8Array(N), heap = new Heap();
  for (let ty = 0; ty < TH; ty++)
    for (let tx = 0; tx < TW; tx++) {
      if (tx !== 0 && ty !== 0 && tx !== TW - 1 && ty !== TH - 1) continue;
      const x = tx * TCELL + TCELL / 2, y = ty * TCELL + TCELL / 2;
      const { a, d } = edgeCoords(outlet.edge, x, y);
      if (d > TCELL || a < outlet.a0 || a > outlet.a1) continue;
      const i = tx + ty * TW;
      seen[i] = 1; filled[i] = h[i]; rec[i] = -2;
      heap.push(i, h[i]);
    }
  // 流れを決める揺らぎは、水の抜け口を除く各マスで一度使う。高さの順に読む前に行ごとに作る。
  const noise = new BandNoise(seed + 5, 3, 0, TW), wobble = new Float64Array(N);
  for (let y = 0; y < TH; y++) wobble.set(noise.row(y), y * TW);
  let n = 0;
  while (heap.size) {
    const c = heap.pop();
    order[n++] = c;
    const cx = c % TW, cy = (c - cx) / TW;
    const edge = cx === 0 || cy === 0 || cx === TW - 1 || cy === TH - 1;
    for (let j = 0; j < 8; j++) {
      if (edge) {
        const nx = cx + NB[j][0], ny = cy + NB[j][1];
        if (nx < 0 || ny < 0 || nx >= TW || ny >= TH) continue;
      }
      const k = c + NEIGHBOR[j];
      if (seen[k]) continue;
      seen[k] = 1;
      // 平らな所（満たした窪み）では、わずかな揺らぎで流れの筋をまっすぐにしない。
      const eps = 1e-5 * (j < 4 ? 1 : 1.41) * (0.5 + wobble[k]);
      filled[k] = Math.max(h[k], filled[c] + eps);
      rec[k] = c;
      heap.push(k, filled[k]);
    }
  }
  // 2. 雨を流れに沿って集める（下流から上流の順に並んでいるので、逆にたどる）。
  const acc = new Float32Array(N);
  for (let i = 0; i < N; i++) acc[i] = 0.5 + rain[i];
  for (let q = n - 1; q >= 0; q--) {
    const i = order[q], r = rec[i];
    if (r >= 0) acc[r] += acc[i];
  }
  let accMax = 0;
  for (let i = 0; i < N; i++) if (acc[i] > accMax) accMax = acc[i];

  // 3. 湖：抜け道のない窪み（満たした深さのある所）のうち、深くて広すぎない物。
  const comp = new Int32Array(N).fill(-1);
  const lakes = findLakes(h, filled, comp, outlet, seed, opts);

  // 4. 川：集まった水の多いマス。水の量の上限に収まる中で、いちばん多く川にする（川にする量の境をいちばん低くする）。
  // 湖が水の量の半分を超えるなら、目立たない湖（浅く小さい物。findLakes の並び）から落とす。湖の多い世界は、そのぶん川が控えめになる。
  const total = waterLimit(opts.wet);
  const lakeArea = () => lakes.reduce((s, l) => s + Math.PI * l.r * l.r, 0);
  while (lakes.length && lakeArea() > total * 0.5) lakes.pop();
  const cut0 = N * 1.1 * 0.0045 / opts.wet;
  // 水の量の境を変えても、いちばん水の多い上流のマスは変わらない。同量なら番号の小さい方を残す。
  const up = new Int32Array(N).fill(-1), candidates: number[] = [];
  for (let i = 0; i < N; i++) {
    const r = rec[i];
    if (r >= 0 && (up[r] < 0 || acc[i] > acc[up[r]])) up[r] = i;
    if (acc[i] >= cut0) candidates.push(i);
  }
  const inlets = lakeInlets(acc, rec, up, h, comp, lakes);
  // 筋の番号は形を作り終わると使わない。水の量の境を試すたびに同じ表に書き直す。
  const owner = new Int32Array(N);
  const courses = (cut: number) => riverCourses(acc, rec, up, candidates, cut, inlets, owner);
  const sum = (rs: River[]) => rs.reduce((s, r) => s + riverArea(r), 0);
  let rivers: River[];
  for (;;) {
    const budget = total - lakeArea();
    // 境を低い方から高い方へ、比で二分して探す。量を比べる間は、ほかの川を避けずに蛇行だけさせた形で測る
    // （避けるのは手間が大きく、避けると広さは少し減るだけ）。避けた川の形は、境を決めた後に作る。
    const area = (c: number) => sum(shapeRivers(courses(c), h, acc, accMax, seed, outlet, true));
    let lo = 0, hi = CUT_RANGE; // 境は cut0 × CUT_STEP^k。lo は上限を超える k（0 は調べてから決める）、hi は収まる k。
    if (area(cut0) <= budget) hi = 0;
    else for (let t = 0; t < 6; t++) { const m = (lo + hi) / 2; if (area(cut0 * CUT_STEP ** m) <= budget) hi = m; else lo = m; }
    // 避けた形では、湖へ注ぐ細い流れの付き方が測った形と変わり、上限を超えることがある。超えたら境を上げて作り直す。
    const build = (k: number) => shapeRivers(courses(cut0 * CUT_STEP ** k), h, acc, accMax, seed, outlet, false);
    rivers = build(hi);
    while (hi < CUT_RANGE && sum(rivers) > budget) rivers = build((hi = Math.min(CUT_RANGE, hi + 0.5)));
    // 境をいちばん上げても収まらなければ（太い本流と湖へ注ぐ流れだけで超える）、目立たない湖から落とす（その湖へ注ぐ流れも消える）。
    if (sum(rivers) <= budget || !lakes.length) break;
    lakes.pop();
    inlets.pop();
  }
  return { rivers, lakes, comp, hFlow: h };
}

/** 川と湖を合わせた水の広さの上限（wet は水の世界の倍率）。 */
export function waterLimit(wet: number): number {
  return WORLD_W * WORLD_H * (0.024 + 0.008 * (wet - 1)) * WATER_SCALE;
}

/** 水の量の上限の倍率。上限が効かずに作っていた頃の、ふつうの世界の水の量に合わせた（それより狭いと川が 1〜2 本の世界が多くなり、支流がほとんど出ない）。 */
const WATER_SCALE = 1.45;
/** 川にする量の境を探す幅：最初の境から CUT_STEP^CUT_RANGE 倍まで。それでも上限を超える世界は、いちばん高い境で作る。 */
const CUT_STEP = 1.25, CUT_RANGE = 16;

function riverArea(r: River): number {
  let a = 0;
  for (let i = 1; i < r.pts.length; i++) {
    const p = r.pts[i - 1], q = r.pts[i];
    a += hypot(q.x - p.x, q.y - p.y) * (p.w + q.w);
  }
  return a;
}

/** 半分の幅：細い流れから、集まった水が多いほど太く（平方根で、太い川ばかりにならないように）。 */
function widthOf(acc: number, accMax: number): number {
  return (4.5 + 17 * Math.sqrt(acc / accMax));
}
/** 作り終えた川の点の w の上限（widthOf の上限に、川幅の揺らぎの上限 (0.86 + 0.28) × 1.3 を掛けた物より大きく取る）。触れるかを探す半径に使う。 */
const W_BUILT_MAX = (4.5 + 17) * 1.5;

function findLakes(h: Float32Array, filled: Float32Array, comp: Int32Array, outlet: Outlet, seed: number, opts: WaterOpts): Lake[] {
  const N = TW * TH;
  const DMIN = 0.004;
  const basins: { cells: number[]; fill: number; depth: number }[] = [];
  const stack: number[] = [];
  for (let s0 = 0; s0 < N; s0++) {
    if (comp[s0] >= 0 || filled[s0] - h[s0] < DMIN) continue;
    const id = basins.length, cells: number[] = [];
    let fill = 0, depth = 0;
    comp[s0] = id; stack.push(s0);
    while (stack.length) {
      const c = stack.pop()!;
      cells.push(c);
      if (filled[c] > fill) fill = filled[c];
      if (filled[c] - h[c] > depth) depth = filled[c] - h[c];
      const cx = c % TW, cy = (c - cx) / TW;
      for (let j = 0; j < 4; j++) {
        const nx = cx + NB[j][0], ny = cy + NB[j][1];
        if (nx < 0 || ny < 0 || nx >= TW || ny >= TH) continue;
        const k = nx + ny * TW;
        if (comp[k] >= 0 || filled[k] - h[k] < DMIN) continue;
        comp[k] = id; stack.push(k);
      }
    }
    basins.push({ cells, fill, depth });
  }
  // 水面の高さ：窪みを満たす高さから、広すぎない所まで下げる（岸は高さの等高線のまま）。
  const AMIN = Math.PI * (60) ** 2, AMAX = Math.PI * (170) ** 2, M = 260;
  const cand: Lake[] = [];
  basins.forEach((b, id) => {
    if (b.cells.length * TCELL * TCELL < AMIN || b.depth < 0.012) return;
    // 必要なのは広さの上限に当たる高さだけ。マスの並びは保ち、高さのコピーから選ぶ。
    const hs = new Float64Array(b.cells.length);
    for (let i = 0; i < hs.length; i++) hs[i] = h[b.cells[i]];
    const maxN = Math.floor(AMAX / (TCELL * TCELL));
    // 縁まで満たさず（浅い縁は湿地のまま）、広さの上限までに収める。
    const level = Math.min(b.fill - b.depth * 0.35, selectKth(hs, Math.min(hs.length - 1, maxN)));
    let n = 0, sx = 0, sy = 0;
    for (const c of b.cells) if (h[c] < level) { n++; sx += (c % TW + 0.5) * TCELL; sy += (Math.floor(c / TW) + 0.5) * TCELL; }
    if (n * TCELL * TCELL < AMIN) return;
    const x = sx / n, y = sy / n;
    if (x < M || y < M || x > WORLD_W - M || y > WORLD_H - M || edgeCoords(outlet.edge, x, y).d < M * 2) return;
    cand.push({ x, y, r: Math.sqrt((n * TCELL * TCELL) / Math.PI), level, comp: id, seed: seed + 900 + id * 37 });
  });
  // 深くて広い窪みから。湖どうしは離す。
  cand.sort((p, q) => basins[q.comp].depth * q.r - basins[p.comp].depth * p.r);
  const max = Math.round((1.2 * opts.wet + 0.3) * AREA_K);
  const res: Lake[] = [];
  for (const l of cand) {
    if (res.length >= max) break;
    if (res.some((o) => hypot(o.x - l.x, o.y - l.y) < o.r + l.r + 400)) continue;
    res.push(l);
  }
  return res;
}

/** 川の筋（マスの列）。list は作る順（親が先）の、残した筋の番号。owner はマス → そのマスを本流として通る筋。 */
interface Courses {
  raws: { cells: number[]; end: number; mouth: boolean; lake?: Set<number> }[];
  owner: Int32Array;
  list: number[];
}

/** 集まった水が cut 以上のマスを、源から下流へたどって川の筋にする。 */
function riverCourses(acc: Float32Array, rec: Int32Array, up: Int32Array, candidates: number[], cut: number, inlets: Inlet[], owner: Int32Array): Courses {
  // 境は cut0 以上。上流でいちばん水の多いマスも境に届かなければ、ここが源。
  const heads: number[] = [];
  for (const i of candidates) if (acc[i] >= cut && (up[i] < 0 || acc[up[i]] < cut)) heads.push(i);
  // 源から下流へたどり、本流でない所（ほかの川の支流になる所）で止める。
  type Raw = { cells: number[]; end: number; mouth: boolean; lake?: Set<number> };
  const raws: Raw[] = [];
  for (const hd of heads) {
    const cells = [hd];
    let c = hd, mouth = false;
    for (;;) {
      const r = rec[c];
      if (r === -2) { mouth = true; break; }
      if (r < 0) break;
      cells.push(r);
      if (up[r] !== c) break; // r で、より大きな川に合わさる。
      c = r;
    }
    raws.push({ cells, end: cells[cells.length - 1], mouth });
  }
  // マス → そのマスを本流として通る川。
  owner.fill(-1);
  raws.forEach((rw, i) => { const last = rw.mouth ? rw.cells.length : rw.cells.length - 1; for (let j = 0; j < last; j++) owner[rw.cells[j]] = i; });
  // 短い支流（ほかの川が流れ込まない先の、短い川）は、細かい筋が多すぎないように落とす。
  const LMIN = Math.round((380) / TCELL);
  const alive = raws.map(() => true);
  const inflow = new Int32Array(raws.length);
  raws.forEach((rw) => { if (!rw.mouth) { const o = owner[rw.end]; if (o >= 0) inflow[o]++; } });
  for (let changed = true; changed;) {
    changed = false;
    raws.forEach((rw, i) => {
      if (!alive[i] || rw.mouth || inflow[i] > 0 || rw.cells.length >= LMIN) return;
      alive[i] = false; changed = true;
      const o = owner[rw.end]; if (o >= 0) inflow[o]--;
    });
  }
  // 親を先に作る順に並べる。
  const depth = (i: number): number => { let d = 0, c = i; while (!raws[c].mouth && owner[raws[c].end] >= 0 && d < 50) { c = owner[raws[c].end]; d++; } return d; };
  const list = raws.map((_, i) => i).filter((i) => alive[i]).sort((a, b) => depth(a) - depth(b));
  // 湖へ注ぐ細い川の候補：まだ川でない流れ込みのうちいちばん水の多い物（川になっている流れと同じ筋は選ばない。重なる）。
  // 湖の中で終わる。作った川がすでに湖の水の中を通るなら、形を作る時に落とす（shapeRivers）。
  // 湖のそばをほかの川が通ると、選んだ流れが湖の手前でその川に触れて作れないことがあるので、別の筋の候補を幾つか並べ、作れた最初の一本を使う。
  for (const il of inlets) {
    const used = new Set<number>();
    let n = 0;
    for (const k of il.entries) {
      if (n >= LAKE_TRIES) break;
      if (acc[k] >= cut || used.has(k)) continue;
      const cells = il.make(k);
      if (!cells) continue;
      // 同じ筋（上流で同じマスを通る）は候補にしない。
      if (cells.some((c) => used.has(c))) continue;
      for (const c of cells) if (!il.water.has(c)) used.add(c);
      list.push(raws.length);
      raws.push({ cells, end: cells[cells.length - 1], mouth: false, lake: il.water });
      n++;
    }
  }
  return { raws, owner, list };
}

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

/** 筋を川の折れ線にする：親を先に作り、支流の口を親の線の上に合わせる。quick なら、ほかの川や自分の別の所を避けない（広さを測るだけの形）。 */
function shapeRivers({ raws, owner, list }: Courses, h: Float32Array, acc: Float32Array, accMax: number, seed: number, outlet: Outlet, quick: boolean): River[] {
  const idx = new Map<number, number>();
  const rivers: River[] = [];
  const built = new PtHash();
  // すでに川が通る湖と、細い川を注いだ湖にはもう足さない。
  const fed = new Set<Set<number>>();
  let checked: Set<number> | undefined;
  for (const i of list) {
    const rw = raws[i];
    const parentRaw = rw.mouth || rw.lake ? -1 : owner[rw.end];
    const parent = parentRaw >= 0 ? idx.get(parentRaw) ?? -1 : -1;
    if (!rw.mouth && !rw.lake && parent < 0) continue; // 落とした川へ流れ込む川（短すぎて作れなかった川へ流れ込む物）
    let cells = rw.cells;
    if (rw.lake) {
      if (fed.has(rw.lake)) continue;
      // 湖の水の奥（縁のマスでない所）を通る川がもうあれば、足さない。粗いマスの上で通っていても、蛇行した線は縁をかすめるだけのことがある。
      const water = rw.lake, deep = (x: number, y: number) => {
        const tx = Math.floor(x / TCELL), ty = Math.floor(y / TCELL), t = tx + ty * TW;
        return water.has(t) && water.has(t - 1) && water.has(t + 1) && water.has(t - TW) && water.has(t + TW);
      };
      // 同じ湖の候補が続き、前の候補を作れなかった時は、調べる川も変わらない。
      if (checked !== water && rivers.some((r) => r.pts.some((p) => deep(p.x, p.y)))) {
        fed.add(water);
        continue;
      }
      checked = water;
      // 上流でほかの川に触れるなら、触れる所より下（湖の側）だけにする（触れた所で合流して、湖まで届かなくなるため）。
      // 源はほかの川から歩いて通れるだけ離す。源がほかの川に接すると、川と細い川と湖がつながって、回り込めない壁になる。
      let from = 0;
      for (let j = cells.length - 1; j >= 0 && !from; j--) {
        const x = (cells[j] % TW + 0.5) * TCELL, y = (Math.floor(cells[j] / TW) + 0.5) * TCELL, w = widthOf(acc[cells[j]], accMax) * WOB + TCELL;
        if (built.some(x, y, w + W_BUILT_MAX + GAP, (v) => { const q = rivers[v >> 16].pts[v & 0xffff]; return hypot(q.x - x, q.y - y) < w + q.w + GAP; })) from = j + 1 + SOURCE_CLEAR;
      }
      cells = cells.slice(from);
      if (cells.length < 6) continue;
    }
    const r = shapeRiver(cells, h, acc, accMax, seed + 31 + i * 57, rw.mouth, outlet, parent, rivers, built, quick);
    if (!r) continue;
    if (rw.lake) fed.add(rw.lake);
    idx.set(i, rivers.length);
    built.add(rivers.length, r.pts);
    rivers.push(r);
    checked = undefined;
  }
  return rivers;
}

/** 川の点を近くから引くための区画の表（値は 川の番号 << 16 | 点の番号）。 */
class PtHash {
  static readonly B = 64;
  private readonly nx = Math.ceil(WORLD_W / PtHash.B) + 1;
  private readonly cells = new Map<number, number[]>();
  add(ri: number, pts: readonly { x: number; y: number }[]): void {
    const B = PtHash.B;
    pts.forEach((p, i) => {
      const k = clamp(Math.floor(p.x / B), 0, this.nx - 1) + Math.max(0, Math.floor(p.y / B)) * this.nx;
      let a = this.cells.get(k);
      if (!a) this.cells.set(k, (a = []));
      a.push((ri << 16) | i);
    });
  }
  /** (x, y) から r の内にありうる点の値を、f に一つずつ渡す。f が true を返したらそこで止めて true。 */
  some(x: number, y: number, r: number, f: (v: number) => boolean): boolean {
    const B = PtHash.B, x0 = Math.floor((x - r) / B), x1 = Math.floor((x + r) / B), y0 = Math.floor((y - r) / B), y1 = Math.floor((y + r) / B);
    // add と同じく、世界の外の点は端のマスに入っているので、探す範囲も端のマスへ寄せる。
    for (let by = Math.max(0, y0), byEnd = Math.max(0, y1); by <= byEnd; by++)
      for (let bx = clamp(x0, 0, this.nx - 1), bxEnd = clamp(x1, 0, this.nx - 1); bx <= bxEnd; bx++) {
        const a = this.cells.get(bx + by * this.nx);
        if (a) for (const v of a) if (f(v)) return true;
      }
    return false;
  }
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

/** 線分 ab と cd が交わるか（端で触れるだけなら交わらない）。 */
function crosses(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }): boolean {
  const d1 = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x), d2 = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
  if (d1 * d2 >= 0) return false;
  const d3 = (d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x), d4 = (d.x - c.x) * (b.y - c.y) - (d.y - c.y) * (b.x - c.x);
  return d3 * d4 < 0;
}

/** 曲がりの内の州の先から向こう岸までに残す、深い帯の幅（歩くマスの斜めの幅に、渇水で州が広がる分を足す）。 */
const DEEP_MIN = CELL * Math.SQRT2 + 2;

/** 湖へ注ぐ細い川の候補を、湖ごとに幾つまで並べるか。 */
const LAKE_TRIES = 4;

/** 湖へ注ぐ細い川の源を、ほかの川から離すマスの数（粗いマス）。 */
const SOURCE_CLEAR = Math.ceil((120) / TCELL);

/** 岸の揺らぎ（幅の揺らぎと岸の線の出入り）でいちばん広がる割合。重なりを見る時は、まだ揺らしていない幅にこれを掛ける。 */
const WOB = 1.5;
/** 二つの川の岸と岸の間に残す隙間。 */
const GAP = 8;

/**
 * マスの列から、川の折れ線を作る：なめらかにして、平らな所ほど大きく蛇行させる（急な所はまっすぐで速い）。
 * 蛇行は川ごとに勝手にずらすので、そのままでは近くの川や自分の別の所に掛かり、川が交わって見える。
 * 掛かる所だけ振れを弱める。蛇行させる前の筋（流れの木の上の線なので交わらない）でも触れる川は、触れた所で合流させる。
 * 支流の口は親の線の上に合わせ、河口は世界の外まで延ばす。作れないほど短ければ null。
 */
function shapeRiver(cells: number[], h: Float32Array, acc: Float32Array, accMax: number, seed: number, mouth: boolean, outlet: Outlet, parent: number, rivers: readonly River[], built: PtHash, quick = false): River | null {
  const raw = cells.map((c) => ({ x: (c % TW + 0.5) * TCELL, y: (Math.floor(c / TW) + 0.5) * TCELL }));
  if (mouth) {
    // 河口は世界の外まで。
    const last = raw[raw.length - 1];
    const { a } = edgeCoords(outlet.edge, last.x, last.y);
    const o = pointAt(outlet.edge, a, -60);
    raw.push(o);
  }
  const wRaw = cells.map((c) => widthOf(acc[c], accMax));
  const base = smoothRiver(raw, 3);
  const L = base[base.length - 1].s || 1, nb = base.length;
  // 幅：マスの幅を、長さの割合で対応させて前後でならす。
  const wAt = (s: number) => {
    const f = clamp((s / L) * (wRaw.length - 1), 0, wRaw.length - 1);
    let sum = 0, c = 0;
    for (let k = -3; k <= 3; k++) { const j = clamp(Math.round(f) + k, 0, wRaw.length - 1); sum += wRaw[j]; c++; }
    return sum / c;
  };
  // 坂：前後の高さの差（元の高さで。満たした窪みは平ら）。
  const slopeAt = (i: number) => {
    const a = base[Math.max(0, i - 6)], b = base[Math.min(base.length - 1, i + 6)];
    const ds = Math.max(STEP, b.s - a.s);
    return Math.max(0, hSample(h, a.x, a.y) - hSample(h, b.x, b.y)) / ds;
  };
  // 蛇行：流れに直角にずらす。波長は川幅に比例し、振れ幅は平らなほど大きい。端（源・合流・河口）では 0 へ。
  // 点ごとの、ずらす向き（nx, ny）と、いっぱいに振った時のずれ（off）。実際のずれは off に振れの割合 k を掛ける。
  const nx = new Float32Array(nb), ny = new Float32Array(nb), off = new Float32Array(nb), lam = new Float32Array(nb);
  const ws = new Float32Array(nb), vs = new Float32Array(nb);
  let phase = valueNoise(seed, 1, seed) * Math.PI * 2;
  for (let i = 0; i < nb; i++) {
    const p = base[i], prev = base[Math.max(0, i - 2)], next = base[Math.min(nb - 1, i + 2)];
    let tx = next.x - prev.x, ty = next.y - prev.y;
    const tl = hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const w = wAt(p.s);
    const sl = slopeAt(i);
    const flat = 1 - clamp(sl / 0.0009, 0, 1);
    const lambda = (22 * w + 160) * (0.8 + 0.4 * valueNoise(p.s / 900, 2, seed));
    phase += (Math.PI * 2 * STEP) / lambda;
    const amp = lambda * 0.3 * (0.25 + 0.75 * flat);
    const endFade = Math.min(1, p.s / lambda, (L - p.s) / lambda);
    off[i] = amp * Math.max(0, endFade) * (0.75 * Math.sin(phase) + 0.5 * (fbm(p.s / lambda, 7, seed, 2) - 0.5));
    nx[i] = -ty; ny[i] = tx; lam[i] = lambda; ws[i] = w; vs[i] = clamp(sl / 0.0012, 0, 1);
  }
  // 振れの割合 k で線を作る：ずらして、もう一度ならして等間隔に取り直す（幅と速さは近い元の点から。src はその元の点の番号）。
  const k = new Float32Array(nb).fill(1);
  const build = (): { pts: RiverPt[]; src: Int32Array } => {
    const pts = base.map((p, i) => ({ x: p.x + nx[i] * off[i] * k[i], y: p.y + ny[i] * off[i] * k[i] }));
    const smooth = smoothRiver(pts, 2);
    const Ls = Math.max(1, smooth[smooth.length - 1].s), src = new Int32Array(smooth.length);
    const out = smooth.map((p, i) => {
      const j = (src[i] = clamp(Math.round((p.s / Ls) * (nb - 1)), 0, nb - 1));
      return { x: p.x, y: p.y, w: ws[j], v: vs[j] };
    });
    return { pts: out, src };
  };
  // 作り終えたほかの川に、岸が触れる点か（触れた川の番号。なければ -1）。
  const touch = (p: RiverPt): number => {
    let hit = -1;
    const reach = p.w * WOB + W_BUILT_MAX + GAP;
    built.some(p.x, p.y, reach, (v) => {
      const q = rivers[v >> 16].pts[v & 0xffff];
      const need = p.w * WOB + q.w + GAP;
      if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 >= need * need) return false;
      hit = v >> 16;
      return true;
    });
    return hit;
  };
  // 蛇行させない筋で初めて触れる所（そこで合流させるので、その先の重なりは振れを弱めても消えない）。
  const flatLine = quick ? null : (k.fill(0), build());
  let cutAt = nb;
  if (flatLine) for (let i = 0; i < flatLine.pts.length; i++) if (touch(flatLine.pts[i]) >= 0) { cutAt = flatLine.src[i]; break; }
  k.fill(1);
  // 掛かる所の振れを弱めて作り直す。最後の回は振れを 0 にする（筋そのものは掛からない）。
  const TRIES = 6;
  let line = build();
  for (let t = 0; t < TRIES && !quick; t++) {
    const own = new PtHash();
    own.add(0, line.pts);
    const S = new Float32Array(line.pts.length);
    let wMax = 0;
    for (const q of line.pts) wMax = Math.max(wMax, q.w);
    for (let i = 1; i < S.length; i++) S[i] = S[i - 1] + hypot(line.pts[i].x - line.pts[i - 1].x, line.pts[i].y - line.pts[i - 1].y);
    const bad: number[] = [];
    line.pts.forEach((p, i) => {
      const j = line.src[i];
      if (j >= cutAt - 4) return;
      // 自分の別の所：岸と岸が触れて、そこまで川に沿って遠い（曲がりの内側どうしは近くて当たり前なので見ない）。
      // 近い所でも、線が自分と交わる所（曲がりの内側へ、曲がりの半径より大きくずらした所の小さな輪）。
      const nxt = line.pts[i + 1];
      const self = own.some(p.x, p.y, (p.w + wMax) * WOB + GAP + STEP, (v) => {
        const m = v & 0xffff, q = line.pts[m];
        const need = (p.w + q.w) * WOB + GAP;
        if (Math.abs(S[m] - S[i]) > 2 * need && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < need * need) return true;
        return !!nxt && m > i + 1 && m < line.pts.length - 1 && crosses(p, nxt, q, line.pts[m + 1]);
      });
      if (self || touch(p) >= 0) bad.push(j);
    });
    if (!bad.length) break;
    const last = t === TRIES - 1;
    for (const j of bad) {
      const kj = last ? 0 : k[j] * 0.5, W = Math.max(2, Math.round(lam[j] / STEP));
      for (let m = Math.max(0, j - W); m <= Math.min(nb - 1, j + W); m++) {
        const u = Math.abs(m - j) / W, sm = u * u * (3 - 2 * u);
        k[m] = Math.min(k[m], kj + (1 - kj) * sm);
      }
    }
    line = build();
  }
  let out = line.pts;
  // 合流：初めてほかの川に触れた所で切り、その川へ流れ込ませる。触れなければ、もとの流れ込む先（本流なら世界の外へ）。
  let into = parent, isMouth = mouth;
  for (let i = 0; i < out.length && !quick; i++) {
    const o = touch(out[i]);
    if (o < 0) continue;
    out = out.slice(0, i + 1);
    into = o; isMouth = false;
    break;
  }
  if (out.length < 3) return null;
  // 支流の口を、流れ込む川の線のいちばん近い点に合わせる。口の手前から少しずつ寄せる。
  if (into >= 0) {
    const end = out[out.length - 1];
    let best = rivers[into].pts[0], bd = Infinity;
    for (const q of rivers[into].pts) { const d = (q.x - end.x) ** 2 + (q.y - end.y) ** 2; if (d < bd) { bd = d; best = q; } }
    const dx = best.x - end.x, dy = best.y - end.y;
    const span = Math.min(out.length - 1, 12);
    out = out.map((p) => ({ ...p }));
    for (let j = 0; j <= span; j++) {
      const t = 1 - j / span, q = out[out.length - 1 - j];
      q.x += dx * t * t; q.y += dy * t * t;
    }
  }
  // 川幅の揺らぎ：曲がりの頂は外の岸が削られて広く（淵）、ほかもゆっくり広がったり狭まったりする（同じ幅の管が続かないように）。
  // 幅そのものを変えるので、橋の長さ・浅瀬・岸の色はこの幅に従う。
  const n = out.length, turn = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) {
    const a = out[i - 1], c = out[i], b = out[i + 1];
    const ax = c.x - a.x, ay = c.y - a.y, bx = b.x - c.x, by = b.y - c.y;
    turn[i] = (ax * by - ay * bx) / ((hypot(ax, ay) || 1) * (hypot(bx, by) || 1));
  }
  for (let i = 0; i < n; i++) {
    let kk = 0;
    for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) kk += turn[j];
    // 端（源・合流・河口）ではもとの幅に戻す（合流の口と、親の川の幅がずれないように）。
    const fade = Math.min(1, i / 6, (n - 1 - i) / 6);
    const f = (0.86 + 0.28 * valueNoise(i / 9, 3, seed + 17)) * (1 + 0.3 * Math.min(1, Math.abs(kk) / 0.5));
    out[i].w *= 1 + (f - 1) * fade;
  }
  return { pts: out, parent: into, mouth: isMouth, seed };
}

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

  /** (x, y) にいちばん近い川の点（縁の近くだけ。遠い所と湖は null）。 */
  nearPt(rivers: readonly River[], x: number, y: number): { river: number; i: number } | null {
    const gx = clamp(Math.floor(x / CELL), 0, GRID_W - 1), gy = clamp(Math.floor(y / CELL), 0, GRID_H - 1);
    const v = this.near[gx + gy * GRID_W];
    if (v < 0 || v === 0x7fffffff) return null;
    const river = v >>> 16, i = v & 0xffff;
    return river < rivers.length ? { river, i } : null;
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

/** 川の点 i での流れの向き（単位ベクトル。下流へ）。 */
export function flowDir(r: River, i: number): { x: number; y: number } {
  const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)];
  const dx = b.x - a.x, dy = b.y - a.y, l = hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

