// 屍者が村へ向かう流れ場を、ゲームの中では何歩かに分けて計算し直す（コマを落とさないため。src/game/undead.ts の computeFlows・stepFlows）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { FlowField } from '../../src/world/nav';
import { jumpToDusk, newGame, reload } from '../helpers/game';

/** 夜の自分の集落と、その出来上がった流れ場。 */
function nightFlow(g: Game): FlowField {
  jumpToDusk(g);
  g.flows.clear();
  UndeadSys.computeFlows(g);
  return g.flows.get(g.home.id)!;
}

describe('流れ場を何歩かに分けて計算し直す', () => {
  test('まだ答えのない流れ場（夕暮れ・読み込んだ直後）は、すぐに計算し切る', () => {
    const f = nightFlow(newGame());
    expect(f.pending).toBe(false);
    expect(f.empty).toBe(false);
    const g2 = reload(newGame());
    jumpToDusk(g2);
    g2.flows.clear();
    UndeadSys.computeFlows(g2);
    expect(g2.flows.get(g2.home.id)!.empty).toBe(false);
  });

  test('答えのある流れ場の計算し直しは始めるだけで、歩ごとに進み、出来上がるまで前の答えを使う。出来上がると次の計算し直しを頼む', () => {
    const g = newGame();
    const f = nightFlow(g);
    const old = f.cost.slice();
    g.world.gateVersion++; // 門の開け閉めがあったことにする
    UndeadSys.computeFlows(g);
    expect(f.pending).toBe(true);
    g.flowDirty = false;
    let steps = 0;
    while (f.pending) {
      expect(f.cost).toEqual(old);
      UndeadSys.stepFlows(g);
      steps++;
    }
    expect(steps).toBeGreaterThan(1);
    expect(g.flowDirty).toBe(true);
    const got = f.cost.slice();
    // 比べる相手：同じ集落を、すぐに計算し切る。
    g.flows.set(g.home.id, new FlowField());
    UndeadSys.computeFlow(g, g.home);
    expect(got).toEqual(g.flows.get(g.home.id)!.cost);
  });

  test('途中で入力が変わり続けても、途中の計算は捨てずに出来上がる', () => {
    const g = newGame();
    const f = nightFlow(g);
    g.world.gateVersion++;
    UndeadSys.computeFlows(g);
    let steps = 0;
    while (f.pending && steps < 1000) {
      // 毎歩、門の開け閉めがあったことにして計算し直しを頼む（夜はこれがしきりに起きる）。
      g.world.gateVersion++;
      UndeadSys.computeFlows(g);
      UndeadSys.stepFlows(g);
      steps++;
    }
    expect(f.pending).toBe(false);
    // 出来上がった後の計算し直しでは、変わった入力で一から始める。
    UndeadSys.computeFlows(g);
    expect(f.pending).toBe(true);
  });

  test('落ちた集落の流れ場は捨てる', () => {
    const g = newGame();
    nightFlow(g);
    g.home.fallen = true;
    UndeadSys.computeFlows(g);
    expect(g.flows.has(g.home.id)).toBe(false);
    g.home.fallen = false;
  });
});
