// 敵 100 体に囲まれて戦い続ける時の、一更新の時間。CPU 時間の刻み（4ms）は一更新より粗いので、CPU 時間を下回ることのない実時間で測る。
import { Game } from '../../src/game/game';
import { addStruct } from '../../src/game/base';
import { makeFoe } from '../../src/game/foe-ai';
import { Bot, PLANS } from './bot';

export interface Load { p50: number; p99: number; max: number; foes: number }
export function crowdLoad(where: 'home' | 'field', ticks = 3600, n = 100): Load {
  const g = new Game({ seed: 42 }), plan = PLANS.find((p) => p.id === 'lantern')!, bot = new Bot(g, plan), ms: number[] = [];
  g.enter('home'); g.level = 12; g.points = 11; g.gear.weapon!.virtues = ['reflect', 'retort'];
  if (where === 'home') {
    const L = g.zone.mark('lamp');
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; addStruct(g, i % 6 ? 'palisade' : 'ballista', L.x + Math.cos(a) * 190, L.y + Math.sin(a) * 190, a + 1.57, 2); }
    g.schedule(0); g.beginHorde(); g.horde!.left = []; g.horde!.wave = 0; g.horde!.spawnT = 1e9;
  } else g.enter(where);
  bot.outfit(); g.foes = [];
  const kinds = ['zombie', 'skeleton', 'archer', 'dog', 'wraith', 'bloated', 'crow', 'deadknight'], h = g.hero;
  for (let i = 0; i < ticks; i++) {
    // 倒れた分はすぐ足して、いつも n 体が戦っているようにする。
    for (let k = g.foes.reduce((c, f) => c + (f.state !== 'dead' ? 1 : 0), 0); k < n; k++) { const a = g.rng.range(0, 6.283), d = g.rng.range(90, 330), p = g.zone.near(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 6), f = makeFoe(g, kinds[(i + k) % kinds.length], p.x, p.y, 12); f.state = 'chase'; f.leash = 1e9; f.noLoot = true; if (g.horde) f.horde = true; g.foes.push(f); }
    h.hp = g.stats.hp; if (g.horde) { g.horde.hp = g.horde.max; g.horde.last = 0; }
    const it = bot.step(null), t = performance.now(); g.update(it); if (i > 300) ms.push(performance.now() - t);
    g.takeFx(); g.asks.length = 0;
  }
  ms.sort((a, b) => a - b);
  return { p50: ms[ms.length >> 1], p99: ms[Math.floor(ms.length * 0.99)], max: ms.at(-1)!, foes: n };
}
