// 主を支えた者たちの道具。巻き上げた状態、ぶら下がったままの荷など、どこに力がかかっているかが見えるようにする。
import { VoxelModel, board, blue, bone, brass, dark, disc, flameCup, flax, gold, grey, hh, ink, iron, leather, line, loop, paper, red, rope, step, vessel, wheel, white, wood, type V3 } from './daily';
import { drape, skull } from './parts';

// 研ぐのは先が平らで三つ穴のある処刑剣。飛び出した物も、手に持った剣と同じ形にする。
function sword(m: VoxelModel, x: number, y: number, z: number) {
  m.box(x, y - 2, z, x + 22, y + 2, z, iron);
  for (const side of [-3, 3]) m.box(x, y + side, z, x + 21, y + side, z, white);
  m.box(x + 8, y, z, x + 21, y, z, leather);
  for (const k of [1, 4, 7]) m.put(x + k, y, z, 0);
  m.box(x + 22, y - 6, z, x + 23, y + 6, z + 1, brass);
  m.box(x + 24, y - 1, z, x + 34, y + 1, z + 1, dark);
  m.ell(x + 34, y, z + 1, 1.6, 2.2, 2, brass);
}
function greatblade() {
  const m = new VoxelModel(39, 15, 7);
  sword(m, 2, 7, 2);
  return m;
}

function bare() { return grindstone(false); }
function grindstone(loaded = true) {
  const m = new VoxelModel(39, 29, 32);
  for (const y of [8, 19]) {
    line(m, [[5, y, 0], [17, y, 14], [27, y, 0]], 1.73, wood);
    m.box(3, y - 2, 0, 30, y + 1, 2, dark);
  }
  disc(m, [17, 14, 15], 11.5, [0, 1, 0], (u, v, d) => d > 0.87 ? 0x999785 : d < 0.23 ? 0x5a4530 : grey(Math.round(u * 14), 4, Math.round(v * 14)), 3.5);
  line(m, [[17, 1, 15], [17, 22, 15], [21, 23, 12], [21, 27, 12]], 1.17, iron);
  m.box(27, 3, 0, 32, 19, 6, board);
  m.box(28, 9, 7, 30, 13, 25, wood);
  if (loaded) sword(m, 1, 14, 26);
  vessel(m, 7, 20, 0, 4.7, 6, leather, 0x584333);
  return m;
}

function crossbar() {
  const m = new VoxelModel(55, 27, 33);
  for (const x of [7, 44]) {
    m.box(x, 5, 0, x + 4, 9, 31, wood);
    for (const z of [4, 15, 25]) m.box(x - 1, 4, z, x + 5, 11, z + 1, iron);
    line(m, [[x + 2, 23, 0], [x + 2, 8, 20]], 1.9, dark);
    line(m, [[x + 2, 8, 15], [x + 2, 19, 15], [x + 2, 19, 21]], 1.25, iron);
    m.box(x, 10, 16, x + 4, 17, 17, board);
  }
  m.box(0, 11, 17, 54, 16, 22, board);
  for (const x of [2, 23, 29, 51]) {
    m.box(x, 10, 16, x + 1, 17, 23, iron); m.put(x, 18, 20, gold);
  }
  loop(m, 26, 18, 14, 3.45);
  rope(m, [26, 19, 12], [50, 21, 3], 3);
  return m;
}

function shroud() {
  const m = new VoxelModel(39, 35, 41);
  for (let i = 0; i < 47; i++) {
    m.ell(19 + Math.sin(i * 2.4) * i * 0.31, 16 + Math.cos(i * 2.4) * i * 0.29, 1 + (47 - i) * 0.09, 4, 3, 2, grey);
  }
  const tip: V3 = [19, 15, 28];
  m.beam([19, 16, 5], tip, 1.4, iron); m.beam(tip, [19, 15, 38], 1.01, leather);
  m.box(12, 14, 27, 26, 16, 28, brass); m.ell(19, 15, 38, 2, 2, 2, brass);
  drape(m, 11, 16, 26, 16, 28, 19, (u, t) => t < 0.14 || u < 0.08 ? 0x992f22 : 0xb2a079, 4, 1.26);
  m.ell(25, 20, 7, 6, 4, 4, iron);
  m.box(22, 22, 7, 28, 24, 7, ink);
  for (const [x, y] of [[15, 31], [9, 27], [24, 28]]) flameCup(m, x, y, 3);
  return m;
}

