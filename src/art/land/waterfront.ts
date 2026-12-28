import { VoxelModel, board, bone, boot, brass, col, dark, disc, flameCup, flax, gold, grey, iron, ladder, leather, line, loop, paper, rope, step, vessel, white, wood } from './daily';
import { BLACKWATER, PEAT, REED, SLIME, drape, floor, mound, rock, sheaf } from './parts';

function eel() {
  const m = new VoxelModel(44, 34, 34);
  floor(m, 23, 17, 20, 16, col(BLACKWATER), 4, 0.85);
  for (const x of [4, 37]) {
    m.cyl(x, 8, 0, 32, 1.75, wood); m.beam([x, 25, 0], [x, 8, 20], 1.2, dark);
    sheaf(m, [x, 12, 0], [x - 1, 10, 8], 3.5, SLIME, REED, 1);
  }
  m.box(1, 7, 27, 41, 9, 29, board);
  for (let i = 0; i < 6; i++) {
    const x = 8 + 5 * i;
    rope(m, [x, 10, 29], [x - 1, 11, 18]);
    for (let z = 19; z < 21 + i; z++) m.put(x + (z & 1), 11, z, 0x99845c);
    const y = 12 + i * 2;
    line(m, [[x - 1, 11, 18], [x + 1, 11, 14], [x - 1, y, 9], [x + i % 3, y + 2, 4]], 1.24, col([0x333328, 0x23251d]));
    line(m, [[x + 1, 12, 15], [x, y + 1, 8], [x + i % 3, y + 3, 4]], 0.54, col([0x7a7953]));
    m.put(x - 1, 12, 17, 0xa99352);
  }
  vessel(m, 29, 25, 1, 6, 5, wood, 0x372520);
  return m;
}

function boots() {
  const m = new VoxelModel(53, 25, 22);
  floor(m, 27, 12, 25, 11, col(PEAT), 1, 0.8);
  for (let i = 0; i < 11; i++) {
    const x = 4 + (i % 6) * 8, y = 4 + Math.floor(i / 6) * 8;
    for (const v of [0, 3]) boot(m, x + v, y + (i === 9 ? 3 : 0), i === 9 ? -1 : 1, i % 4 ? dark : leather);
  }
  line(m, [[44, 16, 0], [48, 13, 21]], 1.5, wood);
  line(m, [[38, 14, 19], [50, 13, 8]], 1.39, board);
  line(m, [[44, 14, 9], [50, 13, 8], [51, 13, 14]], 1.2, grey);
  for (let i = 0; i < 4; i++) m.put(41 + i, 15, 16 - i, 0x9a8d62);
  return m;
}

// 石の中の口は前後に開き、穴の縁だけが水磨きされている。
function mouths() {
  const m = new VoxelModel(42, 18, 38);
  for (let i = 0; i < 3; i++) {
    const x = 8 + i * 13, h = [18, 26, 14][i];
    m.box(x - 6, 3, 0, x + 6, 12, h, grey);
    m.ell(x, 8, h, 6.8, 5, 8.7, grey);
    m.ell(x, 13, h - 3, 5, 2.4, 7, white);
    m.ell(x, 14, h - 4, 3.1, 9, 5.3, 0);
    for (const j of [-3, 3]) m.box(x + j - 1, 13, h + 2, x + j + 1, 14, h + 3, 0x292827);
    for (let k = 0; k < 6; k++) m.box(x - 5, 12, 2 + k * 2, x - 3 + (k % 3), 13, 2 + k * 2, 0x38332e);
    if (i === 1) drape(m, x - 4, 14, x + 5, 14, h + 5, 5, () => 0x51372c);
  }
  return m;
}

