// 区画を彫る：歩ける所を部屋と道で開け、その外を土地にふさわしい物（森・崖・水）で塞ぐ。
// 開けた所からの距離（sd）を一度だけ測り、塞ぐ物も草むらもこの距離から決める。
import { Rng, valueNoise as valueNoise_, fbm as fbm_ } from '../../core/rng';
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_, WORLD_W as WORLD_W_, WORLD_H as WORLD_H_ } from '../../game/constants';
import { CliffMap } from '../cliffs';
import { edt2d, edt2dBox } from '../water';
import { TCELL as TCELL_, TW as TW_, TH as TH_, type Biome, B_FARM as B_FARM_, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE } from '../terrain';
import { G_GRASS, G_FOREST, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD as G_FIELD_, G_PAVE, G_HOLY, G_ROAD, G_OLDROAD, G_VILLAGE, G_GRAVE, G_RUIN, G_WATER, G_BRIDGE, G_TILLED, fieldNoise as fieldNoise_, FIELD_AT as FIELD_AT_, type Bridge } from '../surface';
import { Zone, SOLID as SOLID_, FREE as FREE_, SHUT as SHUT_, WATERY, type Prop } from '../zone';
const WORLD_W = WORLD_W_, WORLD_H = WORLD_H_, TCELL = TCELL_, TW = TW_, TH = TH_, FREE = FREE_, SHUT = SHUT_, SOLID = SOLID_, B_FARM = B_FARM_, FIELD_AT = FIELD_AT_, fieldNoise = fieldNoise_, G_FIELD = G_FIELD_;

const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_, valueNoise = valueNoise_, fbm = fbm_;
export interface Pt { x: number; y: number }
/** 塞ぐ物：森・崖・水・石壁の闇（地下）・崩れた町。 */
export type Barrier = 'forest' | 'cliff' | 'town' | 'water' | 'thicket';

/** 土地の種類ごとの、何もない所の地面。 */
export const GROUND_OF: Record<Biome, number> = { [B_FARM]: G_GRASS, [B_FOREST]: G_FOREST, [B_SWAMP]: G_SWAMP, [B_ASH]: G_WASTE, [B_HIGH]: G_ROCK, [B_BATTLE]: G_BATTLE };
/** 土地の種類ごとの木（src/art/models.ts の tree の型）。24〜26 は紅葉、32〜34 は裸の広葉樹、3・4 は針葉樹、5・6 は枯れ木、7 は焼けた木。 */
export const TREES: Record<Biome, readonly number[]> = {
  [B_FARM]: [24, 25, 26, 32, 33, 5], [B_FOREST]: [3, 4, 3, 4, 33, 34, 5, 24], [B_SWAMP]: [5, 6, 34, 5, 6, 32], [B_ASH]: [7, 7, 6, 5, 7], [B_HIGH]: [3, 4, 4, 6], [B_BATTLE]: [5, 6, 32, 7],
};

// 崖の高さをならす五点。粗いマスと歩行マスの対応は地形を問わず同じ。
// 左右（上下）で隣の何マス先を拾うかが異なるので、先にずらしてから切り捨てる。
function samples(n: number, size: number, stride: number) {
  const index = (at: number) => Math.floor(Math.max(4, Math.min(size - 4, at)) / CELL) * stride;
  const values = new Int32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const center = (k + 0.5) * TCELL;
    values[k*3] = index(center);
    values[k*3+1] = index(center+10);
    values[k*3+2] = index(center-10);
  }
  return values;
}
const CLIFF_X = samples(TW, WORLD_W, 1), CLIFF_Y = samples(TH, WORLD_H, GRID_W);

export class Carver {
  readonly open = new Uint8Array(GRID_W * GRID_H);
  /** 開けた所の縁からの距離（ワールドの単位。外が正、内が負）。measure の後に使う。 */
  sd = new Float32Array(0);
  constructor(readonly z: Zone, readonly rng: Rng) {}

