// モデルのフットプリントの表（src/game/footprint-data.ts）を作り直す。npm run gen:footprints
import { writeFileSync } from 'node:fs';
import { footprintTable } from './lib/footprint';

const rows = Object.entries(footprintTable()).map(([k, [w, d, s, b, height]]) => `  '${k}': [${w}, ${d}, ${s}, '${b}', ${height}],`);
writeFileSync('src/game/footprint-data.ts', `// モデルから作ったフットプリントの表（footprint.ts が使う）。描画の側（src/art）を import せずに済むよう、ここに置く。
// 手で書かず、モデルを作り直したら npm run gen:footprints で再生成する（tests/rules/footprint.test.ts が食い違いを検出する）。

/** モデルの上から見た形：[モデルの幅, 奥行き, モデルのマスの大きさ, 膝より高い柱のビット列（base64）, 見下ろした時に後ろを隠す高さ] */
export const FOOTPRINT_DATA: Record<string, readonly [number, number, number, string, number]> = {
${rows.join('\n')}
};
`);
console.log(`${rows.length} 個の形を書いた`);