function kennel() {
  const m = new VoxelModel(43, 35, 21);
  floor(m, 22, 19, 20, 14, col(PEAT), 8, 0.48);
  for (let i = 0; i < 5; i++) {
    const x = 6 + i * 7;
    vessel(m, x, 24 + i % 2 * 4, 0, 3.3, 3, i === 4 ? iron : leather, i === 2 ? 0x695640 : 0x24201e);
    m.box(x, 9, 0, x + 1, 11, i === 4 ? 16 : 8, wood);
    if (i < 4) m.box(x - 1, 12, 4, x + 2, 12, 6, paper);
    loop(m, x, 14, 3, i === 4 ? 4.4 : 2, iron);
    rope(m, [x, 14, 2], [x + 3, 21, 0], 2.5, dark);
  }
  m.box(3, 8, 4, 34, 9, 7, board); m.put(35, 13, 14, gold);
  m.beam([31, 23, 0], [39, 29, 1], 0.94, bone);
  return m;
}

function salt() {
  const m = new VoxelModel(47, 27, 26);
  const crust = col([0xd3d3bd, 0xb2b5a7, 0xc0c3b8], 0.1);
  step(m, 1, 5, 41, 13, 4);
  for (const x of [4, 39]) m.box(x, 7, 0, x + 2, 10, 22, wood);
  m.box(2, 7, 20, 43, 9, 22, board);
  for (const x of [9, 21, 32]) {
    mound(m, x, 14, 6, 5, x === 21 ? 11 : 8, crust);
    rope(m, [x, 10, 21], [x + 1, 16, 15], 1);
    m.box(x - 2, 15, 12, x + 2, 16, 15, x === 32 ? dark : grey);
  }
  m.box(3, 8, 4, 41, 19, 7, crust);
  for (const x of [18, 26]) {
    m.ell(x, 17, 7, 2, 2, 0.7, 0x635046);
    for (let y = 0; y < 4; y++) m.box(x - 2 + y, 14, 7, x - 2 + y, 11 - y % 2, 7, 0x756558);
  }
  rock(m, 38, 21, 0, 5, 4, 3, [0xc0c4b3, 0xa9ad97]);
  return m;
}

function alarm() {
  const m = new VoxelModel(41, 31, 47);
  for (const x of [7, 33]) for (const y of [6, 21]) {
    m.cyl(x, y, 0, 27, 1.7, wood);
    m.cyl(x, y, 15, 16, 2.26, iron);
    m.cyl(x, y, 19, 20, 2.1, flax);
  }
  for (const x of [7, 33]) {
    m.beam([x, 6, 1], [x, 21, 17], 1.3, dark);
    m.beam([x, 21, 0], [x, 6, 17], 1.2, board);
  }
  step(m, 4, 4, 32, 19, 18, board);
  for (const rear of [5, 20]) m.box(5, rear, 24, 35, rear, 26, board);
  ladder(m, 5, 26, 3, 0, -8, 7);
  // 二つの火籠は煤け、三つ目だけ薪のまま。
  for (let i = 0; i < 3; i++) {
    const x = 9 + i * 11, h = 31 + 6 * (1 - i);
    m.cyl(x, 10, 18, h, 1.3, dark);
    vessel(m, x, 10, h, 4.5, 5, i === 2 ? iron : col([0x2b221f, 0x332826]), i === 2 ? 0x84623a : 0x1a1815);
    if (i === 1) for (let j = 0; j < 4; j++) m.beam([x - 3 + j, 10, h + 1], [x + 2, 12, h + 8], 0.78, dark);
  }
  return m;
}

function taper() {
  const m = new VoxelModel(41, 23, 32);
  const wax = col([0xd7c88d, 0xc5b47b, 0xd6c898]);
  for (const x of [3, 36]) {
    m.box(x, 5, 0, x + 1, 9, 29, wood);
    line(m, [[x, 18, 0], [x, 7, 15]], 1, dark);
  }
  m.box(1, 7, 27, 39, 9, 29, board);
  for (let i = 0; i < 10; i++) {
    const x = 7 + i * 3;
    m.box(x, 11, 11, x, 11, 29, flax);
    m.cyl(x, 11, 7 + ((i * 7) % 5), 21, 1, wax);
    if (i === 8) m.cyl(x + 1, 12, 13, 19, 1, wax);
    if (i % 4 === 1) m.put(x, 11, 5, 0xd3aa79);
  }
  vessel(m, 21, 15, 0, 7.6, 6, brass, 0xb28a52);
  for (const x of [12, 28]) loop(m, x, 15, 5, 2, brass);
  flameCup(m, 5, 16, 0);
  return m;
}

