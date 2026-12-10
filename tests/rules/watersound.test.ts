// 水の音（設計書 §48「音」）：近づくと聞こえ、早瀬は大きく、淀みと湖は静か。凍った水は鳴らない。
import { describe, expect, test } from 'vitest';
import { waterSound, WATER_FAR } from '../../src/audio/sources';
import { riverLooks } from '../../src/render/shore';
import { newGame, SPRING } from '../helpers/game';

describe('水の音', () => {
  const w = newGame(7, SPRING).world;
  const L = riverLooks(w);
  const speedOf = (r: number, i: number) => L.rivers[r].speed[i];
  // 川の点から、水際からの距離が want ほどの陸の点を探す。
  const bank = (q: { x: number; y: number }, want: number) => {
    for (let d = 4; d < 500; d += 3)
      for (let a = 0; a < 24; a++) {
        const x = q.x + Math.cos((a / 24) * Math.PI * 2) * d, y = q.y + Math.sin((a / 24) * Math.PI * 2) * d, e = w.waterEdge(x, y);
        if (e > want && e < want + 5) return { x, y };
      }
    throw new Error('no bank');
  };
  const pts = w.rivers.flatMap((r, ri) => r.pts.map((p, i) => ({ x: p.x, y: p.y, w: p.w, v: speedOf(ri, i), i, n: r.pts.length })))
    .filter((p) => p.i > 3 && p.i < p.n - 3 && w.water.nearLake(p.x, p.y) < 0);
  const fast = pts.reduce((a, b) => (b.v > a.v ? b : a));
  const slow = pts.filter((p) => p.w > 10).reduce((a, b) => (b.v < a.v ? b : a));
  const at = (q: { x: number; y: number }) => waterSound(w, q.x, q.y, () => 0, speedOf);

  test('早瀬の岸は大きく荒く、淀みの岸は静か', () => {
    const f = at(bank(fast, 4)), s = at(bank(slow, 4));
    expect(f.loud).toBeGreaterThan(s.loud * 2);
    expect(f.rush).toBeGreaterThan(0.6);
    expect(s.rush).toBeLessThan(0.4);
  });

  test('離れるほど小さく、遠くでは聞こえない', () => {
    const near = at(bank(fast, 4)).loud, mid = at(bank(fast, 100)).loud, far = at(bank(fast, WATER_FAR + 20)).loud;
    expect(mid).toBeLessThan(near);
    expect(mid).toBeGreaterThan(0);
    expect(far).toBe(0);
  });

  test('水のある側から聞こえる', () => {
    // 川の点から真横（東と西）へたどって、水際から 30 ほど離れた陸に立つ。水は立った所から見て反対の側にある。
    for (const dir of [1, -1]) {
      let x = fast.x;
      while (w.waterEdge(x, fast.y) < 30 && Math.abs(x - fast.x) < 400) x += dir * 2;
      const s = waterSound(w, x, fast.y, (sx) => Math.sign(sx - x), speedOf);
      expect(Math.sign(s.pan)).toBe(-dir);
    }
  });

  test('凍った水は鳴らない', () => {
    const mode = w.riverMode;
    w.setRiverMode('frozen');
    try {
      expect(at(bank(fast, 4)).loud).toBe(0);
    } finally {
      w.setRiverMode(mode);
    }
  });
  test('冬の初めは、岸の氷を越えた先の流れが聞こえる（凍る前より小さく、凍りきるまでは鳴る）', () => {
    const wide = pts.filter((p) => p.w > 24).reduce((a, b) => (b.v > a.v ? b : a));
    const q = bank(wide, 4), before = at(q).loud;
    const mode = w.riverMode;
    w.setRiverMode('icing');
    try {
      const s = at(q).loud;
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(before);
    } finally {
      w.setRiverMode(mode);
    }
  });
});
