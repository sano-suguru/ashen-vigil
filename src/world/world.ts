// 世界の手続き生成と、歩行判定の格子。
// 地形（地面の種類・川・森・墓所・廃村・道）は種から毎回同じに生成される。
// 変化する物（伐られた木など）は Prop の amount として保存する。
import { Rng, fbm, valueNoise } from '../core/rng';
import { dist, segDist, clamp } from '../core/math';
import { WORLD_W, WORLD_H, CELL, GRID_W, GRID_H, RING_R, RING_SEGMENTS } from '../game/constants';
import type { Prop, Site, Pile } from '../game/types';

export const G_GRASS = 0, G_ROAD = 1, G_FOREST = 2, G_WATER = 3, G_GRAVE = 4, G_ASH = 5, G_VILLAGE = 6, G_FORD = 7, G_BRIDGE = 8;

/** 格子の通行状態。 */
export const N_FREE = 0, N_BLOCK = 1, N_BUILDING = 2, N_WALL = 3, N_GATE = 4;

const GRAVE_NAMES = ['灰の丘の墓所', '鴉の墓所', '古い修道院の墓地', '名もなき塚', '北の納骨堂', '沈む墓所'];
/** 廃村一つの瓦礫の数と、瓦礫一つの鉄。廃村一つで鉄 30。 */
export const PILES_PER_RUIN = 10;
export const IRON_PER_PILE = 3;

const RUIN_NAMES = ['焼けたエルム村', 'ハルデ村跡', '粉挽きの村跡', 'ブランの集落跡', '霧の宿場跡', 'オスト村跡'];

export interface Gate {
  ring: number;
  angle: number;
  x: number;
  y: number;
}

export class World {
  readonly seed: number;
  readonly ground: Uint8Array;
  readonly props: Prop[] = [];
  readonly sites: Site[] = [];
  /** 廃村の瓦礫（第2段階）。既存の世界を変えないよう、別の乱数で最後に置く。 */
  readonly piles: Pile[] = [];
  readonly vx: number;
  readonly vy: number;
  readonly gates: Gate[] = [];
  /** 川の中心線。 */
  readonly river: { x: number; y: number }[] = [];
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

  constructor(seed: number) {
    this.seed = seed;
    const rng = new Rng(seed);
    this.ground = new Uint8Array(GRID_W * GRID_H);
    this.baseNav = new Uint8Array(GRID_W * GRID_H);
    this.nav = new Uint8Array(GRID_W * GRID_H);
    this.navOwner = new Int32Array(GRID_W * GRID_H).fill(-1);
    this.propCell = new Int32Array(GRID_W * GRID_H).fill(-1);

    // 村は中央付近。
    this.vx = WORLD_W * 0.5 + rng.range(-260, 260);
    this.vy = WORLD_H * 0.5 + rng.range(-120, 120);

    // 門は東西に一つずつ。
    for (const target of [0, Math.PI]) {
      let best = 0, bd = 1e9;
      for (let i = 0; i < RING_SEGMENTS; i++) {
        const a = ((i + 0.5) / RING_SEGMENTS) * Math.PI * 2;
        const d = Math.abs(Math.atan2(Math.sin(a - target), Math.cos(a - target)));
        if (d < bd) { bd = d; best = i; }
      }
      const a = ((best + 0.5) / RING_SEGMENTS) * Math.PI * 2;
      this.gates.push({ ring: best, angle: a, x: this.vx + Math.cos(a) * RING_R, y: this.vy + Math.sin(a) * RING_R });
    }

    this.genRiver(rng);
    this.genSites(rng);
    const roads = this.genRoads(rng);
    this.paintGround(roads);
    this.genProps(rng, roads);
    this.genPiles(new Rng(seed ^ 0x77e15a));
    this.rebuildBaseNav();
  }

  // ---- 生成 ----

  private genRiver(rng: Rng): void {
    // 川は北から南へ、村から離れた側を蛇行する。
    const side = rng.chance(0.5) ? -1 : 1;
    const baseX = this.vx + side * rng.range(430, 620);
    const amp = rng.range(90, 160);
    const ph = rng.range(0, 10);
    for (let y = -40; y <= WORLD_H + 40; y += 24) {
      const x = baseX + Math.sin(y / 260 + ph) * amp + (fbm(y / 300, 3.3, this.seed + 7, 3) - 0.5) * 220;
      this.river.push({ x, y });
    }
  }

  riverDist(x: number, y: number): number {
    let best = 1e9;
    for (let i = 0; i < this.river.length - 1; i++) {
      const a = this.river[i], b = this.river[i + 1];
      if (Math.abs(a.y - y) > 200 && Math.abs(b.y - y) > 200) continue;
      best = Math.min(best, segDist(x, y, a.x, a.y, b.x, b.y));
    }
    return best;
  }

  riverWidth(y: number): number {
    return 15 + valueNoise(y / 180, 0.5, this.seed + 3) * 9;
  }

