// 探索場所の組み立て。場所ごとの定義（gen/sites/*）が、手で決めた部屋のつながりと、段階ごとの物・敵・仕掛けを持つ。
// 同じ場所でも、始めたゲームごとに左右・上下の反転と縁の揺れ、物と敵の細かな位置が変わる。
import { orientation } from './orientation';
import { dressLand } from './land';
import { layOutChests, layOutNotes } from './land/reading';
import { freeStuck, verge } from './land/compose';
import { belonging, type Belonging } from '../land/belongings';
import { testimony } from '../land/testimony';
import { local } from '../land/common';
import { Rng, valueNoise } from '../../core/rng';
import { WORLD_W as WORLD_W_, WORLD_H as WORLD_H_, CELL as CELL_, GRID_W as GRID_W_, BRAZIER_FIRE_Z } from '../../game/constants';
import { Zone, type Prop, type Pack, type Spot, FREE as FREE_, SOLID as SOLID_, WATERY, SHUT as SHUT_ } from '../zone';
import { Carver, plainGround, bridgeCells, GROUND_OF, type Barrier, type Pt } from './carve';
import { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, type Biome } from '../terrain';
import { G_ROAD, G_OLDROAD, G_PAVE, G_GRAVE, G_RUIN, G_ROCK, G_VILLAGE, G_BRIDGE, G_WATER, G_HOLY, G_FOREST, G_SWAMP, G_GRASS, G_FIELD, G_WASTE, G_BATTLE, G_TILLED, G_DEEP as G_DEEP_, fieldNoise, FIELD_AT } from '../surface';
const GRID_W = GRID_W_, CELL = CELL_, SOLID = SOLID_, FREE = FREE_, SHUT = SHUT_, G_DEEP = G_DEEP_, WORLD_W = WORLD_W_, WORLD_H = WORLD_H_;

export interface SiteDef {
  id: string;
  /** 手記のキーに区画名を持たない場所でも、読んだ土地を手帳に記せるようにする。 */
  notes?: readonly string[];
  name: string;
  land: string;
  level: number;
  biome: Biome;
  barrier: Barrier;
  dark?: number;
  snow?: number;
  indoor?: boolean;
  /** 地下の壁の材（zone.ts の WALL_*）と床の材。床は、掘った所を隅まで塗る。 */
  wall?: number;
  floor?: number;
  /** 部屋 id を丸い間の代わりに掘る。掘ったら true。 */
  dig?(b: Build, id: string): boolean;
  /** 部屋：[x, y, 半径, 横長さ]。0〜4096 の座標で書き、作る時に反転する。 */
  stages: Record<string, readonly [number, number, number, number?]>;
  /** 部屋どうしの道：[から, まで, 半分の幅, 曲がり]。 */
  links: readonly (readonly [string, string, number?, number?])[];
  /** 道に塗る地面（なければ古い街道）。 */
  road?: number;
  /** 主人公に合わせて強くなる上限（土地の区画だけ。戻るたびに弱すぎないように）。 */
  cap?: number;
  /** 出入口：部屋の外側の縁に道を開く。need は通るのに要る印。 */
  exits?: readonly { at: string; to: string; label: string; look?: 'road' | 'stair' | 'gate'; need?: string; /** 着く先の印（なければ、土地どうしの決まりから選ぶ）。 */ arrive?: string; /** 道の反対側から、これだけ回した所に開ける（奥に主の壇などがある時）。 */ turn?: number }[];
  /** 川：上流から下流への折れ線。道が横切る所には橋が架かる。 */
  river?: { pts: readonly (readonly [number, number])[]; w: number };
  /** 池：森で囲む区画に、道と部屋を決めた後、物を置く前に掘る。 */
  ponds?(b: Build): readonly { x: number; y: number; r: number }[];
  /** 出入口の両脇に火鉢を立てない（入ってすぐの間を、場所ごとの物で飾る時）。 */
  plain?: boolean;
  /** 部屋のまわりだけ、土地の種類を変える：[部屋, 半径の倍率, 種類]。 */
  regions?: readonly (readonly [string, number, Biome])[];
  /** 物を置く前の、地面の塗り足し。 */
  ground?(b: Build): void;
  build(b: Build): void;
}

/** 場面の小物の番号（src/art/scatter.ts の RELIC と同じ並び）。 */
export const RELICS = { remains: 0, sword: 1, helm: 2, crow: 3, spear: 6, wheel: 8, sack: 9, bouquet: 10, candles: 11, flowers: 12, blackwater: 13, ashbed: 15, charbeam: 16, emptysack: 18, starflower: 19 } as const;

export class Build {
  readonly rng: Rng;
  readonly c: Carver;
  readonly links = new Map<string, Pt[]>();
  private readonly fx: boolean;
  private readonly fy: boolean;
  /** 木立や茂みを置かない所。 */
  readonly clear: { x: number; y: number; r: number }[] = [];
  /** 部屋の縁に掛けて建てた物。外を埋める木を、この上に生やさない。 */
  readonly yard: { x: number; y: number; r: number }[] = [];
  /** 大きな建物の内。戦う間の外にも床と柱が続くので、町の家で埋めない。 */
  readonly halls: { x: number; y: number; r: number }[] = [];
  private uid = 0;
  /** 立っている土地（field・marsh・high・city）。本拠地ではどれでもない。 */
  readonly land: string | undefined;

