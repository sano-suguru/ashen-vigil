import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { PLANS } from '../../tools/lib/bot';
import { Player } from '../../tools/lib/play';

test('農地の南で二つの寄り道が等距離になる。片方を回ってから残りを見に行ける', () => {
  const plan = PLANS.find(p => p.id === 'breaker')!;
  const g = new Game({ seed: 123456, origin: plan.origin }), player = new Player(g, plan, true);
  g.enter('home');
  player.home();
  const run = player.clear('field', 1100);
  expect(run.done).toBe(true);
  expect(run.secs).toBeLessThan(1100);
});
