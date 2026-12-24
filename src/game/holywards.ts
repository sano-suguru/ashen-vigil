// 聖都の区画：通りで切った街区（見た目の境と合うので、区画ごとに暮らしを変えても不自然に見えない）。レイアウト（world.holy.plan）から決まり、保存しない。
// 市壁の内をグリッドに切り、通りの上のマスを境にして、つながったマスを一つの街区にまとめる。小さすぎる街区は隣へ寄せ、
// 通りの上のマスはいちばん近い街区に入れる（壁の内のどの点も、どれか一つの区画に入る）。
import type { CityPlan } from '../world/holycity';
import { segDistance } from '../world/place';

export type WardKind = 'sanctum' | 'market' | 'gate' | 'craft';

export interface Ward {
  id: number;
  kind: WardKind;
  /** 街区の真ん中（マスの重心）。 */
  x: number;
  y: number;
  /** 隣り合う区画（通りを挟んで向かい合う区画も入る）。 */
  adj: number[];
}

export interface Wards {
  list: Ward[];
  /** グリッドの左上と、マスの大きさ・数。 */
  ox: number;
  oy: number;
  cell: number;
  w: number;
  h: number;
  /** マスごとの区画（壁の外は -1）。 */
  grid: Int16Array;
}

const CELL = 16;
/** これより小さい街区（マスの数）は隣へ寄せる。小さな区画が多いと、歩くたびに切り替わる。 */
const MIN_CELLS = 90;
/** 街区の大きさの目安（マスの数）。都の通りは環と門へ向かう筋だけなので、それより大きな街区は、都の真ん中からの向きで等分する。 */
const TARGET_CELLS = 380;
const STREET_HALF = 14, AVENUE_HALF = 26;

