import type { Scene } from './scene';
// 川を流れてくる物（設計書 §48「季節」）：秋は岸の広葉樹から落ちた葉、増水の間は岸から流された枝。
// 画面に映る川の近くだけ、数を限って毎フレーム動かす（地面のテクスチャに焼き込むと動かせないため）。
// 枝は岸の流木と同じボクセルモデルで描く（線で描くと、ドットの世界の中で一本だけ別の絵柄になる）。描くのは renderer に頼み、
// ここは位置と向きだけを持つ（Node のテストで実行するため、画像を焼く処理を参照しない）。
//
// 流れ方は場所から決める（§15）：瀬と狭い所で速く、曲がりの内で遅く、曲がりの外へ寄せられる。
// 曲がりの内と合流の角の淀みに入ると、しばらく回りながら留まる。岸に触れると引っかかり、流れに押されて向きを変えてから離れる。
// 速さは慣性で追いつくので、止まった後はゆっくり流れに乗る。どの留まりも時間で終わり、上限の数を塞がない。
// 新しい物は画面の外（上流と画面の縁の先）に足し、流れて入ってくる。画面ごと切り替わった時だけ、画面の中にもすぐ並べる。
import type { World } from '../world/world';
import type { Camera } from './camera';
import { riverLooks } from './shore';
import { FLOW_PX as FLOW_PX_ } from './post';
import { CELL, GRID_W, GRID_H } from '../game/constants';
// 毎フレーム物ごとに使うので、import した値をローカル変数にコピーする。
const FLOW_PX = FLOW_PX_;

/** 一度に流す葉と枝の数の上限。 */
const LEAF_MAX = 70, BRANCH_MAX = 6;
/** 葉の落ちる木を数える、川の点のまわりの広さ（川幅の外へ）。 */
const SOURCE_REACH = 34;
/** 上流で落ちた葉が、下流へ一点進むごとに残る割合（沈む・岸に寄って止まる分）。 */
const CARRY = 0.985;
/** 多さ（運ばれてきた葉の量 1 の点あたりの数）。枝は葉の量によらず、森の岸に少し多い。 */
const LEAF_DENSITY = 1, BRANCH_DENSITY = 0.04;
/** 現れてから見えきるまでと、消える時に薄れきるまでの秒。 */
const FADE = 1.5;
/** 一フレームに足す数の上限。 */
const SPAWN_MAX = 6;
/** 受け取った範囲（view）のうち、縁からこの幅は画面の外として扱う（新しい物はここに足し、画面の中には湧かせない）。 */
export const EDGE = 100;
/** 受け取った範囲からこれだけ出たら捨てる（足す所より外。足した物をすぐ捨てない）。 */
const CULL = 40;
/** 速さが流れに追いつくまでの秒（枝は重く、葉は軽い）。 */
const TAU_BRANCH = 1.4, TAU_LEAF = 0.5;
/** 曲がりの外へ寄せられる強さ（流れの速さ 1 で、一秒に川幅の割合）。 */
const OUTWARD = 0.35;
/** 岸と淀みに捕まる一秒あたりの割合（遅い所ほど捕まる）。 */
const CATCH_BANK = 0.5, CATCH_EDDY = 0.35;
/** 角度の刻み（stack.ts の ANGLE_STEPS）と、刻みを変えるまでの余り（境目でスプライトが行き来しない）。 */
const STEPS = 16, STEP = (Math.PI * 2) / STEPS, HYST = 0.15;
const LEAF_COLORS = ['#d07a2c', '#e2a436', '#b84a24', '#9a6a30', '#d8b048'];
/** 流れる枝のモデル：driftwood の 3〜5（art/scatter.ts。0〜2 は岸に打ち上がった流木）。 */
const BRANCH_VARIANT0 = 3, BRANCH_VARIANTS = 3;

