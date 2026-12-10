// 川を流れてくる物（設計書 §48「季節」）：秋は岸の広葉樹から落ちた葉、増水の間は岸から流された枝。
// 画面に映る川の近くだけ、数を限って毎フレーム描く（地面の絵に焼き込むと動かせないため）。
import type { World } from '../world/world';
import type { Camera } from './camera';
import { riverLooks } from './shore';
import { FLOW_PX } from './post';
import { CELL, GRID_W, GRID_H } from '../game/constants';

/** 一度に流す葉と枝の数の上限。 */
const LEAF_MAX = 70, BRANCH_MAX = 6;
/** 葉の落ちる木を数える、川の点のまわりの広さ（川幅の外へ）。 */
const SOURCE_REACH = 34;
/** 上流で落ちた葉が、下流へ一点進むごとに残る割合（沈む・岸に寄って止まる分）。 */
const CARRY = 0.985;
/** 葉の多さ（運ばれてきた葉の量 1 の点あたり、画面に見える葉の数）。 */
const LEAF_DENSITY = 1, BRANCH_DENSITY = 0.02;
/** 現れてから見えきるまでと、消える時に薄れきるまでの秒。 */
const FADE = 1.5;
/** 一フレームに足す数の上限。 */
const SPAWN_MAX = 6;
const LEAF_COLORS = ['#d07a2c', '#e2a436', '#b84a24', '#9a6a30', '#d8b048'];

interface Item {
  ri: number;
  /** 川の点の番号（小数で点の間）。 */
  t: number;
  /** 流れを横切る位置（-1..1。川幅の半分に掛ける）。 */
  off: number;
  branch: boolean;
  color: string;
  /** 向き（流れの向きからのずれ）と回る速さ。 */
  rot: number;
  spin: number;
  age: number;
  /** 消え始めてからの秒（消えていない時は -1）。 */
  gone: number;
}

interface Load {
  /** 川の点ごとの、運ばれてきた葉の量（0..1）。 */
  leaves: Float32Array[];
  /** 湖の中の点（流れがなく、葉は沈む）。 */
  lake: Uint8Array[];
}

export class Drift {
  private items: Item[] = [];
  private load: Load | null = null;
  private loadWorld: World | null = null;
  private loadDay = -1;
  /** 画面に映る川の点（川・点の番号の組を並べたもの）と、その葉の量の和。 */
  private vis: number[] = [];
  private visLeaf = 0;
  private visT = 0;

