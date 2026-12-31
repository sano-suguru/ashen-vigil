import { VoxelModel, board, blue, bone, brass, dark, disc, flax, gold, grey, hh, ink, iron, ladder, leather, line, paper, red, rope, step, vessel, wheel, white, wood, type V3 } from './daily';
import { drape, skull, STRAW, STRAW_NEW, sheaf } from './parts';

// 林檎を摘む梯子。足元の籠の口だけ赤い。
function picker() {
  const m = new VoxelModel(30, 28, 33);
  ladder(m, 5, 9, 30, 0, 13, 7);
  m.beam([8, 8, 28], [13, 0, 0], 1.13, wood);
  rope(m, [12, 17, 12], [11, 3, 11], 2.4);
  m.box(0, 8, 22, 15, 10, 23, board);
  vessel(m, 21, 17, 0, 6.1, 8, flax, 0x655e52);
  for (const y of [15, 19]) for (const x of [17, 20, 23]) {
    m.ell(x, y, 8 + (x === 20 ? 1 : 0), 1.7, 1.6, 1.7, red); m.put(x, y, 10, 0xc25c25);
  }
  for (const x of [3, 6]) m.ell(x, 10, 26, 1.5, 2.3, 1.5, 0x527133);
  line(m, [[15, 17, 6], [16, 17, 12], [20, 17, 15], [24, 17, 14], [27, 17, 6]], 0.58, flax);
  m.ell(22, 24, 1, 1.6, 1.3, 1.6, 0x8d3022);
  return m;
}

// 塞いだ二枚扉。内側から滑り込ませた紙片がまだ挟まっている。
function nailed() {
  const m = new VoxelModel(39, 32, 39);
  // 釘を打った戸だけが荒地に立って見えないよう、裏手の梁と壁、漆喰が落ちた断面まで残す。
  m.box(2, 3, 0, 36, 21, 24, grey);
  m.box(6, 5, 3, 32, 23, 21, dark);
  m.box(3, 3, 6, 35, 20, 25, 0x78654b);
  for (const x of [2, 7, 29, 34]) {
    m.box(x, 19, 0, x + 2, 24, 27, wood);
    if (x === 2 || x === 34) {
      m.box(x, 3, 0, x + 2, 5, 24, dark);
      m.beam([x, 3, 21], [x, 20, 8], 1.6, wood);
    }
  }
  for (const z of [5, 22]) m.box(1, 2, z, 37, 22, z + 2, board);
  m.box(1, 22, 24, 37, 24, 27, board);
  for (let x = 0; x <= 38; x++) {
    const d = Math.abs(19 - x), z = 36 - Math.floor(d * 0.55);
    if (d < 17) m.box(x, 4, 25, x, 22, z, dark);
    m.box(x, 0, z, x, 26 - hh(x, 5, z) * 2, z + 1, x % 4 === 2 ? wood : grey);
  }
  m.box(5, 10, 24, 8, 13, 38, grey);
  for (let x = 10; x < 29; x++) m.box(x, 21, 0, x, 23, 23, x % 3 === 1 || x === 19 ? dark : wood);
  for (const z of [5, 20]) for (const x of [8, 24]) {
    m.box(x, 24, z, x + 6, 24, z + 1, iron); m.put(x + 2, 25, z + 1, 0x9d9680);
  }
  m.box(4, 25, 12, 33, 26, 14, board);
  m.beam([8, 26, 19], [31, 27, 3], 1.47, dark);
  for (const [x, z] of [[7, 13], [9, 19], [29, 4], [31, 12], [19, 13]]) m.put(x, 28, z, 0x938578);
  m.box(18, 23, 0, 20, 29, 0, paper);
  m.box(20, 27, 1, 21, 29, 1, red);
  return m;
}

function balance(filled = false) {
  const m = new VoxelModel(45, 25, 34);
  step(m, 5, 6, 33, 12, 6);
  m.box(21, 8, 7, 23, 10, 31, wood);
  for (const x of [13, 30]) line(m, [[x, 8, 7], [22, 8, 18]], 1.6, dark);
  const lift = filled ? 5 : 0;
  line(m, [[3, 11, 26 + lift], [22, 11, 29], [41, 11, 32 - lift]], 1.2, brass);
  m.cyl(22, 11, 29, 33, 1.7, iron);
  for (const [x, z] of [[8, 8 + lift], [36, 13 - lift]]) {
    disc(m, [x, 12, z], 6, [0, 0, 1], (_u, _v, r) => r > 0.79 ? gold : 0x6e502c);
    for (let i = 0; i < 3; i++) rope(m, [x, 11, z + 18], [x + 5 * Math.cos(i * 2.09), 12 + 5 * Math.sin(i * 2.09), z], 0, flax);
  }
  m.ell(8, 12, 12 + lift, 4, 4, 4, paper); m.cyl(8, 12, 16 + lift, 18 + lift, 1.7, leather);
  if (filled) {
    m.ell(36, 12, 9, 5.7, 5.2, 3.8, white);
    m.ell(35, 12, 12, 3.6, 3.4, 1.84, 0xe4dfd4);
    for (let i = 0; i < 4; i++) m.ell(32 + 2 * i, 19, 1, 1.4, i % 2 === 1 ? 1.6 : 2.4, 1.2, white);
  } else {
    m.box(33, 11, 14, 39, 14, 14, white); m.put(34, 13, 15, ink);
  }
  for (const x of [20, 23, 26]) m.cyl(x, 16, 7, 9 + x % 3, 1.6, iron);
  m.box(12, 19, 4, 17, 19, 6, blue);
  return m;
}

