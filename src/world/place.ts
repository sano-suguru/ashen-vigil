// 置き場所の部品（設計書 §15「置き場所の決まり」）。
// 場所の円の中のランダムな一点で置かず、次の部品を組み合わせて置く。町の跡・地面の小物・場面のほか、
// これから作る景色（第7段階の土地ごとの景色・海辺・地下）も同じ部品で置く。
//   アンカー（Anchor）      ：戸口・祭壇・墓石・崩れた壁・倒木・道の分かれ目など、場面を寄せる点。向き（前）を持つ。
//   場面の設計図      ：役目を持った物の組と、アンカーとの関係（前・脇・壁ぎわ・まわり）。
//   密度の地図        ：原因の層（水辺・木の根元・壁の日陰など）を重ね、大きなうねりで濃い所と何もない所を作る。
//   群れの広がり      ：シード点から、世代ごとに広がる確率を下げて広げる（真ん中が濃く、縁がまばら）。
//   焦点のまわりを空ける：祭壇・壺・瓦礫・場面のまわりには細かい物を置かない。
// どれも乱数は呼び手から受け取り（またはシードと座標から引き）、同じシードなら同じ結果になる。
import { hypot as hypot_ } from '../core/math';
import { Rng, valueNoise as valueNoise_ } from '../core/rng';
const hypot = hypot_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする

const valueNoise = valueNoise_;

// ---- アンカー ----

export type AnchorKind =
  | 'door' // 戸口（前＝外へ向かう向き）
  | 'source' // 穢れの元（墓所と特別な場所ではまだ祭壇）
  | 'square' // 広場の真ん中
  | 'chapel' // 聖堂の跡
  | 'grave' // 墓石（前＝墓石の正面）
  | 'wall' // 崩れた壁・家の壁ぎわ（前＝壁から離れる向き）
  | 'fallen' // 倒木
  | 'fork' // 道の分かれ目・道ばた（前＝道から離れる向き）
  | 'road' // 道（通り）の途中
  | 'water' // 水辺（前＝水から離れる向き）
  | 'tree' // 木の根元
  | 'rock' // 岩・崖の足元
  | 'field'; // 野の一点（古戦場など）

export interface Anchor {
  kind: AnchorKind;
  x: number;
  y: number;
  /** アンカーの前の向き（ラジアン）。 */
  dir: number;
  /** アンカーそのものの大きさ（この内側には物を置かない）。 */
  r: number;
  /** どの場所のアンカーか（なければ -1）。 */
  site: number;
}

// ---- 偏り（よくある・たまに・まれ） ----

export type Rarity = 'common' | 'uncommon' | 'rare';
/** よくある物・たまにある物・まれな物の重み（§15 の 2）。 */
export const RARITY_W: Record<Rarity, number> = { common: 6, uncommon: 2.4, rare: 0.6 };

/**
 * 重みつきのシャッフルバッグ（§15 の 4）。重みで引くが、一度引いた札は、ほかの引ける札を引き終わるまで出さない。
 * 引ける札がなければ（条件に合う札が尽きたら）袋を戻す。
 */
export class WeightedBag<T> {
  private used = new Set<T>();
  constructor(private rng: Rng) {}
  /** 重み w(札) > 0 の札から一つ引く。引ける物がなければ null。 */
  draw(items: readonly T[], w: (t: T) => number): T | null {
    let pool = items.filter((t) => w(t) > 0);
    if (!pool.length) return null;
    let fresh = pool.filter((t) => !this.used.has(t));
    if (!fresh.length) {
      for (const t of pool) this.used.delete(t);
      fresh = pool;
    }
    pool = fresh;
    let sum = 0;
    for (const t of pool) sum += w(t);
    let r = this.rng.range(0, sum);
    for (const t of pool) {
      r -= w(t);
      if (r <= 0) {
        this.used.add(t);
        return t;
      }
    }
    const t = pool[pool.length - 1];
    this.used.add(t);
    return t;
  }
}

// ---- 場面の設計図 ----

/** アンカーとの関係：前（正面の扇）・後ろ・脇（左右）・壁ぎわ（アンカーの体に沿って）・まわり（どの向きでも）。 */
export type Relation = 'front' | 'behind' | 'beside' | 'wall' | 'around';

export interface Part<I extends string = string> {
  item: I;
  rel: Relation;
  /** アンカーの縁からの距離の幅。 */
  d: [number, number];
  /** 置く数の幅。 */
  n: [number, number];
  /** 置けなくても場面を成り立たせるか（飾りの部品）。既定は置けなければ場面ごとやめる。 */
  optional?: boolean;
  /**
   * 一つあたり、置き場をランダムに試す回数（既定 12）。置ける所が狭い大事な部品（建物）は多く試す
   * （少ないと、空いた所があっても、引いた乱数が悪ければ置かれず、世界のほかの所の変化で乱数列がずれるたびに置ける・置けないが入れ替わった）。
   */
  tries?: number;
}

