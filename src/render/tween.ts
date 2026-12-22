// 動く物を、前の歩と今の歩の間の位置で描く（設計書 §12）。
// ゲームは 1/60 秒ずつ進むので、画面の更新とずれると、進まないフレームと二歩進むフレームが混ざり、fps が足りていても動きがガタつく。
// 描く間だけ Game の位置を間の値に差し替え、描き終えたら元に戻す。影・灯り・名札・カメラのどれも同じ位置を読むので、互いにずれない。
// 決まりの計算（Game.update）は差し替えた値を見ない。
// 描画は Game を読むだけにする決まり（AGENTS.md）の例外で、差し替えは draw の間に限り、途中で投げても戻す。
// 描画の中で読んだ位置は間の値なので、Game に書き戻したり、次の歩の計算に使ったりしない。
import type { Game } from '../game/game';

/** 一歩でこれより遠くへ動いた物は、歩いたのではなく移された（瞬間移動・目覚めた所へ移るなど）とみて、間を補わない（世界の長さ）。 */
export const TWEEN_JUMP = 16;

type Spot = { x: number; y: number };
/** 位置のほかに補う値：効果の経った秒・登り降りの進み・飛ぶ高さ・跳ぶ残りの秒。 */
type NumKey = 't' | 'h' | 'fly' | 'hopT';
type Nums = { [K in NumKey]?: number };

export class Tween {
  private game: Game | null = null;
  private spots: Spot[] = [];
  private nums: Nums[] = [];
  private keys: NumKey[] = [];
  /** 前の歩の値（spots は x・y の順）。 */
  private spotWas: number[] = [];
  private numWas: number[] = [];
  /** 差し替える前の、今の歩の値。 */
  private spotNow: number[] = [];
  private numNow: number[] = [];
  private shown = false;

  /** 一歩進める直前に呼び、動く物の位置を覚える。 */
  before(g: Game): void {
    this.game = g;
    this.forget();
    this.add(g.body);
    for (const r of g.residents) this.add(r);
    for (const n of g.npcs) this.add(n);
    for (const u of g.undead) {
      this.add(u);
      if (u.segs) for (const p of u.segs) this.add(p); // 長虫の胴の節
      if (u.fly) this.addNum(u, 'fly', u.fly);
      if (u.hopT) this.addNum(u, 'hopT', u.hopT); // 跳び始めの一歩（0 から跳ぶ長さへ変わる）は補わない
    }
    for (const a of g.animals) this.add(a);
    for (const c of g.corpses) this.add(c); // 運ばれている亡骸
    for (const e of g.watchPerch.values()) {
      this.add(e.at);
      this.add(e.perch); // 登り切った主人公は、上を歩く位置をここに持つ（body.ts）
      this.addNum(e, 'h', e.h);
    }
    for (const f of g.fx) this.addNum(f, 't', f.t); // 飛ぶ矢や石の位置は、経った秒から決まる
  }

  private add(o: Spot): void {
    this.spots.push(o);
    this.spotWas.push(o.x, o.y);
  }

  private addNum(o: Nums, key: NumKey, was: number): void {
    this.nums.push(o);
    this.keys.push(key);
    this.numWas.push(was);
  }

  /** 覚えた位置を捨てる（早送りなど、before を呼ばずにゲームが進んだ時）。 */
  clear(): void {
    this.game = null;
    this.forget();
  }

  private forget(): void {
    this.spots.length = this.nums.length = this.keys.length = 0;
    this.spotWas.length = this.numWas.length = 0;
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
    const { spots, spotWas, spotNow, nums, keys, numWas, numNow } = this;
    // 同じ物を二度数えていても値が狂わないよう、今の値をすべて控えてから差し替える。
    for (let i = 0; i < spots.length; i++) { spotNow[i * 2] = spots[i].x; spotNow[i * 2 + 1] = spots[i].y; }
    for (let i = 0; i < nums.length; i++) numNow[i] = nums[i][keys[i]] ?? 0;
    this.shown = true;
    for (let i = 0; i < spots.length; i++) {
      const x = spotNow[i * 2], y = spotNow[i * 2 + 1], dx = x - spotWas[i * 2], dy = y - spotWas[i * 2 + 1];
      if ((dx === 0 && dy === 0) || dx * dx + dy * dy > TWEEN_JUMP * TWEEN_JUMP) continue;
      spots[i].x = x - dx * (1 - k);
      spots[i].y = y - dy * (1 - k);
    }
    for (let i = 0; i < nums.length; i++) nums[i][keys[i]] = numWas[i] + (numNow[i] - numWas[i]) * k;
  }

  private restore(): void {
    const { spots, spotNow, nums, keys, numNow } = this;
    for (let i = 0; i < spots.length; i++) { spots[i].x = spotNow[i * 2]; spots[i].y = spotNow[i * 2 + 1]; }
    for (let i = 0; i < nums.length; i++) nums[i][keys[i]] = numNow[i];
    this.shown = false;
  }
}