function pelts() {
  const m = new VoxelModel(43, 29, 31);
  for (const x of [5, 36]) {
    m.cyl(x, 7, 0, 28, 1.66, wood);
    line(m, [[x - 3, 7, 29], [x, 7, 24], [x + 4, 7, 30]], 1.15, dark);
  }
  rope(m, [5, 8, 26], [36, 8, 26], 2);
  for (let i = 0; i < 4; i++) {
    const x = 9 + i * 6;
    line(m, [[x, 8, 24], [x - 2, 9, 20], [x, 10, 16], [x - 3, 11, 11], [x + 1, 13, 8]], 1.35 + i * 0.24, i === 3 ? grey : leather);
    m.put(x + 1, 11, 18, 0x927457);
  }
  rope(m, [32, 8, 26], [32, 12, 19]); m.box(31, 10, 11, 33, 13, 18, dark); m.box(27, 10, 17, 32, 13, 19, leather);
  disc(m, [24, 19, 1], 7, [0, 0, 1], (_u, _v, r) => r > 0.72 ? 0x6d503b : 0);
  for (let i = 0; i < 16; i++) m.cyl(24 + 6 * Math.cos(i * 0.393), 19 + 6 * Math.sin(i * 0.393), 1, 2 + i % 2, 0.79, iron);
  return m;
}

// 宿場の吊り灯。水に浸かっていた跡は脚の途中まで。切子の窓の奥に灯心がある。
function innLamp(lit: boolean) {
  const m = new VoxelModel(32, 22, 41);
  const moss = col(SLIME);
  for (const x of [5, 25]) {
    m.box(x - 1, 7, 0, x + 1, 11, 39, (px, y, z) => z <= (y + px) % 4 + 3 ? moss(px, y, z) : wood(px, y, z));
    m.beam([x, 9, 12], [x, 18, 0], 1.34, dark);
    m.beam([x, 8, 26], [x < 10 ? x + 8 : x - 8, 8, 36], 1.2, board);
    m.box(x - 2, 6, 12, x + 2, 12, 13, iron);
    for (const z of [32, 34]) m.box(x - 2, 6, z, x + 2, 12, z, flax);
  }
  m.box(0, 8, 35, 30, 11, 37, board);
  m.box(1, 7, 38, 29, 13, 38, dark);
  loop(m, 15, 10, 32, 3, iron);
  m.cyl(15, 10, 16, 17, 5.4, brass);
  m.cyl(15, 10, 18, 25, 4.4, (x, y, z) => lit ? (z + x) % 3 ? 0xffdf81 : 0xe98931 : (y + x) % 2 ? 0x353537 : 0x4b4a45);
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3, x = Math.round(15 + 4.5 * Math.cos(a)), y = Math.round(10 + 4.5 * Math.sin(a));
    m.box(x, y, 17, x, y, 26, iron);
  }
  m.cyl(15, 10, 22, 22, 4.82, brass);
  for (let j = 0; j < 5; j++) m.cyl(15, 10, 26 + j, 26 + j, 6 - j, j === 4 ? brass : iron);
  if (lit) {
    m.light(15, 14, 20, 11);
    m.light(15, 6, 20, 7);
  }
  rope(m, [2, 13, 34], [4, 16, 16], 2.4);
  m.box(2, 14, 15, 6, 15, 21, board);
  m.box(3, 16, 16, 4, 16, 19, white);
  return m;
}
export const MARSH_OBJECTS = {
  eel, boots, mouths, kennel, salt, alarm, taper, pelts,
  darkLamp: () => innLamp(false), innLamp: () => innLamp(true),
};
