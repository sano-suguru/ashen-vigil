// モデルの上から見た形（足あと）の表を、モデルから作る（src/game/footprint.ts）。
// テスト（tests/rules/footprint.test.ts）が表と見比べ、ツール（npm run gen:footprints）が表を書き直す。
import { buildModel, MODEL_VARIANTS, type ModelName } from '../../src/art/models';
import { footSources, FOOT_MIN_H } from '../../src/game/footprint';
import { BUILD_DEFS, BODY_MIN_Z, isWall } from '../../src/game/buildings';
import type { BuildingType } from '../../src/game/types';

export type FootRow = [number, number, number, string];

/** モデル（いくつかの型なら重ねた形）から、膝より高い柱のビット列を作る。型の大きさが揃わなければ null。 */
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

export interface ModelRow {
  size: [number, number];
  body?: [number, number, number, number, number, number][];
  light?: [number, number, number];
}

/** モデルの幅・奥行きと、高さ BODY_MIN_Z 段より上にある物の外枠（モデルのマス。x1・y1 は含まない）。 */
function bodyBox(model: ModelName, v: number): [number, number, number, number, number, number] {
  const m = buildModel(model, v);
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let z = BODY_MIN_Z; z < m.h; z++)
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++)
        if (m.get(x, y, z)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
  return [m.w, m.d, x0, y0, x1, y1];
}

/**
 * 建物のモデルごとの大きさ・体・灯りの表（src/game/buildings.ts・light.ts が読む）。
 * 大きさは一つ目の型のモデルの幅と奥行き。体は家は型ごと（型ごとにモデルの大きさも持つ）、ほかは型を通して重ねた外枠を一つ（柵・門と歩ける建物は持たない）。
 * 灯りは一つ目の型の一つ目の灯りの位置（モデルのマスの座標）。
 */
export function modelTable(): Record<string, ModelRow> {
  const out: Record<string, ModelRow> = {};
  // 聖堂の格ごとのモデル（祈りの場・木の礼拝堂）は、聖堂と同じ建物の型で描き分ける（buildings.ts の modelOf）。
  const sources: [string, ModelName][] = [...Object.entries(BUILD_DEFS).map(([t, d]) => [t, d.model] as [string, ModelName]), ['chapel', 'shrine'], ['chapel', 'woodchapel']];
  for (const [type, name] of sources) {
    const def = BUILD_DEFS[type as BuildingType];
    if (out[name]) continue;
    const m = buildModel(name, 0);
    const row: ModelRow = { size: [m.w, m.d] };
    if (!def.walkable && !isWall(type as BuildingType)) {
      const boxes = Array.from({ length: MODEL_VARIANTS[name] }, (_, v) => bodyBox(name, v));
      row.body = name === 'house' ? boxes : [boxes.reduce((a, b) => [a[0], a[1], Math.min(a[2], b[2]), Math.min(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])])];
    }
    const lt = m.lights[0];
    if (lt) row.light = [lt.x, lt.y, lt.z];
    out[name] = row;
  }
  return out;
}

/** 表のファイル（src/game/footprint-data.ts）の中身。 */
export function footprintSource(): string {
  const rows = Object.entries(footprintTable()).map(([k, v]) => `  '${k}': [${v![0]}, ${v![1]}, ${v![2]}, '${v![3]}'],`);
  const models = Object.entries(modelTable()).map(([k, v]) => {
    const parts = [`size: [${v.size.join(', ')}]`];
    if (v.body) parts.push(`body: [${v.body.map((b) => `[${b.join(', ')}]`).join(', ')}]`);
    if (v.light) parts.push(`light: [${v.light.join(', ')}]`);
    return `  ${k}: { ${parts.join(', ')} },`;
  });
  return `// モデルから作ったフットプリントのテーブル（footprint.ts・buildings.ts・light.ts が import する）。描画の側（src/art）を import せずに済むよう、ここに置く。
// 手で書かず、モデルを作り直したら npm run gen:footprints で再生成する（tests/rules/footprint.test.ts が不一致を検出する）。

/** モデルの上から見た形：[モデルの幅, 奥行き, モデルのマスの大きさ, 膝より高い柱のビット列（base64）] */
export const FOOTPRINT_DATA: Record<string, readonly [number, number, number, string]> = {
${rows.join('\n')}
};

/**
 * 建物のモデルごとのテーブル（モデルのマス）。size：一つ目の型の幅と奥行き。
 * body：[その型のモデルの幅, 奥行き, x0, y0, x1, y1]。モデルの高さ 4 段より上のバウンディングボックス（x1・y1 は含まない）。家は型ごと、ほかは型を通して一つ。柵・門と歩ける建物にはない。
 * light：一つ目の型の一つ目の灯り [x, y, z]。
 */
export const MODEL_DATA: Record<string, { readonly size: readonly [number, number]; readonly body?: readonly (readonly [number, number, number, number, number, number])[]; readonly light?: readonly [number, number, number] }> = {
${models.join('\n')}
};
`;
}
