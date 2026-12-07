// 新しい柵の線にかかる畑の杭と縄の模型（設計書 §6。src/art/ropeline.ts）。
import { describe, expect, it } from 'vitest';
import { ropeLine, ropeLineChunks, ropeLineVariant } from '../../src/art/ropeline';
import type { VoxelModel } from '../../src/render/voxel';

/** 模型の、x がこの範囲の物を数える。 */
function count(m: VoxelModel, x0 = 0, x1 = m.w): number {
  let n = 0;
  for (let z = 0; z < m.h; z++) for (let y = 0; y < m.d; y++) for (let x = x0; x < x1; x++) if (m.get(x, y, z)) n++;
  return n;
}

describe('杭と縄の模型', () => {
  it('切れは互いに重ならず、すべての切れに何かがある', () => {
    for (const len of [92, 112]) {
      const { width, count: n } = ropeLineChunks(len);
      const seen = new Uint8Array(width);
      for (let k = 0; k < n; k++) {
        const m = ropeLine(ropeLineVariant(len, 5, k));
        expect(m.w).toBe(width);
        expect(count(m), `len ${len} 切れ ${k}`).toBeGreaterThan(0);
        for (let x = 0; x < width; x++) if (count(m, x, x + 1)) { expect(seen[x], `len ${len} x ${x}`).toBe(0); seen[x] = 1; }
      }
    }
  });

  it('角の杭は辺の揃わなさの種によらず同じ所・同じ高さに立ち、縄の端はその杭の結ぶ高さに届く', () => {
    const len = 112, PAD = 3, cy = 4;
    const { count: n } = ropeLineChunks(len);
    const first = (seed: number) => ropeLine(ropeLineVariant(len, seed, 0));
    const last = (seed: number) => ropeLine(ropeLineVariant(len, seed, n - 1));
    // 始めの角の杭の柱（2 × 2）と、その頭の高さ。
    const pillar = (m: VoxelModel) => {
      const cells: string[] = [];
      for (let z = 0; z <= 9; z++) for (const x of [PAD, PAD + 1]) for (const y of [cy, cy + 1]) if (m.get(x, y, z)) cells.push(`${x},${y},${z}`);
      let top = 0;
      for (let z = 0; z < m.h; z++) if (m.get(PAD, cy, z)) top = z;
      return { cells, top };
    };
    const base = pillar(first(0));
    expect(base.cells.length).toBe(40);
    // 縄を結ぶ高さ：始めの角の杭に巻いた結び目（杭の外側のこぶ）の高さ。
    let tie = -1;
    for (let z = 0; z < 30; z++) if (first(0).get(PAD - 1, cy, z)) tie = z;
    expect(tie).toBeGreaterThan(0);
    for (let s = 0; s < 16; s++) {
      expect(pillar(first(s)), `種 ${s}`).toEqual(base);
      // 終わりの角（次の辺が杭を打つ所）で、縄は同じ高さに着く。
      const zs: number[] = [];
      for (let z = 0; z < 30; z++) if (last(s).get(PAD + len, cy, z)) zs.push(z);
      expect(zs, `種 ${s}`).toEqual([tie]);
    }
  });
});
