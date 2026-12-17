// モデルの上から見た形のデータ（src/game/footprint-data.ts）を、モデルから作り直す。使い方：npm run gen:footprints
import { writeFileSync } from 'node:fs';
import { footprintSource } from '../../tests/helpers/footprint';

// バンドルしたファイルは tools/sim/.out/ に置かれて走る（run.mjs）。
writeFileSync(new URL('../../../src/game/footprint-data.ts', import.meta.url), footprintSource());
console.log('src/game/footprint-data.ts を書き直した。');
