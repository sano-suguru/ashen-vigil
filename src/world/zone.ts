// 区画（本拠地・土地・探索場所・地下）。地形と物と、歩けるマスを持つ。遊びの状態（敵・主人公・落とし物）は Game が持つ。
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_, PROP_SCALE, BUILDING_SCALE } from '../game/constants';
import { footprint, eachFootCell, WALK_THROUGH, roundOf } from '../game/footprint';
import { sizeOfBelonging } from './land/belongings';
import { sizeOfTestimony } from './land/testimony';
import { landSize } from './land/size';
import { CliffMap } from './cliffs';
import { Terrain } from './terrain';
import { WaterField, type River, type Lake } from './water';
import { SHOAL_WALK, type Bridge, type Scorch, G_WATER, G_BRIDGE } from './surface';
import type { LightSource } from '../game/light';

// Vitest でループの中の import した値が遅くならないよう、ローカル変数にコピーする（AGENTS.md）。
const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_, WORLD_W = WORLD_W_, WORLD_H = WORLD_H_;

export interface GroundChange { x0: number; y0: number; x1: number; y1: number; fadeMs?: number }

/** 区画に据わった物。kind は描画のモデルの名前（src/art/models.ts）。 */
export interface Prop {
  kind: string;
  variant: number;
  x: number;
  y: number;
  r: number;
  rot?: number;
  hidden?: boolean;
  /** 芽生える時（0〜1。regrow.ts の再生が、この時を過ぎたら見せる）。 */
  born?: number;
  /** 崖の物の、等高線の番号。 */
  level?: number;
  /** 崩れ具合（0〜1。描くだけ）。 */
  ruin?: number;
  /** 仕掛けで開く物の名前（Zone.open で退ける）。 */
  tag?: string;
  /** 主の大技で折れる物の、折れた後の型。折れるまでは身を隠せ、矢も止まる。 */
  breaks?: number;
  /** 折れて低くなった（もう塞がない）。 */
  low?: boolean;
  /** 名を削った石。遮蔽物にはなるが、二度は名を奪えない。 */
  erased?: boolean;
  /** 上を歩く平たい物（浮き床・水たまり）の、中心から縁までの幅。奥の縁の高さで先に描き、上に立つ者を隠さない。線をさえぎる柱にも数えない。 */
  flat?: number;
}

export interface Portal { id: string; x: number; y: number; r: number; to: string; at: string; label: string; need?: string; look: 'road' | 'stair' | 'gate' }
/** 敵の群れの置き場。wake の印が立つまで眠る（仕掛けで起きる）。 */
export interface Pack { x: number; y: number; r: number; foes: string[]; rank?: number; wake?: string; boss?: string; guard?: string; /** 群れの長の名（道中の名のある敵）。 */ name?: string }
/** 触れて動かす物・話す相手。 */
export type SpotLook = [string, number, number];
export interface Spot {
  id: string; kind: string; x: number; y: number; r: number; label: string; data?: string;
  when?: string; unless?: string; look?: SpotLook;
  /** 操作ができるようになる前・使った後・もう一方を選んだ場合にその場に残る物。 */
  before?: SpotLook; after?: SpotLook; other?: SpotLook;
}

/** 地下の壁の材：根の出た土と支えの杭・濡れた板・切り岩・切石積み・煉瓦・焼けた岩・積んだ骨。 */
export const WALL_EARTH = 1, WALL_PLANK = 2, WALL_HEWN = 3, WALL_ASHLAR = 4, WALL_BRICK = 5, WALL_SLAG = 6, WALL_BONE = 7;

/** 歩けるマスの状態。水は橋と浅瀬のほかは塞ぐ。 */
export const FREE = 0, SOLID = 1, WATERY = 2, SHUT = 3;
/** 本拠地に置いた物のマス：壁は誰も通さず、門は主人公だけを通す。どちらも矢は越える。 */
export const WALLED = 4, GATED = 5;

export interface ZoneOpts { id: string; seed: number; name: string; level: number; dark?: number; snow?: number; indoor?: boolean }

