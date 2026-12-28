// 羊飼いの柵。紐を引くと木栓が抜け、順番を示す赤い帯が下まで落ちる。
import { VoxelModel, board, bone, brass, dark, flameCup, flax, gold, hh, ink, iron, leather, line, loop, red, white, wood } from './daily';

const bead = (m: VoxelModel, x: number, y: number, z: number, r: number) => {
  loop(m, x, y, z + r, r * 0.57, iron);
  m.ell(x, y, z, r, r, r * 1.09, brass);
  m.box(x - 2, y + r - 1, z - 1, x + 2, y + r - 1, z - 1, ink);
  m.put(x - 1, y + r, z + 1, gold);
  m.put(x + 1, y + r, z - 1, ink);
};

function badge(m: VoxelModel, beast: number) {
  // 柵の両側から輪郭で見分けられるよう、耳と角、それに嘴は梁より上に出す。
  if (!beast) {
    m.ell(16, 11, 36, 6.6, 3.1, 5, dark);
    m.ell(20, 11, 40, 3.8, 3.4, 3.2, iron);
    for (let i = 0; i < 7; i++) m.box(22 + i, 10, 39 - (i > 4 ? 1 : 0), 22 + i, 12, i < 4 ? 40 : 39, bone);
    m.beam([12, 10, 37], [4, 11, 33], 1.85, dark);
    for (let k = 0; k < 3; k++) m.beam([12 + k * 2, 14, 36], [6 + k, 14, 40 - k * 3], 1.1, iron);
    for (const y of [8, 14]) {
      m.put(21, y, 41, gold);
      m.beam([7, y, 33], [16, y, 37], 0.91, bone);
    }
    return;
  }
  const lamb = beast === 2, wolf = beast === 3;
  m.ell(16, 11, 36.7, wolf ? 5.6 : 6, 4.1, 6, lamb ? white : wolf ? iron : leather);
  for (const side of [-1, 1]) {
    const x = 16 + 6 * side;
    if (lamb) {
      loop(m, x, 12, 38, 5, brass);
      loop(m, x, 11, 38, 4.7, bone);
      m.beam([x, 12, 39], [x, 13, 35], 1.15, bone);
      for (let k = 0; k < 4; k++) m.ell(16 + k * side, 13, 41 + k % 2, 2.2, 1.7, 1.65, white);
    } else if (wolf) {
      for (let i = 0; i < 8; i++) m.ell(x + side * (i * 0.5 - 2), 11, 39 + i, 3.3 - i * 0.34, 2.1 - i * 0.2, 1.2, dark);
      for (let i = 0; i < 4; i++) m.beam([16 + side * 4, 11, 38 - i], [x + side * (5 - i), 12, 36 - i * 1.99], 1.27, iron);
    } else {
      m.ell(x, 12, 37, 2.9, 3, 5.7, dark);
      m.beam([x, 12, 36], [x + side, 13, 30], 2, dark);
    }
    m.box(16 + side * 3, 15, 38, 17 + side * 3, 15, 38, ink);
    m.put(16 + side * 3, 15, 37, gold);
  }
  m.ell(16, 15, 34, lamb ? 2.6 : 3.4, 2, 3, bone);
  m.ell(16, 17, 35, lamb ? 1.2 : 2, 1, 1.3, dark);
  if (wolf) for (const x of [13, 19]) m.box(x, 16, 30, x, 16, 32, bone);
}

function frame(beast: number, rung: boolean) {
  const m = new VoxelModel(34, 24, 48);
  for (const x of [4, 28]) {
    m.box(x - 1, 9, 0, x + 1, 12, 33, wood);
    m.beam([x, 3, 1], [x, 11, 12], 1.37, dark);
    m.beam([x, 20, 1], [x, 11, 10], 1.28, wood);
    m.box(x - 2, 8, 6, x + 2, 13, 7, iron);
  }
  m.box(1, 8, 27, 31, 13, 30, board);
  for (const x of [4, 27]) m.box(x, 7, 28, x + 1, 14, 29, iron);
  badge(m, beast);
  m.beam([28, 12, 20], [24, 17, 23], 0.85, iron);
  flameCup(m, 24, 17, 23);
  m.beam([16, 11, 28], [16, 11, 20], 1.1, flax);
  if (beast === 1) {
    m.beam([11, 11, 22], [21, 11, 22], 1.13, leather);
    for (const x of [11, 21]) {
      m.box(x, 10, 16, x, 11, 21, dark);
      bead(m, x, 11, x === 11 ? 15 : 16, 3.5);
    }
  } else if (!beast) {
    bead(m, 16, 11, 17, 4.66);
  } else {
    const wolf = beast === 3;
    for (let j = 0; j <= 11; j++) {
      const r = 3 + j * j * (wolf ? 0.049 : 0.034);
      const face = j === 2 || j > 9 ? brass : wolf ? iron : leather;
      m.cyl(16, 11, 22 - j, 22 - j, r, face);
    }
    m.cyl(16, 11, 11, 12, wolf ? 7 : 5, ink);
    m.ell(16, 11, 10, 1.8, 1.8, 2.1, iron);
    if (wolf) line(m, [[12, 19, 11], [15, 17, 14], [13, 17, 15], [14, 15, 18]], 0.85, dark);
  }
  const x = rung ? 4 : 16, y = rung ? 16 : 13, z = rung ? 4 : 8;
  line(m, [[16, 11, 14], [16, 13, 10], [x, y, z]], 0.93, flax);
  if (rung) {
    m.beam([5, 6, 12], [5, 15, 12], 0.91, bone);
    for (let i = 0; i < 22; i++) {
      const py = 16 + Math.round(Math.cos(i / 4) * 2);
      const sewn = i >= 3 && Math.floor((i - 3) / 5) <= beast && (i - 3) % 5 < 2;
      m.box(x - 3, py, 2 + i, x + 3, py + 1, 2 + i, sewn ? 0xffefb1 : 0xbb261b);
      if (i > 4) m.box(x - 3, 6, 2 + i, x + 3, 7, 2 + i, sewn ? 0xffefb1 : 0x94231a);
    }
    m.box(2, 7, 22, 6, 18, 23, red);
  } else {
    loop(m, 16, 13, 6, 2.67, brass);
    for (let i = 0; i < 8; i++) m.box(3, 14, 20 + i, 5, 15, 20 + i, hh(i, 5, 0) < 0.45 ? red : leather);
  }
  return m;
}

export const FOLD = {
  crowBell: () => frame(0, false), houndBell: () => frame(1, false), eweBell: () => frame(2, false), wolfBell: () => frame(3, false),
  crowRung: () => frame(0, true), houndRung: () => frame(1, true), eweRung: () => frame(2, true), wolfRung: () => frame(3, true),
};
