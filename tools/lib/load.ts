// 敵 100 体に囲まれて戦い続ける時の、一更新の時間。CPU 時間の刻み（4ms）は一更新より粗いので、CPU 時間を下回ることのない実時間で測る。
import { Game } from '../../src/game/game';
import { addStruct } from '../../src/game/base';
import { makeFoe } from '../../src/game/foe-ai';
import { Bot, PLANS } from './bot';
import { makeItem, pattern } from '../../src/game/gear';
import { Rng } from '../../src/core/rng';
import type { Shot } from '../../src/game/types';

export interface Load { p50: number; p99: number; max: number; foes: number }
interface Battle extends Load { arrows: number; splinters: number; rebounds: number; companions: number; volleys: number; together: number; peak: number; summons: number }

/** 最初の壁で消える破片まで数える。次の更新まで残った弾だけでは、密集時ほど軽く見えてしまう。 */
class Volley extends Game {
  arrows = 0;
  splinters = 0;
  override shoot(o: Parameters<Game['shoot']>[0]): Shot {
    if (o.team === 'hero' && !o.hit.facility) {
      if (o.look === 'shard') this.splinters++;
      if (o.look === 'arrow') this.arrows++;
    }
    return super.shoot(o);
  }
}

// 標準の試験は改修前と同じ初期装備と作戦・配置・敵の補充を維持する。
export function crowdLoad(where: 'home' | 'field', ticks = 3600, n = 100): Load {
  const g = new Game({ seed: 42 }), plan = PLANS.find((p) => p.id === 'lantern')!, bot = new Bot(g, plan);
  g.enter('home'); g.level = 12; g.points = 11; g.gear.weapon!.virtues = ['reflect', 'retort'];
  return run(g, bot, where, ticks, n);
}

/** 拾える組み合わせの弓と冠で、反射、分裂、召喚が重なる時間も測る。 */
export function volleyLoad(where: 'home' | 'field', ticks = 3600, n = 100): Battle {
  const g = new Volley({ seed: 42, origin: 'hunter' });
  const archer = PLANS.find(p => p.id === 'archer')!;
  const bot = new Bot(g, { ...archer, skills: ['warden', 'raise', 'volley', 'longshot'] });
  g.enter('home'); g.level = 20; g.points = 19;
  // 武器の数値を抽選する乱数で、大群の並びが変わらないようにする。
  const bow = makeItem(new Rng(42), { level: 20, base: 'bow', make: 1, rank: 2 });
  bow.virtues = ['bank', 'fork', 'fan'];
  const helm = pattern('crown', 20);
  helm.virtues = ['drummer'];
  for (const it of [bow, helm]) { g.addItem(it); g.equip(it); }
  const stats = run(g, bot, where, ticks, n);
  return { ...stats, arrows: g.arrows, splinters: g.splinters };
}

function run(g: Game, bot: Bot, where: 'home' | 'field', ticks: number, n: number) {
  const ms: number[] = [];
  let rebounds = 0, companions = 0, volleys = 0, peak = 0, summons = 0, together = 0;
  if (where === 'home') {
    const L = g.zone.mark('lamp');
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; addStruct(g, i % 6 ? 'palisade' : 'ballista', L.x + Math.cos(a) * 190, L.y + Math.sin(a) * 190, a + 1.57, 2); }
    g.schedule(0); g.beginHorde(); g.horde!.left = []; g.horde!.wave = 0; g.horde!.spawnT = 1e9;
  } else g.enter(where);
  bot.outfit(); g.foes = [];
  if (g instanceof Volley) {
    g.hero.spirit = g.stats.spirit;
    if (g.family() !== 'bow' || !g.params.some(p => p?.f.has('crown')) || !g.flag('v.drummer')) throw new Error('弓と冠の支度ができていない');
  }
  const kinds = ['zombie', 'skeleton', 'archer', 'dog', 'wraith', 'bloated', 'crow', 'deadknight'], h = g.hero;
  for (let i = 0; i < ticks; i++) {
    // 倒れた分はすぐ足して、いつも n 体が戦っているようにする。
    for (let k = g.foes.reduce((c, f) => c + (f.state !== 'dead' ? 1 : 0), 0); k < n; k++) { const a = g.rng.range(0, 6.283), d = g.rng.range(90, 330), p = g.zone.near(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 6), f = makeFoe(g, kinds[(i + k) % kinds.length], p.x, p.y, 12); f.state = 'chase'; f.leash = 1e9; f.noLoot = true; if (g.horde) f.horde = true; g.foes.push(f); }
    h.hp = g.stats.hp; if (g.horde) { g.horde.hp = g.horde.max; g.horde.last = 0; }
    const it = bot.step(null), t = performance.now(); g.update(it); if (i > 300) ms.push(performance.now() - t);
    const fx = g.takeFx(); g.asks.length = 0;
    if (g instanceof Volley) {
      for (const e of fx) {
        if (e.k === 'shothit' && e.text === 'arrow' && e.n) rebounds++;
        if (e.k === 'shot' && e.art === 'volley') volleys++;
        if (e.k === 'summon' && (e.text === 'shade' || e.text === 'thrall')) summons++;
      }
      companions = Math.max(companions, g.allies.length);
      peak = Math.max(peak, g.shots.length);
      if (g.allies.length && g.shots.some(s => s.team === 'hero' && s.look === 'shard')) together++;
    }
  }
  ms.sort((a, b) => a - b);
  return { p50: ms[ms.length >> 1], p99: ms[Math.floor(ms.length * 0.99)], max: ms.at(-1)!, foes: n, rebounds, companions, volleys, together, peak, summons };
}