export class Zone {
  readonly id: string;
  readonly seed: number;
  readonly name: string;
  readonly level: number;
  /** 主人公に合わせて強くなる上限（0 なら level のまま）。 */
  cap = 0;
  /** 昼でもこの暗さより明るくならない（0〜1。地下は 1）。 */
  dark: number;
  /** 霧の濃さ（0 なら土地の種類のまま）。 */
  fog = 0;
  /** 積もった雪の深さの段（0〜4）。 */
  readonly snow: number;
  readonly indoor: boolean;
  /** 地下の壁の材（WALL_*。0 は屋外と同じ岩肌）。描くだけで、歩ける形は変えない。 */
  wall = 0;
  readonly terrain: Terrain;
  readonly ground = new Uint8Array(GRID_W_ * GRID_H_);
  readonly nav = new Uint8Array(GRID_W_ * GRID_H_);
  cliffs: CliffMap;
  readonly water = new WaterField();
  rivers: River[] = [];
  lakes: Lake[] = [];
  readonly props: Prop[] = [];
  readonly bridges: Bridge[] = [];
  /** 聖都の真ん中（耕された畑の畝が囲む向き）。 */
  holy = { x: WORLD_W / 2, y: WORLD_H / 2 };
  scorches: Scorch[] = [];
  readonly lights: LightSource[] = [];
  /** 壊せる壺と木箱。 */
  readonly pots: Prop[] = [];
  /** 主の大技で折れる物（breaks のある props）。 */
  readonly posts: Prop[] = [];
  /** 通りを塞がない小さな飾り（草むら・石・骨片）。 */
  readonly decor: Prop[] = [];
  readonly portals: Portal[] = [];
  readonly packs: Pack[] = [];
  readonly spots: Spot[] = [];
  /** 名前のある場所（着く所・主の間・仕掛けの真ん中など）。 */
  readonly marks = new Map<string, { x: number; y: number }>();
  /** 描き直す地面の範囲（描画が読んで空にする）。 */
  readonly groundDirty: GroundChange[] = [];
  /** 排水が済むまでの間だけ持つ、次に露出する床。移動と水深の判定は最後まで元の床を使う。 */
  drying?: { area: GroundChange; ground: Zone['ground']; edge: WaterField['edge'] };
  /** 塞いだマスが変わるたびに増える（道を引き直す合図）。 */
  navStamp = 0;

  constructor(o: ZoneOpts) {
    this.id = o.id; this.seed = o.seed; this.name = o.name; this.level = o.level;
    this.dark = o.dark ?? 0; this.snow = o.snow ?? 0; this.indoor = !!o.indoor;
    this.terrain = new Terrain(o.seed);
    this.cliffs = new CliffMap(this.terrain, [], this.props, WORLD_W);
  }


  cellOf(x: number, y: number): number {
    const gx = x <= 0 ? 0 : x >= WORLD_W ? GRID_W - 1 : Math.floor(x / CELL), gy = y <= 0 ? 0 : y >= WORLD_H ? GRID_H - 1 : Math.floor(y / CELL);
    return gx + gy * GRID_W;
  }

  free(x: number, y: number): boolean {
    if (x < CELL || y < CELL || x >= WORLD_W - CELL || y >= WORLD_H - CELL) return false;
    return this.nav[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W] === FREE;
  }

  /** 主人公と仲間の通れるマスか（自分の門は通れる）。 */
  pass(x: number, y: number): boolean {
    if (x < CELL || y < CELL || x >= WORLD_W - CELL || y >= WORLD_H - CELL) return false;
    const n = this.nav[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W];
    return n === FREE || n === GATED;
  }
  // 幅が一マスの隙間も、真ん中なら通れる（右と下の端は、境目の手前で見る）。
  passes(x: number, y: number, r: number): boolean {
    return this.pass(x, y) && this.pass(x - r, y) && this.pass(x + r - 0.02, y) && this.pass(x, y - r) && this.pass(x, y + r - 0.02);
  }

  /** 半径 r の体が立てるか（四方の端で見る）。 */
  fits(x: number, y: number, r: number): boolean {
    // 四方とも区画の内側なら、中心と左右で行を、中心と上下で列を共有できる。
    const l = x - r, u = y - r, e = x + r - 0.02, b = y + r - 0.02;
    // 点を置く時は右端・下端の遊びで順序が入れ替わるため、従来どおり五点を別々に見る。
    if (r < 0.02) return this.free(x, y) && this.free(l, y) && this.free(e, y) && this.free(x, u) && this.free(x, b);
    if (l < CELL || u < CELL || e >= WORLD_W - CELL || b >= WORLD_H - CELL) return false;
    const gx = Math.floor(x / CELL), row = Math.floor(y / CELL) * GRID_W, nav = this.nav;
    return nav[gx + row] === FREE && nav[Math.floor(l / CELL) + row] === FREE && nav[Math.floor(e / CELL) + row] === FREE
      && nav[gx + Math.floor(u / CELL) * GRID_W] === FREE && nav[gx + Math.floor(b / CELL) * GRID_W] === FREE;
  }

  /** 飛ぶ物・見通しを遮るか。水の上は通る。 */
  blocksShot(x: number, y: number): boolean {
    const n = this.nav[this.cellOf(x, y)];
    return n === SOLID || n === SHUT;
  }

