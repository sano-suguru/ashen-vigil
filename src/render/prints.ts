// 雪の上の足跡（設計書 §50）。歩いた者の足元に小さなくぼみを残し、すぐに薄れて消える。描くだけの物で、ゲームの状態にも保存にも持たない。
// 雪のない所（地面の見える所・水・氷・橋）には残さない。どこに雪があるかは、地面を焼く時と同じ決まり（snow.ts）で見る。
import type { Camera } from './camera';

/** 一つの足跡が見えている秒数と、そのうち薄れていく秒数。 */
const LIFE = 2.6, FADE = 1.4;
/** 足跡の数の上限（多い時は古い物から捨てる）。 */
const MAX = 500;
/** 一歩の長さ（地面の単位）と、足の左右の開き。 */
const STRIDE = 4.5, SPREAD = 1.3;
/** 一フレームでこれより遠くへ動いた者は、歩いたのではなく移った（入れ替わり・扉を出た）とみて、そこまでの足跡を残さない。 */
const JUMP = 30;

type Print = { x: number; y: number; t: number; small: boolean };
type Step = { x: number; y: number; side: number };

/** 足跡を残す者：位置と、小さい足か（兎や鴉のような小さな獣）。 */
export type Walker = { key: object; x: number; y: number; small?: boolean };

export class SnowPrints {
  private prints: Print[] = [];
  private steps = new WeakMap<object, Step>();

  /** 今フレームの歩く者から足跡を足し、古い足跡を捨てる。snowAt は雪の厚さ（0 なら雪がない）。 */
  update(now: number, walkers: Iterable<Walker>, snowAt: (x: number, y: number) => number): void {
    const ps = this.prints;
    let drop = 0;
    while (drop < ps.length && now - ps[drop].t > LIFE) drop++;
    if (drop) ps.splice(0, drop);
    for (const w of walkers) {
      const s = this.steps.get(w.key);
      if (!s) { this.steps.set(w.key, { x: w.x, y: w.y, side: 1 }); continue; }
      const dx = w.x - s.x, dy = w.y - s.y, d = Math.hypot(dx, dy);
      if (d > JUMP) { s.x = w.x; s.y = w.y; continue; }
      const stride = w.small ? STRIDE * 0.5 : STRIDE;
      if (d < stride) continue;
      // 一フレームに何歩も進んだ時（重い画面）も、歩いた分だけ一歩ずつ置く。
      // 歩いた向きの左右へ交互にずらす（一列の点ではなく、二本の足の並びに見えるように）。
      const ux = dx / d, uy = dy / d, spread = w.small ? SPREAD * 0.5 : SPREAD;
      const n = Math.floor(d / stride);
      for (let i = 1; i <= n; i++) {
        const fx = s.x + ux * stride * i, fy = s.y + uy * stride * i, sp = spread * s.side;
        s.side = -s.side;
        const px = fx - uy * sp, py = fy + ux * sp;
        if (snowAt(px, py) > 0.2) ps.push({ x: px, y: py, t: now, small: !!w.small });
      }
      s.x += ux * stride * n; s.y += uy * stride * n;
    }
    if (ps.length > MAX) ps.splice(0, ps.length - MAX);
  }

  /** 描く（地面の上、人物より下）。足跡は地面のドットを単位にした点で描く。 */
  draw(ctx: CanvasRenderingContext2D, cam: Camera, now: number, view: { x0: number; y0: number; x1: number; y1: number }): void {
    const ps = this.prints;
    if (!ps.length) return;
    const px = Math.max(1, Math.round(cam.zoom));
    for (const p of ps) {
      if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) continue;
      const age = now - p.t, a = age < LIFE - FADE ? 1 : Math.max(0, (LIFE - age) / FADE);
      if (a <= 0) continue;
      const s = cam.toScreen(p.x, p.y, 0);
      const x = Math.round(s.x / px) * px, y = Math.round(s.y / px) * px;
      // くぼみの陰（青みがかった灰）と、その下の縁のわずかな明るさ。
      const w = p.small ? px : px * 2, h = p.small ? px : px * 2;
      ctx.fillStyle = `rgba(96,108,134,${0.8 * a})`;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = `rgba(226,232,240,${0.35 * a})`;
      ctx.fillRect(x, y + h, w, px);
    }
  }
}
