// 自動プレイ：人並みの反応をする操作だけで、始まりから最後の主まで通す。npm run sim:play -- [seed] [組み立て|all] [難しさ 0〜2]
import { Game } from '../src/game/game';
import { PEOPLE } from '../src/game/story';
import { PLANS } from './lib/bot';
import { Player } from './lib/play';

const [seed, which, hard] = [+(process.argv[2] ?? 42), process.argv[3] ?? 'counter', +(process.argv[4] ?? 1)];
for (const plan of PLANS.filter((p) => which === 'all' || p.id === which)) {
  const g = new Game({ seed, origin: plan.origin, hard }), p = new Player(g, plan, !!process.env.EXPLORE, process.env.EXPLORE === 'fresh'), ms: number[] = [], t0 = performance.now();
  g.enter('home'); p.onStep = (t) => { ms.push(t); };
  p.live = (t) => { if (process.env.LOG) console.log(t); };
  const ok = p.campaign();
  console.log(`${plan.name}（${plan.id}） ${ok ? '最後の主まで' : `途中まで：${p.why}`}`);
  for (const r of p.sites) console.log(`  ${r.id.padEnd(9)} レベル${r.level} ${r.secs}秒 主${r.bossSecs}秒 倒れた${r.deaths} ${r.done ? '済' : '未'}`);
  for (const h of p.hordes) console.log(`  大群 ${h.day}日 ${h.kind} レベル${h.level} ${h.won ? '守った' : '敗れた'} 灯${(h.keep * 100).toFixed(0)}% ${h.secs}秒`);
  if (p.explore) { const talk = Object.values(PEOPLE).flatMap((q) => q.talk).reduce((n, t) => n + t.lines.join('').length / 7 + t.lines.length, 0); console.log(`  人の見積もり ${((g.tally.time + p.desk + talk) / 3600).toFixed(1)}時間（歩きと戦い ${(g.tally.time / 3600).toFixed(1)}・身支度と読み物 ${(p.desk / 3600).toFixed(1)}・会話 ${(talk / 3600).toFixed(1)}）`); }
  ms.sort((a, b) => a - b);
  console.log(`  遊び ${(g.tally.time / 60).toFixed(0)}分 ${g.day}日 レベル${g.level} 倒れた${g.tally.deaths} 倒した${g.tally.kills} 固有${g.found.size} 細工${Object.values(g.gear).reduce((n, it) => n + (it?.virtues.length ?? 0), 0)} 蔵${JSON.stringify(g.store)} 計算${((performance.now() - t0) / 1000).toFixed(0)}秒 1更新 p99 ${ms[Math.floor(ms.length * 0.99)].toFixed(2)}ms 最大${ms.at(-1)!.toFixed(1)}ms`);
}
