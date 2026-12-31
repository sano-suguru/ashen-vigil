// 街道の入口。見通しのため荷は道の脇に寄せ、道を背にしても出来事の読める高さに置く。
import { ASHY, BURNT, SLATE, SOIL, STRAW, STRAW_NEW, drape, floor, mound, sheaf, skull, water } from './parts';
import { board, bone, boot, brass, col, dark, flax, grey, hh, ink, iron, leather, line, loop, paper, red, rope, VoxelModel, wheel, wood } from './daily';

// 荷車を畑の端まで押して隠れたが、赤い矢羽のついた太矢が荷ごと貫いた。
function harvest() {
  const m = new VoxelModel(49, 33, 35);
  floor(m, 24, 16, 23, 15, col(STRAW), 72, 0.54);
  mound(m, 10, 13, 8, 7, 3, col(SOIL), 91);
  m.box(20, 4, 6, 22, 23, 7, iron);
  for (const y of [4, 23]) wheel(m, [21, y, 7], 7, [0, 1, 0], { spin: 0.19 });
  for (const y of [10, 18]) line(m, [[8, y, 10], [27, y, 8], [43, y, 1]], 1.2, dark);
  for (let i = 0; i < 21; i++) {
    const z = 10 - Math.floor(i / 10);
    m.box(i + 9, 7, z, i + 9, 21, z + 1, board);
  }
  for (const y of [7, 21]) {
    for (const x of [9, 17, 27]) m.box(x, y, 9, x + 1, y + 1, x === 9 ? 18 : 15, wood);
    line(m, [[9, y, 15], [28, y, 13]], 1.1, board);
    for (const x of [10, 17, 27]) m.put(x, y + 1, x === 27 ? 13 : 15, ink);
  }
  for (const y of [10, 14, 18]) for (const x of [12, 18, 24]) {
    sheaf(m, [x, y, 11], [x - 4, y - 1, 32 - Math.abs(x - 18) - hh(x, y, 0, 39) * 4], 3.8, STRAW, STRAW_NEW, x + y);
  }
  rope(m, [10, 22, 16], [24, 21, 19], 1.8);
  line(m, [[10, 22, 16], [12, 16, 30], [13, 14, 32], [15, 6, 16]], 0.6, flax);
  // 荷の両側から矢が出ている。車輪の下に割れた盾。
  line(m, [[2, 9, 15], [47, 20, 23]], 1.36, dark);
  m.ell(6, 10, 15, 5, 2.9, 1.9, iron);
  for (const z of [-1, 1]) line(m, [[37, 18, 21], [46, 20, 23 + 4 * z]], 1.14, red);
  m.box(36, 17, 20, 37, 19, 22, flax);
  m.box(35, 19, 21, 36, 19, 22, ink);
  sheaf(m, [33, 22, 1], [41, 27, 3], 3.3, STRAW, STRAW_NEW, 72);
  m.ell(11, 23, 5, 5.7, 1.7, 6.2, red);
  line(m, [[7, 23, 8], [13, 25, 6], [11, 23, 0]], 0.7, () => ink);
  m.ell(11, 25, 5, 2, 0.83, 2, iron);
  skull(m, 7, 27, 1, true);
  for (const x of [13, 23, 32]) line(m, [[x, 28, 1], [x + 5, 27, 0]], 0.57, bone);
  return m;
}

