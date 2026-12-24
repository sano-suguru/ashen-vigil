// モデルの上から見た形（足あと）の表は、モデルと食い違わない。
import { expect, test } from 'vitest';
import { FOOTPRINT_DATA } from '../../src/game/footprint-data';
import { footprintTable } from '../../tools/lib/footprint';
test('足あとの表は、いまのモデルから作った物と同じ（違ったら npm run gen:footprints）', () => { expect(FOOTPRINT_DATA).toEqual(footprintTable()); });
