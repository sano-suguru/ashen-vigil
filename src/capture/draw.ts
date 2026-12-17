// 撮影時の一枚。ゲームと演出は 60 回/秒、描くのは取り出すコマだけ。ゲームの乱数には触れない。
import { Rng } from '../core/rng';
import type { Game } from '../game/game';
import { STEP } from '../game/play-step';
import { burntTowns } from '../render/burnt';
import type { FrameControl, Renderer } from '../render/renderer';
import { bakeCount } from '../render/stack';
import type { World } from '../world/world';

// 地面の絵（ground.ts の ChunkBake）が読む値。地形と水は checkpoint.ts が共有する不変のもの。
// 土台は Ground.setPads が、雪の段・建物の陰・熱源は Ground.setSnow が変更を判定する。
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
  private overlay?: HTMLCanvasElement;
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

  /** GPU の絵は持たず、同じ撮影環境の中で演出を再開する。 */
  save(): (next: Game) => void {
    return this.control.save!();
  }

  step(g: Game, tick: number): void {
    this.rng.state = g.world.seed ^ Math.imul(tick + 1, 0x9e3779b1);
    this.control.step!(tick * STEP, tick ? STEP : 0);
  }

  frame(g: Game, tick: number) {
    const r = this.renderer, { cam, canvas, post: { gl } } = r;
    if (!r.ground || this.world !== g.world) throw new Error('撮影前に場面を読み込んでください');
    if (gl.isContextLost() || !canvas.width || !canvas.height ||
        gl.drawingBufferWidth !== canvas.width || gl.drawingBufferHeight !== canvas.height) {
      throw new Error('WebGL2 の描画面を確保できません。解像度を下げるか撮影環境を再起動してください');
    }
    const { x, y, zoom } = cam;
    const start = performance.now(), chunks = r.ground.baked, models = bakeCount;
    try {
      // 画面内の地面だけを準備する。建物、揺れで追加された塊は render がその場で焼き終える。
      for (const _ of r.warm()) { /* 全範囲 */ }
      const prepared = performance.now();
      this.rng.state = g.world.seed ^ Math.imul(tick + 1, 0x85ebca6b);
      r.render(g, 0, { time: tick * STEP, prompt: null, tracked: null });
      const error = gl.getError();
      if (error !== gl.NO_ERROR || gl.isContextLost()) throw new Error(`WebGL2 描画エラー 0x${error.toString(16)}。撮影環境を再起動してください`);
      let image = canvas;
      // 写真モードでも倒れている間の暗転は文字層に描かれる。ふだんは転写せず WebGL から直接取る。
      if (!r.photo || (g.body.down && !g.body.dead)) {
        image = this.overlay ??= document.createElement('canvas');
        if (image.width !== canvas.width || image.height !== canvas.height) {
          image.width = canvas.width;
          image.height = canvas.height;
        }
        const ctx = image.getContext('2d')!;
        ctx.drawImage(canvas, 0, 0);
        ctx.drawImage(r.overlay, 0, 0);
      }
      return { ready: true, canvas: image, prepareMs: prepared - start, drawMs: performance.now() - prepared,
        chunksBaked: r.ground.baked - chunks, modelsBaked: bakeCount - models };
    } finally {
      // 揺れを引く丸めや、エラーでの中断が次のカメラに残らないようにする。
      Object.assign(cam, { x, y, zoom });
    }
  }
}