  constructor(readonly z: Zone, readonly def: Pick<SiteDef, 'stages' | 'biome'> & Partial<Pick<SiteDef, 'id' | 'land'>>, flip = true) {
    const { rng, fx, fy } = orientation(z.seed, flip);
    this.rng = rng; this.fx = fx; this.fy = fy;
    this.c = new Carver(z, this.rng);
    // 聖都へ向かう出発地は高地だが、門や火鉢は中の町と同じ職人が作ったもの。
    this.land = def.land === 'home' || def.id === 'city' ? def.id : def.land;
    this.c.land = this.land;
  }

  /** 定義の座標を、反転した区画の座標へ。 */
  pt(x: number, y: number): Pt { return { x: this.fx ? WORLD_W - x : x, y: this.fy ? WORLD_H - y : y }; }
  stage(id: string): { x: number; y: number; r: number } {
    const s = this.def.stages[id];
    if (!s) throw new Error(`部屋 ${id} がない`);
    return { ...this.pt(s[0], s[1]), r: s[2] };
  }
  link(a: string, b: string): Pt[] { return this.links.get(`${a}>${b}`) ?? [...this.links.get(`${b}>${a}`)!].reverse(); }
  /** 部屋 a の真ん中から向き ang へ d だけ離れた所。 */
  off(id: string, ang: number, d: number): Pt { const s = this.stage(id); return { x: s.x + Math.cos(ang) * d, y: s.y + Math.sin(ang) * d }; }
  /** 部屋 a から b への向き。 */
  dir(a: string, b: string): number { const p = this.stage(a), q = this.stage(b); return Math.atan2(q.y - p.y, q.x - p.x); }
  name(): string { return `s${this.uid++}`; }

  /** どこにでもある物を、この土地の作りの型に変える（world/land/common.ts）。 */
  own(kind: string, v: number): number { return local(kind, v, this.land); }
  put(kind: string, v: number, x: number, y: number, rot = 0, o: Partial<Prop> = {}): Prop { return this.z.put(kind, this.own(kind, v), x, y, rot, o); }
  /** 戸口（モデルの南面）を ang へ向けて置く。 */
  face(kind: string, v: number, p: Pt, ang: number, o: Partial<Prop> = {}): Prop { return this.put(kind, v, p.x, p.y, ang - Math.PI / 2, o); }
  decor(kind: string, v: number, x: number, y: number, rot = this.rng.range(0, 6.28)): void { this.z.decor.push({ kind, variant: v, x, y, r: 0, rot }); }
  relic(name: keyof typeof RELICS, x: number, y: number, rot?: number): void { this.decor('relic', RELICS[name], x, y, rot); }

  /** 部屋の中の、立てる所を選ぶ。 */
  spotIn(id: string, k0 = 0, k1 = 0.8, r = 12): Pt {
    const s = this.stage(id);
    for (let i = 0; i < 60; i++) {
      const a = this.rng.range(0, 6.283), d = s.r * Math.sqrt(this.rng.range(k0 * k0, k1 * k1)), x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      if (this.z.fits(x, y, r) && this.dry(s, x, y)) return { x, y };
    }
    return this.z.near(s.x, s.y, 8);
  }
  /** 部屋の真ん中から、川を渡らずに行ける所か。川が部屋の端を切ると、向こう岸には歩いて行けない。 */
  private dry(s: Pt, x: number, y: number): boolean {
    const n = Math.ceil(Math.hypot(x - s.x, y - s.y) / 12), wet = (t: number): boolean => this.z.nav[this.z.cellOf(s.x + (x - s.x) * t, s.y + (y - s.y) * t)] === WATERY;
    if (wet(0)) return true;
    for (let i = 1; i < n; i++) if (wet(i / n)) return false;
    return true;
  }

  /** 敵の群れ。foes は 'zombie*4' のように数を付けられる。 */
  pack(at: string | Pt, foes: readonly string[], o: Partial<Pack> & { k0?: number; k1?: number } = {}): Pack {
    const p = typeof at === 'string' ? this.spotIn(at, o.k0 ?? 0.2, o.k1 ?? 0.8) : this.z.near(at.x, at.y, 8);
    const list = foes.flatMap((f) => { const [k, n] = f.split('*'); return Array<string>(n ? +n : 1).fill(k); });
    const pack: Pack = { x: p.x, y: p.y, r: o.r ?? 26 + list.length * 5, foes: list };
    if (o.rank) pack.rank = o.rank;
    if (o.wake) pack.wake = o.wake;
    if (o.boss) pack.boss = o.boss;
    if (o.guard) pack.guard = o.guard;
    if (o.name) pack.name = o.name;
    this.z.packs.push(pack);
    return pack;
  }

