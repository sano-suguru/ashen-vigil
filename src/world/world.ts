// 世界の手続き生成と、歩行判定の格子。
// 地形（地面の種類・川・森・墓所・廃村・道）は種から毎回同じに生成される。
// 変化する物（伐られた木など）は Prop の amount として保存する。
// 集落の誕生・陥落で後から変わる地面と場所（廃村）は、Game が保存して読み込み時に描き直す。
import { Rng, fbm, valueNoise } from '../core/rng';
import { dist, segDist, clamp } from '../core/math';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H, RING_R, RING_SEGMENTS } from '../game/constants';
import type { Prop, Site, Pile, Gate, SiteKind } from '../game/types';

export const G_GRASS = 0, G_ROAD = 1, G_FOREST = 2, G_WATER = 3, G_GRAVE = 4, G_ASH = 5, G_VILLAGE = 6, G_FORD = 7, G_BRIDGE = 8;

/** 格子の通行状態。 */
export const N_FREE = 0, N_BLOCK = 1, N_BUILDING = 2, N_WALL = 3, N_GATE = 4;

const GRAVE_NAMES = ['灰の丘の墓所', '鴉の墓所', '古い修道院の墓地', '名もなき塚', '北の納骨堂', '沈む墓所', '巡礼の墓地', '鐘楼の墓所', '石棺の谷'];
const RUIN_NAMES = ['焼けたエルム村', 'ハルデ村跡', '粉挽きの村跡', 'ブランの集落跡', '霧の宿場跡', 'オスト村跡', '鍛冶の村跡', '水車の村跡', 'ローデ村跡'];
/** 生き残りの集落の名前（世界ごとに並べ替えて使う）。 */
export const SETTLEMENT_NAMES = ['灰の聖堂', 'ヴェスト村', '鐘守りの里', 'ミルデン', '北の砦村', 'カレの宿', '石橋の村', 'ゼーン村', '樫の里', 'リンデ村', '狼煙の丘', 'アルム村'];

/** 廃村一つの瓦礫の数と、瓦礫一つの鉄。廃村一つで鉄 30。 */
export const PILES_PER_RUIN = 10;
export const IRON_PER_PILE = 3;
/** 墓所と廃村の数（設計書 §14）。 */
const GRAVE_COUNT = 7, RUIN_COUNT = 7;

/** 集落の門（東西に一つずつ）。 */
export function makeGates(x: number, y: number): Gate[] {
  const gates: Gate[] = [];
  for (const target of [0, Math.PI]) {
    let best = 0, bd = 1e9;
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const a = ((i + 0.5) / RING_SEGMENTS) * Math.PI * 2;
      const d = Math.abs(Math.atan2(Math.sin(a - target), Math.cos(a - target)));
      if (d < bd) { bd = d; best = i; }
    }
    const a = ((best + 0.5) / RING_SEGMENTS) * Math.PI * 2;
    gates.push({ ring: best, angle: a, x: x + Math.cos(a) * RING_R, y: y + Math.sin(a) * RING_R });
  }
  return gates;
}

interface River {
  pts: { x: number; y: number }[];
  seed: number;
}

export class World {
  readonly seed: number;
  readonly ground: Uint8Array;
  readonly props: Prop[] = [];
  readonly sites: Site[] = [];
  /** 廃村の瓦礫。 */
  readonly piles: Pile[] = [];
  /** 最初からある集落の位置（0 番がプレイヤーの集落）。 */
  readonly starts: { x: number; y: number }[] = [];
  /** プレイヤーが最初に縛られた集落の位置（祭壇の強さの基準。設計書 §7）。 */
  readonly vx: number;
  readonly vy: number;
  readonly rivers: River[] = [];
  /** 生成した時点の物・場所・瓦礫の数（それより後ろは集落の陥落などで増えた物）。 */
  readonly genPropCount: number;
  readonly genSiteCount: number;
  readonly genPileCount: number;
  /** 地形と物から決まる通行状態（建物を除く）。 */
  readonly baseNav: Uint8Array;
  /** 建物を含めた通行状態。 */
  readonly nav: Uint8Array;
  /** 格子ごとの建物 ID（-1 はなし）。 */
  readonly navOwner: Int32Array;
  /** 格子ごとの物の番号（-1 はなし）。 */
  readonly propCell: Int32Array;
  /** 建物の配置が変わるたびに増える。 */
  navVersion = 0;
  /** 地面の絵を焼き直す範囲（描画が拾う）。 */
  groundDirty: { x0: number; y0: number; x1: number; y1: number }[] = [];

