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
  it('切れは辺を隙間なく分け、どの切れにも何かがあり、杭を二つに割らない', () => {
    for (const len of [92, 112]) for (let seed = 0; seed < 16; seed++) {
      const { width, bounds } = ropeLineChunks(len, seed);
      expect(bounds[0]).toBe(0);
      expect(bounds[bounds.length - 1]).toBe(width);
      for (let k = 0; k + 1 < bounds.length; k++) {
        const m = ropeLine(ropeLineVariant(len, seed, k));
        const at = `len ${len} 種 ${seed} 切れ ${k}`;
        expect(m.w, at).toBe(bounds[k + 1] - bounds[k]);
        expect(count(m), at).toBeGreaterThan(0);
        // 地面近くにあるのは杭の根元だけ。切れの両端の列に根元があれば、杭が境で割れている。
        for (const x of [0, m.w - 1]) for (let y = 0; y < m.d; y++) for (let z = 0; z <= 2; z++) expect(m.get(x, y, z), `${at} x ${x}`).toBe(0);
      }
    }
  });

  it('角の杭は辺の揃わなさの種によらず同じ所・同じ高さに立ち、縄の端はその杭の結ぶ高さに届く', () => {
    const len = 112, PAD = 3, cy = 4;
    const first = (seed: number) => ropeLine(ropeLineVariant(len, seed, 0));
    const lastOf = (seed: number) => { const { bounds } = ropeLineChunks(len, seed); return { m: ropeLine(ropeLineVariant(len, seed, bounds.length - 2)), lo: bounds[bounds.length - 2] }; };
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
      const { m, lo } = lastOf(s);
      for (let z = 0; z < 30; z++) if (m.get(PAD + len - lo, cy, z)) zs.push(z);
      expect(zs, `種 ${s}`).toEqual([tie]);
    }
  });
});