interface Item {
  ri: number;
  /** 川の点の番号（小数で点の間）。 */
  t: number;
  /** 流れを横切る位置（-1..1。川幅の半分に掛ける）。 */
  off: number;
  branch: boolean;
  color: string;
  variant: number;
  /** 世界の中の向きと、回る速さ（ラジアン／秒）。 */
  head: number;
  spin: number;
  /** 流れに沿った今の速さ（ワールド単位／秒）。 */
  vel: number;
  /** 捕まっている残りの秒（0 は流れている）。eddy は淀み（回る）、でなければ岸。 */
  hold: number;
  eddy: boolean;
  /** 淀みの中を回る位相。 */
  phase: number;
  /** 離れてから、また捕まるまでの秒。 */
  cool: number;
  /** 揺れの位相（物ごとに違う）。 */
  seed: number;
  /** 描いている角度の刻み（-1 はまだ描いていない）。 */
  shown: number;
  age: number;
  /** 消え始めてからの秒（消えていない時は -1）。 */
  gone: number;
}

interface Load {
  /** 川の点ごとの、運ばれてきた葉の量（0..1）。 */
  leaves: Float32Array[];
  /** 川の点ごとの、すぐ岸の葉の落ちる木の多さ（0..1。葉が画面の中の水面に落ちる所）。 */
  fall: Float32Array[];
  /** 湖の中の点（流れがなく、葉は沈む）。 */
  lake: Uint8Array[];
}

/** 位置と向きの受け渡し（毎フレーム物を作らない）。 */
export interface Where { x: number; y: number; /** 流れの向き（ラジアン）。 */ dir: number; /** 流れの向きの単位ベクトル。 */ fx: number; fy: number }

/** 描く側（renderer）が枝のモデルを描く関数。angle は画面に焼く向き（カメラの角を足した値）。 */
export type DrawBranch = (variant: number, x: number, y: number, angle: number, alpha: number) => void;

const wrap = (a: number): number => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

/** 16 方向の境目で絵が行き来しないよう、今の向きを少し過ぎるまで保つ。 */
function branchStep(shown: number, angle: number): number {
  if (shown >= 0 && Math.abs(wrap(angle - shown * STEP)) <= STEP * (0.5 + HYST)) return shown;
  return ((Math.round(angle / STEP) % STEPS) + STEPS) % STEPS;
}

/** 画面の四角 b が、前の四角 a と半分も重ならないか（画面ごと切り替わった）。 */
function jumped(a: readonly number[], b: readonly number[]): boolean {
  const ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return (ox > 0 && oy > 0 ? ox * oy : 0) < (b[2] - b[0]) * (b[3] - b[1]) * 0.5;
}

export class Drift {
  constructor(private readonly random = Math.random) {}

  /** 岸の木が伐られても日が替わるまで葉の量は変わらないので、数えた時の分布も残す。 */
  motion() {
    return structuredClone({ items: this.items, inner: this.inner, ring: this.ring, load: this.load, loadDay: this.loadDay,
      visLeaf: this.visLeaf, visN: this.visN, visT: this.visT, screen: this.screen, before: this.before,
      now: this.now, waking: this.waking });
  }

  resume(state: ReturnType<Drift['motion']>, world: World): void {
    Object.assign(this, structuredClone(state));
    this.loadWorld = state.loadDay >= 0 ? world : null;
  }

  private items: Item[] = [];
  private load: Load | null = null;
  private loadWorld: World | null = null;
  private loadDay = -1;
  /** 受け取った範囲の中の川の点（川・点の番号の組）を、画面の中（inner）と外の縁（ring）に分けて並べたもの。 */
  private inner: number[] = [];
  private ring: number[] = [];
  private visLeaf = 0;
  private visN = 0;
  private visT = 0;
  /**
   * 画面の中の四角（x0, y0, x1, y1。x1 < x0 はまだない）と、前に数えた時のそれ（足した物がそこへ出ないように）。
   * 画面ごと切り替わったかは、川の点ではなく画面の四角の動きで見る（川が縁から入ってきただけの時を切り替えと見ない）。
   */
  private screen = [0, 0, -1, -1];
  private before = [0, 0, -1, -1];
  /** このフレームの画面の中の四角（数え直しは時々なので、動いている画面に足す物は、毎フレームこれで確かめる）。 */
  private now = [0, 0, -1, -1];
  /** 流れていない間を挟んで、流れ始めたところ（画面ごと切り替わったとは見ない）。 */
  private waking = false;
  private readonly at: Where = { x: 0, y: 0, dir: 0, fx: 1, fy: 0 };

