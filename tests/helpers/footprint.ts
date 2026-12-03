// 模型の上から見た形（足あと）の表を、模型から作る（src/game/footprint.ts）。
// 確かめ（tests/rules/footprint.test.ts）が表と見比べ、道具（npm run gen:footprints）が表を書き直す。
import { buildModel, type ModelName } from '../../src/art/models';
import { footSources, FOOT_MIN_H } from '../../src/game/footprint';

export type FootRow = [number, number, number, string];

/** 模型（いくつかの型なら重ねた形）から、膝より高い柱のビット列を作る。型の大きさが揃わなければ null。 */
export function fromModel(model: string, variants: number[], s: number): FootRow | null {
  const ms = variants.map((v) => buildModel(model as ModelName, v));
  const w = ms[0].w, d = ms[0].d;
  if (ms.some((m) => m.w !== w || m.d !== d)) return null;
  const bytes = new Uint8Array(Math.ceil((w * d) / 8));
  for (const m of ms)
    for (let y = 0; y < d; y++)
      for (let x = 0; x < w; x++)
        for (let z = 0; z < m.h; z++) {
          if (z * s < FOOT_MIN_H - 1e-6 || !m.get(x, y, z)) continue;
          const i = x + y * w;
          bytes[i >> 3] |= 1 << (i & 7);
          break;
        }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return [w, d, s, btoa(bin)];
}

/** 表のすべての形。 */
export function footprintTable(): Record<string, FootRow | null> {
  const out: Record<string, FootRow | null> = {};
  for (const [key, model, variants, s] of footSources()) out[key] = fromModel(model, variants, s);
  return out;
}

/** 表のファイル（src/game/footprint-data.ts）の中身。 */
export function footprintSource(): string {
  const rows = Object.entries(footprintTable()).map(([k, v]) => `  '${k}': [${v![0]}, ${v![1]}, ${v![2]}, '${v![3]}'],`);
  return `// 模型の上から見た形の表（footprint.ts）。手で書かず、模型を作り直したら npm run gen:footprints で作り直す
// （tests/rules/footprint.test.ts が食い違いを知らせる）。
// [模型の幅, 奥行き, 模型のマスの大きさ, 膝より高い柱のビット列（base64）]
export const FOOTPRINT_DATA: Record<string, readonly [number, number, number, string]> = {
${rows.join('\n')}
};
`;
}
