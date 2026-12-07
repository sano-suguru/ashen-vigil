// 新しい柵の線にかかる畑に張る、杭と縄のボクセルモデル（設計書 §6）。畑の一辺ぶんを一つの模型にし、描画側が四辺を回して並べる。
// 一辺をさらに短い切れに分け（chunk）、描画側が切れごとに前後の順を決める。一辺を一つで並べると、カメラを回して辺が画面の奥へ向いた時、
// 縄の遠い端の手前にいる人が縄の下になった（手前の縄は畑の中の人の足を隠し、奥の縄は隠さない）。切れは切れの幅だけの小さな模型で、
// 描画側は辺の中心から切れの中心までずらして置く。切れの境は杭を避ける（杭が二つに割れて前後の順が食い違わないように）。
// 線や四角を画面に描き足すと、光も影も厚みもなく、畑を選んだ時の枠に見えた。足場と同じく模型にして影を落とす。
// 人が手で打った杭なので、間・高さ・傾きは杭ごとに少しずつ違い、縄は杭の間で垂れる（垂れは高さの向きに付けるので、どの向きから見ても垂れて見える）。
// 畑の縁の編み垣と見分けられるよう、杭は編み垣より高く、縄は編み垣より上を通る、白っぽい麻の色にする。
// 1 ボクセル = ワールドの 1 単位（人物のドット 1 つ）。模型は x の向きに伸び、足元の基準点は模型の中心。辺の始めの角にだけ杭を打つ（角の杭は隣の辺と共にする）。

import { VoxelModel, hash3, pick, shade } from '../render/voxel';

const STAKE = [0x8a6f4c, 0x7f6545, 0x947753, 0x775e40];
/** 皮を剥いで削った杭の頭。 */
const STAKE_TOP = 0xb59c72;
const ROPE = [0xa39472, 0x9b8c6a, 0xab9c79];
/** 縄目の影の色（撚りが見えるように、ところどころに混ぜる）。 */
const ROPE_DARK = 0x8c7e5e;

/** 模型の外周の余白（杭の傾きの分）。 */
const PAD = 3;
/** 杭の高さのおおよそ（編み垣の頭より高い）。 */
const STAKE_H = 14;
/** 辺の長さの上限（番号に詰める）。 */
const MAX_LEN = 255;

/** 切れのおおよその長さ（人の幅ほど。これより長いと、辺が画面の奥へ向いた時に前後の順が狂って見える）。 */
const CHUNK = 12;
/** 切れの数の上限（番号に詰める）。 */
const MAX_CHUNKS = 32;

const lenOf = (len: number) => Math.max(8, Math.min(MAX_LEN, Math.round(len)));

/** 杭の位置（辺の始めからの長さ）と、杭ごとの高さ・傾き・縄を結ぶ高さ。始めと終わりは角の杭。 */
function layout(len: number, seed: number) {
  const rnd = (i: number, j = 0) => hash3(i + seed * 7919, j + seed * 104729, 57);
  // 杭の並び：始めの角と、間におおよそ等しく（手で歩幅を測って打つので、少しずつずれる）。終わりの角は次の辺の杭。
  const spans = Math.max(1, Math.round(len / (26 + rnd(1) * 8)));
  // 杭ごとの高さと傾き（縄を張る向きへの傾きは縄に引かれた分、横への傾きは打ち込みの癖）。
  // 角の杭は隣の辺の模型が打つ物と同じでなければ縄の端が杭から浮くので、揃わなさを持たせず、まっすぐ少し高く打つ（角は縄を張る元の杭）。
  const stakes = [];
  for (let j = 0; j <= spans; j++) {
    const corner = j === 0 || j === spans;
    const a = Math.round((j * len) / spans + (corner ? 0 : (rnd(j, 2) - 0.5) * 6));
    if (corner) { stakes.push({ a, top: STAKE_H + 1, lx: 0, ly: 0, tie: STAKE_H - 2 }); continue; }
    const top = STAKE_H - 2 + Math.floor(rnd(j, 3) * 4);
    stakes.push({ a, top, lx: (rnd(j, 4) - 0.5) * 2.4, ly: (rnd(j, 5) - 0.5) * 2.4, tie: top - 3 - Math.floor(rnd(j, 6) * 2) });
  }
  return { stakes, rnd };
}

/**
 * 辺の長さ len・種 seed の模型の幅と、切れの境（模型の x。始めは 0、終わりは幅）。
 * 境はおおよそ等しく分け、杭（傾きと結び目の分を含む）にかかる境は杭の後ろへずらす。
 */
