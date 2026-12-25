import { Game } from '../src/game/game';
import { PLANS } from './lib/bot';
import { Player } from './lib/play';
const [w, seed] = [process.argv[2], +process.argv[3]], lim = +(process.argv[4] ?? 2);
const plan = PLANS.find((p) => p.id === w)!, g = new Game({ seed, origin: plan.origin, hard: 1 }), p = new Player(g, plan);
let last = -1, hp = 0; const hurtBy: Record<string, number> = {}; let far = 0, n = 0, act: Record<string, number> = {};
p.onStep = () => { const h = g.horde; if (!h) { if (last >= 0) { console.log('終', p.hordes.length, JSON.stringify(hurtBy), '灯から', (far / n).toFixed(0), JSON.stringify(act), '倒', g.tally.deaths); last = -1; for (const k in hurtBy) delete hurtBy[k]; far = n = 0; act = {}; if (p.hordes.length + 1 >= lim) process.exit(); } return; }
  const near = g.foes.filter((f) => f.state !== 'dead' && Math.hypot(f.x - h.x, f.y - h.y) < 90);
  if (h.hp < hp) { for (const f of near) if (f.state === 'act') hurtBy[f.kind] = (hurtBy[f.kind] ?? 0) + 1; } hp = h.hp;
  far += Math.hypot(g.hero.x - h.x, g.hero.y - h.y); n++; const a = (g.hero as any).state + ':' + ((g.hero as any).skill ?? (g.hero as any).act ?? ''); act[a] = (act[a] ?? 0) + 1;
  if (Math.floor(h.t / 8) !== last) { last = Math.floor(h.t / 8); console.log(h.kind, h.level, 't', h.t.toFixed(0), '寄せ', h.bout, '静', h.lull.toFixed(0), '灯', (h.hp / h.max * 100).toFixed(0), '敵', g.foes.filter((f) => f.state !== 'dead').length, '灯のそば', near.length, '主人公', g.hero.hp.toFixed(0), g.hero.spirit.toFixed(0), '罠', g.structs.filter((s) => s.hp > 0).map((s) => s.kind).join(',').replace(/(\w+)(,\1)+/g, (m, k) => `${k}*${m.split(',').length}`)); } };
g.enter('home'); p.campaign();
