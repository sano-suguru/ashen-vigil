// 一生をいくつも流す（設計書 §26）。npm run sim:lives -- <シード> <日数>
//   主人公は家で時を流し続け（5 年ずつ）、問いには一つ目で答え、申し出は受け、死んだら一人目の候補として続ける。
//   世界がどれくらい続くか（集落の数・人口）と、一日あたりの負荷を見る。通る・通らないはない。
import { Game } from '../../src/game/game';
import * as Flow from '../../src/game/flow';
import * as Birth from '../../src/game/birth';
import * as Hero from '../../src/game/hero';
import * as Review from '../../src/game/review';
import * as Milestones from '../../src/game/milestones';
import { jumpToDusk, run } from '../../tests/helpers/game';

const seed = Number(process.argv[2] ?? 12345);
const days = Number(process.argv[3] ?? 300);
const g = new Game(seed, undefined, { birth: 'farmer' });
const t0 = performance.now();
let lives = 1, last = 0, flowMs = 0, flowDays = 0;
const out: string[] = [];
const line = () => {
  const live = g.settlements.filter((s) => !s.fallen);
  const r = Hero.heroOf(g);
  out.push(`${String(g.clock.day).padStart(4)}日目  一生${lives}  ${r ? `${r.name}${Math.floor(r.age)}歳` : ''}  集落${live.length}  人口${live.reduce((a, s) => a + g.rOf(s).length, 0)}  ${live.map((s) => `${s.name}${g.rOf(s).length}`).join(' ')}`);
};
while (g.clock.day < days) {
  const r = Hero.heroOf(g)!;
  if (!r.alive) {
    const c = Review.successors(g, r)[0];
    if (!c) break;
    if (c.kind === 'lottery') Birth.lotteryLife(g); else if (c.kind === 'drifter') Review.continueAsDrifter(g, r); else Review.continueAs(g, r, g.resident(c.rid)!);
    lives++;
    continue;
  }
  // 家のない主人公（流れ着いた誰か。§30）は時を流せないので、その場で一日暮らす。
  if (!Hero.housed(g)) { run(g, 600); if (g.clock.day - last >= 20) { last = g.clock.day; line(); } continue; }
  const place = Hero.restPlace(g);
  if (place) { g.body.x = place.x; g.body.y = place.y; }
  g.life.flowDay = -99;
  const d0 = g.clock.day, m0 = performance.now();
  const f = Flow.run(g, 5);
  flowMs += performance.now() - m0;
  flowDays += g.clock.day - d0;
  if (f.stop?.kind === 'milestone') Milestones.answer(g, r, Milestones.questionFor(g, r, f.stop.age!), 0);
  if (f.stop?.kind === 'proposal') { const o = g.resident(f.stop.rid!)!; r.spouseId = o.id; o.spouseId = r.id; }
  if (f.stop?.kind === 'oldage') { jumpToDusk(g); run(g, 2); }
  if (g.clock.day - last >= 20) { last = g.clock.day; line(); }
}
line();
console.log(out.join('\n'));
console.log(`\n${g.emptySince != null ? `生き残りの集落はない（${g.emptySince}日目から）` : '生き残りの集落がある'}。流した日 ${flowDays}・一日あたり ${Math.round(flowMs / Math.max(1, flowDays))}ms・全体 ${Math.round((performance.now() - t0) / 1000)}秒`);
const causes = new Map<string, number>();
for (const r of g.residents) if (!r.alive && (r.deathDay ?? 0) > 0) causes.set(r.deathCause ?? '?', (causes.get(r.deathCause ?? '?') ?? 0) + 1);
console.log('死因：' + [...causes].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join('・') + `　生まれた子 ${g.stats.births}`);