export interface Blueprint<I extends string = string, C = unknown> {
  id: string;
  rarity: Rarity;
  /** 寄せられるアンカーの種類。 */
  anchors: readonly AnchorKind[];
  parts: readonly Part<I>[];
  /** 置いた場面のまわりで、細かい物を置かない半径。 */
  clear: number;
  /** その場所の歴史と土地から見た、置きやすさの倍率（0 なら置かない）。 */
  fit?: (ctx: C) => number;
}

export interface Placed<I extends string = string> {
  item: I;
  x: number;
  y: number;
  /** 置いた物の向き（アンカーの向きから決める）。 */
  rot: number;
}

/**
 * 設計図をアンカーに組ごと置く。ok(x, y, item) が false の所には置かない（通り道・水・ほかの物の上など）。
 * 置けない部品があれば（optional の部品を除き）場面ごとやめて null を返す。
 */
export function placeBlueprint<I extends string>(bp: Blueprint<I, never>, a: Anchor, rng: Rng, ok: (x: number, y: number, item: I) => boolean): Placed<I>[] | null {
  const out: Placed<I>[] = [];
  const taken = (x: number, y: number) => out.some((p) => Math.abs(p.x - x) < 4 && Math.abs(p.y - y) < 4);
  for (const part of bp.parts) {
    const n = rng.int(part.n[0], part.n[1]);
    let placed = 0;
    for (let t = 0; t < n * (part.tries ?? 12) && placed < n; t++) {
      const d = a.r + rng.range(part.d[0], part.d[1]);
      let ang: number;
      switch (part.rel) {
        case 'front': ang = a.dir + rng.range(-0.55, 0.55); break;
        case 'behind': ang = a.dir + Math.PI + rng.range(-0.55, 0.55); break;
        case 'beside': ang = a.dir + (rng.chance(0.5) ? 1 : -1) * (Math.PI / 2 + rng.range(-0.35, 0.35)); break;
        case 'wall': {
          // 壁に沿って：アンカーの前の向きに直角の向きへずらし、壁のすぐ外に。
          const along = rng.range(-1, 1) * (a.r + part.d[1]);
          const tx = -Math.sin(a.dir), ty = Math.cos(a.dir);
          const off = rng.range(part.d[0], part.d[1]);
          const x = a.x + Math.cos(a.dir) * (a.r * 0.4 + off) + tx * along, y = a.y + Math.sin(a.dir) * (a.r * 0.4 + off) + ty * along;
          if (!taken(x, y) && ok(x, y, part.item)) {
            out.push({ item: part.item, x, y, rot: a.dir + rng.range(-0.3, 0.3) });
            placed++;
          }
          continue;
        }
        default: ang = rng.range(0, Math.PI * 2);
      }
      const x = a.x + Math.cos(ang) * d, y = a.y + Math.sin(ang) * d;
      if (taken(x, y) || !ok(x, y, part.item)) continue;
      out.push({ item: part.item, x, y, rot: ang + rng.range(-0.6, 0.6) });
      placed++;
    }
    if (placed < Math.min(n, part.n[0]) && !part.optional) return null;
  }
  return out;
}

// ---- 密度の地図 ----

/** 原因の層：その所での濃さ（0〜1）と重み。 */
export interface Layer {
  at(x: number, y: number): number;
  w: number;
}

/** 大きなうねり：数十〜百単位で、濃い所と何もない所を作る。lo 以下は 0、hi 以上は 1。 */
export interface Swell {
  scale: number;
  seed: number;
  lo: number;
  hi: number;
}

