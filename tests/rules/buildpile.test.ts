// 建てている建物の脇の、資材の山のモデル（設計書 §33 普請の見た目。src/art/buildpile.ts）。
import { describe, expect, it } from 'vitest';
import { buildPile, buildPileVariant, BUILD_PILE_VARIANTS, PILE_LOGS, PILE_STONES, PILE_SEEDS } from '../../src/art/buildpile';
import type { VoxelModel } from '../../src/render/voxel';

const filled = (m: VoxelModel) => {
  const s = new Set<number>();
  for (let i = 0; i < m.vox.length; i++) if (m.vox[i]) s.add(i);
  return s;
};
/** 丸太の側（モデルの西）と石の側（東）の、埋まったボクセルの数。 */
const sides = (m: VoxelModel) => {
  let logs = 0, stones = 0;
  for (let z = 0; z < m.h; z++) for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) if (m.get(x, y, z)) (x < 18 ? logs++ : stones++);
  return { logs, stones };
};

describe('資材の山のモデル', () => {
  it('番号は丸太・石・シードのどの組でも重ならず、範囲に収まる', () => {
    const seen = new Set<number>();
    for (let l = 0; l <= PILE_LOGS; l++) for (let s = 0; s <= PILE_STONES; s++) for (let k = 0; k < PILE_SEEDS; k++) seen.add(buildPileVariant(l, s, k));
    expect(seen.size).toBe(BUILD_PILE_VARIANTS);
    expect(Math.max(...seen)).toBe(BUILD_PILE_VARIANTS - 1);
  });

  it('使うのは上に積んだ物から：数が減った山は、多い山からボクセルを取り去っただけの形', () => {
    for (let k = 0; k < PILE_SEEDS; k++) {
      for (let l = 1; l <= PILE_LOGS; l++) {
        const more = filled(buildPile(buildPileVariant(l, 0, k))), less = filled(buildPile(buildPileVariant(l - 1, 0, k)));
        expect(less.size).toBeLessThan(more.size);
        for (const i of less) expect(more.has(i)).toBe(true);
      }
      for (let s = 1; s <= PILE_STONES; s++) {
        const more = filled(buildPile(buildPileVariant(0, s, k))), less = filled(buildPile(buildPileVariant(0, s - 1, k)));
        expect(less.size).toBeLessThan(more.size);
        for (const i of less) expect(more.has(i)).toBe(true);
      }
    }
  });

  it('丸太は西、石は東に分かれて積む（石のない建物では丸太だけ）', () => {
    expect(sides(buildPile(buildPileVariant(PILE_LOGS, 0, 3)))).toMatchObject({ stones: 0 });
    expect(sides(buildPile(buildPileVariant(0, PILE_STONES, 3)))).toMatchObject({ logs: 0 });
    expect(filled(buildPile(buildPileVariant(0, 0, 3))).size).toBe(0);
  });

  it('丸太の端の揃い方は山ごとに違う（どの普請も同じ山に見えないように）', () => {
    const shapes = new Set<string>();
    for (let k = 0; k < PILE_SEEDS; k++) shapes.add([...filled(buildPile(buildPileVariant(PILE_LOGS, 0, k)))].join(','));
    expect(shapes.size).toBe(PILE_SEEDS);
  });
});