  /** 道の途中（t は 0〜1）に群れを置く。 */
  packOn(a: string, b: string, t: number, foes: readonly string[], o: Partial<Pack> = {}): Pack {
    const pts = this.link(a, b), p = pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))];
    return this.pack(p, foes, o);
  }

  spot(kind: string, at: Pt, label: string, o: Partial<Omit<Spot, 'kind' | 'x' | 'y' | 'label'>> = {}): string {
    const id = o.id ?? this.name();
    const spot: Spot = { id, kind, x: at.x, y: at.y, r: o.r ?? 26, label };
    if (o.data !== undefined) spot.data = o.data;
    if (o.when) spot.when = o.when;
    if (o.unless) spot.unless = o.unless;
    for (const key of ['look', 'before', 'after', 'other'] as const) {
      const art = o[key];
      if (art) spot[key] = [art[0], this.own(art[0], art[1]), art[2]];
    }
    this.z.spots.push(spot);
    return id;
  }
  /** 宝の櫃。tier が高いほど良い物が入る。 */
  chest(at: string | Pt, tier = 1, o: { when?: string; id?: string } = {}): void {
    const p = typeof at === 'string' ? this.spotIn(at, 0.55, 0.92, 14) : at;
    this.spot('chest', p, '櫃を開ける', { data: String(tier), look: ['chest', tier > 1 ? 1 : 0, this.rng.range(-0.4, 0.4)], ...o });
  }
  keep(id: Belonging, p: Pt): void {
    const { label, look, after } = belonging(id);
    this.spot('keep', p, label, { id, data: id, look, after });
  }
  /** 言い残し。data は story.ts の文の名前。 */
  note(at: string | Pt, id: string): void {
    const p = typeof at === 'string' ? this.spotIn(at, 0.5, 0.9, 10) : at;
    const { label, look } = testimony(id, this.fx, this.fy);
    this.spot('note', p, label, { data: id, look });
  }
  pots(at: string | Pt, n: number, spread = 26): void {
    const p = typeof at === 'string' ? this.spotIn(at, 0.6, 0.95, 10) : at;
    for (let i = 0; i < n; i++) {
      const x = p.x + this.rng.range(-spread, spread), y = p.y + this.rng.range(-spread, spread);
      if (!this.z.fits(x, y, 6) || this.z.pots.some((q) => Math.hypot(q.x - x, q.y - y) < 11)) continue;
      this.z.pots.push({ kind: this.rng.chance(0.6) ? 'pot' : 'crate', variant: this.rng.int(0, 1), x, y, r: 5, rot: this.rng.range(0, 6.28) });
    }
  }
  light(x: number, y: number, r = 150, z = 14, rgb: readonly [number, number, number] = [1, 0.62, 0.3], o: Partial<{ k: number; flicker: number; fire: boolean; pulse: boolean; soft: boolean }> = {}): void {
    this.z.lights.push({ x, y, r, z, rgb, k: o.k ?? 1, flicker: o.flicker ?? 1, fire: o.fire ?? true, ...(o.pulse ? { pulse: true } : {}), ...(o.soft ? { soft: true } : {}) });
  }
  brazier(x: number, y: number, r = 170): void { this.light(x, y, r, BRAZIER_FIRE_Z[this.put('brazier', 0, x, y).variant]); }

  /** 壁を折れ線に沿って立てる。gap の割合で崩れて抜ける。len は一切れの長さ。 */
  wall(kind: 'stonewall' | 'palisade' | 'citywall' | 'sanctumwall', pts: readonly Pt[], o: { gap?: number; v?: number; tag?: string } = {}): void {
    const len = kind === 'citywall' ? 78 : kind === 'sanctumwall' ? 78 : 76;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(L / len)), ang = Math.atan2(b.y - a.y, b.x - a.x);
      for (let j = 0; j < n; j++) {
        if (this.rng.chance(o.gap ?? 0)) continue;
        const t = (j + 0.5) / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        this.put(kind, o.v ?? this.rng.int(0, kind === 'palisade' ? 3 : kind === 'citywall' ? 5 : kind === 'sanctumwall' ? 0 : 2), x, y, ang, o.tag ? { tag: o.tag } : {});
      }
    }
  }
  /** 輪に沿った折れ線（a0 から a1 まで）。 */
  arc(p: Pt, r: number, a0: number, a1: number, n = 12): Pt[] {
    return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r }; });
  }

  /** 墓を列にして並べる。列はわずかに乱れ、ところどころ掘り返されている。 */
  graves(p: Pt, cols: number, rows: number, rot = 0, broken = 0.25): void {
    const c = Math.cos(rot), s = Math.sin(rot);
    this.c.patch(p.x, p.y, Math.max(cols * 20, rows * 26) * 0.75, G_GRAVE, [G_PAVE, G_ROAD, G_OLDROAD]);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (this.rng.chance(0.18)) continue;
      const u = (i - (cols - 1) / 2) * 38 + this.rng.range(-4, 4), v = (j - (rows - 1) / 2) * 50 + this.rng.range(-4, 4), x = p.x + u * c - v * s, y = p.y + u * s + v * c;
      if (!this.z.fits(x, y, 6)) continue;
      this.put('gravestone', this.rng.chance(broken) ? this.rng.int(4, 6) : this.rng.int(0, 3), x, y, rot + this.rng.range(-0.12, 0.12));
      if (this.rng.chance(0.3)) this.decor('bonebits', this.rng.int(0, 2), x + this.rng.range(-8, 8), y + 14);
    }
  }

  /** 部屋のまわりに物を点々と置く（柱・像・篝火など）。 */
  ring(id: string, kind: string, v: number | (() => number), n: number, k: number, faceIn = true, skip: readonly number[] = []): void {
    const s = this.stage(id), a0 = this.rng.range(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283;
      if (skip.some((q) => Math.abs(Math.atan2(Math.sin(a - q), Math.cos(a - q))) < 0.4)) continue;
      this.put(kind, typeof v === 'number' ? v : v(), s.x + Math.cos(a) * s.r * k, s.y + Math.sin(a) * s.r * k, faceIn ? a + Math.PI / 2 : this.rng.range(0, 6.28));
    }
  }
  /** 前哨：灯すと、門から行き来できる。guard の群れを倒すまで灯せない。 */
  post(at: Pt, guard?: readonly string[]): void {
    const p = this.z.near(at.x, at.y, 14);
    this.z.put('wayshrine', 1, p.x, p.y - 16, 0);
    this.z.marks.set('post', { x: p.x, y: p.y + 26 });
    this.spot('post', { x: p.x, y: p.y }, '灯をともす', { id: 'post', data: this.z.id, r: 32 });
    this.clear.push({ x: p.x, y: p.y, r: 70 });
    if (guard) this.pack({ x: p.x, y: p.y + 40 }, guard, { guard: `post:${this.z.id}` });
  }
  /** 人の住む一角の家：中の広場（at）を囲み、戸口を広場へ向ける。 */
  houses(at: Pt, n: number, r: number, o: { kind?: string; v?: () => number; a0?: number; span?: number; ruin?: number } = {}): void {
    for (let i = 0; i < n; i++) {
      const a = (o.a0 ?? 0) + ((o.span ?? 6.283) * i) / Math.max(1, (o.span ? n - 1 : n)) + this.rng.range(-0.07, 0.07), x = at.x + Math.cos(a) * r, y = at.y + Math.sin(a) * r;
      if (this.nearRoad(x, y, 62)) continue;
      this.face(o.kind ?? 'house', o.v?.() ?? this.rng.int(0, 6), { x, y }, a + Math.PI, o.ruin ? { ruin: o.ruin * this.rng.range(0.4, 1) } : {});
    }
  }
  nearRoad(x: number, y: number, r: number): boolean { for (const l of this.links.values()) for (const q of l) if ((q.x - x) ** 2 + (q.y - y) ** 2 < r * r) return true; return false; }
  /** 畑：畝の向きを揃えた区画。hedge なら生け垣で囲む。 */
  field(x: number, y: number, w: number, h: number, rot: number, hedge = false): void {
    const c = Math.cos(rot), s = Math.sin(rot), g = this.z.ground;
    this.c.cells(x - w, y - w - h, x + w, y + w + h, (px, py, k) => { const dx = px - x, dy = py - y, u = Math.abs(dx * c + dy * s), v = Math.abs(-dx * s + dy * c); if (u < w / 2 && v < h / 2 && (g[k] === G_GRASS || g[k] === G_FIELD)) g[k] = G_TILLED; });
    if (!hedge) return;
    for (const [du, dv, r0, L] of [[0, -h / 2, 0, w], [0, h / 2, 0, w], [-w / 2, 0, 1.5708, h], [w / 2, 0, 1.5708, h]] as const) for (let t = -L / 2 + 27; t < L / 2; t += 54) {
      if (this.rng.chance(0.4)) continue;
      const u = du + (r0 ? 0 : t), v = dv + (r0 ? t : 0), px = x + u * c - v * s, py = y + u * s + v * c;
      if (this.z.fits(px, py, 10) && !this.nearRoad(px, py, 46)) this.put('hedge', this.rng.int(0, 2), px, py, rot + r0);
    }
  }
  /** 奥の扉を閉ざす物：side の向きに直角な線で塞ぎ、仕掛けが解けるまで通さない。 */
  shutGate(from: string, to: string, kind = 'barricade', t = 0.5, v = 0, w = 90): Pt {
    const pts = this.link(from, to), i = Math.max(1, Math.min(pts.length - 2, Math.round(t * (pts.length - 1)))), p = pts[i], q = pts[i + 1], a = Math.atan2(q.y - p.y, q.x - p.x), n = Math.max(1, Math.round((w * 2) / 54));
    for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 54; this.put(kind, v, p.x - Math.sin(a) * o, p.y + Math.cos(a) * o, a + Math.PI / 2, { tag: 'bossgate' }); }
    // 塞ぐ物の間をすり抜けないよう、帯のマスも閉じる（開く時に、まとめて空ける）。
    this.z.disc(p.x, p.y, 44, 3);
    this.c.cells(p.x - w * 1.6, p.y - w * 1.6, p.x + w * 1.6, p.y + w * 1.6, (px, py, k) => { const dx = px - p.x, dy = py - p.y; if (Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < 13 && (this.z.nav[k] === 0 || this.c.open[k] && Math.hypot(dx, dy) < w * 1.1)) this.z.nav[k] = 3; });
    this.z.marks.set('bossgate', p);
    return p;
  }
  empty(id: string, k = 1): void { const s = this.stage(id); this.clear.push({ x: s.x, y: s.y, r: s.r * k }); }
}

