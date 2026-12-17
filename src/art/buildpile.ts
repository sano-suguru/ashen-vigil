// 建てている建物の戸口の脇に積む、運び込んだ資材の山のボクセルモデル（設計書 §33 普請の見た目）：丸太の山と、切った石の山。
// 画面に四角を塗って描くと、光も影も厚みもなく、地面に札を貼ったように見えた。足場と同じくモデルにして、建物と同じ向きに回し、影を落とす。
// 建て進むほど使って減るので、丸太と石の数ごとにモデルを作る。使うのは上に積んだ物から（下から積んだ順の、後ろの物から消える）。
// 丸太は一人が同じ林から切って運ぶので、太さはほぼ揃い、長さと端の揃い方だけ一本ずつ少し違う。石は切り出した塊で、大きさが少しずつ違う。
// 1 ボクセル = ワールドの 1 単位。丸太は x の向きに寝かせ、石の山は丸太の東に置く。足元の基準点はモデルの中心。

import { VoxelModel, hash3, pick, shade } from '../render/voxel';
import { C, jit, mix } from './models';

/** 丸太・石の最も多い数（どちらも 0 から）と、山ごとの揃わなさのシードの数。 */
export const PILE_LOGS = 5, PILE_STONES = 4, PILE_SEEDS = 8;
export const BUILD_PILE_VARIANTS = (PILE_LOGS + 1) * (PILE_STONES + 1) * PILE_SEEDS;

/** モデルの種類の番号に詰める。 */
export function buildPileVariant(logs: number, stones: number, seed: number): number {
  const l = Math.max(0, Math.min(PILE_LOGS, logs)), s = Math.max(0, Math.min(PILE_STONES, stones));
  return (l * (PILE_STONES + 1) + s) * PILE_SEEDS + (seed & (PILE_SEEDS - 1));
}

/** 皮を剥いでいない幹の色。 */
const BARK = [0x5a4632, 0x52402e, 0x634d37, 0x4b3b2b];
/** 切り口（木口）。年輪の輪は少し暗く、芯はさらに暗い。 */
const END = 0x857050, END_RING = 0x6f5b40, END_CORE = 0x5e4b34;

const W = 28, D = 12, H = 9;
/** 山の長さと奥行き（モデルの x と y の長さ）。描画側が、山を足場や隣の建物から離すのに使う。 */
export const PILE_LENGTH = W, PILE_DEPTH = D;
/** 丸太の半径と、下の段の丸太の y（真ん中・奥・手前の順に積む）。 */
const R = 1.5;
const ROW0 = [6, 3, 9], ROW1 = [4.5, 7.5];

export function buildPile(variant: number): VoxelModel {
  const seed = variant % PILE_SEEDS, rest = Math.floor(variant / PILE_SEEDS);
  const stones = rest % (PILE_STONES + 1), logs = Math.floor(rest / (PILE_STONES + 1));
  const m = new VoxelModel(W, D, H);
  const rnd = (i: number, j: number) => hash3(i + seed * 7919, j + seed * 104729, 83);
  // 丸太：下の段に三本、その溝に二本。端は一本ずつ少しずれ、長さも少し違う。
  for (let i = 0; i < logs; i++) {
    const top = i >= 3, y = top ? ROW1[i - 3] : ROW0[i], z = top ? R + 2.4 : R;
    // 上の段は下の段より少し短い丸太を載せる（端が段ごとに引っ込み、一つの箱に見えないように）。
    const x0 = 1 + Math.round(rnd(i, 1) * 3) + (top ? 1 : 0), x1 = 13 + Math.round(rnd(i, 2) * 3) - (top ? 1 : 0);
    log(m, x0, x1, y + (rnd(i, 3) - 0.5) * 0.6, z, i + seed * 5, shade(pick(BARK, i, seed, 4), 0.92 + rnd(i, 7) * 0.16));
  }
  // 石：丸太の東に、下に三つ並べ、上に一つ載せる。後から積む石は、先に積んだ石のボクセルを上書きしない（減らした時に前の石が欠けないように）。
  const spots = [[20, 4], [24, 4.5], [22, 8], [22, 5.5]];
  const size = (i: number) => ({ sx: 1.6 + rnd(i, 4) * 0.6, sy: 1.4 + rnd(i, 5) * 0.6, hz: 2 + (rnd(i, 6) < 0.5 ? 0 : 1) });
  // 上の石は、下の三つのいちばん高い所に載せる（浮かないように）。
  const under = Math.max(size(0).hz, size(1).hz, size(2).hz);
  for (let i = 0; i < stones; i++) {
    const [cx, cy] = spots[i], { sx, sy, hz } = size(i);
    const z0 = i === 3 ? under : 0, top = z0 + hz - 1;
    const base = pick(C.stone, i, seed, 9);
    const x0 = Math.round(cx - sx), x1 = Math.round(cx + sx), y0 = Math.round(cy - sy), y1 = Math.round(cy + sy);
    for (let z = z0; z <= top; z++)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          // 角を一つ欠く（切ったままの塊）。上の面を明るく、下の段を暗く。
          if (z === top && x === (rnd(i, 8) < 0.5 ? x0 : x1) && y === (rnd(i, 9) < 0.5 ? y0 : y1)) continue;
          if (m.get(x, y, z)) continue;
          const c = jit(z === top ? mix(base, 0x857f74, 0.4) : base, x, y, z, 0.05, seed);
          m.put(x, y, z, z === z0 ? shade(c, 0.78) : c);
        }
  }
  return m;
}

/** x の向きに寝かせた一本の丸太。両端は木口。丸みは、上を明るく、脇と下を暗くして見せる（隣の丸太との境が溝に見える）。 */
function log(m: VoxelModel, x0: number, x1: number, cy: number, cz: number, s: number, bark: number): void {
  for (let x = x0; x <= x1; x++)
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++)
      for (let z = Math.max(0, Math.floor(cz - R)); z <= Math.ceil(cz + R); z++) {
        const dy = y - cy, dz = z - cz, d2 = dy * dy + dz * dz;
        if (d2 > R * R + 0.3) continue;
        // 木口は芯から輪を描く。幹は皮の筋が x の向きに通る。
        if (x === x0 || x === x1) { m.put(x, y, z, d2 < 0.6 ? END_CORE : d2 < 1.6 ? END_RING : END); continue; }
        const round = dz > 0.5 ? 1.12 : dz < -0.5 ? 0.72 : Math.abs(dy) > 1 ? 0.82 : 1;
        m.put(x, y, z, jit(shade(mix(bark, pick(BARK, x >> 2, y, s), 0.3), round), x >> 1, y, z, 0.07, s));
      }
}