function shoeing() {
  const m = new VoxelModel(41, 27, 32);
  m.cyl(19, 14, 0, 11, 7.5, wood);
  for (const z of [2, 8]) m.cyl(19, 14, z, z + 1, 7.8, iron);
  m.box(12, 10, 11, 25, 17, 13, iron);
  for (let k = 0; k < 6; k++) m.box(15 - k, 11, 13 + k, 24 + k * 1.7, 16, 13 + k, iron);
  m.box(9, 10, 19, 30, 17, 19, white);
  for (const x of [3, 35]) m.box(x, 0, 0, x + 1, 2, 29, wood);
  m.box(1, 1, 27, 39, 3, 30, board);
  for (const x of [8, 19, 30]) {
    // 蹄鉄。最後の一つだけ赤く、火鋏に挟まれたまま。
    disc(m, [x, 4, 23], 4, [0, 1, 0], (_u, v, d) => v > 0.54 || d < 0.59 ? 0 : v < -0.8 ? 0xa19988 : 0x494646);
    m.put(x, 4, 27, 0x959685);
  }
  disc(m, [20, 14, 20], 3.4, [0, 0, 1], (_u, v, d) => v > 0.54 || d < 0.51 ? 0 : 0xe87933);
  m.light(20, 15, 21, 4);
  line(m, [[18, 12, 20], [32, 22, 18], [39, 22, 18]], 0.81, iron);
  line(m, [[32, 19, 0], [36, 21, 12]], 0.99, dark);
  m.box(29, 17, 0, 34, 20, 4, iron);
  return m;
}

function lift() {
  const m = new VoxelModel(38, 32, 52);
  for (const x of [4, 31]) {
    m.box(x, 10, 0, x + 2, 13, 48, wood);
    m.beam([x + 1, 25, 0], [x + 1, 12, 29], 1.78, dark);
    m.box(x - 1, 8, 42, x + 3, 17, 44, iron);
  }
  m.box(1, 10, 46, 36, 14, 49, board);
  wheel(m, [18, 11, 38], 8.1, [0, 1, 0]);
  m.beam([18, 2, 38], [18, 18, 38], 1.98, iron);
  for (let i = 0; i < 7; i++) {
    const x = 8 + i * 3.33, y = 14 + i % 3;
    rope(m, [9 + i * 3, 12, 38], [x, y + 3, 5 + i], 0.43);
    const z = 9 + (5 * i) % 12;
    m.box(x, y + 1, z, x + 1, y + 4, z + 5, i % 2 ? paper : flax);
    m.box(x, y + 2, z, x + 1, y + 5, z, leather);
  }
  rope(m, [11, 13, 36], [10, 31, 1], 3);
  return m;
}

function hatch() {
  const m = new VoxelModel(45, 27, 35);
  for (const x of [2, 39]) m.box(x, 6, 0, x + 3, 13, 33, wood);
  m.box(0, 6, 29, 44, 13, 33, board);
  m.box(5, 9, 0, 39, 9, 29, ink);
  for (let i = 6; i < 39; i += 4) m.box(i, 9, 6, i + 2, 12, 29, dark);
  for (const z of [7, 23]) m.box(6, 12, z, 39, 13, z + 1, board);
  m.box(16, 12, 15, 28, 13, 22, leather);
  m.box(18, 14, 16, 18, 14, 21, gold);
  for (let z = 16; z <= 21; z++) for (let x = 21; x <= 25; x++) if (x === 21 || x === 25 || z === 16 || z === 21) m.put(x, 14, z, gold);
  for (const [x, y, c] of [[8, 18, 0x595537], [14, 10, 0x4b7169], [25, 21, 0x656337], [30, 16, 0x4b6750]]) {
    m.cyl(x, y, 0, 5, 2.5, c); m.cyl(x, y, 6, 8, 1.2, c);
    m.put(x, y, 9, 0xbf9365); m.box(x - 1, y + 2, 2, x + 1, y + 2, 3, paper);
  }
  m.box(18, 3, 0, 22, 22, 0, paper); m.put(20, 19, 1, 0x8c261d);
  return m;
}

