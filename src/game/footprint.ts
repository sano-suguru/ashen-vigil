// モデルの上から見た形（フットプリント）。歩けるマスで物を塞ぐ形に使う（設計書 §31「見た目とマス」）。
// 膝より高い所（地面から 10 単位以上の高さに何かある柱）だけを形に入れ、低い土台・瓦礫・草は通れる。
// ただし縁に囲まれた穴の底（FILL_INSIDE）は、低くても形に入れる。
// 描画の側（src/art）を import せずに済むよう、モデルから作った形を表（footprint-data.ts）にしまっておく。
// モデルを作り直したら tests/rules/footprint.test.ts が食い違いを知らせ、npm run gen:footprints で表を再生成できる。
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_ } from './constants';
import { FOOTPRINT_DATA } from './footprint-data';
// Vitest でループの中の import した値が遅くならないよう、ローカル変数にコピーする（AGENTS.md）。
const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_;

/** この高さ（ワールドの単位）より上に何かある柱を、塞ぐ形に入れる。建物の体（モデルの 4 段 × 2.5）と同じ。 */
export const FOOT_MIN_H = 10;

export interface Footprint {
  /** モデルの幅・奥行き（モデルのマス）。 */
  w: number;
  d: number;
  /** モデルのマス一つのワールドでの大きさ。 */
  s: number;
  /** w × d の、膝より高い柱か（行ごと、x が先）。 */
  bits: Uint8Array;
  /** 真ん中から形の端までの最も遠い距離（ワールドの単位）。 */
  reach: number;
}

const cache = new Map<string, Footprint | null>();

/** 表の文字列（base64 のビット列）を形にデコードする。 */
function decode(w: number, d: number, s: number, b64: string): Footprint {
  const raw = atob(b64);
  const bits = new Uint8Array(w * d);
  let reach = 0;
  for (let i = 0; i < w * d; i++) {
    if (!((raw.charCodeAt(i >> 3) >> (i & 7)) & 1)) continue;
    bits[i] = 1;
    const x = (i % w) + 0.5 - w / 2, y = Math.floor(i / w) + 0.5 - d / 2;
    reach = Math.max(reach, (Math.hypot(x, y) + 0.71) * s);
  }
  return { w, d, s, bits, reach };
}

/**
 * 縁に囲まれた内も塞ぐ形：石切り場の奈落（目印の 8 番）。底は低いので膝の高さの決まりでは歩けるマスになるが、
 * 穴の底へは降りられず、縁に囲まれて外からも行けない。歩けるままだと、世界を作る時に物がそこへ置かれる。
 */
const FILL_INSIDE = new Set(['landmark:8']);

/** 形の外から、塞がない所を伝って行けない所を塞ぐ。 */
function fillInside(f: Footprint): void {
  const { w, d, bits } = f, out = new Uint8Array(w * d), stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, x + (d - 1) * w);
  for (let y = 0; y < d; y++) stack.push(y * w, w - 1 + y * w);
  while (stack.length) {
    const i = stack.pop()!;
    if (out[i] || bits[i]) continue;
    out[i] = 1;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (d - 1)) stack.push(i + w);
  }
  for (let i = 0; i < w * d; i++) if (!out[i]) bits[i] = 1;
}

/** 形の名前：家は型ごと（`house:2`）、ほかの建物は型を通した一つ（`chapel`）、地形の物は型ごと（`ruin:3`）。 */
export function footprint(key: string): Footprint | null {
  let f = cache.get(key);
  if (f !== undefined) return f;
  const e = FOOTPRINT_DATA[key];
  f = e ? decode(e[0], e[1], e[2], e[3]) : null;
  if (f && FILL_INSIDE.has(key)) fillInside(f);
  cache.set(key, f);
  return f;
}

let maxReach = -1;

/** どの形の reach も超えない長さ（形をデコードせずに、表の大きさから見積もる）。 */
export function maxFootReach(): number {
  if (maxReach < 0) {
    maxReach = 0;
    for (const e of Object.values(FOOTPRINT_DATA)) maxReach = Math.max(maxReach, (Math.hypot(e[0], e[1]) / 2 + 0.71) * e[2]);
  }
  return maxReach;
}

/**
 * フットプリントの形を囲む四角（モデルの真ん中から、向きに沿った横 u と前後 v の範囲。ワールドの単位）。
 * 人と同じ解像度の小さなモデル（壁が 2 単位ほど）は、マスの真ん中だけで見ると壁の行を飛ばすので、この四角で塞ぐ（world.ts の場面の建物）。
 */
