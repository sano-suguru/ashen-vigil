// 川を流れてくる物（設計書 §48「季節」）：秋は岸の広葉樹から落ちた葉が下流へ流れ、増水の間は枝が流れる。
import { describe, expect, test } from 'vitest';
import { Drift } from '../../src/render/drift';
import { newGame } from '../helpers/game';

describe('川を流れてくる物', () => {
  const w = newGame(6).world;
  // 葉の多い所：岸の広葉樹の多い川の点（湖の外）。
  const d0 = new Drift();
  d0.update(w, 0.016, { x0: -1, y0: -1, x1: -1, y1: -1 }, true, false, 1);
  const load = (d0 as unknown as { load: { leaves: Float32Array[]; lake: Uint8Array[] } }).load;
  let best = { ri: 0, i: 0, v: -1 }, bare = { ri: 0, i: 0, v: 2 };
  load.leaves.forEach((a, ri) => a.forEach((v, i) => {
    if (i < 10 || i > a.length - 10 || load.lake[ri][i]) return;
    if (v > best.v) best = { ri, i, v };
    if (v < bare.v) bare = { ri, i, v };
  }));
  const around = (ri: number, i: number) => { const p = w.rivers[ri].pts[i]; return { x0: p.x - 300, y0: p.y - 300, x1: p.x + 300, y1: p.y + 300 }; };
  const items = (d: Drift) => (d as unknown as { items: { ri: number; t: number }[] }).items;

  test('秋は、岸の広葉樹の多い川に葉が流れ、下流へ進む', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(d.count).toBeGreaterThan(5);
    const it = items(d)[0], t0 = it.t;
    for (let n = 0; n < 30; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(it.t).toBeGreaterThan(t0);
  });

  test('岸に葉の落ちる木のない川には流れてこない', () => {
    expect(bare.v).toBeLessThan(0.02);
    const d = new Drift(), p = w.rivers[bare.ri].pts[bare.i];
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, { x0: p.x - 40, y0: p.y - 40, x1: p.x + 40, y1: p.y + 40 }, true, false, 1);
    expect(d.count).toBeLessThan(3);
  });

  test('秋でも増水でもなければ流れず、流れていた物は消える', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(d.count).toBeGreaterThan(0);
    for (let n = 0; n < 90; n++) d.update(w, 1 / 30, view, false, false, 1);
    expect(d.count).toBe(0);
  });

  test('増水の間は枝が流れる（数は少ない）', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 300; n++) d.update(w, 1 / 30, view, false, true, 1);
    expect(d.count).toBeGreaterThan(0);
    expect(d.count).toBeLessThanOrEqual(6);
  });

  test('世界が変わると、前の世界の川を流れていた物は持ち越さない（前の川の番号で新しい世界を引かない）', () => {
    const d = new Drift(), view = around(best.ri, best.i);
    for (let n = 0; n < 60; n++) d.update(w, 1 / 30, view, true, false, 1);
    expect(d.count).toBeGreaterThan(0);
    const other = newGame(7).world;
    d.update(other, 1 / 30, { x0: -1, y0: -1, x1: -1, y1: -1 }, true, false, 1);
    expect(d.count).toBe(0);
  });
});
