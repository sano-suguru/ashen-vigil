// 主人公が死んだ瞬間の見せ方：時が遅くなり、カメラが亡骸へ寄り、色が抜ける。
// 死因を問わず、一生が閉じる時はいつも同じに見せる（死は負けではなく、一生の終わりとして読ませる）。
// 倒れ伏しただけでは見せない（起こされれば一生は続く）。
import { smoothstep } from '../core/math';
import type { Game } from './game';

/** 振り返りの画面が開くまでの秒（実時間）。 */
export const DEATH_HOLD = 3;

const SLOW_START = 0.2;
const SLOW_END = 0.5;
/** 寄せの強さの上限（寄せ具合をこの割合だけ大きくする）。 */
const CLOSE_MAX = 0.35;
/** 色を抜く強さの上限（1 で灰色だけ）。 */
const GREY_MAX = 0.85;

export interface DeathMoment {
  /** 世界の進みの倍率（1 で普段どおり）。 */
  scale: number;
  /** カメラの寄せ 0..CLOSE_MAX。 */
  close: number;
  /** 色を抜く強さ 0..GREY_MAX。 */
  grey: number;
}

const NONE: DeathMoment = { scale: 1, close: 0, grey: 0 };

/** 死んでからの秒 t の見せ方。振り返りが開いた後も、その時の画面のまま止める。 */
export function at(t: number): DeathMoment {
  return {
    // 倒れた瞬間にぐっと遅くし、少しずつ戻すが、普段の速さまでは戻さない（悲しみの重さを残す）。
    scale: SLOW_START + (SLOW_END - SLOW_START) * smoothstep(1, DEATH_HOLD, t),
    close: CLOSE_MAX * smoothstep(0, DEATH_HOLD * 0.85, t),
    grey: GREY_MAX * smoothstep(0.2, DEATH_HOLD * 0.75, t),
  };
}

/** いまの見せ方。主人公が死んでいない時と、人生と人生の間の時を流し始めてから（流す間も、流し終えて続ける人を選ぶ間も）は普段どおり。 */
export function now(g: Game): DeathMoment {
  return g.lifeOver && !g.flowing && !g.life.interlude ? at(g.lifeOverT) : NONE;
}