function sorting() {
  const m = new VoxelModel(44, 23, 24);
  step(m, 2, 3, 38, 14, 8);
  for (const x of [3, 16, 28, 40]) m.box(x, 2, 8, x, 16, 11, dark);
  m.box(2, 2, 9, 40, 3, 14, board);
  for (const x of [5, 10, 18, 24]) for (const y of [5, 10, 14]) {
    m.beam([x, y, 10], [x + 5, y + 1, 11], 0.84, bone);
    m.ell(x, y, 10, 1.4, 1.6, 1.25, bone);
    m.put(x + 5, y + 2, 11, 0xc5b589);
  }
  for (const [x, y, z] of [[32, 6, 9], [37, 10, 9], [32, 13, 9], [34, 9, 13]]) skull(m, x, y, z, true);
  skull(m, 9, 19, 0, true);
  for (const x of [6, 19, 34]) {
    m.box(x, 1, 10, x + 1, 2, 20, wood); m.box(x - 3, 3, 16, x + 3, 3, 21, paper);
    for (let i = 0; i < (x === 34 ? 1 : 3); i++) m.box(x - 2 + i * 2, 4, 17, x - 2 + i * 2, 4, 19, ink);
  }
  return m;
}

function collars() {
  const m = new VoxelModel(36, 19, 21);
  for (const x of [3, 32]) {
    m.box(x, 6, 0, x + 1, 10, 18, wood);
    line(m, [[x, 15, 0], [x, 8, 12]], 1, dark);
  }
  m.box(1, 7, 16, 34, 8, 17, board);
  drape(m, 1, 8, 22, 9, 18, 14, (u, v) => (v > 0.73 && v < 0.86 || u < 0.06) ? 0x732825 : 0x8c8466, 7, 0.41, 0.16);
  for (let i = 0; i < 10; i++) {
    const x = 4 + i * 3, z = 6 + (i * 5 % 6);
    for (const side of [0, 1]) {
      const y = side ? 12 : 5;
      rope(m, [x, 8, 17], [x, y, z], 0.6, leather);
      m.cyl(x, y, z - 2, z, 1.21, brass); m.put(x, y + 1, z - 2, gold);
    }
  }
  return m;
}

function yoke() {
  const m = new VoxelModel(36, 19, 23);
  vessel(m, 6, 10, 0, 5, 8, wood, 0x1f2420); vessel(m, 29, 12, 0, 5, 9, dark, 0x182328);
  m.box(14, 6, 0, 18, 9, 19, dark); m.box(12, 6, 14, 20, 10, 15, wood);
  line(m, [[2, 9, 13], [13, 9, 17], [22, 9, 17], [33, 12, 19]], 1.04, board);
  for (const [x, z] of [[6, 15], [29, 18]]) for (const dx of [-4, 4]) rope(m, [x, 10, z], [x + dx, 11, 7], 0.5);
  m.put(5, 8, 7, 0x728e86); m.put(28, 15, 9, 0x758387);
  return m;
}

function comb() {
  const m = new VoxelModel(35, 26, 33);
  for (const x of [5, 28]) {
    m.box(x, 6, 0, x + 1, 8, 28, wood);
    sheaf(m, [x, 8, 0], [x + 2, 8, 16], 3.1, STRAW, STRAW_NEW, x);
  }
  m.box(2, 5, 28, 32, 10, 29, dark);
  for (let x = 8; x <= 27; x++) for (let z = 13; z < 28; z++) {
    const d = 27 - z;
    if (x > 24 && d > 5 || Math.abs(x - 15) + d > 16 + hh(x, z, 0) * 5) continue;
    const hole = (x + ((z >> 1) & 1)) % 3 === 0 && z % 2 === 0;
    m.box(x, 9, z, x, 10, z, hole ? 0x583613 : hh(x, z, 1) < 0.4 ? 0xba8435 : 0x966329);
  }
  m.box(12, 16, 6, 20, 22, 7, board);
  for (const x of [12, 20]) {
    m.box(x, 15, 0, x, 16, 14, wood);
    m.box(x, 22, 0, x, 22, 6, dark);
  }
  m.box(12, 15, 11, 20, 15, 13, red);
  return m;
}