const DRESS: Record<number, readonly [string, number, number][]> = {
  [G_GRASS]: [['tuft', 6, 0.26], ['stones', 3, 0.03]], [G_FIELD]: [['tuft', 6, 0.2]], [G_FOREST]: [['tuft', 6, 0.2], ['stones', 3, 0.05]],
  [G_SWAMP]: [['tuft', 6, 0.22], ['reeds', 6, 0.08]], [G_ROCK]: [['stones', 3, 0.16], ['tuft', 6, 0.04]], [G_WASTE]: [['stones', 3, 0.08], ['bonebits', 3, 0.03]],
  [G_BATTLE]: [['tuft', 6, 0.1], ['arms', 2, 0.05], ['bonebits', 3, 0.05]], [G_GRAVE]: [['tuft', 6, 0.12], ['bonebits', 3, 0.05]], [G_RUIN]: [['stones', 3, 0.12], ['scrap', 2, 0.04]],
};
/** 小さな飾りを、地面の種類ごとの多さで、塊になるように撒く。 */
export function dress(z: Zone, c: Carver, k = 1, far = 60): void {
  const rng = new Rng(z.seed ^ 0x77a1), step = 22;
  for (let y = 24; y < WORLD_H - 24; y += step) for (let x = 24; x < WORLD_W - 24; x += step) {
    const px = x + rng.range(-10, 10), py = y + rng.range(-10, 10), d = c.sd.length ? c.at(px, py) : 0;
    if (d > far) continue;
    const list = DRESS[z.ground[z.cellOf(px, py)]];
    if (!list) continue;
    const n = valueNoise(px / 75, py / 75, z.seed + 81) * 2;
    for (const [kind, vs, p] of list) if (rng.chance(p * n * k)) { z.decor.push({ kind, variant: rng.int(0, vs - 1), x: px, y: py, r: 0, rot: rng.range(0, 6.28) }); break; }
  }
}

