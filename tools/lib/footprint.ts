// モデルの上から見た形の表を、モデルから作る。テスト（tests/rules/footprint.test.ts）が表と見比べ、npm run gen:footprints が書き直す。
import { buildModel, type ModelName } from '../../src/art/models';
import { footSources, FOOT_MIN_H } from '../../src/game/footprint';

export type FootRow = [number, number, number, string];

function fromModel(model: string, v: number, s: number): FootRow {
  const m = buildModel(model as ModelName, v), { w, d } = m;
  const bytes = new Uint8Array(Math.ceil((w * d) / 8));
  for (let y = 0; y < d; y++)
    for (let x = 0; x < w; x++)
      for (let z = Math.ceil(FOOT_MIN_H / s - 1e-6); z < m.h; z++) {
        if (!m.get(x, y, z)) continue;
        const i = x + y * w;
        bytes[i >> 3] |= 1 << (i & 7);
        break;
      }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return [w, d, s, btoa(bin)];
}

export function footprintTable(): Record<string, FootRow> {
  const out: Record<string, FootRow> = {};
  for (const [key, model, v, s] of footSources()) out[key] = fromModel(model, v, s);
  return out;
}