  /** 縁の揺れた丸い部屋。sq は横長さ（1 が丸）。 */
  room(x: number, y: number, r: number, wob = 0.22, sq = 1): void {
    const s = this.z.seed, R = r * (1 + wob) * Math.max(1, sq);
    this.cells(x - R, y - R, x + R, y + R, (px, py, k) => {
      const dx = (px - x) / sq, dy = py - y, d = Math.sqrt(dx * dx + dy * dy);
      const e = r * (1 + (valueNoise(px / 90, py / 90, s + 41) - 0.5) * wob * 1.5 + (valueNoise(px / 34, py / 34, s + 42) - 0.5) * wob * 0.7);
      if (d < e) this.open[k] = 1;
    });
  }

  box(x: number, y: number, w: number, h: number, rot = 0, wob = 0): void {
    const c = Math.cos(rot), sn = Math.sin(rot), R = Math.hypot(w, h) / 2 + wob, s = this.z.seed;
    this.cells(x - R, y - R, x + R, y + R, (px, py, k) => {
      const dx = px - x, dy = py - y, u = Math.abs(dx * c + dy * sn), v = Math.abs(-dx * sn + dy * c), j = wob ? (valueNoise(px / 30, py / 30, s + 43) - 0.5) * 2 * wob : 0;
      if (u < w / 2 + j && v < h / 2 + j) this.open[k] = 1;
    });
  }

  /** 曲がりながら続く道（折れ線の間を揺らす）。通った点を返す。 */
  path(a: Pt, b: Pt, w: number, bend = 0.16): Pt[] {
    const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(2, Math.ceil(L / 60)), out: Pt[] = [];
    const ux = (b.x - a.x) / (L || 1), uy = (b.y - a.y) / (L || 1), k = this.rng.range(-1, 1) * bend * L, k2 = this.rng.range(-1, 1) * bend * 0.5 * L;
    for (let i = 0; i <= n; i++) {
      const t = i / n, o = Math.sin(t * Math.PI) * k + Math.sin(t * Math.PI * 2) * k2;
      out.push({ x: a.x + ux * L * t - uy * o, y: a.y + uy * L * t + ux * o });
    }
    this.along(out, w);
    return out;
  }

