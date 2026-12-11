// 崖の置き方と形（設計書 §17）：崖は高地の大きな縁にだけ続き、形は地形の等高線に沿う。
import { describe, expect, test } from 'vitest';
import { CLIFF_MIN_CHAIN, CLIFF_MIN_HILL, CLIFF_PROP_GAP } from '../../src/world/world';
import { TCELL, TW, TH } from '../../src/world/terrain';
import { newGame, SEED } from '../helpers/game';
import { Ground } from '../../src/render/ground';
import { CHUNK } from '../../src/render/chunk';
import { faceLayer, type FaceSrc } from '../../src/render/cliffpaint';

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

test('崖の縁から足元までの帯には、ほかの物（木・岩・茂みなど）を置かない', () => {
  for (const seed of [SEED, SEED + 1, SEED + 2]) {
    const w = newGame(seed).world;
    for (const p of w.props) {
      if (p.kind === 'cliff') continue;
      expect(w.cliffs.onBand(p.x, p.y, CLIFF_PROP_GAP - 0.5), `シード ${seed} の ${p.kind} (${p.x | 0},${p.y | 0})`).toBe(false);
    }
  }
});

describe('崖の岩肌はカメラから見える向きでだけ描く（§17）', () => {
  const g = newGame();
  const w = g.world;
  const c = w.props.find((p) => p.kind === 'cliff' && !p.hidden)!;
  const cx = Math.floor(c.x / CHUNK), cy = Math.floor(c.y / CHUNK);
  const src = (new Ground(w) as unknown as { bakeChunk(w: unknown, cx: number, cy: number): { face: FaceSrc | null } }).bakeChunk(w, cx, cy).face!;

  test('こちらを向く崖には岩肌の壁を描き、奥を向く崖には描かない', () => {
    expect(src?.size, '岩肌を描くかもしれない点がある').toBeGreaterThan(50);
    const bw = src.x1 - src.x0 + 1, bh = src.y1 - src.y0 + 1;
    const out = { data: new Uint8ClampedArray(bw * bh * 4), width: bw, height: bh } as ImageData;
    let near = 0, far = 0;
    for (let rot = 0; rot < 8; rot++) {
      faceLayer(src, rot, CHUNK, cx * CHUNK, cy * CHUNK, w.seed, out);
      const a = (rot * Math.PI) / 4, dX = Math.sin(a), dY = Math.cos(a);
      for (let i = 0; i < src.size; i++) {
        // 縁のすぐ下（岩肌の上の方）だけを見る。
        if (src.f[i] < 0.9 || src.dv[i] < 4 || src.dv[i] > 6) continue;
        const facing = src.fx[i] * dX + src.fy[i] * dY;
        const px = src.idx[i] % CHUNK, py = (src.idx[i] - px) / CHUNK;
        const alpha = out.data[(px - src.x0 + (py - src.y0) * bw) * 4 + 3];
        if (facing > 0.6) { near++; expect(alpha, `向き ${rot} でこちらを向く点`).toBe(255); }
        if (facing < -0.2) { far++; expect(alpha, `向き ${rot} で奥を向く点`).toBe(0); }
      }
    }
    expect(near).toBeGreaterThan(20);
    expect(far).toBeGreaterThan(20);
  });
});