  /**
   * 流れを進め、足りなければ足す。leaves は秋（葉が流れる）、branches は増水の間（枝が流れる）。
   * day が変わると、葉の落ちる木を数え直す（伐られた木からは落ちない）。
   */
  update(world: World, dt: number, view: { x0: number; y0: number; x1: number; y1: number }, leaves: boolean, branches: boolean, day: number): void {
    const items = this.items;
    // 世界が変わったら、前の世界の川の番号で流れていた物は捨てる。
    if (this.loadWorld !== world) { items.length = 0; this.vis.length = 0; this.loadDay = -1; }
    if (!leaves && !branches && !items.length) return;
    if (this.loadWorld !== world || this.loadDay !== day) { this.load = this.build(world); this.loadWorld = world; this.loadDay = day; this.visT = 0; }
    const L = riverLooks(world), load = this.load!, flood = world.riverMode === 'flood';
    // 流す。
    for (let n = items.length - 1; n >= 0; n--) {
      const it = items[n], r = world.rivers[it.ri], pts = r.pts, i = Math.floor(it.t);
      it.age += dt;
      if (it.gone >= 0) it.gone += dt;
      const gone = (!(it.branch ? branches : leaves) || i >= pts.length - 1 || load.lake[it.ri][i]) && it.gone < 0;
      if (gone) it.gone = 0;
      if (it.gone >= FADE) { items[n] = items[items.length - 1]; items.pop(); continue; }
      if (i >= pts.length - 1) continue;
      const a = pts[i], b = pts[i + 1], seg = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const sp = Math.min(1, (0.08 + 0.92 * L.rivers[it.ri].speed[i]) * (flood ? 1.3 : 1));
      // 岸に寄るほど遅い（澱みに溜まる）。
      const v = FLOW_PX * sp * (1 - 0.7 * it.off * it.off);
      it.t += (v * dt) / seg;
      it.off = Math.max(-0.85, Math.min(0.85, it.off + Math.sin(it.age * 0.7 + it.rot * 5) * 0.02 * dt));
      it.rot += it.spin * dt * (0.3 + sp);
      const x = a.x, y = a.y;
      if (x < view.x0 - 60 || x > view.x1 + 60 || y < view.y0 - 60 || y > view.y1 + 60) { items[n] = items[items.length - 1]; items.pop(); }
    }
    // 画面に映る点を数え直す（毎フレームではなく、ときどき）。
    this.visT -= dt;
    if (this.visT <= 0) {
      this.visT = 0.5;
      const vis = this.vis; vis.length = 0; this.visLeaf = 0;
      world.rivers.forEach((r, ri) => r.pts.forEach((p, i) => {
        if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1 || i >= r.pts.length - 1 || load.lake[ri][i]) return;
        vis.push(ri, i);
        this.visLeaf += load.leaves[ri][i];
      }));
    }
    const vis = this.vis;
    if (!vis.length) return;
    let nLeaf = 0, nBranch = 0;
    for (const it of items) if (it.gone < 0) { if (it.branch) nBranch++; else nLeaf++; }
    // 足す：見える川の葉の量に合わせ、葉の多い所ほど多く足す（どこでも同じ数を散らさない。設計書 §15）。
    // 画面に入ったばかりで足りない時は、一度に何枚か足す（現れる時は薄く出るので、湧いて見えない）。
    if (leaves) for (let m = Math.min(SPAWN_MAX, Math.min(LEAF_MAX, this.visLeaf * LEAF_DENSITY) - nLeaf); m > 0; m--) this.spawn(load, false);
    if (branches && nBranch < Math.min(BRANCH_MAX, (vis.length / 2) * BRANCH_DENSITY * (0.3 + Math.min(1, this.visLeaf / (vis.length / 2) * 3)))) this.spawn(load, true);
  }

  private spawn(load: Load, branch: boolean): void {
    const vis = this.vis;
    // 葉は運ばれてきた葉の量で重みを付けて点を選ぶ。枝は森の岸を多めに、どこでも。
    let pick = -1;
    for (let tries = 0; tries < 8 && pick < 0; tries++) {
      const j = Math.floor(Math.random() * (vis.length / 2)) * 2, w = load.leaves[vis[j]][vis[j + 1]];
      if (Math.random() < (branch ? 0.3 + w : w)) pick = j;
    }
    if (pick < 0) return;
    const ri = vis[pick], i = vis[pick + 1];
    this.items.push({
      ri, t: i + Math.random(), off: (Math.random() * 2 - 1) * 0.8, branch,
      color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
      rot: (Math.random() - 0.5) * (branch ? 0.8 : 6), spin: (Math.random() - 0.5) * (branch ? 0.3 : 1.6),
      age: 0, gone: -1,
    });
  }

  /** 川の点ごとに、岸の広葉樹の数から落ちる葉の量を求め、下流へ運ぶ（落ちた所より下流に多く流れる）。 */
  private build(world: World): Load {
    const leaves: Float32Array[] = [], lake: Uint8Array[] = [];
    const wl = world.water.lake;
    for (const r of world.rivers) {
      const pts = r.pts, n = pts.length, lv = new Float32Array(n), lk = new Uint8Array(n);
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
      }
      leaves.push(lv); lake.push(lk);
    }
    return { leaves, lake };
  }

  /** 地面の上に描く（地面の絵の後、人物より先）。 */
  draw(ctx: CanvasRenderingContext2D, world: World, cam: Camera): void {
    const z = cam.zoom, px = Math.max(1, Math.round(z));
    for (const it of this.items) {
      const pts = world.rivers[it.ri].pts, i = Math.floor(it.t);
      if (i >= pts.length - 1) continue;
      const a = pts[i], b = pts[i + 1], u = it.t - i;
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      const w = a.w + (b.w - a.w) * u, o = it.off * w * 0.9;
      const x = a.x + dx * u + nx * o, y = a.y + dy * u + ny * o;
      const k = Math.min(1, it.age / FADE) * (it.gone < 0 ? 1 : Math.max(0, 1 - it.gone / FADE));
      if (k <= 0) continue;
      ctx.globalAlpha = k;
      const s = cam.toScreen(x, y, 0);
      if (it.branch) {
        // 枝：流れの向きに寝た細い棒と、脇に出た小枝。
        const ang = Math.atan2(dy, dx) + it.rot, len = 11, ca = Math.cos(ang), sa = Math.sin(ang);
        const e = cam.toScreen(x + ca * len, y + sa * len, 0), m = cam.toScreen(x + ca * len * 0.55 + -sa * 3, y + sa * len * 0.55 + ca * 3, 0);
        ctx.strokeStyle = '#8a7252'; ctx.lineWidth = px * 1.6;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke();
        ctx.lineWidth = px;
        const mid = cam.toScreen(x + ca * len * 0.4, y + sa * len * 0.4, 0);
        ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.lineTo(m.x, m.y); ctx.stroke();
      } else {
        // 葉：3×2 ドットの小片と、光の当たった角。回るにつれて、縦横の向きが変わる。
        const flat = Math.abs(Math.cos(it.rot)) > 0.5, X = Math.round(s.x), Y = Math.round(s.y);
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