function trough() {
  const m = new VoxelModel(46, 30, 37);
  step(m, 2, 11, 39, 12, 4);
  m.box(1, 10, 4, 42, 24, 11, board);
  m.box(3, 12, 6, 40, 22, 11, 0);
  m.box(3, 12, 6, 40, 22, 9, 0x501e13);
  vessel(m, 10, 5, 0, 4.8, 7, flax, 0x4b2117);
  line(m, [[37, 7, 0], [36, 9, 16], [40, 8, 33]], 3.8, dark);
  line(m, [[37, 9, 15], [26, 14, 26], [15, 18, 30]], 2.24, wood);
  rope(m, [20, 16, 28], [23, 18, 21], 2);
  vessel(m, 23, 18, 14, 4.6, 7, leather, 0x762b1e);
  for (let i = 0; i < 6; i++) {
    const x = 21 + hh(i, 77, 9) * 18;
    line(m, [[38, 7, 12], [x, 15, 8], [x - 6, 23, 11], [x - 12, 29, 0]], 1.28 - i * 0.12, wood);
  }
  return m;
}

function spigot() {
  const m = new VoxelModel(37, 31, 34);
  step(m, 4, 4, 28, 13, 7);
  m.cyl(16, 11, 7, 28, 9.8, dark);
  for (const z of [8, 15, 26]) m.cyl(16, 11, z, z + 1, 10.8, iron);
  m.cyl(16, 11, 28, 29, 9, board);
  m.cyl(20, 12, 30, 31, 1.75, leather);
  line(m, [[16, 18, 12], [16, 26, 12], [16, 26, 9]], 1.39, brass);
  loop(m, 16, 24, 17, 4.1);
  for (const [x, y] of [[25, 21], [6, 21], [31, 18]]) vessel(m, x, y, 0, 4, 9, leather, 0x281c10);
  m.ell(16, 26, 0, 6, 4, 0.61, 0x3c351a);
  return m;
}

function pail() {
  const m = new VoxelModel(46, 30, 52);
  for (const y of [6, 21]) {
    m.box(4, y, 0, 8, y + 3, 45, wood);
    m.box(0, y, 39, 39, y + 3, 43, board);
    m.beam([6, y + 1, 12], [25, y + 1, 40], 1.97, dark);
    for (const z of [3, 28, 42]) m.box(3, y - 1, z, 9, y + 4, z + 1, iron);
  }
  wheel(m, [34, 14, 41], 7, [0, 1, 0]);
  line(m, [[4, 29, 2], [3, 27, 21], [23, 13, 47], [37, 14, 47], [41, 14, 39], [41, 14, 26], [36, 15, 23]], 0.94, flax);
  m.box(30, 9, 14, 42, 21, 22, dark);
  for (const z of [15, 21]) m.box(29, 8, z, 43, 22, z, board);
  rope(m, [31, 11, 22], [41, 14, 26], 0.2);
  for (let i = 0; i < 5; i++) m.ell(32 + 2 * i, i % 2 ? 18 : 12, 22, 2, 3, 1.9, flax);
  for (const x of [8, 14]) vessel(m, x, 13, 0, 3.4, 5, leather);
  return m;
}

function roll() {
  const m = new VoxelModel(48, 28, 34);
  for (const x of [2, 42]) {
    m.box(x, 9, 0, x + 2, 12, 32, dark);
    line(m, [[x - 1, 22, 0], [x + 1, 11, 22]], 1.68, wood);
    skull(m, x + 1, 10, 30);
  }
  for (const z of [14, 27]) {
    rope(m, [3, 12, z], [44, 12, z], 5);
    for (let i = 1; i < 10; i++) {
      const x = 3 + 4 * i, height = z - Math.round(Math.sin(i * 0.31) * 5);
      m.box(x, 12, height - 5, x + 2, 13, height - 1, i % 2 ? brass : leather);
      m.put(x + 1, 13, height, 0x32201a);
      m.put(x + 2, 14, height - 4, 0xc6a276);
    }
  }
  m.box(13, 16, 0, 29, 25, 4, dark); m.box(14, 17, 2, 28, 24, 4, 0);
  for (const x of [15, 18, 23, 24]) m.box(x, 18, 3, x + 2, 23, 5, paper);
  return m;
}

function calendar() {
  const m = new VoxelModel(42, 27, 49);
  m.box(3, 3, 0, 38, 23, 3, grey);
  for (const x of [4, 34]) {
    m.box(x, 8, 3, x + 3, 12, 30, grey);
    m.box(x - 2, 6, 15, x + 5, 13, 17, white);
  }
  disc(m, [20, 15, 27], 18, [0, 1, 0], (u, v, d) => {
    const minute = Math.round(Math.atan2(v, u) * 52 / Math.PI);
    if (d > 0.92) return minute % 2 ? gold : 0x756144;
    if (d > 0.67 && d < 0.87) return minute % 4 ? 0x293548 : 0xb1a378;
    return d > 0.49 ? 0x645b50 : 0x272a34;
  }, 2);
  for (const [x, z] of [[34, 31], [10, 14]]) m.beam([20, 18, 27], [x, 19, z], 1.03, brass);
  m.ell(20, 19, 27, 4, 2, 4, gold);
  m.ell(18, 20, 28, 3.8, 2, 4, iron);
  step(m, 11, 16, 19, 9, 7);
  m.box(13, 17, 8, 23, 26, 8, paper);
  for (const y of [19, 21, 23]) m.box(15, y, 9, 20, y, 9, ink);
  m.box(21, 20, 9, 21, 20, 9, red);
  return m;
}