  /**
   * 流れを進め、足りなければ足す。leaves は秋（葉が流れる）、branches は増水の間（枝が流れる）。
   * day が変わると、葉の落ちる木を数え直す（伐られた木からは落ちない）。
   */
  update(world: World, dt: number, view: { x0: number; y0: number; x1: number; y1: number }, leaves: boolean, branches: boolean, day: number): void {
    const items = this.items;
    // 世界が変わったら、前の世界の川の番号で流れていた物は捨てる。
    if (this.loadWorld !== world) { items.length = 0; this.inner.length = 0; this.ring.length = 0; this.screen[2] = this.screen[0] - 1; this.waking = false; this.loadDay = -1; }
    if (!leaves && !branches && !items.length) {
      // 流れていない間に保持していた画面は破棄する。次に流れ始めた時は画面の外から流れ込ませる（目の前の水面に一度に湧かせない）。
      if (this.screen[2] >= this.screen[0]) { this.screen[2] = this.screen[0] - 1; this.waking = true; }
      return;
    }
    if (this.loadWorld !== world || this.loadDay !== day) { this.load = this.build(world); this.loadWorld = world; this.loadDay = day; this.visT = 0; }
    const load = this.load!, flood = world.riverMode === 'flood', at = this.at, L = riverLooks(world);
    const cur = this.now;
    cur[0] = view.x0 + EDGE; cur[1] = view.y0 + EDGE; cur[2] = view.x1 - EDGE; cur[3] = view.y1 - EDGE;
    for (let n = items.length - 1; n >= 0; n--) {
      const it = items[n], pts = world.rivers[it.ri].pts;
      it.age += dt;
      if (it.gone >= 0) it.gone += dt;
      const i = Math.floor(it.t);
      if ((!(it.branch ? branches : leaves) || i >= pts.length - 2 || load.lake[it.ri][i]) && it.gone < 0) it.gone = 0;
      if (it.gone >= FADE) { items[n] = items[items.length - 1]; items.pop(); continue; }
      if (i < pts.length - 2) this.step(world, L, it, dt, flood);
      this.where(world, it, at);
      if (at.x < view.x0 - CULL || at.x > view.x1 + CULL || at.y < view.y0 - CULL || at.y > view.y1 + CULL) { items[n] = items[items.length - 1]; items.pop(); }
    }
    // 範囲の中の点を数え直す（毎フレームではなく、ときどき）。画面が飛んだ時は、そのフレームのうちに数え直して並べる。
    this.visT -= dt;
    if (this.screen[2] >= this.screen[0] && jumped(this.screen, cur)) this.visT = 0;
    let cut = false;
    if (this.visT <= 0) {
      this.visT = 0.5;
      cut = this.survey(world, view);
    }
    if (!this.inner.length && !this.ring.length) return;
    let nLeaf = 0, nBranch = 0;
    for (const it of items) if (it.gone < 0) { if (it.branch) nBranch++; else nLeaf++; }
    // 足す：葉は運ばれてきた葉の多い所ほど多く、枝は森の岸に少し多く（どこでも同じ数を散らさない。設計書 §15）。
    // ふだんは画面の外の縁に足して流れ込ませる。画面ごと切り替わった時は、画面の中にも見えきった姿ですぐ並べる。
    const leafWant = Math.min(LEAF_MAX, this.visLeaf * LEAF_DENSITY);
    const branchWant = Math.min(BRANCH_MAX, this.visN * BRANCH_DENSITY * (0.3 + Math.min(1, (this.visLeaf / Math.max(1, this.visN)) * 3)));
    if (cut) {
      if (leaves) for (let m = Math.ceil(leafWant - nLeaf); m > 0; m--) this.spawn(load, false, true);
      if (branches) for (let m = Math.round(branchWant - nBranch); m > 0; m--) this.spawn(load, true, true);
      return;
    }
    if (leaves) {
      for (let m = Math.min(SPAWN_MAX, leafWant - nLeaf); m > 0; m--) this.spawn(load, false, false);
      // 岸の木から、画面の中の水面に落ちる葉（薄く現れる）。
      if (nLeaf < leafWant && this.random() < dt * 0.6) this.drop(load);
    }
    if (branches && nBranch < branchWant) this.spawn(load, true, false);
  }

