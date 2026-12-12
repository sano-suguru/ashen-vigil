import { describe, expect, test } from 'vitest';
import { buildModel } from '../../src/art/models';
import { MAT, matOf } from '../../src/render/voxel';
import { shingleCourses } from '../../src/render/stack';
import { BUILDING_SCALE } from '../../src/game/constants';

describe('斜面に削って焼く板屋根', () => {
  test('妻壁の石は屋根の板の層まで上がらない（削った板の間から石の角が段ごとに覗かない）', () => {
    for (let v = 0; v < 7; v++) {
      const m = buildModel('house', v);
      const r = m.shingleRoof;
      if (!r) continue;
      let gable = 0;
      for (let y = 0; y < m.d; y++)
        for (let x = 0; x < m.w; x++)
          for (let z = 1; z < m.h - 1; z++) {
            const below = m.vox[m.idx(x, y, z - 1)], here = m.vox[m.idx(x, y, z)];
            // 屋根の板のすぐ下の石（妻壁の上端）は、屋根の一番下の層に入り込まない：その板の上にも、もう一層の板がある。
            if (!below || matOf(below) !== MAT.stone || !here || matOf(here) !== MAT.shingle) continue;
            gable++;
            expect(matOf(m.vox[m.idx(x, y, z + 1)]), `${v} ${x},${y},${z}`).toBe(MAT.shingle);
          }
      expect(gable, `${v}`).toBeGreaterThan(0);
    }
  });

  test('板の段は、棟の段のほかは段ごとに重なりの幅が違い、どの画素もちょうど一つの段に入る', () => {
    const r = buildModel('house', 1).shingleRoof!;
    const sides = shingleCourses(r, BUILDING_SCALE);
    for (const cs of sides) {
      expect(cs.pitch[0]).toBe(4);
      expect(new Set(cs.pitch.slice(1, 8)).size).toBeGreaterThan(1);
      for (let y = 0; y < cs.of.length; y++) {
        const c = cs.of[y];
        expect(y).toBeGreaterThanOrEqual(cs.top[c]);
        expect(y).toBeLessThan(cs.top[c] + cs.pitch[c]);
      }
    }
    // 東西の斜面で段の並びは別。
    expect(Array.from(sides[0].pitch.slice(0, 8))).not.toEqual(Array.from(sides[1].pitch.slice(0, 8)));
  });
});
