// 屍者が村へ向かうフローフィールドを、ゲームの中では何歩かに分けて計算し直す（フレームを落とさないため。src/game/undead.ts の computeFlows・stepFlows）。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { FlowField } from '../../src/world/nav';
import { jumpToDusk, newGame, place, reload, run } from '../helpers/game';
import { dayLen } from '../../src/game/time';
import { DETAIL_NEAR } from '../../src/game/constants';
import type { Settlement } from '../../src/game/types';

/** 夜の自分の集落と、その出来上がったフローフィールド。 */
function nightFlow(g: Game): FlowField {
  jumpToDusk(g);
  g.flows.clear();
  UndeadSys.computeFlows(g);
  const f = g.flows.get(g.home.id)!;
  while (f.pending) UndeadSys.stepFlows(g);
  return f;
}

/** 同じ集落のフローフィールドを、いますぐ一から計算し切った答え（比べる相手）。 */
function freshCost(g: Game, s: Settlement = g.home): Float32Array {
  const keep = g.flows.get(s.id);
  g.flows.set(s.id, new FlowField());
  UndeadSys.computeFlow(g, s);
  const cost = g.flows.get(s.id)!.cost;
  if (keep) g.flows.set(s.id, keep);
  else g.flows.delete(s.id);
  return cost;
}

/** 自分の集落にいちばん近い、ほかの集落（まだ数字で進めている）。 */
function neighbour(g: Game): Settlement {
  const o = g.settlements
    .filter((s) => s !== g.home && !s.fallen && !g.detailed.has(s.id))
    .sort((a, b) => Math.hypot(a.x - g.home.x, a.y - g.home.y) - Math.hypot(b.x - g.home.x, b.y - g.home.y))[0];
  expect(o).toBeDefined();
  return o;
}

/** 主人公を、集落 s から自分の集落の方へ d だけ離れた所に置く（時は進めない）。 */
function placeFrom(g: Game, s: Settlement, d: number): void {
  const l = Math.hypot(g.home.x - s.x, g.home.y - s.y);
  place(g, s.x + ((g.home.x - s.x) / l) * d, s.y + ((g.home.y - s.y) / l) * d);
}