  constructor(seed: number) {
    this.seed = seed;
    const rng = new Rng(seed);
    this.ground = new Uint8Array(GRID_W * GRID_H);
    this.baseNav = new Uint8Array(GRID_W * GRID_H);
    this.nav = new Uint8Array(GRID_W * GRID_H);
    this.navOwner = new Int32Array(GRID_W * GRID_H).fill(-1);
    this.propCell = new Int32Array(GRID_W * GRID_H).fill(-1);

    // プレイヤーの集落は中央付近。
    this.vx = WORLD_W * 0.5 + rng.range(-400, 400);
    this.vy = WORLD_H * 0.5 + rng.range(-200, 200);
    this.starts.push({ x: this.vx, y: this.vy });

    this.genRivers(rng);
    this.genStarts(rng);
    this.genSites(rng);
    const roads = this.genRoads(rng);
    this.paintGround(roads);
    this.genProps(rng, roads);
    this.genPiles(new Rng(seed ^ 0x77e15a));
    this.genPropCount = this.props.length;
    this.genSiteCount = this.sites.length;
    this.genPileCount = this.piles.length;
    this.rebuildBaseNav();
  }

  // ---- 生成 ----

  private genRivers(rng: Rng): void {
    // 川は北から南へ二本。一本はプレイヤーの集落の近く、もう一本は反対側の遠く。
    const side = rng.chance(0.5) ? -1 : 1;
    const bases = [this.vx + side * rng.range(430, 620), this.vx - side * rng.range(1500, 2100)];
    bases.forEach((baseX, i) => {
      const amp = rng.range(90, 180);
      const ph = rng.range(0, 10);
      const pts: { x: number; y: number }[] = [];
      const rs = this.seed + 7 + i * 101;
      for (let y = -40; y <= WORLD_H + 40; y += 24) {
        const x = baseX + Math.sin(y / 260 + ph) * amp + (fbm(y / 300, 3.3, rs, 3) - 0.5) * 260;
        pts.push({ x, y });
      }
      this.rivers.push({ pts, seed: this.seed + 3 + i * 57 });
    });
  }

