// 崖の置き方と形（設計書 §17）：崖は高地の大きな縁にだけ続き、形は地形の等高線に沿う。
import { describe, expect, test } from 'vitest';
import { CLIFF_MIN_CHAIN, CLIFF_MIN_HILL } from '../../src/world/world';
import { TCELL, TW, TH } from '../../src/world/terrain';
import { newGame } from '../helpers/game';

describe('崖（§17）', () => {
  const g = newGame();
  const w = g.world, t = w.terrain, levels = t.cliffLevels;
  const cliffs = w.props.filter((p) => p.kind === 'cliff');

  test('崖は、小さな丘の頂を囲まず、短くしか続かない所にも置かない', () => {
    expect(cliffs.length, '崖がある').toBeGreaterThan(50);
    // 同じ等高線で隣り合う崖をたどった並びの長さ。
    for (const p of cliffs) {
      const seen = new Set([p]), stack = [p];
      while (stack.length && seen.size < CLIFF_MIN_CHAIN) {
        const a = stack.pop()!;
        for (const b of cliffs)
          if (!seen.has(b) && b.level === a.level && Math.hypot(a.x - b.x, a.y - b.y) < TCELL * 1.6) { seen.add(b); stack.push(b); }
      }
      expect(seen.size, `崖 (${p.x | 0},${p.y | 0}) の並び`).toBeGreaterThanOrEqual(CLIFF_MIN_CHAIN);
    }
    // 崖の高い側の、その等高線より高いマスのかたまりの広さ。
    for (const p of cliffs) {
      const L = levels[p.level!];
      const tx = Math.floor(p.x / TCELL), ty = Math.floor(p.y / TCELL);
      let s0 = -1;
      for (let dy = -1; dy <= 1 && s0 < 0; dy++) for (let dx = -1; dx <= 1 && s0 < 0; dx++) { const k = tx + dx + (ty + dy) * TW; if (t.h[k] >= L) s0 = k; }
      expect(s0, '崖のそばに高い側がある').toBeGreaterThanOrEqual(0);
      const seen = new Set([s0]), stack = [s0];
      while (stack.length && seen.size < CLIFF_MIN_HILL) {
        const k = stack.pop()!, kx = k % TW;
        for (const j of [kx > 0 ? k - 1 : -1, kx < TW - 1 ? k + 1 : -1, k - TW, k + TW])
          if (j >= 0 && j < TW * TH && !seen.has(j) && t.h[j] >= L) { seen.add(j); stack.push(j); }
      }
      expect(seen.size, `崖 (${p.x | 0},${p.y | 0}) の丘`).toBeGreaterThanOrEqual(CLIFF_MIN_HILL);
    }
  });

  test('崖の物は自分の等高線の上にあり、隣の崖との間で崖が低くならない', () => {
    const m = w.cliffs;
    for (const p of cliffs) {
      expect(m.at(p.x, p.y, 20), `崖 (${p.x | 0},${p.y | 0})`).toBe(true);
      expect(m.li).toBe(p.level);
      expect(Math.abs(m.v)).toBeLessThan(2);
      expect(m.f).toBeCloseTo(1, 5);
    }
    for (const a of cliffs)
      for (const b of cliffs) {
        if (a === b || a.level !== b.level) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 20) continue;
        m.at((a.x + b.x) / 2, (a.y + b.y) / 2, 20);
        expect(m.f, '隣の崖との間').toBeCloseTo(1, 5);
      }
  });
});
