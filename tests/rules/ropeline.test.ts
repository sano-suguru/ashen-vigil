// 新しい柵の線にかかる畑の杭と縄の模型（設計書 §6。src/art/ropeline.ts）。
import { describe, expect, it } from 'vitest';
import { ropeLine, ropeLineVariant, ROPE_TIE } from '../../src/art/ropeline';
import type { VoxelModel } from '../../src/render/voxel';

describe('杭と縄の模型', () => {
  it('角の杭は辺の揃わなさのシードによらず同じ所・同じ高さに立ち、縄の端は次の辺の角の杭の結ぶ高さに着く', () => {
    const len = 112, PAD = 3, cy = 4;
    // 始めの角の杭の柱（2 × 2）と、その頭の高さ。
    const pillar = (m: VoxelModel) => {
      const cells: string[] = [];
      for (let z = 0; z <= 9; z++) for (const x of [PAD, PAD + 1]) for (const y of [cy, cy + 1]) if (m.get(x, y, z)) cells.push(`${x},${y},${z}`);
      let top = 0;
      for (let z = 0; z < m.h; z++) if (m.get(PAD, cy, z)) top = z;
      return { cells, top };
    };
    const base = pillar(ropeLine(ropeLineVariant(len, 0)));
    expect(base.cells.length).toBe(40);
    for (let s = 0; s < 16; s++) {
      const m = ropeLine(ropeLineVariant(len, s));
      expect(pillar(m), `シード ${s}`).toEqual(base);
      // 始めの角の結び目（杭の外側のこぶ）と、終わりの角（次の辺が杭を打つ所）に着く縄は、同じ高さ。
      expect(m.get(PAD - 1, cy, ROPE_TIE), `シード ${s}`).toBeGreaterThan(0);
      const zs: number[] = [];
      for (let z = 0; z < m.h; z++) if (m.get(PAD + len, cy, z)) zs.push(z);
      expect(zs, `シード ${s}`).toEqual([ROPE_TIE]);
    }
  });

  it('杭の並びはシードごとに違う（どの畑も同じ縄張りに見えないように）', () => {
    const shapes = new Set<string>();
    for (let s = 0; s < 16; s++) {
      const m = ropeLine(ropeLineVariant(112, s));
      const tops: number[] = [];
      for (let x = 0; x < m.w; x++) { let t = 0; for (let z = 0; z < m.h; z++) if (m.get(x, 4, z)) t = z; tops.push(t); }
      shapes.add(tops.join(','));
    }
    expect(shapes.size).toBe(16);
  });
});