  /** 一番近い川までの距離と、その川の幅。 */
  riverAt(x: number, y: number): { d: number; w: number } {
    let best = 1e9, w = 15;
    for (const r of this.rivers) {
      const pts = r.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (Math.abs(a.y - y) > 200 && Math.abs(b.y - y) > 200) continue;
        if (Math.abs(a.x - x) > 600 && Math.abs(b.x - x) > 600) continue;
        const d = segDist(x, y, a.x, a.y, b.x, b.y);
        if (d < best) { best = d; w = 15 + valueNoise(y / 180, 0.5, r.seed) * 9; }
      }
    }
    return { d: best, w };
  }

  riverDist(x: number, y: number): number {
    return this.riverAt(x, y).d;
  }

  /** 集落を置ける場所か（川から離れ、世界の端から離れている）。 */
  settlementRoom(x: number, y: number): boolean {
    const m = RING_R + 80;
    if (x < m || y < m || x > WORLD_W - m || y > WORLD_H - m) return false;
    return this.riverDist(x, y) > RING_R + 60;
  }

  private genStarts(rng: Rng): void {
    // ほかに二つ（騎士のいる柵の村・騎士のいない野営地）。設計書 §14。
    for (let n = 0; n < 2; n++) {
      for (let tries = 0; tries < 600; tries++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(1100, 1800);
        const x = this.vx + Math.cos(a) * d, y = this.vy + Math.sin(a) * d * 0.6;
        if (!this.settlementRoom(x, y)) continue;
        if (dist(x, y, this.vx, this.vy) < 1100) continue;
        if (this.starts.some((s) => dist(s.x, s.y, x, y) < 1050)) continue;
        this.starts.push({ x, y });
        break;
      }
    }
  }

  private genSites(rng: Rng): void {
    const want: SiteKind[] = [];
    for (let i = 0; i < GRAVE_COUNT; i++) want.push('graveyard');
    for (let i = 0; i < RUIN_COUNT; i++) want.push('ruin');
    rng.shuffle(want);
    const graveNames = rng.shuffle([...GRAVE_NAMES]);
    const ruinNames = rng.shuffle([...RUIN_NAMES]);
    // 最初の三つはプレイヤーの集落の近くに置く（第2段階と同じ遠さ）。廃村を一つは含める。
    const ri = want.indexOf('ruin');
    if (ri > 2) [want[0], want[ri]] = [want[ri], want[0]];
    want.forEach((kind, n) => {
      const r = kind === 'graveyard' ? 80 : 130;
      for (let tries = 0; tries < 800; tries++) {
        let x: number, y: number;
        if (n < 3) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(560, 1000);
          x = this.vx + Math.cos(a) * d;
          y = this.vy + Math.sin(a) * d * 0.75;
        } else {
          x = rng.range(r + 80, WORLD_W - r - 80);
          y = rng.range(r + 80, WORLD_H - r - 80);
        }
        if (x < r + 60 || y < r + 60 || x > WORLD_W - r - 60 || y > WORLD_H - r - 60) continue;
        if (this.starts.some((s) => dist(x, y, s.x, s.y) < 540)) continue;
        if (this.riverDist(x, y) < r + 50) continue;
        if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + r + 300)) continue;
        const name = kind === 'graveyard' ? graveNames.pop()! : ruinNames.pop()!;
        this.sites.push(this.makeSite(this.sites.length, kind, name, x, y, r));
        break;
      }
    });
  }

  private makeSite(id: number, kind: SiteKind, name: string, x: number, y: number, r: number): Site {
    // 穢れた祭壇は、一番近い集落から見て奥の側。
    let nx = this.vx, ny = this.vy, nd = 1e9;
    for (const s of this.starts) {
      const d = dist(x, y, s.x, s.y);
      if (d > 1 && d < nd) { nd = d; nx = s.x; ny = s.y; }
    }
    const ang = Math.atan2(y - ny, x - nx);
    return { id, kind, name, x, y, r, purified: false, altarX: x + Math.cos(ang) * r * 0.55, altarY: y + Math.sin(ang) * r * 0.55 };
  }

  /** 廃村ごとに、鉄の埋もれた瓦礫を置く（PILES_PER_RUIN 個）。 */
  private genPiles(rng: Rng): void {
    for (const s of this.sites) {
      if (s.kind !== 'ruin') continue;
      this.placePiles(rng, s, PILES_PER_RUIN);
    }
  }

  placePiles(rng: Rng, s: Site, count: number): number {
    let placed = 0;
    for (let t = 0; t < 400 && placed < count; t++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(12, s.r * 0.85);
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      // 祭壇の主が起きる距離より外（集落に近い側）に置く。
      if (dist(x, y, s.altarX, s.altarY) < 100) continue;
      const rv = this.riverAt(x, y);
      if (rv.d < rv.w + 10) continue;
      if (this.props.some((p) => !p.hidden && Math.abs(p.x - x) < 30 && Math.abs(p.y - y) < 30 && dist(p.x, p.y, x, y) < (p.kind === 'ruin' ? 26 : p.r + 8))) continue;
      if (this.piles.some((p) => dist(p.x, p.y, x, y) < 26)) continue;
      this.piles.push({ siteId: s.id, x, y });
      placed++;
    }
    return placed;
  }

  /** 道（折れ線）。集落の門から近くの場所へ、また集落どうしを結ぶ。 */
  private genRoads(rng: Rng): { x: number; y: number }[][] {
    const roads: { x: number; y: number }[][] = [];
    const nearestGate = (sx: number, sy: number, tx: number, ty: number) =>
      makeGates(sx, sy).reduce((a, g) => (dist(g.x, g.y, tx, ty) < dist(a.x, a.y, tx, ty) ? g : a));
    const road = (gate: Gate, cx: number, cy: number, tx: number, ty: number, key: number) => {
      const pts: { x: number; y: number }[] = [];
      const sx = gate.x + Math.cos(gate.angle) * 30, sy = gate.y + Math.sin(gate.angle) * 30;
      pts.push({ x: gate.x - Math.cos(gate.angle) * 40, y: gate.y - Math.sin(gate.angle) * 40 });
      const n = Math.ceil(dist(sx, sy, tx, ty) / 60);
      const nx = -(ty - sy), ny = tx - sx;
      const nl = Math.hypot(nx, ny) || 1;
      const wob = rng.range(40, 110) * (rng.chance(0.5) ? 1 : -1);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const bend = Math.sin(t * Math.PI) * wob + (valueNoise(t * 4, key, this.seed + 11) - 0.5) * 50 * Math.sin(t * Math.PI);
        pts.push({ x: sx + (tx - sx) * t + (nx / nl) * bend, y: sy + (ty - sy) * t + (ny / nl) * bend });
      }
      void cx; void cy;
      roads.push(pts);
    };
    this.starts.forEach((st, si) => {
      for (const s of this.sites) {
        if (dist(st.x, st.y, s.x, s.y) > 1300) continue;
        road(nearestGate(st.x, st.y, s.x, s.y), st.x, st.y, s.x, s.y, s.id + si * 31);
      }
    });
    // 集落どうし（門から門へ）。
    for (let i = 0; i < this.starts.length; i++)
      for (let j = i + 1; j < this.starts.length; j++) {
        const a = this.starts[i], b = this.starts[j];
        const ga = nearestGate(a.x, a.y, b.x, b.y), gb = nearestGate(b.x, b.y, a.x, a.y);
        road(ga, a.x, a.y, gb.x + Math.cos(gb.angle) * 30, gb.y + Math.sin(gb.angle) * 30, 500 + i * 7 + j);
      }
    return roads;
  }

  private paintGround(roads: { x: number; y: number }[][]): void {
    const bridges: { x: number; y: number }[] = [];
    for (let gy = 0; gy < GRID_H; gy++) {
      for (let gx = 0; gx < GRID_W; gx++) {
        const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
        let g = G_GRASS;
        const forest = fbm(x / 420, y / 420, this.seed + 21, 4);
        if (forest > 0.56) g = G_FOREST;
        for (const s of this.starts) if (Math.abs(x - s.x) < RING_R + 8 && dist(x, y, s.x, s.y) < RING_R + 6) g = G_VILLAGE;
        for (const s of this.sites) {
          if (Math.abs(x - s.x) > s.r * 1.2 || Math.abs(y - s.y) > s.r * 1.2) continue;
          const ds = dist(x, y, s.x, s.y);
          const edge = s.r * (0.85 + valueNoise(x / 40, y / 40, this.seed + s.id) * 0.3);
          if (ds < edge) g = s.kind === 'graveyard' ? G_GRAVE : G_ASH;
        }
        this.ground[gx + gy * GRID_W] = g;
      }
    }
    // 道。
    for (const road of roads) {
      for (let i = 0; i < road.length - 1; i++) {
        const a = road[i], b = road[i + 1];
        const minx = Math.floor((Math.min(a.x, b.x) - 16) / CELL), maxx = Math.ceil((Math.max(a.x, b.x) + 16) / CELL);
        const miny = Math.floor((Math.min(a.y, b.y) - 16) / CELL), maxy = Math.ceil((Math.max(a.y, b.y) + 16) / CELL);
        for (let gy = Math.max(0, miny); gy <= Math.min(GRID_H - 1, maxy); gy++)
          for (let gx = Math.max(0, minx); gx <= Math.min(GRID_W - 1, maxx); gx++) {
            const x = gx * CELL + 4, y = gy * CELL + 4;
            if (segDist(x, y, a.x, a.y, b.x, b.y) < 9) {
              const k = gx + gy * GRID_W;
              if (this.ground[k] === G_GRASS || this.ground[k] === G_FOREST) this.ground[k] = G_ROAD;
            }
          }
        // 川と交わる所は橋。
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const rv = this.riverAt(mx, my);
        if (rv.d < rv.w + 4 && !bridges.some((p) => dist(p.x, p.y, mx, my) < 60)) bridges.push({ x: mx, y: my });
      }
    }
    // 浅瀬をいくつか（道のない所でも渡れる）。
    const fords: { x: number; y: number }[] = [];
    for (const r of this.rivers) {
      const pts = r.pts;
      const stepN = Math.floor(pts.length / 7);
      for (let i = 3; i < pts.length - 3; i += stepN) {
        const p = pts[i];
        if (p.y > 60 && p.y < WORLD_H - 60 && !bridges.some((b) => dist(b.x, b.y, p.x, p.y) < 200)) fords.push(p);
      }
    }
    // 川。
    for (let gy = 0; gy < GRID_H; gy++)
      for (let gx = 0; gx < GRID_W; gx++) {
        const x = gx * CELL + 4, y = gy * CELL + 4;
        const rv = this.riverAt(x, y);
        if (rv.d < rv.w) {
          const k = gx + gy * GRID_W;
          if (bridges.some((b) => Math.abs(b.y - y) < 10 && Math.abs(b.x - x) < rv.w + 14)) this.ground[k] = G_BRIDGE;
          else if (fords.some((f) => Math.abs(f.y - y) < 18 && Math.abs(f.x - x) < rv.w + 8)) this.ground[k] = G_FORD;
          else this.ground[k] = G_WATER;
        }
      }
  }

  private genProps(rng: Rng, roads: { x: number; y: number }[][]): void {
    // 道の近さは、粗い升目に道の点を入れて引く。
    const RB = 128, rbW = Math.ceil(WORLD_W / RB), rbH = Math.ceil(WORLD_H / RB);
    const roadBins: number[][][] = Array.from({ length: rbW * rbH }, () => []);
    roads.forEach((road, ri) => road.forEach((p, i) => {
      if (i >= road.length - 1) return;
      const bx = clamp(Math.floor(p.x / RB), 0, rbW - 1), by = clamp(Math.floor(p.y / RB), 0, rbH - 1);
      roadBins[bx + by * rbW].push([ri, i]);
    }));
    const onRoad = (x: number, y: number, m: number) => {
      const bx = Math.floor(x / RB), by = Math.floor(y / RB);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const cx = bx + dx, cy = by + dy;
          if (cx < 0 || cy < 0 || cx >= rbW || cy >= rbH) continue;
          for (const [ri, i] of roadBins[cx + cy * rbW]) {
            const a = roads[ri][i], b = roads[ri][i + 1];
            if (segDist(x, y, a.x, a.y, b.x, b.y) < m) return true;
          }
        }
      return false;
    };
    const nearStart = (x: number, y: number, m: number) => this.starts.some((s) => dist(x, y, s.x, s.y) < RING_R + m);
    const okBase = (x: number, y: number, clear: number) => {
      if (x < 10 || y < 10 || x > WORLD_W - 10 || y > WORLD_H - 10) return false;
      const g = this.groundAt(x, y);
      if (g === G_WATER || g === G_FORD || g === G_BRIDGE) return false;
      const rv = this.riverAt(x, y);
      if (rv.d < rv.w + 6) return false;
      if (nearStart(x, y, clear)) return false;
      return true;
    };
    // 物の重なりは、粗い升目で引く。
    const PB = 32, pbW = Math.ceil(WORLD_W / PB), pbH = Math.ceil(WORLD_H / PB);
    const propBins: number[][] = Array.from({ length: pbW * pbH }, () => []);
    const addProp = (p: Prop) => {
      const bx = clamp(Math.floor(p.x / PB), 0, pbW - 1), by = clamp(Math.floor(p.y / PB), 0, pbH - 1);
      propBins[bx + by * pbW].push(this.props.length);
      this.props.push(p);
    };
    const crowded = (x: number, y: number, m: number) => {
      const bx = Math.floor(x / PB), by = Math.floor(y / PB);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const cx = bx + dx, cy = by + dy;
          if (cx < 0 || cy < 0 || cx >= pbW || cy >= pbH) continue;
          for (const i of propBins[cx + cy * pbW]) {
            const p = this.props[i];
            if (Math.abs(p.x - x) < m && Math.abs(p.y - y) < m) return true;
          }
        }
      return false;
    };
    // 墓所と廃村の中身。
    for (const s of this.sites) {
      if (s.kind === 'graveyard') {
        const rows = 5, cols = 6;
        const ang = rng.range(-0.3, 0.3);
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            if (rng.chance(0.18)) continue;
            const lx = (c - (cols - 1) / 2) * 22 + rng.range(-3, 3), ly = (r - (rows - 1) / 2) * 22 + rng.range(-3, 3);
            const x = s.x + lx * Math.cos(ang) - ly * Math.sin(ang), y = s.y + lx * Math.sin(ang) + ly * Math.cos(ang);
            if (dist(x, y, s.altarX, s.altarY) < 22) continue;
            addProp({ kind: 'gravestone', variant: rng.int(0, 3), x, y, r: 3, amount: 0 });
          }
        for (let i = 0; i < 4; i++) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(s.r * 0.7, s.r * 1.1);
          addProp({ kind: 'tree', variant: rng.int(5, 6), x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, r: 4, amount: 3 });
        }
      } else {
        const n = rng.int(5, 7);
        for (let i = 0; i < n; i++) {
          for (let t = 0; t < 30; t++) {
            const a = rng.range(0, Math.PI * 2), d = rng.range(10, s.r * 0.8);
            const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
            if (dist(x, y, s.altarX, s.altarY) < 44) continue;
            if (this.props.some((p) => p.kind === 'ruin' && dist(p.x, p.y, x, y) < 58)) continue;
            addProp({ kind: 'ruin', variant: rng.int(0, 2), x, y, r: 18, amount: 0 });
            break;
          }
        }
        for (let i = 0; i < 6; i++) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(s.r * 0.4, s.r * 1.2);
          addProp({ kind: 'tree', variant: rng.int(5, 6), x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, r: 4, amount: 3 });
        }
      }
    }
    const nearSite = (x: number, y: number, m: number) => this.sites.some((s) => Math.abs(x - s.x) < s.r + m && dist(x, y, s.x, s.y) < s.r + m);
    // 木（森の濃さは第2段階と同じ）。
    const area = (WORLD_W * WORLD_H) / (3072 * 1536);
    for (let i = 0; i < 9000 * area; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      const g = this.groundAt(x, y);
      const dens = g === G_FOREST ? 0.85 : g === G_ROAD ? 0 : 0.07;
      if (!rng.chance(dens)) continue;
      if (!okBase(x, y, 70)) continue;
      if (nearSite(x, y, 10)) continue;
      if (crowded(x, y, 14)) continue;
      if (onRoad(x, y, 16)) continue;
      const conifer = fbm(x / 300, y / 300, this.seed + 41, 2) > 0.52;
      const variant = rng.chance(0.06) ? rng.int(5, 6) : conifer ? rng.int(3, 4) : rng.int(0, 2);
      addProp({ kind: 'tree', variant, x, y, r: 4, amount: 3 });
    }
    // 岩。
    for (let i = 0; i < 260 * area; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      if (!okBase(x, y, 60) || nearSite(x, y, 0) || onRoad(x, y, 16)) continue;
      if (crowded(x, y, 16)) continue;
      addProp({ kind: 'rock', variant: rng.int(0, 2), x, y, r: 6, amount: 4 });
    }
    // 集落の近くには必ず採れる木と岩を置く。
    for (const st of this.starts) {
      for (let i = 0; i < 26; i++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(RING_R + 50, RING_R + 190);
        const x = st.x + Math.cos(a) * d, y = st.y + Math.sin(a) * d;
        if (!okBase(x, y, 40) || onRoad(x, y, 16)) continue;
        if (crowded(x, y, 14)) continue;
        const rock = i % 4 === 0;
        addProp(rock ? { kind: 'rock', variant: rng.int(0, 2), x, y, r: 6, amount: 4 } : { kind: 'tree', variant: rng.int(0, 4), x, y, r: 4, amount: 3 });
      }
    }
    // 茂み（通れる飾り）。
    for (let i = 0; i < 500 * area; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      if (!okBase(x, y, 20) || nearSite(x, y, 0) || onRoad(x, y, 12)) continue;
      addProp({ kind: 'bush', variant: rng.int(0, 1), x, y, r: 0, amount: 0 });
    }
  }

  // ---- 後から変わる地形（集落の誕生と陥落） ----

  /** 集落を開いた所：地面を村の土にし、輪の中の木や岩を片付ける。 */
  openSettlement(x: number, y: number): void {
    this.paintDisc(x, y, RING_R + 6, G_VILLAGE);
    this.clearAround(x, y, RING_R + 12);
  }

  /** 落ちた集落の跡：地面を灰にする。 */
  burnSettlement(x: number, y: number): void {
    this.paintDisc(x, y, RING_R * 0.6, G_ASH, true);
  }

  private paintDisc(x: number, y: number, r: number, g: number, ragged = false): void {
    const x0 = Math.max(0, Math.floor((x - r - 20) / CELL)), x1 = Math.min(GRID_W - 1, Math.ceil((x + r + 20) / CELL));
    const y0 = Math.max(0, Math.floor((y - r - 20) / CELL)), y1 = Math.min(GRID_H - 1, Math.ceil((y + r + 20) / CELL));
    for (let gy = y0; gy <= y1; gy++)
      for (let gx = x0; gx <= x1; gx++) {
        const cx = gx * CELL + CELL / 2, cy = gy * CELL + CELL / 2;
        const edge = ragged ? r * (0.85 + valueNoise(cx / 40, cy / 40, this.seed + 77) * 0.3) : r;
        if (dist(cx, cy, x, y) >= edge) continue;
        const k = gx + gy * GRID_W;
        const cur = this.ground[k];
        if (cur === G_WATER || cur === G_FORD || cur === G_BRIDGE) continue;
        this.ground[k] = g;
      }
    this.groundDirty.push({ x0: x - r - 24, y0: y - r - 24, x1: x + r + 24, y1: y + r + 24 });
  }

  /** 円の中の物を片付ける（描かず、通れる）。 */
  clearAround(x: number, y: number, r: number): void {
    for (const p of this.props) {
      if (p.hidden || Math.abs(p.x - x) > r || Math.abs(p.y - y) > r) continue;
      if (dist(p.x, p.y, x, y) > r) continue;
      p.hidden = true;
    }
    this.rebuildBaseNav();
  }

  /** 場所（落ちた集落の跡の廃村）を足す。 */
  addSite(kind: SiteKind, name: string, x: number, y: number, r: number, rng: Rng): Site {
    const s = this.makeSite(this.sites.length, kind, name, x, y, r);
    // 祭壇は乱れのない向きに。
    const a = rng.range(0, Math.PI * 2);
    s.altarX = x + Math.cos(a) * r * 0.5;
    s.altarY = y + Math.sin(a) * r * 0.5;
    this.sites.push(s);
    return s;
  }

  // ---- 問い合わせ ----

  groundAt(x: number, y: number): number {
    const gx = clamp(Math.floor(x / CELL), 0, GRID_W - 1), gy = clamp(Math.floor(y / CELL), 0, GRID_H - 1);
    return this.ground[gx + gy * GRID_W];
  }

  cellOf(x: number, y: number): number {
    const gx = clamp(Math.floor(x / CELL), 0, GRID_W - 1), gy = clamp(Math.floor(y / CELL), 0, GRID_H - 1);
    return gx + gy * GRID_W;
  }

  /** 物の状態（伐採など）が変わったら呼ぶ。 */
  rebuildBaseNav(): void {
    for (let k = 0; k < this.ground.length; k++) this.baseNav[k] = this.ground[k] === G_WATER ? N_BLOCK : N_FREE;
    // 世界の端。
    for (let gx = 0; gx < GRID_W; gx++) {
      this.baseNav[gx] = N_BLOCK;
      this.baseNav[gx + (GRID_H - 1) * GRID_W] = N_BLOCK;
    }
    for (let gy = 0; gy < GRID_H; gy++) {
      this.baseNav[gy * GRID_W] = N_BLOCK;
      this.baseNav[GRID_W - 1 + gy * GRID_W] = N_BLOCK;
    }
    this.propCell.fill(-1);
    this.props.forEach((p, i) => {
      if (p.r <= 0 || p.hidden) return;
      if ((p.kind === 'tree' || p.kind === 'rock') && p.amount <= 0) return;
      const rr = p.r;
      for (let y = p.y - rr; y <= p.y + rr; y += CELL / 2)
        for (let x = p.x - rr; x <= p.x + rr; x += CELL / 2) {
          if (dist(x, y, p.x, p.y) > rr) continue;
          const k = this.cellOf(x, y);
          this.baseNav[k] = N_BLOCK;
          this.propCell[k] = i;
        }
    });
  }

  /** 物を取り除いた後に、その周りの通行状態だけを直す。 */
  clearProp(i: number): void {
    const p = this.props[i];
    const rr = p.r;
    for (let y = p.y - rr - CELL; y <= p.y + rr + CELL; y += CELL / 2)
      for (let x = p.x - rr - CELL; x <= p.x + rr + CELL; x += CELL / 2) {
        const k = this.cellOf(x, y);
        if (this.propCell[k] === i) {
          this.propCell[k] = -1;
          this.baseNav[k] = this.ground[k] === G_WATER ? N_BLOCK : N_FREE;
          if (this.navOwner[k] < 0) this.nav[k] = this.baseNav[k];
        }
      }
    this.navVersion++;
  }
}