/** 場所の目玉になる物。道が通らない時も、ほかの物を退けてだめだった時だけ退ける。 */
const KEEP = new Set(['remnantset', 'landmark', 'townmark', 'millwheel', 'belltower', 'markethall', 'woodchapel', 'oratory', 'cryptgate', 'lychgate', 'fountain', 'watchtower', 'altar', 'well']);

/**
 * 部屋どうしの道を塞いでしまった物を退ける。飾りの置き方しだいで、奥へ行けない区画を作らないための守り。
 * 道は部屋の中心どうしを結ぶので、線に掛かるだけで退けると、中心に据えた館や吊り台がいつも消える。脇を回れるなら残す。
 */
function clearLinks(b: Build): void {
  const { z } = b, { nav } = z, { open } = b.c, shut = nav.slice(), gate = new Uint8Array(nav.length), fires = new Set(z.props.filter((p) => p.kind === 'brazier').map((p) => `${p.x},${p.y}`));
  const pass = (p: Prop): boolean => !!p.tag || p.kind === 'citygate';
  const block = (gates: boolean): void => { for (const p of z.props) if (pass(p) === gates && p.kind !== 'tree') z.block(p, SOLID); };
  // 奥の門は仕掛けで開き、大門は真ん中を通り抜けるので、どちらも無い物として確かめる（門の帯の印 SHUT は、開くまで残す）。
  for (const p of z.props) if (pass(p)) z.block(p, FREE);
  block(false);
  for (let k = 0; k < nav.length; k++) if (shut[k] === SOLID && nav[k] === FREE) gate[k] = 1;
  nav.set(shut);
  const free = (k: number): boolean => open[k] === 1 && (nav[k] === FREE || nav[k] === SHUT || gate[k] === 1);
  const take = (gone: readonly Prop[]): void => {
    const set = new Set(gone);
    for (let i = z.props.length - 1; i >= 0; i--) if (set.has(z.props[i])) z.props.splice(i, 1);
    for (const p of gone) { z.block(p, FREE); const i = z.posts.indexOf(p); if (i >= 0) z.posts.splice(i, 1); } // 退けた柱が、見えないまま線をさえぎらないように
    block(false); block(true); // 退けた物に重なっていた物と門を、塞ぎ直す
    // 部屋と道の外も、空けない（部屋の縁に掛かっていた物を退けると、外まで空いてしまう）。
    for (let k = 0; k < nav.length; k++) if (shut[k] === SHUT || !open[k]) nav[k] = shut[k];
  };
  const drop = (hit: ReadonlySet<number>, main: boolean): Prop[] => {
    const gone = z.props.filter((p) => !pass(p) && p.kind !== 'cliff' && main === KEEP.has(p.kind) && z.covers(p, hit));
    if (gone.length) take(gone);
    return gone;
  };
  // 部屋が重なる道も、歩ける幅は道ごとに調べる。前の道の探索跡は番号で見分けて、一帯を何度も消さずに済ませる。
  const near = new Uint16Array(nav.length), seen = new Uint16Array(nav.length), steps = [1, -1, GRID_W, -GRID_W], stack: number[] = [];
  let link = 0, walk = 0;
  for (const [id, l] of b.links) {
    const [a, e] = id.split('>').map((n) => b.stage(n));
    linkCells(z, l, a, e, near, ++link);
    // 体が通る幅（3 マス）で、部屋から部屋へ、この二部屋と間の道の中だけを通って行けるか。遠回りでつながるのは、近道が塞がったのと同じ。
    // 幅は、退けられる物との間だけで見る。橋の両脇の水や部屋の縁は、何を退けても広がらない。
    const clear = (k: number): boolean => !open[k] || nav[k] !== SOLID || gate[k] === 1;
    const wide = (k: number): boolean => near[k] === link && free(k) && clear(k + 1) && clear(k - 1) && clear(k + GRID_W) && clear(k - GRID_W);
    const through = (): boolean => {
      const from = nearest(z, a, wide), to = nearest(z, e, wide);
      if (from < 0 || to < 0) return false;
      stack.length = 0; stack.push(from); seen[from] = ++walk;
      while (stack.length) {
        const k = stack.pop()!;
        if (k === to) return true;
        for (const d of steps) {
          const n = k + d;
          if (seen[n] === walk || near[n] !== link) continue;
          seen[n] = walk;
          if (wide(n)) stack.push(n);
        }
      }
      return false;
    };
    if (through()) continue;
    drop(blocked(z, l, open), false);
    if (through()) continue;
    // 目玉の建物を退けても通れないなら、塞いでいるのは別の物なので、元へ戻す。
    const main = drop(blocked(z, l, open), true);
    if (main.length && !through()) { z.props.push(...main); for (const p of main) z.block(p, SOLID); }
  }
  // 篝火を退けたら、灯も消す。
  const lit = z.props.filter((p) => p.kind === 'brazier');
  for (let i = z.lights.length - 1; i >= 0; i--) { const q = z.lights[i]; if (fires.has(`${q.x},${q.y}`) && !lit.some((p) => p.x === q.x && p.y === q.y)) z.lights.splice(i, 1); }
}