  /** 一つを dt 秒進める。 */
  private step(world: World, L: ReturnType<typeof riverLooks>, it: Item, dt: number, flood: boolean): void {
    const lk = L.rivers[it.ri], bends = L.bends[it.ri], pts = world.rivers[it.ri].pts;
    const i = Math.floor(it.t), u = it.t - i, a = pts[i], b = pts[i + 1];
    const seg = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = a.w + (b.w - a.w) * u;
    const sp = lk.speed[i] + (lk.speed[i + 1] - lk.speed[i]) * u;
    const bk = bends[i] + (bends[i + 1] - bends[i]) * u;
    const v0 = FLOW_PX * Math.min(1, (0.08 + 0.92 * sp) * (flood ? 1.3 : 1));
    // 曲がりの内（off と曲がりが同じ向き）は遅く、外は速い。岸に寄るほど遅い。
    const inner = Math.max(-1, Math.min(1, (it.off * bk) / 0.55));
    let flow = v0 * (1 - 0.7 * it.off * it.off) * (inner > 0 ? 1 - 0.55 * inner : 1 - 0.25 * inner);
    if (it.cool > 0) it.cool -= dt;
    // 捕まる：岸に触れた所（遅い岸ほど。葦と澱みのある所）と、曲がりの内と合流の角の淀み。
    if (it.hold <= 0 && it.cool <= 0) {
      const ce = lk.ceddy[i] > 0.2 && it.off * lk.side[i] > 0.3;
      if (Math.abs(it.off) > 0.78 && this.random() < dt * CATCH_BANK * (1.2 - sp)) {
        it.hold = 1.5 + this.random() * 2.5; it.eddy = false;
      } else if (((inner > 0.45 && Math.abs(bk) > 0.25) || ce) && this.random() < dt * CATCH_EDDY * (1.2 - sp)) {
        it.hold = 3 + this.random() * 4; it.eddy = true; it.phase = 0;
      }
    }
    let spinTo: number;
    // 流れの横の速さの違いで回る（岸の側が遅いので、真ん中から離れるほど回る）。
    const shear = (0.7 * it.off * v0) / (0.9 * w + 1);
    if (it.hold > 0) {
      it.hold -= dt;
      if (it.eddy) {
        // 淀みの中を小さな輪を描いて回る（前へ後ろへ、岸へ真ん中へ）。
        it.phase += dt * 1.1;
        flow = v0 * 0.35 * Math.cos(it.phase) - v0 * 0.05;
        it.off += Math.sin(it.phase) * 0.12 * dt;
        spinTo = (bk > 0 ? 1 : -1) * (it.branch ? 0.6 : 1.4);
      } else {
        // 岸に引っかかる：流れに押されて、流れの向きへ回り込む。
        flow = 0;
        spinTo = -Math.sin(2 * wrap(it.head - this.dirAt(world, it))) * 0.9;
      }
      if (it.hold <= 0) { it.cool = 4 + this.random() * 5; it.off *= 0.9; }
    } else {
      // 曲がりの外へ寄せられ、速い所ほど波に揉まれて横へ揺れる。
      it.off += (-bk * OUTWARD * (v0 / FLOW_PX) + Math.sin(it.age * 0.9 + it.seed) * Math.sin(it.age * 0.37 + it.seed * 2) * 0.1 * (0.3 + sp)) * dt;
      // 細長い枝は速い流れで流れの向きに揃う（どちらの端が先でもよい）。
      const align = it.branch ? -Math.sin(2 * wrap(it.head - this.dirAt(world, it))) * 0.8 * sp : 0;
      spinTo = shear + align;
    }
    it.off = Math.max(-0.88, Math.min(0.88, it.off));
    it.spin += (spinTo - it.spin) * Math.min(1, dt * (it.branch ? 1.5 : 3));
    it.head = wrap(it.head + it.spin * dt);
    it.vel += (flow - it.vel) * Math.min(1, dt / (it.branch ? TAU_BRANCH : TAU_LEAF));
    it.t = Math.max(0, it.t + (it.vel * dt) / seg);
  }

