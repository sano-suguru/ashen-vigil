// カメラ：見下ろしの位置・向き（45° 刻み）・寄せ具合。ワールドと画面の座標を行き来する。
import { clamp, lerp } from '../core/math';
import { SQ as SQ_ } from './stack';
// 台に隠れる所をたどるループで使うので、ローカル変数にコピーする（Vitest が import した値をプロパティ参照に変換して遅くならないように）。
const SQ = SQ_;

/** 隠れる高さを測る時に、カメラの方へたどる刻み（ワールドの単位）。 */
const BURY_STEP = 3;
/** 隠れる所の上の端を測る列の数（物の幅を何等分するか）。 */
const BURY_COLS = 6;
/** 騎士の背丈（単位）。寄せ具合の目安にする。 */
const KNIGHT_TALL = 30;
/** 寄せ具合：騎士の背丈が画面の高さに占める割合の標準・下限・上限と、ホイール 1 目盛りの変化。 */
export const FRAME_STD = 0.098, FRAME_MIN = 0.07, FRAME_MAX = 0.13;
const FRAME_WHEEL = 0.0075;
/**
 * 見張り台・石壁の上に登っている間の寄せ具合。射手の目で、矢の届く所とその先から来る群れを見渡せるよう、自動で引く。
 * ホイールで決めた寄せ具合は変えず、それより引いた所まで寄せ具合を移す（降りれば戻る）。LIFT_RATE は移る速さ。
 */
export const FRAME_PERCH = 0.075;
const LIFT_RATE = 2.5;
/** カメラが目当てに合わせる残り（ワールドの単位）。いちばん寄せても画面の 0.02 ピクセルほど。 */
const SETTLE = 0.002;
/** 画面の点に投影される地面を探す時の、高さの刻み（ワールドの単位）。崖の壁（幅 6）の高さの変わりより細かく。 */
const TO_WORLD_STEP = 2;

/**
 * カメラが止まる向きの、世界の軸からのずれ（ラジアン）。止まる向きはこれに 45° の倍数を足した所。
 * 刻みの半分ずらすのは、軸に沿って真横から見ると建物の壁が一面しか見えず、軸から 45° だと二面が同じ幅に並び、どちらも平たく見えるため。
 */
export const CAM_BASE = Math.PI / 8;

export class Camera {
  x = 0;
  y = 0;
  /** 0..7（45° 刻み）。 */
  rotIndex = 0;
  /** 向きの基準のずれ（ラジアン）。rotIndex 0 の時に見る向き。 */
  readonly base = CAM_BASE;
  angle = this.base;
  /** 1 単位を何 CSS ピクセルで描くか。frame とウィンドウの高さから fit で決める。 */
  zoom = 2.6;
  /** 騎士の背丈が画面の高さに占める割合。ホイールで FRAME_MIN〜FRAME_MAX。 */
  frame = FRAME_STD;
  w = 800;
  h = 600;
  /** 高い所に登って引いている度合い 0..1。 */
  lift = 0;
  /** 主人公が死んだ時に寄せる度合い（寄せ具合をこの割合だけ大きくする。src/game/deathmoment.ts）。ホイールで決めた寄せ具合は変えない。 */
  close = 0;
  /**
   * 地面の見た目の高さ（崖の高い側が持ち上がる。world/cliffs.ts の lift）。null なら地面は平ら。
   * 画面に投影する点は、どれもその場所の地面の高さだけ持ち上げる。
   */
  ground: ((x: number, y: number) => number) | null = null;
  /** 地面の見た目の高さの上限。 */
  liftMax = 0;
  /** 矩形 (x0, y0)〜(x1, y1) の中の地面の見た目の高さの上限（ground を超えない値）。null なら liftMax を使う。 */
  groundMax: ((x0: number, y0: number, x1: number, y1: number) => number) | null = null;
  /** 画面の真ん中に投影する地面の高さ（追う相手の足元の高さへ、位置と同じ速さで寄せる）。 */
  gz = 0;

  /** ウィンドウの高さ（CSS ピクセル）に合わせて寄せ具合を決め直す。高い所では引いた寄せ具合へ移る。 */
  fit(viewH: number): void {
    const f = this.frame + (Math.min(this.frame, FRAME_PERCH) - this.frame) * this.lift;
    this.zoom = (f * (1 + this.close) * viewH) / KNIGHT_TALL;
  }