/** 道の線の上（体の幅だけ左右も）で、塞がっているマス。 */
function blocked(z: Zone, l: readonly Pt[], open: Uint8Array): Set<number> {
  const hit = new Set<number>();
  for (let i = 1; i < l.length; i++) {
    const p = l[i - 1], q = l[i], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 6));
    for (let j = 0; j < n; j++) { const x = p.x + ((q.x - p.x) * j) / n, y = p.y + ((q.y - p.y) * j) / n; for (const [dx, dy] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) { const k = z.cellOf(x + dx, y + dy); if (z.nav[k] === SOLID && open[k]) hit.add(k); } }
  }
  return hit;
}

/** 二つの部屋と、その間の道のマス。 */
function linkCells(z: Zone, l: readonly Pt[], a: Pt & { r: number }, e: Pt & { r: number }, out: Uint16Array, link: number): void {
  const disc = (x: number, y: number, r: number): void => {
    for (let dy = -r; dy <= r; dy += CELL) {
      // 測る起点は円に外接する四角の左上。世界のマスの中心に丸め直すと、道の際の通れる幅が変わる。
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      const left = Math.ceil((r - half) / CELL), right = Math.floor((r + half) / CELL);
      if (left <= right) out.fill(link, z.cellOf(x + (CELL * left - r), y + dy), z.cellOf(x + (CELL * right - r), y + dy) + 1);
    }
  };
  for (const s of [a, e]) disc(s.x, s.y, s.r * 1.2);
  for (const p of l) disc(p.x, p.y, 80);
}

/** p に最も近い、条件を満たすマス。なければ -1。 */
function nearest(z: Zone, p: Pt & { r: number }, ok: (k: number) => boolean): number {
  for (let d = 0; d <= p.r; d += CELL) for (let i = 0, n = d ? 24 : 1; i < n; i++) { const k = z.cellOf(p.x + Math.cos(i * 0.2618) * d, p.y + Math.sin(i * 0.2618) * d); if (ok(k)) return k; }
  return -1;
}

