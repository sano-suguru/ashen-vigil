// 古い街道（設計書 §52）：昔の町と疫病の出どころを結び、今の道より先に引く。草に埋もれかけ、橋は石のアーチ。
import { describe, expect, test } from 'vitest';
import { G_OLDROAD, G_ROAD } from '../../src/world/world';
import { RING_RADII } from '../../src/game/constants';
import { newGame } from '../helpers/game';

const near = (p: { x: number; y: number }, q: { x: number; y: number }, d: number) => Math.hypot(p.x - q.x, p.y - q.y) < d;

describe('古い街道', () => {
  test('どの廃村と疫病の出どころにも古い街道が届き、プレイヤーの集落の町からも一本は出ている', () => {
    for (const seed of [1, 42]) {
      const w = newGame(seed).world;
      const ends = w.oldRoads.flatMap((r) => [r[0], r[r.length - 1]]);
      for (const s of w.sites.filter((s) => s.kind === 'ruin' || s.kind === 'origin')) expect(ends.some((e) => near(e, s, s.r))).toBe(true);
      // プレイヤーの集落の町へは、今の道と同じく門から、いちばん内の輪の門まで延ばす。
      const home = w.starts[0];
      expect(ends.some((e) => near(e, home, RING_RADII[0] + 5))).toBe(true);
    }
  });

  test('古い街道は、筋の見える所と草に覆われた所が続く（一面の道にも、まったく見えない道にもならない）', () => {
    const w = newGame(42).world;
    let shown = 0, all = 0;
    for (const r of w.oldRoads)
      for (const p of r) {
        if (w.sites.some((s) => near(p, s, s.r * 1.3)) || w.starts.some((s) => near(p, s, 400))) continue;
        const g = w.groundAt(p.x, p.y);
        if (g === G_ROAD) continue; // 今の道が相乗りした所
        all++;
        if (g === G_OLDROAD) shown++;
      }
    expect(all).toBeGreaterThan(200);
    expect(shown / all).toBeGreaterThan(0.25);
    expect(shown / all).toBeLessThan(0.85);
  });

  test('古い街道が渡る橋は石のアーチ橋', () => {
    const w = newGame(42).world;
    const old = w.bridges.filter((b) => b.old);
    expect(old.length).toBeGreaterThan(0);
    for (const b of old) expect(b.kind).toBe('stone');
  });

  test('古い街道だけが渡る橋のたもとは、今の道の地面にならない', () => {
    const w = newGame(42).world;
    const only = w.bridges.filter((b) => b.old && !b.cur);
    expect(only.length).toBeGreaterThan(0);
    for (const b of only)
      for (const s of [1, -1]) {
        const x = b.x + Math.cos(b.ang) * (b.half - 2) * s, y = b.y + Math.sin(b.ang) * (b.half - 2) * s;
        if (w.waterEdge(x, y) >= 0 && !w.starts.some((st) => near({ x, y }, st, 400))) expect(w.groundAt(x, y)).not.toBe(G_ROAD);
      }
  });

  test('今の道は、重なる所では古い街道に相乗りする（古い街道のそばを通る今の道がある）', () => {
    const w = newGame(42).world;
    const ride = w.oldRoads.flat().filter((p) => w.groundAt(p.x, p.y) === G_ROAD && !w.starts.some((s) => near(p, s, 400))).length;
    expect(ride).toBeGreaterThan(50);
  });
});