  along(pts: readonly Pt[], w: number): void {
    const s = this.z.seed;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, R = w * 1.3;
      this.cells(Math.min(a.x, b.x) - R, Math.min(a.y, b.y) - R, Math.max(a.x, b.x) + R, Math.max(a.y, b.y) + R, (px, py, k) => {
        const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)), ex = px - a.x - dx * t, ey = py - a.y - dy * t;
        const e = w * (0.8 + valueNoise(px / 70, py / 70, s + 44) * 0.5);
        if (ex * ex + ey * ey < e * e) this.open[k] = 1;
      });
    }
  }

  cells(x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number, k: number) => void): void {
    const gx0 = Math.max(2, Math.floor(x0 / CELL)), gx1 = Math.min(GRID_W - 3, Math.floor(x1 / CELL)), gy0 = Math.max(2, Math.floor(y0 / CELL)), gy1 = Math.min(GRID_H - 3, Math.floor(y1 / CELL));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) f(gx * CELL + 4, gy * CELL + 4, gx + gy * GRID_W);
  }

  measure(): void {
    // 外から縁までの距離は遠景にも使う。一方、内から測る時は開けた所と、そのすぐ外の一列で足りる。
    const { open } = this, work = new Float64Array(open.length), sd = this.sd = new Float32Array(open.length);
    let x0 = GRID_W, x1 = -1, y0 = GRID_H, y1 = -1;
    for (let y = 0, k = 0; y < GRID_H; y++) {
      let a = GRID_W, b = -1;
      for (let x = 0; x < GRID_W; x++, k++) {
        if (!open[k]) work[k] = 1e9;
        else { if (x < a) a = x; b = x; }
      }
      if (b < 0) continue;
      x0 = Math.min(a, x0); x1 = Math.max(b, x1); y0 = Math.min(y, y0); y1 = y;
    }
    edt2d(work, GRID_W, GRID_H);
    for (let k = 0; k < work.length; k++) sd[k] = (Math.sqrt(work[k]) - 0.5) * CELL;
    if (x1 < 0) return;
    x0 = Math.max(0, x0 - 1); x1 = Math.min(GRID_W - 1, x1 + 1);
    y0 = Math.max(0, y0 - 1); y1 = Math.min(GRID_H - 1, y1 + 1);
    for (let y = y0; y <= y1; y++) for (let k = y * GRID_W + x0, end = y * GRID_W + x1; k <= end; k++) work[k] = open[k] ? 1e9 : 0;
    edt2dBox(work, GRID_W, x0, y0, x1, y1);
    for (let y = y0; y <= y1; y++) for (let k = y * GRID_W + x0, end = y * GRID_W + x1; k <= end; k++) {
      if (open[k]) sd[k] = (0.5 - Math.sqrt(work[k])) * CELL;
    }
  }

  at(x: number, y: number): number { return this.sd[this.z.cellOf(x, y)]; }

  /** 崖で塞ぐ：開けた所の外を高くし、縁に岩肌の壁を立てる。 */
  cliffs(gap = 12): void {
    const z = this.z, t = z.terrain, L = 0.5;
    const h = t.h, d = this.sd, xs = CLIFF_X, ys = CLIFF_Y;
    for (let y = 0, i = 0; y < ys.length; y += 3) {
      const row = ys[y], below = ys[y+1], above = ys[y+2];
      for (let x = 0; x < xs.length; x += 3) {
        const col = xs[x];
        const s = d[col+row] + d[xs[x+1]+row] + d[xs[x+2]+row] + d[col+below] + d[col+above];
        h[i++] = L + Math.max(-120, Math.min(220, s / 5 - gap)) / 900;
      }
    }
    t.cliffLevels = [L];
    for (let ty = 1; ty < TH - 2; ty++) for (let tx = 1; tx < TW - 2; tx++) {
      const i = tx + ty * TW, a = h[i] - L;
      for (let side = 0; side < 2; side++) {
        const b = h[i + (side ? TW : 1)] - L;
        if ((a < 0) === (b < 0)) continue;
        const shift = TCELL * (a / (a - b));
        z.props.push({ kind: 'cliff', variant: 0, x: (tx + 0.5) * TCELL + (side ? 0 : shift), y: (ty + 0.5) * TCELL + (side ? shift : 0), r: 0, rot: 0, level: 0 });
      }
    }
    z.cliffs = new CliffMap(t, t.cliffLevels, z.props, WORLD_W);
  }

  /** 水で塞ぐ：開けた所の外を一つの沼にし、離れた所には葦の島を残す。 */
  flood(depth = 10): void {
    const z = this.z, t = z.terrain, L = 0.5, s = z.seed;
    t.fill((x, y) => {
      const d = this.at(Math.max(4, Math.min(WORLD_W - 4, x)), Math.max(4, Math.min(WORLD_H - 4, y)));
      const isle = d > 90 ? Math.max(0, fbm(x / 210, y / 210, s + 71, 3) - 0.56) * 1.6 * Math.min(1, (d - 90) / 120) : 0;
      return L + Math.max(-60, Math.min(80, depth - d)) / 1400 + isle;
    });
    const comp = new Int32Array(TW * TH);
    z.lakes = [{ x: WORLD_W / 2, y: WORLD_H / 2, r: WORLD_W / 2, level: L, comp: 0, seed: s + 9 }];
    z.water.build(z.rivers, z.lakes, t.h, comp);
  }

  /** 平らな土地に池を掘る。岸から外へゆるく上がり、まわりの高さに戻る。 */
  dig(ponds: readonly { x: number; y: number; r: number }[]): void {
    const z = this.z, t = z.terrain, LAND = 0.4, L = 0.385;
    t.fill((x, y) => ponds.reduce((h, p) => Math.min(h, L + Math.max(-40, Math.hypot(x - p.x, y - p.y) - p.r) / 2600), LAND));
    z.lakes = [{ x: ponds[0].x, y: ponds[0].y, r: ponds[0].r, level: L, comp: 0, seed: z.seed + 9 }];
    z.water.build(z.rivers, z.lakes, t.h, new Int32Array(TW * TH));
  }

  /** 開けた所の外を通れなくする（水のほか）。川と湖も塞ぐ。 */
  shut(): void {
    const nav = this.z.nav;
    for (let k = 0; k < nav.length; k++) if (!this.open[k]) nav[k] = SOLID;
  }

  paint(f: (x: number, y: number, k: number, sd: number) => number): void {
    const g = this.z.ground;
    for (let gy = 0; gy < GRID_H; gy++) for (let gx = 0; gx < GRID_W; gx++) { const k = gx + gy * GRID_W; g[k] = f(gx * CELL + 4, gy * CELL + 4, k, this.sd[k]); }
  }

  /** 折れ線に沿って地面を塗る。half の外へ縁を揺らす。 */
  road(pts: readonly Pt[], half: number, g: number): void {
    const s = this.z.seed, ground = this.z.ground;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, R = half * 1.6;
      this.cells(Math.min(a.x, b.x) - R, Math.min(a.y, b.y) - R, Math.max(a.x, b.x) + R, Math.max(a.y, b.y) + R, (px, py, k) => {
        const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)), ex = px - a.x - dx * t, ey = py - a.y - dy * t;
        const e = half * (0.7 + valueNoise(px / 30, py / 30, s + 45) * 0.6);
        if (ex * ex + ey * ey < e * e && ground[k] !== G_WATER && ground[k] !== G_BRIDGE && ground[k] !== G_PAVE) ground[k] = g;
      });
    }
  }

  patch(x: number, y: number, r: number, g: number, keep: readonly number[] = []): void {
    const s = this.z.seed, ground = this.z.ground;
    this.cells(x - r * 1.3, y - r * 1.3, x + r * 1.3, y + r * 1.3, (px, py, k) => {
      const d = Math.hypot(px - x, py - y), e = r * (0.72 + valueNoise(px / 44, py / 44, s + 46) * 0.5);
      if (d < e && ground[k] !== G_WATER && ground[k] !== G_BRIDGE && !keep.includes(ground[k])) ground[k] = g;
    });
  }

  /** 立っている土地。農地の森は、人が薪と豚の餌に育てた広葉樹の林なので、針葉樹を生やさない（高地と同じ森に見えた）。沼と森では、農地と同じ丸い広葉樹を湿った木に替える（紅葉は農地の目印にする）。 */
  land: string | undefined;
  treeOf(b: Biome): number { const v = this.rng.pick(TREES[b]); return this.land === 'marsh' && v >= 24 ? 40 + (v & 1) : this.land === 'field' && (v === 3 || v === 4) ? (v === 3 ? 24 : 33) : v; }
  tree(x: number, y: number, b: Biome): Prop { return this.z.put('tree', this.treeOf(b), x, y, this.rng.range(0, 6.28)); }

  /**
   * 開けた所の外を木と岩で埋める。縁は木を詰めて越えられない列に見せ、奥は疎らにする（奥は画面の縁にしか入らない）。
   * 数を一様に散らさず、湿りの模様で木立と空き地に分ける。
   */
  thicket(biome: (x: number, y: number) => Biome, o: { near?: number; far?: number; deep?: number; rocks?: number; yard?: readonly { x: number; y: number; r: number }[] } = {}): void {
    const { near = 25, far = 50, deep = 470, rocks = 0.12 } = o, rng = this.rng, z = this.z, s = z.seed;
    for (let y = 20; y < WORLD_H - 20; y += near) for (let x = 20; x < WORLD_W - 20; x += near) {
      const px = x + rng.range(-0.42, 0.42) * near, py = y + rng.range(-0.42, 0.42) * near, d = this.at(px, py);
      if (d < 9 || d > deep) continue;
      const clump = valueNoise(px / 120, py / 120, s + 51);
      const keep = d < 46 ? 0.92 : ((near * near) / (far * far)) * (0.35 + clump * 1.5);
      if (!rng.chance(keep) || o.yard?.some((c) => Math.hypot(px - c.x, py - c.y) < c.r)) continue;
      const k = z.cellOf(px, py), b = biome(px, py);
      if (z.ground[k] === G_WATER || z.nav[k] === WATERY || z.ground[k] === G_BRIDGE) continue;
      if (rng.chance(rocks)) z.put('rock', rng.int(0, 2), px, py, rng.range(0, 6.28));
      else if (rng.chance(d < 30 ? 0.24 : 0.12)) z.put('bush', rng.int(0, 3), px, py, rng.range(0, 6.28));
      else this.tree(px, py, b);
    }
  }

  /** 町家で埋める：通りと広場に面した家を先に並べ、奥は裏の家で詰める。戸口は、近い通りへ向ける。 */
  town(deep = 330, halls: readonly { x: number; y: number; r: number }[] = []): void {
    const rng = this.rng, z = this.z, all: { x: number; y: number; d: number }[] = [], bins = new Map<number, { x: number; y: number; r: number }[]>(), B = 80;
    for (let y = 40; y < WORLD_H - 40; y += 18) for (let x = 40; x < WORLD_W - 40; x += 18) { const px = x + rng.range(-5, 5), py = y + rng.range(-5, 5), d = this.at(px, py); if (d > 30 && d < deep) all.push({ x: px, y: py, d: Math.abs(d - 36) < 10 ? 0 : d }); }
    all.sort((a, b) => a.d - b.d);
    const clash = (x: number, y: number, r: number): boolean => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of bins.get(Math.floor(x / B) + i + (Math.floor(y / B) + j) * 256) ?? []) if (Math.hypot(q.x - x, q.y - y) < r + q.r) return true; return false; };
    for (const p of z.props) if (p.r > 30) { const k = Math.floor(p.x / B) + Math.floor(p.y / B) * 256; bins.set(k, [...(bins.get(k) ?? []), { x: p.x, y: p.y, r: Math.min(76, p.r) }]); }
    for (const { x, y } of all) {
      if (clash(x, y, 29) || halls.some((h) => Math.hypot(h.x - x, h.y - y) < h.r)) continue;
      const e = 14, gx = this.at(x + e, y) - this.at(x - e, y), gy = this.at(x, y + e) - this.at(x, y - e), a = Math.atan2(-gy, -gx), k = Math.floor(x / B) + Math.floor(y / B) * 256;
      z.put('townhouse', rng.int(0, 23), x, y, a - Math.PI / 2);
      bins.set(k, [...(bins.get(k) ?? []), { x, y, r: 29 }]);
    }
  }

  /** 岩を縁に沿って置く（崖の足元の転石）。 */
  rubble(chance: number, kinds: readonly string[] = ['rock']): void {
    const rng = this.rng, z = this.z;
    for (let y = 20; y < WORLD_H - 20; y += 26) for (let x = 20; x < WORLD_W - 20; x += 26) {
      const px = x + rng.range(-11, 11), py = y + rng.range(-11, 11), d = this.at(px, py);
      if (d < -30 || d > -4 || !rng.chance(chance) || !z.free(px, py)) continue;
      const g = z.ground[z.cellOf(px, py)];
      if (g === G_ROAD || g === G_PAVE || g === G_BRIDGE || g === G_OLDROAD) continue;
      z.put(rng.pick(kinds), rng.int(0, kinds[0] === 'rubble' ? 1 : 2), px, py, rng.range(0, 6.28));
    }
  }

  /** 開けた所の中に、木立・岩・茂みを塊で置く。道と、物の置き場（clear）は空ける。 */
  groves(density: number, clear: readonly { x: number; y: number; r: number }[], biome: (x: number, y: number) => Biome): void {
    const rng = this.rng, z = this.z, s = z.seed;
    for (let y = 30; y < WORLD_H; y += 34) for (let x = 30; x < WORLD_W; x += 34) {
      const px = x + rng.range(-15, 15), py = y + rng.range(-15, 15), d = this.at(px, py);
      if (d > -26) continue;
      const n = valueNoise(px / 150, py / 150, s + 61);
      if (n < 0.62 || !rng.chance(density * (n - 0.56) * 5)) continue;
      const g = z.ground[z.cellOf(px, py)];
      if (g === G_ROAD || g === G_OLDROAD || g === G_PAVE || g === G_HOLY || g === G_VILLAGE || g === G_WATER || g === G_BRIDGE || g === G_TILLED) continue;
      if (clear.some((c) => Math.hypot(px - c.x, py - c.y) < c.r) || !z.fits(px, py, 12)) continue;
      const u = rng.next();
      if (u < 0.58) this.tree(px, py, biome(px, py));
      else if (u < 0.72) z.put('rock', rng.int(0, 2), px, py, rng.range(0, 6.28));
      else if (u < 0.78) z.put('stump', rng.int(0, 1), px, py, rng.range(0, 6.28));
      else z.put('bush', rng.int(0, 3), px, py, rng.range(0, 6.28));
    }
  }

  /** 着く所から歩いて行けない開けたマスを塞ぐ（閉じた門の先は、開けば行けるので残す）。行けるマスの数を返す。 */
  reach(from: Pt): number {
    const nav = this.z.nav, seen = new Uint8Array(nav.length), stack = [this.z.cellOf(from.x, from.y)];
    seen[stack[0]] = 1;
    const steps = [1, -1, GRID_W, -GRID_W];
    const way = (j: number): boolean => nav[j] === FREE || nav[j] === SHUT;
    let n = 0;
    while (stack.length) {
      const k = stack.pop()!; n++;
      // 隣へ渡る所が 2 マスより狭ければ、体が通らないので、つながっていないと見なす。
      for (const d of steps) { const j = k + d, o = d === 1 || d === -1 ? GRID_W : 1; if (!seen[j] && way(j) && ((way(k + o) && way(j + o)) || (way(k - o) && way(j - o)))) { seen[j] = 1; stack.push(j); } }
    }
    for (let k = 0; k < nav.length; k++) if (nav[k] === FREE && !seen[k]) nav[k] = SOLID;
    return n;
  }
}

/** 種類の境を揺らした地面：開けた所は inn、外は out。畑の跡は農地にだけ現れる。 */
export function plainGround(z: Zone, b: Biome): (x: number, y: number) => number {
  const base = GROUND_OF[b], s = z.seed;
  return (x, y) => b === B_FARM && fieldNoise(x, y, s) > FIELD_AT ? G_FIELD : base;
}

/** 橋のマス。幅は人が三人並べる程度。 */
export function bridgeCells(z: Zone, b: Pick<Bridge, 'x' | 'y' | 'ang' | 'half'>, f: (k: number) => void, wide = 12): void {
  const c = Math.cos(b.ang), s = Math.sin(b.ang), R = b.half + 40;
  for (let y = b.y - R; y <= b.y + R; y += CELL) for (let x = b.x - R; x <= b.x + R; x += CELL) {
    const px = Math.floor(x / CELL) * CELL + 4, py = Math.floor(y / CELL) * CELL + 4, dx = px - b.x, dy = py - b.y;
    if (Math.abs(dx * c + dy * s) <= b.half + 22 && Math.abs(-dx * s + dy * c) <= wide) f(z.cellOf(px, py));
  }
}

export { G_GRAVE, G_RUIN, G_WASTE };