// 舷側を切り倒し、帆と浮子のついた網をそのまま被せた。引き綱の先は陸の杭。
function strand() {
  const m = new VoxelModel(49, 33, 38), hull = col([0x3c3a27, 0x52402c, 0x483322, 0x382a1e]);
  floor(m, 25, 16, 24, 16, water, 56);
  for (let x = 4; x < 45; x++) {
    const a = (x - 24) / 20, w = 8.4 * (1 - a ** 2), end = Math.round(7 * a ** 4);
    m.box(x, 13 - w * 0.7, 1, x, 13 + w * 0.71, 2, hull);
    for (let i = 0; i < 10 + end; i++) {
      const span = (w + 0.9) * (0.69 + 0.031 * i);
      const c = i >= 9 + end ? flax : i % 4 === 0 ? dark : hull;
      m.box(x, 13 - span, i, x, 14 - span, i, c);
      if (x < 25 || x > 36 || i < (x % 4) + 3) m.box(x, 13 + span, i, x, 14 + span, i, c);
    }
  }
  for (const x of [13, 23, 37]) m.box(x, x === 37 ? 8 : 6, 7, x + 2, x === 37 ? 18 : 20, 7, board);
  line(m, [[18, 11, 2], [11, 9, 36]], 1.04, wood);
  line(m, [[8, 9, 30], [30, 9, 30]], 0.81, dark);
  drape(m, 13, 10, 29, 10, 29, 18, (u, v) => u + v > 1.33 || u < 0.24 && v > 0.54 ? 0 : v < 0.09 || Math.abs(u - 0.32) < 0.064 ? 0x873f2e : 0xae9b72, 51, 1.65, 0.45);
  rope(m, [11, 9, 36], [42, 13, 14], 4);
  rope(m, [12, 9, 33], [5, 13, 14]);
  m.ell(22, 19, 8, 7, 3.1, 3.6, col([0x30474a, 0x27373b]));
  skull(m, 14, 18, 9, true);
  for (const y of [16, 20]) line(m, [[26, y, 9], [32, y, 6], [36, y + 5, 1]], 1.12, bone);
  // 網の縦糸は船腹から滑り落ちて泥の上へ続く。
  for (let i = 0; i < 6; i++) {
    const x = 11 + i * 4;
    line(m, [[x, 14, 9], [x + 3, 19, 12], [x + 5, 22, 7], [x + 6, 26, 1]], 0.6, flax);
    m.ell(x + 6, 26, 1, 1.52, 1.12, 1.17, i % 2 ? red : paper);
  }
  for (const [x, y, h] of [[13, 17, 11], [15, 21, 10], [16, 24, 4]] as const) rope(m, [x, y, h], [x + 20, y, h], 1.87);
  m.cyl(43, 25, 0, 13, 1.72, wood);
  m.cyl(43, 25, 8, 10, 2.4, flax);
  rope(m, [5, 12, 12], [3, 20, 3], 1.6);
  rope(m, [44, 15, 14], [43, 25, 9], 3.9);
  return m;
}

// 風上は石を覆うほどの灰。風下の一人分の窪みには火床と、水を沸かしていた人。
function leeward() {
  const m = new VoxelModel(41, 37, 39), stone = col(SLATE), ash = col(ASHY);
  floor(m, 21, 16, 20, 16, col(BURNT), 36);
  mound(m, 16, 9, 14, 11, 9, ash, 75);
  mound(m, 6, 17, 8, 10, 3, ash, 26);
  for (let step = 0; step <= 9; step++) {
    const h = 3 * step;
    // 一枚の片岩がひと層。上から南東へ崩れる。
    for (let i = 0; i < 5; i++) {
      if (step > 8 - (i - 2) ** 2 * 1.48 + hh(i, h, 0, 74) * 2) continue;
      const x = 4 + i * 6 + step * 0.38 + 1.4 * (step % 2), y = 10 + (i - 2) ** 2 + hh(i, 2, h, 12);
      m.box(x, y, h, x + 5, y + 5, h + 1, stone);
      m.box(x + 1, y - 1, h + 2, x + 6, y + 4, h + 2, grey);
      if (i !== 2) m.box(x + 2, y, h + 3, x + 5, y + 1, h + 3, ash);
    }
  }
  line(m, [[7, 20, 1], [11, 16, 28], [19, 11, 36]], 1.19, dark);
  line(m, [[8, 21, 14], [14, 17, 26]], 0.61, flax);
  for (const k of [0, 2]) {
    const x = 17 - k, y = 12 + k, z = 34 - k;
    line(m, [[x - 1, y, z], [x + 5, y - 2, z - 1], [x + 14, y + 1, z - 2], [39 - k, 16, z - 6 - k]], k ? 0.76 : 1.16, k ? flax : red);
  }
  for (let i = 0; i < 11; i++) {
    const a = i * 0.571;
    m.ell(24 + 4 * Math.cos(a), 25 + 4 * Math.sin(a), 0, 2, 1.6, 1.6, stone);
  }
  m.cyl(24, 25, 0, 1, 2.9, ink);
  line(m, [[18, 26, 1], [23, 25, 13], [29, 27, 0]], 0.8, wood);
  m.ell(24, 25, 4, 3, 3, 3, iron);
  loop(m, 24, 25, 8, 2.8, iron);
  m.cyl(24, 25, 6, 7, 1.7, ink);
  m.ell(13, 22, 5, 3.9, 3.4, 5.2, leather);
  skull(m, 12, 22, 10, true);
  line(m, [[16, 22, 8], [17, 25, 4], [16, 28, 2]], 0.88, bone);
  for (const x of [11, 15]) {
    line(m, [[x, 23, 3], [x - 2, 28, 4], [x - 4, 30, 1]], 1, stone);
    boot(m, x - 4, 30, 1);
  }
  return m;
}

