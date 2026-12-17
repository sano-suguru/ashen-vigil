// 新しい柵の線にかかる畑に張る、杭と縄のボクセルモデル（設計書 §6）。畑の一辺ぶんを一つのモデルにし、描画側が四辺を回して並べる。
// まだ建て始めていない建物の体の四辺と、柵の一区画の線にも張る（柵の区画は一つずつ置かれるので、その時は両端の杭をこのモデルが打つ）。
// 前後の順は描画側が、焼いた一辺の画像を画面の帯に切り分けて、帯ごとに決める（一辺を一つで並べると、辺が画面の奥へ向いた時に
// 縄の遠い端の手前にいる人が縄の下になる。モデルを切れに分けて別々に焼くと、切れごとにピクセルの揃い方が違い、継ぎ目で縄が途切れた）。
// 線や四角を画面に描き足すと、光も影も厚みもなく、畑を選んだ時の枠に見えた。足場と同じくモデルにして影を落とす。
// 人が手で打った杭なので、間・高さ・傾きは杭ごとに少しずつ違い、縄は杭の間で垂れる（垂れは高さの向きに付けるので、どの向きから見ても垂れて見える）。
// 畑の縁の編み垣と見分けられるよう、杭は編み垣より高く、縄は編み垣より上を通る、白っぽい麻の色にする。
// 1 ボクセル = ワールドの 1 単位（人物のドット 1 つ）。モデルは x の向きに伸び、足元の基準点はモデルの中心。辺の始めの角にだけ杭を打つ（角の杭は隣の辺と共にする）。

import { VoxelModel, hash3, pick, shade } from '../render/voxel';

const STAKE = [0x8a6f4c, 0x7f6545, 0x947753, 0x775e40];
/** 皮を剥いで削った杭の頭。 */
const STAKE_TOP = 0xb59c72;
const ROPE = [0xa39472, 0x9b8c6a, 0xab9c79];
/** 縄目の影の色（撚りが見えるように、ところどころに混ぜる）。 */
const ROPE_DARK = 0x8c7e5e;

/** モデルの外周の余白（杭の傾きの分）。 */
const PAD = 3;
/** 杭の高さのおおよそ（編み垣の頭より高い）。 */
const STAKE_H = 14;
/** 辺の長さの上限（番号に詰める）。 */
const MAX_LEN = 255;

const lenOf = (len: number) => Math.max(8, Math.min(MAX_LEN, Math.round(len)));

/** 杭の位置（辺の始めからの長さ）と、杭ごとの高さ・傾き・縄を結ぶ高さ。始めと終わりは角の杭。 */
function layout(len: number, seed: number) {
  const rnd = (i: number, j = 0) => hash3(i + seed * 7919, j + seed * 104729, 57);
  // 杭の並び：始めの角と、間におおよそ等しく（手で歩幅を測って打つので、少しずつずれる）。終わりの角は次の辺の杭。
  const spans = Math.max(1, Math.round(len / (26 + rnd(1) * 8)));
  const pos: number[] = [];
  for (let j = 0; j <= spans; j++) pos.push(Math.round((j * len) / spans + (j === 0 || j === spans ? 0 : (rnd(j, 2) - 0.5) * 6)));
  // 杭の高さと傾きには、それぞれ元がある（§15）：
  // - 一辺の杭は一人が同じ束から切って打つので、長さも、横への傾き（打ち込みの癖）も辺ごとにほぼ揃い、杭ごとには少しだけ違う。
  // - 縄を張る向きへの傾きは、縄に引かれた分で、両隣の間の長い方へ傾く。
  // 角の杭は隣の辺のモデルが打つ物と同じでなければ縄の端が杭から浮くので、揃わなさを持たせず、まっすぐ少し高く打つ（角は縄を張る元の杭）。
  const batch = STAKE_H - 2 + Math.floor(rnd(0, 9) * 3), habit = (rnd(0, 8) - 0.5) * 1.8;
  const stakes = [];
  for (let j = 0; j <= spans; j++) {
    const a = pos[j];
    if (j === 0 || j === spans) { stakes.push({ a, top: STAKE_H + 1, lx: 0, ly: 0, tie: ROPE_TIE }); continue; }
    const top = batch + (rnd(j, 3) < 0.3 ? 1 : 0);
    const pull = Math.max(-1.5, Math.min(1.5, (pos[j + 1] - a - (a - pos[j - 1])) * 0.25));
    stakes.push({ a, top, lx: pull, ly: habit + (rnd(j, 5) - 0.5) * 0.6, tie: top - 3 - Math.floor(rnd(j, 6) * 2) });
  }
  return { stakes, rnd };
}

/** 終わりの角の杭も打つモデルの番号の足し分。 */
const BOTH_ENDS = (MAX_LEN + 1) * 16;

/** モデルの種類の番号に詰める（len：辺の長さ・seed：杭ごとの揃わなさのシード 0..15・bothEnds：終わりの角の杭も打つか）。 */
export function ropeLineVariant(len: number, seed: number, bothEnds = false): number {
  return lenOf(len) * 16 + (seed & 15) + (bothEnds ? BOTH_ENDS : 0);
}

export const ROPE_LINE_VARIANTS = BOTH_ENDS * 2;

/** 縄を結ぶ高さのおおよそ（描画側が、帯の境を縄の高さで測るのに使う）。 */
export const ROPE_TIE = STAKE_H - 2;

export function ropeLine(variant: number): VoxelModel {
  const both = variant >= BOTH_ENDS, v = variant % BOTH_ENDS;
  return side(Math.max(8, Math.floor(v / 16)), v % 16, both);
}

/** 一辺まるごとのモデル。 */
function side(len: number, seed: number, bothEnds: boolean): VoxelModel {
  const w = len + 2 * PAD, d = 2 * PAD + 2, H = STAKE_H + 4;
  const m = new VoxelModel(w, d, H);
  const x0 = PAD, cy = Math.floor(d / 2);
  const { stakes, rnd } = layout(len, seed);
  /** 杭 j の高さ z の所の、傾きでずれた位置。 */
  const lean = (j: number, z: number): [number, number] => {
    const s = stakes[j];
    return [x0 + s.a + Math.round((s.lx * z) / s.top), cy + Math.round((s.ly * z) / s.top)];
  };
  // 杭（終わりの角の杭は、ふつうは次の辺が打つので、縄を結ぶ位置にだけ使う）。2 × 2 の太さで、頭を削って明るく。
  for (let j = 0; j < stakes.length - (bothEnds ? 0 : 1); j++) {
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
      // 撚りの影：縄目は決まった間で巡る（乱数で散らさない）。
      const c = (x + j) % 4 === 0 ? ROPE_DARK : pick(ROPE, x >> 1, j, 3);
      m.put(x, y, z, c);
      m.put(x, y + 1, z, shade(c, 0.82));
    }
  }
  return m;
}
