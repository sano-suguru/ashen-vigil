import { describe, expect, test } from 'vitest';
import { buildModel, type ModelName } from '../../src/art/models';
import { bakePixels } from '../../src/render/stack';
import { BUILDING_SCALE } from '../../src/game/constants';
import type { VoxelModel } from '../../src/render/voxel';

describe('焼く処理の速い道', () => {
  // 傷んでいないモデルは、向きによらないキャッシュ（隣の空き方など）を作って使う速いコードパスで焼く。
  // 切れ（src を持つモデル）は元のコードパスで焼くので、src に自分を持たせたコピーで元のコードパスを通し、同じ画像になるかを比べる。
  const generic = (m: VoxelModel): VoxelModel => {
    const c = Object.assign(Object.create(Object.getPrototypeOf(m)), m) as VoxelModel;
    c.src = m;
    return c;
  };
  test('速い道と元の道で、焼いた色と面の向きが同じ', () => {
    // node には ImageData がないので、焼く間だけスタブを置く（light.test.ts と同じ）。
    const G = globalThis as { ImageData?: unknown };
    const had = G.ImageData;
    G.ImageData ??= class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} };
    try {
    for (const [name, v] of [['watchtower', 0], ['house', 1], ['smithy', 2], ['well', 0], ['storehouse', 0]] as [ModelName, number][]) {
      const m = buildModel(name, v);
      for (const i of [0, 3, 7, 12]) {
        const a = bakePixels(m, (i / 16) * Math.PI * 2, BUILDING_SCALE), b = bakePixels(generic(m), (i / 16) * Math.PI * 2, BUILDING_SCALE);
        expect(Buffer.from(a.color.data).equals(Buffer.from(b.color.data)), `${name}:${v} ${i} 色`).toBe(true);
        expect(Buffer.from(a.normal.data).equals(Buffer.from(b.normal.data)), `${name}:${v} ${i} 向き`).toBe(true);
      }
    }
    } finally {
      if (had === undefined) delete G.ImageData;
      else G.ImageData = had;
    }
  });
});