export function ropeLineChunks(len: number, seed: number): { width: number; bounds: number[] } {
  len = lenOf(len);
  const width = len + 2 * PAD, n = Math.min(MAX_CHUNKS, Math.ceil(width / CHUNK));
  const posts = layout(len, seed).stakes.map((s) => PAD + s.a);
  const bounds = [0];
  for (let k = 1; k < n; k++) {
    let x = Math.round((k * width) / n);
    for (const p of posts) if (x > p - 3 && x < p + 4) x = p + 4;
    if (x > bounds[bounds.length - 1] && x < width) bounds.push(x);
  }
  bounds.push(width);
  return { width, bounds };
}

/** 模型の種類の番号に詰める（len：辺の長さ・seed：杭ごとの揃わなさの種 0..15・chunk：切れの番号）。 */
export function ropeLineVariant(len: number, seed: number, chunk: number): number {
  return (lenOf(len) * 16 + (seed & 15)) * MAX_CHUNKS + Math.max(0, Math.min(MAX_CHUNKS - 1, chunk));
}

export const ROPE_LINE_VARIANTS = (MAX_LEN + 1) * 16 * MAX_CHUNKS;

/** 一辺まるごとの模型（切れを続けて作るので、最後に作った一つだけ覚えておく）。 */
let lastSide: { key: number; m: VoxelModel } | null = null;

export function ropeLine(variant: number): VoxelModel {
  const chunk = variant % MAX_CHUNKS;
  const key = Math.floor(variant / MAX_CHUNKS);
  const len = Math.max(8, Math.floor(key / 16)), seed = key % 16;
  if (lastSide?.key !== key) lastSide = { key, m: side(len, seed) };
  const full = lastSide.m;
  const { bounds } = ropeLineChunks(len, seed);
  const k = Math.min(chunk, bounds.length - 2), lo = bounds[k], hi = bounds[k + 1];
  const m = new VoxelModel(hi - lo, full.d, full.h);
  for (let z = 0; z < full.h; z++) for (let y = 0; y < full.d; y++) for (let x = lo; x < hi; x++) {
    const c = full.vox[full.idx(x, y, z)];
    if (c) m.vox[m.idx(x - lo, y, z)] = c;
  }
  return m;
}

/** 一辺まるごとの模型。 */
function side(len: number, seed: number): VoxelModel {
  const w = len + 2 * PAD, d = 2 * PAD + 2, H = STAKE_H + 4;
  const m = new VoxelModel(w, d, H);
  const x0 = PAD, cy = Math.floor(d / 2);
  const { stakes, rnd } = layout(len, seed);
  /** 杭 j の高さ z の所の、傾きでずれた位置。 */
  const lean = (j: number, z: number): [number, number] => {
    const s = stakes[j];
    return [x0 + s.a + Math.round((s.lx * z) / s.top), cy + Math.round((s.ly * z) / s.top)];
  };
  // 杭（終わりの角の杭は次の辺が打つので、縄を結ぶ位置にだけ使う）。2 × 2 の太さで、頭を削って明るく。
  for (let j = 0; j < stakes.length - 1; j++) {
    const s = stakes[j];
    for (let z = 0; z <= s.top; z++) {
      const [x, y] = lean(j, z);
      const c = z === s.top ? STAKE_TOP : shade(pick(STAKE, j, z >> 2, 1), z < 2 ? 0.75 : 1);
      m.put(x, y, z, c);
      if (z < s.top) {
        m.put(x + 1, y, z, shade(c, 0.88));
        m.put(x, y + 1, z, shade(c, 0.82));
        m.put(x + 1, y + 1, z, shade(c, 0.74));
      }
    }
    // 結び目（杭に巻いた縄のこぶ）。
    const [kx, ky] = lean(j, s.tie);
    m.put(kx - 1, ky, s.tie, ROPE[0]);
    m.put(kx, ky - 1, s.tie, ROPE[1]);
    m.put(kx + 2, ky + 1, s.tie, ROPE_DARK);
  }
  // 縄：杭の間で垂れる（真ん中ほど低い）。平面でも 2 ボクセルの幅にする（1 ボクセルだと、斜めから見て焼くと途切れて点線になる）。
  for (let j = 0; j < stakes.length - 1; j++) {
    const [ax, ay] = lean(j, stakes[j].tie), [bx, by] = lean(j + 1, stakes[j + 1].tie);
    const za = stakes[j].tie, zb = stakes[j + 1].tie;
    const sag = 1.5 + (bx - ax) * (0.05 + rnd(j, 7) * 0.03);
    const n = Math.max(1, (bx - ax) * 2);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = Math.round(ax + (bx - ax) * t), y = Math.round(ay + (by - ay) * t);
      const z = Math.round(za + (zb - za) * t - sag * 4 * t * (1 - t));
      const c = hash3(x, j, seed) < 0.15 ? ROPE_DARK : pick(ROPE, x >> 1, j, 3);
      m.put(x, y, z, c);
      m.put(x, y + 1, z, shade(c, 0.82));
    }
  }
  return m;
}
