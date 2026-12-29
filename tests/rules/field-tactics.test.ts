import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { Bot, PLANS } from '../../tools/lib/bot';
import { WALLED } from '../../src/world/zone';

function leaper(virtues: string[] = []) {
  const g = arena(), plan = PLANS.find(p => p.id === 'leaper')!;
  wear(g, 'great', 'weapon', { virtues });
  g.skillBar.fill(null);
  return { g, h: g.hero, bot: new Bot(g, plan) };
}

test.each(['none', 'flame', 'trail', 'flask', 'fuel', 'floor', 'pursuit', 'wet'])('油壺を投げる理由。%s', reason => {
  const { g, bot } = leaper(reason === 'flame' || reason === 'trail' ? [reason] : []);
  learn(g, 'oil');
  if (reason === 'flask' || reason === 'wet') learn(g, 'torch', 1);
  if (reason === 'fuel') g.statFlags.oildmg = 1;
  const f = foe(g, 'zombie', 130, 0, { still: true });
  if (reason === 'pursuit') for (const y of [-25, 25]) foe(g, 'zombie', 144, y, { still: true });
  if (reason === 'wet') f.oil = 5;
  if (reason === 'floor') g.foePatch('fire', f.x + 24, f.y, 32, 5, 1);
  run(g, 1);
  expect(bot.fight()!.skills).toBe(reason === 'wet' ? 2 : reason === 'none' ? 0 : 1);
});

test.each(['apart', 'close', 'line', 'wall'])('地走りは手元の一体に連打せず、向こうの列へ走らせる。%s', place => {
  const { g, h, bot } = leaper();
  learn(g, 'wave');
  const far = place === 'apart' || place === 'wall';
  foe(g, 'zombie', far ? 165 : 39, 0, { still: true });
  if (place === 'line') for (const x of [102, 164]) foe(g, 'zombie', x, 0, { still: true });
  if (place === 'wall') g.zone.nav[g.zone.cellOf(h.x + 66, h.y)] = WALLED;
  run(g, 1);
  expect(bot.fight()!.skills).toBe(place === 'apart' || place === 'line' ? 1 : 0);
});

test.each([0, 0.6, 1.7, 3.9])('自動プレイが同じ火の縁を往復せず奥の敵へ抜ける。方向 %f', angle => {
  const { g, h, bot } = leaper();
  const c = Math.cos(angle), s = Math.sin(angle);
  const f = foe(g, 'zombie', 175*c, 175*s, { still: true, hp: 1e5 });
  g.foePatch('fire', h.x + 44*c, h.y + 44*s, 28, 6, 1);
  run(g, 2);
  let close = 0;
  for (let i = 0; i < 160 && f.hp === f.max; i++) {
    const move = bot.fight();
    if (Math.hypot(h.x - f.x, h.y - f.y) < 75) close++;
    run(g, 1, move ?? {});
  }
  expect(close).toBeGreaterThan(0);
  expect(f.hp).toBeLessThan(f.max);
});
