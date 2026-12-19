import { describe, expect, it } from 'vitest';
import { advancePlay, playClock, STEP } from '../../src/game/play-step';
import type { BodyInput } from '../../src/game/body';
import type { Game } from '../../src/game/game';

const idle: BodyInput = { mx: 0, my: 0, aimX: 1, aimY: 1, attack: false, block: false, dodge: false, swap: false };

function setup() {
  const inputs: (BodyInput | null)[] = [];
  const game = {
    hitStop: 0, body: { x: 500, y: 500 },
    update(dt: number, input: BodyInput | null) { expect(dt).toBe(STEP); inputs.push(input); },
  } as unknown as Game;
  const clock = playClock();
  return { game, clock, inputs, step: (inp: BodyInput = idle, dt = STEP) => advancePlay(game, clock, dt, inp) };
}

describe('通常の操作と撮影で同じ世界の進め方を使う', () => {
  it('1 画面で複数歩進んでも、攻撃を押した瞬間は一度だけ', () => {
    const { inputs, step } = setup();
    step({ ...idle, attack: true, block: true }, STEP * 2);
    expect(inputs.map(i => [i?.attack, i?.block])).toEqual([[true, true], [false, true]]);
  });

  it('止まっている間に押して離した瞬間を再開時に拾う。構えたままなら押し直しにはしない', () => {
    const { inputs, step, game } = setup();
    game.hitStop = STEP * 2;
    step({ ...idle, attack: true, block: true });
    step({ ...idle, dodge: true, swap: true });
    expect(inputs).toHaveLength(0);
    step();
    step({ ...idle, block: true });
    game.hitStop = STEP;
    step({ ...idle, block: true });
    step();
    expect(inputs[0]).toMatchObject({ attack: true, blockTap: true, dodge: true, swap: true });
    expect(inputs[2]).toMatchObject({ attack: false, blockTap: false, dodge: false, swap: false });
  });

  it('命中した歩で残り時間を捨て、死亡直後は世界だけ遅くなる', () => {
    const { game, step, inputs, clock } = setup();
    const update = game.update.bind(game);
    game.update = (dt, input) => { update(dt, input); game.hitStop = STEP; };
    step(idle, STEP * 3);
    expect(inputs).toHaveLength(1);
    expect(clock.acc).toBe(0);
    step();
    Object.assign(game, { lifeOver: {}, life: {}, lifeOverT: 0 });
    for (let i = 0; i < 4; i++) step();
    expect(inputs).toHaveLength(1);
    step();
    expect(inputs).toHaveLength(2);
  });
});
