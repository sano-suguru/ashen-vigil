// 更新（毎秒 60 回）と画面の描き直しの間をならす：直前の更新からの位置の間を取って描き、描き終えたら戻す。規則の値は変えない。
import type { Game } from './game/game';
interface P { x: number; y: number; z: number }
const JUMP = 46;
export class Smooth {
  private was = new Map<object, P>();
  private now: { o: P; x: number; y: number; z: number }[] = [];
  private *all(g: Game): Generator<P> { yield g.hero; yield* g.foes; yield* g.shots; yield* g.allies as unknown as P[]; }
  /** 更新の直前に呼ぶ。 */
  mark(g: Game): void { this.was.clear(); for (const o of this.all(g)) this.was.set(o, { x: o.x, y: o.y, z: o.z ?? 0 }); }
  /** k は直前の更新から次の更新までの進み（0〜1）。 */
  apply(g: Game, k: number): void {
    this.now.length = 0;
    for (const o of this.all(g)) {
      const w = this.was.get(o); if (!w || Math.abs(w.x - o.x) > JUMP || Math.abs(w.y - o.y) > JUMP) continue;
      this.now.push({ o, x: o.x, y: o.y, z: o.z });
      o.x = w.x + (o.x - w.x) * k; o.y = w.y + (o.y - w.y) * k; if (o.z !== undefined) o.z = w.z + (o.z - w.z) * k;
    }
  }
  restore(): void { for (const q of this.now) { q.o.x = q.x; q.o.y = q.y; if (q.z !== undefined) q.o.z = q.z; } this.now.length = 0; }
}
