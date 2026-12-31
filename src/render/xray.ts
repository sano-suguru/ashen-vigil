// 手前の物に隠れた人物の見せ方：主人公の形を手前の物から半ば抜き、ほかの者は暗い下地の上に姿そのものを淡く透かす。
// 赤い塗りや輪郭だけで示すと、屋根や壁の模様に見える。姿の色と形が見えれば、何がどこにいるか迷わない。
// 主人公は、手前の敵（大きな主や、押し寄せる群れ）に覆われた時も透かす。敵の体を抜くと、主の構えが欠けて読めなくなる。
import { figures, masks, type Tile } from './atlas';
import { boundsOf, canHide } from './opaque';
import { edgeRegion } from './brush';
import type { Post } from './post';
import type { Scene } from './scene';
import type { Baked } from './stack';

export const XRAY_HERO = 'rgb(150,190,220)', XRAY_ALLY = 'rgb(220,206,170)', XRAY_FOE = 'rgb(186,200,214)';
// 透かした敵の縁は、主人公より目立たせない。壁の裏に大群が並ぶ夜は、縁の明るさの順に目が動く。
const EDGE_HERO = 0.9, EDGE = 0.4, PLATE = 0.62, BODY = 0.8, NIGHT_DIM = 0.45, FADE_PX = 9, FADE = 0.72, VEIL = 0.1;

export interface Fig { src: Tile; tint: string; hero: boolean; alpha: number; lean: number; by: number; x0: number; y0: number; x1: number; y1: number; hit: boolean; /** 隠れた割合の目安。 */ hid: number; /** 手前の体に隠れた割合の目安。 */ hidBy: number; bury: number[] | null; owner: object | null }
interface Occ { b: Baked; x0: number; y0: number; x1: number; y1: number; upto: number; lean: number; by: number; cut: number[] | null }
interface Patch {
  p: Fig; occ: Occ[]; alpha: number;
  ox: number; oy: number; w: number; h: number; u: number; v: number;
}
// 大群でも透かし用の画像を人数分抱えない。1024 四方を超える時は前から描いて使い直す。
const SIDE = 1024;
export interface Part { src: Tile; dx: number; dy: number; dw: number; dh: number; lean: number; by: number }

const sprites = new WeakMap<Tile, Map<string, Tile>>();
const cuts = new WeakMap<Tile, { fade: Tile; solid: Tile }>();

/** 姿の輪郭と、透かした姿。主人公は抜いた所から姿が見えるので縁だけにする。 */
function outline(src: Tile, col: string, edgeOnly: boolean): Tile {
  let m = sprites.get(src);
  if (!m) sprites.set(src, (m = new Map()));
  const key = `${col}/${edgeOnly ? 'e' : 'f'}`;
  let c = m.get(key);
  if (c?.touch()) return c;
  const W = src.width + 2, H = src.height + 2, shape = masks.allocate(W, H), edge = masks.allocate(W, H);
  shape.paint((x) => { src.draw(x, 1, 1); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H); });
  edge.paint((x) => { for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) shape.draw(x, ox, oy); x.globalCompositeOperation = 'destination-out'; shape.draw(x, 0, 0); });
  const plate = masks.allocate(W, H); plate.paint((x) => { shape.draw(x, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0b0a0c'; x.fillRect(0, 0, W, H); });
  c = masks.allocate(W, H);
  c.paint((x) => { if (!edgeOnly) { x.globalAlpha = PLATE; plate.draw(x, 0, 0); x.globalAlpha = BODY; src.draw(x, 1, 1); } x.globalAlpha = col === XRAY_HERO ? EDGE_HERO : EDGE; edge.draw(x, 0, 0); });
  m.set(key, c);
  return c;
}

/**
 * 主人公の形の抜き型。fade は色のテクスチャに使い、縁から外へ行くほど弱く抜く（すぐ元の濃さに戻ると、主人公を貼り付けたように見える）。
 * solid は法線マップに使い、混ぜずにすっかり抜く。
 */
function heroCut(src: Tile): { fade: Tile; solid: Tile } {
  let c = cuts.get(src);
  if (c?.fade.touch() && c.solid.touch()) return c;
  const sw = src.width, sh = src.height, M = FADE_PX + 2, W = sw + 2 * M, H = sh + 2 * M, d = new Float32Array(W * H).fill(Infinity), R2 = Math.SQRT2;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (src.opaque(y * sw + x)) d[(y + M) * W + x + M] = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 1);
    if (y > 0) { v = Math.min(v, d[i - W] + 1); if (x > 0) v = Math.min(v, d[i - W - 1] + R2); if (x < W - 1) v = Math.min(v, d[i - W + 1] + R2); }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let v = d[i];
    if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
    if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + R2); if (x > 0) v = Math.min(v, d[i + W - 1] + R2); }
    d[i] = v;
  }
  const fade = masks.allocate(W, H), solid = masks.allocate(W, H), fi = fade.image(), si = solid.image();
  for (let i = 0; i < W * H; i++) {
    const k = d[i], near = k < 1.5;
    fi.data[i * 4 + 3] = Math.round(255 * (near ? 1 - VEIL : k < FADE_PX + 1 ? FADE * (1 - (k - 1) / FADE_PX) : 0));
    si.data[i * 4 + 3] = near ? 255 : 0;
  }
  fade.put(fi); solid.put(si);
  c = { fade, solid };
  cuts.set(src, c);
  return c;
}