describe('フローフィールドを何歩かに分けて計算し直す', () => {
  test('まだ答えのないフローフィールド（夕暮れ・読み込んだ直後）も何歩かに分けて進め、出来上がる前に屍者が使おうとしたら、そこで計算し切る', () => {
    const g = newGame();
    jumpToDusk(g);
    g.flows.clear();
    UndeadSys.computeFlows(g);
    const f = g.flows.get(g.home.id)!;
    expect(f.pending).toBe(true);
    UndeadSys.stepFlows(g);
    expect(f.pending).toBe(true);
    expect(f.empty).toBe(true);
    // 集落を襲いに来た屍者が一体、フローフィールドを使う。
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

  test('夕暮れの少し前からフローフィールドを計算し始め、夕暮れ（弔われない死者が起き上がる時）には出来上がっている', () => {
    const g = newGame();
    // 昼の間、屍者のいない集落のフローフィールドは捨ててある（computeFlows）。
    run(g, 2);
    expect(g.flows.has(g.home.id)).toBe(false);
    g.clock.t = Math.max(g.clock.t, dayLen(g.cal, g.clock.day) - 10);
    run(g, 12, { until: () => g.night });
    expect(g.night).toBe(true);
    const f = g.flows.get(g.home.id)!;
    expect(f).toBeDefined();
    expect(f.empty).toBe(false);
  });

  test('答えのあるフローフィールドの計算し直しは始めるだけで、歩ごとに進み、出来上がるまで前の答えを使う。出来上がると次の計算し直しを頼む', () => {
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

  test('落ちた集落のフローフィールドは捨てる', () => {
    const g = newGame();
    nightFlow(g);
    g.home.fallen = true;
    UndeadSys.computeFlows(g);
    expect(g.flows.has(g.home.id)).toBe(false);
    g.home.fallen = false;
  });

  test('昼は、焼け崩れていく屍者しかいない集落のフローフィールドを計算し直さない（夜明けのフレームを軽く）。動ける屍者がいれば計算する', () => {
    const g = newGame();
    nightFlow(g);
    g.clock.t = 30; // 昼の初め（夕暮れの近くではない）
    expect(g.night).toBe(false);
    g.undead.length = 0;
    const u = g.spawnUndead('zombie', g.home.x + 300, g.home.y, -1);
    u.sid = g.home.id;
    u.burnT = 0.01;
    UndeadSys.computeFlows(g);
    expect(g.flows.has(g.home.id)).toBe(false);
    u.burnT = 0;
    UndeadSys.computeFlows(g);
    expect(g.flows.has(g.home.id)).toBe(true);
  });

  test('夜に主人公が近づいている集落のフローフィールドは、住民を一人ずつ動かし始める前から何歩かに分けて計算し、切り替えた時には出来上がっている', () => {
    const g = newGame();
    jumpToDusk(g);
    const o = neighbour(g);
    // 詳しさの境目の少し外：まだ数字で進めているが、フローフィールドは計算し始める。
    placeFrom(g, o, DETAIL_NEAR + 100);
    UndeadSys.stepFlows(g);
    expect(g.detailed.has(o.id)).toBe(false);
    const f = g.flows.get(o.id)!;
    expect(f).toBeDefined();
    expect(f.empty).toBe(true);
    // 一人ずつ動かしている集落の分は先に計算し切っておく（出来上がると計算し直しを頼むので、隣の分と見分けられるように）。
    for (const [id, h] of g.flows) if (id !== o.id) h.step(g.world, Infinity);
    g.flowDirty = false;
    let steps = 0;
    while (f.pending) { UndeadSys.stepFlows(g); steps++; }
    expect(steps).toBeGreaterThan(1);
    // 出来上がっても、計算し直しは頼まない（一人ずつ動かしている集落のフローフィールドの頃合いを変えない）。
    expect(g.flowDirty).toBe(false);
    expect(f.cost).toEqual(freshCost(g, o));
    expect(g.flows.get(o.id)).toBe(f);
    // 歩いて近づき、住民を一人ずつ動かし始めた：フローフィールドはもう答えを持っている（湧いた屍者がその場で計算し切らない）。
    placeFrom(g, o, DETAIL_NEAR - 100);
    g.detailT = 0;
    run(g, 0.1);
    expect(g.detailed.has(o.id)).toBe(true);
    expect(g.flows.get(o.id)).toBe(f);
    expect(f.empty).toBe(false);
  });

  test('近づいている集落のフローフィールドは昼には計算せず、離れれば捨てる', () => {
    const g = newGame();
    run(g, 2);
    const o = neighbour(g);
    placeFrom(g, o, DETAIL_NEAR + 100);
    UndeadSys.stepFlows(g);
    expect(g.flows.has(o.id)).toBe(false);
    jumpToDusk(g);
    placeFrom(g, o, DETAIL_NEAR + 100);
    UndeadSys.stepFlows(g);
    expect(g.flows.has(o.id)).toBe(true);
    // 離れた（詳しさの境目からずっと外）。
    placeFrom(g, o, DETAIL_NEAR + 400);
    UndeadSys.stepFlows(g);
    expect(g.flows.has(o.id)).toBe(false);
    // computeFlows も、近づいていない集落の分は捨てる。
    placeFrom(g, o, DETAIL_NEAR + 100);
    UndeadSys.stepFlows(g);
    placeFrom(g, o, DETAIL_NEAR + 400);
    UndeadSys.computeFlows(g);
    expect(g.flows.has(o.id)).toBe(false);
  });

  test('近づいている集落のフローフィールドも、一人ずつ動かしている集落のフローフィールドと 1 フレームの量を分け合い、1 フレームに倍の量を進めない。どちらも出来上がる', () => {
    /** 自分の集落のフローフィールドを計算し直し始めた歩に、フローフィールドごとに渡した量と、出来上がるまでの歩数。near なら、そのあいだ隣の集落にも近づいている。 */
    const stepsFor = (near: boolean): { budgets: number[]; steps: number } => {
      const g = newGame();
      const f = nightFlow(g);
      const o = neighbour(g);
      placeFrom(g, o, near ? DETAIL_NEAR + 100 : DETAIL_NEAR + 400);
      g.world.gateVersion++;
      UndeadSys.computeFlows(g);
      g.flowDirty = false;
      const budgets: number[] = [];
      const orig = FlowField.prototype.step;
      FlowField.prototype.step = function (this: FlowField, w, b) { budgets.push(b); return orig.call(this, w, b); };
      try { UndeadSys.stepFlows(g); } finally { FlowField.prototype.step = orig; }
      let steps = 1;
      expect(g.flows.get(o.id)?.pending ?? false).toBe(near); // 隣の分も、同じ歩に計算している
      while (f.pending || g.flows.get(o.id)?.pending) { UndeadSys.stepFlows(g); steps++; }
      return { budgets, steps };
    };
    const alone = stepsFor(false), both = stepsFor(true);
    expect(alone.budgets.length).toBe(1);
    expect(both.budgets.length).toBe(2);
    // 二つで分けても、1 フレームに渡す量の合計は一つの時と（割り切れない端数のほかは）同じ。
    expect(both.budgets[0]).toBe(both.budgets[1]);
    expect(both.budgets[0] + both.budgets[1]).toBeLessThanOrEqual(alone.budgets[0] + 1);
    expect(both.steps).toBeGreaterThan(alone.steps);
  });

  test('まだ数字で進めている集落へ向かう屍者は、先に計算しているフローフィールドを使わず、前と同じく集落へまっすぐ向かう', () => {
    const g = newGame();
    jumpToDusk(g);
    const o = neighbour(g);
    placeFrom(g, o, DETAIL_NEAR + 100);
    UndeadSys.stepFlows(g);
    const f = g.flows.get(o.id)!;
    expect(f.pending).toBe(true);
    expect(f.empty).toBe(true);
    // 主人公のそばで起き上がった死者のように、数字で進めている集落を襲いに行く屍者（funeral.ts）。
    const z = g.spawnUndead('zombie', o.x + 400, o.y, -1);
    z.sid = o.id;
    const x0 = z.x, y0 = z.y;
    UndeadSys.update(g, 1 / 30);
    // フローフィールドはその場で計算し切らず、途中のまま。
    expect(f.pending).toBe(true);
    expect(f.empty).toBe(true);
    // 集落へまっすぐ（真西へ）向かった。
    expect(z.x).toBeLessThan(x0);
    expect(Math.abs(z.y - y0)).toBeLessThan(1e-6);
    g.undead = g.undead.filter((u) => u !== z);
  });
});