  /** 高い所に登っているか（aloft）で、引いている度合いを滑らかに移す。 */
  liftTo(aloft: boolean, dt: number, viewH: number): void {
    const to = aloft ? 1 : 0;
    if (this.lift === to) return;
    const k = 1 - Math.exp(-dt * LIFT_RATE);
    this.lift += (to - this.lift) * k;
    if (Math.abs(to - this.lift) < 0.002) this.lift = to;
    this.fit(viewH);
  }

  /** 箱庭のぼかしの強さ 0..1：標準より引いた分だけ強くなり、いちばん引くと最大。標準とそれより寄せた時は 0（敵の見え方を優先する）。 */
  miniature(): number {
    return clamp((FRAME_STD - this.frame) / (FRAME_STD - FRAME_MIN), 0, 1);
  }

  /** 死んだ瞬間の寄せ（close）を移す。 */
  closeTo(close: number, viewH: number): void {
    if (this.close === close) return;
    this.close = close;
    this.fit(viewH);
  }

  /** ホイールで寄せ・引き（d > 0 で引く）。 */
  zoomBy(d: number, viewH: number): void {
    this.frame = clamp(this.frame - d * FRAME_WHEEL, FRAME_MIN, FRAME_MAX);
    this.fit(viewH);
  }

  /** rotIndex の向きの角度（回り終えた時の angle）。 */
  aim(): number {
    return (this.rotIndex * Math.PI) / 4 + this.base;
  }

  rotate(d: number): void {
    this.rotIndex = (this.rotIndex + d + 8) % 8;
  }

  /** 目当てへ一度に跳ぶ。見ている地面の高さ（gz）も合わせる（残すと、画面全体が上下へ滑って追いつく）。 */
  jump(x: number, y: number): void {
    this.x = x;
    this.y = y;
    if (this.ground) this.gz = this.ground(x, y);
  }

  update(dt: number, tx: number, ty: number): void {
    const k = 1 - Math.exp(-dt * 8);
    // 近づき切ったら合わせる（目に見えない差で動き続けると、画面の位置でキャッシュした画像を、止まっていても毎フレーム描き直す）。
    this.x = settle(this.x, tx, k);
    this.y = settle(this.y, ty, k);
    if (this.ground) this.gz = settle(this.gz, this.ground(tx, ty), k);
    const target = this.aim();
    let d = target - this.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.angle += d * (1 - Math.exp(-dt * 14));
    if (Math.abs(d) < 0.002) this.angle = target;
  }