  /** 死霊と鴉は壁を抜けても、仕掛けで閉ざした区画には入れない。
   * 急降下は一歩で一マスより遠くへ飛ぶ。斜めに門の端をかすめても、途中のマスを調べる。 */
  flies(ax:number, ay:number, bx:number, by:number):boolean {
    return this.crosses(ax, ay, bx, by, 1 << SHUT);
  }

  /** 犬や人狼が越せるのは建てた柵と門。地形の壁・水・封じた戸は角も通さない。 */
  vaults(ax: number, ay: number, bx: number, by: number, target?: ReadonlySet<number>): boolean {
    return this.crosses(ax, ay, bx, by, (1 << SHUT) | (1 << SOLID) | (1 << WATERY), target);
  }

  /** 手に持った刃が越えられる高さか。建てた壁も止める。跳び越す獣は上から襲う。 */
  swings(ax: number, ay: number, bx: number, by: number, above = false, target?: ReadonlySet<number>): boolean {
    const built = above ? 0 : (1 << WALLED) | (1 << GATED);
    return this.crosses(ax, ay, bx, by, (1 << SHUT) | (1 << SOLID) | built, target);
  }

  /** 徒歩で来る援軍の経路。斜めに置いた柵や門を一マスも飛ばさず、水際の手前にとどめる。 */
  walks(ax: number, ay: number, bx: number, by: number): boolean {
    return this.crosses(ax, ay, bx, by, ~(1 << FREE));
  }

  private crosses(ax: number, ay: number, bx: number, by: number, stops: number, target?: ReadonlySet<number>): boolean {
    if (bx<CELL || by<CELL || bx>=WORLD_W-CELL || by>=WORLD_H-CELL) return false;
    let i=Math.floor(ax/CELL), j=Math.floor(ay/CELL);
    const x=Math.floor(bx/CELL), y=Math.floor(by/CELL);
    if (stops & (1 << this.nav[x+y*GRID_W]) && !target?.has(x+y*GRID_W)) return false;
    if (i===x && j===y) return true;
    const sx=x>i?1:-1, sy=y>j?1:-1;
    const dx=Math.abs(bx-ax), dy=Math.abs(by-ay);
    let u=(sx>0?(i+1)*CELL-ax:ax-i*CELL)*dy, v=(sy>0?(j+1)*CELL-ay:ay-j*CELL)*dx;
    while (i!==x || j!==y) {
      if (j===y || i!==x && u<v) { i+=sx; u+=CELL*dy; }
      else { j+=sy; v+=CELL*dx; }
      if (stops & (1 << this.nav[i+j*GRID_W]) && !target?.has(i+j*GRID_W)) return false;
    }
    return true;
  }

  sees(ax: number, ay: number, bx: number, by: number): boolean {
    const dx = bx - ax, dy = by - ay, n = Math.ceil(Math.sqrt(dx * dx + dy * dy) / 6);
    for (let i = 1; i < n; i++) if (this.blocksShot(ax + (dx * i) / n, ay + (dy * i) / n)) return false;
    return true;
  }

  put(kind: string, variant: number, x: number, y: number, rot = 0, o: Partial<Prop> = {}): Prop {
    const p: Prop = { kind, variant, x, y, r: 0, rot, ...o };
    this.props.push(p);
    if (p.breaks !== undefined) this.posts.push(p);
    this.block(p, SOLID);
    return p;
  }

  /** 物の塞ぐ所が、cells のどれかに掛かるか。 */
  covers(p: Prop, cells: ReadonlySet<number>): boolean {
    if (p.low || WALK_THROUGH.has(p.kind) || p.kind === 'cliff' || roundOf(p) === 0) return false;
    const f = footprint(`${p.kind}:${p.variant}`) ?? footprint(`${p.kind}:0`), round = roundOf(p) ?? 0;
    let on = false;
    // マスの真ん中に一つも掛からない小さな物は、block と同じく小さな丸で見る。
    if (round || !f || !eachFootCell(f, p.x, p.y, p.rot ?? 0, (k) => { if (cells.has(k)) on = true; })) for (const k of cells) if (Math.hypot((k % GRID_W) * CELL + 4 - p.x, Math.floor(k / GRID_W) * CELL + 4 - p.y) <= (round || 4) + 4) { on = true; break; }
    return on;
  }

  /** 物の塞ぐマスを塗る（FREE で空ける）。 */
  block(p: Prop, to: number): void {
    if (p.low || WALK_THROUGH.has(p.kind) || p.kind === 'cliff') return;
    const round = roundOf(p);
    if (round === 0) return;
    this.navStamp++;
    if (round) { this.disc(p.x, p.y, round, to); return; }
    const f = footprint(`${p.kind}:${p.variant}`) ?? footprint(`${p.kind}:0`);
    if (!f) return;
    const nav = this.nav;
    const n = eachFootCell(f, p.x, p.y, p.rot ?? 0, (k) => { if (nav[k] !== WATERY) nav[k] = to; });
    if (!n) this.disc(p.x, p.y, 4, to);
  }

