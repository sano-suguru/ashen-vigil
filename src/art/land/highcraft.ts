import { VoxelModel, board, bone, boot, brass, dark, flameCup, gold, grey, hh, ink, iron, ladder, leather, line, loop, paper, red, step, vessel, white, wood } from './daily';
import { ASHY, BURNT, CREAM, shade, col, mound, rock } from './parts';

// 十九本の鍵。手前の大きな錠には、どの歯も足りない。
function keys() {
  const m = new VoxelModel(43, 15, 29);
  m.box(1, 3, 0, 41, 6, 26, wood);
  for (const z of [1, 13, 26]) {
    m.box(0, 5, z, 42, 7, z + 1, dark);
    for (const x of [1, 21, 40]) m.put(x, 8, z, 0x8c7f76);
  }
  for (let i = 0; i < 19; i++) {
    const y = 8, x = 3 + (i % 10) * 4, z = i < 10 ? 22 : 10, c = i % 2 ? brass : white;
    const end = z - (i % 4) - 4;
    loop(m, x, y, z, 1.6, c); m.box(x, y, end, x, y, z - 1, c);
    m.put(x + (i % 3 ? 1 : -1), y, end, gold);
  }
  loop(m, 37, 10, 8, 3, iron);
  m.box(33, 8, 1, 41, 12, 6, iron); m.box(37, 13, 2, 37, 13, 4, ink);
  return m;
}

function folded() {
  const m = new VoxelModel(45, 29, 11);
  for (const x of [2, 24]) {
    for (let v = 3; v <= 26; v++) for (let u = 0; u < 18; u++) {
      const fold = Math.sin((u - v * 0.38) * 0.92), h = 3 + fold * 1.5 + Math.sin(v * 0.8);
      const crest = Math.abs(8 - u) < 2 && v < 19 || Math.abs(11 - v) < 2 && u > 3 && u < 14;
      const c = crest || u === 0 || v === 24 ? CREAM[0] : x === 2 ? 0x743127 : 0x324266;
      m.box(x + u, v, 0, x + u, v, h, shade(c, 0.84 + fold * 0.16));
    }
    for (const u of [1, 16]) for (const v of [4, 24]) rock(m, x + u, v, 5, 3, 3, 2, ASHY);
    m.box(x + 5, 8, 6, x + 13, 9, 6, iron);
  }
  return m;
}

function bread() {
  const m = new VoxelModel(34, 26, 20);
  step(m, 2, 5, 28, 16, 7);
  for (const x of [7, 16, 26]) {
    vessel(m, x, 8, 8, 4, 4, x === 7 ? grey : leather, 0x2c2420);
    m.cyl(x, 8, 12, 12, 3.9, dark); m.cyl(x, 8, 13, 13, 2, grey);
  }
  m.ell(17, 17, 9, 8, 4.3, 3.4, col([0x5a4c3f, 0x645343, 0x62544a]));
  m.ell(10, 16, 9, 4.2, 2.9, 3.8, 0);
  m.ell(22, 21, 9, 2.5, 2.7, 2.3, 0);
  m.box(5, 16, 8, 9, 17, 8, white);
  flameCup(m, 28, 17, 8); m.light(28, 17, 12, 7);
  return m;
}

// 庇と窓だけを灰の上に残した外壁。空の上窓、下へ移された人形。
function dolls() {
  const m = new VoxelModel(49, 37, 37);
  const char = col(BURNT);
  for (const x of [4, 22, 39]) m.box(x, 8, 0, x + 2, 12, 33 + x % 3, char);
  for (const y of [9, 12]) m.box(4, y, 0, 41, y + 1, 31, grey);
  for (const z of [6, 21]) for (const x of [9, 26]) {
    m.box(x, 8, z + 1, x + 10, 13, z + 8, 0);
    m.box(x - 2, 13, z, x + 12, 16, z + 1, dark);
    m.box(x, 9, z + 1, x + 10, 10, z + 8, 0x201d1e);
  }
  for (let i = 0; i < 5; i++) {
    const x = [10, 14, 18, 28, 33][i];
    m.ell(x, 15, 9, 1.4, 1.5, 2.2, i % 2 ? red : leather);
    m.ell(x, 15, 12, 1.6, 1.4, 1.6, paper); m.put(x, 16, 12, ink);
  }
  m.box(2, 4, 32, 44, 17, 33, char); ladder(m, 8, 6, 35, 33, 9, 7);
  for (const x of [7, 15, 26, 38]) mound(m, x, 18 + x % 4, 9, 12, x === 38 ? 11 : 6, col(ASHY), x);
  return m;
}