function leash() {
  const m = new VoxelModel(47, 31, 34);
  m.box(17, 3, 0, 22, 8, 32, wood);
  m.box(3, 4, 24, 37, 9, 27, dark);
  for (const x of [8, 18, 30]) {
    m.box(x, 9, 24, x + 1, 14, 25, iron);
    m.box(x, 15, 23, x + 1, 16, 26, iron);
    loop(m, x, 13, 22, 3.1);
    rope(m, [x, 13, 19], [x + (x === 18 ? -2 : 3), 22, 3], 1);
    disc(m, [x, 20, 2], 4.7, [0, 0, 1], (_u, v, d) => d > 0.78 ? (v > 0.9 ? gold : 0x572517) : 0, 1.3);
  }
  line(m, [[28, 24, 1], [38, 24, 14], [41, 8, 20], [38, 6, 24], [30, 12, 19], [35, 26, 0], [43, 29, 0]], 0.73, dark);
  m.beam([28, 24, 1], [36, 24, 11], 1.27, leather);
  m.box(30, 23, 5, 32, 25, 6, bone);
  drape(m, 4, 8, 12, 8, 27, 12, (_u, v) => v > 0.77 ? 0x945537 : 0x72281b);
  return m;
}

function screen() {
  const m = new VoxelModel(47, 36, 37);
  step(m, 4, 3, 37, 16, 11);
  m.box(5, 4, 11, 40, 18, 18, wood);
  m.box(8, 6, 13, 37, 16, 18, 0);
  for (let i = 9; i <= 36; i += 3) m.box(i, 6, 14, i, 17, 15, iron);
  for (const x of [6, 38]) {
    m.box(x, 7, 11, x + 1, 9, 34, board);
    m.beam([x, 6, 27], [x, 20, 14], 1.24, dark);
  }
  m.box(2, 7, 30, 42, 9, 32, dark);
  for (const x of [12, 23, 34]) {
    rope(m, [x, 8, 32], [x, 10, 22], 0.9);
    skull(m, x, 10, 20, true);
    for (let i = 0; i < 4; i++) m.beam([x - 4 + i, 13, 17], [x + 3, 9 + i * 2, 18], 0.98, bone);
  }
  for (let i = 0; i < 2; i++) vessel(m, 14 + i * 16, 26, 0, 7.6, 11, grey, 0x9d907b);
  return m;
}

function bolt() {
  const m = new VoxelModel(41, 31, 41);
  step(m, 1, 6, 37, 15, 8, grey);
  for (const x of [5, 32]) {
    m.box(x, 3, 0, x + 3, 10, 30, grey);
    m.box(x - 2, 2, 26, x + 5, 12, 30, white);
    flameCup(m, x + 1, 6, 31);
  }
  drape(m, 7, 12, 34, 12, 29, 20, (u, v) => (u > 0.43 && u < 0.55) || v > 0.89 ? 0xb99c57 : blue(Math.round(u * 20), 0, Math.round(v * 11)));
  m.box(0, 14, 10, 39, 18, 13, iron);
  m.box(5, 14, 14, 32, 18, 14, 0xaeaba0);
  for (const x of [5, 32]) m.box(x, 13, 9, x + 2, 20, 15, brass);
  m.box(17, 17, 12, 22, 21, 16, brass);
  loop(m, 19, 22, 10, 4);
  m.box(25, 13, 15, 29, 21, 15, paper);
  drape(m, 25, 21, 29, 21, 15, 10, (_u, v) => v > 0.8 ? 0x593624 : 0xad976f);
  m.cyl(7, 26, 0, 4, 4, brass); m.cyl(7, 26, 5, 5, 3, flax);
  return m;
}

export const WORKSHOPS = { grindstone, crossbar, shroud, shoeing, lift, hatch, trough, spigot, pail, roll, calendar, leash, screen, bolt, bare, greatblade };
