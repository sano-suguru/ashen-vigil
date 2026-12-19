// シミュレーションとエフェクトは 60 Hz で更新し、出力フレームだけを描画する。描画用の乱数はゲームから分離する。
import { Rng } from '../core/rng';
import type { Game } from '../game/game';
import { STEP } from '../game/play-step';
import { burntTowns } from '../render/burnt';
import type { FrameControl, Renderer } from '../render/renderer';
import { bakeCount } from '../render/stack';
import type { World } from '../world/world';

// 空・建物の窓・火の粉には撮影用の時刻を使う。攻撃や手当てのアニメーションにはゲーム内時刻を使う。
function withLight<T>(g: Game, t: number, work: () => T): T {
  const clock = g.clock;
  if (t === clock.t) return work();
  g.clock = { day: clock.day, t, actionT: clock.t };
  try { return work(); }
  finally { g.clock = clock; }
}

// 地面チャンクのベイク（ground.ts の ChunkBake）に使う可変データを比較する。地形と水はチェックポイント間で共有する。
// 土台の変更は Ground.setPads が、積雪量・建物の影・熱源の変更は Ground.setSnow が検出する。
function changes(w: World): string {
  return JSON.stringify([w.blights, w.blightSafe, w.scorches, burntTowns(w), w.cliffs.levels, w.props.filter(p => p.kind === 'cliff')]);
}

export function sameGround(old: World, next: World): boolean {
  if (old === next) return old.groundDirty.length === 0;
  if (old.groundDirty.length || old.seed !== next.seed || old.terrain !== next.terrain || old.water !== next.water || old.holy !== next.holy ||
      old.riverMode !== next.riverMode || old.ground.length !== next.ground.length) return false;
  for (let i = 0; i < old.ground.length; i++) if (old.ground[i] !== next.ground[i]) return false;
  return changes(old) === changes(next);
}

export class CaptureDraw {
  private world?: World;
  private readonly rng = new Rng(1);
  private readonly control: FrameControl = { random: () => this.rng.next(), reuseGround: false };

  constructor(private readonly renderer: Renderer) {}

  reset(g: Game, resume?: (next: Game) => void): void {
    this.control.reuseGround = !!this.world && !!this.renderer.ground?.count && sameGround(this.world, g.world);
    this.world = g.world;
    this.renderer.setWorld(g, this.control);
    if (!this.control.step) throw new Error('撮影は開発用ビルドで実行してください');
    resume?.(g);
  }

  /** 同じ撮影セッションでエフェクトを復元できるように状態を保存する。GPU リソースは含めない。 */
  save(): (next: Game) => void {
    return this.control.save!();
  }

  step(g: Game, tick: number, displayTime = g.clock.t): void {
    this.rng.state = g.world.seed ^ Math.imul(tick + 1, 0x9e3779b1);
    const clock = g.clock.t;
    withLight(g, displayTime, () => this.control.step!(tick * STEP, tick ? STEP : 0, clock));
  }

  frame(g: Game, tick: number, displayTime = g.clock.t) {
    return withLight(g, displayTime, () => this.render(g, tick));
  }

  private render(g: Game, tick: number) {
    const r = this.renderer, { cam, canvas, post: { gl } } = r;
    if (!r.ground || this.world !== g.world) throw new Error('撮影前にシーンを読み込んでください');
    if (gl.isContextLost() || !canvas.width || !canvas.height ||
        gl.drawingBufferWidth !== canvas.width || gl.drawingBufferHeight !== canvas.height) {
      throw new Error('WebGL2 の描画面を確保できません。解像度を下げるか撮影環境を再起動してください');
    }
    const { x, y, zoom } = cam;
    const start = performance.now(), chunks = r.ground.baked, models = bakeCount;
    try {
      // 画面内の地面を先にベイクする。建物と、画面揺れで追加された地面チャンクは render 内でベイクする。
      for (const _ of r.warm()) { /* 描画前に全チャンクの準備を終える。 */ }
      const prepared = performance.now();
      this.rng.state = g.world.seed ^ Math.imul(tick + 1, 0x85ebca6b);
      r.render(g, 0, { time: tick * STEP, prompt: null, tracked: null });
      const error = gl.getError();
      if (error !== gl.NO_ERROR || gl.isContextLost()) throw new Error(`WebGL2 描画エラー 0x${error.toString(16)}。撮影環境を再起動してください`);
      return { ready: true, canvas, prepareMs: prepared - start, drawMs: performance.now() - prepared,
        chunksBaked: r.ground.baked - chunks, modelsBaked: bakeCount - models };
    } finally {
      // 画面揺れを戻す際の丸め誤差や描画中の例外でカメラ位置がずれるのを防ぐ。
      Object.assign(cam, { x, y, zoom });
    }
  }
}
