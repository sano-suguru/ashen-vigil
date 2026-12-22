// 動く物を、前の歩と今の歩の間の位置で描く（設計書 §12）。
// ゲームは 1/60 秒ずつ進むので、画面の更新とずれると、進まないフレームと二歩進むフレームが混ざり、fps が足りていても動きがガタつく。
// 描く間だけ Game の位置を間の値に差し替え、描き終えたら元に戻す。影・灯り・名札・カメラのどれも同じ位置を読むので、互いにずれない。
// 決まりの計算（Game.update）は差し替えた値を見ない。
import type { Fx, Game } from '../game/game';
import type { Aloft } from '../game/watch';

/** 一歩でこれより遠くへ動いた物は、歩いたのではなく移された（瞬間移動・目覚めた所へ移るなど）とみて、間を補わない（世界の長さ）。 */
export const TWEEN_JUMP = 16;

type Spot = { x: number; y: number };

export class Tween {
  private game: Game | null = null;
  private spots: Spot[] = [];
  private fx: Fx[] = [];
  private climbs: Aloft[] = [];
  /** 前の歩の値（spots は x・y の順）。 */
  private spotWas: number[] = [];
  private fxWas: number[] = [];
  private climbWas: number[] = [];
  /** 差し替える前の、今の歩の値。 */
  private spotNow: number[] = [];
  private fxNow: number[] = [];
  private climbNow: number[] = [];
  private shown = false;

  /** 一歩進める直前に呼び、動く物の位置を覚える。 */
  before(g: Game): void {
    this.game = g;
    this.spots.length = this.fx.length = this.climbs.length = 0;
    this.spotWas.length = this.fxWas.length = this.climbWas.length = 0;
    this.add(g.body);
    for (const r of g.residents) this.add(r);
    for (const n of g.npcs) this.add(n);
    for (const u of g.undead) {
      this.add(u);
      if (u.segs) for (const p of u.segs) this.add(p); // 長虫の胴の節
    }
    for (const a of g.animals) this.add(a);
    for (const c of g.corpses) this.add(c); // 運ばれている亡骸
    for (const e of g.watchPerch.values()) {
      this.add(e.at);
      this.add(e.perch); // 登り切った主人公は、上を歩く位置をここに持つ（body.ts）
      this.climbs.push(e);
      this.climbWas.push(e.h);
    }
    for (const f of g.fx) { this.fx.push(f); this.fxWas.push(f.t); } // 飛ぶ矢や石の位置は、経った秒から決まる
  }

  private add(o: Spot): void {
    this.spots.push(o);
    this.spotWas.push(o.x, o.y);
  }

  /** 覚えた位置を捨てる（早送りなど、before を呼ばずにゲームが進んだ時）。 */
  clear(): void {
    this.game = null;
  }

  /** 前の歩から今の歩へ k（0〜1）だけ進んだ位置に差し替えて draw を呼び、元に戻す。 */
  draw(g: Game, k: number, draw: () => void): void {
    if (this.game !== g || k >= 1 || this.shown) { draw(); return; }
    this.show(Math.max(0, k));
    try {
      draw();
    } finally {
      this.restore();
    }
  }

  private show(k: number): void {
    const { spots, spotWas, spotNow, fx, fxWas, fxNow, climbs, climbWas, climbNow } = this;
    // 同じ物を二度数えていても値が狂わないよう、今の値をすべて控えてから差し替える。
    for (let i = 0; i < spots.length; i++) { spotNow[i * 2] = spots[i].x; spotNow[i * 2 + 1] = spots[i].y; }
    for (let i = 0; i < fx.length; i++) fxNow[i] = fx[i].t;
    for (let i = 0; i < climbs.length; i++) climbNow[i] = climbs[i].h;
    this.shown = true;
    for (let i = 0; i < spots.length; i++) {
      const x = spotNow[i * 2], y = spotNow[i * 2 + 1], dx = x - spotWas[i * 2], dy = y - spotWas[i * 2 + 1];
      if ((dx === 0 && dy === 0) || dx * dx + dy * dy > TWEEN_JUMP * TWEEN_JUMP) continue;
      spots[i].x = x - dx * (1 - k);
      spots[i].y = y - dy * (1 - k);
    }
    for (let i = 0; i < fx.length; i++) fx[i].t = fxWas[i] + (fxNow[i] - fxWas[i]) * k;
    for (let i = 0; i < climbs.length; i++) climbs[i].h = climbWas[i] + (climbNow[i] - climbWas[i]) * k;
  }

  private restore(): void {
    const { spots, spotNow, fx, fxNow, climbs, climbNow } = this;
    for (let i = 0; i < spots.length; i++) { spots[i].x = spotNow[i * 2]; spots[i].y = spotNow[i * 2 + 1]; }
    for (let i = 0; i < fx.length; i++) fx[i].t = fxNow[i];
    for (let i = 0; i < climbs.length; i++) climbs[i].h = climbNow[i];
    this.shown = false;
  }
}