  disc(x: number, y: number, r: number, to: number): void {
    const nav = this.nav, x0 = Math.max(0, Math.floor((x - r) / CELL)), x1 = Math.min(GRID_W - 1, Math.floor((x + r) / CELL));
    const y0 = Math.max(0, Math.floor((y - r) / CELL)), y1 = Math.min(GRID_H - 1, Math.floor((y + r) / CELL));
    let any = false;
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const dx = gx * CELL + 4 - x, dy = gy * CELL + 4 - y;
      if (dx * dx + dy * dy <= r * r && nav[gx + gy * GRID_W] !== WATERY) { nav[gx + gy * GRID_W] = to; any = true; }
    }
    if (!any) { const k = this.cellOf(x, y); if (nav[k] !== WATERY) nav[k] = to; }
  }

  /** tag の物を退けて道を開ける。 */
  open(tag: string): number {
    let n = 0;
    for (const p of this.props) if (p.tag === tag && !p.hidden) { p.hidden = true; this.block(p, FREE); n++; }
    if (n) for (const p of this.props) if (!p.hidden && p.tag !== tag && p.kind !== 'tree') this.block(p, SOLID); // 退けた物に重なっていた物を塞ぎ直す
    return n;
  }

  /** 立っている物を折る。折れた後は低い残骸になり、道が開く。 */
  fell(p: Prop): void {
    if (p.breaks === undefined) return;
    this.block(p, FREE);
    p.variant = p.breaks; delete p.breaks; p.low = true;
    this.posts.splice(this.posts.indexOf(p), 1);
    const near = p.x, y = p.y;
    for (const q of this.props) if (!q.hidden && q !== p && q.kind !== 'tree' && Math.abs(q.x - near) < 90 && Math.abs(q.y - y) < 90) this.block(q, SOLID); // 重なっていた物を塞ぎ直す
  }

  /** 水のマスを塞ぐ。橋と浅瀬は通す。物を置く前に一度だけ呼ぶ。 */
  wet(): void {
    const { edge, shoal } = this.water;
    for (let k = 0; k < this.nav.length; k++) if (edge[k] < 0 && this.ground[k] !== G_BRIDGE) {
      if (this.ground[k] !== G_WATER) this.ground[k] = G_WATER;
      if (shoal[k] <= SHOAL_WALK) this.nav[k] = WATERY;
    }
  }

  /** (x, y) の足の沈み（0 は陸、1 は膝）。 */
  wade(x: number, y: number): number {
    const k = this.cellOf(x, y);
    if (this.water.dry[k] || this.ground[k] === G_BRIDGE) return 0;
    return Math.max(0, Math.min(1, -this.water.at(x, y) / 14));
  }

  /** (x, y) から近い、立てる所。 */
  near(x: number, y: number, r = 6, far = 240, accept?: (x: number, y: number) => boolean): { x: number; y: number } {
    if (this.fits(x, y, r) && (!accept || accept(x, y))) return { x, y };
    for (let d = CELL; d <= far; d += CELL) for (let a = 0; a < 24; a++) {
      const px = x + Math.cos(a * 0.2618) * d, py = y + Math.sin(a * 0.2618) * d;
      if (this.fits(px, py, r) && (!accept || accept(px, py))) return { x: px, y: py };
    }
    return { x, y };
  }

  mark(id: string): { x: number; y: number } {
    const m = this.marks.get(id);
    if (!m) throw new Error(`${this.id} に ${id} がない`);
    return m;
  }

}

/** 物を描く倍率。人の大きさで作ったモデル（場面の小物）は 1、建物は BUILDING_SCALE。 */
const FINE = new Set(['relic', 'keepsword', 'burnthouse', 'wreckcart', 'wallstub', 'deadstock', 'camp', 'tuft', 'stones', 'bonebits', 'pot', 'crate', 'drop', 'scrap', 'arms', 'reeds', 'wetrock', 'driftwood', 'snag', 'boulder', 'chest', 'spikes', 'firepot', 'ballista', 'holylamp', 'herbbench']);
export function propScale(kind: string, v = 0): number {
  if (kind === 'offering') return 1;
  if (kind === 'belonging') return sizeOfBelonging(v);
  if (kind === 'testimony') return sizeOfTestimony(v);
  return kind.endsWith('set') ? landSize(kind, v) : PROP_SCALE[kind] ?? (FINE.has(kind) ? 1 : BUILDING_SCALE);
}
