// 通常プレイと撮影で、押した瞬間を扱う順序や、攻撃が当たった時の止まりをそろえる。
import { STEP } from '../core/ticks';
import type { Game } from './game';
import { clampToWorld, type BodyInput } from './body';
import { WORLD_W, WORLD_H } from './constants';
import * as DeathMoment from './deathmoment';

export { STEP };

export function playClock() {
  return { acc: 0, lastBlock: false, held: { attack: false, dodge: false, swap: false, blockTap: false } };
}

/** 画面の経過秒を世界の更新に換える。入力の方向はカメラによらない世界座標で渡す。 */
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
