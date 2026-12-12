// 坂に立つ柵・石壁・踏み台を、長さの向きに切って切れごとに地面に立てる（render/pieces.ts・art/models.ts の wallPiece）。
import { describe, expect, test } from 'vitest';
import { buildModel, pieceSpan, pieceVariant, PIECE_BASES, PIECE_COUNTS } from '../../src/art/models';
import { pieceBase, wallPieces, PIECE_RISE } from '../../src/render/pieces';
import { BUILDING_SCALE } from '../../src/game/constants';

describe('切れの模型', () => {
  test('切れを並べ直すと、元の模型とボクセルが一つずつ同じになる', () => {
    for (const base of PIECE_BASES)
      for (let v = 0; v < (base === 'fencestep' ? 1 : 3); v++) {
        const whole = buildModel(base, v);
        for (const n of PIECE_COUNTS.slice(1)) {
          let x0 = 0;
          for (let p = 0; p < n; p++) {
            const m = buildModel('wallpiece', pieceVariant(base, v, n, p)), [a, b] = pieceSpan(whole.w, n, p);
            expect(a).toBe(x0); // 隙間も重なりもなく続く
            expect([m.w, m.d, m.h]).toEqual([b - a, whole.d, whole.h]);
            for (let z = 0; z < m.h; z++) for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++)
              expect(m.vox[m.idx(x, y, z)]).toBe(whole.vox[whole.idx(x + a, y, z)]);
            x0 = b;
          }
          expect(x0).toBe(whole.w);
        }
      }
  });

  test('柵の切れ目は杭と杭の間に来る（杭を縦に割って、半分ずつ違う高さに立てない）', () => {
    const m = buildModel('palisade', 0);
    for (const n of PIECE_COUNTS.slice(1))
      for (let p = 1; p < n; p++) {
        const [x] = pieceSpan(m.w, n, p);
        expect(x % 2).toBe(0); // 杭 i は x = 2i・2i+1 の二列
      }
  });

  test('門は切らない', () => {
    expect(pieceBase('palisade_gate')).toBeNull();
    expect(pieceBase('stonewall_gate')).toBeNull();
    expect(pieceBase('palisade')).toBe('palisade');
    expect(pieceBase('fencestep')).toBe('fencestep');
  });
});

describe('切り方', () => {
  const W = 32, L = W * BUILDING_SCALE;

  test('平らな所では切らない', () => {
    expect(wallPieces(() => 7, 100, 100, 0.3, W, BUILDING_SCALE).n).toBe(1);
  });

  test('坂では、どの切れの中でも地面の高さの差が PIECE_RISE に収まるまで細かく切る', () => {
    // 坂の向きと物の向きをいろいろに変え、坂の急さも変える。
    for (const slope of [0.05, 0.1, 0.2, 0.35])
      for (const rot of [0, 0.4, 1.2, 2.5])
        for (const dir of [0, 0.7, 2]) {
          const lift = (x: number, y: number) => 20 + slope * (x * Math.cos(dir) + y * Math.sin(dir));
          const { n, at } = wallPieces(lift, 300, 200, rot, W, BUILDING_SCALE);
          expect(at.length).toBe(n);
          const piece = L / n, c = Math.cos(rot), s = Math.sin(rot);
          for (const p of at) {
            const h = [-1, 1].map((k) => lift(p.x + c * k * piece / 2, p.y + s * k * piece / 2));
            expect(Math.abs(h[1] - h[0])).toBeLessThanOrEqual(PIECE_RISE + 1e-9);
          }
          // 坂がゆるければ、要るより細かくは切らない。
          const rise = slope * L * Math.abs(Math.cos(rot - dir));
          if (n > 1) expect(rise / (n / 2)).toBeGreaterThan(PIECE_RISE);
        }
  });

  test('切れの真ん中は、物の線の上に等しい間で並ぶ', () => {
    const rot = 0.8, { n, at } = wallPieces((x) => x * 0.3, 500, 400, rot, W, BUILDING_SCALE);
    expect(n).toBeGreaterThan(1);
    const step = L / n;
    at.forEach((p, i) => {
      const t = -L / 2 + step * (i + 0.5);
      expect(p.x).toBeCloseTo(500 + Math.cos(rot) * t, 6);
      expect(p.y).toBeCloseTo(400 + Math.sin(rot) * t, 6);
    });
  });
});