let circle: Tile | undefined;
/** 足を置く印は、壁の全体を消さずに輪郭の少し外までを透かす。主人公と同じぼかしを一枚使う。 */
function floorMask(): Tile {
  if (circle?.touch()) return circle;
  const n = 32;
  // heroCut が読む画素の有無を持つのは人物の面。仕上げた抜き型だけを masks へ移す。
  circle = figures.allocate(n, n);
  const img = circle.image();
  for (let i = 0; i < n*n; i++) {
    const x = i%n - (n-1)*0.5, y = Math.floor(i/n) - (n-1)*0.5;
    if (x*x + y*y < n*n/4) img.data[i*4 + 3] = 255;
  }
  circle.put(img);
  return circle;
}

export class Xray {
  private figs: Fig[] = [];
  get figures(): readonly Fig[] { return this.figs; }
  private occs: Occ[] = [];
  /** 主人公より手前に立つ体。 */
  private front: Fig[] = [];
  private back: Fig[] = [];
  private hero: Fig | null = null;
  parts: Part[] = [];
  /** いま描いている人物と、前のコマで体のおおかたが物に隠れていた人物。 */
  owner: object | null = null;
  veiled = new Set<object>();
  constructor(private post: Post) {}

  begin(): void { this.figs.length = this.occs.length = this.parts.length = this.front.length = this.back.length = 0; this.hero = null; }

  figure(src: Tile, tint: string, hero: boolean, alpha: number, dx: number, dy: number, dw: number, dh: number, bury: number[] | null, lean: number, by: number): void {
    const px = dw / src.width, py = dh / src.height, p: Fig = { src, tint, hero, alpha, lean, by, x0: dx - px, y0: dy - py, x1: dx + dw + px, y1: dy + dh + py, hit: bury != null, hid: 0, hidBy: 0, bury, owner: this.owner }, h = this.hero;
    this.figs.push(p);
    if (hero) {
      this.hero = p; this.front.length = this.back.length = 0;
      for (const q of this.figs) {
        if (q.tint === XRAY_FOE && q.x0 < p.x1 && q.y0 < p.y1 && q.x1 > p.x0 && q.y1 > p.y0) this.back.push(q);
      }
    } else if (h) {
      const w = Math.min(h.x1, p.x1) - Math.max(h.x0, p.x0), v = Math.min(h.y1, p.y1) - Math.max(h.y0, p.y0);
      if (w > 0 && v > 0) { h.hidBy += (w * v) / ((h.x1 - h.x0) * (h.y1 - h.y0)); this.front.push(p); }
    }
  }