/** 閉じた折れ線の内か。 */
function inPoly(x: number, y: number, pts: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function buildWards(plan: CityPlan): Wards {
  const R = plan.R * 1.2;
  const ox = plan.cx - R, oy = plan.cy - R, w = Math.ceil((2 * R) / CELL), h = w;
  const grid = new Int16Array(w * h).fill(-1);
  const center = (i: number) => ({ x: ox + ((i % w) + 0.5) * CELL, y: oy + (Math.floor(i / w) + 0.5) * CELL });
  // 0：壁の内の家の地面、1：通り、-1：壁の外。
  const ground = new Int8Array(w * h).fill(-1);
  const { precinct: P } = plan;
  for (let i = 0; i < w * h; i++) {
    const c = center(i);
    if (!inPoly(c.x, c.y, plan.wall)) continue;
    const street = plan.avenue.some((s) => segDistance(c.x, c.y, s) < AVENUE_HALF) || plan.streets.some((s) => segDistance(c.x, c.y, s) < STREET_HALF);
    ground[i] = street ? 1 : 0;
  }
  // 聖域は一つの区画（台の上は通りで切らない）。台の四角は大聖堂の軸に沿うが、ここでは台の縁までの円で足りる。
  const inSanctum = (i: number) => { const c = center(i); return Math.hypot(c.x - P.x, c.y - P.y) < P.r; };
  // つながったマスを一つの街区にする。
  const comp = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  const nb = (i: number) => {
    const x = i % w, y = Math.floor(i / w), out: number[] = [];
    if (x > 0) out.push(i - 1);
    if (x < w - 1) out.push(i + 1);
    if (y > 0) out.push(i - w);
    if (y < h - 1) out.push(i + w);
    return out;
  };
  const flood = (start: number, ok: (i: number) => boolean) => {
    const id = sizes.length;
    let n = 0;
    const q = [start];
    comp[start] = id;
    while (q.length) {
      const i = q.pop()!;
      n++;
      for (const j of nb(i)) if (comp[j] < 0 && ok(j)) { comp[j] = id; q.push(j); }
    }
    sizes.push(n);
  };
  const sanctumStart = [...ground.keys()].find((i) => ground[i] >= 0 && inSanctum(i));
  if (sanctumStart != null) flood(sanctumStart, (j) => ground[j] >= 0 && inSanctum(j));
  for (let i = 0; i < w * h; i++) if (ground[i] === 0 && comp[i] < 0) flood(i, (j) => ground[j] === 0 && comp[j] < 0);
  // 通りのマスを、いちばん近い街区に入れる（幅優先で外へ広げる）。
  const grow = () => {
    let q = [...comp.keys()].filter((i) => comp[i] >= 0);
    while (q.length) {
      const next: number[] = [];
      for (const i of q) for (const j of nb(i)) if (comp[j] < 0 && ground[j] >= 0) { comp[j] = comp[i]; next.push(j); }
      q = next;
    }
  };
  // 小さい街区は、いちばん長く接している隣の街区へ寄せる（聖域を寄せ先にするのは、聖域にしか接していない時だけ）。寄せた後は数え直す。
  const merge = () => {
    for (;;) {
      const count = new Map<number, number>();
      for (const c of comp) if (c >= 0) count.set(c, (count.get(c) ?? 0) + 1);
      const small = [...count].filter(([c, n]) => n < MIN_CELLS && c !== 0).sort((a, b) => a[1] - b[1])[0];
      if (!small) return;
      const touch = new Map<number, number>();
      for (let i = 0; i < w * h; i++) {
        if (comp[i] !== small[0]) continue;
        for (const j of nb(i)) if (comp[j] >= 0 && comp[j] !== small[0] && comp[j] !== 0) touch.set(comp[j], (touch.get(comp[j]) ?? 0) + 1);
      }
      // 聖域にしか接していなければ、聖域に入れる（壁の内のどのマスも、どれかの区画に入るように）。
      const to = [...touch].sort((a, b) => b[1] - a[1])[0] ?? [0];
      for (let i = 0; i < w * h; i++) if (comp[i] === small[0]) comp[i] = to[0];
    }
  };
  grow();
  merge();
  // 大きな街区を、都の真ん中からの向きで等分する（環の通りと門への筋の間の、帯のような街区を切る）。
  {
    let next = Math.max(...comp) + 1;
    const groups = new Map<number, number[]>();
    for (let i = 0; i < w * h; i++) if (comp[i] > 0 || (comp[i] === 0 && sanctumStart == null)) (groups.get(comp[i]) ?? groups.set(comp[i], []).get(comp[i])!).push(i);
    for (const cells of groups.values()) {
      const k = Math.round(cells.length / TARGET_CELLS);
      if (k < 2) continue;
      const ang = cells.map((i) => { const c = center(i); return Math.atan2(c.y - plan.cy, c.x - plan.cx); });
      // いちばん広い隙間の後ろから角度を測る（-π と π の継ぎ目をまたぐ街区のため）。
      const sorted = [...ang].sort((a, b) => a - b);
      let gap = sorted[0] + Math.PI * 2 - sorted[sorted.length - 1], from = sorted[0];
      for (let j = 1; j < sorted.length; j++) if (sorted[j] - sorted[j - 1] > gap) { gap = sorted[j] - sorted[j - 1]; from = sorted[j]; }
      const rel = ang.map((a) => (a - from + Math.PI * 4) % (Math.PI * 2));
      const span = Math.max(...rel) + 1e-6;
      const ids = [...Array(k).keys()].map((j) => (j === 0 ? comp[cells[0]] : next++));
      cells.forEach((i, j) => { comp[i] = ids[Math.min(k - 1, Math.floor((rel[j] / span) * k))]; });
    }
  }
  // 番号を詰める。
  const ids = new Map<number, number>();
  for (let i = 0; i < w * h; i++) {
    if (comp[i] < 0) continue;
    if (!ids.has(comp[i])) ids.set(comp[i], ids.size);
    grid[i] = ids.get(comp[i])!;
  }
  const n = ids.size;
  const sx = new Float64Array(n), sy = new Float64Array(n), cnt = new Float64Array(n);
  const adj = Array.from({ length: n }, () => new Set<number>());
  for (let i = 0; i < w * h; i++) {
    const k = grid[i];
    if (k < 0) continue;
    const c = center(i);
    sx[k] += c.x; sy[k] += c.y; cnt[k]++;
    for (const j of nb(i)) if (grid[j] >= 0 && grid[j] !== k) adj[k].add(grid[j]);
  }
  const list: Ward[] = [...Array(n).keys()].map((k) => ({ id: k, kind: 'craft', x: sx[k] / cnt[k], y: sy[k] / cnt[k], adj: [...adj[k]].sort((a, b) => a - b) }));
  const wards: Wards = { list, ox, oy, cell: CELL, w, h, grid };
  // 種類：聖域、市の広場のある区画、門の内の区画（門ごとに一つ）、残りは職人と町の人の区画。
  const sanctum = wardAt(wards, P.x, P.y);
  if (sanctum >= 0) list[sanctum].kind = 'sanctum';
  const mk = plan.squares[plan.squares.length - 1];
  const market = wardAt(wards, mk.x, mk.y);
  if (market >= 0 && list[market].kind === 'craft') list[market].kind = 'market';
  for (const g of plan.gates) {
    // 門の少し内の点。
    const a = Math.atan2(g.y - plan.cy, g.x - plan.cx);
    const k = wardAt(wards, g.x - Math.cos(a) * 60, g.y - Math.sin(a) * 60);
    if (k >= 0 && list[k].kind === 'craft') list[k].kind = 'gate';
  }
  return wards;
}

/** 点の区画（壁の外なら -1）。 */
export function wardAt(wd: Wards, x: number, y: number): number {
  const cx = Math.floor((x - wd.ox) / wd.cell), cy = Math.floor((y - wd.oy) / wd.cell);
  if (cx < 0 || cy < 0 || cx >= wd.w || cy >= wd.h) return -1;
  return wd.grid[cy * wd.w + cx];
}