// 聖都の門で順番を待つ二台の棺。庇の下は紋章入り、外は粗い箱のまま。
// 誰が最後に通ったのか、足元の靴だけが対になっていない。
function bier() {
  const m = new VoxelModel(45, 39, 44);
  for (let y = 5; y < 35; y += 5) for (let x = 3; x < 41; x += 7) {
    if (y >= 29 && hh(x, y, 3, 1) < 0.48) continue;
    m.box(x, y, 0, x + 5, y + 3, 1, grey);
  }
  for (const x of [7, 35]) for (const y of [7, 20]) {
    m.box(x - 2, y - 2, 1, x + 2, y + 2, 5, grey);
    m.box(x - 1, y - 1, 5, x + 1, y + 1, 25, wood);
    for (const z of [6, 21, 24]) m.box(x - 2, y - 2, z, x + 2, y + 2, z + 1, z < 21 ? iron : brass);
    line(m, [[x, y, 18], [x < 20 ? x + 7 : x - 7, y, 25]], 0.96, dark);
  }
  m.box(5, 5, 24, 37, 22, 26, dark);
  const slate = col(SLATE);
  for (let y = 2; y <= 25; y++) {
    const z = 36 - Math.round(Math.abs(y - 13) * 0.74);
    for (let x = 1; x < 42; x++) {
      if (x < 7 && y < 12 && (y + x) % 3) continue;
      m.box(x, y, z - 1, x, y, z, x % 6 && y % 4 ? slate : iron);
    }
    for (const x of [1, 41]) m.box(x, y, z - 1, x, y, z + 1, brass);
  }
  m.box(1, 13, 36, 41, 14, 37, brass);
  for (const x of [2, 40]) {
    m.box(x, 13, 36, x, 13, 43, brass);
    m.box(x - 2, 13, 41, x + 2, 13, 41, brass);
  }
  for (const x of [6, 32]) drape(m, x, 22, x + 5, 22, 26, 11, (u, v) => u < 0.23 || v < 0.09 ? 0xc5a162 : 0x812c28, x);
  // 軒の札。通りからは屋根が棺の紋章を隠す。
  m.box(17, 24, 21, 25, 25, 29, dark);
  m.box(21, 26, 21, 21, 26, 29, 0xdabc76);
  m.box(18, 26, 26, 24, 26, 26, 0xdabc76);
  for (const y of [10, 18]) m.box(1, y, 6, 41, y + 1, 7, board);
  for (const x of [15, 28]) m.box(x, 10, 2, x + 1, 19, 7, wood);
  for (let i = 0; i <= 22; i++) {
    const x = 10 + i, w = Math.max(3, Math.floor(6 - Math.abs(6 - i) * 0.2));
    m.box(x, 14 - w, 8, x, 14 + w, 13, i === 5 || i === 17 ? brass : dark);
    m.box(x, 14 - w, 14, x, 14 + w, 14, board);
  }
  m.box(12, 14, 15, 29, 14, 15, brass);
  m.box(16, 11, 15, 16, 17, 15, brass);
  for (const x of [15, 21, 27]) loop(m, x, 20, 10, 1.67);
  m.box(7, 26, 2, 30, 34, 7, wood);
  m.box(8, 27, 3, 29, 33, 8, ink);
  m.ell(18, 30, 6, 9, 2.9, 2.85, paper);
  skull(m, 10, 30, 7, true);
  for (const x of [14, 21, 24, 27]) m.box(x, 25, 8, x + 2, 34, 9, board);
  for (const [x, y] of [[33, 28], [36, 27], [28, 38]]) boot(m, x, y, -1);
  return m;
}

export const VERGES = { harvest, strand, leeward, bier };