  private genSites(rng: Rng): void {
    const want: Site['kind'][] = ['graveyard', 'graveyard', 'graveyard', 'ruin', 'ruin', 'ruin'];
    rng.shuffle(want);
    const graveNames = rng.shuffle([...GRAVE_NAMES]);
    const ruinNames = rng.shuffle([...RUIN_NAMES]);
    let id = 0;
    for (const kind of want) {
      const r = kind === 'graveyard' ? 80 : 130;
      for (let tries = 0; tries < 400; tries++) {
        const x = rng.range(r + 60, WORLD_W - r - 60);
        const y = rng.range(r + 60, WORLD_H - r - 60);
        const dv = dist(x, y, this.vx, this.vy);
        if (dv < 520 || dv > 1450) continue;
        if (this.riverDist(x, y) < r + 50) continue;
        if (this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + r + 260)) continue;
        const name = kind === 'graveyard' ? graveNames.pop()! : ruinNames.pop()!;
        // 穢れた祭壇は村から見て奥の側。
        const ang = Math.atan2(y - this.vy, x - this.vx);
        this.sites.push({ id: id++, kind, name, x, y, r, purified: false, altarX: x + Math.cos(ang) * r * 0.55, altarY: y + Math.sin(ang) * r * 0.55 });
        break;
      }
    }
  }

  /** 廃村ごとに、鉄の埋もれた瓦礫を置く（PILES_PER_RUIN 個）。 */
  private genPiles(rng: Rng): void {
    for (const s of this.sites) {
      if (s.kind !== 'ruin') continue;
      let placed = 0;
      for (let t = 0; t < 400 && placed < PILES_PER_RUIN; t++) {
        const a = rng.range(0, Math.PI * 2), d = rng.range(12, s.r * 0.85);
        const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
        // 祭壇の主が起きる距離より外（村に近い側）に置く。
        if (dist(x, y, s.altarX, s.altarY) < 100) continue;
        if (this.riverDist(x, y) < this.riverWidth(y) + 10) continue;
        if (this.props.some((p) => dist(p.x, p.y, x, y) < (p.kind === 'ruin' ? 26 : p.r + 8))) continue;
        if (this.piles.some((p) => dist(p.x, p.y, x, y) < 26)) continue;
        this.piles.push({ siteId: s.id, x, y });
        placed++;
      }
    }
  }

  /** 道（折れ線）。村の門から各地点へ。 */
  private genRoads(rng: Rng): { x: number; y: number }[][] {
    const roads: { x: number; y: number }[][] = [];
    for (const s of this.sites) {
      const gate = this.gates.reduce((a, g) => (dist(g.x, g.y, s.x, s.y) < dist(a.x, a.y, s.x, s.y) ? g : a));
      const pts: { x: number; y: number }[] = [];
      const sx = gate.x + Math.cos(gate.angle) * 30, sy = gate.y + Math.sin(gate.angle) * 30;
      pts.push({ x: gate.x - Math.cos(gate.angle) * 40, y: gate.y - Math.sin(gate.angle) * 40 });
      const n = Math.ceil(dist(sx, sy, s.x, s.y) / 60);
      const nx = -(s.y - sy), ny = s.x - sx;
      const nl = Math.hypot(nx, ny) || 1;
      const wob = rng.range(40, 110) * (rng.chance(0.5) ? 1 : -1);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const bend = Math.sin(t * Math.PI) * wob + (valueNoise(t * 4, s.id, this.seed + 11) - 0.5) * 50 * Math.sin(t * Math.PI);
        pts.push({ x: sx + (s.x - sx) * t + (nx / nl) * bend, y: sy + (s.y - sy) * t + (ny / nl) * bend });
      }
      roads.push(pts);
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
        const dv = dist(x, y, this.vx, this.vy);
        if (dv < RING_R + 6) g = G_VILLAGE;
        for (const s of this.sites) {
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
        if (this.riverDist(mx, my) < this.riverWidth(my) + 4 && !bridges.some((p) => dist(p.x, p.y, mx, my) < 60)) bridges.push({ x: mx, y: my });
      }
    }
    // 浅瀬をいくつか（道のない所でも渡れる）。
    const fords: { x: number; y: number }[] = [];
    for (let i = 3; i < this.river.length - 3; i += Math.floor(this.river.length / 4)) {
      const p = this.river[i];
      if (p.y > 60 && p.y < WORLD_H - 60 && !bridges.some((b) => dist(b.x, b.y, p.x, p.y) < 200)) fords.push(p);
    }
    // 川。
    for (let gy = 0; gy < GRID_H; gy++)
      for (let gx = 0; gx < GRID_W; gx++) {
        const x = gx * CELL + 4, y = gy * CELL + 4;
        const rd = this.riverDist(x, y);
        const w = this.riverWidth(y);
        if (rd < w) {
          const k = gx + gy * GRID_W;
          if (bridges.some((b) => Math.abs(b.y - y) < 10 && Math.abs(b.x - x) < w + 14)) this.ground[k] = G_BRIDGE;
          else if (fords.some((f) => Math.abs(f.y - y) < 18 && Math.abs(f.x - x) < w + 8)) this.ground[k] = G_FORD;
          else this.ground[k] = G_WATER;
        }
      }
  }

  private genProps(rng: Rng, roads: { x: number; y: number }[][]): void {
    const onRoad = (x: number, y: number, m: number) =>
      roads.some((road) => road.some((p, i) => i < road.length - 1 && segDist(x, y, p.x, p.y, road[i + 1].x, road[i + 1].y) < m));
    const okBase = (x: number, y: number, clear: number) => {
      if (x < 10 || y < 10 || x > WORLD_W - 10 || y > WORLD_H - 10) return false;
      const g = this.groundAt(x, y);
      if (g === G_WATER || g === G_FORD || g === G_BRIDGE) return false;
      if (this.riverDist(x, y) < this.riverWidth(y) + 6) return false;
      if (dist(x, y, this.vx, this.vy) < RING_R + clear) return false;
      return true;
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
            this.props.push({ kind: 'gravestone', variant: rng.int(0, 3), x, y, r: 3, amount: 0 });
          }
        for (let i = 0; i < 4; i++) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(s.r * 0.7, s.r * 1.1);
          this.props.push({ kind: 'tree', variant: rng.int(5, 6), x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, r: 4, amount: 3 });
        }
      } else {
        const n = rng.int(5, 7);
        for (let i = 0; i < n; i++) {
          for (let t = 0; t < 30; t++) {
            const a = rng.range(0, Math.PI * 2), d = rng.range(10, s.r * 0.8);
            const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
            if (dist(x, y, s.altarX, s.altarY) < 44) continue;
            if (this.props.some((p) => p.kind === 'ruin' && dist(p.x, p.y, x, y) < 58)) continue;
            this.props.push({ kind: 'ruin', variant: rng.int(0, 2), x, y, r: 18, amount: 0 });
            break;
          }
        }
        for (let i = 0; i < 6; i++) {
          const a = rng.range(0, Math.PI * 2), d = rng.range(s.r * 0.4, s.r * 1.2);
          this.props.push({ kind: 'tree', variant: rng.int(5, 6), x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, r: 4, amount: 3 });
        }
      }
    }
    const nearSite = (x: number, y: number, m: number) => this.sites.some((s) => dist(x, y, s.x, s.y) < s.r + m);
    // 木。
    const attempts = 9000;
    for (let i = 0; i < attempts; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      if (!okBase(x, y, 70)) continue;
      if (nearSite(x, y, 10)) continue;
      const g = this.groundAt(x, y);
      const dens = g === G_FOREST ? 0.85 : g === G_ROAD ? 0 : 0.07;
      if (!rng.chance(dens)) continue;
      if (onRoad(x, y, 16)) continue;
      if (this.props.some((p) => Math.abs(p.x - x) < 14 && Math.abs(p.y - y) < 14)) continue;
      const conifer = fbm(x / 300, y / 300, this.seed + 41, 2) > 0.52;
      const variant = rng.chance(0.06) ? rng.int(5, 6) : conifer ? rng.int(3, 4) : rng.int(0, 2);
      this.props.push({ kind: 'tree', variant, x, y, r: 4, amount: 3 });
    }
    // 岩。
    for (let i = 0; i < 260; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      if (!okBase(x, y, 60) || nearSite(x, y, 0) || onRoad(x, y, 16)) continue;
      if (this.props.some((p) => Math.abs(p.x - x) < 16 && Math.abs(p.y - y) < 16)) continue;
      this.props.push({ kind: 'rock', variant: rng.int(0, 2), x, y, r: 6, amount: 4 });
    }
    // 村の近くには必ず採れる木と岩を置く。
    for (let i = 0; i < 26; i++) {
      const a = rng.range(0, Math.PI * 2), d = rng.range(RING_R + 50, RING_R + 190);
      const x = this.vx + Math.cos(a) * d, y = this.vy + Math.sin(a) * d;
      if (!okBase(x, y, 40) || onRoad(x, y, 16)) continue;
      if (this.props.some((p) => Math.abs(p.x - x) < 14 && Math.abs(p.y - y) < 14)) continue;
      const rock = i % 4 === 0;
      this.props.push(rock ? { kind: 'rock', variant: rng.int(0, 2), x, y, r: 6, amount: 4 } : { kind: 'tree', variant: rng.int(0, 4), x, y, r: 4, amount: 3 });
    }
    // 茂み（通れる飾り）。
    for (let i = 0; i < 500; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      if (!okBase(x, y, 20) || nearSite(x, y, 0) || onRoad(x, y, 12)) continue;
      this.props.push({ kind: 'bush', variant: rng.int(0, 1), x, y, r: 0, amount: 0 });
    }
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
      if (p.r <= 0) return;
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
