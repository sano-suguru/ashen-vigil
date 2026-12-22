// 水際の歩き方（設計書 §48）。歩けるマスは真ん中で水か陸かを決めるので、水際のマスの端は水にかかる。
// 深い水では、歩く者はマスより細かく、見た目の水際を少し越えた所で止まる（world.canWade）。
// 水が運んだ土のたまる浅い所（川の曲がりの内・湖のなだらかな岸・川が湖へ流れ込む口）は歩いて入れ、
// 浸かると足が重く、スプライトは浸かった深さだけ沈む（world.soakAt）。浅瀬・橋・凍った川の上は渡れる。増水の時は浅い所も入れない。
import { describe, expect, test } from 'vitest';
import { newGame, run, teleport, walk, noRaids, toDay, setNav } from '../helpers/game';
import { moveFriendly } from '../../src/game/residents';
import { G_WATER, N_FREE, SHOAL_WALK } from '../../src/world/world';
import { separate } from '../../src/game/undead';
import { blockedGround } from '../../src/game/village';
import { CELL, GRID_W, GRID_H } from '../../src/game/constants';

/** 浅い所の奥（歩いて入れて、水際から十分に離れたマス）の真ん中。 */
function shoalSpot(w: ReturnType<typeof newGame>['world'], lake: boolean): { x: number; y: number } | null {
  const sh = w.water.shoal, e = w.water.edge, lk = w.water.lake;
  for (let k = GRID_W * 4; k < GRID_W * (GRID_H - 4); k++) {
    if (sh[k] < 0.95 || e[k] > -8 || lk[k] >= 0 !== lake || w.ground[k] !== G_WATER) continue;
    const x = (k % GRID_W) * CELL + CELL / 2, y = Math.floor(k / GRID_W) * CELL + CELL / 2;
    if (w.water.shoalAt(x + 6, y) < 0.9 || w.water.shoalAt(x - 6, y) < 0.9) continue;
    return { x, y };
  }
  return null;
}

describe('水際', () => {
  test('主人公は深い川へ向かってまっすぐ歩いても、見た目の水際を少し越えた所で止まる', () => {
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
        // 浅い所へ降りる岸は除く（深い水の岸だけを試す）。
        let shallow = false;
        for (let t = 0; t <= p.w + 30; t += 2) if (w.water.shoalAt(p.x + nx * t, p.y + ny * t) > 0.2) shallow = true;
        if (shallow) continue;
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
    if (w.ground[w.cellOf(p.x, p.y)] === G_WATER && w.waterEdge(p.x, p.y) < -3 && w.water.shoalAt(p.x, p.y) < 0.2) {
      expect(w.canWade(p.x + 50, p.y, p.x, p.y)).toBe(false);
      w.setRiverMode('frozen');
      expect(w.canWade(p.x + 50, p.y, p.x, p.y)).toBe(true);
      w.setRiverMode('normal');
    }
  });
});

