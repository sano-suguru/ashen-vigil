import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { Bot, PLANS } from '../../tools/lib/bot';
import { Game } from '../../src/game/game';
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

test.each([1, 3])('主の間へ戻る角の火が %i か所。壁へ向き直って足踏みを繰り返さない', fires => {
  const g = new Game({ seed: 42, origin: 'cleanser' }); g.level = 22; g.enter('manor');
  const bot = new Bot(g, PLANS.find(p => p.id === 'lantern')!);
  const h = g.hero, f = g.foes.find(q => q.boss === 'manor')!;
  g.foes = [f]; g.boss = f; f.state = 'chase'; f.tgt = h; f.think = 2;
  f.x = 876; f.y = 2405; f.hp = 6745;
  if (fires === 1) { h.x = 1010; h.y = 2412; f.away = 1.5; }
  else { h.x = 1082; h.y = 2438; f.away = 0.7; }
  f.out = Math.hypot(f.x - f.homeX, f.y - f.homeY);
  for (const [x, y] of [[1007.46, 2439.28], [915.67, 2405.71], [999.97, 2385.08]].slice(0, fires))
    g.foePatch('fire', x, y, 27.2, 5, 1, f.id);
  for (let i = 0; i < 210 && f.away; i++) run(g, 1, bot.fight() ?? {});
  expect(g.boss).toBe(f);
  expect(f.away).toBe(0);
  expect(Math.hypot(h.x - f.homeX, h.y - f.homeY)).toBeLessThan(560);
  expect(f.hp).toBeLessThan(7000);
});
