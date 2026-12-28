import { describe, expect, test } from 'vitest';
import { buildModel, type ModelName } from '../../src/art/models';
import { bakePixels } from '../../src/render/stack';
import { BUILDING_SCALE } from '../../src/game/constants';
import { VoxelModel } from '../../src/render/voxel';

describe('焼く処理の速い道', () => {
  // 傷んでいないモデルは、向きによらないキャッシュ（隣の空き方など）を作って使う速いコードパスで焼く。
  // 切れ（src を持つモデル）は元のコードパスで焼くので、src に自分を持たせたコピーで元のコードパスを通し、同じ画像になるかを比べる。
  const generic = (m: VoxelModel): VoxelModel => {
    const c = Object.assign(Object.create(Object.getPrototypeOf(m)), m) as VoxelModel;
    c.src = m;
    return c;
  };
  function pixels(check: () => void) {
    // node には ImageData がないので、焼く間だけスタブを置く（light.test.ts と同じ）。
    const G = globalThis as { ImageData?: unknown };
    const had = G.ImageData;
    G.ImageData ??= class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} };
    try { check(); }
    finally {
      if (had === undefined) delete G.ImageData;
      else G.ImageData = had;
    }
  }
  test('速い道と元の道で、焼いた色と面の向きが同じ', () => pixels(() => {
    for (const [name, v] of [['watchtower', 0], ['house', 1], ['smithy', 2], ['well', 0], ['storehouse', 0]] as [ModelName, number][]) {
      const m = buildModel(name, v);
      for (const i of [0, 3, 7, 12]) {
        const a = bakePixels(m, (i / 16) * Math.PI * 2, BUILDING_SCALE), b = bakePixels(generic(m), (i / 16) * Math.PI * 2, BUILDING_SCALE);
        expect(Buffer.from(a.color.data).equals(Buffer.from(b.color.data)), `${name}:${v} ${i} 色`).toBe(true);
        expect(Buffer.from(a.normal.data).equals(Buffer.from(b.normal.data)), `${name}:${v} ${i} 向き`).toBe(true);
      }
    }
  }));

  test('小さな立て札の表面を行の間に落とさず、裏には写さない', () => pixels(() => {
    // 板を1マス前後するだけで、釜の絵と狼煙の印がそっくり消えていた。
    for (const [end, size] of [[12, 1.42], [12, 1.45], [11, 1.3], [19, 1.95], [8, 1]]) {
      for (const side of [0, 1, 2, 3]) {
        const m = new VoxelModel(24, 24, 16);
        const face = side < 2 ? end : end - 2;
        if (side % 2) {
          m.box(end - 2, 2, 0, end, 21, 14, 0x142614);
          m.box(face, 4, 4, face, 19, 10, 0xff0112);
        } else {
          m.box(2, end - 2, 0, 21, end, 14, 0x142614);
          m.box(4, face, 4, 19, face, 10, 0xff0112);
        }
        const red = (s: number) => {
          const p = bakePixels(m, Math.PI / 2 * s, size);
          let n = 0;
          for (let i = 0; i < p.color.data.length; i += 4) {
            if (p.color.data[i] > 120 && p.color.data[i + 1] < 10) n++;
          }
          return n;
        };
        expect(red(side), `${end}/${size}/${side}`).toBeGreaterThan(70);
        expect(red((side + 2) % 4), '裏面').toBe(0);
      }
    }
  }));
});