describe('浅い所（設計書 §48）', () => {
  test('湖と川の浅い所は歩いて入れて、浸かると足が重く、スプライトが沈む。増水の時は入れない', () => {
    const g = newGame();
    const w = g.world;
    w.setRiverMode('normal');
    for (const lake of [true, false]) {
      const p = shoalSpot(w, lake)!;
      expect(p).not.toBeNull();
      expect(w.canWade(p.x + 40, p.y, p.x, p.y)).toBe(true);
      expect(w.cellBlocks(w.cellOf(p.x, p.y))).toBe(false);
      expect(w.soakAt(p.x, p.y)).toBeGreaterThan(0.3);
      expect(w.wadeSpeed(p.x, p.y)).toBeLessThan(0.8);
      w.setRiverMode('flood');
      expect(w.wadeDepth(p.x, p.y)).toBeGreaterThan(2);
      expect(w.cellBlocks(w.cellOf(p.x, p.y))).toBe(true);
      w.setRiverMode('normal');
    }
  });

  test('住民は浅瀬では足が重く、横に進んだ先の深い水には縦に踏み込まない', () => {
    const g = newGame(), w = g.world, r = g.rOf(g.home).find((o) => o.id !== g.heroRid)!;
    w.setRiverMode('normal');
    const { x, y } = shoalSpot(w, true)!;
    r.x = x; r.y = y;
    setNav(g, w.cellOf(x, y), N_FREE);
    const speed = w.wadeSpeed(x, y);
    expect(speed).toBeLessThan(1);
    moveFriendly(g, r, 1, 1);
    expect([r.x, r.y]).toEqual([x + speed, y + speed]);

    // 増水した浅瀬の手前を陸にする。歩行マスは通れても、最後の縦の移動は水深で止まる。
    w.setRiverMode('flood');
    const k = w.cellOf(x, y);
    for (const i of [k - GRID_W - 1, k - GRID_W, k]) setNav(g, i, N_FREE);
    w.water.dry[k - GRID_W - 1] = w.water.dry[k - GRID_W] = 1;
    expect(w.wadeDepth(x, y)).toBeGreaterThan(2);
    r.x = x - CELL; r.y = y - CELL;
    moveFriendly(g, r, CELL, CELL);
    expect([r.x, r.y]).toEqual([x, y - CELL]);
  });

  test('浅い水の中で押される時、屍者は足が重くなるが死霊はそのまま動く', () => {
    const g = newGame();
    const w = g.world;
    w.setRiverMode('normal');
    const { x, y } = shoalSpot(w, true)!;
    const speed = w.wadeSpeed(x, y);
    expect(speed).toBeLessThan(1);
    g.undead = [];
    const z = g.spawnUndead('zombie', x, y, -1);
    const spirit = g.spawnUndead('wraith', x - 2, y, -1);
    separate(g);
    expect(z.x).toBeCloseTo(x + 2 * speed, 10);
    expect(spirit.x).toBe(x - 4);
  });

  test('主人公は浅い所では陸より遅く歩く', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const w = g.world;
    w.setRiverMode('normal');
    const p = shoalSpot(w, true)!;
    const sp = (x: number, y: number) => {
      teleport(g, x, y);
      const x0 = g.body.x;
      run(g, 0.3, { step: 1 / 30, input: () => walk(g, 1, 0) });
      return Math.abs(g.body.x - x0);
    };
    const inWater = sp(p.x - 5, p.y);
    expect(inWater).toBeGreaterThan(0);
    expect(inWater).toBeLessThan(sp(g.settlements[0].x, g.settlements[0].y + 40) * 0.85);
  });

  test('浅い所は土のたまる所だけ：曲がりの外・早瀬・川の真ん中は深いまま（川を歩いて渡れる所は浅瀬と橋と湖の口だけ）', () => {
    for (const seed of [12345, 7, 6]) {
      const w = newGame(seed).world, sh = w.water.shoal;
      let total = 0, bars = 0;
      w.rivers.forEach((r) => {
        const P = r.pts;
        for (let i = 4; i < P.length - 4; i++) {
          const p = P[i], a = P[i - 1], c = P[i + 1], l = Math.hypot(c.x - a.x, c.y - a.y) || 1, nx = -(c.y - a.y) / l, ny = (c.x - a.x) / l;
          // 湖の中と湖の口のまわり（運ばれた土が口いっぱいにたまる。太い川ほど広い）、浅瀬と橋のそばは除く。
          if (w.water.lakeAt(p.x, p.y) < Math.max(60, p.w * 3 + 24) || w.fords.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 60) || w.bridges.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.half + 30)) continue;
          // 川を横切る線の上に、歩いて入れない深い所が続く（川を歩いて渡れない）。
          let run = 0, best = 0, any = false;
          for (let t = -p.w - 4; t <= p.w + 4; t += 1) {
            const x = p.x + nx * t, y = p.y + ny * t;
            if (w.waterEdge(x, y) >= 0) { run = 0; continue; }
            const s = w.water.shoalAt(x, y);
            if (s > SHOAL_WALK) any = true;
            run = s > SHOAL_WALK ? 0 : run + 1;
            best = Math.max(best, run);
            // 早瀬には州ができない。
            if (p.v > 0.85) expect(s).toBeLessThanOrEqual(0.05);
          }
          if (w.waterEdge(p.x, p.y) > -2) continue;
          total++;
          if (any) bars++;
          expect(best, `川 ${seed}:${i}`).toBeGreaterThanOrEqual(4);
        }
      });
      expect(total).toBeGreaterThan(50);
      // 州は曲がりの内にだけあるので、川のどこにでもあるわけではない。
      expect(bars / total).toBeGreaterThan(0.05);
      expect(bars / total).toBeLessThan(0.6);
      // 浅い所は川のごく一部（一様に広がっていない）。
      let wet = 0, shallow = 0;
      for (let k = 0; k < sh.length; k++) if (w.water.edge[k] < 0) { wet++; if (sh[k] > SHOAL_WALK) shallow++; }
      expect(shallow / wet).toBeGreaterThan(0.05);
      expect(shallow / wet).toBeLessThan(0.45);
    }
  });

  test('なだらかな湖の岸は、縁まで歩いて入れる（岸の線を決めた所と同じ所で浅さを測る）', () => {
    let n = 0, deep = 0;
    for (const seed of [5, 7, 12345]) {
      const w = newGame(seed).world, L = w.water.lake, sh = w.water.shoal, t = w.terrain;
      for (let gy = 2; gy < GRID_H - 2; gy++)
        for (let gx = 2; gx < GRID_W - 2; gx++) {
          const k = gx + gy * GRID_W;
          if (L[k] < 0 || (L[k - 1] >= 0 && L[k + 1] >= 0 && L[k - GRID_W] >= 0 && L[k + GRID_W] >= 0)) continue;
          const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
          // なだらかな所だけ（急な岸には浅い所がない）。
          const slope = Math.hypot(t.hAt(x + 24, y) - t.hAt(x - 24, y), t.hAt(x, y + 24) - t.hAt(x, y - 24)) / 48;
          if (slope > 0.0002) continue;
          n++;
          if (sh[k] < 0.5) deep++;
        }
    }
    expect(n).toBeGreaterThan(100);
    expect(deep / n).toBeLessThan(0.08);
  });

  test('浅い所には建物を建てない（歩いて入れる水も、建てる所には水）', () => {
    const g = newGame();
    const p = shoalSpot(g.world, true)!;
    expect(blockedGround(g, p.x, p.y, 4, 4)).toBe(true);
  });
});
