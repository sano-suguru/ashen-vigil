// 場所を一つ、または大群の夜を一つだけ、自動プレイで流す。npm run sim:site -- <場所|horde[:種類]> [seed] [組み立て] [段階] [秒]
import { Game } from '../src/game/game';
import { LANDS } from '../src/game/places';
import { PLANS } from './lib/bot';
import { Player } from './lib/play';

const [id, seed, name, lv, secs] = [process.argv[2] ?? 'gallows', +(process.argv[3] ?? 42), process.argv[4] ?? 'counter', +(process.argv[5] ?? 5), +(process.argv[6] ?? 900)];
const plan = PLANS.find((p) => p.id === name)!, g = new Game({ seed, origin: plan.origin }), p = new Player(g, plan);
g.enter('home'); g.level = lv; g.points = lv - 1; g.store = { wood: 250, stone: 200, iron: 120, dust: 80 }; p.bot.outfit(); g.items = [];
let n = 0;
p.live = (t) => console.log(`${g.tally.time | 0}秒 ${t}`);
p.onStep = () => { if (++n % 1200 === 0) console.log(`${n / 60}秒 (${g.hero.x | 0}, ${g.hero.y | 0}) 体力${g.hero.hp | 0} 敵${g.foes.length} ${g.horde ? `灯${((g.horde.hp / g.horde.max) * 100) | 0}% 波${g.horde.wave}` : ''} ${g.foes.filter((f) => g.horde || Math.hypot(f.x - g.hero.x, f.y - g.hero.y) < 330).slice(0, 5).map((f) => `${f.kind}:${f.state}@${f.x | 0},${f.y | 0}→${f.tgt === g.hero ? '主人公' : f.tgt === g.horde ? '灯' : (f.tgt as { kind?: string } | null)?.kind ?? ''}`).join(' ')}`); };
if (id.startsWith('horde')) { LANDS.forEach((l, i) => { if (lv > [10, 17, 24, 99][i]) { g.flags[`slain:${l.lord}`] = 1; g.flags[`land:${LANDS[i + 1].id}`] = 1; } }); p.home(); g.schedule(0); if (id.includes(':')) g.plan!.kind = id.split(':')[1]; p.night(); } else console.log(p.clear(id, secs));