  /** ワールド→画面。z は足元の地面からの高さ（地面の見た目の高さを足して投影する）。 */
  toScreen(x: number, y: number, z = 0): { x: number; y: number } {
    // 地面と同じ行列で足元を求める。ピクセルに丸める前の位置は印や文字でも使う。
    const m = this.projection();
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] - (z + this.groundAt(x, y)) * this.zoom };
  }

  /** (x, y) の地面の見た目の高さ（地面が平らなら 0）。 */
  groundAt(x: number, y: number): number {
    return this.ground ? this.ground(x, y) : 0;
  }

  /**
   * (x, y) に立つ物の、足元から手前の地面に隠れる高さ（ワールドの単位。0 は隠れない）。奥を向いた崖では、
   * 手前の持ち上がった台が、その向こうの低い所に立つ物の下の方を隠す。カメラの方へたどり、手前の地面の画面の高さが
   * 足元より上に来る分を測る。z は足元の地面からの高さ（橋の床の上など）。
   */
  buried(x: number, y: number, z = 0): number {
    const lift = this.ground;
    if (!lift) return 0;
    return this.hiddenAt(x, y, lift(x, y) + z);
  }

  /**
   * (x, y, z) に立つ物の、手前の地面に隠れる所の上の端を、画面の横に並べた点（x, y, x, y, …）で返す。隠れる所がなければ null。
   * 崖の縁は画面で斜めに走るので、一点で測って水平に切ると、縁と切り口が食い違う。物の幅（画面で左右 half）の何列かで測る。
   * 物は足元に縦に立つ板とみなし、どの列も足元の高さから測る。
   */
  buryEdge(x: number, y: number, z: number, half: number): number[] | null {
    const lift = this.ground;
    if (!lift) return null;
    const z0 = lift(x, y) + z;
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    // 物の幅とカメラの方へたどる道をまとめた所の地面がどこも足元より低ければ、どの列も隠れない（列ごとに確かめずに終える）。
    const room = this.liftMax - z0;
    if (room <= 0) return null;
    if (this.groundMax) {
      const hx = Math.abs(c * half) / this.zoom, hy = Math.abs(s * half) / this.zoom, rx = (s * room) / SQ, ry = (c * room) / SQ;
      const pad = BURY_STEP;
      if (this.groundMax(x - hx + Math.min(0, rx) - pad, y - hy + Math.min(0, ry) - pad, x + hx + Math.max(0, rx) + pad, y + hy + Math.max(0, ry) + pad) <= z0) return null;
    }
    const base = this.toScreen(x, y, z);
    const out: number[] = [];
    let any = false;
    for (let i = 0; i <= BURY_COLS; i++) {
      const u = (i / BURY_COLS * 2 - 1) * half;
      const h = this.hiddenAt(x + (c * u) / this.zoom, y - (s * u) / this.zoom, z0);
      if (h > 0.5) any = true;
      out.push(base.x + u, base.y - Math.max(0, h) * this.zoom);
    }
    return any ? out : null;
  }

  /** 高さ z0 の点から、カメラの方の地面がその点より上に投影される分（ワールドの単位）。粗くたどってから、いちばん高い所の前後を細かく見る。 */
  private hiddenAt(x: number, y: number, z0: number): number {
    const lift = this.ground!;
    let room = this.liftMax - z0;
    if (room <= 0) return 0;
    const s = Math.sin(this.angle), c = Math.cos(this.angle);
    // たどる道の上の地面がどこも足元より低ければ、隠す物はない。高い所までしか届かないので、たどる長さもそこまでに詰める。
    // ほとんどの物は崖から遠い平らな所に立つので、ここで終わる。
    if (this.groundMax) {
      const ex = x + (s * room) / SQ, ey = y + (c * room) / SQ;
      room = Math.min(room, this.groundMax(Math.min(x, ex) - BURY_STEP, Math.min(y, ey) - BURY_STEP, Math.max(x, ex) + BURY_STEP, Math.max(y, ey) + BURY_STEP) - z0); // 細かく見る所は、粗い道の先へ一刻み出る
      if (room <= 0) return 0;
    }
    let best = 0, bt = 0;
    for (let t = BURY_STEP; t * SQ < room; t += BURY_STEP) {
      const h = lift(x + s * t, y + c * t) - z0 - t * SQ;
      if (h > best) { best = h; bt = t; }
    }
    if (bt) for (let t = Math.max(0.5, bt - BURY_STEP); t <= bt + BURY_STEP; t += 0.5) {
      const h = lift(x + s * t, y + c * t) - z0 - t * SQ;
      if (h > best) best = h;
    }
    return best;
  }

  /**
   * 地面を平らとみなした時の画面の縦の位置。描く順（奥から手前）はこれで決める：持ち上げた位置で決めると、
   * 奥を向いた崖では、手前の台の上の物が、台の向こうの低い所の物より先に描かれてしまう。
   */
  flatY(x: number, y: number): number {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    return this.h / 2 + ((x - this.x) * s + (y - this.y) * c) * this.zoom * SQ;
  }

  /** 画面→ワールド（地面の上の点。地面の見た目の高さに合わせて、画面の点に投影される地面の点を探す）。 */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    let p = this.flatWorld(sx, sy);
    const lift = this.ground;
    if (!lift) return p;
    // 高さ L の地面がこの画面の点に投影されるなら、その地面の点は平らに投影した点から L の分だけ手前にある（at(L)）。
    // 地面の高さがちょうど L になる所が投影される点で、いくつもあれば、いちばん手前（L の大きい方）が見えている。
    // 崖の壁では高さが急に変わるので、点を直していく反復は台と足元の間を行き来して落ち着かない。上から順に探し、挟んで詰める。
    const at = (L: number) => this.flatWorld(sx, sy + (L - this.gz) * this.zoom);
    const f = (L: number) => { const q = at(L); return lift(q.x, q.y) - L; };
    let hi = this.liftMax;
    if (f(hi) >= 0) return at(hi);
    for (let lo = hi - TO_WORLD_STEP; ; lo -= TO_WORLD_STEP) {
      if (lo <= 0) lo = 0;
      if (f(lo) >= 0) {
        for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (f(m) >= 0) lo = m; else hi = m; }
        return at(lo);
      }
      if (lo === 0) return at(0);
      hi = lo;
    }
  }

  /** 画面→ワールド（真ん中の地面の高さの平らな地面とみなして）。 */
  private flatWorld(sx: number, sy: number): { x: number; y: number } {
    const rx = (sx - this.w / 2) / this.zoom, ry = (sy - this.h / 2) / (this.zoom * SQ);
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: this.x + rx * c + ry * s, y: this.y - rx * s + ry * c };
  }

  /** 画面上の方向ベクトルをワールドの方向へ。 */
  screenDirToWorld(dx: number, dy: number): { x: number; y: number } {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: dx * c + dy * s, y: -dx * s + dy * c };
  }

  matrix(): number[] { return this.projection().slice(); }

  private last?: { x: number; y: number; angle: number; z: number; w: number; h: number; gz: number; m: number[] };

  private projection(): number[] {
    const { x, y, angle, w, h } = this, gz = this.ground ? this.gz : 0;
    const p = this.last;
    if (p && p.x === x && p.y === y && p.angle === angle && p.z === this.zoom && p.w === w && p.h === h && p.gz === gz) return p.m;
    const c = Math.cos(this.angle), s = Math.sin(this.angle), z = this.zoom;
    const a = z * c, b = z * SQ * s, cc = -z * s, d = z * SQ * c;
    const e = this.w / 2 - (a * this.x + cc * this.y);
    const f = this.h / 2 - (b * this.x + d * this.y) + gz * z;
    const m = [a, b, cc, d, e, f];
    this.last = { x, y, angle, w, h, z, gz, m };
    return m;
  }

  /**
   * 見えている範囲（まわりに margin を足す）。地面の見た目の高さ L の所は、平らな地面の位置より (L − gz) だけ
   * 画面の上に投影されるので、高い地面は画面の下の外からも映り込み、真ん中より低い地面は画面の上の外からも映り込む。
   * その分は画面の下と上へだけ広げる（四方に広げると、画面の外の物まで描くことになる）。
   * x0〜y1 は、それを囲む世界の軸に沿った四角（格子を選ぶ時に使う）。カメラが斜めだと画面の外の隅を多く含むので、
   * 一つずつ確かめる物は inView で、回した画面そのもので選ぶ。
   */
  viewRect(margin = 80): ViewRect {
    const top = this.ground ? -Math.max(0, this.gz) * this.zoom : 0;
    const bot = this.h + (this.ground ? Math.max(0, this.liftMax - this.gz) * this.zoom : 0);
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    // 画面を回した向きで測った広がり（世界の単位）。横は真ん中から左右へ、縦は真ん中から上（負）と下（正）へ。
    const hx = this.w / 2 / this.zoom;
    const ry0 = (top - this.h / 2) / (this.zoom * SQ), ry1 = (bot - this.h / 2) / (this.zoom * SQ);
    // まわりに margin を足した回した範囲の四隅を世界へ戻した点の、中心からの広がり（flatWorld と同じ戻し方：x = rx·c + ry·s、y = −rx·s + ry·c）。
    // 囲む四角は、inView(v, x, y) が入れる所（m を足さない時）をすべて含む（四角で候補を拾ってから inView で選ぶ所が、隅の物を落とさないように）。
    const mx = hx + margin, m0 = ry0 - margin, m1 = ry1 + margin;
    const ex = mx * Math.abs(c), ey = mx * Math.abs(s);
    const xa = m0 * s, xb = m1 * s, ya = m0 * c, yb = m1 * c;
    return {
      x0: this.x - ex + Math.min(xa, xb), x1: this.x + ex + Math.max(xa, xb),
      y0: this.y - ey + Math.min(ya, yb), y1: this.y + ey + Math.max(ya, yb),
      cx: this.x, cy: this.y, c, s, hx: mx, ry0: m0, ry1: m1,
    };
  }
}

/** 見えている範囲。x0〜y1 は囲む軸の四角、残りは回した画面そのもの（inView が読む）。 */
export type ViewRect = {
  x0: number; y0: number; x1: number; y1: number;
  cx: number; cy: number; c: number; s: number; hx: number; ry0: number; ry1: number;
};

/** 世界の点 (x, y) が、回した画面の範囲（とそのまわり m）に入るか。 */
export function inView(v: ViewRect, x: number, y: number, m = 0): boolean {
  const dx = x - v.cx, dy = y - v.cy;
  const rx = dx * v.c - dy * v.s;
  if (rx <= -v.hx - m || rx >= v.hx + m) return false;
  const ry = dx * v.s + dy * v.c;
  return ry > v.ry0 - m && ry < v.ry1 + m;
}

/** a から b へ k だけ寄せる。残りが SETTLE より小さければ b にする。 */
function settle(a: number, b: number, k: number): number {
  return Math.abs(b - a) < SETTLE ? b : lerp(a, b, k);
}
