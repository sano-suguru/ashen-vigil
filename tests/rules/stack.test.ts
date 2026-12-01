// 積み重ねの絵の元になる、細かいモデル（設計書 §10：建物などのドットを人物の細かさにそろえる）。
import { describe, expect, test } from 'vitest';
import { buildModel } from '../../src/art/models';
import { fineModel } from '../../src/render/stack';
import { colorSalt, hash3, pick } from '../../src/render/voxel';

const BIG = [['ruin', 0], ['ruin', 2], ['chapel', 0], ['house', 1], ['altar', 0], ['stonewall', 0]] as const;

describe('細かいモデル', () => {
  test('形は元のモデルのまま（1 ボクセルが縦横高さ 2 つずつに割れるだけ）', () => {
    for (const [name, v] of BIG) {
      const c = buildModel(name, v), f = fineModel(name, v);
      expect([f.w, f.d, f.h, f.fine]).toEqual([c.w * 2, c.d * 2, c.h * 2, 2]);
      for (let z = 0; z < f.h; z++)
        for (let y = 0; y < f.d; y++)
          for (let x = 0; x < f.w; x++) {
            const has = f.vox[f.idx(x, y, z)] !== 0, had = c.vox[c.idx(x >> 1, y >> 1, z >> 1)] !== 0;
            if (has !== had) throw new Error(`${name}:${v} の (${x}, ${y}, ${z}) で形が違う`);
          }
    }
  });

  test('割ったボクセルどうしで色が変わり、元のボクセルの大きさの色の塊がほどける', () => {
    for (const [name, v] of BIG) {
      const f = fineModel(name, v);
      let blocks = 0, mixed = 0;
      for (let z = 0; z < f.h; z += 2)
        for (let y = 0; y < f.d; y += 2)
          for (let x = 0; x < f.w; x += 2) {
            const c0 = f.vox[f.idx(x, y, z)];
            if (!c0) continue;
            blocks++;
            for (let k = 1; k < 8; k++) if (f.vox[f.idx(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))] !== c0) { mixed++; break; }
          }
      expect(mixed / blocks, `${name}:${v}`).toBeGreaterThan(0.3);
    }
  });

  test('作り終えたら色の塩は 0 に戻り、ハッシュと色の選び方は普段どおり', () => {
    const before = [hash3(3, 4, 5), pick([1, 2, 3, 4, 5, 6, 7], 8, 9, 10)];
    fineModel('ruin', 1);
    expect(colorSalt()).toBe(0);
    expect([hash3(3, 4, 5), pick([1, 2, 3, 4, 5, 6, 7], 8, 9, 10)]).toEqual(before);
  });
});
