// 水際の歩き方：歩けるマスは真ん中で水か陸かを決めるので、水際のマスの端は水にかかる。歩く者はマスより細かく、
// 絵の水際を少し越えた所で止まる（world.canWade。設計書 §48）。浅瀬・橋・凍った川の上は渡れる。
import { describe, expect, test } from 'vitest';
import { newGame, run, teleport, walk, noRaids, toDay } from '../helpers/game';
import { G_WATER } from '../../src/world/world';

describe('水際', () => {
  test('主人公は川へ向かってまっすぐ歩いても、絵の水際を少し越えた所で止まる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const w = g.world;
    w.setRiverMode('normal');
    let n = 0, worst = 0, came = 0;
    for (const r of w.rivers)
      for (let i = 20; i < r.pts.length - 20 && n < 12; i += 37) {
        const p = r.pts[i], a = r.pts[i - 1], b = r.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
        const sx = p.x + nx * (p.w + 30), sy = p.y + ny * (p.w + 30);
        if (w.waterEdge(sx, sy) < 15 || w.ground[w.cellOf(sx, sy)] === G_WATER) continue;
        if (w.fords.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 80) || w.bridges.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 120)) continue;
        teleport(g, sx, sy);
        n++;
        let reached = 99;
        run(g, 3, { step: 1 / 30, input: () => walk(g, -nx, -ny), each: () => { reached = Math.min(reached, w.waterEdge(g.body.x, g.body.y)); } });
        if (reached < 3) came++; // 水際まで来た（途中の木や岩に阻まれた所は数えない）
        worst = Math.min(worst, reached);
      }
    expect(came).toBeGreaterThan(5);
    expect(worst).toBeGreaterThanOrEqual(-1.6);
  });

  test('浅瀬の上と凍った川の上は、水際を越えて歩ける', () => {
    const g = newGame();
    const w = g.world, f = w.fords[0];
    w.setRiverMode('normal');
    expect(w.wadeDepth(f.x, f.y)).toBe(0);
    const r = w.rivers[f.river], p = r.pts[Math.min(r.pts.length - 1, f.i + 30)];
    if (w.ground[w.cellOf(p.x, p.y)] === G_WATER && w.waterEdge(p.x, p.y) < -3) {
      expect(w.canWade(p.x + 50, p.y, p.x, p.y)).toBe(false);
      w.setRiverMode('frozen');
      expect(w.canWade(p.x + 50, p.y, p.x, p.y)).toBe(true);
      w.setRiverMode('normal');
    }
  });
});