  /** この物は、ここまでに描いた人物だけを隠す。 */
  occlude(b: Baked, dx: number, dy: number, dw: number, dh: number, lean: number, by: number, cut: number[] | null): void {
    const top = lean * (by - dy), lx = dx + Math.min(0, top), rx = dx + dw + Math.max(0, top);
    let bot = dy + dh, hit = false;
    if (cut) { let low = -Infinity; for (let i = 1; i < cut.length; i += 2) if (cut[i] > low) low = cut[i]; if (low < bot) bot = low; }
    for (const p of this.figs) { if (p.x0 >= rx || p.x1 <= lx || p.y0 >= bot || p.y1 <= dy) continue; p.hit = hit = true; p.hid += ((Math.min(p.x1, rx) - Math.max(p.x0, lx)) * (Math.min(p.y1, bot) - Math.max(p.y0, dy))) / ((p.x1 - p.x0) * (p.y1 - p.y0)); }
    if (hit) this.occs.push({ b, x0: dx, y0: dy, x1: dx + dw, y1: dy + dh, upto: this.figs.length, lean, by, cut });
  }

  /** 隠れた所の輪郭を、ポストプロセスの後に重ねる。 */
  end(o: Scene, dk: number): void {
    const { figs, occs } = this;
    this.veiled.clear(); for (const p of figs) if (p.hid > 0.4 && p.owner) this.veiled.add(p.owner);
    const night = 1 - NIGHT_DIM * dk;
    const batch: Patch[] = [];
    let u = 0, v = 0, width = 0, height = 0;
    const flush = () => {
      if (!batch.length) return;
      this.sheet(o, batch, width, height);
      u = v = width = height = batch.length = 0;
    };
    if (occs.length || figs.some((p) => p.bury)) figs.forEach((p, i) => {
      if (!p.hit) return;
      let ox = Math.floor(p.x0), oy = Math.floor(p.y0), W = Math.ceil(p.x1) - ox, H = Math.ceil(p.y1) - oy;
      if (ox + W < 0 || oy + H < 0 || ox > o.canvas.width || oy > o.canvas.height) return;
      const alpha = (p.hero ? 1 : night) * p.alpha * (p.hero && !p.bury ? Math.min(1, Math.max(0, (p.hid - 0.35) / 0.35)) : 1);
      if (!alpha) return;
      const occ: Occ[] = [];
      for (const q of occs) {
        const top = q.lean * (q.by - q.y0);
        if (q.upto <= i || q.x0 + Math.min(0, top) >= p.x1 || q.x1 + Math.max(0, top) <= p.x0 || q.y0 >= p.y1 || q.y1 <= p.y0) continue;
        occ.push(q);
      }
      if (!p.bury && !occ.length) return;
      if (!p.bury && !occ.some(q => q.cut) && W <= SIDE && H <= SIDE) {
        // 地形の切り口はピクセルの被覆率で混ぜるので、斜面では元の座標を保つ。
        // ほかは大きく振る武器の余白を取り、影に使った範囲の四方に輪郭の 1px だけ残す。
        const [l, t, r, b] = boundsOf(p.src);
        if (l === r) return;
        const px = (p.x1 - p.x0) / (p.src.width + 2), py = (p.y1 - p.y0) / (p.src.height + 2);
        const x0 = Math.floor(p.x0 + l * px), y0 = Math.floor(p.y0 + t * py);
        const x1 = Math.ceil(p.x0 + (r + 2) * px), y1 = Math.ceil(p.y0 + (b + 2) * py);
        // 体が反っている間は、逆の傾きを掛ける原点を移すと境目で 1px ずれる。
        if (!p.lean) { ox = x0; oy = y0; W = x1 - x0; H = y1 - y0; }
        const patch = { x0, x1, y0, y1, lean: p.lean, by: p.by };
        let count = 0;
        for (const q of occ) if (canHide(q, patch)) occ[count++] = q;
        if (!count) return;
        occ.length = count;
        if (u + W > SIDE) { u = 0; v = height; }
        if (v + H > SIDE) flush();
        batch.push({ p, occ, alpha, ox, oy, w: W, h: H, u, v });
        u += W; width = Math.max(width, u); height = Math.max(height, v + H);
        return;
      }
      // 足元を斜面が横切る所では地形の切り口を個別に抜く。重なり順を保つため、奥の分は先に送る。
      flush();
      const tmp = this.post.scratch('xray', W, H), x = this.post.work;
      x.begin(tmp);
      if (p.lean) x.transform(1, 0, p.lean, 1, p.lean * (oy - p.by), 0);
      for (const q of occ) {
        if (q.cut) { x.save(); x.clip(edgeRegion(q.cut, -1e5, -ox, -oy)); }
        if (q.lean) { x.save(); x.transform(1, 0, -q.lean, 1, q.lean * (q.by - oy), 0); }
        q.b.color.draw(x, q.b.sx, q.b.sy, q.b.sw, q.b.sh, q.x0 - ox, q.y0 - oy, q.x1 - q.x0, q.y1 - q.y0);
        if (q.lean) x.restore();
        if (q.cut) x.restore();
      }
      if (p.bury) { x.fillStyle = '#000'; x.fill(edgeRegion(p.bury, 1e5, -ox, -oy)); }
      if (p.lean) x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'source-in';
      outline(p.src, p.tint, p.hero).draw(x, p.x0 - ox, p.y0 - oy, p.x1 - p.x0, p.y1 - p.y0);
      x.globalCompositeOperation = 'source-over';
      o.globalAlpha = alpha;
      x.flush();
      this.overlay(o, tmp.tex, p, ox, oy, W, H); o.flush();
    });
    flush();
    // 障害物越しの敵で主人公を再び覆わないよう、人同士の重なりは最後に扱う。
    const p = this.hero;
    if (p) {
      if (this.back.length) this.unbury(o, p, this.back, true, 0.78);
      // 大盾の裏へ完全に潜ってから透かすと、攻撃が始まった瞬間の足の位置を見失う。
      const k = Math.min(1, Math.max(0, (p.hidBy - 0.25) / 0.38));
      if (k) this.unbury(o, p, this.front, false, (0.8 + 0.2 * night) * k);
    }
    o.globalAlpha = 1;
  }

