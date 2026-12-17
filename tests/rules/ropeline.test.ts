// 新しい柵の線にかかる畑の杭と縄のモデル（設計書 §6。src/art/ropeline.ts）。
import { describe, expect, it } from 'vitest';
import { ropeLine, ropeLineVariant, ROPE_TIE } from '../../src/art/ropeline';
import type { VoxelModel } from '../../src/render/voxel';
import { Misses } from '../helpers/misses';

describe('杭と縄のモデル', () => {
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

  it('建て始める前の柵の区画に張る時は、終わりの角にも杭を打ち、ほかは畑の一辺と同じ', () => {
    const len = 80, PAD = 3, cy = 4;
    for (let s = 0; s < 16; s++) {
      const open = ropeLine(ropeLineVariant(len, s)), both = ropeLine(ropeLineVariant(len, s, true));
      // 終わりの角の杭の柱は、両端に打つ時だけ立ち、高さは始めの角の杭と同じ。
      const top = (m: VoxelModel, x: number) => { let t = -1; for (let z = 0; z < m.h; z++) if (m.get(x, cy, z)) t = z; return t; };
      expect(top(open, PAD + len + 1), `シード ${s}`).toBe(-1);
      expect(top(both, PAD + len + 1), `シード ${s}`).toBe(top(both, PAD + 1));
      // 始めの角から間の杭と縄までは変わらない（ボクセルごとに expect を呼ばず、違うボクセルを集めて一度に確かめる。expect は一回が重い）。
      const diff = new Misses();
      for (let x = 0; x < PAD + len - 2; x++) for (let y = 0; y < open.d; y++) for (let z = 0; z < open.h; z++)
        if (!Object.is(both.get(x, y, z), open.get(x, y, z))) diff.add(`(${x},${y},${z})`);
      diff.expectNone(`シード ${s} の違うボクセル`);
    }
  });
});
