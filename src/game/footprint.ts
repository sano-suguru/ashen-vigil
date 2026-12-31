// モデルの上から見た形（フットプリント）。歩けるマスで物を塞ぐ形に使う（設計書「見た目とマス」）。
// 膝より高い所（地面から 10 単位以上の高さに何かある柱）だけを形に入れ、低い土台・瓦礫・草は通れる。
// ただし縁に囲まれた穴の底（FILL_INSIDE）は、低くても形に入れる。
// 描画の側（src/art）を import せずに済むよう、モデルから作った形を表（footprint-data.ts）にしまっておく。
// モデルを作り直したら tests/rules/footprint.test.ts が食い違いを知らせ、npm run gen:footprints で表を再生成できる。
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_ } from './constants';
import { FOOTPRINT_DATA } from './footprint-data';
import { LAND_KINDS, LAND_N } from '../world/land';
import { landSize } from '../world/land/size';
import { LOCAL, localCount } from '../world/land/common';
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
  /** 細い柱や棚が奥の物を隠す、実際に積んだ高さ。 */
  height: number;
}

const cache = new Map<string, Footprint | null>();

/** 表の文字列（base64 のビット列）を形にデコードする。 */
function decode(w: number, d: number, s: number, b64: string, height: number): Footprint {
  const raw = atob(b64);
  const bits = new Uint8Array(w * d);
  let reach = 0;
  for (let i = 0; i < w * d; i++) {
    if (!((raw.charCodeAt(i >> 3) >> (i & 7)) & 1)) continue;
    bits[i] = 1;
    const x = (i % w) + 0.5 - w / 2, y = Math.floor(i / w) + 0.5 - d / 2;
    reach = Math.max(reach, (Math.hypot(x, y) + 0.71) * s);
  }
  return { w, d, s, bits, reach, height };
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

/** 形の名前：モデルの名前と型（`house:2`）。 */
export function footprint(key: string): Footprint | null {
  let f = cache.get(key);
  if (f !== undefined) return f;
  const e = FOOTPRINT_DATA[key];
  f = e ? decode(...e) : null;
  if (f && FILL_INSIDE.has(key)) fillInside(f);
  cache.set(key, f);
  return f;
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

/** 道や広場をまたぐ物と、踏み越えて歩ける物（塞がない）。 */
export const WALK_THROUGH = new Set(['farm', 'rubble', 'tuft', 'stones', 'bonebits', 'scrap', 'arms', 'reeds', 'bush', 'relic', 'keepsword', 'spikes', 'firepot']);
/** 木と小さな物は、幹のまわりの円だけを塞ぐ（枝の広がりは塞がない）。 */
export const ROUND: Record<string, number> = { tree: 6, stump: 5, pot: 4, crate: 6, brazier: 6, noticeboard: 7, saint: 8, wayshrine: 7, snag: 6, boulder: 9, wetrock: 6, driftwood: 0, gibbet: 5, ballista: 9, holylamp: 6, chest: 7, 'brazier:2': 10, 'brazier:3': 12, 'brazier:4': 17 };
/** 物が円で塞ぐ時の半径。土地ごとの火鉢のように、型で太さが違う物は `種類:型` で引く。 */
export const roundOf = (p: { kind: string; variant: number }): number | undefined => ROUND[`${p.kind}:${p.variant}`] ?? ROUND[p.kind];

/**
 * 表に入れる形：[形の名前, モデルの名前, 型, モデルのマス一つの大きさ]。
 * 建物は BUILDING_SCALE、地形の物は PROP_SCALE（constants.ts）で描くのと同じ大きさ。
 */
export function footSources(): [string, string, number, number][] {
  const out: [string, string, number, number][] = [];
  const B = 2.5;
  const add = (m: string, n: number, s: number) => { for (let v = 0; v < n; v++) out.push([`${m}:${v}`, m, v, s]); };
  add('millwheel', 1, 1);
  add('house', 7, B); add('townhouse', 24, B); add('burnthouse', 3, 1); add('smithy', 3, B); add('ruin', 6, B); add('landmark', 13, B); add('townmark', 4, B); add('execution', 14, B); for (const k of LAND_KINDS) for (let v = 0; v < LAND_N[k]; v++) out.push([`${k}:${v}`, k, v, landSize(k, v)]);
  add('chapel', 20, B);
  add('handcart', 2, B);
  for (const m of ['shrine', 'woodchapel', 'storehouse', 'well', 'watchtower', 'cathedral', 'citygate', 'markethall', 'fountain', 'belltower', 'ossuary', 'landing', 'camp', 'altar', 'wreckcart']) add(m, 1, m === 'camp' || m === 'wreckcart' ? 1 : B);
  add('citywall', 6, B); add('walltower', 2, B); add('sanctumwall', 1, B); add('stall', 4, B); add('oratory', 2, B); add('tomb', 8, B); add('barricade', localCount('barricade'), B); add('colossus', 6, B); add('colonnade', 2, B); add('pyre', 2, B);
  add('rock', 4, 1.3); add('gravestone', localCount('gravestone'), 1.3); add('wreck', 5, 1.3); add('stonewall', localCount('stonewall'), B); add('palisade', localCount('palisade'), B); add('palisade_gate', 1, B);
  add('cryptgate', localCount('cryptgate'), B);
  // 本拠地の低い生け垣は踏み越えて歩けるが、土地の垣は編み垣や石板で、膝より高い所が続く。
  for (let v = LOCAL.hedge[0]; v < localCount('hedge'); v++) out.push([`hedge:${v}`, 'hedge', v, B]);
  add('lychgate', 2, B); add('herbbench', 1, 1);
  return out;
}
