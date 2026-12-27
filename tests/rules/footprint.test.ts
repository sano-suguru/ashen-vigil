// モデルの上から見た形（足あと）の表は、モデルと食い違わない。
import { expect, test } from 'vitest';
import { FOOTPRINT_DATA } from '../../src/game/footprint-data';
import { MODEL_VARIANTS, type ModelName } from '../../src/art/models';
import { footSources } from '../../src/game/footprint';
import { footprintTable } from '../../tools/lib/footprint';
test('足あとの表は、いまのモデルから作った物と同じ（違ったら npm run gen:footprints）', () => { expect(FOOTPRINT_DATA).toEqual(footprintTable()); });

test('足あとを持つ建物は描画側で最後に足した形まで含んでいる', () => {
  const kinds = new Map<ModelName, number>();
  for (const [, name, v] of footSources()) {
    const k = name as ModelName;
    kinds.set(k, Math.max(kinds.get(k) ?? 0, v + 1));
  }
  const diff = [...kinds].filter(([k, n]) => n !== MODEL_VARIANTS[k]).map(([k, n]) => [k, n, MODEL_VARIANTS[k]]);
  expect(diff).toEqual([]);
});
