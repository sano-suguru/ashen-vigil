// 通し：人並みの反応の自動プレイで、どの組み立てでも最後まで進める。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { PLANS } from '../../tools/lib/bot';
import { Player } from '../../tools/lib/play';

test.concurrent.each(PLANS.map((p) => p.id))('%s：始まりから、作ってある所の終わりまで進める', (id) => {
  const plan = PLANS.find((p) => p.id === id)!, g = new Game({ seed: 42, origin: plan.origin }), p = new Player(g, plan);
  g.enter('home'); p.campaign();
  expect(p.why).toBe('marsh がない');
});