  /** 手前の物だけでマスクを作り、全員の輪郭を一度に抜いてから、奥の人から順に戻す。 */
  private sheet(o: Scene, batch: Patch[], width: number, height: number): void {
    const tmp = this.post.scratch('xray-sheet', width, height), x = this.post.work;
    x.begin(tmp);
    for (const { p, occ, ox, oy, w, h, u, v } of batch) {
      for (const q of occ) {
        const b = q.b;
        // 足を支点にした被弾時の反りを戻し、木は風で動いた分だけ傾ける。
        const shift = p.lean * (oy - p.by) + q.lean * (q.by - oy);
        x.setTransform(1, 0, p.lean - q.lean, 1, shift, 0);
        x.silhouette(b.color.gpu!.tex!, b.sx, b.sy, b.sw, b.sh,
          q.x0 - ox, q.y0 - oy, q.x1 - q.x0, q.y1 - q.y0, u, v, w, h);
      }
    }
    x.globalCompositeOperation = 'source-in';
    for (const { p, ox, oy, u, v, w, h } of batch) {
      x.setTransform(1, 0, 0, 1, u, v);
      const m = outline(p.src, p.tint, p.hero);
      x.outlinePatch(m.normal.tex!, m.sx, m.sy, m.width, m.height, p.x0 - ox, p.y0 - oy, p.x1 - p.x0, p.y1 - p.y0, w, h);
    }
    x.globalCompositeOperation = 'source-over';
    for (const { p, ox, oy, w, h, u, v, alpha } of batch) {
      o.globalAlpha = alpha;
      this.overlay(o, tmp.tex, p, ox, oy, w, h, u, v);
    }
    o.flush();
  }

  // 被弾時には足を軸に体が反る。抜き型に逆の傾きを掛けておき、実際の姿と同じだけ傾けて重ねる。
  private overlay(o: Scene, tex: WebGLTexture, p: Fig, x: number, y: number, w: number, h: number, u = 0, v = 0): void {
    if (p.lean) { o.save(); o.transform(1, 0, -p.lean, 1, p.lean * p.by, 0); }
    o.image(tex, u, v, w, h, x, y, w, h);
    if (p.lean) o.restore();
  }

