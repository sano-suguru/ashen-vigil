// 長く流すテスト：時が流れる仕組み（設計書 §26 D。人生の中では使わなくなったが、道具と人生の間の早送りの土台。§33）。
//   一生をまたいで何十日も流しても壊れず、負荷の上限を超えない。
//   負荷の上限：流す一日あたり 1.5 秒（決めた時の値 30〜170 ms。人口の多い世界ほど重い。
//              値はプロセス全体の CPU の時間で測っていた頃の物で、上限はいまの時計に変えた時も変えていない）。
//              一年（20 日。§33）を一度に流す 30 秒（一日あたりの上限の 20 日分）。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Flow from '../../src/game/flow';
import * as Birth from '../../src/game/birth';
import * as Hero from '../../src/game/hero';
import * as Review from '../../src/game/review';
import * as Milestones from '../../src/game/milestones';
import { broken } from './long-run';
import { jumpToDusk, run } from '../helpers/game';
import { cpuMs, recordLoad } from '../helpers/cpu';

const LIMIT = { flowDayMs: 1500, oneYearMs: 30000 };

describe.each([777, 4242])('時を流し続ける（シード %i）', (seed) => {
  test('一生をまたいで 120 日流しても壊れず、負荷の上限を超えない', () => {
    const g = new Game(seed, undefined, { birth: 'farmer' });
    let worst = 0, flowDays = 0, flowMs = 0, lives = 1;
    const problems: string[] = [];
    while (g.clock.day < 120) {
      const r = Hero.heroOf(g)!;
      if (!r.alive) {
        const c = Review.successors(g, r)[0];
        if (c.kind === 'lottery') Birth.lotteryLife(g); else if (c.kind === 'drifter') Review.continueAsDrifter(g, r); else Review.continueAs(g, r, g.resident(c.rid)!);
        lives++;
        continue;
      }
      // 家のない主人公（流れ着いた誰か。§30）は時を流せないので、その場で一日暮らす。
      if (!Hero.housed(g)) { run(g, 600); continue; }
      const p = Hero.restPlace(g);
      if (p) { g.body.x = p.x; g.body.y = p.y; }
      g.life.flowDay = -99;
      const d0 = g.clock.day, t0 = cpuMs();
      const f = Flow.run(g, 1);
      const ms = cpuMs() - t0;
      flowMs += ms;
      flowDays += g.clock.day - d0;
      worst = Math.max(worst, ms);
      if (f.stop?.kind === 'milestone') Milestones.answer(g, r, Milestones.questionFor(g, r, f.stop.age!), 0);
      if (f.stop?.kind === 'proposal') Flow.marry(g, r, g.resident(f.stop.rid!)!);
      if (f.stop?.kind === 'oldage') { jumpToDusk(g); run(g, 2); }
      for (const b of broken(g)) problems.push(`${g.clock.day}日目 ${b}`);
      // 負荷の値を必ず記録するよう、ここでは落とさず終わりにまとめて確かめる。
      if (g.body.inside != null) problems.push(`${g.clock.day}日目 流し終えても家の中にいる`);
    }
    recordLoad(`時を流す（シード ${seed}）：一日あたり（ms）`, flowMs / Math.max(1, flowDays), LIMIT.flowDayMs);
    recordLoad(`時を流す（シード ${seed}）：一番重い一回（ms）`, worst, LIMIT.oneYearMs);
    expect(problems).toEqual([]);
    expect(lives).toBeGreaterThanOrEqual(1);
    expect(flowMs / Math.max(1, flowDays)).toBeLessThan(LIMIT.flowDayMs);
    expect(worst).toBeLessThan(LIMIT.oneYearMs);
  });
});