/** 出入口を開く。着く所は部屋の側に置き、道は部屋の外の縁まで延ばす。 */
function exits(b: Build, def: SiteDef): void {
  for (const e of def.exits ?? []) {
    const s = b.stage(e.at), l = def.links.find(([p, q]) => p === e.at || q === e.at), other = l ? (l[0] === e.at ? l[1] : l[0]) : e.at, a = b.dir(e.at, other) + Math.PI + (e.turn ?? 0);
    const p = { x: s.x + Math.cos(a) * s.r * 0.72, y: s.y + Math.sin(a) * s.r * 0.72 };
    b.c.road([s, p], 14, def.road ?? G_OLDROAD);
    b.z.portals.push({ id: e.to, x: p.x, y: p.y, r: 46, to: e.to, at: e.arrive ? e.arrive : def.land === 'home' && e.to !== 'home' ? 'in' : e.to === 'home' ? `road${['field', 'marsh', 'high'].indexOf(def.id)}` : def.id, label: e.label, look: e.look ?? 'road', ...(e.need ? { need: e.need } : {}) });
    b.z.marks.set(e.to, { x: s.x + Math.cos(a) * s.r * 0.2, y: s.y + Math.sin(a) * s.r * 0.2 });
    if (!def.indoor) for (const o of def.plain ? [1] : [-1, 1]) { const q = { x: p.x - Math.sin(a) * 40 * o, y: p.y + Math.cos(a) * 40 * o }; if (b.z.free(q.x, q.y)) b.put(e.look === 'stair' ? 'saint' : 'brazier', e.look === 'stair' ? 0 : 1, q.x, q.y, 0); }
    if (e.look === 'stair') b.face('cryptgate', 0, { x: p.x + Math.cos(a) * 46, y: p.y + Math.sin(a) * 46 }, a + Math.PI);
    b.clear.push({ x: p.x, y: p.y, r: 80 });
  }
}
/** 部屋のまわりの土地の種類を変える。縁は揺らす。 */
function region(b: Build, id: string, k: number, bio: Biome): void {
  const s = b.stage(id), z = b.z, R = s.r * k;
  b.c.cells(s.x - R * 1.3, s.y - R * 1.3, s.x + R * 1.3, s.y + R * 1.3, (x, y, i) => {
    if (Math.hypot(x - s.x, y - s.y) > R * (0.74 + valueNoise(x / 170, y / 170, z.seed + 47) * 0.52)) return;
    z.terrain.biome[i] = bio; z.ground[i] = bio === B_FARM && fieldNoise(x, y, z.seed) > FIELD_AT ? G_FIELD : GROUND_OF[bio];
  });
}
/** 川を流し、道が横切る所に橋を架ける。 */
function river(b: Build, def: SiteDef): void {
  const z = b.z, r = def.river!, src = r.pts.map(([x, y]) => b.pt(x, y)), pts: { x: number; y: number; w: number; v: number }[] = [];
  for (let i = 1; i < src.length; i++) { const p = src[i - 1], q = src[i], n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / 56)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t; pts.push({ x: x + Math.sin(y / 290 + 1) * 34 + Math.sin(y / 120) * 10, y: y + Math.sin(x / 270) * 26, w: r.w * (0.9 + 0.2 * Math.sin((x + y) / 230)), v: 0.75 }); } }
  z.rivers = [{ pts, parent: -1, mouth: true, seed: z.seed + 5 }];
  z.water.build(z.rivers, [], z.terrain.h, new Int32Array(z.terrain.h.length));
  for (const l of b.links.values()) {
    let hit: { x: number; y: number; ang: number; i: number } | null = null;
    for (let i = 1; i < l.length && !hit; i++) for (let j = 1; j < pts.length; j++) {
      const a = l[i - 1], q = l[i], c = pts[j - 1], d = pts[j], den = (q.x - a.x) * (d.y - c.y) - (q.y - a.y) * (d.x - c.x); if (!den) continue;
      const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den, u = ((c.x - a.x) * (q.y - a.y) - (c.y - a.y) * (q.x - a.x)) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      hit = { x: a.x + (q.x - a.x) * t, y: a.y + (q.y - a.y) * t, ang: Math.atan2(q.y - a.y, q.x - a.x), i: j }; break;
    }
    if (!hit) continue;
    const br = { ...hit, half: r.w + 22, kind: 'stone' as const, river: 0 };
    z.bridges.push(br); bridgeCells(z, br, (k) => { z.ground[k] = G_BRIDGE; b.c.open[k] = 1; });
    b.clear.push({ x: br.x, y: br.y, r: 90 });
  }
}