export function footBox(f: Footprint): [number, number, number, number] {
  let x0 = f.w, x1 = -1, y0 = f.d, y1 = -1;
  for (let y = 0; y < f.d; y++) for (let x = 0; x < f.w; x++) if (f.bits[x + y * f.w]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [(x0 - f.w / 2) * f.s, (x1 + 1 - f.w / 2) * f.s, (y0 - f.d / 2) * f.s, (y1 + 1 - f.d / 2) * f.s];
}

/**
 * (x, y) に向き rot で置いた形が覆うマスを、一つずつ渡す。マスの真ん中が膝より高い柱の上にあるマスだけ
 * （建物の体と同じ決まり。マスより細い物は、マスの真ん中にかかった時だけ塞ぐ）。渡した数を返す。
 */
export function eachFootCell(f: Footprint, x: number, y: number, rot: number, each: (k: number) => void): number {
  const ca = Math.cos(rot), sa = Math.sin(rot);
  const R = f.reach + CELL;
  const gx0 = Math.max(0, Math.floor((x - R) / CELL)), gx1 = Math.min(GRID_W - 1, Math.floor((x + R) / CELL));
  const gy0 = Math.max(0, Math.floor((y - R) / CELL)), gy1 = Math.min(GRID_H - 1, Math.floor((y + R) / CELL));
  const w = f.w, d = f.d, s = f.s, bits = f.bits;
  let n = 0;
  for (let gy = gy0; gy <= gy1; gy++)
    for (let gx = gx0; gx <= gx1; gx++) {
      const wx = gx * CELL + CELL / 2 - x, wy = gy * CELL + CELL / 2 - y;
      // モデルは rot だけ回して描く（render/stack.ts）。マスの真ん中をモデルの座標へ戻す。
      const lx = Math.floor((wx * ca + wy * sa) / s + w / 2), ly = Math.floor((-wx * sa + wy * ca) / s + d / 2);
      if (lx < 0 || ly < 0 || lx >= w || ly >= d || !bits[lx + ly * w]) continue;
      each(gx + gy * GRID_W);
      n++;
    }
  return n;
}

/** 歩けるマスを塞ぐ場面の物のモデル（relic の変わり種の番号：空の蔵・鐘の台・閉ざした家）。world.ts の SOLID_SCENE と合わせる。 */
export const SCENE_SOLIDS = [17, 20, 21] as const;

/**
 * 表に入れる形：[形の名前, モデルの名前, 型（いくつかなら重ねた形）, モデルのマス一つの大きさ]。
 * 建物は BUILDING_SCALE、地形の物は PROP_SCALE（constants.ts）で描くのと同じ大きさ。
 */
export function footSources(): [string, string, number[], number][] {
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const B = 2.5;
  const out: [string, string, number[], number][] = [];
  for (let v = 0; v < 7; v++) out.push([`house:${v}`, 'house', [v], B]);
  for (const [m, n] of [['chapel', 100], ['shrine', 1], ['woodchapel', 100], ['handcart', 1], ['storehouse', 1], ['well', 1], ['watchtower', 1], ['brazier', 2], ['noticeboard', 1], ['smithy', 6], ['ashstele', 7], ['wallstair', 1], ['burnthouse', 3], ['wreckcart', 1], ['wallstub', 2], ['deadstock', 2]] as const)
    out.push([m, m, range(n), B]);
  // execution は刑場の杭（EX_POLE＝8）まで。首の残る杭（9）は描くだけの型で、置く物は 8 のまま。
  for (const [m, n, s] of [['rock', 4, 1.3], ['gravestone', 7, 1.3], ['ruin', 6, 2.5], ['landmark', 19, 2.5], ['townmark', 9, 2.5], ['landing', 1, 2.5], ['camp', 1, 1], ['altar', 1, 2.5], ['execution', 9, 2.5]] as const)
    for (let v = 0; v < n; v++) out.push([`${m}:${v}`, m, [v], s]);
  // 人の背丈ほどある場面の物（空の蔵・鐘の台・閉ざした家。art/scatter.ts の RELIC の番号）。人と同じ解像度（1 ボクセル＝1 単位）。
  for (const v of SCENE_SOLIDS) out.push([`relic:${v}`, 'relic', [v], 1]);
  return out;
}