  /** 手前の体に覆われた所は姿を、背後の敵に溶け込む所は縁だけを出す。空いた床に縁を残さない。 */
  private unbury(o: Scene, p: Fig, others: Fig[], edgeOnly: boolean, opacity: number): void {
    const ox = Math.floor(p.x0), oy = Math.floor(p.y0), W = Math.ceil(p.x1) - ox, H = Math.ceil(p.y1) - oy;
    if (ox + W < 0 || oy + H < 0 || ox > o.canvas.width || oy > o.canvas.height) return;
    const tmp = this.post.scratch('xray', W, H), x = this.post.work;
    x.begin(tmp);
    if (p.lean) x.transform(1, 0, p.lean, 1, p.lean * (oy - p.by), 0);
    for (const q of others) {
      const px = (q.x1 - q.x0) / (q.src.width + 2), py = (q.y1 - q.y0) / (q.src.height + 2);
      if (q.lean) { x.save(); x.transform(1, 0, -q.lean, 1, q.lean * (q.by - oy), 0); }
      x.globalAlpha = q.alpha;
      q.src.draw(x, q.x0 + px - ox, q.y0 + py - oy, q.src.width * px, q.src.height * py);
      if (q.lean) x.restore();
    }
    if (p.lean) x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-in';
    outline(p.src, p.tint, edgeOnly).draw(x, p.x0 - ox, p.y0 - oy, p.x1 - p.x0, p.y1 - p.y0);
    x.globalCompositeOperation = 'source-over';
    x.flush();
    o.globalAlpha = p.alpha * opacity;
    this.overlay(o, tmp.tex, p, ox, oy, W, H); o.flush();
  }

  revealFloor(x: number, y: number, rx: number, ry: number): void {
    this.parts.push({ src: floorMask(), dx: x-rx, dy: y-ry, dw: rx*2, dh: ry*2, lean: 0, by: y });
  }

  covers(dx: number, dy: number, dw: number, dh: number, lean: number, by: number): boolean {
    const top = lean * (by - dy), lx = dx + Math.min(0, top), rx = dx + dw + Math.max(0, top);
    for (const p of this.parts) {
      const mx = ((FADE_PX + 2) * p.dw) / p.src.width, my = ((FADE_PX + 2) * p.dh) / p.src.height;
      if (p.dx - mx < rx && p.dx + p.dw + mx > lx && p.dy - my < dy + dh && p.dy + p.dh + my > dy) return true;
    }
    return false;
  }

  /** 画像から主人公の形を抜いて描く。 */
  holed(b: Baked, dx: number, dy: number, dw: number, dh: number, alpha: number, lean: number, by: number, out: Scene | 'normal'): void {
    const ox = Math.floor(dx), oy = Math.floor(dy), W = Math.ceil(dx + dw) - ox, H = Math.ceil(dy + dh) - oy, normal = out === 'normal';
    if (W <= 0 || H <= 0 || (normal && alpha < 0.5)) return;
    this.post.scene.flush(); // 一時の描き先を広げると前の画像が捨てられるので、先に送る
    const tmp = this.post.scratch('hole', W, H), c = this.post.work, M = FADE_PX + 2;
    c.begin(tmp);
    if (normal) c.fillRect(dx - ox, dy - oy, dw, dh); else { c.globalAlpha = alpha; b.color.draw(c, b.sx, b.sy, b.sw, b.sh, dx - ox, dy - oy, dw, dh); c.globalAlpha = 1; }
    c.globalCompositeOperation = 'destination-out';
    c.setTransform(1, 0, lean, 1, -lean * by - ox, -oy);
    for (const p of this.parts) {
      const px = p.dw / p.src.width, py = p.dh / p.src.height, cut = heroCut(p.src);
      if (p.lean) { c.save(); c.transform(1, 0, -p.lean, 1, p.lean * p.by, 0); }
      (normal ? cut.solid : cut.fade).draw(c, p.dx - M * px, p.dy - M * py, p.dw + 2 * M * px, p.dh + 2 * M * py);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.flush();
    if (normal) this.post.surfaces.draw(b, dx, dy, dw, dh, 'normal', undefined, 1, tmp);
    else out.image(tmp.tex, 0, 0, W, H, ox, oy, W, H);
  }
}