export function buildSite(def: SiteDef, seed: number): Zone {
  const z = new Zone({ id: def.id, seed, name: def.name, level: def.level, ...(def.dark !== undefined ? { dark: def.dark } : {}), ...(def.snow !== undefined ? { snow: def.snow } : {}), ...(def.indoor ? { indoor: true } : {}) });
  if (def.cap) z.cap = def.cap;
  z.wall = def.wall ?? 0;
  const b = new Build(z, def), c = b.c;
  for (const id of Object.keys(def.stages)) { const s = b.stage(id), sq = def.stages[id][3]; if (!def.dig?.(b, id)) c.room(s.x, s.y, s.r, 0.2, sq ?? 1); z.marks.set(id, { x: s.x, y: s.y }); }
  for (const [a, e, w, bend] of def.links) b.links.set(`${a}>${e}`, c.path(b.stage(a), b.stage(e), w ?? 60, bend ?? 0.14));
  c.measure();
  z.terrain.biome.fill(def.biome);
  if (def.biome === B_FARM) c.paint(plainGround(z, def.biome));
  else z.ground.fill(GROUND_OF[def.biome]);
  for (const [id, k, bio] of def.regions ?? []) region(b, id, k, bio);
  if (def.barrier === 'water') c.flood();
  else if (def.barrier === 'cliff') c.cliffs();
  else { z.terrain.h.fill(0.4); if (def.ponds) c.dig(def.ponds(b)); }
  // 地下は、掘っていない所を暗い岩の塊にして、床の形を読ませる。壁の線は開けた所の縁より 12 外を通る（Carver.cliffs）。
  if (def.floor !== undefined) for (let k = 0; k < z.ground.length; k++) z.ground[k] = c.open[k] || c.sd[k] < 14 ? def.floor : G_DEEP;
  if (def.river) river(b, def);
  if (!z.rivers.length && !z.lakes.length) z.water.build([], [], z.terrain.h, new Int32Array(0));
  else z.wet();
  c.shut();
  for (const [a, e] of def.links) c.road(b.link(a, e), 15, def.road ?? G_OLDROAD);
  def.ground?.(b);
  exits(b, def);
  def.build(b);
  dressLand(b, def);
  const biome = (x: number, y: number): Biome => z.terrain.biome[z.cellOf(x, y)] as Biome;
  if (def.barrier === 'forest' || def.barrier === 'thicket') c.thicket(biome, def.barrier === 'thicket' ? { rocks: 0.3, yard: b.yard } : { yard: b.yard });
  else if (def.barrier === 'cliff' && !def.indoor) { c.thicket(biome, { near: 40, far: 95, rocks: 0.45, yard: b.yard }); c.rubble(0.1); }
  else if (def.barrier === 'cliff') c.rubble(0.13);
  else if (def.barrier === 'town') { c.town(330, b.halls); c.rubble(0.03, ['rubble']); }
  else swampEdge(z, c);
  verge(b);
  if (!def.indoor && def.barrier !== 'town') c.groves(0.5, [...b.clear, ...z.spots.map((s) => ({ x: s.x, y: s.y, r: 44 }))], biome);
  clearLinks(b);
  dress(z, c, 1, 60);
  const start = z.marks.get('in') ?? [...z.marks.values()][0];
  const at = z.near(start.x, start.y, 7);
  z.marks.set('in', at);
  layOutChests(z);
  freeStuck(b, at);
  c.reach(at);
  layOutNotes(z);
  return z;
}

/** 沼の縁：葦と、水から突き出た枯れ木。 */
export function swampEdge(z: Zone, c: Carver): void {
  const rng = c.rng;
  for (let y = 20; y < WORLD_H - 20; y += 24) for (let x = 20; x < WORLD_W - 20; x += 24) {
    const px = x + rng.range(-11, 11), py = y + rng.range(-11, 11), d = c.at(px, py);
    if (d < -14 || d > 420) continue;
    const k = z.cellOf(px, py), wet = z.ground[k] === G_WATER, n = valueNoise(px / 80, py / 80, z.seed + 91);
    if (d < 40) { if (rng.chance(n * 0.6)) z.decor.push({ kind: 'reeds', variant: rng.int(0, 5), x: px, y: py, r: 0, rot: 0 }); else if (wet && rng.chance(0.05)) z.decor.push({ kind: 'wetrock', variant: rng.int(0, 2), x: px, y: py, r: 0, rot: rng.range(0, 6.28) }); continue; }
    if (wet) { if (rng.chance(0.012)) z.decor.push({ kind: 'snag', variant: rng.int(0, 2), x: px, y: py, r: 0, rot: rng.range(0, 6.28) }); }
    else if (rng.chance(0.3 * n)) z.props.push({ kind: 'tree', variant: c.treeOf(B_SWAMP), x: px, y: py, r: 0, rot: rng.range(0, 6.28) });
    else if (rng.chance(0.2)) z.decor.push({ kind: 'tuft', variant: rng.int(0, 5), x: px, y: py, r: 0, rot: 0 });
  }
}

export { B_FARM, B_FOREST, B_SWAMP, B_ASH, B_HIGH, B_BATTLE, G_ROAD, G_OLDROAD, G_PAVE, G_GRAVE, G_RUIN, G_ROCK, G_VILLAGE, G_BRIDGE, G_HOLY, G_WASTE, G_BATTLE, G_FIELD, G_GRASS, G_TILLED, G_SWAMP, G_FOREST, CELL, GRID_W };
export type { Pt, Zone };
