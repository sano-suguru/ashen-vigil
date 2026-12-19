// 通常プレイと撮影で、入力の処理順とヒットストップを共通化する。
import { duskTime } from './time';
import { STEP } from '../core/ticks';
import type { Game } from './game';
import { clampToWorld, type BodyInput } from './body';
import { WORLD_W, WORLD_H } from './constants';
import * as DeathMoment from './deathmoment';

export { STEP };

export function playClock() {
  return { acc: 0, lastBlock: false, held: { attack: false, dodge: false, swap: false, blockTap: false } };
}

/** 実時間の経過秒数からゲームの更新回数を求める。入力の方向はカメラに依存しないワールド座標で渡す。 */
export function advancePlay(game: Game, clock: ReturnType<typeof playClock>, dt: number, inp: BodyInput | null): void {
  const held = clock.held;
  if (game.hitStop > 0) {
    game.hitStop -= dt;
    if (inp) {
      held.attack ||= inp.attack;
      held.dodge ||= inp.dodge;
      held.swap ||= inp.swap;
      held.blockTap ||= inp.block && !clock.lastBlock;
    }
  } else {
    clock.acc += dt * DeathMoment.now(game).scale;
    let first = true;
    while (clock.acc >= STEP) {
      const now = !inp ? null : first
        ? { ...inp, attack: inp.attack || held.attack, dodge: inp.dodge || held.dodge, swap: inp.swap || held.swap, blockTap: held.blockTap }
        : { ...inp, attack: false, dodge: false, swap: false };
      game.update(STEP, now);
      if (first) held.attack = held.dodge = held.swap = held.blockTap = false;
      first = false;
      clock.acc -= STEP;
      if (game.hitStop > 0) { clock.acc = 0; break; }
    }
  }
  clock.lastBlock = !!inp?.block;
  clampToWorld(game.body, WORLD_W, WORLD_H);
}

/** 休息は描画と入力に時間を残す。区切るのは画面の更新だけで、世界は必ず 1/30 秒ずつ進める。 */
export function advanceRest(game: Game, budgetMs = 8, now = () => performance.now()): void {
  const until = game.resting;
  const end = now() + budgetMs;
  // 一歩が重い時も最低一歩進め、軽い時も従来の早送りの速さを越えない。
  for (let i = 0; i < 360 && game.resting; i++) {
    game.update(1 / 30, null);
    if (game.lifeOver) game.resting = false;
    else if (until === 'dusk' && (game.night || game.clock.t >= duskTime(game.cal, game.clock.day))) game.resting = false;
    else if (until === 'dawn' && !game.night) game.resting = false;
    if (now() >= end) break;
  }
}