function clappers() {
  const m = new VoxelModel(51, 20, 29);
  for (const x of [3, 46]) {
    m.box(x, 4, 0, x + 1, 7, 28, wood);
    line(m, [[x, 18, 1], [x, 7, 13]], 1.3, dark);
  }
  m.box(1, 5, 25, 49, 9, 26, board);
  for (let i = 0; i < 9; i++) {
    const x = 5 + i * 5, z = 4 + i % 3 * 3;
    loop(m, x, 9, 24, 1.8, brass);
    m.cyl(x, 10, z, 22, 0.97, iron);
    m.ell(x, 10, z + 3, 2.3, 2.4, 3.4, i === 7 ? brass : grey);
    if (i === 7) m.box(x - 1, 12, z + 2, x - 1, 12, z + 5, 0xe8b34c);
  }
  return m;
}

function lasts() {
  const m = new VoxelModel(48, 28, 18);
  const a = col(ASHY);
  for (let i = 0; i < 7; i++) {
    const x = 2 + i * 6;
    const size = 8 - i;
    for (const y of i === 6 ? [18] : [6, 18]) {
      if (size < 4) { boot(m, x, y, 1); continue; }
      m.box(x, y, 0, x + 3, y + size - 1, 2, i % 3 ? leather : dark);
      m.box(x, y, 2, x + 3, y + 2, size + 2, dark);
      m.box(x, y, size + 1, x + 3, y + 2, size + 1, a);
      m.box(x + 1, y + 1, size + 2, x + 2, y + 1, size + 2, ink);
    }
  }
  for (let i = 0; i < 43; i++) m.put(hh(i, 4, 1) * 47, 10 + hh(i, 5, 1) * 16, 0, 0x817567);
  return m;
}

function tally() {
  const m = new VoxelModel(36, 24, 36);
  const basalt = col([0x535158, 0x484649, 0x4c4a4a]);
  for (let x = 1; x < 35; x++) m.box(x, 3 + hh(x, 0, 1) * 2, 0, x, 11, 30 + 4 * Math.sin(0.46 * x), basalt);
  for (const y of [5, 11, 17, 23]) for (const x of [3, 13, 23]) for (let i = 0; i < 4; i++) {
    const u = x + i * 2;
    m.beam([u, 12, y], [u + (i === 3 ? 2 : 0), 12, y + 3], 0.66, i === 3 ? bone : white);
  }
  line(m, [[4, 17, 0], [31, 16, 28]], 1.85, wood); m.box(29, 3, 0, 31, 15, 3, dark);
  for (const x of [2, 18, 33]) rock(m, x, 16, 1, 4, 5, 4, BURNT);
  return m;
}

function compass() {
  const m = new VoxelModel(38, 31, 24);
  step(m, 2, 4, 33, 18, 6, dark);
  m.box(6, 2, 6, 30, 24, 10, white);
  m.box(7, 5, 11, 29, 21, 12, grey);
  for (let x = 10; x < 19; x += 3) m.box(x, 11, 13, x, 16, 13, ink);
  line(m, [[21, 20, 13], [26, 8, 15], [28, 19, 14]], 0.91, brass);
  m.cyl(26, 8, 15, 17, 1.8, iron);
  m.beam([5, 24, 12], [14, 22, 14], 1.25, wood); m.box(11, 20, 13, 15, 25, 16, iron);
  m.box(30, 7, 11, 32, 17, 12, leather);
  return m;
}

export const HIGH_OBJECTS = { keys, folded, bread, dolls, clappers, lasts, tally, compass };