  /** 点の間でなめらかにつないだ流れの向き（ラジアン）。 */
  private dirAt(world: World, it: Item): number {
    this.where(world, it, this.at);
    return this.at.dir;
  }

  /**
   * 物の位置と流れの向き。川の点を曲線（Catmull-Rom）でつなぎ、向きも点の間でなめらかに変える
   * （点ごとの折れ線のままだと、点をまたぐたびに向きと横の位置が跳ぶ）。
   */
  where(world: World, it: { ri: number; t: number; off: number }, o: Where): Where {
    const pts = world.rivers[it.ri].pts, n = pts.length;
    const i = Math.max(0, Math.min(n - 2, Math.floor(it.t))), u = Math.max(0, Math.min(1, it.t - i));
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const u2 = u * u, u3 = u2 * u;
    const cx = 0.5 * (2 * p1.x + (p2.x - p0.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (3 * p1.x - p0.x - 3 * p2.x + p3.x) * u3);
    const cy = 0.5 * (2 * p1.y + (p2.y - p0.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (3 * p1.y - p0.y - 3 * p2.y + p3.y) * u3);
    const dx = 0.5 * ((p2.x - p0.x) + 2 * (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u + 3 * (3 * p1.x - p0.x - 3 * p2.x + p3.x) * u2);
    const dy = 0.5 * ((p2.y - p0.y) + 2 * (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u + 3 * (3 * p1.y - p0.y - 3 * p2.y + p3.y) * u2);
    const l = Math.hypot(dx, dy) || 1, fx = dx / l, fy = dy / l;
    const o9 = it.off * (p1.w + (p2.w - p1.w) * u) * 0.9;
    o.x = cx - fy * o9; o.y = cy + fx * o9; o.fx = fx; o.fy = fy; o.dir = Math.atan2(fy, fx);
    return o;
  }

  /** 範囲の中の川の点を、画面の中と外の縁に分けて数え直す。画面ごと切り替わったら true。 */
  private survey(world: World, view: { x0: number; y0: number; x1: number; y1: number }): boolean {
    const inner = this.inner, ring = this.ring, load = this.load!;
    inner.length = 0; ring.length = 0; this.visLeaf = 0; this.visN = 0;
    const sx0 = view.x0 + EDGE, sy0 = view.y0 + EDGE, sx1 = view.x1 - EDGE, sy1 = view.y1 - EDGE;
    const scr = this.screen, bef = this.before;
    bef[0] = scr[0]; bef[1] = scr[1]; bef[2] = scr[2]; bef[3] = scr[3];
    scr[0] = sx0; scr[1] = sy0; scr[2] = sx1; scr[3] = sy1;
    // 前の画面と半分も重ならなければ、画面ごと切り替わった（遠くへ移った・読み込んだ・大きく引いた）。
    // 流れていない間を挟んで流れ始めた時は、前の画面を破棄しているが、切り替わったとは見ない。
    const cut = !this.waking && (bef[2] < bef[0] || jumped(bef, scr));
    this.waking = false;
    world.rivers.forEach((r, ri) => r.pts.forEach((p, i) => {
      if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1 || i >= r.pts.length - 2 || load.lake[ri][i]) return;
      this.visLeaf += load.leaves[ri][i];
      this.visN++;
      if (p.x >= sx0 && p.x <= sx1 && p.y >= sy0 && p.y <= sy1) inner.push(ri, i);
      else ring.push(ri, i);
    }));
    return cut;
  }

  /**
   * 一つ足す。葉は運ばれてきた葉の量で重みを付けて点を選び、枝は森の岸を多めに、どこでも。
   * anywhere でなければ画面の外の縁にだけ足す（画面の中に湧かせない）。anywhere の時は画面の中にも、見えきった姿で置く。
   */
  private spawn(load: Load, branch: boolean, anywhere: boolean): void {
    const ring = this.ring, inner = this.inner;
    const nr = ring.length / 2, nall = nr + (anywhere ? inner.length / 2 : 0);
    if (!nall) return;
    for (let tries = 0; tries < 8; tries++) {
      const j = Math.floor(this.random() * nall), list = j < nr ? ring : inner, k = (j < nr ? j : j - nr) * 2;
      const ri = list[k], i = list[k + 1], w = load.leaves[ri][i];
      if (this.random() >= (branch ? 0.3 + w : w)) continue;
      // 横へずらした位置で確かめる：ふだんは画面の中に、画面ごと切り替わった時はそれまで映っていた所に出さない
      // （引いて広く映した時に、見ていた水面へ一度に湧かせない）。
      const t = i + this.random(), off = (this.random() * 2 - 1) * 0.75, r = anywhere ? this.before : this.now;
      const p = this.where(this.loadWorld!, { ri, t, off }, this.at);
      if (p.x > r[0] && p.x < r[2] && p.y > r[1] && p.y < r[3]) continue;
      this.place(ri, t, off, branch, anywhere ? FADE : 0);
      return;
    }
  }

  /** 岸の木の多い、画面の中の点に葉を一枚落とす（落ちた所から流れ出す。薄く現れる）。 */
  private drop(load: Load): void {
    const inner = this.inner, n = inner.length / 2;
    if (!n) return;
    const j = Math.floor(this.random() * n) * 2, ri = inner[j], i = inner[j + 1];
    if (this.random() >= load.fall[ri][i]) return;
    // 木は岸にあるので、岸に寄った所へ落ちる。
    this.place(ri, i + this.random(), (this.random() < 0.5 ? -1 : 1) * (0.5 + this.random() * 0.35), false, 0);
  }

  /** 物を置く（age は現れてからの秒。FADE なら見えきった姿）。 */
  private place(ri: number, t: number, off: number, branch: boolean, age: number): Item {
    const it: Item = {
      ri, t, off, branch,
      color: LEAF_COLORS[Math.floor(this.random() * LEAF_COLORS.length)],
      variant: Math.floor(this.random() * BRANCH_VARIANTS),
      head: 0, spin: 0, vel: 0, hold: 0, eddy: false, phase: 0, cool: 0,
      seed: this.random() * 10, shown: -1, age, gone: -1,
    };
    // 枝は流れの向きから少しずれ、葉はどちらを向いてもよい。速さは流れに乗った所から始める（置いた所で止まって見えない）。
    if (this.loadWorld) {
      const w = this.where(this.loadWorld, it, this.at);
      it.head = w.dir + (this.random() - 0.5) * (branch ? 0.8 : 6);
      const lk = riverLooks(this.loadWorld).rivers[ri], i = Math.floor(t);
      it.vel = FLOW_PX * (0.08 + 0.92 * lk.speed[Math.min(i, lk.speed.length - 1)]) * (1 - 0.7 * off * off);
    }
    this.items.push(it);
    return it;
  }

  /** 川の点ごとに、岸の広葉樹の数から落ちる葉の量を求め、下流へ運ぶ（落ちた所より下流に多く流れる）。 */
  private build(world: World): Load {
    const leaves: Float32Array[] = [], fall: Float32Array[] = [], lake: Uint8Array[] = [];
    const wl = world.water.lake;
    for (const r of world.rivers) {
      const pts = r.pts, n = pts.length, lv = new Float32Array(n), fl = new Float32Array(n), lk = new Uint8Array(n);
      let carry = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i], R = p.w + SOURCE_REACH;
        const gx = Math.min(GRID_W - 1, Math.max(0, Math.floor(p.x / CELL))), gy = Math.min(GRID_H - 1, Math.max(0, Math.floor(p.y / CELL)));
        lk[i] = wl[gx + gy * GRID_W] >= 0 ? 1 : 0;
        let trees = 0;
        world.eachPropNear(p.x - R, p.y - R, p.x + R, p.y + R, (k) => {
          const q = world.props[k];
          if (q.kind === 'tree' && q.variant <= 2 && q.amount > 0 && !q.hidden && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < R * R) trees++;
        });
        carry = lk[i] ? 0 : Math.min(1, carry * CARRY + trees * 0.02);
        lv[i] = carry;
        fl[i] = lk[i] ? 0 : Math.min(1, trees * 0.08);
      }
      leaves.push(lv); fall.push(fl); lake.push(lk);
    }
    return { leaves, fall, lake };
  }

  /** 撮影では描かないコマでも枝の向きを追い、別の画角で試し撮りしても覚えた向きは変えない。 */
  faceBranches(angle: number): void {
    for (const it of this.items) if (it.branch && it.age > 0) it.shown = branchStep(it.shown, angle + it.head);
  }

  /** 地面の上に描く（地面の絵の後、人物より先）。枝は branch に頼んで模型で描き、葉は小さなドットで描く。 */
  draw(ctx: Scene, world: World, cam: Camera, branch: DrawBranch, fixed = false): void {
    const z = cam.zoom, px = Math.max(1, Math.round(z)), at = this.at;
    for (const it of this.items) {
      if (Math.floor(it.t) >= world.rivers[it.ri].pts.length - 1) continue;
      const k = Math.min(1, it.age / FADE) * (it.gone < 0 ? 1 : Math.max(0, 1 - it.gone / FADE));
      if (k <= 0) continue;
      this.where(world, it, at);
      const a = cam.angle + it.head;
      if (it.branch) {
        const shown = branchStep(it.shown, a);
        if (!(import.meta.env?.DEV && fixed)) it.shown = shown;
        branch(BRANCH_VARIANT0 + it.variant, at.x, at.y, shown * STEP, k);
        // 岸に引っかかっている間は、せき止められた水が上流の側で白く泡立つ。
        if (it.hold > 0 && !it.eddy && it.vel < 2 && cam.buried(at.x, at.y) <= 0.5) {
          const s = cam.toScreen(at.x - at.fx * 5, at.y - at.fy * 5, 0);
          ctx.globalAlpha = k * Math.min(1, it.hold) * 0.4;
          ctx.fillStyle = '#c4d2d8';
          const X = Math.round(s.x), Y = Math.round(s.y);
          ctx.fillRect(X - px, Y, px * 2, px);
          ctx.fillRect(X + px * 2, Y - px, px, px);
          ctx.globalAlpha = 1;
        }
      } else if (cam.buried(at.x, at.y) <= 0.5) {
        // 葉：3×2 ドットの小片と、光の当たった角。回るにつれて、縦横の向きが変わる（手前の持ち上がった台に隠れた葉は描かない）。
        ctx.globalAlpha = k;
        const s = cam.toScreen(at.x, at.y, 0);
        const flat = Math.abs(Math.cos(a)) > 0.5, X = Math.round(s.x), Y = Math.round(s.y);
        ctx.fillStyle = it.color;
        ctx.fillRect(X, Y, flat ? px * 3 : px * 2, flat ? px * 2 : px * 3);
        ctx.fillStyle = 'rgba(255,236,190,0.45)';
        ctx.fillRect(X, Y, px, px);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** いま流れている数（テストと計測用）。 */
  get count(): number { return this.items.length; }
}
