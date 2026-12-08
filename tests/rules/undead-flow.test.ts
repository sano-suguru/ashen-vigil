// 屍者が村へ向かう流れ場を、ゲームの中では何歩かに分けて計算し直す（コマを落とさないため。src/game/undead.ts の computeFlows・stepFlows）。
import { describe, expect, test } from 'vitest';
import * as UndeadSys from '../../src/game/undead';
import { FlowField } from '../../src/world/nav';
import { jumpToDusk, newGame } from '../helpers/game';

describe('流れ場を何歩かに分けて計算し直す', () => {
  test('夜の流れ場は始めるだけで、歩ごとに進み、出来上がると次の計算し直しを頼む。答えはすぐに計算し切ったものと同じ', () => {
    const g = newGame();
    jumpToDusk(g);
    const s = g.home;
    g.flows.clear();
    UndeadSys.computeFlows(g);
    const f = g.flows.get(s.id)!;
    expect(f.pending).toBe(true);
    expect(f.empty).toBe(true); // 出来上がるまで答えはない（屍者は集落へまっすぐ向かう）
    g.flowDirty = false;
    let steps = 0;
    while (f.pending) {
      UndeadSys.stepFlows(g);
      steps++;
    }
    expect(steps).toBeGreaterThan(1);
    expect(g.flowDirty).toBe(true);
    const got = f.cost.slice();
    // 比べる相手：同じ集落を、すぐに計算し切る。
    g.flows.set(s.id, new FlowField());
    UndeadSys.computeFlow(g, s);
    expect(got).toEqual(g.flows.get(s.id)!.cost);
  });

  test('途中で入力が変わり続けても、途中の計算は捨てずに出来上がる', () => {
    const g = newGame();
    jumpToDusk(g);
    g.flows.clear();
    UndeadSys.computeFlows(g);
    const f = g.flows.get(g.home.id)!;
    let steps = 0;
    while (f.pending && steps < 1000) {
      // 毎歩、門の開け閉めがあったことにして計算し直しを頼む（夜はこれがしきりに起きる）。
      g.world.gateVersion++;
      UndeadSys.computeFlows(g);
      UndeadSys.stepFlows(g);
      steps++;
    }
    expect(f.pending).toBe(false);
    expect(f.empty).toBe(false);
    // 出来上がった後の計算し直しでは、変わった入力で一から始める。
    UndeadSys.computeFlows(g);
    expect(f.pending).toBe(true);
  });
});