function repairs() {
  const m = new VoxelModel(46, 26, 32);
  step(m, 6, 4, 22, 14, 8);
  m.box(7, 6, 9, 10, 8, 28, wood); m.box(34, 5, 0, 36, 9, 30, dark);
  m.box(3, 6, 24, 41, 9, 26, board);
  const wheel1: V3 = [16, 13, 15];
  wheel(m, wheel1, 10.3, [0, 1, -0.06]);
  wheel(m, [33, 15, 7], 7.6, [0.19, 1, 0.12], { gone: 2.4 });
  wheel(m, [5, 20, 2], 4.6, [0, 0, 1], { c: [0x784c2c, 0x804e2e] });
  for (let i = 0; i < 3; i++) {
    const x = 27 + 5 * i;
    rope(m, [x, 8, 25], [x + 1, 11, 20]);
    m.box(x, 11, 17, x + 3, 12, 21, paper);
    for (let j = 0; j < (i === 2 ? 0 : i + 1); j++) m.box(x + 1 + j * 2, 13, 18, x + 1 + j * 2, 13, 20, ink);
  }
  return m;
}

// 番号札の代わりに、次に下ろす荷の綱にだけ赤い布を巻く。
function tensioner(loose: boolean) {
  const m = new VoxelModel(29, 23, 26);
  m.box(3, 6, 0, 25, 15, 2, wood);
  for (const [x, side] of [[5, -1], [23, 1]]) {
    m.box(x - 2, 8, 0, x + 2, 13, 18, board);
    m.box(x - 2, 8, 18, x + 2, 13, 19, wood);
    m.box(x - 3, 7, 15, x + 3, 14, 16, iron);
    m.beam([x, 9, 8], [x + side * 4, 5, 1], 1.5, dark);
    for (const z of [10, 12]) m.box(x - 3, 7, z, x + 3, 14, z, flax);
    m.box(x - 2, 7, 11, x + 2, 13, 11, leather);
    if (loose) {
      const k = x - 3 * side;
      line(m, [[x, 14, 12], [k, 15, 11], [k - 2 * side, 16, 6], [k, 18, 1]], 0.89, flax);
      for (let i = 0; i < 3; i++) m.beam([k, 18, 1], [k + i * 2 - 2, 19 + i, 0], 0.51, board);
    }
  }
  if (loose) {
    line(m, [[12, 16, 1], [14, 17, 1], [18, 21, 0]], 1.6, red);
  } else {
    for (const z of [11, 13]) m.beam([5, 13, z], [23, 13, z], 1.1, flax);
    m.ell(14, 13, 13, 4, 3, 4, 0xc63e24);
    for (const x of [11, 14, 17]) m.beam([x, 16, 10], [x + 1, 16, 16], 0.78, x === 14 ? 0xf48a49 : flax);
    line(m, [[14, 14, 14], [12, 16, 18], [14, 15, 22], [18, 14, 21]], 1.25, red);
    line(m, [[14, 15, 13], [17, 16, 9], [16, 19, 3]], 1.46, () => 0xc63e24);
    line(m, [[13, 15, 11], [12, 16, 8], [9, 17, 6]], 1.35, red);
  }
  return m;
}