/** 0〜1 になめらかに変換する。 */
export function smooth(lo: number, hi: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

export function swellAt(s: Swell, x: number, y: number): number {
  const v = valueNoise(x / s.scale, y / s.scale, s.seed) * 0.65 + valueNoise(x / (s.scale * 0.4), y / (s.scale * 0.4), s.seed + 17) * 0.35;
  return smooth(s.lo, s.hi, v);
}

/**
 * 原因の層を重ねた密度。base はどこにでもある薄さ、層は足し合わせ（1 で頭打ち）、
 * うねりを掛け、空ける所（clear が true）は 0。
 */
export function density(x: number, y: number, base: number, layers: readonly Layer[], swell: Swell | null, clear?: (x: number, y: number) => boolean): number {
  if (clear && clear(x, y)) return 0;
  let v = base;
  for (const l of layers) v += l.at(x, y) * l.w;
  if (v <= 0) return 0;
  if (v > 1) v = 1;
  return swell ? v * swellAt(swell, x, y) : v;
}

/** 距離から濃さを作る層の形：d0 以内で 1、d1 で 0。 */
export function near(d: number, d0: number, d1: number): number {
  return d <= d0 ? 1 : d >= d1 ? 0 : 1 - (d - d0) / (d1 - d0);
}

// ---- 群れの広がり ----

export interface Growth {
  /** 一歩の長さ。 */
  step: number;
  /** 最初の世代で広がる確率。 */
  p0: number;
  /** 世代ごとに確率に掛ける数。 */
  decay: number;
  /** 世代の数の上限。 */
  gens: number;
  /** 一つの点から試す枝の数。 */
  branch: number;
  /** 群れの物の数の上限。 */
  max: number;
}

export interface Grown {
  x: number;
  y: number;
  /** 何世代目か（0 がシード点）。 */
  gen: number;
}

/**
 * シード点 (x, y) から群れを広げる（Brogue の地形の広がりの方式）。真ん中が濃く、縁がまばらになる。
 * ok(x, y) が false の所へは広がらない。物どうしは step の半分より近づけない。
 */
export function growCluster(rng: Rng, x: number, y: number, g: Growth, ok: (x: number, y: number) => boolean): Grown[] {
  const out: Grown[] = [];
  if (!ok(x, y)) return out;
  out.push({ x, y, gen: 0 });
  let front: Grown[] = [out[0]];
  let p = g.p0;
  const min2 = (g.step * 0.5) ** 2;
  for (let gen = 1; gen <= g.gens && front.length && out.length < g.max; gen++) {
    const next: Grown[] = [];
    for (const f of front) {
      for (let b = 0; b < g.branch && out.length < g.max; b++) {
        if (!rng.chance(p)) continue;
        const a = rng.range(0, Math.PI * 2), d = g.step * rng.range(0.7, 1.3);
        const nx = f.x + Math.cos(a) * d, ny = f.y + Math.sin(a) * d;
        if (out.some((o) => (o.x - nx) ** 2 + (o.y - ny) ** 2 < min2)) continue;
        if (!ok(nx, ny)) continue;
        const c = { x: nx, y: ny, gen };
        out.push(c);
        next.push(c);
      }
    }
    front = next;
    p *= g.decay;
  }
  return out;
}

// ---- 焦点のまわりを空ける・物ごとの間隔 ----

/**
 * 点と半径の集まりを、粗いマスで引けるように持つ。焦点のまわりを空ける時と、
 * 物ごとに近くへほかを置かない範囲（Horizon Zero Dawn の植生の方式）を守る時に使う。
 */
export class Clearing {
  private bins = new Map<number, number[]>();
  private pts: number[] = []; // x, y, r の並び
  constructor(private cell = 64) {}
  private key(cx: number, cy: number): number {
    return (cx + 1024) * 4096 + (cy + 1024);
  }
  add(x: number, y: number, r: number): void {
    const i = this.pts.length;
    this.pts.push(x, y, r);
    const c = this.cell;
    for (let cy = Math.floor((y - r) / c); cy <= Math.floor((y + r) / c); cy++)
      for (let cx = Math.floor((x - r) / c); cx <= Math.floor((x + r) / c); cx++) {
        const k = this.key(cx, cy);
        let b = this.bins.get(k);
        if (!b) this.bins.set(k, (b = []));
        b.push(i);
      }
  }
  /** (x, y) が、どれかの点の半径（＋m）の内側か。 */
  has(x: number, y: number, m = 0): boolean {
    const c = this.cell;
    if (m <= 0) {
      const b = this.bins.get(this.key(Math.floor(x / c), Math.floor(y / c)));
      if (!b) return false;
      for (const i of b) {
        const dx = x - this.pts[i], dy = y - this.pts[i + 1], r = this.pts[i + 2];
        if (dx * dx + dy * dy < r * r) return true;
      }
      return false;
    }
    for (let cy = Math.floor((y - m) / c); cy <= Math.floor((y + m) / c); cy++)
      for (let cx = Math.floor((x - m) / c); cx <= Math.floor((x + m) / c); cx++) {
        const b = this.bins.get(this.key(cx, cy));
        if (!b) continue;
        for (const i of b) {
          const dx = x - this.pts[i], dy = y - this.pts[i + 1], r = this.pts[i + 2] + m;
          if (dx * dx + dy * dy < r * r) return true;
        }
      }
    return false;
  }
  get size(): number {
    return this.pts.length / 3;
  }
}

// ---- 線（通り・道）の近さ ----

export interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

/** 点から線分までの距離。 */
export function segDistance(x: number, y: number, s: Seg): number {
  const dx = s.bx - s.ax, dy = s.by - s.ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / l2)) : 0;
  return hypot(x - (s.ax + dx * t), y - (s.ay + dy * t));
}
