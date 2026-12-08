// 屍者が村へ向かう流れ場を、ゲームの中では何歩かに分けて計算し直す（コマを落とさないため。src/game/undead.ts の computeFlows・stepFlows）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { FlowField } from '../../src/world/nav';
import { jumpToDusk, newGame, reload, run } from '../helpers/game';
import { dayLen } from '../../src/game/time';

/** 夜の自分の集落と、その出来上がった流れ場。 */
function nightFlow(g: Game): FlowField {
  jumpToDusk(g);
  g.flows.clear();
  UndeadSys.computeFlows(g);
  const f = g.flows.get(g.home.id)!;
  while (f.pending) UndeadSys.stepFlows(g);
  return f;
}

/** 同じ集落の流れ場を、いますぐ一から計算し切った答え（比べる相手）。 */
function freshCost(g: Game): Float32Array {
  const keep = g.flows.get(g.home.id);
  g.flows.set(g.home.id, new FlowField());
  UndeadSys.computeFlow(g, g.home);
  const cost = g.flows.get(g.home.id)!.cost;
  if (keep) g.flows.set(g.home.id, keep);
  return cost;
}

describe('流れ場を何歩かに分けて計算し直す', () => {
  test('まだ答えのない流れ場（夕暮れ・読み込んだ直後）も何歩かに分けて進め、出来上がる前に屍者が使おうとしたら、そこで計算し切る', () => {
    const g = newGame();
    jumpToDusk(g);
    g.flows.clear();
    UndeadSys.computeFlows(g);
    const f = g.flows.get(g.home.id)!;
    expect(f.pending).toBe(true);
    UndeadSys.stepFlows(g);
    expect(f.pending).toBe(true);
    expect(f.empty).toBe(true);
    // 集落を襲いに来た屍者が一体、流れ場を使う。
    const z = g.spawnUndead('zombie', g.home.x + 400, g.home.y, -1);
    z.sid = g.home.id;
    g.flowDirty = false;
    UndeadSys.update(g, 1 / 30);
    expect(f.pending).toBe(false);
    expect(f.empty).toBe(false);
    expect(g.flowDirty).toBe(true);
    expect(f.cost).toEqual(freshCost(g));
    g.undead = g.undead.filter((u) => u !== z);
    // 読み込んだ直後も同じ。
    const g2 = reload(newGame());
    jumpToDusk(g2);
    g2.flows.clear();
    UndeadSys.computeFlows(g2);
    const f2 = g2.flows.get(g2.home.id)!;
    while (f2.pending) UndeadSys.stepFlows(g2);
    expect(f2.empty).toBe(false);
  });

  test('夕暮れの少し前から流れ場を計算し始め、夕暮れ（弔われない死者が起き上がる時）には出来上がっている', () => {
    const g = newGame();
    // 昼の間、屍者のいない集落の流れ場は捨ててある（computeFlows）。
    run(g, 2);
    expect(g.flows.has(g.home.id)).toBe(false);
    g.clock.t = Math.max(g.clock.t, dayLen(g.cal, g.clock.day) - 10);
    run(g, 12, { until: () => g.night });
    expect(g.night).toBe(true);
    const f = g.flows.get(g.home.id)!;
    expect(f).toBeDefined();
    expect(f.empty).toBe(false);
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
    // 比べる相手：同じ集落を、すぐに計算し切る。
    expect(f.cost).toEqual(freshCost(g));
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