// 火床の背は煤けた割石。奥の扉を塞いだ格子の下に火を移す。灰の受け箱から骨の端が出る。
function firepit(burning: boolean) {
  const m = new VoxelModel(41, 35, 28);
  m.box(2, 3, 0, 38, 27, 1, grey);
  for (const x of [4, 32]) {
    m.box(x, 4, 2, x + 4, 25, 9, grey);
    m.box(x - 1, 3, 10, x + 5, 26, 11, iron);
    for (const y of [6, 14, 23]) m.cyl(x + 2, y, 12, 12, 1, brass);
  }
  for (let i = 0; i < 5; i++) {
    for (let n = 0; n < 5; n++) {
      const a = 3 + n * 7 - 3 * (i % 2);
      m.box(a, 1, 2 + 4 * i, a + 6, 6, 4 + 4 * i, i < 3 && n > 0 && n < 4 ? dark : grey);
    }
  }
  for (const x of [3, 32]) m.box(x, 1, 2, x + 5, 7, 23, grey);
  m.box(1, 1, 23, 39, 7, 24, grey);
  for (let x = 11; x < 32; x += 3) {
    m.box(x, 7, 3, x, 7, 20, iron);
    m.box(x, 8, 5, x, 24, 6, iron);
  }
  m.box(9, 7, 19, 31, 7, 20, iron);
  m.box(8, 24, 4, 32, 24, 5, iron);
  m.box(10, 24, 2, 30, 30, 3, dark);
  m.box(10, 30, 2, 30, 31, 4, iron);
  m.beam([20, 25, 4], [15, 33, 1], 0.79, bone);
  for (let i = 0; i < 65; i++) {
    const x = 11 + hh(i, 0, 29) * 18, y = 9 + hh(i, 1, 32) * 13;
    const z = 7.3 + 2 * hh(i, 0, 67);
    m.ell(x, y, z, 1.86, 1.37, 1.52, burning && i % 4 ? i % 3 ? 0xd44a16 : 0xf99125 : dark);
  }
  m.beam([7, 7, 13], [5, 22, 13], 0.95, iron);
  m.box(5, 6, 13, 9, 6, 14, iron);
  if (burning) {
    for (const [x, y, z] of [[16, 16, 12], [22, 13, 9], [20, 20, 11], [26, 15, 13]]) {
      m.beam([x - 4, y, z], [x + 4, y - 2, z - 2], 0.95, bone);
      skull(m, x - 2, y - 2, z, true);
      m.ell(x, y + 1, z, 2, 1, 3, 0xff970d);
      m.put(x, y + 2, z, 0xffdb76);
    }
    m.light(20, 16, 15, 12);
  } else {
    skull(m, 34, 10, 12, true);
    m.beam([35, 13, 12], [34, 21, 13], 0.82, bone);
  }
  return m;
}

// 三度叩ける戸。最初は板戸、返事があれば覗き窓、次は戸の下から紙片。閂が落ちるまで誰も出ない。
function atDoor(stage: number) {
  const m = new VoxelModel(40, 28, 37);
  m.box(1, 3, 0, 38, 18, 1, grey);
  for (const x of [2, 31]) {
    m.box(x, 3, 1, x + 6, 13, 27, grey);
    m.box(x + 2, 13, 0, x + 4, 15, 28, wood);
  }
  m.box(3, 2, 25, 36, 15, 29, dark);
  for (let y = 0; y <= 18; y++) {
    const z = 34 - Math.floor(y / 3);
    m.box(0, y, z - 1, 39, y, z, y % 3 ? board : dark);
  }
  for (let x = 7; x < 32; x += 6) m.box(x, 12, 28, x + 1, 18, 29, wood);
  if (stage < 3) {
    for (let x = 9; x <= 30; x++) m.box(x, 9, 2, x, 12, 24, x % 4 === 0 || x === 19 ? dark : wood);
    for (const z of [5, 22]) for (const x of [7, 25]) {
      m.box(x, 13, z, x + 7, 13, z + 1, iron);
      m.put(x + 4, 14, z + 1, 0xd6bc86);
    }
    m.box(5, 14, 9, 34, 16, 11, board);
    m.box(16, 15, 9, 21, 17, 11, iron);
    m.box(12, 13, 14, 26, 14, 20, dark);
    if (stage > 0) {
      m.box(13, 15, 15, 25, 15, 19, ink);
      for (const x of [14, 20, 24]) m.box(x, 16, 15, x, 16, 19, iron);
      if (stage === 1) {
        m.box(16, 15, 16, 18, 15, 17, 0x986446);
        m.put(17, 15, 17, 0xe5d5b1);
      }
    } else m.box(13, 15, 15, 25, 15, 19, board);
    if (stage === 2) {
      m.box(15, 12, 2, 25, 22, 2, paper);
      m.cyl(22, 19, 3, 3, 1.7, red);
    }
  } else {
    // 扉の向こうは空だ。梁と前板だけが残り、抜けて来た足跡が向こうへ続く。
    for (const x of [8, 29]) {
      m.box(x, 9, 2, x + 2, 20, 24, wood);
      for (const z of [6, 21]) m.box(x, 10, z, x + 2, 21, z + 1, iron);
    }
    m.beam([4, 20, 2], [34, 24, 1], 1.67, board);
    for (const y of [3, 8, 14]) m.ell(y === 8 ? 22 : 16, y, 2, 1.6, 2.8, 0.74, ink);
    m.box(12, 22, 2, 22, 26, 2, paper);
    m.put(20, 25, 3, 0x812a1c);
  }
  return m;
}

export const FARM_OBJECTS = {
  boltDoor: () => atDoor(0), peephole: () => atDoor(1), slip: () => atDoor(2), openDoor: () => atDoor(3),
  firepit: () => firepit(false), hotPit: () => firepit(true),
  picker, nailed, balance, weighed: () => balance(true), sorting, collars, yoke, comb, repairs,
  taut: () => tensioner(false), splitpin: () => tensioner(true),
};
